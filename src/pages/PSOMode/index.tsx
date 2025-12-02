import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Card,
  Button,
  Space,
  message,
  Slider,
  Statistic,
  Row,
  Col,
  Progress,
  InputNumber,
  Image as AntImage,
} from 'antd';
import {
  AimOutlined,
  DownloadOutlined,
  ReloadOutlined,
  ScissorOutlined,
} from '@ant-design/icons';
import ImageUploader from '../../components/ImageUploader';
import Ruler, { RULER_SIZE } from '../../components/Ruler';
import { useTheme } from '../../theme';
import { detectGridWithPSO, generatePSOCells } from '../../utils/psoDetector';
import type { PSODetectionResult } from '../../utils/psoDetector';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { useI18n } from '../../i18n';

interface SliceResult {
  index: number;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export default function PSOModePage() {
  const { t } = useI18n();
  const { isDark } = useTheme();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [isDetecting, setIsDetecting] = useState(false);
  const [isSlicing, setIsSlicing] = useState(false);
  const [detection, setDetection] = useState<PSODetectionResult | null>(null);
  const [slices, setSlices] = useState<SliceResult[]>([]);
  const [progress, setProgress] = useState({ iteration: 0, fitness: 0 });
  const [canvasDisplaySize, setCanvasDisplaySize] = useState({ width: 0, height: 0 });
  const [canvasScale, setCanvasScale] = useState(1);

  // PSO Parameters
  const [particleCount, setParticleCount] = useState(30);
  const [maxIterations, setMaxIterations] = useState(50);
  const [minCellSize, setMinCellSize] = useState(16);
  const [maxRows, setMaxRows] = useState(15);
  const [maxCols, setMaxCols] = useState(15);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleImageLoad = (_file: File, url: string, width: number, height: number) => {
    setImageUrl(url);
    setImageSize({ width, height });
    setDetection(null);
    setSlices([]);
    setProgress({ iteration: 0, fitness: 0 });
  };

  const handleDetect = async () => {
    if (!imageUrl) return;

    setIsDetecting(true);
    setProgress({ iteration: 0, fitness: 0 });

    try {
      const result = await detectGridWithPSO(imageUrl, {
        particleCount,
        maxIterations,
        minCellSize,
        maxRows,
        maxCols,
        onProgress: (iteration, fitness) => {
          setProgress({ iteration, fitness });
        },
      });

      setDetection(result);
      message.success(t.psoMode.psoComplete.replace('{rows}', String(result.grid.rows)).replace('{cols}', String(result.grid.cols)));
    } catch (error) {
      console.error('PSO detection failed:', error);
      message.error(t.common.detectionFailed);
    } finally {
      setIsDetecting(false);
    }
  };

  // Detect content bounds in a canvas (finds non-transparent or non-background pixels)
  const detectContentBounds = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    const getPixel = (x: number, y: number) => {
      const idx = (y * width + x) * 4;
      return { r: data[idx], g: data[idx + 1], b: data[idx + 2], a: data[idx + 3] };
    };

    // Sample background from the outermost edge pixels (more reliable)
    // Use pixels from the very edge rows and columns
    const edgeSamples: { r: number; g: number; b: number; a: number }[] = [];

    // Sample from top edge
    for (let x = 0; x < width; x += Math.max(1, Math.floor(width / 20))) {
      edgeSamples.push(getPixel(x, 0));
    }
    // Sample from bottom edge
    for (let x = 0; x < width; x += Math.max(1, Math.floor(width / 20))) {
      edgeSamples.push(getPixel(x, height - 1));
    }
    // Sample from left edge
    for (let y = 0; y < height; y += Math.max(1, Math.floor(height / 20))) {
      edgeSamples.push(getPixel(0, y));
    }
    // Sample from right edge
    for (let y = 0; y < height; y += Math.max(1, Math.floor(height / 20))) {
      edgeSamples.push(getPixel(width - 1, y));
    }

    // Find the most common color (mode) among edge samples for better accuracy
    // Group similar colors together
    const colorGroups: { color: { r: number; g: number; b: number; a: number }; count: number }[] = [];

    for (const sample of edgeSamples) {
      let found = false;
      for (const group of colorGroups) {
        const diff = Math.abs(sample.r - group.color.r) +
                     Math.abs(sample.g - group.color.g) +
                     Math.abs(sample.b - group.color.b);
        if (diff < 30) {
          group.count++;
          found = true;
          break;
        }
      }
      if (!found) {
        colorGroups.push({ color: sample, count: 1 });
      }
    }

    // Sort by count and get the most common color as background
    colorGroups.sort((a, b) => b.count - a.count);
    const bgColor = colorGroups.length > 0 ? colorGroups[0].color : { r: 255, g: 255, b: 255, a: 255 };

    // Determine if background is transparent
    const bgIsTransparent = bgColor.a < 50;

    const isBackground = (r: number, g: number, b: number, a: number) => {
      // Transparent pixel is always background
      if (a < 10) return true;

      // If background is transparent, any non-transparent pixel is content
      if (bgIsTransparent) return false;

      // Check color similarity to background (RGB difference)
      const diff = Math.abs(r - bgColor.r) + Math.abs(g - bgColor.g) + Math.abs(b - bgColor.b);
      return diff < 40; // Slightly tighter tolerance
    };

    let minX = width, minY = height, maxX = 0, maxY = 0;
    let hasContent = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];

        if (!isBackground(r, g, b, a)) {
          hasContent = true;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!hasContent) {
      return { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1, hasContent: false };
    }

    return { minX, minY, maxX, maxY, hasContent: true };
  };

  // Center content in canvas
  const centerContent = (sourceCanvas: HTMLCanvasElement): HTMLCanvasElement => {
    const ctx = sourceCanvas.getContext('2d')!;
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;

    const bounds = detectContentBounds(ctx, width, height);

    if (!bounds.hasContent) {
      return sourceCanvas; // Return as-is if no content detected
    }

    // Add small padding to avoid cutting off anti-aliased edges
    const padding = 2;
    const minX = Math.max(0, bounds.minX - padding);
    const minY = Math.max(0, bounds.minY - padding);
    const maxX = Math.min(width - 1, bounds.maxX + padding);
    const maxY = Math.min(height - 1, bounds.maxY + padding);

    const contentWidth = maxX - minX + 1;
    const contentHeight = maxY - minY + 1;

    // Calculate current center vs target center
    const currentCenterX = minX + contentWidth / 2;
    const currentCenterY = minY + contentHeight / 2;
    const targetCenterX = width / 2;
    const targetCenterY = height / 2;

    // Check if already centered (within 5px tolerance)
    const offsetNeededX = Math.abs(currentCenterX - targetCenterX);
    const offsetNeededY = Math.abs(currentCenterY - targetCenterY);

    if (offsetNeededX < 5 && offsetNeededY < 5) {
      return sourceCanvas; // Already centered
    }

    // Create new canvas with same dimensions
    const centeredCanvas = document.createElement('canvas');
    centeredCanvas.width = width;
    centeredCanvas.height = height;
    const centeredCtx = centeredCanvas.getContext('2d')!;

    // Sample background color from multiple edge points for accuracy
    const samplePoints = [
      { x: 0, y: 0 },
      { x: width - 1, y: 0 },
      { x: 0, y: height - 1 },
      { x: width - 1, y: height - 1 },
    ];

    let bgR = 0, bgG = 0, bgB = 0, bgA = 0;
    for (const pt of samplePoints) {
      const imgData = ctx.getImageData(pt.x, pt.y, 1, 1);
      bgR += imgData.data[0];
      bgG += imgData.data[1];
      bgB += imgData.data[2];
      bgA += imgData.data[3];
    }
    bgR = Math.round(bgR / samplePoints.length);
    bgG = Math.round(bgG / samplePoints.length);
    bgB = Math.round(bgB / samplePoints.length);
    bgA = Math.round(bgA / samplePoints.length);

    // Fill background
    if (bgA > 50) {
      centeredCtx.fillStyle = `rgb(${bgR}, ${bgG}, ${bgB})`;
      centeredCtx.fillRect(0, 0, width, height);
    }

    // Calculate offset to center the content
    const offsetX = Math.floor((width - contentWidth) / 2);
    const offsetY = Math.floor((height - contentHeight) / 2);

    // Draw the content centered
    centeredCtx.drawImage(
      sourceCanvas,
      minX, minY, contentWidth, contentHeight,
      offsetX, offsetY, contentWidth, contentHeight
    );

    return centeredCanvas;
  };

  const handleSlice = async () => {
    if (!imageUrl || !detection) return;

    setIsSlicing(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
        img.src = imageUrl;
      });

      const cells = generatePSOCells(detection, imageSize.width, imageSize.height);
      const results: SliceResult[] = [];

      for (const cell of cells) {
        // First, crop the cell
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = cell.width;
        cropCanvas.height = cell.height;
        const cropCtx = cropCanvas.getContext('2d')!;

        cropCtx.drawImage(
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

        // Center the content
        const centeredCanvas = centerContent(cropCanvas);

        const blob = await new Promise<Blob>((resolve) => {
          centeredCanvas.toBlob((b) => resolve(b!), 'image/png');
        });

        results.push({
          index: cell.index,
          blob,
          dataUrl: centeredCanvas.toDataURL('image/png'),
          width: cell.width,
          height: cell.height,
        });
      }

      setSlices(results);
      message.success(t.fftMode.slicedInto.replace('{count}', String(results.length)));
    } catch (error) {
      console.error('Slicing failed:', error);
      message.error(t.common.slicingFailed);
    } finally {
      setIsSlicing(false);
    }
  };

  const handleDownloadAll = async () => {
    if (slices.length === 0) return;

    const zip = new JSZip();
    slices.forEach((slice) => {
      zip.file(`slice_${String(slice.index + 1).padStart(3, '0')}.png`, slice.blob);
    });

    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, 'pso_slices.zip');
    message.success(t.common.downloadStarted);
  };

  const handleReset = () => {
    setImageUrl(null);
    setImageSize({ width: 0, height: 0 });
    setDetection(null);
    setSlices([]);
    setProgress({ iteration: 0, fitness: 0 });
  };

  // Draw preview canvas
  const drawPreview = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !imageUrl) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const containerWidth = container.clientWidth;
      const maxHeight = 500;
      const scale = Math.min(containerWidth / img.width, maxHeight / img.height, 1);

      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      setCanvasDisplaySize({ width: canvas.width, height: canvas.height });
      setCanvasScale(scale);

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Draw grid overlay if detection exists
      if (detection) {
        const { rows, cols, offsetX, offsetY, cellWidth, cellHeight, gapX, gapY } = detection.grid;

        // Draw gap areas first (if any)
        if (gapX > 0 || gapY > 0) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.15)'; // Light red for gaps

          // Draw horizontal gap lines
          for (let row = 1; row < rows; row++) {
            const gapStartY = (offsetY + row * (cellHeight + gapY) - gapY) * scale;
            const gapHeight = gapY * scale;
            ctx.fillRect(offsetX * scale, gapStartY, (cols * (cellWidth + gapX) - gapX) * scale, gapHeight);
          }

          // Draw vertical gap lines
          for (let col = 1; col < cols; col++) {
            const gapStartX = (offsetX + col * (cellWidth + gapX) - gapX) * scale;
            const gapWidth = gapX * scale;
            ctx.fillRect(gapStartX, offsetY * scale, gapWidth, (rows * (cellHeight + gapY) - gapY) * scale);
          }
        }

        // Draw cells
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.8)';
        ctx.lineWidth = 2;
        ctx.setLineDash([]);

        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            // Account for gaps between cells
            const x = (offsetX + col * (cellWidth + gapX)) * scale;
            const y = (offsetY + row * (cellHeight + gapY)) * scale;
            const w = cellWidth * scale;
            const h = cellHeight * scale;

            // Alternating fill
            const isEven = (row + col) % 2 === 0;
            ctx.fillStyle = isEven ? 'rgba(34, 197, 94, 0.1)' : 'rgba(34, 197, 94, 0.2)';
            ctx.fillRect(x, y, w, h);

            ctx.strokeRect(x, y, w, h);

            // Draw cell number (only if cells are large enough)
            if (w > 30 && h > 20) {
              ctx.fillStyle = 'rgba(34, 197, 94, 0.9)';
              ctx.font = `${Math.min(12, Math.floor(Math.min(w, h) / 3))}px sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(row * cols + col + 1), x + w / 2, y + h / 2);
            }
          }
        }

        // Draw offset indicator
        if (offsetX > 0 || offsetY > 0) {
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 2]);
          if (offsetX > 0) {
            ctx.beginPath();
            ctx.moveTo(offsetX * scale, 0);
            ctx.lineTo(offsetX * scale, canvas.height);
            ctx.stroke();
          }
          if (offsetY > 0) {
            ctx.beginPath();
            ctx.moveTo(0, offsetY * scale);
            ctx.lineTo(canvas.width, offsetY * scale);
            ctx.stroke();
          }
        }
      }
    };
    img.src = imageUrl;
  }, [imageUrl, detection]);

  useEffect(() => {
    drawPreview();
  }, [drawPreview]);

  return (
    <div className="py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 flex items-center justify-center gap-2">
            <AimOutlined className="text-green-500" />
            {t.psoMode.title}
          </h1>
          <p className="text-gray-500 mt-2">
            {t.psoMode.subtitle}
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
                title={t.psoMode.psoDetectionPreview}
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
                          imageLength={imageSize.width}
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
                          imageLength={imageSize.height}
                          scale={canvasScale}
                        />
                      </div>
                    )}

                    {/* Canvas area */}
                    <canvas
                      ref={canvasRef}
                      className="absolute"
                      style={{ top: RULER_SIZE, left: RULER_SIZE }}
                    />
                  </div>
                  {isDetecting && (
                    <div className="w-full">
                      <div className="text-xs text-gray-500 mb-1">
                        {t.psoMode.iteration}: {progress.iteration} / {maxIterations} |
                        {t.psoMode.fitness}: {progress.fitness.toFixed(2)}
                      </div>
                      <Progress
                        percent={Math.round((progress.iteration / maxIterations) * 100)}
                        status="active"
                        strokeColor="#22c55e"
                      />
                    </div>
                  )}
                </div>
              </Card>
            )}

            {/* Convergence Chart */}
            {detection && (
              <Card title={t.psoMode.optimizationConvergence} size="small">
                <div className="h-24 bg-gray-50 rounded flex items-end gap-px overflow-hidden">
                  {detection.optimization.convergenceHistory.map((fitness, i) => {
                    const max = Math.max(...detection.optimization.convergenceHistory);
                    const min = Math.min(...detection.optimization.convergenceHistory);
                    const range = max - min || 1;
                    const height = ((fitness - min) / range) * 100;
                    return (
                      <div
                        key={i}
                        className="flex-1 bg-green-500"
                        style={{ height: `${Math.max(5, height)}%` }}
                        title={`Iteration ${i}: ${fitness.toFixed(2)}`}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>{t.psoMode.iteration} 0</span>
                  <span>{t.psoMode.iteration} {detection.optimization.iterations}</span>
                </div>
              </Card>
            )}

            {/* Results */}
            {slices.length > 0 && (
              <Card title={`${t.result.title} (${slices.length})`}>
                <AntImage.PreviewGroup
                  preview={{
                    onChange: (current) => console.log(`Current preview: ${current}`),
                  }}
                >
                  <div className="grid grid-cols-6 gap-2 max-h-96 overflow-y-auto p-1">
                    {slices.map((slice) => (
                      <div key={slice.index} className="relative group">
                        <AntImage
                          src={slice.dataUrl}
                          alt={`Slice ${slice.index + 1}`}
                          className="w-full h-auto border border-gray-200 rounded cursor-pointer"
                          preview={{
                            mask: (
                              <div className="flex flex-col items-center justify-center">
                                <span className="text-sm font-medium">#{slice.index + 1}</span>
                                <span className="text-xs">{slice.width}×{slice.height}</span>
                              </div>
                            ),
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </AntImage.PreviewGroup>
              </Card>
            )}
          </div>

          {/* Right Panel - Config */}
          <div className="space-y-4">
            {/* PSO Parameters */}
            <Card title={t.psoMode.psoParameters}>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">{t.psoMode.particleCount}</span>
                  </div>
                  <Slider
                    min={10}
                    max={100}
                    value={particleCount}
                    onChange={setParticleCount}
                  />
                  <div className="text-xs text-gray-500 text-right">{particleCount} {t.psoMode.particles}</div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">{t.psoMode.maxIterations}</span>
                  </div>
                  <Slider
                    min={10}
                    max={200}
                    value={maxIterations}
                    onChange={setMaxIterations}
                  />
                  <div className="text-xs text-gray-500 text-right">{maxIterations}</div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-sm mb-1">{t.psoMode.minCellSize}</div>
                    <InputNumber
                      min={8}
                      max={100}
                      value={minCellSize}
                      onChange={(v) => setMinCellSize(v || 16)}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="text-sm mb-1">{t.psoMode.maxRows}</div>
                    <InputNumber
                      min={1}
                      max={30}
                      value={maxRows}
                      onChange={(v) => setMaxRows(v || 15)}
                      className="w-full"
                    />
                  </div>
                </div>

                <div>
                  <div className="text-sm mb-1">{t.psoMode.maxCols}</div>
                  <InputNumber
                    min={1}
                    max={30}
                    value={maxCols}
                    onChange={(v) => setMaxCols(v || 15)}
                    className="w-full"
                  />
                </div>

                <Button
                  type="primary"
                  icon={<AimOutlined />}
                  onClick={handleDetect}
                  loading={isDetecting}
                  disabled={!imageUrl}
                  block
                  style={{ backgroundColor: '#22c55e', borderColor: '#22c55e' }}
                >
                  {isDetecting ? t.psoMode.optimizing : t.psoMode.runPSODetection}
                </Button>
              </div>
            </Card>

            {/* Detection Results */}
            {detection && (
              <Card title={t.fftMode.detectionResults} size="small">
                <Row gutter={[16, 16]}>
                  <Col span={12}>
                    <Statistic title={t.common.rows} value={detection.grid.rows} />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.cols} value={detection.grid.cols} />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.cellWidth} value={detection.grid.cellWidth} suffix="px" />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.cellHeight} value={detection.grid.cellHeight} suffix="px" />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.gapX} value={detection.grid.gapX} suffix="px" valueStyle={{ color: detection.grid.gapX > 0 ? '#ef4444' : '#999' }} />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.gapY} value={detection.grid.gapY} suffix="px" valueStyle={{ color: detection.grid.gapY > 0 ? '#ef4444' : '#999' }} />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.offsetX} value={detection.grid.offsetX} suffix="px" />
                  </Col>
                  <Col span={12}>
                    <Statistic title={t.common.offsetY} value={detection.grid.offsetY} suffix="px" />
                  </Col>
                  <Col span={12}>
                    <Statistic
                      title={t.psoMode.fitness}
                      value={detection.grid.fitness.toFixed(2)}
                      valueStyle={{ color: '#22c55e' }}
                    />
                  </Col>
                  <Col span={12}>
                    <Statistic
                      title={t.psoMode.iterations}
                      value={detection.optimization.iterations}
                      valueStyle={{ color: '#3b82f6' }}
                    />
                  </Col>
                </Row>
              </Card>
            )}

            {/* Actions */}
            {detection && (
              <Card>
                <Space direction="vertical" className="w-full">
                  <Button
                    type="primary"
                    icon={<ScissorOutlined />}
                    onClick={handleSlice}
                    loading={isSlicing}
                    block
                    size="large"
                  >
                    {t.common.sliceImage}
                  </Button>

                  {slices.length > 0 && (
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={handleDownloadAll}
                      block
                      size="large"
                    >
                      {t.common.downloadAll}
                    </Button>
                  )}
                </Space>
              </Card>
            )}

            {/* Upload new */}
            {imageUrl && (
              <Card size="small">
                <ImageUploader onImageLoad={handleImageLoad} disabled={isDetecting || isSlicing} />
              </Card>
            )}
          </div>
        </div>

        {/* Algorithm Info */}
        <Card className="mt-6" size="small">
          <div className="text-sm text-gray-600">
            {t.psoMode.algorithmInfo}
          </div>
        </Card>
      </div>
    </div>
  );
}
