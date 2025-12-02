/**
 * FFT-based Grid Detection Algorithm
 * Uses Fast Fourier Transform to detect periodic grid patterns in sprite sheets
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
  };
}

export interface FFTOptions {
  minCellSize?: number;
  maxCells?: number;
  sensitivity?: number;
}

/**
 * Detect grid using FFT analysis on row/column projections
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

  // Step 1: Compute row and column projections (sum of gradients)
  const rowProjection = computeRowProjection(data, width, height, sensitivity);
  const colProjection = computeColProjection(data, width, height, sensitivity);

  // Step 2: Apply FFT to projections
  const rowSpectrum = computeFFT(rowProjection);
  const colSpectrum = computeFFT(colProjection);

  // Step 3: Find dominant frequencies (grid periods)
  const rowPeriodResult = findDominantPeriod(rowSpectrum, height, minCellSize, maxCells);
  const colPeriodResult = findDominantPeriod(colSpectrum, width, minCellSize, maxCells);

  // Step 4: Compute phase to find offset
  const rowPhase = computePhase(rowProjection, rowPeriodResult.period);
  const colPhase = computePhase(colProjection, colPeriodResult.period);

  // Step 5: Calculate grid parameters
  const rows = Math.max(1, Math.round(height / rowPeriodResult.period));
  const cols = Math.max(1, Math.round(width / colPeriodResult.period));

  const cellHeight = Math.floor(height / rows);
  const cellWidth = Math.floor(width / cols);

  // Phase to offset conversion
  const offsetY = Math.round((rowPhase / (2 * Math.PI)) * rowPeriodResult.period) % cellHeight;
  const offsetX = Math.round((colPhase / (2 * Math.PI)) * colPeriodResult.period) % cellWidth;

  // Confidence based on peak prominence
  const confidence = (rowPeriodResult.confidence + colPeriodResult.confidence) / 2;

  return {
    grid: {
      rows,
      cols,
      offsetX: Math.max(0, offsetX),
      offsetY: Math.max(0, offsetY),
      cellWidth,
      cellHeight,
      confidence,
    },
    analysis: {
      rowPeriod: rowPeriodResult.period,
      colPeriod: colPeriodResult.period,
      rowPhase,
      colPhase,
      rowSpectrum,
      colSpectrum,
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
 * Compute row projection - sum of gradient magnitudes for each row
 */
function computeRowProjection(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sensitivity: number
): number[] {
  const projection = new Array(height).fill(0);
  const threshold = 255 * sensitivity;

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      const nextIdx = idx + 4;

      // Compute horizontal gradient
      const dr = Math.abs(data[idx] - data[nextIdx]);
      const dg = Math.abs(data[idx + 1] - data[nextIdx + 1]);
      const db = Math.abs(data[idx + 2] - data[nextIdx + 2]);
      const gradient = (dr + dg + db) / 3;

      if (gradient > threshold) {
        rowSum += gradient;
      }
    }

    // Also check vertical gradient
    if (y < height - 1) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const belowIdx = ((y + 1) * width + x) * 4;

        const dr = Math.abs(data[idx] - data[belowIdx]);
        const dg = Math.abs(data[idx + 1] - data[belowIdx + 1]);
        const db = Math.abs(data[idx + 2] - data[belowIdx + 2]);
        const gradient = (dr + dg + db) / 3;

        if (gradient > threshold) {
          rowSum += gradient;
        }
      }
    }

    projection[y] = rowSum;
  }

  return projection;
}

/**
 * Compute column projection - sum of gradient magnitudes for each column
 */
function computeColProjection(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sensitivity: number
): number[] {
  const projection = new Array(width).fill(0);
  const threshold = 255 * sensitivity;

  for (let x = 0; x < width; x++) {
    let colSum = 0;
    for (let y = 0; y < height - 1; y++) {
      const idx = (y * width + x) * 4;
      const belowIdx = ((y + 1) * width + x) * 4;

      // Compute vertical gradient
      const dr = Math.abs(data[idx] - data[belowIdx]);
      const dg = Math.abs(data[idx + 1] - data[belowIdx + 1]);
      const db = Math.abs(data[idx + 2] - data[belowIdx + 2]);
      const gradient = (dr + dg + db) / 3;

      if (gradient > threshold) {
        colSum += gradient;
      }
    }

    // Also check horizontal gradient
    if (x < width - 1) {
      for (let y = 0; y < height; y++) {
        const idx = (y * width + x) * 4;
        const nextIdx = idx + 4;

        const dr = Math.abs(data[idx] - data[nextIdx]);
        const dg = Math.abs(data[idx + 1] - data[nextIdx + 1]);
        const db = Math.abs(data[idx + 2] - data[nextIdx + 2]);
        const gradient = (dr + dg + db) / 3;

        if (gradient > threshold) {
          colSum += gradient;
        }
      }
    }

    projection[x] = colSum;
  }

  return projection;
}

/**
 * Compute FFT magnitude spectrum using DFT (simplified for browser)
 * Returns magnitude spectrum (only positive frequencies)
 */
function computeFFT(signal: number[]): number[] {
  const N = signal.length;
  const spectrum = new Array(Math.floor(N / 2)).fill(0);

  // Remove DC component (mean)
  const mean = signal.reduce((a, b) => a + b, 0) / N;
  const centered = signal.map((v) => v - mean);

  // Apply Hanning window to reduce spectral leakage
  const windowed = centered.map((v, i) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))));

  // DFT computation (simplified, not optimized FFT)
  for (let k = 1; k < spectrum.length; k++) {
    let realSum = 0;
    let imagSum = 0;

    for (let n = 0; n < N; n++) {
      const angle = (2 * Math.PI * k * n) / N;
      realSum += windowed[n] * Math.cos(angle);
      imagSum -= windowed[n] * Math.sin(angle);
    }

    spectrum[k] = Math.sqrt(realSum * realSum + imagSum * imagSum);
  }

  return spectrum;
}

/**
 * Find the dominant period from FFT spectrum
 */
function findDominantPeriod(
  spectrum: number[],
  signalLength: number,
  minCellSize: number,
  maxCells: number
): { period: number; confidence: number } {
  const minFreqIndex = Math.floor(signalLength / (signalLength / 2)); // At least 2 cells
  const maxFreqIndex = Math.min(
    Math.floor(signalLength / minCellSize),
    spectrum.length - 1
  );

  // Limit by max cells
  const effectiveMinFreqIndex = Math.max(minFreqIndex, 2);
  const effectiveMaxFreqIndex = Math.min(maxFreqIndex, maxCells);

  let maxMagnitude = 0;
  let dominantFreqIndex = effectiveMinFreqIndex;

  // Find peak in valid frequency range
  for (let k = effectiveMinFreqIndex; k <= effectiveMaxFreqIndex; k++) {
    if (spectrum[k] > maxMagnitude) {
      maxMagnitude = spectrum[k];
      dominantFreqIndex = k;
    }
  }

  // Period = signal length / frequency index
  const period = signalLength / dominantFreqIndex;

  // Confidence: ratio of peak to average (excluding DC)
  const avgMagnitude =
    spectrum.slice(effectiveMinFreqIndex, effectiveMaxFreqIndex + 1).reduce((a, b) => a + b, 0) /
    (effectiveMaxFreqIndex - effectiveMinFreqIndex + 1);

  const confidence = avgMagnitude > 0 ? Math.min(1, maxMagnitude / (avgMagnitude * 3)) : 0;

  return { period, confidence };
}

/**
 * Compute phase of the dominant frequency to find offset
 */
function computePhase(signal: number[], period: number): number {
  const N = signal.length;
  const k = N / period; // frequency index

  let realSum = 0;
  let imagSum = 0;

  for (let n = 0; n < N; n++) {
    const angle = (2 * Math.PI * k * n) / N;
    realSum += signal[n] * Math.cos(angle);
    imagSum -= signal[n] * Math.sin(angle);
  }

  return Math.atan2(imagSum, realSum);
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
