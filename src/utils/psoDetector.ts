/**
 * PSO-based Grid Detection Algorithm (v2)
 * Enhanced with gap detection, local search, and multi-strategy optimization
 */

export interface PSODetectionResult {
  grid: {
    rows: number;
    cols: number;
    offsetX: number;
    offsetY: number;
    cellWidth: number;
    cellHeight: number;
    gapX: number;
    gapY: number;
    fitness: number;
  };
  optimization: {
    iterations: number;
    particleCount: number;
    convergenceHistory: number[];
    bestParticle: Particle;
    localSearchIterations: number;
  };
  analysis: {
    rowProjection: number[];
    colProjection: number[];
    edgeMap?: number[][];
  };
}

export interface PSOOptions {
  particleCount?: number;
  maxIterations?: number;
  minCellSize?: number;
  maxRows?: number;
  maxCols?: number;
  maxGap?: number;
  inertiaWeight?: number;
  cognitiveWeight?: number;
  socialWeight?: number;
  sensitivity?: number;
  useLocalSearch?: boolean;
  localSearchIterations?: number;
  useEdgeDetection?: boolean;
  fftHints?: { rowPeriod: number; colPeriod: number; rowPhase: number; colPhase: number };
  onProgress?: (iteration: number, bestFitness: number) => void;
}

interface Particle {
  position: number[]; // [rows, cols, offsetX, offsetY, gapX, gapY]
  velocity: number[];
  bestPosition: number[];
  bestFitness: number;
}

interface ImageAnalysisData {
  width: number;
  height: number;
  rowProjection: number[]; // Emptiness per row (0-1)
  colProjection: number[]; // Emptiness per col (0-1)
  bgColor: { r: number; g: number; b: number; a: number };
  edgeStrength?: { row: number[]; col: number[] };
}

/**
 * Detect grid using Particle Swarm Optimization
 */
export async function detectGridWithPSO(
  imageUrl: string,
  options: PSOOptions = {}
): Promise<PSODetectionResult> {
  const {
    particleCount = 40,
    maxIterations = 60,
    minCellSize = 16,
    maxRows = 15,
    maxCols = 15,
    maxGap = 30,
    inertiaWeight = 0.7,
    cognitiveWeight = 1.8,
    socialWeight = 1.8,
    sensitivity = 0.1,
    useLocalSearch = true,
    localSearchIterations = 10,
    useEdgeDetection = true,
    fftHints,
    onProgress,
  } = options;

  // Load and analyze image
  const img = await loadImage(imageUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const analysisData = analyzeImage(imageData, sensitivity, useEdgeDetection);

  // Define 6D search bounds: [rows, cols, offsetX, offsetY, gapX, gapY]
  const bounds = {
    rows: { min: 1, max: Math.min(maxRows, Math.floor(analysisData.height / minCellSize)) },
    cols: { min: 1, max: Math.min(maxCols, Math.floor(analysisData.width / minCellSize)) },
    offsetX: { min: 0, max: Math.floor(analysisData.width * 0.2) },
    offsetY: { min: 0, max: Math.floor(analysisData.height * 0.2) },
    gapX: { min: 0, max: maxGap },
    gapY: { min: 0, max: maxGap },
  };

  // Initialize particles with diverse starting points
  const particles: Particle[] = [];

  // Strategy 1: Add particles based on detected separators
  const rowSeparators = findSeparatorPositions(analysisData.rowProjection, minCellSize);
  const colSeparators = findSeparatorPositions(analysisData.colProjection, minCellSize);

  if (rowSeparators.length >= 2 && colSeparators.length >= 2) {
    const hintRows = rowSeparators.length - 1;
    const hintCols = colSeparators.length - 1;
    const hintOffsetX = colSeparators[0];
    const hintOffsetY = rowSeparators[0];

    // Estimate gaps from separator distances
    const hintGapX = estimateGapFromSeparators(colSeparators, analysisData.colProjection);
    const hintGapY = estimateGapFromSeparators(rowSeparators, analysisData.rowProjection);

    // Add particle with separator hints
    const hintPosition = [hintRows, hintCols, hintOffsetX, hintOffsetY, hintGapX, hintGapY];
    const hintFitness = evaluateFitness(hintPosition, analysisData, minCellSize);
    particles.push({
      position: hintPosition,
      velocity: [0, 0, 0, 0, 0, 0],
      bestPosition: [...hintPosition],
      bestFitness: hintFitness,
    });

    // Add variations around separator hint
    for (let i = 0; i < 5; i++) {
      const varPosition = [
        clamp(hintRows + randomInt(-2, 2), bounds.rows.min, bounds.rows.max),
        clamp(hintCols + randomInt(-2, 2), bounds.cols.min, bounds.cols.max),
        clamp(hintOffsetX + randomInt(-10, 10), bounds.offsetX.min, bounds.offsetX.max),
        clamp(hintOffsetY + randomInt(-10, 10), bounds.offsetY.min, bounds.offsetY.max),
        clamp(hintGapX + randomInt(-3, 3), bounds.gapX.min, bounds.gapX.max),
        clamp(hintGapY + randomInt(-3, 3), bounds.gapY.min, bounds.gapY.max),
      ];
      const varFitness = evaluateFitness(varPosition, analysisData, minCellSize);
      particles.push({
        position: varPosition,
        velocity: [0, 0, 0, 0, 0, 0],
        bestPosition: [...varPosition],
        bestFitness: varFitness,
      });
    }
  }

  // Strategy 2: Add particles based on FFT hints if provided
  if (fftHints && fftHints.rowPeriod > 0 && fftHints.colPeriod > 0) {
    const fftRows = Math.max(1, Math.round(analysisData.height / fftHints.rowPeriod));
    const fftCols = Math.max(1, Math.round(analysisData.width / fftHints.colPeriod));
    const fftOffsetX = Math.round(fftHints.colPhase) || 0;
    const fftOffsetY = Math.round(fftHints.rowPhase) || 0;

    for (let gap = 0; gap <= Math.min(maxGap, 10); gap += 5) {
      const fftPosition = [
        clamp(fftRows, bounds.rows.min, bounds.rows.max),
        clamp(fftCols, bounds.cols.min, bounds.cols.max),
        clamp(fftOffsetX, bounds.offsetX.min, bounds.offsetX.max),
        clamp(fftOffsetY, bounds.offsetY.min, bounds.offsetY.max),
        gap,
        gap,
      ];
      const fftFitness = evaluateFitness(fftPosition, analysisData, minCellSize);
      particles.push({
        position: fftPosition,
        velocity: [0, 0, 0, 0, 0, 0],
        bestPosition: [...fftPosition],
        bestFitness: fftFitness,
      });
    }
  }

  // Strategy 3: Add edge-based particles if edge detection is enabled
  if (useEdgeDetection && analysisData.edgeStrength) {
    const edgeBasedPositions = generateEdgeBasedPositions(
      analysisData.edgeStrength,
      bounds,
      minCellSize
    );
    for (const pos of edgeBasedPositions.slice(0, 5)) {
      const fitness = evaluateFitness(pos, analysisData, minCellSize);
      particles.push({
        position: pos,
        velocity: [0, 0, 0, 0, 0, 0],
        bestPosition: [...pos],
        bestFitness: fitness,
      });
    }
  }

  // Fill remaining particles randomly with diverse strategies
  while (particles.length < particleCount) {
    let position: number[];

    const strategy = Math.random();
    if (strategy < 0.3) {
      // Small grid with no gaps
      position = [
        randomInt(2, 5),
        randomInt(2, 5),
        randomInt(bounds.offsetX.min, bounds.offsetX.max),
        randomInt(bounds.offsetY.min, bounds.offsetY.max),
        0,
        0,
      ];
    } else if (strategy < 0.6) {
      // Medium grid with small gaps
      position = [
        randomInt(3, 8),
        randomInt(3, 8),
        randomInt(bounds.offsetX.min, bounds.offsetX.max),
        randomInt(bounds.offsetY.min, bounds.offsetY.max),
        randomInt(0, 10),
        randomInt(0, 10),
      ];
    } else {
      // Fully random
      position = [
        randomInt(bounds.rows.min, bounds.rows.max),
        randomInt(bounds.cols.min, bounds.cols.max),
        randomInt(bounds.offsetX.min, bounds.offsetX.max),
        randomInt(bounds.offsetY.min, bounds.offsetY.max),
        randomInt(bounds.gapX.min, bounds.gapX.max),
        randomInt(bounds.gapY.min, bounds.gapY.max),
      ];
    }

    const fitness = evaluateFitness(position, analysisData, minCellSize);
    particles.push({
      position,
      velocity: [0, 0, 0, 0, 0, 0],
      bestPosition: [...position],
      bestFitness: fitness,
    });
  }

  // Find global best
  let globalBest = particles[0];
  for (const p of particles) {
    if (p.bestFitness > globalBest.bestFitness) {
      globalBest = p;
    }
  }

  const convergenceHistory: number[] = [globalBest.bestFitness];
  let stagnationCount = 0;
  const maxStagnation = 12;

  // PSO main loop with enhanced dynamics
  for (let iter = 0; iter < maxIterations; iter++) {
    // Adaptive inertia weight with non-linear decay
    const progress = iter / maxIterations;
    const w = inertiaWeight * (1 - progress * progress * 0.5);

    // Velocity clamping values for each dimension
    const maxVelocities = [1.5, 1.5, 8, 8, 3, 3];

    for (const particle of particles) {
      // Update velocity for all 6 dimensions
      for (let d = 0; d < 6; d++) {
        const r1 = Math.random();
        const r2 = Math.random();

        // Add exploration noise when stagnating
        const explorationNoise = stagnationCount > 5 ? (Math.random() - 0.5) * 2 : 0;

        particle.velocity[d] =
          w * particle.velocity[d] +
          cognitiveWeight * r1 * (particle.bestPosition[d] - particle.position[d]) +
          socialWeight * r2 * (globalBest.bestPosition[d] - particle.position[d]) +
          explorationNoise;

        // Clamp velocity
        particle.velocity[d] = clamp(particle.velocity[d], -maxVelocities[d], maxVelocities[d]);
      }

      // Update position
      const newPosition = particle.position.map((p, d) => {
        let newVal = p + particle.velocity[d];

        // Apply bounds with reflection
        const minBound = d === 0 ? bounds.rows.min :
                         d === 1 ? bounds.cols.min :
                         d === 2 ? bounds.offsetX.min :
                         d === 3 ? bounds.offsetY.min :
                         d === 4 ? bounds.gapX.min : bounds.gapY.min;
        const maxBound = d === 0 ? bounds.rows.max :
                         d === 1 ? bounds.cols.max :
                         d === 2 ? bounds.offsetX.max :
                         d === 3 ? bounds.offsetY.max :
                         d === 4 ? bounds.gapX.max : bounds.gapY.max;

        // Reflect at boundaries
        if (newVal < minBound) {
          newVal = minBound + (minBound - newVal);
          particle.velocity[d] *= -0.5;
        } else if (newVal > maxBound) {
          newVal = maxBound - (newVal - maxBound);
          particle.velocity[d] *= -0.5;
        }

        return d < 2 ? Math.round(clamp(newVal, minBound, maxBound)) :
                       Math.round(clamp(newVal, minBound, maxBound));
      });

      particle.position = newPosition;

      // Evaluate fitness
      const fitness = evaluateFitness(particle.position, analysisData, minCellSize);

      // Update personal best
      if (fitness > particle.bestFitness) {
        particle.bestFitness = fitness;
        particle.bestPosition = [...particle.position];
      }

      // Update global best
      if (fitness > globalBest.bestFitness) {
        globalBest = particle;
        stagnationCount = 0;
      }
    }

    convergenceHistory.push(globalBest.bestFitness);

    // Track stagnation
    if (convergenceHistory.length >= 2 &&
        Math.abs(convergenceHistory[convergenceHistory.length - 1] -
                 convergenceHistory[convergenceHistory.length - 2]) < 0.01) {
      stagnationCount++;
    } else {
      stagnationCount = 0;
    }

    // Progress callback
    onProgress?.(iter + 1, globalBest.bestFitness);

    // Early termination if converged
    if (stagnationCount >= maxStagnation) {
      break;
    }
  }

  // Local search refinement
  let localSearchIters = 0;
  if (useLocalSearch) {
    const localResult = performLocalSearch(
      globalBest.bestPosition,
      analysisData,
      bounds,
      minCellSize,
      localSearchIterations
    );
    if (localResult.fitness > globalBest.bestFitness) {
      globalBest.bestPosition = localResult.position;
      globalBest.bestFitness = localResult.fitness;
    }
    localSearchIters = localSearchIterations;
  }

  // Extract best parameters
  const [rows, cols, offsetX, offsetY, gapX, gapY] = globalBest.bestPosition;
  const contentWidth = analysisData.width - offsetX;
  const contentHeight = analysisData.height - offsetY;
  const cellWidth = Math.floor((contentWidth - gapX * (cols - 1)) / cols);
  const cellHeight = Math.floor((contentHeight - gapY * (rows - 1)) / rows);

  return {
    grid: {
      rows,
      cols,
      offsetX,
      offsetY,
      cellWidth: Math.max(1, cellWidth),
      cellHeight: Math.max(1, cellHeight),
      gapX,
      gapY,
      fitness: globalBest.bestFitness,
    },
    optimization: {
      iterations: convergenceHistory.length - 1,
      particleCount,
      convergenceHistory,
      bestParticle: globalBest,
      localSearchIterations: localSearchIters,
    },
    analysis: {
      rowProjection: analysisData.rowProjection,
      colProjection: analysisData.colProjection,
    },
  };
}

/**
 * Load image from URL
 */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * Clamp value between min and max
 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Analyze image to create emptiness projections and optional edge detection
 */
function analyzeImage(
  imageData: ImageData,
  sensitivity: number,
  useEdgeDetection: boolean = false
): ImageAnalysisData {
  const { data, width, height } = imageData;

  // Detect background color
  const bgColor = detectBackgroundColor(data, width, height);

  // Compute emptiness projections
  const rowProjection = computeEmptinessProjection(data, width, height, bgColor, sensitivity, 'row');
  const colProjection = computeEmptinessProjection(data, width, height, bgColor, sensitivity, 'col');

  // Optional: Compute edge strength projections
  let edgeStrength: { row: number[]; col: number[] } | undefined;
  if (useEdgeDetection) {
    edgeStrength = computeEdgeStrengthProjections(data, width, height);
  }

  return { width, height, rowProjection, colProjection, bgColor, edgeStrength };
}

/**
 * Compute edge strength projections using Sobel-like operator
 */
function computeEdgeStrengthProjections(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { row: number[]; col: number[] } {
  const rowStrength = new Array(height).fill(0);
  const colStrength = new Array(width).fill(0);

  // Compute gradient magnitudes
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;

      // Get grayscale values of neighbors
      const getGray = (i: number) => (data[i] + data[i + 1] + data[i + 2]) / 3;

      const left = getGray(idx - 4);
      const right = getGray(idx + 4);
      const up = getGray(idx - width * 4);
      const down = getGray(idx + width * 4);

      // Simple gradient
      const gradX = Math.abs(right - left);
      const gradY = Math.abs(down - up);

      rowStrength[y] += gradY;
      colStrength[x] += gradX;
    }
  }

  // Normalize
  const maxRow = Math.max(...rowStrength) || 1;
  const maxCol = Math.max(...colStrength) || 1;

  return {
    row: rowStrength.map(v => v / maxRow),
    col: colStrength.map(v => v / maxCol),
  };
}

/**
 * Estimate gap size from separator positions
 */
function estimateGapFromSeparators(separators: number[], projection: number[]): number {
  if (separators.length < 2) return 0;

  const gaps: number[] = [];

  for (let i = 0; i < separators.length; i++) {
    const sep = separators[i];
    let gapStart = sep;
    let gapEnd = sep;

    // Expand while high emptiness (low content)
    while (gapStart > 0 && projection[gapStart - 1] > 0.7) {
      gapStart--;
    }
    while (gapEnd < projection.length - 1 && projection[gapEnd + 1] > 0.7) {
      gapEnd++;
    }

    const gapWidth = gapEnd - gapStart + 1;
    if (gapWidth >= 2) {
      gaps.push(gapWidth);
    }
  }

  if (gaps.length === 0) return 0;

  // Return median gap
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/**
 * Generate initial positions based on edge detection
 */
function generateEdgeBasedPositions(
  edgeStrength: { row: number[]; col: number[] },
  bounds: Record<string, { min: number; max: number }>,
  minCellSize: number
): number[][] {
  const positions: number[][] = [];

  // Find strong horizontal edges (potential row separators)
  const rowPeaks = findPeaks(edgeStrength.row, minCellSize);
  const colPeaks = findPeaks(edgeStrength.col, minCellSize);

  if (rowPeaks.length >= 2 && colPeaks.length >= 2) {
    const rows = clamp(rowPeaks.length - 1, bounds.rows.min, bounds.rows.max);
    const cols = clamp(colPeaks.length - 1, bounds.cols.min, bounds.cols.max);
    const offsetX = clamp(colPeaks[0], bounds.offsetX.min, bounds.offsetX.max);
    const offsetY = clamp(rowPeaks[0], bounds.offsetY.min, bounds.offsetY.max);

    positions.push([rows, cols, offsetX, offsetY, 0, 0]);
    positions.push([rows, cols, offsetX, offsetY, 5, 5]);
    positions.push([rows, cols, offsetX, offsetY, 10, 10]);
  }

  return positions;
}

/**
 * Find peaks in a signal (local maxima above threshold)
 */
function findPeaks(signal: number[], minDistance: number): number[] {
  const peaks: number[] = [];
  const threshold = 0.3;

  for (let i = 1; i < signal.length - 1; i++) {
    if (
      signal[i] > signal[i - 1] &&
      signal[i] > signal[i + 1] &&
      signal[i] > threshold
    ) {
      if (peaks.length === 0 || i - peaks[peaks.length - 1] >= minDistance) {
        peaks.push(i);
      }
    }
  }

  return peaks;
}

/**
 * Perform local search (hill climbing) to refine solution
 */
function performLocalSearch(
  startPosition: number[],
  analysisData: ImageAnalysisData,
  bounds: Record<string, { min: number; max: number }>,
  minCellSize: number,
  maxIterations: number
): { position: number[]; fitness: number } {
  let currentPosition = [...startPosition];
  let currentFitness = evaluateFitness(currentPosition, analysisData, minCellSize);

  // Step sizes for each dimension [rows, cols, offsetX, offsetY, gapX, gapY]
  const stepSizes = [1, 1, 2, 2, 1, 1];

  for (let iter = 0; iter < maxIterations; iter++) {
    let improved = false;

    // Try moving in each dimension
    for (let d = 0; d < 6; d++) {
      for (const delta of [-stepSizes[d], stepSizes[d]]) {
        const newPosition = [...currentPosition];
        newPosition[d] = Math.round(newPosition[d] + delta);

        // Apply bounds
        const minBound = d === 0 ? bounds.rows.min :
                         d === 1 ? bounds.cols.min :
                         d === 2 ? bounds.offsetX.min :
                         d === 3 ? bounds.offsetY.min :
                         d === 4 ? bounds.gapX.min : bounds.gapY.min;
        const maxBound = d === 0 ? bounds.rows.max :
                         d === 1 ? bounds.cols.max :
                         d === 2 ? bounds.offsetX.max :
                         d === 3 ? bounds.offsetY.max :
                         d === 4 ? bounds.gapX.max : bounds.gapY.max;

        newPosition[d] = clamp(newPosition[d], minBound, maxBound);

        const newFitness = evaluateFitness(newPosition, analysisData, minCellSize);

        if (newFitness > currentFitness) {
          currentPosition = newPosition;
          currentFitness = newFitness;
          improved = true;
        }
      }
    }

    // If no improvement, try smaller steps
    if (!improved) {
      for (let i = 0; i < stepSizes.length; i++) {
        if (stepSizes[i] > 1) {
          stepSizes[i] = Math.max(1, Math.floor(stepSizes[i] / 2));
        }
      }

      // If all steps are at minimum and no improvement, stop
      if (stepSizes.every(s => s === 1)) {
        break;
      }
    }
  }

  return { position: currentPosition, fitness: currentFitness };
}

/**
 * Detect background color from image corners
 */
function detectBackgroundColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { r: number; g: number; b: number; a: number } {
  const samples: Array<{ r: number; g: number; b: number; a: number }> = [];

  // Sample corners
  const sampleSize = 5;
  const corners = [
    { startX: 0, startY: 0 },
    { startX: width - sampleSize, startY: 0 },
    { startX: 0, startY: height - sampleSize },
    { startX: width - sampleSize, startY: height - sampleSize },
  ];

  for (const corner of corners) {
    for (let dy = 0; dy < sampleSize; dy++) {
      for (let dx = 0; dx < sampleSize; dx++) {
        const x = corner.startX + dx;
        const y = corner.startY + dy;
        if (x >= 0 && x < width && y >= 0 && y < height) {
          const idx = (y * width + x) * 4;
          samples.push({
            r: data[idx],
            g: data[idx + 1],
            b: data[idx + 2],
            a: data[idx + 3],
          });
        }
      }
    }
  }

  const avg = samples.reduce(
    (acc, s) => ({ r: acc.r + s.r, g: acc.g + s.g, b: acc.b + s.b, a: acc.a + s.a }),
    { r: 0, g: 0, b: 0, a: 0 }
  );

  const len = samples.length || 1;
  return {
    r: Math.round(avg.r / len),
    g: Math.round(avg.g / len),
    b: Math.round(avg.b / len),
    a: Math.round(avg.a / len),
  };
}

/**
 * Compute emptiness projection - how "empty" (background-like) each row/col is
 * Returns values 0-1, where 1 = completely empty (background)
 */
function computeEmptinessProjection(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bgColor: { r: number; g: number; b: number; a: number },
  sensitivity: number,
  direction: 'row' | 'col'
): number[] {
  const threshold = 30 + (1 - sensitivity) * 50;
  const alphaThreshold = 30;

  const size = direction === 'row' ? height : width;
  const innerSize = direction === 'row' ? width : height;
  const projection = new Array(size).fill(0);

  for (let i = 0; i < size; i++) {
    let emptyCount = 0;

    for (let j = 0; j < innerSize; j++) {
      const x = direction === 'row' ? j : i;
      const y = direction === 'row' ? i : j;
      const idx = (y * width + x) * 4;

      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      const colorDist = Math.sqrt(
        Math.pow(r - bgColor.r, 2) +
        Math.pow(g - bgColor.g, 2) +
        Math.pow(b - bgColor.b, 2)
      );

      const isTransparent = a < alphaThreshold;
      const isBackgroundColor = colorDist < threshold;

      if (isTransparent || isBackgroundColor) {
        emptyCount++;
      }
    }

    projection[i] = emptyCount / innerSize;
  }

  return projection;
}

/**
 * Find separator positions from emptiness projection
 */
function findSeparatorPositions(projection: number[], minCellSize: number): number[] {
  const separators: number[] = [];
  const threshold = 0.6; // At least 60% empty to be a separator

  // Smooth the projection
  const smoothed = smoothArray(projection, 3);

  // Find runs of high emptiness
  let inSeparator = false;
  let sepStart = 0;

  for (let i = 0; i < smoothed.length; i++) {
    if (smoothed[i] >= threshold) {
      if (!inSeparator) {
        inSeparator = true;
        sepStart = i;
      }
    } else {
      if (inSeparator) {
        const sepMiddle = Math.floor((sepStart + i) / 2);
        if (separators.length === 0 || sepMiddle - separators[separators.length - 1] >= minCellSize) {
          separators.push(sepMiddle);
        }
        inSeparator = false;
      }
    }
  }

  // Handle end separator
  if (inSeparator) {
    const sepMiddle = Math.floor((sepStart + smoothed.length) / 2);
    if (separators.length === 0 || sepMiddle - separators[separators.length - 1] >= minCellSize) {
      separators.push(sepMiddle);
    }
  }

  // Add boundaries if needed
  if (separators.length === 0) {
    separators.push(0, projection.length);
  } else {
    if (separators[0] > minCellSize) {
      separators.unshift(0);
    }
    if (projection.length - separators[separators.length - 1] > minCellSize) {
      separators.push(projection.length);
    }
  }

  return separators;
}

/**
 * Smooth array with moving average
 */
function smoothArray(arr: number[], windowSize: number): number[] {
  const result = new Array(arr.length);
  const halfWindow = Math.floor(windowSize / 2);

  for (let i = 0; i < arr.length; i++) {
    let sum = 0;
    let count = 0;

    for (let j = Math.max(0, i - halfWindow); j <= Math.min(arr.length - 1, i + halfWindow); j++) {
      sum += arr[j];
      count++;
    }

    result[i] = sum / count;
  }

  return result;
}

/**
 * Evaluate fitness of a grid configuration (6D: rows, cols, offsetX, offsetY, gapX, gapY)
 * Higher is better - based on multiple criteria including gaps
 */
function evaluateFitness(
  position: number[],
  analysisData: ImageAnalysisData,
  minCellSize: number
): number {
  const [rows, cols, offsetX, offsetY, gapX, gapY] = position;
  const { width, height, rowProjection, colProjection, edgeStrength } = analysisData;

  // Calculate cell dimensions accounting for gaps
  const totalGapX = gapX * (cols - 1);
  const totalGapY = gapY * (rows - 1);
  const cellWidth = Math.floor((width - offsetX - totalGapX) / cols);
  const cellHeight = Math.floor((height - offsetY - totalGapY) / rows);

  // Penalize if cells are too small
  if (cellWidth < minCellSize || cellHeight < minCellSize) {
    return 0;
  }

  // Penalize if grid extends beyond image
  const gridRight = offsetX + cols * cellWidth + totalGapX;
  const gridBottom = offsetY + rows * cellHeight + totalGapY;
  if (gridRight > width * 1.1 || gridBottom > height * 1.1) {
    return 0;
  }

  let fitness = 0;

  // 1. Separator/Gap line score - grid lines and gaps should fall on empty regions
  let separatorScore = 0;
  let lineCount = 0;

  // Score horizontal grid lines
  for (let row = 0; row <= rows; row++) {
    const y = Math.round(offsetY + row * (cellHeight + gapY));
    if (y >= 0 && y < height) {
      // If there's a gap, score the entire gap region
      if (gapY > 0 && row > 0 && row < rows) {
        const gapStartY = y - Math.floor(gapY / 2);
        const gapEndY = y + Math.ceil(gapY / 2);
        let gapEmptiness = 0;
        let gapSamples = 0;
        for (let gy = gapStartY; gy < gapEndY && gy < height; gy++) {
          if (gy >= 0) {
            gapEmptiness += rowProjection[gy];
            gapSamples++;
          }
        }
        if (gapSamples > 0) {
          separatorScore += (gapEmptiness / gapSamples) * 1.5; // Bonus for matching gaps
          lineCount++;
        }
      } else {
        const lineEmptiness = getLineEmptiness(rowProjection, y, 2);
        separatorScore += lineEmptiness;
        lineCount++;
      }
    }
  }

  // Score vertical grid lines
  for (let col = 0; col <= cols; col++) {
    const x = Math.round(offsetX + col * (cellWidth + gapX));
    if (x >= 0 && x < width) {
      if (gapX > 0 && col > 0 && col < cols) {
        const gapStartX = x - Math.floor(gapX / 2);
        const gapEndX = x + Math.ceil(gapX / 2);
        let gapEmptiness = 0;
        let gapSamples = 0;
        for (let gx = gapStartX; gx < gapEndX && gx < width; gx++) {
          if (gx >= 0) {
            gapEmptiness += colProjection[gx];
            gapSamples++;
          }
        }
        if (gapSamples > 0) {
          separatorScore += (gapEmptiness / gapSamples) * 1.5;
          lineCount++;
        }
      } else {
        const lineEmptiness = getLineEmptiness(colProjection, x, 2);
        separatorScore += lineEmptiness;
        lineCount++;
      }
    }
  }

  if (lineCount > 0) {
    fitness += (separatorScore / lineCount) * 100;
  }

  // 2. Cell content score - cells should have content (not all empty)
  let contentScore = 0;
  let cellCount = 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cellStartY = offsetY + row * (cellHeight + gapY);
      const cellEndY = Math.min(cellStartY + cellHeight, height);
      const cellStartX = offsetX + col * (cellWidth + gapX);
      const cellEndX = Math.min(cellStartX + cellWidth, width);

      // Calculate average content in cell (avoid edges)
      let cellContentRow = 0;
      let cellContentCol = 0;
      let sampleCountRow = 0;
      let sampleCountCol = 0;

      const marginY = Math.floor(cellHeight * 0.15);
      const marginX = Math.floor(cellWidth * 0.15);

      for (let y = cellStartY + marginY; y < cellEndY - marginY; y++) {
        if (y >= 0 && y < height) {
          cellContentRow += (1 - rowProjection[y]);
          sampleCountRow++;
        }
      }

      for (let x = cellStartX + marginX; x < cellEndX - marginX; x++) {
        if (x >= 0 && x < width) {
          cellContentCol += (1 - colProjection[x]);
          sampleCountCol++;
        }
      }

      if (sampleCountRow > 0 && sampleCountCol > 0) {
        const avgContent = (cellContentRow / sampleCountRow + cellContentCol / sampleCountCol) / 2;
        contentScore += avgContent;
        cellCount++;
      }
    }
  }

  if (cellCount > 0) {
    fitness += (contentScore / cellCount) * 35;
  }

  // 3. Coverage score - grid should cover most of the image
  const coverageX = Math.min(gridRight, width) / width;
  const coverageY = Math.min(gridBottom, height) / height;
  const coverage = (coverageX + coverageY) / 2;
  fitness += coverage * 20;

  // 4. Edge alignment bonus (if edge detection is available)
  if (edgeStrength) {
    let edgeScore = 0;
    let edgeCount = 0;

    // Check if grid lines align with edges
    for (let row = 1; row < rows; row++) {
      const y = Math.round(offsetY + row * (cellHeight + gapY) - gapY / 2);
      if (y >= 0 && y < height) {
        edgeScore += edgeStrength.row[y];
        edgeCount++;
      }
    }

    for (let col = 1; col < cols; col++) {
      const x = Math.round(offsetX + col * (cellWidth + gapX) - gapX / 2);
      if (x >= 0 && x < width) {
        edgeScore += edgeStrength.col[x];
        edgeCount++;
      }
    }

    if (edgeCount > 0) {
      fitness += (edgeScore / edgeCount) * 15;
    }
  }

  // 5. Aspect ratio regularity
  const aspectRatio = cellWidth / cellHeight;
  if (aspectRatio >= 0.5 && aspectRatio <= 2) {
    fitness += 10;
    // Bonus for near-square cells
    if (aspectRatio >= 0.8 && aspectRatio <= 1.25) {
      fitness += 5;
    }
  } else {
    fitness -= Math.min(Math.abs(aspectRatio - 1) * 3, 10);
  }

  // 6. Gap consistency bonus
  if (gapX > 0 || gapY > 0) {
    // Prefer similar gaps in X and Y
    const gapDiff = Math.abs(gapX - gapY);
    if (gapDiff <= 3) {
      fitness += 5;
    }

    // Penalize very large gaps
    const maxReasonableGap = Math.min(cellWidth, cellHeight) * 0.3;
    if (gapX > maxReasonableGap || gapY > maxReasonableGap) {
      fitness -= 10;
    }
  }

  // 7. Small offset preference
  const offsetPenalty = (offsetX / width + offsetY / height) * 5;
  fitness -= offsetPenalty;

  // 8. Minimum complexity bonus (prefer simpler grids when confidence is similar)
  if (rows >= 2 && cols >= 2 && rows <= 10 && cols <= 10) {
    fitness += 5;
  }

  return Math.max(0, fitness);
}

/**
 * Get average emptiness around a line position
 */
function getLineEmptiness(projection: number[], position: number, radius: number): number {
  let sum = 0;
  let count = 0;

  for (let i = position - radius; i <= position + radius; i++) {
    if (i >= 0 && i < projection.length) {
      sum += projection[i];
      count++;
    }
  }

  return count > 0 ? sum / count : 0;
}

/**
 * Generate random integer between min and max (inclusive)
 */
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generate cells based on PSO detection result
 */
export function generatePSOCells(
  result: PSODetectionResult,
  imageWidth: number,
  imageHeight: number
): Array<{ x: number; y: number; width: number; height: number; index: number }> {
  const { rows, cols, offsetX, offsetY, cellWidth, cellHeight, gapX, gapY } = result.grid;
  const cells: Array<{ x: number; y: number; width: number; height: number; index: number }> = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // Account for gaps between cells
      const x = offsetX + col * (cellWidth + gapX);
      const y = offsetY + row * (cellHeight + gapY);

      const actualWidth = Math.min(cellWidth, imageWidth - x);
      const actualHeight = Math.min(cellHeight, imageHeight - y);

      if (actualWidth > 0 && actualHeight > 0) {
        cells.push({
          x,
          y,
          width: actualWidth,
          height: actualHeight,
          index: row * cols + col,
        });
      }
    }
  }

  return cells;
}
