/**
 * FFT-based Grid Detection Algorithm (Improved)
 * Uses autocorrelation and projection histogram to detect periodic grid patterns
 */

export interface FFTDetectionResult {
  grid: {
    rows: number;
    cols: number;
    offsetX: number;
    offsetY: number;
    cellWidth: number;
    cellHeight: number;
    confidence: number;
  };
  analysis: {
    rowPeriod: number;
    colPeriod: number;
    rowPhase: number;
    colPhase: number;
    rowSpectrum: number[];
    colSpectrum: number[];
    rowProjection: number[];
    colProjection: number[];
  };
}

export interface FFTOptions {
  minCellSize?: number;
  maxCells?: number;
  sensitivity?: number;
}

/**
 * Detect grid using autocorrelation on row/column projections
 */
export async function detectGridWithFFT(
  imageUrl: string,
  options: FFTOptions = {}
): Promise<FFTDetectionResult> {
  const { minCellSize = 16, maxCells = 20, sensitivity = 0.1 } = options;

  // Load image
  const img = await loadImage(imageUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { width, height, data } = imageData;

  // Step 1: Detect background color
  const bgColor = detectBackgroundColor(data, width, height);

  // Step 2: Compute "emptiness" projections (how empty each row/col is)
  const rowProjection = computeEmptinessProjection(data, width, height, bgColor, sensitivity, 'row');
  const colProjection = computeEmptinessProjection(data, width, height, bgColor, sensitivity, 'col');

  // Step 3: Find separator lines (peaks in emptiness)
  const rowSeparators = findSeparators(rowProjection, minCellSize, height);
  const colSeparators = findSeparators(colProjection, minCellSize, width);

  // Step 4: Compute autocorrelation to find period
  const rowAutocorr = computeAutocorrelation(rowProjection);
  const colAutocorr = computeAutocorrelation(colProjection);

  // Step 5: Find dominant period from autocorrelation
  const rowPeriodResult = findPeriodFromAutocorrelation(rowAutocorr, minCellSize, Math.floor(height / 2));
  const colPeriodResult = findPeriodFromAutocorrelation(colAutocorr, minCellSize, Math.floor(width / 2));

  // Step 6: Calculate grid from separators or period
  let rows: number, cols: number, offsetX: number, offsetY: number, cellWidth: number, cellHeight: number;

  if (rowSeparators.length >= 2 && colSeparators.length >= 2) {
    // Use detected separators
    rows = rowSeparators.length - 1;
    cols = colSeparators.length - 1;
    offsetX = colSeparators[0];
    offsetY = rowSeparators[0];

    // Calculate average cell size from separators
    const rowGaps = [];
    for (let i = 1; i < rowSeparators.length; i++) {
      rowGaps.push(rowSeparators[i] - rowSeparators[i - 1]);
    }
    const colGaps = [];
    for (let i = 1; i < colSeparators.length; i++) {
      colGaps.push(colSeparators[i] - colSeparators[i - 1]);
    }

    cellHeight = Math.round(rowGaps.reduce((a, b) => a + b, 0) / rowGaps.length);
    cellWidth = Math.round(colGaps.reduce((a, b) => a + b, 0) / colGaps.length);
  } else {
    // Fall back to period-based calculation
    const period_row = rowPeriodResult.period || Math.floor(height / 2);
    const period_col = colPeriodResult.period || Math.floor(width / 2);

    rows = Math.max(1, Math.min(maxCells, Math.round(height / period_row)));
    cols = Math.max(1, Math.min(maxCells, Math.round(width / period_col)));

    cellHeight = Math.floor(height / rows);
    cellWidth = Math.floor(width / cols);

    // Find offset by looking for first content
    offsetY = findFirstContent(rowProjection, 0.5);
    offsetX = findFirstContent(colProjection, 0.5);
  }

  // Clamp values
  rows = Math.max(1, Math.min(maxCells, rows));
  cols = Math.max(1, Math.min(maxCells, cols));
  offsetX = Math.max(0, Math.min(width - cols * minCellSize, offsetX));
  offsetY = Math.max(0, Math.min(height - rows * minCellSize, offsetY));

  // Recalculate cell size if needed
  if (cellWidth < minCellSize) {
    cellWidth = Math.floor((width - offsetX) / cols);
  }
  if (cellHeight < minCellSize) {
    cellHeight = Math.floor((height - offsetY) / rows);
  }

  // Calculate confidence
  const confidence = Math.min(1, (rowPeriodResult.confidence + colPeriodResult.confidence) / 2);

  return {
    grid: {
      rows,
      cols,
      offsetX,
      offsetY,
      cellWidth,
      cellHeight,
      confidence,
    },
    analysis: {
      rowPeriod: rowPeriodResult.period,
      colPeriod: colPeriodResult.period,
      rowPhase: offsetY,
      colPhase: offsetX,
      rowSpectrum: rowAutocorr,
      colSpectrum: colAutocorr,
      rowProjection,
      colProjection,
    },
  };
}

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
 * Detect background color from image corners
 */
function detectBackgroundColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { r: number; g: number; b: number; a: number } {
  const samples: Array<{ r: number; g: number; b: number; a: number }> = [];

  // Sample corners and edges
  const sampleSize = 5;
  const positions = [
    // Corners
    ...getCornerPositions(0, 0, sampleSize),
    ...getCornerPositions(width - sampleSize, 0, sampleSize),
    ...getCornerPositions(0, height - sampleSize, sampleSize),
    ...getCornerPositions(width - sampleSize, height - sampleSize, sampleSize),
  ];

  for (const [x, y] of positions) {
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

  // Return mode (most common color) or average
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

function getCornerPositions(startX: number, startY: number, size: number): [number, number][] {
  const positions: [number, number][] = [];
  for (let y = startY; y < startY + size; y++) {
    for (let x = startX; x < startX + size; x++) {
      positions.push([x, y]);
    }
  }
  return positions;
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
  const threshold = 30 + (1 - sensitivity) * 50; // Color distance threshold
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

      // Check if pixel is background-like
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
 * Find separator lines (rows/cols that are mostly empty)
 */
function findSeparators(projection: number[], minCellSize: number, totalSize: number): number[] {
  const separators: number[] = [];
  const threshold = 0.7; // At least 70% empty to be a separator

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
        // End of separator - take middle position
        const sepMiddle = Math.floor((sepStart + i) / 2);

        // Check minimum distance from last separator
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

  // If no separators found, add boundaries
  if (separators.length === 0) {
    separators.push(0, totalSize);
  } else {
    // Ensure we have start and end
    if (separators[0] > minCellSize) {
      separators.unshift(0);
    }
    if (totalSize - separators[separators.length - 1] > minCellSize) {
      separators.push(totalSize);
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
 * Compute autocorrelation to find periodicity
 */
function computeAutocorrelation(signal: number[]): number[] {
  const N = signal.length;
  const maxLag = Math.floor(N / 2);
  const autocorr = new Array(maxLag).fill(0);

  // Remove mean
  const mean = signal.reduce((a, b) => a + b, 0) / N;
  const centered = signal.map(v => v - mean);

  // Compute autocorrelation for different lags
  for (let lag = 0; lag < maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < N - lag; i++) {
      sum += centered[i] * centered[i + lag];
    }
    autocorr[lag] = sum / (N - lag);
  }

  // Normalize
  const maxVal = Math.max(...autocorr.map(Math.abs));
  if (maxVal > 0) {
    for (let i = 0; i < autocorr.length; i++) {
      autocorr[i] /= maxVal;
    }
  }

  return autocorr;
}

/**
 * Find period from autocorrelation peaks
 */
function findPeriodFromAutocorrelation(
  autocorr: number[],
  minPeriod: number,
  maxPeriod: number
): { period: number; confidence: number } {
  // Find peaks in autocorrelation (excluding lag 0)
  const peaks: Array<{ lag: number; value: number }> = [];

  for (let i = Math.max(1, minPeriod); i < Math.min(autocorr.length - 1, maxPeriod); i++) {
    if (autocorr[i] > autocorr[i - 1] && autocorr[i] > autocorr[i + 1] && autocorr[i] > 0.1) {
      peaks.push({ lag: i, value: autocorr[i] });
    }
  }

  if (peaks.length === 0) {
    return { period: Math.floor((minPeriod + maxPeriod) / 2), confidence: 0 };
  }

  // Sort by value and take the best one within valid range
  peaks.sort((a, b) => b.value - a.value);

  const bestPeak = peaks[0];
  return {
    period: bestPeak.lag,
    confidence: bestPeak.value,
  };
}

/**
 * Find first content (non-empty) position
 */
function findFirstContent(projection: number[], threshold: number): number {
  for (let i = 0; i < projection.length; i++) {
    if (projection[i] < threshold) {
      return Math.max(0, i - 1);
    }
  }
  return 0;
}

/**
 * Generate cells based on FFT detection result
 */
export function generateFFTCells(
  result: FFTDetectionResult,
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
