import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Card,
  Button,
  Space,
  message,
  Slider,
  Tag,
  Statistic,
  Row,
  Col,
  Divider,
  Switch,
  InputNumber,
  Image,
  Collapse,
} from 'antd';
import {
  ScanOutlined,
  DownloadOutlined,
  ReloadOutlined,
  ZoomInOutlined,
  ScissorOutlined,
} from '@ant-design/icons';
import ImageUploader from '../../components/ImageUploader';
import Ruler, { RULER_SIZE } from '../../components/Ruler';
import { useTheme } from '../../theme';
import { smartDetect } from '../../utils/smartDetector';
import type { DetectionResult, DetectedCell } from '../../utils/smartDetector';
import { extractElements } from '../../utils/elementExtractor';
import type { DetectedElement } from '../../utils/elementExtractor';
import { downloadAllAsZip } from '../../utils/downloadHelper';
import type { SliceResult } from '../../types';
import { useI18n } from '../../i18n';

interface ManualAdjustState {
  offsetX: number;
  offsetY: number;
  cellWidth: number;
  cellHeight: number;
  rows: number;
  cols: number;
  gapX: number;
  gapY: number;
}

const createManualAdjustState = (): ManualAdjustState => ({
  offsetX: 0,
  offsetY: 0,
  cellWidth: 0,
  cellHeight: 0,
  rows: 0,
  cols: 0,
  gapX: 0,
  gapY: 0,
});

interface ImageDimensions {
  width: number;
  height: number;
}

const clampValue = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const createSequentialBoundaries = (
  count: number,
  offset: number,
  size: number,
  gap: number
): number[] => {
  const safeCount = Math.max(1, count);
  const boundaries: number[] = [offset];
  let cursor = offset;
  for (let i = 0; i < safeCount; i++) {
    cursor += size;
    boundaries.push(cursor);
    if (i < safeCount - 1) {
      cursor += gap;
    }
  }
  return boundaries;
};

const clampBoundariesToRange = (
  values: number[],
  minValue: number,
  maxValue: number
): number[] => {
  if (!values.length) return values;
  const clamped = [...values];
  clamped[0] = clampValue(clamped[0], minValue, maxValue);
  for (let i = 1; i < clamped.length; i++) {
    const minAllowed = Math.max(clamped[i - 1] + 1, minValue);
    clamped[i] = clampValue(clamped[i], minAllowed, maxValue);
  }
  return clamped;
};

const describeBoundaryLabel = (axis: 'row' | 'col', index: number, total: number) => {
  if (index === 0) return axis === 'row' ? 'Top boundary' : 'Left boundary';
  if (index === total - 1) return axis === 'row' ? 'Bottom boundary' : 'Right boundary';
  return axis === 'row' ? `Row ${index} line` : `Col ${index} line`;
};

export default function SmartModePage() {
  const { t } = useI18n();
  const { isDark } = useTheme();
  const [imageUrl, setImageUrl] = useState<string>('');
  const [isDetecting, setIsDetecting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExtractingElements, setIsExtractingElements] = useState(false);
  const [detection, setDetection] = useState<DetectionResult | null>(null);
  const [slices, setSlices] = useState<SliceResult[]>([]);
  const [showEmpty] = useState(true);
  const [sensitivity, setSensitivity] = useState(0.1);
  const [elementBoxes, setElementBoxes] = useState<DetectedElement[]>([]);
  const [sliceMode, setSliceMode] = useState<'grid' | 'element' | null>(null);
  const [mergeDistance, setMergeDistance] = useState(8);
  const [useAutoMergeDistance, setUseAutoMergeDistance] = useState(true);
  const [imageSize, setImageSize] = useState<ImageDimensions | null>(null);
  const [rowBoundaries, setRowBoundaries] = useState<number[]>([]);
  const [colBoundaries, setColBoundaries] = useState<number[]>([]);
  const [canvasScale, setCanvasScale] = useState(1);
  const [canvasDisplaySize, setCanvasDisplaySize] = useState({ width: 0, height: 0 });
  const [draggingLine, setDraggingLine] = useState<{
    axis: 'row' | 'col';
    index: number;
    rect: DOMRect;
  } | null>(null);

  // Manual adjustments
  const [manualAdjust, setManualAdjust] = useState<ManualAdjustState>(createManualAdjustState);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const resetRowBoundaries = useCallback(
    (rows: number, config: ManualAdjustState) => {
      if (rows <= 0) {
        setRowBoundaries([]);
        return;
      }
      const defaults = createSequentialBoundaries(rows, config.offsetY, config.cellHeight, config.gapY);
      const limit = imageSize?.height ?? Number.MAX_SAFE_INTEGER;
      setRowBoundaries(clampBoundariesToRange(defaults, 0, limit));
    },
    [imageSize]
  );

  const resetColBoundaries = useCallback(
    (cols: number, config: ManualAdjustState) => {
      if (cols <= 0) {
        setColBoundaries([]);
        return;
      }
      const defaults = createSequentialBoundaries(cols, config.offsetX, config.cellWidth, config.gapX);
      const limit = imageSize?.width ?? Number.MAX_SAFE_INTEGER;
      setColBoundaries(clampBoundariesToRange(defaults, 0, limit));
    },
    [imageSize]
  );

  const getDefaultRowBoundaries = useCallback(() => {
    if (manualAdjust.rows <= 0) return [manualAdjust.offsetY, manualAdjust.offsetY + manualAdjust.cellHeight];
    return createSequentialBoundaries(
      manualAdjust.rows,
      manualAdjust.offsetY,
      manualAdjust.cellHeight,
      manualAdjust.gapY
    );
  }, [manualAdjust]);

  const getDefaultColBoundaries = useCallback(() => {
    if (manualAdjust.cols <= 0) return [manualAdjust.offsetX, manualAdjust.offsetX + manualAdjust.cellWidth];
    return createSequentialBoundaries(
      manualAdjust.cols,
      manualAdjust.offsetX,
      manualAdjust.cellWidth,
      manualAdjust.gapX
    );
  }, [manualAdjust]);

  const activeRowBoundaries =
    rowBoundaries.length === manualAdjust.rows + 1 && manualAdjust.rows > 0 ? rowBoundaries : getDefaultRowBoundaries();
  const activeColBoundaries =
    colBoundaries.length === manualAdjust.cols + 1 && manualAdjust.cols > 0 ? colBoundaries : getDefaultColBoundaries();

  const handleBoundaryChange = useCallback(
    (axis: 'row' | 'col', index: number, nextValue?: number) => {
      const boundaries = axis === 'row' ? [...activeRowBoundaries] : [...activeColBoundaries];
      if (!boundaries.length) return;
      const limit = axis === 'row' ? imageSize?.height ?? Number.MAX_SAFE_INTEGER : imageSize?.width ?? Number.MAX_SAFE_INTEGER;
      const min = index === 0 ? 0 : boundaries[index - 1] + 1;
      const max = index === boundaries.length - 1 ? limit : boundaries[index + 1] - 1;
      if (max <= min) return;
      const updatedValue = clampValue(nextValue ?? boundaries[index], min, max);
      boundaries[index] = updatedValue;
      if (axis === 'row') {
        setRowBoundaries(boundaries);
      } else {
        setColBoundaries(boundaries);
      }
    },
    [activeRowBoundaries, activeColBoundaries, imageSize]
  );

  useEffect(() => {
    if (!draggingLine || !canvasRef.current) return;

    const handleMove = (event: MouseEvent) => {
      if (canvasScale <= 0) return;
      const { rect, axis, index } = draggingLine;
      const pos =
        axis === 'row'
          ? clampValue(event.clientY - rect.top, 0, rect.height)
          : clampValue(event.clientX - rect.left, 0, rect.width);
      const value = Math.round((pos > 0 ? pos : 0) / canvasScale);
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
  }, [draggingLine, canvasScale, handleBoundaryChange]);

  const handleImageLoad = (_file: File, url: string, _width: number, _height: number) => {
    setImageUrl(url);
    setDetection(null);
    setSlices([]);
    setManualAdjust(createManualAdjustState());
    setElementBoxes([]);
    setSliceMode(null);
    setMergeDistance(8);
    setUseAutoMergeDistance(true);
    setImageSize({ width: _width, height: _height });
    setRowBoundaries([]);
    setColBoundaries([]);
    setCanvasScale(1);
    setCanvasDisplaySize({ width: 0, height: 0 });
  };

  const handleDetect = async () => {
    if (!imageUrl) return;

    setIsDetecting(true);
    try {
      const result = await smartDetect(imageUrl);
      setDetection(result);
      const nextManual: ManualAdjustState = {
        offsetX: result.grid.offsetX,
        offsetY: result.grid.offsetY,
        cellWidth: result.grid.cellWidth,
        cellHeight: result.grid.cellHeight,
        rows: result.grid.rows,
        cols: result.grid.cols,
        gapX: result.grid.gapX,
        gapY: result.grid.gapY,
      };
      setManualAdjust(nextManual);
      resetRowBoundaries(result.grid.rows, nextManual);
      resetColBoundaries(result.grid.cols, nextManual);
      message.success(
        `${t.smartMode.detected} ${result.grid.rows}x${result.grid.cols} ${t.smartMode.grid} (${Math.round(result.grid.confidence * 100)}% ${t.smartMode.confidence})`
      );
    } catch (error) {
      message.error(t.smartMode.detectionFailed);
      console.error(error);
    } finally {
      setIsDetecting(false);
    }
  };

  const handleSlice = async () => {
    if (!imageUrl || !detection) return;

    setIsProcessing(true);
    try {
      const img = await loadImage(imageUrl);
      const results: SliceResult[] = [];

      const cells = getAdjustedCells();

      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (!showEmpty && cell.isEmpty) continue;

        const canvas = document.createElement('canvas');
        canvas.width = cell.width;
        canvas.height = cell.height;
        const ctx = canvas.getContext('2d')!;

        ctx.drawImage(
          img,
          cell.x,
          cell.y,
          cell.width,
          cell.height,
          0,
          0,
          cell.width,
          cell.height
        );

        const blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b!), 'image/png');
        });

        results.push({
          index: results.length,
          row: Math.floor(i / manualAdjust.cols),
          col: i % manualAdjust.cols,
          blob,
          dataUrl: canvas.toDataURL('image/png'),
          width: cell.width,
          height: cell.height,
        });
      }

      setSlices(results);
      setSliceMode('grid');
      setElementBoxes([]);
      message.success(`${t.smartMode.sliced} ${results.length} ${t.smartMode.images}`);
    } catch (error) {
      message.error(t.smartMode.slicingFailed);
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExtractElements = async () => {
    if (!imageUrl) return;

    setIsExtractingElements(true);
    try {
      const result = await extractElements(imageUrl, {
        sensitivity,
        mergeDistance: useAutoMergeDistance ? undefined : mergeDistance,
      });
      if (result.elements.length === 0) {
        setElementBoxes([]);
        setSlices([]);
        setSliceMode(null);
        message.warning(t.smartMode.noElements);
        return;
      }

      const img = await loadImage(imageUrl);
      const extractedSlices: SliceResult[] = [];

      for (let i = 0; i < result.elements.length; i++) {
        const element = result.elements[i];
        const canvas = document.createElement('canvas');
        canvas.width = element.width;
        canvas.height = element.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        ctx.drawImage(
          img,
          element.x,
          element.y,
          element.width,
          element.height,
          0,
          0,
          element.width,
          element.height
        );

        const blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b!), 'image/png');
        });

        extractedSlices.push({
          index: i,
          row: 0,
          col: i,
          blob,
          dataUrl: canvas.toDataURL('image/png'),
          width: element.width,
          height: element.height,
        });
      }

      setSlices(extractedSlices);
      setElementBoxes(result.elements);
      setSliceMode('element');
      message.success(`${t.smartMode.extracted} ${extractedSlices.length} ${t.smartMode.elements}`);
    } catch (error) {
      message.error(t.smartMode.extractionFailed);
      console.error(error);
    } finally {
      setIsExtractingElements(false);
    }
  };

  const handleDownload = async () => {
    if (slices.length === 0) return;
    await downloadAllAsZip(slices, 'smart_slice');
    message.success(t.common.downloadStarted);
  };

  const handleReset = () => {
    setImageUrl('');
    setDetection(null);
    setSlices([]);
    setManualAdjust(createManualAdjustState());
    setElementBoxes([]);
    setSliceMode(null);
    setMergeDistance(8);
    setUseAutoMergeDistance(true);
    setImageSize(null);
    setRowBoundaries([]);
    setColBoundaries([]);
    setCanvasScale(1);
    setCanvasDisplaySize({ width: 0, height: 0 });
  };

  const loadImage = (url: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  };

  const getAdjustedCells = useCallback((): DetectedCell[] => {
    const cells: DetectedCell[] = [];
    if (manualAdjust.rows <= 0 || manualAdjust.cols <= 0) return cells;
    const rowBounds =
      rowBoundaries.length === manualAdjust.rows + 1
        ? rowBoundaries
        : createSequentialBoundaries(manualAdjust.rows, manualAdjust.offsetY, manualAdjust.cellHeight, manualAdjust.gapY);
    const colBounds =
      colBoundaries.length === manualAdjust.cols + 1
        ? colBoundaries
        : createSequentialBoundaries(manualAdjust.cols, manualAdjust.offsetX, manualAdjust.cellWidth, manualAdjust.gapX);

    for (let row = 0; row < manualAdjust.rows; row++) {
      for (let col = 0; col < manualAdjust.cols; col++) {
        const x = colBounds[col];
        const y = rowBounds[row];
        const width = Math.max(1, colBounds[col + 1] - colBounds[col]);
        const height = Math.max(1, rowBounds[row + 1] - rowBounds[row]);
        cells.push({
          x,
          y,
          width,
          height,
          isEmpty: detection?.cells[row * manualAdjust.cols + col]?.isEmpty ?? false,
        });
      }
    }
    return cells;
  }, [manualAdjust, detection, rowBoundaries, colBoundaries]);

  // Draw preview
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !imageUrl) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new window.Image();
    img.onload = () => {
      const containerWidth = container.clientWidth;
      const maxHeight = 500;
      const scale = Math.min(containerWidth / img.width, maxHeight / img.height, 1);

      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      setCanvasScale(scale);
      setCanvasDisplaySize({ width: canvas.width, height: canvas.height });

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const showGridOverlay = detection || manualAdjust.rows > 0;
      const showElementOverlay = sliceMode === 'element' && elementBoxes.length > 0;

      if (showGridOverlay) {
        const cells = getAdjustedCells();

        // Draw detected bounds
        if (detection) {
          ctx.strokeStyle = 'rgba(34, 197, 94, 0.8)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.strokeRect(
            detection.bounds.left * scale,
            detection.bounds.top * scale,
            (detection.bounds.right - detection.bounds.left) * scale,
            (detection.bounds.bottom - detection.bounds.top) * scale
          );
        }

        // Draw cells
        ctx.setLineDash([]);
        cells.forEach((cell, idx) => {
          const x = cell.x * scale;
          const y = cell.y * scale;
          const w = cell.width * scale;
          const h = cell.height * scale;

          // Fill
          ctx.fillStyle = cell.isEmpty
            ? 'rgba(239, 68, 68, 0.2)'
            : 'rgba(59, 130, 246, 0.15)';
          ctx.fillRect(x, y, w, h);

          // Border
          ctx.strokeStyle = cell.isEmpty
            ? 'rgba(239, 68, 68, 0.8)'
            : 'rgba(59, 130, 246, 1)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);

          // Number
          const centerX = x + w / 2;
          const centerY = y + h / 2;
          ctx.beginPath();
          ctx.arc(centerX, centerY, 10, 0, Math.PI * 2);
          ctx.fillStyle = cell.isEmpty ? 'rgba(239, 68, 68, 0.9)' : 'rgba(59, 130, 246, 0.9)';
          ctx.fill();

          ctx.fillStyle = 'white';
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), centerX, centerY);
        });
      }

      if (showElementOverlay) {
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = 'rgba(147, 51, 234, 0.9)';
        ctx.lineWidth = 2;
        elementBoxes.forEach((element, idx) => {
          const x = element.x * scale;
          const y = element.y * scale;
          const w = element.width * scale;
          const h = element.height * scale;

          ctx.fillStyle = 'rgba(147, 51, 234, 0.2)';
          ctx.fillRect(x, y, w, h);

          ctx.strokeRect(x, y, w, h);

          ctx.fillStyle = 'rgba(88, 28, 135, 0.9)';
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'top';
          ctx.fillText(`#${idx + 1}`, x + w, y);
        });
        ctx.setLineDash([]);
      }
    };
    img.src = imageUrl;
  }, [imageUrl, detection, manualAdjust, getAdjustedCells, elementBoxes, sliceMode]);

  const nonEmptyCount = detection
    ? getAdjustedCells().filter((c) => !c.isEmpty).length
    : 0;
  const emptyCount = detection
    ? getAdjustedCells().filter((c) => c.isEmpty).length
    : 0;

  return (
    <div className="py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 flex items-center justify-center gap-2">
            <ScanOutlined className="text-green-500" />
            {t.smartMode.title}
          </h1>
          <p className="text-gray-500 mt-2">
            {t.smartMode.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel - Preview */}
          <div className="lg:col-span-2 space-y-4">
            {!imageUrl && (
              <Card>
                <ImageUploader onImageLoad={handleImageLoad} />
              </Card>
            )}

            {imageUrl && (
              <Card
                title={t.smartMode.detectionPreview}
                extra={
                  <Button icon={<ReloadOutlined />} onClick={handleReset} size="small">
                    {t.common.reset}
                  </Button>
                }
              >
                <div ref={containerRef} className="w-full flex flex-col items-center gap-4">
                  {/* Ruler container with canvas */}
                  <div
                    className={`relative border rounded-lg shadow-sm overflow-hidden ${isDark ? 'border-gray-600 bg-gray-800' : 'border-gray-200 bg-white'}`}
                    style={{
                      width: (canvasDisplaySize.width || 0) + RULER_SIZE,
                      height: (canvasDisplaySize.height || 0) + RULER_SIZE,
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
                    {canvasDisplaySize.width > 0 && (
                      <div className="absolute top-0" style={{ left: RULER_SIZE }}>
                        <Ruler
                          orientation="horizontal"
                          length={canvasDisplaySize.width}
                          imageLength={imageSize?.width || 0}
                          scale={canvasScale}
                        />
                      </div>
                    )}

                    {/* Vertical ruler (left) */}
                    {canvasDisplaySize.height > 0 && (
                      <div className="absolute left-0" style={{ top: RULER_SIZE }}>
                        <Ruler
                          orientation="vertical"
                          length={canvasDisplaySize.height}
                          imageLength={imageSize?.height || 0}
                          scale={canvasScale}
                        />
                      </div>
                    )}

                    {/* Canvas area */}
                    <div
                      className="absolute"
                      style={{
                        top: RULER_SIZE,
                        left: RULER_SIZE,
                        width: canvasDisplaySize.width || '100%',
                        height: canvasDisplaySize.height || 'auto',
                      }}
                    >
                      <canvas
                        ref={canvasRef}
                        className="block w-full h-full"
                        style={{ touchAction: 'none' }}
                      />
                    {manualAdjust.rows > 0 && manualAdjust.cols > 0 && (
                      <div className="absolute inset-0" style={{ cursor: draggingLine ? 'grabbing' : 'default' }}>
                        {activeRowBoundaries.map((value, idx) => {
                          const top = value * canvasScale;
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
                        {activeColBoundaries.map((value, idx) => {
                          const left = value * canvasScale;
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
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 bg-blue-500/20 border-2 border-blue-500 inline-block rounded"></span>
                      {t.smartMode.contentCells}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 bg-red-500/20 border-2 border-red-500 inline-block rounded"></span>
                      {t.smartMode.emptyCells}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-0.5 bg-green-500 inline-block border-dashed"></span>
                      {t.smartMode.detectedBounds}
                    </span>
                    {elementBoxes.length > 0 && (
                      <span className="flex items-center gap-1">
                        <span className="w-3 h-3 bg-purple-500/20 border-2 border-purple-500 inline-block rounded"></span>
                        {t.smartMode.elements}
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            )}

            {/* Results */}
            {slices.length > 0 && (
              <Card
                title={`${t.result.title} (${slices.length} ${t.smartMode.images})`}
                extra={
                  <Space className="text-gray-500 text-sm">
                    <ZoomInOutlined />
                    <span>{t.common.clickToPreview}</span>
                    {sliceMode && (
                      <Tag color={sliceMode === 'element' ? 'purple' : 'blue'}>
                        {sliceMode === 'element' ? t.smartMode.elements : t.smartMode.grid}
                      </Tag>
                    )}
                  </Space>
                }
              >
                <Image.PreviewGroup
                  preview={{
                    countRender: (current, total) => (
                      <span style={{ color: '#fff', fontSize: 16 }}>
                        {current} / {total}
                      </span>
                    ),
                  }}
                >
                  <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-2">
                    {slices.map((slice) => (
                      <div
                        key={slice.index}
                        className="relative group border border-gray-200 rounded overflow-hidden bg-white"
                      >
                        <Image
                          src={slice.dataUrl}
                          alt={`Slice ${slice.index + 1}`}
                          className="w-full cursor-zoom-in"
                          preview={{
                            mask: (
                              <div className="flex flex-col items-center justify-center h-full">
                                <ZoomInOutlined className="text-lg" />
                                <span className="text-xs mt-1">{t.common.preview}</span>
                              </div>
                            ),
                          }}
                        />
                        <div className="text-xs text-center py-0.5 bg-gray-100">
                          #{slice.index + 1}
                          <span className="ml-1 text-gray-400">
                            ({slice.width}×{slice.height})
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Image.PreviewGroup>
              </Card>
            )}
          </div>

          {/* Right Panel - Config */}
          <div className="space-y-4">
            {/* Detection Controls */}
            <Card title={t.smartMode.detectionSettings}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t.common.sensitivity}: {sensitivity}
                  </label>
                  <Slider
                    min={0.01}
                    max={0.3}
                    step={0.01}
                    value={sensitivity}
                    onChange={setSensitivity}
                    disabled={isDetecting}
                  />
                  <div className="text-xs text-gray-400 mt-1">
                    {t.smartMode.sensitivityHint}
                  </div>
                </div>

                <Button
                  type="primary"
                  icon={<ScanOutlined />}
                  onClick={handleDetect}
                  loading={isDetecting}
                  disabled={!imageUrl}
                  block
                  size="large"
                >
                  {isDetecting ? t.common.detecting : t.smartMode.autoDetectGrid}
                </Button>
              </div>
            </Card>

            {/* Actions */}
            {detection && (
              <Card>
                <Space direction="vertical" className="w-full">
                  <Button
                    type="primary"
                    icon={<ScanOutlined />}
                    onClick={handleSlice}
                    loading={isProcessing}
                    block
                    size="large"
                  >
                    {t.common.sliceImage}
                  </Button>

                  {slices.length > 0 && sliceMode === 'grid' && (
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={handleDownload}
                      block
                      size="large"
                    >
                      {t.common.downloadAll}
                    </Button>
                  )}
                </Space>
              </Card>
            )}

            <Card title={t.smartMode.elementExtraction}>
              <Space direction="vertical" className="w-full">
                <div className="text-xs text-gray-500">
                  {t.smartMode.elementExtractionDesc}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">{t.smartMode.mergeRadius}</span>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span>{t.smartMode.auto}</span>
                      <Switch
                        size="small"
                        checked={useAutoMergeDistance}
                        onChange={setUseAutoMergeDistance}
                      />
                    </div>
                  </div>
                  <Slider
                    min={0}
                    max={40}
                    step={1}
                    value={mergeDistance}
                    onChange={(v) => setMergeDistance(v)}
                    disabled={useAutoMergeDistance}
                  />
                  <InputNumber
                    min={0}
                    max={60}
                    value={mergeDistance}
                    onChange={(v) => setMergeDistance(v ?? 0)}
                    disabled={useAutoMergeDistance}
                    size="small"
                  />
                  <div className="text-xs text-gray-400">
                    {useAutoMergeDistance
                      ? t.smartMode.autoMergeDesc
                      : `${t.smartMode.manualMerge}: ${mergeDistance}px`}
                  </div>
                </div>
                <Button
                  icon={<ScissorOutlined />}
                  type="primary"
                  ghost
                  onClick={handleExtractElements}
                  loading={isExtractingElements}
                  disabled={!imageUrl}
                  block
                  size="large"
                >
                  {isExtractingElements ? t.smartMode.extracting : t.smartMode.extractElements}
                </Button>
                {elementBoxes.length > 0 && sliceMode === 'element' && (
                  <Tag color="purple" className="text-center">
                    {t.smartMode.found} {elementBoxes.length} {t.smartMode.elements}
                  </Tag>
                )}
                {sliceMode === 'element' && slices.length > 0 && (
                  <Button
                    icon={<DownloadOutlined />}
                    onClick={handleDownload}
                    block
                    size="large"
                  >
                    {t.smartMode.downloadElements}
                  </Button>
                )}
              </Space>
            </Card>

            {/* Detection Result */}
            {detection && (
              <Card
                title={
                  <Space>
                    {t.smartMode.detectionResult}
                    <Tag color={detection.grid.confidence > 0.7 ? 'green' : 'orange'}>
                      {Math.round(detection.grid.confidence * 100)}% {t.smartMode.confidence}
                    </Tag>
                  </Space>
                }
              >
                <Row gutter={[16, 16]}>
                  <Col span={12}>
                    <Statistic title={t.common.rows} value={manualAdjust.rows} />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.cols} value={manualAdjust.cols} />
                  </Col>
                  <Col span={12}>
                    <Statistic
                      title={t.common.cellSize}
                      value={`${manualAdjust.cellWidth}×${manualAdjust.cellHeight}`}
                    />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.total} value={manualAdjust.rows * manualAdjust.cols} />
                  </Col>
                </Row>

                <Divider className="my-3" />

                <Row gutter={[8, 8]}>
                  <Col span={12}>
                    <Tag color="blue">{nonEmptyCount} {t.common.content}</Tag>
                  </Col>
                  <Col span={12}>
                    <Tag color="red">{emptyCount} {t.common.empty}</Tag>
                  </Col>
                </Row>
              </Card>
            )}

            {/* Manual Adjustments */}
            {detection && (
              <Collapse
                size="small"
                defaultActiveKey={[]}
                style={{ background: 'white' }}
                items={[
                  {
                    key: 'fine-tune',
                    label: t.common.fineTune,
                    style: { background: 'white' },
                    children: (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-gray-500">{t.common.rows}</label>
                      <InputNumber
                        size="small"
                        min={1}
                        value={manualAdjust.rows}
                        onChange={(v) =>
                          setManualAdjust((prev) => {
                            const nextRows = Math.max(1, v || 1);
                            const next = { ...prev, rows: nextRows };
                            resetRowBoundaries(nextRows, next);
                            return next;
                          })
                        }
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">{t.common.cols}</label>
                      <InputNumber
                        size="small"
                        min={1}
                        value={manualAdjust.cols}
                        onChange={(v) =>
                          setManualAdjust((prev) => {
                            const nextCols = Math.max(1, v || 1);
                            const next = { ...prev, cols: nextCols };
                            resetColBoundaries(nextCols, next);
                            return next;
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-gray-500">{t.common.offsetX}</label>
                      <InputNumber
                        size="small"
                        min={0}
                        value={manualAdjust.offsetX}
                        onChange={(v) => setManualAdjust((p) => ({ ...p, offsetX: v || 0 }))}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">{t.common.offsetY}</label>
                      <InputNumber
                        size="small"
                        min={0}
                        value={manualAdjust.offsetY}
                        onChange={(v) => setManualAdjust((p) => ({ ...p, offsetY: v || 0 }))}
                        className="w-full"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-gray-500">{t.common.cellWidth}</label>
                      <InputNumber
                        size="small"
                        min={1}
                        value={manualAdjust.cellWidth}
                        onChange={(v) => setManualAdjust((p) => ({ ...p, cellWidth: v || 1 }))}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">{t.common.cellHeight}</label>
                      <InputNumber
                        size="small"
                        min={1}
                        value={manualAdjust.cellHeight}
                        onChange={(v) => setManualAdjust((p) => ({ ...p, cellHeight: v || 1 }))}
                        className="w-full"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-gray-500">{t.common.gapX}</label>
                      <InputNumber
                        size="small"
                        min={0}
                        value={manualAdjust.gapX}
                        onChange={(v) => setManualAdjust((p) => ({ ...p, gapX: v || 0 }))}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">{t.common.gapY}</label>
                      <InputNumber
                        size="small"
                        min={0}
                        value={manualAdjust.gapY}
                        onChange={(v) => setManualAdjust((p) => ({ ...p, gapY: v || 0 }))}
                        className="w-full"
                      />
                    </div>
                  </div>
                  {manualAdjust.rows > 0 && activeRowBoundaries.length === manualAdjust.rows + 1 && (
                    <div className="space-y-2">
                      <Divider className="!mt-4 !mb-2">
                        {t.smartMode.horizontalLines}
                      </Divider>
                      {activeRowBoundaries.map((value, idx) => (
                        <div key={`row-boundary-${idx}`} className="flex items-center gap-2">
                          <label className="text-xs text-gray-500 w-28">
                            {describeBoundaryLabel('row', idx, activeRowBoundaries.length)}
                          </label>
                          <InputNumber
                            size="small"
                            value={value}
                            min={0}
                            max={imageSize?.height ?? Number.MAX_SAFE_INTEGER}
                            onChange={(v) => handleBoundaryChange('row', idx, v ?? value)}
                            className="flex-1"
                          />
                        </div>
                      ))}
                      <Button size="small" onClick={() => resetRowBoundaries(manualAdjust.rows, manualAdjust)}>
                        {t.smartMode.resetHorizontalLines}
                      </Button>
                    </div>
                  )}
                  {manualAdjust.cols > 0 && activeColBoundaries.length === manualAdjust.cols + 1 && (
                    <div className="space-y-2">
                      <Divider className="!mt-4 !mb-2">
                        {t.smartMode.verticalLines}
                      </Divider>
                      {activeColBoundaries.map((value, idx) => (
                        <div key={`col-boundary-${idx}`} className="flex items-center gap-2">
                          <label className="text-xs text-gray-500 w-28">
                            {describeBoundaryLabel('col', idx, activeColBoundaries.length)}
                          </label>
                          <InputNumber
                            size="small"
                            value={value}
                            min={0}
                            max={imageSize?.width ?? Number.MAX_SAFE_INTEGER}
                            onChange={(v) => handleBoundaryChange('col', idx, v ?? value)}
                            className="flex-1"
                          />
                        </div>
                      ))}
                      <Button size="small" onClick={() => resetColBoundaries(manualAdjust.cols, manualAdjust)}>
                        {t.smartMode.resetVerticalLines}
                      </Button>
                    </div>
                  )}
                </div>
                    ),
                  },
                ]}
              />
            )}

            {/* Upload new */}
            {imageUrl && (
              <Card size="small">
                <ImageUploader
                  onImageLoad={handleImageLoad}
                  disabled={isDetecting || isProcessing || isExtractingElements}
                />
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
