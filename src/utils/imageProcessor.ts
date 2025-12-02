import type { GridConfig, ImageSize, SliceResult } from '../types';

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
    width: Math.floor(availableWidth / cols),
    height: Math.floor(availableHeight / rows),
  };
}

/**
 * Slice the image based on grid configuration
 */
export async function sliceImage(
  imageUrl: string,
  imageSize: ImageSize,
  gridConfig: GridConfig,
  outputFormat: 'png' | 'jpeg' | 'webp' = 'png'
): Promise<SliceResult[]> {
  const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
  const { width: sliceWidth, height: sliceHeight } = calculateSliceDimensions(
    imageSize,
    gridConfig
  );

  // Load the image
  const img = await loadImage(imageUrl);

  const results: SliceResult[] = [];
  const mimeType = `image/${outputFormat}`;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = offsetX + col * (sliceWidth + gapX);
      const y = offsetY + row * (sliceHeight + gapY);

      // Create canvas for this slice
      const canvas = document.createElement('canvas');
      canvas.width = sliceWidth;
      canvas.height = sliceHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to get canvas context');

      // Draw the slice
      ctx.drawImage(
        img,
        x,
        y,
        sliceWidth,
        sliceHeight,
        0,
        0,
        sliceWidth,
        sliceHeight
      );

      // Apply content centering if enabled
      let finalCanvas = canvas;
      if (gridConfig.centerContent) {
        finalCanvas = centerCanvasContent(canvas, gridConfig.alphaThreshold ?? 10);
      }

      // Convert to blob
      const blob = await canvasToBlob(finalCanvas, mimeType);
      const dataUrl = finalCanvas.toDataURL(mimeType);

      results.push({
        index: row * cols + col,
        row,
        col,
        blob,
        dataUrl,
        width: sliceWidth,
        height: sliceHeight,
      });
    }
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

/**
 * Bounding box for content detection
 */
interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

/**
 * Detect the bounding box of non-transparent content in image data
 */
function detectContentBounds(
  imageData: ImageData,
  alphaThreshold: number = 10
): BoundingBox | null {
  const { data, width, height } = imageData;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let hasContent = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const alpha = data[idx + 3];

      if (alpha > alphaThreshold) {
        hasContent = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!hasContent) {
    return null;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/**
 * Center the content of a canvas within the same dimensions
 */
function centerCanvasContent(
  sourceCanvas: HTMLCanvasElement,
  alphaThreshold: number = 10
): HTMLCanvasElement {
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return sourceCanvas;

  const imageData = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const bounds = detectContentBounds(imageData, alphaThreshold);

  // If no content detected, return original
  if (!bounds) return sourceCanvas;

  // Create new canvas with same dimensions
  const resultCanvas = document.createElement('canvas');
  resultCanvas.width = sourceCanvas.width;
  resultCanvas.height = sourceCanvas.height;
  const resultCtx = resultCanvas.getContext('2d');
  if (!resultCtx) return sourceCanvas;

  // Calculate centering offsets
  const contentCenterX = bounds.minX + bounds.width / 2;
  const contentCenterY = bounds.minY + bounds.height / 2;
  const canvasCenterX = sourceCanvas.width / 2;
  const canvasCenterY = sourceCanvas.height / 2;

  const offsetX = canvasCenterX - contentCenterX;
  const offsetY = canvasCenterY - contentCenterY;

  // Draw the original content centered
  resultCtx.drawImage(sourceCanvas, offsetX, offsetY);

  return resultCanvas;
}
