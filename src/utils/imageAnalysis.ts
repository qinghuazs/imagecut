export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Enhanced background color detection using edge sampling.
 */
export function detectBackgroundColorEnhanced(imageData: ImageData): RGBColor {
  const { data, width, height } = imageData;
  const samples: { r: number; g: number; b: number; a: number }[] = [];

  const samplePoints: [number, number][] = [];
  const stepX = Math.max(1, Math.floor(width / 10));
  const stepY = Math.max(1, Math.floor(height / 10));

  for (let x = 0; x < width; x += stepX) {
    samplePoints.push([x, 0]);
    samplePoints.push([x, height - 1]);
  }
  for (let y = 0; y < height; y += stepY) {
    samplePoints.push([0, y]);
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

  const colorGroups: Map<string, { r: number; g: number; b: number; count: number }> = new Map();
  const tolerance = 30;

  for (const sample of samples) {
    if (sample.a < 128) continue;

    let foundGroup = false;
    for (const [, group] of colorGroups) {
      if (
        Math.abs(sample.r - group.r) < tolerance &&
        Math.abs(sample.g - group.g) < tolerance &&
        Math.abs(sample.b - group.b) < tolerance
      ) {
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

  let maxCount = 0;
  let bgColor: RGBColor = { r: 255, g: 255, b: 255 };

  for (const [, group] of colorGroups) {
    if (group.count > maxCount) {
      maxCount = group.count;
      bgColor = { r: group.r, g: group.g, b: group.b };
    }
  }

  return bgColor;
}

/**
 * Compute perceptual luma using Rec. 709 weights.
 */
export function computeLuma(r: number, g: number, b: number, a: number): number {
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luma * (a / 255);
}

function computeLumaAt(data: Uint8ClampedArray, idx: number): number {
  return computeLuma(data[idx], data[idx + 1], data[idx + 2], data[idx + 3]);
}

/**
 * Compute a simple gradient magnitude around the given pixel.
 */
export function computeGradientMagnitude(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  centerLuma?: number
): number {
  const idx = (y * width + x) * 4;
  const center = centerLuma ?? computeLumaAt(data, idx);
  const leftIdx = x > 0 ? idx - 4 : idx;
  const rightIdx = x < width - 1 ? idx + 4 : idx;
  const upIdx = y > 0 ? idx - width * 4 : idx;
  const downIdx = y < height - 1 ? idx + width * 4 : idx;

  const leftLuma = x > 0 ? computeLumaAt(data, leftIdx) : center;
  const rightLuma = x < width - 1 ? computeLumaAt(data, rightIdx) : center;
  const upLuma = y > 0 ? computeLumaAt(data, upIdx) : center;
  const downLuma = y < height - 1 ? computeLumaAt(data, downIdx) : center;

  const gradX = Math.abs(rightLuma - leftLuma);
  const gradY = Math.abs(downLuma - upLuma);
  return Math.max(gradX, gradY);
}
