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

      // Convert to blob
      const blob = await canvasToBlob(canvas, mimeType);
      const dataUrl = canvas.toDataURL(mimeType);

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

