/**
 * FFT-based Grid Detection Algorithm (v3)
 * Uses Cooley-Tukey FFT, autocorrelation, phase analysis, and harmonic detection
 * for robust periodic grid pattern detection
 */

import { detectBackgroundColorEnhanced, computeLuma, computeGradientMagnitude } from './imageAnalysis';

export interface FFTDetectionResult {
  grid: {
    rows: number;
    cols: number;
    offsetX: number;
    offsetY: number;
    cellWidth: number;
    cellHeight: number;
    confidence: number;
    gapX: number;
    gapY: number;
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
    rowAutocorrelation: number[];
    colAutocorrelation: number[];
    hSeparators: number[];
    vSeparators: number[];
    harmonics: { row: number[]; col: number[] };
  };
}

export interface FFTOptions {
  minCellSize?: number;
  maxCells?: number;
  sensitivity?: number;
  useAutocorrelation?: boolean;
  usePhaseAnalysis?: boolean;
  useHarmonicDetection?: boolean;
}

/**
 * Detect grid using FFT analysis on projection histograms
 */
export async function detectGridWithFFT(
  imageUrl: string,
  options: FFTOptions = {}
): Promise<FFTDetectionResult> {
  const {
    minCellSize = 16,
    maxCells = 20,
    sensitivity = 0.1,
    useAutocorrelation = true,
    usePhaseAnalysis = true,
    useHarmonicDetection = true,
  } = options;

  // Load image
  const img = await loadImage(imageUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { width, height } = imageData;

  // Step 1: Detect background color using enhanced method
  const bgColor = detectBackgroundColorEnhanced(imageData);

  // Step 2: Detect content bounds
  const bounds = detectContentBounds(imageData, bgColor, sensitivity);

  // Step 3: Detect separator lines
  const hSeparators = detectHorizontalSeparators(imageData, bounds, bgColor, sensitivity);
  const vSeparators = detectVerticalSeparators(imageData, bounds, bgColor, sensitivity);

  // Step 4: Compute projections for visualization and FFT analysis
  const rowProjection = computeContentProjection(imageData, bgColor, sensitivity, 'row');
  const colProjection = computeContentProjection(imageData, bgColor, sensitivity, 'col');

  // Step 5: Compute FFT using Cooley-Tukey algorithm
  const rowFFTResult = computeFFT(rowProjection);
  const colFFTResult = computeFFT(colProjection);
  const rowSpectrum = rowFFTResult.magnitude;
  const colSpectrum = colFFTResult.magnitude;

  // Step 6: Compute autocorrelation for robust period detection
  let rowAutocorrelation: number[] = [];
  let colAutocorrelation: number[] = [];
  if (useAutocorrelation) {
    rowAutocorrelation = computeAutocorrelation(rowProjection);
    colAutocorrelation = computeAutocorrelation(colProjection);
  }

  // Step 7: Find periods using multiple methods
  const rowPeriodFromFFT = findPeriodFromSpectrum(rowSpectrum, minCellSize, Math.floor(height / 2));
  const colPeriodFromFFT = findPeriodFromSpectrum(colSpectrum, minCellSize, Math.floor(width / 2));

  let rowPeriodFromAC = { period: 0, confidence: 0 };
  let colPeriodFromAC = { period: 0, confidence: 0 };
  if (useAutocorrelation) {
    rowPeriodFromAC = findPeriodFromAutocorrelation(rowAutocorrelation, minCellSize, Math.floor(height / 2));
    colPeriodFromAC = findPeriodFromAutocorrelation(colAutocorrelation, minCellSize, Math.floor(width / 2));
  }

  // Step 8: Detect harmonics for better frequency estimation
  let rowHarmonics: number[] = [];
  let colHarmonics: number[] = [];
  if (useHarmonicDetection) {
    rowHarmonics = detectHarmonics(rowSpectrum, minCellSize);
    colHarmonics = detectHarmonics(colSpectrum, minCellSize);
  }

  // Step 9: Fuse period estimations
  const rowPeriodResult = fusePeriodEstimations(
    rowPeriodFromFFT,
    rowPeriodFromAC,
    rowHarmonics,
    height
  );
  const colPeriodResult = fusePeriodEstimations(
    colPeriodFromFFT,
    colPeriodFromAC,
    colHarmonics,
    width
  );

  // Step 10: Use phase information to determine offset
  let rowPhase = 0;
  let colPhase = 0;
  if (usePhaseAnalysis && rowPeriodResult.period > 0) {
    rowPhase = computePhaseOffset(rowFFTResult, rowPeriodResult.period, height);
  }
  if (usePhaseAnalysis && colPeriodResult.period > 0) {
    colPhase = computePhaseOffset(colFFTResult, colPeriodResult.period, width);
  }

  // Filter separators to only inner ones
  const innerHSeps = hSeparators.filter(
    (y) => y > bounds.top + minCellSize && y < bounds.bottom - minCellSize
  );
  const innerVSeps = vSeparators.filter(
    (x) => x > bounds.left + minCellSize && x < bounds.right - minCellSize
  );

  // Step 11: Calculate grid parameters
  let rows: number, cols: number, offsetX: number, offsetY: number;
  let cellWidth: number, cellHeight: number;
  let gapX = 0, gapY = 0;

  if (innerHSeps.length >= 1 || innerVSeps.length >= 1) {
    // Use separator-based detection
    rows = innerHSeps.length + 1;
    cols = innerVSeps.length + 1;
    offsetX = bounds.left;
    offsetY = bounds.top;

    // Calculate average gaps from separators
    if (innerHSeps.length >= 2) {
      gapY = estimateGapFromSeparators(innerHSeps, rowProjection);
    }
    if (innerVSeps.length >= 2) {
      gapX = estimateGapFromSeparators(innerVSeps, colProjection);
    }

    const contentWidth = bounds.right - bounds.left + 1;
    const contentHeight = bounds.bottom - bounds.top + 1;

    cellWidth = Math.floor((contentWidth - gapX * (cols - 1)) / cols);
    cellHeight = Math.floor((contentHeight - gapY * (rows - 1)) / rows);
  } else {
    // Use FFT period-based detection
    const period_row = rowPeriodResult.period || Math.floor(height / 2);
    const period_col = colPeriodResult.period || Math.floor(width / 2);

    rows = Math.max(1, Math.min(maxCells, Math.round((bounds.bottom - bounds.top) / period_row)));
    cols = Math.max(1, Math.min(maxCells, Math.round((bounds.right - bounds.left) / period_col)));

    // Use phase-based offset or fall back to bounds
    offsetX = usePhaseAnalysis && colPhase > 0 ? Math.round(colPhase) : bounds.left;
    offsetY = usePhaseAnalysis && rowPhase > 0 ? Math.round(rowPhase) : bounds.top;

    // Ensure offset is within bounds
    offsetX = Math.max(bounds.left, Math.min(offsetX, bounds.left + period_col / 2));
    offsetY = Math.max(bounds.top, Math.min(offsetY, bounds.top + period_row / 2));

    cellHeight = Math.floor((bounds.bottom - bounds.top + 1) / rows);
    cellWidth = Math.floor((bounds.right - bounds.left + 1) / cols);
  }

  // Clamp values
  rows = Math.max(1, Math.min(maxCells, rows));
  cols = Math.max(1, Math.min(maxCells, cols));

  // Calculate comprehensive confidence
  const separatorConfidence = (innerHSeps.length > 0 || innerVSeps.length > 0) ? 0.8 : 0.3;
  const fftConfidence = (rowPeriodResult.confidence + colPeriodResult.confidence) / 2;
  const acConfidence = useAutocorrelation
    ? (rowPeriodFromAC.confidence + colPeriodFromAC.confidence) / 2 * 0.2
    : 0;
  const harmonicBoost = useHarmonicDetection && (rowHarmonics.length > 1 || colHarmonics.length > 1)
    ? 0.1
    : 0;
  const confidence = Math.min(1, Math.max(separatorConfidence, fftConfidence + acConfidence + harmonicBoost));

  return {
    grid: {
      rows,
      cols,
      offsetX,
      offsetY,
      cellWidth,
      cellHeight,
      confidence,
      gapX,
      gapY,
    },
    analysis: {
      rowPeriod: rowPeriodResult.period,
      colPeriod: colPeriodResult.period,
      rowPhase,
      colPhase,
      rowSpectrum,
      colSpectrum,
      rowProjection,
      colProjection,
      rowAutocorrelation,
      colAutocorrelation,
      hSeparators: innerHSeps,
      vSeparators: innerVSeps,
      harmonics: { row: rowHarmonics, col: colHarmonics },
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
 * Detect content bounds using gradient and color analysis
 */
function detectContentBounds(
  imageData: ImageData,
  bgColor: { r: number; g: number; b: number },
  sensitivity: number
): { left: number; top: number; right: number; bottom: number } {
  const { data, width, height } = imageData;

  const strongAlphaThreshold = Math.max(15, Math.floor(255 * sensitivity * 0.4));
  const weakAlphaThreshold = Math.max(8, Math.floor(strongAlphaThreshold * 0.6));
  const baseColorThreshold = Math.floor(255 * sensitivity);
  const strongColorThreshold = Math.max(25, Math.floor(baseColorThreshold * 1.5));
  const looseColorThreshold = Math.max(6, Math.floor(baseColorThreshold * 0.7));
  const gradientThreshold = Math.max(12, Math.floor(255 * Math.min(0.4 + sensitivity, 0.9)));

  const rowScores = new Array<number>(height).fill(0);
  const colScores = new Array<number>(width).fill(0);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      if (a < weakAlphaThreshold) continue;

      const colorDiff = Math.sqrt(
        Math.pow(r - bgColor.r, 2) +
        Math.pow(g - bgColor.g, 2) +
        Math.pow(b - bgColor.b, 2)
      );

      const centerLuma = computeLuma(r, g, b, a);
      const gradient = computeGradientMagnitude(data, width, height, x, y, centerLuma);

      const hasStrongColor = a >= strongAlphaThreshold && colorDiff > strongColorThreshold;
      const hasStrongGradient = gradient > gradientThreshold;
      const hasEdgeSignal = colorDiff > looseColorThreshold && gradient > gradientThreshold * 0.5;

      if (hasStrongColor || hasStrongGradient || hasEdgeSignal) {
        rowScores[y]++;
        colScores[x]++;
      }
    }
  }

  const rowThreshold = Math.max(1, Math.floor(width * 0.01));
  const colThreshold = Math.max(1, Math.floor(height * 0.01));

  let top = 0, bottom = height - 1, left = 0, right = width - 1;

  for (let i = 0; i < height; i++) {
    if (rowScores[i] >= rowThreshold) { top = i; break; }
  }
  for (let i = height - 1; i >= 0; i--) {
    if (rowScores[i] >= rowThreshold) { bottom = i; break; }
  }
  for (let i = 0; i < width; i++) {
    if (colScores[i] >= colThreshold) { left = i; break; }
  }
  for (let i = width - 1; i >= 0; i--) {
    if (colScores[i] >= colThreshold) { right = i; break; }
  }

  return { left, top, right, bottom };
}

/**
 * Detect horizontal separators (empty rows)
 */
function detectHorizontalSeparators(
  imageData: ImageData,
  bounds: { left: number; top: number; right: number; bottom: number },
  bgColor: { r: number; g: number; b: number },
  sensitivity: number
): number[] {
  const { data, width } = imageData;
  const threshold = Math.floor(255 * sensitivity);
  const separators: number[] = [];

  for (let y = bounds.top; y <= bounds.bottom; y++) {
    let isEmptyRow = true;

    for (let x = bounds.left; x <= bounds.right; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      const isBg =
        a < threshold ||
        (Math.abs(r - bgColor.r) < threshold &&
          Math.abs(g - bgColor.g) < threshold &&
          Math.abs(b - bgColor.b) < threshold);

      if (!isBg) {
        isEmptyRow = false;
        break;
      }
    }

    if (isEmptyRow) {
      separators.push(y);
    }
  }

  return mergeSeparators(separators);
}

/**
 * Detect vertical separators (empty columns)
 */
function detectVerticalSeparators(
  imageData: ImageData,
  bounds: { left: number; top: number; right: number; bottom: number },
  bgColor: { r: number; g: number; b: number },
  sensitivity: number
): number[] {
  const { data, width } = imageData;
  const threshold = Math.floor(255 * sensitivity);
  const separators: number[] = [];

  for (let x = bounds.left; x <= bounds.right; x++) {
    let isEmptyCol = true;

    for (let y = bounds.top; y <= bounds.bottom; y++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      const isBg =
        a < threshold ||
        (Math.abs(r - bgColor.r) < threshold &&
          Math.abs(g - bgColor.g) < threshold &&
          Math.abs(b - bgColor.b) < threshold);

      if (!isBg) {
        isEmptyCol = false;
        break;
      }
    }

    if (isEmptyCol) {
      separators.push(x);
    }
  }

  return mergeSeparators(separators);
}

/**
 * Merge consecutive separator positions into center points
 */
function mergeSeparators(separators: number[]): number[] {
  if (separators.length === 0) return [];

  const merged: number[] = [];
  let start = separators[0];
  let end = separators[0];

  for (let i = 1; i < separators.length; i++) {
    if (separators[i] === end + 1) {
      end = separators[i];
    } else {
      if (end - start >= 1) {
        merged.push(Math.floor((start + end) / 2));
      }
      start = separators[i];
      end = separators[i];
    }
  }

  if (end - start >= 1) {
    merged.push(Math.floor((start + end) / 2));
  }

  return merged;
}

/**
 * Compute content projection for FFT analysis
 * Returns non-background pixel ratio for each row/col
 */
function computeContentProjection(
  imageData: ImageData,
  bgColor: { r: number; g: number; b: number },
  sensitivity: number,
  direction: 'row' | 'col'
): number[] {
  const { data, width, height } = imageData;
  const threshold = Math.floor(255 * sensitivity);

  const size = direction === 'row' ? height : width;
  const innerSize = direction === 'row' ? width : height;
  const projection = new Array(size).fill(0);

  for (let i = 0; i < size; i++) {
    let contentCount = 0;

    for (let j = 0; j < innerSize; j++) {
      const x = direction === 'row' ? j : i;
      const y = direction === 'row' ? i : j;
      const idx = (y * width + x) * 4;

      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      const isBg =
        a < threshold ||
        (Math.abs(r - bgColor.r) < threshold &&
          Math.abs(g - bgColor.g) < threshold &&
          Math.abs(b - bgColor.b) < threshold);

      if (!isBg) {
        contentCount++;
      }
    }

    projection[i] = contentCount / innerSize;
  }

  return projection;
}

/**
 * FFT result with both magnitude and phase information
 */
interface FFTResult {
  magnitude: number[];
  phase: number[];
  real: number[];
  imag: number[];
}

/**
 * Compute FFT using Cooley-Tukey radix-2 algorithm
 * Pads input to next power of 2 for efficiency
 */
function computeFFT(signal: number[]): FFTResult {
  const N = signal.length;

  // Pad to next power of 2
  const paddedLength = nextPowerOf2(N);
  const padded = new Array(paddedLength).fill(0);

  // Remove DC component (mean) and copy to padded array
  const mean = signal.reduce((a, b) => a + b, 0) / N;
  for (let i = 0; i < N; i++) {
    padded[i] = signal[i] - mean;
  }

  // Apply Hann window to reduce spectral leakage
  for (let i = 0; i < N; i++) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
    padded[i] *= window;
  }

  // Perform FFT
  const real = [...padded];
  const imag = new Array(paddedLength).fill(0);
  cooleyTukeyFFT(real, imag);

  // Compute magnitude and phase for positive frequencies
  const maxFreq = Math.floor(paddedLength / 2);
  const magnitude = new Array(maxFreq).fill(0);
  const phase = new Array(maxFreq).fill(0);

  for (let k = 0; k < maxFreq; k++) {
    magnitude[k] = Math.sqrt(real[k] * real[k] + imag[k] * imag[k]) / paddedLength;
    phase[k] = Math.atan2(imag[k], real[k]);
  }

  return { magnitude, phase, real, imag };
}

/**
 * Cooley-Tukey in-place FFT algorithm
 */
function cooleyTukeyFFT(real: number[], imag: number[]): void {
  const N = real.length;
  if (N <= 1) return;

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < N - 1; i++) {
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
    let k = N >> 1;
    while (k <= j) {
      j -= k;
      k >>= 1;
    }
    j += k;
  }

  // Cooley-Tukey iterative FFT
  for (let len = 2; len <= N; len <<= 1) {
    const halfLen = len >> 1;
    const angle = -2 * Math.PI / len;
    const wReal = Math.cos(angle);
    const wImag = Math.sin(angle);

    for (let i = 0; i < N; i += len) {
      let curReal = 1;
      let curImag = 0;

      for (let k = 0; k < halfLen; k++) {
        const evenIdx = i + k;
        const oddIdx = i + k + halfLen;

        const tReal = curReal * real[oddIdx] - curImag * imag[oddIdx];
        const tImag = curReal * imag[oddIdx] + curImag * real[oddIdx];

        real[oddIdx] = real[evenIdx] - tReal;
        imag[oddIdx] = imag[evenIdx] - tImag;
        real[evenIdx] = real[evenIdx] + tReal;
        imag[evenIdx] = imag[evenIdx] + tImag;

        const nextReal = curReal * wReal - curImag * wImag;
        const nextImag = curReal * wImag + curImag * wReal;
        curReal = nextReal;
        curImag = nextImag;
      }
    }
  }
}

/**
 * Get next power of 2 >= n
 */
function nextPowerOf2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * Compute autocorrelation using FFT (Wiener-Khinchin theorem)
 * Autocorrelation is more robust for period detection than raw FFT
 */
function computeAutocorrelation(signal: number[]): number[] {
  const N = signal.length;
  const paddedLength = nextPowerOf2(N * 2);

  // Remove mean
  const mean = signal.reduce((a, b) => a + b, 0) / N;
  const centered = signal.map(v => v - mean);

  // Zero-pad
  const padded = new Array(paddedLength).fill(0);
  for (let i = 0; i < N; i++) {
    padded[i] = centered[i];
  }

  // FFT
  const real = [...padded];
  const imag = new Array(paddedLength).fill(0);
  cooleyTukeyFFT(real, imag);

  // Power spectral density: |X(f)|^2
  for (let i = 0; i < paddedLength; i++) {
    real[i] = real[i] * real[i] + imag[i] * imag[i];
    imag[i] = 0;
  }

  // Inverse FFT (same algorithm, conjugate input/output)
  for (let i = 0; i < paddedLength; i++) {
    imag[i] = -imag[i];
  }
  cooleyTukeyFFT(real, imag);
  for (let i = 0; i < paddedLength; i++) {
    real[i] /= paddedLength;
    imag[i] = -imag[i] / paddedLength;
  }

  // Normalize and return first half (positive lags only)
  const autocorr = new Array(N).fill(0);
  const norm = real[0] || 1;
  for (let i = 0; i < N; i++) {
    autocorr[i] = real[i] / norm;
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
  const peaks: Array<{ lag: number; value: number }> = [];

  // Find local maxima (peaks) in autocorrelation
  for (let i = minPeriod; i < Math.min(autocorr.length, maxPeriod); i++) {
    if (
      autocorr[i] > autocorr[i - 1] &&
      autocorr[i] > autocorr[i + 1] &&
      autocorr[i] > 0.1 // Minimum threshold
    ) {
      peaks.push({ lag: i, value: autocorr[i] });
    }
  }

  if (peaks.length === 0) {
    return { period: 0, confidence: 0 };
  }

  // Sort by peak value
  peaks.sort((a, b) => b.value - a.value);

  // First significant peak is the fundamental period
  const bestPeak = peaks[0];

  // Verify with harmonic check
  let harmonicConfirmed = false;
  for (const peak of peaks.slice(1)) {
    const ratio = peak.lag / bestPeak.lag;
    if (Math.abs(ratio - Math.round(ratio)) < 0.1) {
      harmonicConfirmed = true;
      break;
    }
  }

  const confidence = harmonicConfirmed ? bestPeak.value * 1.2 : bestPeak.value;

  return {
    period: bestPeak.lag,
    confidence: Math.min(1, confidence),
  };
}

/**
 * Detect harmonic frequencies in spectrum
 * Harmonics help identify the true fundamental frequency
 */
function detectHarmonics(spectrum: number[], minPeriod: number): number[] {
  const N = spectrum.length * 2; // Original signal length
  const peaks: Array<{ freq: number; magnitude: number }> = [];

  // Find significant peaks
  const maxMag = Math.max(...spectrum.slice(1));
  const threshold = maxMag * 0.15;

  for (let k = 2; k < spectrum.length - 1; k++) {
    if (
      spectrum[k] > spectrum[k - 1] &&
      spectrum[k] > spectrum[k + 1] &&
      spectrum[k] > threshold
    ) {
      const period = N / k;
      if (period >= minPeriod) {
        peaks.push({ freq: k, magnitude: spectrum[k] });
      }
    }
  }

  if (peaks.length < 2) {
    return peaks.map(p => N / p.freq);
  }

  // Sort by magnitude
  peaks.sort((a, b) => b.magnitude - a.magnitude);

  // Find harmonic series
  const fundamentalCandidates: number[] = [];

  for (let i = 0; i < Math.min(peaks.length, 5); i++) {
    const f0 = peaks[i].freq;
    let harmonicCount = 1;

    // Check for harmonics (2f, 3f, 4f, ...)
    for (let h = 2; h <= 4; h++) {
      const expectedFreq = f0 * h;
      for (const peak of peaks) {
        if (Math.abs(peak.freq - expectedFreq) <= 1) {
          harmonicCount++;
          break;
        }
      }
    }

    // Check for subharmonics (f/2, f/3, ...)
    for (let h = 2; h <= 3; h++) {
      const expectedFreq = f0 / h;
      if (expectedFreq >= 2) {
        for (const peak of peaks) {
          if (Math.abs(peak.freq - expectedFreq) <= 1) {
            fundamentalCandidates.push(N / expectedFreq);
            break;
          }
        }
      }
    }

    if (harmonicCount >= 2) {
      fundamentalCandidates.push(N / f0);
    }
  }

  // Remove duplicates and sort
  const uniquePeriods = [...new Set(fundamentalCandidates.map(p => Math.round(p)))];
  uniquePeriods.sort((a, b) => b - a); // Largest period first (lowest frequency)

  return uniquePeriods;
}

/**
 * Fuse period estimations from multiple methods
 */
function fusePeriodEstimations(
  fftResult: { period: number; confidence: number },
  acResult: { period: number; confidence: number },
  harmonics: number[],
  signalLength: number
): { period: number; confidence: number } {
  const candidates: Array<{ period: number; weight: number }> = [];

  // Add FFT result
  if (fftResult.period > 0) {
    candidates.push({
      period: fftResult.period,
      weight: fftResult.confidence * 1.0,
    });
  }

  // Add autocorrelation result
  if (acResult.period > 0) {
    candidates.push({
      period: acResult.period,
      weight: acResult.confidence * 1.2, // AC is often more reliable
    });
  }

  // Add harmonic-detected periods
  for (const period of harmonics) {
    candidates.push({
      period,
      weight: 0.8,
    });
  }

  if (candidates.length === 0) {
    return { period: Math.floor(signalLength / 2), confidence: 0 };
  }

  // Group similar periods and accumulate weights
  const groups: Map<number, { period: number; totalWeight: number; count: number }> = new Map();
  const tolerance = 0.1; // 10% tolerance for grouping

  for (const candidate of candidates) {
    let foundGroup = false;

    for (const [key, group] of groups) {
      if (Math.abs(candidate.period - key) / key < tolerance) {
        group.period = (group.period * group.count + candidate.period) / (group.count + 1);
        group.totalWeight += candidate.weight;
        group.count++;
        foundGroup = true;
        break;
      }
    }

    if (!foundGroup) {
      groups.set(candidate.period, {
        period: candidate.period,
        totalWeight: candidate.weight,
        count: 1,
      });
    }
  }

  // Find best group
  let bestGroup = { period: 0, totalWeight: 0, count: 0 };
  for (const [, group] of groups) {
    if (group.totalWeight > bestGroup.totalWeight) {
      bestGroup = group;
    }
  }

  // Confidence is higher when multiple methods agree
  const agreementBonus = bestGroup.count > 1 ? 0.2 : 0;
  const confidence = Math.min(1, bestGroup.totalWeight / candidates.length + agreementBonus);

  return {
    period: Math.round(bestGroup.period),
    confidence,
  };
}

/**
 * Compute phase offset from FFT result for precise grid positioning
 */
function computePhaseOffset(
  fftResult: FFTResult,
  period: number,
  signalLength: number
): number {
  const paddedLength = fftResult.magnitude.length * 2;
  const k = Math.round(paddedLength / period);

  if (k <= 0 || k >= fftResult.phase.length) {
    return 0;
  }

  // Phase at the dominant frequency
  const phase = fftResult.phase[k];

  // Convert phase to spatial offset
  // Phase of -π to π maps to 0 to period
  const offset = ((-phase / (2 * Math.PI)) * period + period) % period;

  // Ensure offset is within valid range
  return Math.max(0, Math.min(offset, signalLength * 0.2));
}

/**
 * Estimate gap size from separator positions
 */
function estimateGapFromSeparators(separators: number[], projection: number[]): number {
  if (separators.length < 2) return 0;

  // Measure the width of low-content regions around separators
  const gaps: number[] = [];

  for (const sep of separators) {
    let gapStart = sep;
    let gapEnd = sep;

    // Expand left while projection is low
    while (gapStart > 0 && projection[gapStart - 1] < 0.3) {
      gapStart--;
    }

    // Expand right while projection is low
    while (gapEnd < projection.length - 1 && projection[gapEnd + 1] < 0.3) {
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
 * Find dominant period from frequency spectrum
 */
function findPeriodFromSpectrum(
  spectrum: number[],
  minPeriod: number,
  maxPeriod: number
): { period: number; confidence: number } {
  const N = spectrum.length * 2; // Original signal length

  // Find peaks in spectrum (which correspond to periods)
  const peaks: Array<{ freq: number; magnitude: number; period: number }> = [];

  for (let k = 2; k < spectrum.length - 1; k++) {
    const period = N / k;

    // Skip if period is out of range
    if (period < minPeriod || period > maxPeriod) continue;

    // Check if this is a local maximum
    if (spectrum[k] > spectrum[k - 1] && spectrum[k] > spectrum[k + 1] && spectrum[k] > 0.01) {
      peaks.push({ freq: k, magnitude: spectrum[k], period });
    }
  }

  if (peaks.length === 0) {
    return { period: Math.floor((minPeriod + maxPeriod) / 2), confidence: 0 };
  }

  // Sort by magnitude and return the strongest
  peaks.sort((a, b) => b.magnitude - a.magnitude);

  const bestPeak = peaks[0];
  const maxMag = Math.max(...spectrum);
  const confidence = maxMag > 0 ? bestPeak.magnitude / maxMag : 0;

  return {
    period: Math.round(bestPeak.period),
    confidence: Math.min(1, confidence),
  };
}

/**
 * Generate cells based on FFT detection result
 */
export function generateFFTCells(
  result: FFTDetectionResult,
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
