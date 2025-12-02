/**
 * PSO-based Grid Detection Algorithm
 * Uses Particle Swarm Optimization to find optimal grid parameters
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
  edgeMap: number[][];
  backgroundMask: boolean[][];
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
  const analysisData = analyzeImage(imageData);

  // Define search bounds
  const bounds = {
    rows: { min: 1, max: Math.min(maxRows, Math.floor(analysisData.height / minCellSize)) },
    cols: { min: 1, max: Math.min(maxCols, Math.floor(analysisData.width / minCellSize)) },
    offsetX: { min: 0, max: Math.floor(analysisData.width * 0.3) },
    offsetY: { min: 0, max: Math.floor(analysisData.height * 0.3) },
  };

  // Initialize particles
  const particles: Particle[] = [];
  for (let i = 0; i < particleCount; i++) {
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
    for (const particle of particles) {
      // Update velocity
      for (let d = 0; d < 4; d++) {
        const r1 = Math.random();
        const r2 = Math.random();

        particle.velocity[d] =
          inertiaWeight * particle.velocity[d] +
          cognitiveWeight * r1 * (particle.bestPosition[d] - particle.position[d]) +
          socialWeight * r2 * (globalBest.bestPosition[d] - particle.position[d]);

        // Clamp velocity
        const maxVel = d < 2 ? 2 : 10;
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
    if (iter > 10 && convergenceHistory.slice(-5).every((v) => Math.abs(v - globalBest.bestFitness) < 0.001)) {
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
 * Analyze image to create edge map and background mask
 */
function analyzeImage(imageData: ImageData): ImageAnalysisData {
  const { data, width, height } = imageData;

  // Detect background color
  const bgColor = detectBackgroundColor(data, width, height);

  // Create edge map and background mask
  const edgeMap: number[][] = [];
  const backgroundMask: boolean[][] = [];

  for (let y = 0; y < height; y++) {
    edgeMap[y] = [];
    backgroundMask[y] = [];

    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      // Check if background
      const colorDist = Math.sqrt(
        Math.pow(r - bgColor.r, 2) + Math.pow(g - bgColor.g, 2) + Math.pow(b - bgColor.b, 2)
      );
      backgroundMask[y][x] = a < 30 || colorDist < 30;

      // Compute edge magnitude
      let edge = 0;
      if (x > 0 && x < width - 1 && y > 0 && y < height - 1) {
        const neighbors = [
          [(y - 1) * width + x, 1],
          [(y + 1) * width + x, 1],
          [y * width + (x - 1), 1],
          [y * width + (x + 1), 1],
        ] as const;

        for (const [nIdx] of neighbors) {
          const nr = data[nIdx * 4];
          const ng = data[nIdx * 4 + 1];
          const nb = data[nIdx * 4 + 2];

          edge += Math.abs(r - nr) + Math.abs(g - ng) + Math.abs(b - nb);
        }
        edge /= 4 * 3;
      }

      edgeMap[y][x] = edge;
    }
  }

  return { width, height, edgeMap, backgroundMask };
}

/**
 * Detect background color from image corners and edges
 */
function detectBackgroundColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { r: number; g: number; b: number } {
  const samples: Array<{ r: number; g: number; b: number }> = [];

  // Sample corners and edges
  const samplePoints = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
  ];

  for (const [x, y] of samplePoints) {
    const idx = (y * width + x) * 4;
    samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
  }

  // Return average
  const avg = samples.reduce(
    (acc, s) => ({ r: acc.r + s.r, g: acc.g + s.g, b: acc.b + s.b }),
    { r: 0, g: 0, b: 0 }
  );

  return {
    r: Math.round(avg.r / samples.length),
    g: Math.round(avg.g / samples.length),
    b: Math.round(avg.b / samples.length),
  };
}

/**
 * Evaluate fitness of a grid configuration
 * Higher is better
 */
function evaluateFitness(
  position: number[],
  analysisData: ImageAnalysisData,
  minCellSize: number
): number {
  const [rows, cols, offsetX, offsetY] = position;
  const { width, height, edgeMap, backgroundMask } = analysisData;

  // Calculate cell dimensions
  const cellWidth = Math.floor((width - offsetX) / cols);
  const cellHeight = Math.floor((height - offsetY) / rows);

  // Penalize if cells are too small
  if (cellWidth < minCellSize || cellHeight < minCellSize) {
    return 0;
  }

  let fitness = 0;

  // 1. Edge alignment score: edges should align with grid boundaries
  let edgeAlignmentScore = 0;
  let edgeSampleCount = 0;

  // Check horizontal grid lines
  for (let row = 0; row <= rows; row++) {
    const y = offsetY + row * cellHeight;
    if (y >= 0 && y < height) {
      for (let x = offsetX; x < Math.min(offsetX + cols * cellWidth, width); x++) {
        edgeAlignmentScore += edgeMap[y]?.[x] ?? 0;
        edgeSampleCount++;
      }
    }
  }

  // Check vertical grid lines
  for (let col = 0; col <= cols; col++) {
    const x = offsetX + col * cellWidth;
    if (x >= 0 && x < width) {
      for (let y = offsetY; y < Math.min(offsetY + rows * cellHeight, height); y++) {
        edgeAlignmentScore += edgeMap[y]?.[x] ?? 0;
        edgeSampleCount++;
      }
    }
  }

  if (edgeSampleCount > 0) {
    fitness += (edgeAlignmentScore / edgeSampleCount) * 2;
  }

  // 2. Cell content consistency: cells should have similar content patterns
  let contentConsistencyScore = 0;
  const cellContentValues: number[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cellX = offsetX + col * cellWidth;
      const cellY = offsetY + row * cellHeight;

      let cellContent = 0;
      let sampleCount = 0;

      // Sample cell center region
      const margin = Math.floor(Math.min(cellWidth, cellHeight) * 0.2);
      for (let y = cellY + margin; y < cellY + cellHeight - margin && y < height; y++) {
        for (let x = cellX + margin; x < cellX + cellWidth - margin && x < width; x++) {
          if (!backgroundMask[y]?.[x]) {
            cellContent++;
          }
          sampleCount++;
        }
      }

      if (sampleCount > 0) {
        cellContentValues.push(cellContent / sampleCount);
      }
    }
  }

  // Calculate variance of cell content (lower variance = more consistent)
  if (cellContentValues.length > 1) {
    const mean = cellContentValues.reduce((a, b) => a + b, 0) / cellContentValues.length;
    const variance = cellContentValues.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / cellContentValues.length;
    contentConsistencyScore = 1 / (1 + variance * 10);
    fitness += contentConsistencyScore * 50;
  }

  // 3. Coverage score: grid should cover content area well
  const gridRight = offsetX + cols * cellWidth;
  const gridBottom = offsetY + rows * cellHeight;
  const coverageX = Math.min(gridRight, width) / width;
  const coverageY = Math.min(gridBottom, height) / height;
  fitness += (coverageX + coverageY) * 10;

  // 4. Offset penalty: prefer smaller offsets
  const offsetPenalty = (offsetX / width + offsetY / height) * 5;
  fitness -= offsetPenalty;

  return Math.max(0, fitness);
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

      // Ensure cell is within image bounds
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
