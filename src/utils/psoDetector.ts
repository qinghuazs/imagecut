/**
 * PSO-based Grid Detection Algorithm (Improved)
 * Uses Particle Swarm Optimization with emptiness-based fitness function
 */

export interface PSODetectionResult {
  grid: {
    rows: number;
    cols: number;
    offsetX: number;
    offsetY: number;
    cellWidth: number;
    cellHeight: number;
    fitness: number;
  };
  optimization: {
    iterations: number;
    particleCount: number;
    convergenceHistory: number[];
    bestParticle: Particle;
  };
  analysis: {
    rowProjection: number[];
    colProjection: number[];
  };
}

export interface PSOOptions {
  particleCount?: number;
  maxIterations?: number;
  minCellSize?: number;
  maxRows?: number;
  maxCols?: number;
  inertiaWeight?: number;
  cognitiveWeight?: number;
  socialWeight?: number;
  sensitivity?: number;
  onProgress?: (iteration: number, bestFitness: number) => void;
}

interface Particle {
  position: number[]; // [rows, cols, offsetX, offsetY]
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
}

/**
 * Detect grid using Particle Swarm Optimization
 */
export async function detectGridWithPSO(
  imageUrl: string,
  options: PSOOptions = {}
): Promise<PSODetectionResult> {
  const {
    particleCount = 30,
    maxIterations = 50,
    minCellSize = 16,
    maxRows = 15,
    maxCols = 15,
    inertiaWeight = 0.7,
    cognitiveWeight = 1.5,
    socialWeight = 1.5,
    sensitivity = 0.1,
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
  const analysisData = analyzeImage(imageData, sensitivity);

  // Define search bounds
  const bounds = {
    rows: { min: 1, max: Math.min(maxRows, Math.floor(analysisData.height / minCellSize)) },
    cols: { min: 1, max: Math.min(maxCols, Math.floor(analysisData.width / minCellSize)) },
    offsetX: { min: 0, max: Math.floor(analysisData.width * 0.2) },
    offsetY: { min: 0, max: Math.floor(analysisData.height * 0.2) },
  };

  // Initialize particles with diverse starting points
  const particles: Particle[] = [];

  // Add some particles based on detected separators
  const rowSeparators = findSeparatorPositions(analysisData.rowProjection, minCellSize);
  const colSeparators = findSeparatorPositions(analysisData.colProjection, minCellSize);

  // Create initial particles based on separator hints
  if (rowSeparators.length >= 2 && colSeparators.length >= 2) {
    const hintRows = rowSeparators.length - 1;
    const hintCols = colSeparators.length - 1;
    const hintOffsetX = colSeparators[0];
    const hintOffsetY = rowSeparators[0];

    // Add particle with hints
    const hintPosition = [hintRows, hintCols, hintOffsetX, hintOffsetY];
    const hintFitness = evaluateFitness(hintPosition, analysisData, minCellSize);
    particles.push({
      position: hintPosition,
      velocity: [0, 0, 0, 0],
      bestPosition: [...hintPosition],
      bestFitness: hintFitness,
    });

    // Add variations around the hint
    for (let i = 0; i < 5; i++) {
      const varPosition = [
        Math.max(bounds.rows.min, Math.min(bounds.rows.max, hintRows + randomInt(-2, 2))),
        Math.max(bounds.cols.min, Math.min(bounds.cols.max, hintCols + randomInt(-2, 2))),
        Math.max(bounds.offsetX.min, Math.min(bounds.offsetX.max, hintOffsetX + randomInt(-10, 10))),
        Math.max(bounds.offsetY.min, Math.min(bounds.offsetY.max, hintOffsetY + randomInt(-10, 10))),
      ];
      const varFitness = evaluateFitness(varPosition, analysisData, minCellSize);
      particles.push({
        position: varPosition,
        velocity: [0, 0, 0, 0],
        bestPosition: [...varPosition],
        bestFitness: varFitness,
      });
    }
  }

  // Fill remaining particles randomly
  while (particles.length < particleCount) {
    const position = [
      randomInt(bounds.rows.min, bounds.rows.max),
      randomInt(bounds.cols.min, bounds.cols.max),
      randomInt(bounds.offsetX.min, bounds.offsetX.max),
      randomInt(bounds.offsetY.min, bounds.offsetY.max),
    ];

    const fitness = evaluateFitness(position, analysisData, minCellSize);

    particles.push({
      position,
      velocity: [0, 0, 0, 0],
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

  // PSO main loop
  for (let iter = 0; iter < maxIterations; iter++) {
    // Adaptive inertia weight (decreases over time)
    const w = inertiaWeight * (1 - iter / maxIterations * 0.5);

    for (const particle of particles) {
      // Update velocity
      for (let d = 0; d < 4; d++) {
        const r1 = Math.random();
        const r2 = Math.random();

        particle.velocity[d] =
          w * particle.velocity[d] +
          cognitiveWeight * r1 * (particle.bestPosition[d] - particle.position[d]) +
          socialWeight * r2 * (globalBest.bestPosition[d] - particle.position[d]);

        // Clamp velocity (smaller for row/col, larger for offset)
        const maxVel = d < 2 ? 1.5 : 8;
        particle.velocity[d] = Math.max(-maxVel, Math.min(maxVel, particle.velocity[d]));
      }

      // Update position
      const newPosition = particle.position.map((p, d) => {
        let newVal = p + particle.velocity[d];

        // Apply bounds
        if (d === 0) newVal = Math.max(bounds.rows.min, Math.min(bounds.rows.max, Math.round(newVal)));
        if (d === 1) newVal = Math.max(bounds.cols.min, Math.min(bounds.cols.max, Math.round(newVal)));
        if (d === 2) newVal = Math.max(bounds.offsetX.min, Math.min(bounds.offsetX.max, Math.round(newVal)));
        if (d === 3) newVal = Math.max(bounds.offsetY.min, Math.min(bounds.offsetY.max, Math.round(newVal)));

        return newVal;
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
      }
    }

    convergenceHistory.push(globalBest.bestFitness);

    // Progress callback
    onProgress?.(iter + 1, globalBest.bestFitness);

    // Early termination if converged
    if (iter > 15 && convergenceHistory.slice(-8).every((v) => Math.abs(v - globalBest.bestFitness) < 0.01)) {
      break;
    }
  }

  // Extract best parameters
  const [rows, cols, offsetX, offsetY] = globalBest.bestPosition;
  const cellWidth = Math.floor((analysisData.width - offsetX) / cols);
  const cellHeight = Math.floor((analysisData.height - offsetY) / rows);

  return {
    grid: {
      rows,
      cols,
      offsetX,
      offsetY,
      cellWidth,
      cellHeight,
      fitness: globalBest.bestFitness,
    },
    optimization: {
      iterations: convergenceHistory.length - 1,
      particleCount,
      convergenceHistory,
      bestParticle: globalBest,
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
 * Analyze image to create emptiness projections
 */
function analyzeImage(imageData: ImageData, sensitivity: number): ImageAnalysisData {
  const { data, width, height } = imageData;

  // Detect background color
  const bgColor = detectBackgroundColor(data, width, height);

  // Compute emptiness projections
  const rowProjection = computeEmptinessProjection(data, width, height, bgColor, sensitivity, 'row');
  const colProjection = computeEmptinessProjection(data, width, height, bgColor, sensitivity, 'col');

  return { width, height, rowProjection, colProjection, bgColor };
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
 * Evaluate fitness of a grid configuration
 * Higher is better - based on grid lines falling on empty (separator) regions
 */
function evaluateFitness(
  position: number[],
  analysisData: ImageAnalysisData,
  minCellSize: number
): number {
  const [rows, cols, offsetX, offsetY] = position;
  const { width, height, rowProjection, colProjection } = analysisData;

  // Calculate cell dimensions
  const cellWidth = Math.floor((width - offsetX) / cols);
  const cellHeight = Math.floor((height - offsetY) / rows);

  // Penalize if cells are too small
  if (cellWidth < minCellSize || cellHeight < minCellSize) {
    return 0;
  }

  let fitness = 0;

  // 1. Separator line score - grid lines should fall on empty/background regions
  let separatorScore = 0;
  let lineCount = 0;

  // Score horizontal grid lines (based on row emptiness)
  for (let row = 0; row <= rows; row++) {
    const y = Math.round(offsetY + row * cellHeight);
    if (y >= 0 && y < height) {
      // Check emptiness around this line
      const lineEmptiness = getLineEmptiness(rowProjection, y, 2);
      separatorScore += lineEmptiness;
      lineCount++;
    }
  }

  // Score vertical grid lines (based on column emptiness)
  for (let col = 0; col <= cols; col++) {
    const x = Math.round(offsetX + col * cellWidth);
    if (x >= 0 && x < width) {
      const lineEmptiness = getLineEmptiness(colProjection, x, 2);
      separatorScore += lineEmptiness;
      lineCount++;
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
      const cellStartY = offsetY + row * cellHeight;
      const cellEndY = Math.min(cellStartY + cellHeight, height);

      // Calculate average content (non-empty) in cell
      let cellContent = 0;
      let sampleCount = 0;

      // Sample center of cell (avoid edges)
      const marginY = Math.floor(cellHeight * 0.15);

      for (let y = cellStartY + marginY; y < cellEndY - marginY; y++) {
        if (y >= 0 && y < height) {
          cellContent += (1 - rowProjection[y]);
          sampleCount++;
        }
      }

      if (sampleCount > 0) {
        contentScore += cellContent / sampleCount;
        cellCount++;
      }
    }
  }

  if (cellCount > 0) {
    fitness += (contentScore / cellCount) * 30;
  }

  // 3. Coverage score - grid should cover most of the image
  const gridRight = offsetX + cols * cellWidth;
  const gridBottom = offsetY + rows * cellHeight;
  const coverageX = Math.min(gridRight, width) / width;
  const coverageY = Math.min(gridBottom, height) / height;
  fitness += (coverageX + coverageY) * 15;

  // 4. Regularity bonus - prefer uniform cell sizes
  const aspectRatio = cellWidth / cellHeight;
  const aspectPenalty = Math.abs(aspectRatio - 1) * 5; // Prefer square cells
  if (aspectRatio > 0.3 && aspectRatio < 3) {
    fitness += 10;
  }
  fitness -= Math.min(aspectPenalty, 10);

  // 5. Small offset preference
  const offsetPenalty = (offsetX / width + offsetY / height) * 8;
  fitness -= offsetPenalty;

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
  const { rows, cols, offsetX, offsetY, cellWidth, cellHeight } = result.grid;
  const cells: Array<{ x: number; y: number; width: number; height: number; index: number }> = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = offsetX + col * cellWidth;
      const y = offsetY + row * cellHeight;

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
