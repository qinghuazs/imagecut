import type { GridConfig, ImageSize, SliceInfo, SliceResult } from '../types';

export interface SliceImageOptions {
  outputFormat?: 'png' | 'jpeg' | 'webp';
  rowBoundaries?: number[];
  colBoundaries?: number[];
}

/**
 * Calculate slice dimensions based on grid config and image size
 */
export function calculateSliceDimensions(
  imageSize: ImageSize,
  gridConfig: GridConfig
): { width: number; height: number } {
  const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
  const { width, height } = imageSize;

  const availableWidth = width - offsetX - (cols - 1) * gapX;
  const availableHeight = height - offsetY - (rows - 1) * gapY;

  return {
    width: Math.max(0, Math.floor(availableWidth / cols)),
    height: Math.max(0, Math.floor(availableHeight / rows)),
  };
}

export function generateSlicesFromConfig(
  imageSize: ImageSize,
  gridConfig: GridConfig
): SliceInfo[] {
  const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
  const { width: sliceWidth, height: sliceHeight } = calculateSliceDimensions(imageSize, gridConfig);
  const slices: SliceInfo[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = offsetX + col * (sliceWidth + gapX);
      const y = offsetY + row * (sliceHeight + gapY);

      slices.push({
        index: row * cols + col,
        row,
        col,
        x,
        y,
        width: sliceWidth,
        height: sliceHeight,
      });
    }
  }

  return slices;
}

export function generateSlicesFromBoundaries(
  rowBoundaries: number[],
  colBoundaries: number[]
): SliceInfo[] {
  if (rowBoundaries.length < 2 || colBoundaries.length < 2) return [];

  const rows = rowBoundaries.length - 1;
  const cols = colBoundaries.length - 1;
  const slices: SliceInfo[] = [];

  // Ensure boundaries are sorted to avoid negative widths/heights
  const sortedRowBounds = [...rowBoundaries].sort((a, b) => a - b);
  const sortedColBounds = [...colBoundaries].sort((a, b) => a - b);

  for (let row = 0; row < rows; row++) {
    const top = sortedRowBounds[row];
    const bottom = sortedRowBounds[row + 1];
    const height = Math.max(0, Math.round(bottom - top));

    if (height <= 0) continue;

    for (let col = 0; col < cols; col++) {
      const left = sortedColBounds[col];
      const right = sortedColBounds[col + 1];
      const width = Math.max(0, Math.round(right - left));

      if (width <= 0) continue;

      slices.push({
        index: row * cols + col,
        row,
        col,
        x: Math.round(left),
        y: Math.round(top),
        width,
        height,
      });
    }
  }

  return slices;
}

/**
 * Slice the image based on grid configuration
 */
export async function sliceImage(
  imageUrl: string,
  imageSize: ImageSize,
  gridConfig: GridConfig,
  options: SliceImageOptions = {}
): Promise<SliceResult[]> {
  const { outputFormat = 'png', rowBoundaries, colBoundaries } = options;
  const fallbackSlices = generateSlicesFromConfig(imageSize, gridConfig);
  const customSlices =
    rowBoundaries && colBoundaries && rowBoundaries.length > 1 && colBoundaries.length > 1
      ? generateSlicesFromBoundaries(rowBoundaries, colBoundaries)
      : [];
  const sliceDefinitions = customSlices.length > 0 ? customSlices : fallbackSlices;

  // Load the image
  const img = await loadImage(imageUrl);

  const results: SliceResult[] = [];
  const mimeType = `image/${outputFormat}`;

  for (const slice of sliceDefinitions) {
    const canvas = document.createElement('canvas');
    const safeX = Math.max(0, Math.round(slice.x));
    const safeY = Math.max(0, Math.round(slice.y));
    const rawWidth = Math.max(1, Math.round(slice.width));
    const rawHeight = Math.max(1, Math.round(slice.height));
    const safeWidth = Math.max(1, Math.min(rawWidth, imageSize.width - safeX));
    const safeHeight = Math.max(1, Math.min(rawHeight, imageSize.height - safeY));

    if (safeWidth <= 0 || safeHeight <= 0) continue;

    canvas.width = safeWidth;
    canvas.height = safeHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get canvas context');

    ctx.drawImage(img, safeX, safeY, safeWidth, safeHeight, 0, 0, safeWidth, safeHeight);

    const blob = await canvasToBlob(canvas, mimeType);
    const dataUrl = canvas.toDataURL(mimeType);

    results.push({
      index: slice.index,
      row: slice.row,
      col: slice.col,
      blob,
      dataUrl,
      width: safeWidth,
      height: safeHeight,
    });
  }

  return results;
}

/**
 * Load an image from URL
 */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = url;
  });
}

/**
 * Convert canvas to blob
 */
function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to create blob'));
        }
      },
      mimeType,
      0.95
    );
  });
}
