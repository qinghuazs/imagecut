import { useRef, useEffect, useState, useCallback } from 'react';
import type { GridConfig, ImageSize, SliceInfo } from '../../types';
import {
  generateSlicesFromBoundaries,
  generateSlicesFromConfig,
} from '../../utils/imageProcessor';
import Ruler, { RULER_SIZE } from '../Ruler';
import { useTheme } from '../../theme';
import { useI18n } from '../../i18n';

interface PreviewCanvasProps {
  imageUrl: string;
  imageSize: ImageSize;
  gridConfig: GridConfig;
  onSliceInfoChange?: (slices: SliceInfo[]) => void;
  onGridConfigChange?: (config: GridConfig) => void;
  // New props for boundary line adjustments
  rowBoundaries?: number[];
  colBoundaries?: number[];
  onRowBoundariesChange?: (boundaries: number[]) => void;
  onColBoundariesChange?: (boundaries: number[]) => void;
}

type DragType = 'none' | 'offsetX' | 'offsetY' | 'right' | 'bottom';

const DRAG_THRESHOLD = 8; // pixels for hit detection

export default function PreviewCanvas({
  imageUrl,
  imageSize,
  gridConfig,
  onSliceInfoChange,
  onGridConfigChange,
  rowBoundaries,
  colBoundaries,
  onRowBoundariesChange,
  onColBoundariesChange,
}: PreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { isDark } = useTheme();
  const { t } = useI18n();
  const [scale, setScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragType, setDragType] = useState<DragType>('none');
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [initialConfig, setInitialConfig] = useState<GridConfig>(gridConfig);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [draggingLine, setDraggingLine] = useState<{
    axis: 'row' | 'col';
    index: number;
    rect: DOMRect;
  } | null>(null);

  // Check if we have boundary arrays to use
  const hasBoundaries = rowBoundaries && colBoundaries && rowBoundaries.length > 0 && colBoundaries.length > 0;

  const calculateSliceInfo = useCallback(() => {
    if (hasBoundaries && rowBoundaries && colBoundaries) {
      return generateSlicesFromBoundaries(rowBoundaries, colBoundaries);
    }
    return generateSlicesFromConfig(imageSize, gridConfig);
  }, [hasBoundaries, rowBoundaries, colBoundaries, imageSize, gridConfig]);

  // Handle boundary line dragging
  const handleBoundaryChange = useCallback(
    (axis: 'row' | 'col', index: number, nextValue: number) => {
      if (!rowBoundaries || !colBoundaries) return;

      const boundaries = axis === 'row' ? [...rowBoundaries] : [...colBoundaries];
      if (!boundaries.length) return;

      const limit = axis === 'row' ? imageSize.height : imageSize.width;
      const min = index === 0 ? 0 : boundaries[index - 1] + 1;
      const max = index === boundaries.length - 1 ? limit : boundaries[index + 1] - 1;

      if (max <= min) return;

      const clampedValue = Math.max(min, Math.min(max, nextValue));
      boundaries[index] = clampedValue;

      if (axis === 'row') {
        onRowBoundariesChange?.(boundaries);
      } else {
        onColBoundariesChange?.(boundaries);
      }
    },
    [rowBoundaries, colBoundaries, imageSize, onRowBoundariesChange, onColBoundariesChange]
  );

  // Handle boundary line drag events
  useEffect(() => {
    if (!draggingLine || !canvasRef.current) return;

    const handleMove = (event: MouseEvent) => {
      if (scale <= 0) return;
      const { rect, axis, index } = draggingLine;
      const pos =
        axis === 'row'
          ? Math.max(0, event.clientY - rect.top)
          : Math.max(0, event.clientX - rect.left);
      const value = Math.round(pos / scale);
      handleBoundaryChange(axis, index, value);
    };

    const handleUp = () => {
      setDraggingLine(null);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [draggingLine, scale, handleBoundaryChange]);

  // Get guide line positions (in canvas coordinates) for offset drag
  const getGuideLines = useCallback(() => {
    const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
    const { width, height } = imageSize;

    const availableWidth = width - offsetX - (cols - 1) * gapX;
    const availableHeight = height - offsetY - (rows - 1) * gapY;
    const sliceWidth = Math.floor(availableWidth / cols);
    const sliceHeight = Math.floor(availableHeight / rows);

    return {
      left: offsetX * scale,
      top: offsetY * scale,
      right: (offsetX + cols * sliceWidth + (cols - 1) * gapX) * scale,
      bottom: (offsetY + rows * sliceHeight + (rows - 1) * gapY) * scale,
    };
  }, [gridConfig, imageSize, scale]);

  // Detect which guide line is being hovered (for offset drag only when no boundaries)
  const detectDragType = useCallback(
    (x: number, y: number): DragType => {
      if (hasBoundaries) return 'none'; // Disable offset drag when using boundaries

      const lines = getGuideLines();
      const canvas = canvasRef.current;
      if (!canvas) return 'none';

      if (Math.abs(x - lines.left) < DRAG_THRESHOLD && y >= lines.top && y <= lines.bottom) {
        return 'offsetX';
      }
      if (Math.abs(y - lines.top) < DRAG_THRESHOLD && x >= lines.left && x <= lines.right) {
        return 'offsetY';
      }
      if (Math.abs(x - lines.right) < DRAG_THRESHOLD && y >= lines.top && y <= lines.bottom) {
        return 'right';
      }
      if (Math.abs(y - lines.bottom) < DRAG_THRESHOLD && x >= lines.left && x <= lines.right) {
        return 'bottom';
      }

      return 'none';
    },
    [hasBoundaries, getGuideLines]
  );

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

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (isDragging && onGridConfigChange && !hasBoundaries) {
        const deltaX = (x - dragStart.x) / scale;
        const deltaY = (y - dragStart.y) / scale;

        const newConfig = { ...initialConfig };

        switch (dragType) {
          case 'offsetX':
            newConfig.offsetX = Math.max(0, Math.round(initialConfig.offsetX + deltaX));
            break;
          case 'offsetY':
            newConfig.offsetY = Math.max(0, Math.round(initialConfig.offsetY + deltaY));
            break;
          case 'right':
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
        const type = detectDragType(x, y);
        canvas.style.cursor = getCursor(type);
      }
    },
    [isDragging, dragStart, dragType, initialConfig, scale, onGridConfigChange, detectDragType, hasBoundaries]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (hasBoundaries) return; // Disable offset drag when using boundaries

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
    [detectDragType, gridConfig, hasBoundaries]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setDragType('none');
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (!isDragging) {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.style.cursor = 'default';
      }
    }
  }, [isDragging]);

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
      const containerWidth = container.clientWidth;
      const maxHeight = 500;
      const scaleX = containerWidth / img.width;
      const scaleY = maxHeight / img.height;
      const newScale = Math.min(scaleX, scaleY, 1);
      setScale(newScale);

      canvas.width = img.width * newScale;
      canvas.height = img.height * newScale;
      setCanvasSize({ width: canvas.width, height: canvas.height });

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const slices = calculateSliceInfo();

      // Draw semi-transparent overlay for each slice
      slices.forEach((slice) => {
        const x = slice.x * newScale;
        const y = slice.y * newScale;
        const w = slice.width * newScale;
        const h = slice.height * newScale;

        const isEven = (slice.row + slice.col) % 2 === 0;
        ctx.fillStyle = isEven ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.15)';
        ctx.fillRect(x, y, w, h);
      });

      // Draw slice rectangles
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

      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // Draw draggable guide lines only when NOT using boundaries
      if (!hasBoundaries) {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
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

        ctx.beginPath();
        ctx.moveTo(lines.left, 0);
        ctx.lineTo(lines.left, canvas.height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, lines.top);
        ctx.lineTo(canvas.width, lines.top);
        ctx.stroke();

        ctx.fillStyle = 'rgba(239, 68, 68, 1)';

        ctx.beginPath();
        ctx.arc(lines.left, canvas.height / 2, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(canvas.width / 2, lines.top, 6, 0, Math.PI * 2);
        ctx.fill();
      }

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

      onSliceInfoChange?.(slices);
    };
    img.src = imageUrl;
  }, [imageUrl, imageSize, gridConfig, calculateSliceInfo, onSliceInfoChange, hasBoundaries, rowBoundaries, colBoundaries]);

  return (
    <div ref={containerRef} className="w-full flex flex-col items-center gap-2">
      {/* Ruler container with canvas */}
      <div
        className={`relative border rounded-lg shadow-sm overflow-hidden ${isDark ? 'border-gray-600 bg-gray-800' : 'border-gray-200 bg-white'}`}
        style={{
          width: (canvasSize.width || 0) + RULER_SIZE,
          height: (canvasSize.height || 0) + RULER_SIZE,
        }}
      >
        {/* Corner square */}
        <div
          className={`absolute top-0 left-0 ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-gray-100 border-gray-200'} border-r border-b flex items-center justify-center`}
          style={{ width: RULER_SIZE, height: RULER_SIZE }}
        >
          <span className={`text-[8px] ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>px</span>
        </div>

        {/* Horizontal ruler (top) */}
        {canvasSize.width > 0 && (
          <div className="absolute top-0" style={{ left: RULER_SIZE }}>
            <Ruler
              orientation="horizontal"
              length={canvasSize.width}
              imageLength={imageSize.width}
              scale={scale}
            />
          </div>
        )}

        {/* Vertical ruler (left) */}
        {canvasSize.height > 0 && (
          <div className="absolute left-0" style={{ top: RULER_SIZE }}>
            <Ruler
              orientation="vertical"
              length={canvasSize.height}
              imageLength={imageSize.height}
              scale={scale}
            />
          </div>
        )}

        {/* Canvas area */}
        <div
          className="absolute"
          style={{
            top: RULER_SIZE,
            left: RULER_SIZE,
            width: canvasSize.width || '100%',
            height: canvasSize.height || 'auto',
          }}
        >
          <canvas
            ref={canvasRef}
            className="block w-full h-full"
            onMouseMove={handleMouseMove}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            style={{ touchAction: 'none' }}
          />
          {/* Draggable boundary lines overlay */}
          {hasBoundaries && rowBoundaries && colBoundaries && (
            <div className="absolute inset-0" style={{ cursor: draggingLine ? 'grabbing' : 'default' }}>
              {/* Horizontal lines (row boundaries) */}
              {rowBoundaries.map((value, idx) => {
                const top = value * scale;
                return (
                  <div
                    key={`row-line-${idx}`}
                    className="absolute left-0 right-0"
                    style={{ top: top - 1 }}
                  >
                    <div
                      className="border-t-2 border-blue-400/70"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        if (!canvasRef.current) return;
                        const rect = canvasRef.current.getBoundingClientRect();
                        setDraggingLine({ axis: 'row', index: idx, rect });
                      }}
                      style={{ cursor: 'ns-resize' }}
                    >
                      <span
                        className="absolute left-1/2 -top-2 w-3 h-3 bg-blue-500 rounded-full"
                        style={{ transform: 'translate(-50%, -50%)' }}
                      />
                    </div>
                  </div>
                );
              })}
              {/* Vertical lines (col boundaries) */}
              {colBoundaries.map((value, idx) => {
                const left = value * scale;
                return (
                  <div
                    key={`col-line-${idx}`}
                    className="absolute top-0 bottom-0"
                    style={{ left: left - 1 }}
                  >
                    <div
                      className="border-l-2 border-blue-400/70 h-full"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        if (!canvasRef.current) return;
                        const rect = canvasRef.current.getBoundingClientRect();
                        setDraggingLine({ axis: 'col', index: idx, rect });
                      }}
                      style={{ cursor: 'ew-resize' }}
                    >
                      <span
                        className="absolute top-1/2 -left-1.5 w-3 h-3 bg-blue-500 rounded-full"
                        style={{ transform: 'translate(-50%, -50%)' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <div className={`text-xs flex items-center gap-4 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
        {hasBoundaries ? (
          <span className="flex items-center gap-1">
            <span className="w-3 h-1 bg-blue-500 inline-block rounded"></span>
            {t.preview.dragBlueLines}
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <span className="w-3 h-1 bg-red-500 inline-block rounded"></span>
            {t.preview.dragRedLines}
          </span>
        )}
        <span className="flex items-center gap-1">
          <span className="w-3 h-1 bg-blue-500 inline-block rounded"></span>
          {t.preview.gridLines}
        </span>
      </div>
    </div>
  );
}
