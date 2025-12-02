import { computeGradientMagnitude, computeLuma, detectBackgroundColorEnhanced } from './imageAnalysis';

export interface DetectedElement {
  x: number;
  y: number;
  width: number;
  height: number;
  area: number;
  confidence: number;
}

export interface ElementExtractionResult {
  elements: DetectedElement[];
  bounds: { left: number; top: number; right: number; bottom: number };
}

export interface ElementExtractionOptions {
  sensitivity?: number;
  minArea?: number;
  padding?: number;
  maxElements?: number;
  mergeDistance?: number;
}

export async function extractElements(
  imageUrl: string,
  options: ElementExtractionOptions = {}
): Promise<ElementExtractionResult> {
  const {
    sensitivity = 0.12,
    minArea = 80,
    padding = 2,
    maxElements = 500,
    mergeDistance,
  } = options;

  const img = await loadImage(imageUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context not available');
  }
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const autoMergeDistance = Math.max(
    2,
    Math.round(Math.min(imageData.width, imageData.height) * 0.005)
  );
  const effectiveMergeDistance = mergeDistance ?? autoMergeDistance;

  const maskResult = buildContentMask(imageData, sensitivity);
  if (!maskResult.hasContent) {
    return {
      elements: [],
      bounds: {
        left: 0,
        top: 0,
        right: imageData.width - 1,
        bottom: imageData.height - 1,
      },
    };
  }

  const elements = detectComponents(
    maskResult.mask,
    imageData.width,
    imageData.height,
    maskResult.bounds,
    minArea,
    padding,
    maxElements,
    effectiveMergeDistance
  );

  return {
    elements,
    bounds: maskResult.bounds,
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

function buildContentMask(
  imageData: ImageData,
  sensitivity: number
): { mask: Uint8Array; bounds: { left: number; top: number; right: number; bottom: number }; hasContent: boolean } {
  const { data, width, height } = imageData;
  const mask = new Uint8Array(width * height);
  const bounds = {
    left: width - 1,
    top: height - 1,
    right: 0,
    bottom: 0,
  };

  const bgColor = detectBackgroundColorEnhanced(imageData);
  const alphaThreshold = Math.max(8, Math.floor(255 * sensitivity * 0.4));
  const colorThreshold = Math.max(15, Math.floor(255 * sensitivity));
  const gradientThreshold = Math.max(10, Math.floor(255 * Math.min(0.3 + sensitivity, 0.9)));

  let hasContent = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixelIndex = y * width + x;
      const dataIndex = pixelIndex * 4;
      const r = data[dataIndex];
      const g = data[dataIndex + 1];
      const b = data[dataIndex + 2];
      const a = data[dataIndex + 3];

      if (a < alphaThreshold) continue;

      const colorDiff = Math.sqrt(
        Math.pow(r - bgColor.r, 2) +
        Math.pow(g - bgColor.g, 2) +
        Math.pow(b - bgColor.b, 2)
      );

      const centerLuma = computeLuma(r, g, b, a);
      const gradient = computeGradientMagnitude(data, width, height, x, y, centerLuma);

      if (colorDiff > colorThreshold || gradient > gradientThreshold) {
        mask[pixelIndex] = 1;
        hasContent = true;
        if (x < bounds.left) bounds.left = x;
        if (y < bounds.top) bounds.top = y;
        if (x > bounds.right) bounds.right = x;
        if (y > bounds.bottom) bounds.bottom = y;
      }
    }
  }

  if (!hasContent) {
    return {
      mask,
      bounds: {
        left: 0,
        top: 0,
        right: width - 1,
        bottom: height - 1,
      },
      hasContent: false,
    };
  }

  return {
    mask,
    bounds,
    hasContent: true,
  };
}

function detectComponents(
  mask: Uint8Array,
  width: number,
  height: number,
  bounds: { left: number; top: number; right: number; bottom: number },
  minArea: number,
  padding: number,
  maxElements: number,
  mergeDistance: number
): DetectedElement[] {
  const visited = new Uint8Array(mask.length);
  const elements: DetectedElement[] = [];
  const queue = new Uint32Array(width * height);

  for (let y = bounds.top; y <= bounds.bottom; y++) {
    for (let x = bounds.left; x <= bounds.right; x++) {
      const index = y * width + x;
      if (!mask[index] || visited[index]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = index;
      visited[index] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (head < tail) {
        const currentIndex = queue[head++];
        const cy = Math.floor(currentIndex / width);
        const cx = currentIndex - cy * width;
        area++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // Left neighbor
        if (cx > 0) {
          const neighbor = currentIndex - 1;
          if (!visited[neighbor] && mask[neighbor]) {
            const nx = cx - 1;
            if (nx >= bounds.left) {
              visited[neighbor] = 1;
              queue[tail++] = neighbor;
            }
          }
        }

        // Right neighbor
        if (cx < width - 1) {
          const neighbor = currentIndex + 1;
          if (!visited[neighbor] && mask[neighbor]) {
            const nx = cx + 1;
            if (nx <= bounds.right) {
              visited[neighbor] = 1;
              queue[tail++] = neighbor;
            }
          }
        }

        // Up neighbor
        if (cy > 0) {
          const neighbor = currentIndex - width;
          if (!visited[neighbor] && mask[neighbor]) {
            const ny = cy - 1;
            if (ny >= bounds.top) {
              visited[neighbor] = 1;
              queue[tail++] = neighbor;
            }
          }
        }

        // Down neighbor
        if (cy < height - 1) {
          const neighbor = currentIndex + width;
          if (!visited[neighbor] && mask[neighbor]) {
            const ny = cy + 1;
            if (ny <= bounds.bottom) {
              visited[neighbor] = 1;
              queue[tail++] = neighbor;
            }
          }
        }
      }

      if (area < minArea) continue;

      const paddedLeft = Math.max(0, minX - padding);
      const paddedTop = Math.max(0, minY - padding);
      const paddedRight = Math.min(width - 1, maxX + padding);
      const paddedBottom = Math.min(height - 1, maxY + padding);

      const elementWidth = paddedRight - paddedLeft + 1;
      const elementHeight = paddedBottom - paddedTop + 1;
      const confidence = Math.min(1, area / (elementWidth * elementHeight));

      elements.push({
        x: paddedLeft,
        y: paddedTop,
        width: elementWidth,
        height: elementHeight,
        area,
        confidence,
      });
    }
  }

  const limitedElements = elements.length > maxElements ? elements.slice(0, maxElements) : elements;
  const mergedElements = mergeElements(limitedElements, mergeDistance);

  mergedElements.sort((a, b) => {
    if (a.y === b.y) {
      return a.x - b.x;
    }
    return a.y - b.y;
  });

  return mergedElements;
}

function mergeElements(elements: DetectedElement[], mergeDistance: number): DetectedElement[] {
  const merged: DetectedElement[] = [];

  const pad = Math.max(0, mergeDistance);
  const expand = (value: number) => Math.max(0, value - pad);
  const expandRight = (x: number, width: number) => x + width - 1 + pad;
  const expandBottom = (y: number, height: number) => y + height - 1 + pad;

  const overlaps = (a: DetectedElement, b: DetectedElement): boolean => {
    const aLeft = expand(a.x);
    const aTop = expand(a.y);
    const aRight = expandRight(a.x, a.width);
    const aBottom = expandBottom(a.y, a.height);

    const bLeft = expand(b.x);
    const bTop = expand(b.y);
    const bRight = expandRight(b.x, b.width);
    const bBottom = expandBottom(b.y, b.height);

    return !(
      aRight < bLeft ||
      aLeft > bRight ||
      aBottom < bTop ||
      aTop > bBottom
    );
  };

  for (const element of elements) {
    let target: DetectedElement | null = null;
    for (const existing of merged) {
      if (overlaps(existing, element)) {
        target = existing;
        break;
      }
    }

    if (!target) {
      merged.push({ ...element });
      continue;
    }

    const nextLeft = Math.min(target.x, element.x);
    const nextTop = Math.min(target.y, element.y);
    const nextRight = Math.max(target.x + target.width - 1, element.x + element.width - 1);
    const nextBottom = Math.max(target.y + target.height - 1, element.y + element.height - 1);

    target.x = nextLeft;
    target.y = nextTop;
    target.width = nextRight - nextLeft + 1;
    target.height = nextBottom - nextTop + 1;
    target.area += element.area;
    target.confidence = Math.min(1, target.area / (target.width * target.height));
  }

  return merged;
}
