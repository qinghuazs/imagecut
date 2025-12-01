/**
 * Smart Grid Detection Algorithm
 * Automatically detects grid boundaries in sprite sheets
 */

export interface DetectedGrid {
  rows: number;
  cols: number;
  offsetX: number;
  offsetY: number;
  gapX: number;
  gapY: number;
  cellWidth: number;
  cellHeight: number;
  confidence: number; // 0-1, detection confidence
}

export interface DetectedCell {
  x: number;
  y: number;
  width: number;
  height: number;
  isEmpty: boolean;
}

export interface DetectionResult {
  grid: DetectedGrid;
  cells: DetectedCell[];
  bounds: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
}

/**
 * Analyze image and detect grid structure
 */
export async function detectGrid(
  imageUrl: string,
  options: {
    sensitivity?: number; // 0-1, how sensitive to color changes
    minCellSize?: number; // minimum cell size in pixels
    backgroundColor?: string; // expected background color
  } = {}
): Promise<DetectionResult> {
  const {
    sensitivity = 0.1,
    minCellSize = 16,
  } = options;

  // Load image into canvas
  const img = await loadImage(imageUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { width, height } = imageData;

  // Step 1: Detect content bounds (non-empty region)
  const bounds = detectContentBounds(imageData, sensitivity);

  // Step 2: Analyze horizontal and vertical lines to find separators
  const hLines = detectHorizontalSeparators(imageData, bounds, sensitivity);
  const vLines = detectVerticalSeparators(imageData, bounds, sensitivity);

  // Step 3: Calculate grid from separators
  const grid = calculateGridFromSeparators(
    width,
    height,
    bounds,
    hLines,
    vLines,
    minCellSize
  );

  // Step 4: Identify cells and check if they're empty
  const cells = identifyCells(imageData, grid, bounds, sensitivity);

  return {
    grid,
    cells,
    bounds,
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
 * Detect the bounding box of non-empty content
 * Optimized for tight edge detection
 */
function detectContentBounds(
  imageData: ImageData,
  sensitivity: number
): { left: number; top: number; right: number; bottom: number } {
  const { data, width, height } = imageData;

  // Adaptive thresholds for detecting semi-transparent edges
  const strongAlphaThreshold = Math.max(15, Math.floor(255 * sensitivity * 0.4));
  const weakAlphaThreshold = Math.max(8, Math.floor(strongAlphaThreshold * 0.6));
  const baseColorThreshold = Math.floor(255 * sensitivity);
  const strongColorThreshold = Math.max(25, Math.floor(baseColorThreshold * 1.5));
  const looseColorThreshold = Math.max(6, Math.floor(baseColorThreshold * 0.7));
  const gradientThreshold = Math.max(12, Math.floor(255 * Math.min(0.4 + sensitivity, 0.9)));

  const bgColor = detectBackgroundColorEnhanced(imageData);
  const rowScores = new Array<number>(height).fill(0);
  const colScores = new Array<number>(width).fill(0);

  let contentPixelCount = 0;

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

      const centerLuma = computeLumaFromValues(r, g, b, a);
      const gradient = computeGradientMagnitude(data, width, height, x, y, centerLuma);

      const hasStrongColor = a >= strongAlphaThreshold && colorDiff > strongColorThreshold;
      const hasStrongGradient = gradient > gradientThreshold;
      const hasEdgeSignal = colorDiff > looseColorThreshold && gradient > gradientThreshold * 0.5;

      if (hasStrongColor || hasStrongGradient || hasEdgeSignal) {
        rowScores[y]++;
        colScores[x]++;
        contentPixelCount++;
      }
    }
  }

  if (contentPixelCount === 0) {
    return {
      left: 0,
      top: 0,
      right: width - 1,
      bottom: height - 1,
    };
  }

  const rowStrictThreshold = Math.max(1, Math.floor(width * 0.01));
  const colStrictThreshold = Math.max(1, Math.floor(height * 0.01));
  const rowFringeThreshold = Math.max(1, Math.floor(rowStrictThreshold / 4));
  const colFringeThreshold = Math.max(1, Math.floor(colStrictThreshold / 4));

  let top = findBoundaryIndex(rowScores, rowStrictThreshold);
  if (top === -1) top = findBoundaryIndex(rowScores, 1);
  if (top === -1) top = 0;

  let bottom = findBoundaryIndex(rowScores, rowStrictThreshold, true);
  if (bottom === -1) bottom = findBoundaryIndex(rowScores, 1, true);
  if (bottom === -1) bottom = height - 1;

  let left = findBoundaryIndex(colScores, colStrictThreshold);
  if (left === -1) left = findBoundaryIndex(colScores, 1);
  if (left === -1) left = 0;

  let right = findBoundaryIndex(colScores, colStrictThreshold, true);
  if (right === -1) right = findBoundaryIndex(colScores, 1, true);
  if (right === -1) right = width - 1;

  top = extendBoundary(rowScores, top, -1, rowFringeThreshold);
  bottom = extendBoundary(rowScores, bottom, 1, rowFringeThreshold);
  left = extendBoundary(colScores, left, -1, colFringeThreshold);
  right = extendBoundary(colScores, right, 1, colFringeThreshold);

  if (right < left) right = left;
  if (bottom < top) bottom = top;

  return {
    left: Math.max(0, Math.min(left, width - 1)),
    top: Math.max(0, Math.min(top, height - 1)),
    right: Math.max(0, Math.min(right, width - 1)),
    bottom: Math.max(0, Math.min(bottom, height - 1)),
  };
}

function computeLumaFromValues(r: number, g: number, b: number, a: number): number {
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luma * (a / 255);
}

function computeLumaAt(data: Uint8ClampedArray, idx: number): number {
  return computeLumaFromValues(data[idx], data[idx + 1], data[idx + 2], data[idx + 3]);
}

function computeGradientMagnitude(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  centerLuma: number
): number {
  const idx = (y * width + x) * 4;
  const leftIdx = x > 0 ? idx - 4 : idx;
  const rightIdx = x < width - 1 ? idx + 4 : idx;
  const upIdx = y > 0 ? idx - width * 4 : idx;
  const downIdx = y < height - 1 ? idx + width * 4 : idx;

  const leftLuma = x > 0 ? computeLumaAt(data, leftIdx) : centerLuma;
  const rightLuma = x < width - 1 ? computeLumaAt(data, rightIdx) : centerLuma;
  const upLuma = y > 0 ? computeLumaAt(data, upIdx) : centerLuma;
  const downLuma = y < height - 1 ? computeLumaAt(data, downIdx) : centerLuma;

  const gradX = Math.abs(rightLuma - leftLuma);
  const gradY = Math.abs(downLuma - upLuma);
  return Math.max(gradX, gradY);
}

function findBoundaryIndex(
  scores: number[],
  threshold: number,
  fromEnd = false
): number {
  if (!fromEnd) {
    for (let i = 0; i < scores.length; i++) {
      if (scores[i] >= threshold) return i;
    }
    return -1;
  }

  for (let i = scores.length - 1; i >= 0; i--) {
    if (scores[i] >= threshold) return i;
  }
  return -1;
}

function extendBoundary(
  scores: number[],
  start: number,
  step: -1 | 1,
  threshold: number
): number {
  let current = start;
  while (true) {
    const next = current + step;
    if (next < 0 || next >= scores.length) {
      break;
    }
    if (scores[next] < threshold) {
      break;
    }
    current = next;
  }
  return current;
}

/**
 * Enhanced background color detection using edge sampling
 */
function detectBackgroundColorEnhanced(imageData: ImageData): { r: number; g: number; b: number } {
  const { data, width, height } = imageData;
  const samples: { r: number; g: number; b: number; a: number }[] = [];

  // Sample from all four edges, not just corners
  const samplePoints: [number, number][] = [];

  // Top edge samples
  for (let x = 0; x < width; x += Math.max(1, Math.floor(width / 10))) {
    samplePoints.push([x, 0]);
  }
  // Bottom edge samples
  for (let x = 0; x < width; x += Math.max(1, Math.floor(width / 10))) {
    samplePoints.push([x, height - 1]);
  }
  // Left edge samples
  for (let y = 0; y < height; y += Math.max(1, Math.floor(height / 10))) {
    samplePoints.push([0, y]);
  }
  // Right edge samples
  for (let y = 0; y < height; y += Math.max(1, Math.floor(height / 10))) {
    samplePoints.push([width - 1, y]);
  }

  for (const [x, y] of samplePoints) {
    const idx = (y * width + x) * 4;
    samples.push({
      r: data[idx],
      g: data[idx + 1],
      b: data[idx + 2],
      a: data[idx + 3],
    });
  }

  // Find the most common color (mode) for better background detection
  // Group similar colors together
  const colorGroups: Map<string, { r: number; g: number; b: number; count: number }> = new Map();
  const tolerance = 30;

  for (const sample of samples) {
    // Skip transparent pixels
    if (sample.a < 128) continue;

    let foundGroup = false;
    for (const [, group] of colorGroups) {
      if (
        Math.abs(sample.r - group.r) < tolerance &&
        Math.abs(sample.g - group.g) < tolerance &&
        Math.abs(sample.b - group.b) < tolerance
      ) {
        // Update group average
        group.r = Math.round((group.r * group.count + sample.r) / (group.count + 1));
        group.g = Math.round((group.g * group.count + sample.g) / (group.count + 1));
        group.b = Math.round((group.b * group.count + sample.b) / (group.count + 1));
        group.count++;
        foundGroup = true;
        break;
      }
    }

    if (!foundGroup) {
      const key = `${sample.r}-${sample.g}-${sample.b}`;
      colorGroups.set(key, { r: sample.r, g: sample.g, b: sample.b, count: 1 });
    }
  }

  // Return the most common color group
  let maxCount = 0;
  let bgColor = { r: 255, g: 255, b: 255 }; // Default to white

  for (const [, group] of colorGroups) {
    if (group.count > maxCount) {
      maxCount = group.count;
      bgColor = { r: group.r, g: group.g, b: group.b };
    }
  }

  return bgColor;
}

/**
 * Detect horizontal separator lines (gaps between rows)
 */
function detectHorizontalSeparators(
  imageData: ImageData,
  bounds: { left: number; top: number; right: number; bottom: number },
  sensitivity: number
): number[] {
  const { data, width } = imageData;
  const bgColor = detectBackgroundColorEnhanced(imageData);
  const threshold = Math.floor(255 * sensitivity);
  const separators: number[] = [];

  // Scan each row within bounds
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

  // Merge consecutive separators into ranges
  return mergeSeparators(separators);
}

/**
 * Detect vertical separator lines (gaps between columns)
 */
function detectVerticalSeparators(
  imageData: ImageData,
  bounds: { left: number; top: number; right: number; bottom: number },
  sensitivity: number
): number[] {
  const { data, width } = imageData;
  const bgColor = detectBackgroundColorEnhanced(imageData);
  const threshold = Math.floor(255 * sensitivity);
  const separators: number[] = [];

  // Scan each column within bounds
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
      // Gap found, store center of previous range if it's significant
      if (end - start >= 1) {
        merged.push(Math.floor((start + end) / 2));
      }
      start = separators[i];
      end = separators[i];
    }
  }

  // Don't forget the last range
  if (end - start >= 1) {
    merged.push(Math.floor((start + end) / 2));
  }

  return merged;
}

/**
 * Calculate grid configuration from detected separators
 */
function calculateGridFromSeparators(
  _width: number,
  _height: number,
  bounds: { left: number; top: number; right: number; bottom: number },
  hSeparators: number[],
  vSeparators: number[],
  minCellSize: number
): DetectedGrid {
  // Filter separators that are at the edges (not between cells)
  const innerHSeps = hSeparators.filter(
    (y) => y > bounds.top + minCellSize && y < bounds.bottom - minCellSize
  );
  const innerVSeps = vSeparators.filter(
    (x) => x > bounds.left + minCellSize && x < bounds.right - minCellSize
  );

  // Calculate rows and cols
  const rows = innerHSeps.length + 1;
  const cols = innerVSeps.length + 1;

  // Calculate cell dimensions
  const contentWidth = bounds.right - bounds.left + 1;
  const contentHeight = bounds.bottom - bounds.top + 1;

  // Estimate gap sizes
  let gapX = 0;
  let gapY = 0;

  if (innerVSeps.length > 0) {
    // Calculate average gap from separator positions
    const cellWidth = contentWidth / cols;
    gapX = Math.max(0, Math.round(cellWidth - (contentWidth - (cols - 1) * 2) / cols));
  }

  if (innerHSeps.length > 0) {
    const cellHeight = contentHeight / rows;
    gapY = Math.max(0, Math.round(cellHeight - (contentHeight - (rows - 1) * 2) / rows));
  }

  const cellWidth = Math.floor((contentWidth - (cols - 1) * gapX) / cols);
  const cellHeight = Math.floor((contentHeight - (rows - 1) * gapY) / rows);

  // Calculate confidence based on how regular the grid is
  const confidence = calculateConfidence(
    innerHSeps,
    innerVSeps,
    bounds,
    cellWidth,
    cellHeight
  );

  return {
    rows,
    cols,
    offsetX: bounds.left,
    offsetY: bounds.top,
    gapX,
    gapY,
    cellWidth,
    cellHeight,
    confidence,
  };
}

/**
 * Calculate detection confidence
 */
function calculateConfidence(
  hSeps: number[],
  vSeps: number[],
  bounds: { left: number; top: number; right: number; bottom: number },
  _cellWidth: number,
  _cellHeight: number
): number {
  let score = 0.5; // Base score

  // Bonus for regular spacing
  if (hSeps.length > 0) {
    const expectedSpacing = (bounds.bottom - bounds.top + 1) / (hSeps.length + 1);
    const variance = hSeps.reduce((sum, y, i) => {
      const expected = bounds.top + expectedSpacing * (i + 1);
      return sum + Math.abs(y - expected);
    }, 0) / hSeps.length;
    score += Math.max(0, 0.25 - variance / expectedSpacing);
  }

  if (vSeps.length > 0) {
    const expectedSpacing = (bounds.right - bounds.left + 1) / (vSeps.length + 1);
    const variance = vSeps.reduce((sum, x, i) => {
      const expected = bounds.left + expectedSpacing * (i + 1);
      return sum + Math.abs(x - expected);
    }, 0) / vSeps.length;
    score += Math.max(0, 0.25 - variance / expectedSpacing);
  }

  return Math.min(1, Math.max(0, score));
}

/**
 * Identify individual cells and check if they're empty
 */
function identifyCells(
  imageData: ImageData,
  grid: DetectedGrid,
  bounds: { left: number; top: number; right: number; bottom: number },
  sensitivity: number
): DetectedCell[] {
  const { data, width } = imageData;
  const bgColor = detectBackgroundColorEnhanced(imageData);
  const threshold = Math.floor(255 * sensitivity);
  const cells: DetectedCell[] = [];

  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const x = bounds.left + col * (grid.cellWidth + grid.gapX);
      const y = bounds.top + row * (grid.cellHeight + grid.gapY);

      // Check if cell is empty
      let nonBgPixels = 0;
      const totalPixels = grid.cellWidth * grid.cellHeight;

      for (let cy = 0; cy < grid.cellHeight; cy++) {
        for (let cx = 0; cx < grid.cellWidth; cx++) {
          const px = x + cx;
          const py = y + cy;
          if (px >= width || py >= imageData.height) continue;

          const idx = (py * width + px) * 4;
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
            nonBgPixels++;
          }
        }
      }

      const isEmpty = nonBgPixels / totalPixels < 0.05; // Less than 5% content

      cells.push({
        x,
        y,
        width: grid.cellWidth,
        height: grid.cellHeight,
        isEmpty,
      });
    }
  }

  return cells;
}

/**
 * Try multiple detection strategies and return the best result
 */
export async function smartDetect(
  imageUrl: string
): Promise<DetectionResult> {
  // Try different sensitivity levels
  const sensitivities = [0.05, 0.1, 0.15, 0.2];
  let bestResult: DetectionResult | null = null;
  let bestConfidence = 0;

  for (const sensitivity of sensitivities) {
    try {
      const result = await detectGrid(imageUrl, { sensitivity });
      if (result.grid.confidence > bestConfidence) {
        bestConfidence = result.grid.confidence;
        bestResult = result;
      }
    } catch (e) {
      console.warn('Detection failed with sensitivity', sensitivity, e);
    }
  }

  if (!bestResult) {
    throw new Error('Failed to detect grid');
  }

  return bestResult;
}
