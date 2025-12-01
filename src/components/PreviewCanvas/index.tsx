import { useRef, useEffect } from 'react';
import type { GridConfig, ImageSize, SliceInfo } from '../../types';

interface PreviewCanvasProps {
  imageUrl: string;
  imageSize: ImageSize;
  gridConfig: GridConfig;
  onSliceInfoChange?: (slices: SliceInfo[]) => void;
}

export default function PreviewCanvas({
  imageUrl,
  imageSize,
  gridConfig,
  onSliceInfoChange,
}: PreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Calculate slice info
  const calculateSliceInfo = (): SliceInfo[] => {
    const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
    const { width, height } = imageSize;

    // Calculate available area
    const availableWidth = width - offsetX - (cols - 1) * gapX;
    const availableHeight = height - offsetY - (rows - 1) * gapY;

    const sliceWidth = Math.floor(availableWidth / cols);
    const sliceHeight = Math.floor(availableHeight / rows);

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
  };

  // Draw grid overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !imageUrl) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      // Calculate scale to fit container
      const containerWidth = container.clientWidth;
      const maxHeight = 500;
      const scaleX = containerWidth / img.width;
      const scaleY = maxHeight / img.height;
      const newScale = Math.min(scaleX, scaleY, 1);

      // Set canvas size
      canvas.width = img.width * newScale;
      canvas.height = img.height * newScale;

      // Draw image
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Draw grid lines
      const slices = calculateSliceInfo();

      ctx.strokeStyle = 'rgba(59, 130, 246, 0.8)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);

      slices.forEach((slice) => {
        ctx.strokeRect(
          slice.x * newScale,
          slice.y * newScale,
          slice.width * newScale,
          slice.height * newScale
        );
      });

      // Draw slice numbers
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.9)';
      ctx.font = `${Math.max(12, 14 * newScale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      slices.forEach((slice) => {
        const centerX = (slice.x + slice.width / 2) * newScale;
        const centerY = (slice.y + slice.height / 2) * newScale;

        // Draw background circle
        const radius = Math.max(10, 12 * newScale);
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.8)';
        ctx.fill();

        // Draw number
        ctx.fillStyle = 'white';
        ctx.fillText(String(slice.index + 1), centerX, centerY);
      });

      // Notify parent about slice info
      onSliceInfoChange?.(slices);
    };
    img.src = imageUrl;
  }, [imageUrl, imageSize, gridConfig]);

  return (
    <div ref={containerRef} className="w-full flex justify-center">
      <canvas
        ref={canvasRef}
        className="border border-gray-200 rounded-lg shadow-sm"
      />
    </div>
  );
}
