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
  LineChartOutlined,
  DownloadOutlined,
  ReloadOutlined,
  ScissorOutlined,
} from '@ant-design/icons';
import ImageUploader from '../../components/ImageUploader';
import { detectGridWithFFT, generateFFTCells } from '../../utils/fftDetector';
import type { FFTDetectionResult } from '../../utils/fftDetector';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

interface SliceResult {
  index: number;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export default function FFTModePage() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [isDetecting, setIsDetecting] = useState(false);
  const [isSlicing, setIsSlicing] = useState(false);
  const [detection, setDetection] = useState<FFTDetectionResult | null>(null);
  const [slices, setSlices] = useState<SliceResult[]>([]);

  // Parameters
  const [sensitivity, setSensitivity] = useState(0.1);
  const [minCellSize, setMinCellSize] = useState(16);
  const [maxCells, setMaxCells] = useState(20);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleImageLoad = (_file: File, url: string, width: number, height: number) => {
    setImageUrl(url);
    setImageSize({ width, height });
    setDetection(null);
    setSlices([]);
  };

  const handleDetect = async () => {
    if (!imageUrl) return;

    setIsDetecting(true);
    try {
      const result = await detectGridWithFFT(imageUrl, {
        sensitivity,
        minCellSize,
        maxCells,
      });
      setDetection(result);
      message.success(`FFT Detection complete! Found ${result.grid.rows}x${result.grid.cols} grid`);
    } catch (error) {
      console.error('FFT detection failed:', error);
      message.error('FFT detection failed');
    } finally {
      setIsDetecting(false);
    }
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

      const cells = generateFFTCells(detection, imageSize.width, imageSize.height);
      const results: SliceResult[] = [];

      for (const cell of cells) {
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
          index: cell.index,
          blob,
          dataUrl: canvas.toDataURL('image/png'),
          width: cell.width,
          height: cell.height,
        });
      }

      setSlices(results);
      message.success(`Sliced into ${results.length} images!`);
    } catch (error) {
      console.error('Slicing failed:', error);
      message.error('Slicing failed');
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
    saveAs(content, 'fft_slices.zip');
    message.success('Download started!');
  };

  const handleReset = () => {
    setImageUrl(null);
    setImageSize({ width: 0, height: 0 });
    setDetection(null);
    setSlices([]);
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
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.8)';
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
            ctx.fillStyle = isEven ? 'rgba(59, 130, 246, 0.1)' : 'rgba(59, 130, 246, 0.2)';
            ctx.fillRect(x, y, w, h);

            ctx.strokeRect(x, y, w, h);

            // Draw cell number (only if cells are large enough)
            if (w > 30 && h > 20) {
              ctx.fillStyle = 'rgba(59, 130, 246, 0.9)';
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
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 flex items-center justify-center gap-2">
            <LineChartOutlined className="text-purple-500" />
            FFT Mode - Frequency Analysis
          </h1>
          <p className="text-gray-500 mt-2">
            Uses Fast Fourier Transform to detect periodic grid patterns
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
                title="FFT Detection Preview"
                extra={
                  <Button icon={<ReloadOutlined />} onClick={handleReset} size="small">
                    Reset
                  </Button>
                }
              >
                <div ref={containerRef} className="w-full flex flex-col items-center gap-4">
                  <canvas
                    ref={canvasRef}
                    className="border border-gray-200 rounded-lg shadow-sm"
                  />
                  {detection && (
                    <div className="text-xs text-gray-500 flex items-center gap-4">
                      <span>
                        Row Period: <strong>{detection.analysis.rowPeriod.toFixed(1)}px</strong>
                      </span>
                      <span>
                        Col Period: <strong>{detection.analysis.colPeriod.toFixed(1)}px</strong>
                      </span>
                      <span>
                        Confidence: <strong>{(detection.grid.confidence * 100).toFixed(0)}%</strong>
                      </span>
                    </div>
                  )}
                </div>
              </Card>
            )}

            {/* FFT Spectrum Visualization */}
            {detection && (
              <Card title="FFT Spectrum Analysis" size="small">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-gray-500 mb-2">Row Spectrum (Horizontal)</div>
                    <div className="h-20 bg-gray-50 rounded flex items-end gap-px overflow-hidden">
                      {detection.analysis.rowSpectrum.slice(1, 50).map((v, i) => {
                        const max = Math.max(...detection.analysis.rowSpectrum.slice(1, 50));
                        const height = max > 0 ? (v / max) * 100 : 0;
                        return (
                          <div
                            key={i}
                            className="flex-1 bg-purple-500"
                            style={{ height: `${height}%` }}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-2">Column Spectrum (Vertical)</div>
                    <div className="h-20 bg-gray-50 rounded flex items-end gap-px overflow-hidden">
                      {detection.analysis.colSpectrum.slice(1, 50).map((v, i) => {
                        const max = Math.max(...detection.analysis.colSpectrum.slice(1, 50));
                        const height = max > 0 ? (v / max) * 100 : 0;
                        return (
                          <div
                            key={i}
                            className="flex-1 bg-blue-500"
                            style={{ height: `${height}%` }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            )}

            {/* Autocorrelation Visualization */}
            {detection && detection.analysis.rowAutocorrelation && detection.analysis.rowAutocorrelation.length > 0 && (
              <Card title="Autocorrelation Analysis" size="small">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-gray-500 mb-2">Row Autocorrelation</div>
                    <div className="h-16 bg-gray-50 rounded flex items-end gap-px overflow-hidden">
                      {detection.analysis.rowAutocorrelation.slice(0, 100).map((v, i) => {
                        const height = Math.max(0, v * 100);
                        const isPeak = i === detection.analysis.rowPeriod;
                        return (
                          <div
                            key={i}
                            className={`flex-1 ${isPeak ? 'bg-red-500' : 'bg-emerald-500'}`}
                            style={{ height: `${height}%` }}
                            title={isPeak ? `Period: ${i}px` : undefined}
                          />
                        );
                      })}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">Period: {detection.analysis.rowPeriod}px</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-2">Column Autocorrelation</div>
                    <div className="h-16 bg-gray-50 rounded flex items-end gap-px overflow-hidden">
                      {detection.analysis.colAutocorrelation.slice(0, 100).map((v, i) => {
                        const height = Math.max(0, v * 100);
                        const isPeak = i === detection.analysis.colPeriod;
                        return (
                          <div
                            key={i}
                            className={`flex-1 ${isPeak ? 'bg-red-500' : 'bg-cyan-500'}`}
                            style={{ height: `${height}%` }}
                            title={isPeak ? `Period: ${i}px` : undefined}
                          />
                        );
                      })}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">Period: {detection.analysis.colPeriod}px</div>
                  </div>
                </div>
                {/* Harmonics info */}
                {(detection.analysis.harmonics.row.length > 0 || detection.analysis.harmonics.col.length > 0) && (
                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <div className="text-xs text-gray-500">
                      <span className="font-medium">Detected Harmonics: </span>
                      {detection.analysis.harmonics.row.length > 0 && (
                        <span className="mr-3">Row: {detection.analysis.harmonics.row.slice(0, 3).join(', ')}px</span>
                      )}
                      {detection.analysis.harmonics.col.length > 0 && (
                        <span>Col: {detection.analysis.harmonics.col.slice(0, 3).join(', ')}px</span>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            )}

            {/* Results */}
            {slices.length > 0 && (
              <Card
                title={`Sliced Results (${slices.length})`}
                extra={
                  <span className="text-xs text-gray-400">Click image to preview</span>
                }
              >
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
                        <div className="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded pointer-events-none">
                          #{slice.index + 1}
                        </div>
                      </div>
                    ))}
                  </div>
                </AntImage.PreviewGroup>
              </Card>
            )}
          </div>

          {/* Right Panel - Config */}
          <div className="space-y-4">
            {/* FFT Parameters */}
            <Card title="FFT Parameters">
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">Sensitivity</span>
                    <span className="text-sm text-gray-500">{sensitivity}</span>
                  </div>
                  <Slider
                    min={0.01}
                    max={0.5}
                    step={0.01}
                    value={sensitivity}
                    onChange={setSensitivity}
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">Min Cell Size</span>
                  </div>
                  <InputNumber
                    min={8}
                    max={200}
                    value={minCellSize}
                    onChange={(v) => setMinCellSize(v || 16)}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">Max Cells</span>
                  </div>
                  <InputNumber
                    min={2}
                    max={50}
                    value={maxCells}
                    onChange={(v) => setMaxCells(v || 20)}
                    className="w-full"
                  />
                </div>

                <Button
                  type="primary"
                  icon={<LineChartOutlined />}
                  onClick={handleDetect}
                  loading={isDetecting}
                  disabled={!imageUrl}
                  block
                >
                  {isDetecting ? 'Analyzing...' : 'Run FFT Detection'}
                </Button>
              </div>
            </Card>

            {/* Detection Results */}
            {detection && (
              <Card title="Detection Results" size="small">
                <Row gutter={[16, 16]}>
                  <Col span={12}>
                    <Statistic title="Rows" value={detection.grid.rows} />
                  </Col>
                  <Col span={12}>
                    <Statistic title="Cols" value={detection.grid.cols} />
                  </Col>
                  <Col span={12}>
                    <Statistic title="Cell Width" value={detection.grid.cellWidth} suffix="px" />
                  </Col>
                  <Col span={12}>
                    <Statistic title="Cell Height" value={detection.grid.cellHeight} suffix="px" />
                  </Col>
                  <Col span={12}>
                    <Statistic title="Gap X" value={detection.grid.gapX} suffix="px" valueStyle={{ color: detection.grid.gapX > 0 ? '#ef4444' : '#999' }} />
                  </Col>
                  <Col span={12}>
                    <Statistic title="Gap Y" value={detection.grid.gapY} suffix="px" valueStyle={{ color: detection.grid.gapY > 0 ? '#ef4444' : '#999' }} />
                  </Col>
                  <Col span={12}>
                    <Statistic title="Offset X" value={detection.grid.offsetX} suffix="px" />
                  </Col>
                  <Col span={12}>
                    <Statistic title="Offset Y" value={detection.grid.offsetY} suffix="px" />
                  </Col>
                  <Col span={24}>
                    <div className="text-sm text-gray-500">Confidence</div>
                    <Progress
                      percent={Math.round(detection.grid.confidence * 100)}
                      status={detection.grid.confidence > 0.5 ? 'success' : 'normal'}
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
                    Slice Image
                  </Button>

                  {slices.length > 0 && (
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={handleDownloadAll}
                      block
                      size="large"
                    >
                      Download All (ZIP)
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
            <strong>FFT Algorithm:</strong> Transforms row/column projections to frequency domain.
            Periodic grid patterns appear as peaks in the spectrum. The dominant frequency
            corresponds to the grid period (cell size + gap).
          </div>
        </Card>
      </div>
    </div>
  );
}
