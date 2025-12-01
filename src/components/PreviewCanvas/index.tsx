import { useRef, useEffect, useState, useCallback } from 'react';
import type { GridConfig, ImageSize, SliceInfo } from '../../types';

interface PreviewCanvasProps {
  imageUrl: string;
  imageSize: ImageSize;
  gridConfig: GridConfig;
  onSliceInfoChange?: (slices: SliceInfo[]) => void;
  onGridConfigChange?: (config: GridConfig) => void;
}

type DragType = 'none' | 'offsetX' | 'offsetY' | 'right' | 'bottom';

const DRAG_THRESHOLD = 8; // pixels for hit detection

export default function PreviewCanvas({
  imageUrl,
  imageSize,
  gridConfig,
  onSliceInfoChange,
  onGridConfigChange,
}: PreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragType, setDragType] = useState<DragType>('none');
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [initialConfig, setInitialConfig] = useState<GridConfig>(gridConfig);

  // Calculate slice info
  const calculateSliceInfo = useCallback((): SliceInfo[] => {
    const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
    const { width, height } = imageSize;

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
  }, [gridConfig, imageSize]);

  // Get guide line positions (in canvas coordinates)
  const getGuideLines = useCallback(() => {
    const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
    const { width, height } = imageSize;

    const availableWidth = width - offsetX - (cols - 1) * gapX;
    const availableHeight = height - offsetY - (rows - 1) * gapY;
    const sliceWidth = Math.floor(availableWidth / cols);
    const sliceHeight = Math.floor(availableHeight / rows);

    return {
      // Left edge (offsetX)
      left: offsetX * scale,
      // Top edge (offsetY)
      top: offsetY * scale,
      // Right edge
      right: (offsetX + cols * sliceWidth + (cols - 1) * gapX) * scale,
      // Bottom edge
      bottom: (offsetY + rows * sliceHeight + (rows - 1) * gapY) * scale,
    };
  }, [gridConfig, imageSize, scale]);

  // Detect which guide line is being hovered
  const detectDragType = useCallback(
    (x: number, y: number): DragType => {
      const lines = getGuideLines();
      const canvas = canvasRef.current;
      if (!canvas) return 'none';

      // Check left edge (offsetX)
      if (Math.abs(x - lines.left) < DRAG_THRESHOLD && y >= lines.top && y <= lines.bottom) {
        return 'offsetX';
      }
      // Check top edge (offsetY)
      if (Math.abs(y - lines.top) < DRAG_THRESHOLD && x >= lines.left && x <= lines.right) {
        return 'offsetY';
      }
      // Check right edge
      if (Math.abs(x - lines.right) < DRAG_THRESHOLD && y >= lines.top && y <= lines.bottom) {
        return 'right';
      }
      // Check bottom edge
      if (Math.abs(y - lines.bottom) < DRAG_THRESHOLD && x >= lines.left && x <= lines.right) {
        return 'bottom';
      }

      return 'none';
    },
    [getGuideLines]
  );

  // Get cursor style based on drag type
  const getCursor = (type: DragType): string => {
    switch (type) {
      case 'offsetX':
      case 'right':
        return 'ew-resize';
      case 'offsetY':
      case 'bottom':
        return 'ns-resize';
      default:
        return 'default';
    }
  };

  // Handle mouse move for cursor and dragging
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (isDragging && onGridConfigChange) {
        const deltaX = (x - dragStart.x) / scale;
        const deltaY = (y - dragStart.y) / scale;

        let newConfig = { ...initialConfig };

        switch (dragType) {
          case 'offsetX':
            newConfig.offsetX = Math.max(0, Math.round(initialConfig.offsetX + deltaX));
            break;
          case 'offsetY':
            newConfig.offsetY = Math.max(0, Math.round(initialConfig.offsetY + deltaY));
            break;
          case 'right':
            // Adjust gap or offset from right side
            const newOffsetX = Math.max(0, Math.round(initialConfig.offsetX - deltaX));
            newConfig.offsetX = newOffsetX;
            break;
          case 'bottom':
            const newOffsetY = Math.max(0, Math.round(initialConfig.offsetY - deltaY));
            newConfig.offsetY = newOffsetY;
            break;
        }

        onGridConfigChange(newConfig);
      } else {
        // Update cursor based on hover
        const type = detectDragType(x, y);
        canvas.style.cursor = getCursor(type);
      }
    },
    [isDragging, dragStart, dragType, initialConfig, scale, onGridConfigChange, detectDragType]
  );

  // Handle mouse down
  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const type = detectDragType(x, y);
      if (type !== 'none') {
        setIsDragging(true);
        setDragType(type);
        setDragStart({ x, y });
        setInitialConfig({ ...gridConfig });
        e.preventDefault();
      }
    },
    [detectDragType, gridConfig]
  );

  // Handle mouse up
  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setDragType('none');
  }, []);

  // Handle mouse leave
  const handleMouseLeave = useCallback(() => {
    if (!isDragging) {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.style.cursor = 'default';
      }
    }
  }, [isDragging]);

  // Add global mouse up listener
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      setIsDragging(false);
      setDragType('none');
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, []);

  // Draw canvas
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
      setScale(newScale);

      // Set canvas size
      canvas.width = img.width * newScale;
      canvas.height = img.height * newScale;

      // Draw image
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Draw grid lines
      const slices = calculateSliceInfo();

      // Draw semi-transparent overlay for each slice
      slices.forEach((slice) => {
        const x = slice.x * newScale;
        const y = slice.y * newScale;
        const w = slice.width * newScale;
        const h = slice.height * newScale;

        // Alternating colors for better visibility
        const isEven = (slice.row + slice.col) % 2 === 0;
        ctx.fillStyle = isEven ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.15)';
        ctx.fillRect(x, y, w, h);
      });

      // Draw slice rectangles with solid bright lines (with shadow for contrast)
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 1;
      ctx.strokeStyle = 'rgba(59, 130, 246, 1)';
      ctx.lineWidth = 2;
      ctx.setLineDash([]);

      slices.forEach((slice) => {
        ctx.strokeRect(
          slice.x * newScale,
          slice.y * newScale,
          slice.width * newScale,
          slice.height * newScale
        );
      });

      // Reset shadow
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // Draw draggable guide lines (solid, thicker)
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)'; // Red color for draggable lines
      ctx.lineWidth = 3;

      const lines = {
        left: gridConfig.offsetX * newScale,
        top: gridConfig.offsetY * newScale,
        right:
          (gridConfig.offsetX +
            gridConfig.cols *
              Math.floor(
                (imageSize.width - gridConfig.offsetX - (gridConfig.cols - 1) * gridConfig.gapX) /
                  gridConfig.cols
              ) +
            (gridConfig.cols - 1) * gridConfig.gapX) *
          newScale,
        bottom:
          (gridConfig.offsetY +
            gridConfig.rows *
              Math.floor(
                (imageSize.height - gridConfig.offsetY - (gridConfig.rows - 1) * gridConfig.gapY) /
                  gridConfig.rows
              ) +
            (gridConfig.rows - 1) * gridConfig.gapY) *
          newScale,
      };

      // Left line (offsetX)
      ctx.beginPath();
      ctx.moveTo(lines.left, 0);
      ctx.lineTo(lines.left, canvas.height);
      ctx.stroke();

      // Top line (offsetY)
      ctx.beginPath();
      ctx.moveTo(0, lines.top);
      ctx.lineTo(canvas.width, lines.top);
      ctx.stroke();

      // Draw drag handles
      ctx.fillStyle = 'rgba(239, 68, 68, 1)';

      // Left handle
      ctx.beginPath();
      ctx.arc(lines.left, canvas.height / 2, 6, 0, Math.PI * 2);
      ctx.fill();

      // Top handle
      ctx.beginPath();
      ctx.arc(canvas.width / 2, lines.top, 6, 0, Math.PI * 2);
      ctx.fill();

      // Draw slice numbers
      ctx.fillStyle = 'rgba(59, 130, 246, 0.9)';
      ctx.font = `${Math.max(10, 12 * newScale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      slices.forEach((slice) => {
        const centerX = (slice.x + slice.width / 2) * newScale;
        const centerY = (slice.y + slice.height / 2) * newScale;

        const radius = Math.max(8, 10 * newScale);
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.8)';
        ctx.fill();

        ctx.fillStyle = 'white';
        ctx.fillText(String(slice.index + 1), centerX, centerY);
      });

      // Notify parent about slice info
      onSliceInfoChange?.(slices);
    };
    img.src = imageUrl;
  }, [imageUrl, imageSize, gridConfig, calculateSliceInfo, onSliceInfoChange]);

  return (
    <div ref={containerRef} className="w-full flex flex-col items-center gap-2">
      <canvas
        ref={canvasRef}
        className="border border-gray-200 rounded-lg shadow-sm"
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      />
      <div className="text-xs text-gray-500 flex items-center gap-4">
        <span className="flex items-center gap-1">
          <span className="w-3 h-1 bg-red-500 inline-block rounded"></span>
          Drag red lines to adjust offset
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-1 bg-blue-500 inline-block rounded"></span>
          Grid lines
        </span>
      </div>
    </div>
  );
}
