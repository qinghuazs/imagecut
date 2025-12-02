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
import { detectGridWithPSO, generatePSOCells } from '../../utils/psoDetector';
import type { PSODetectionResult } from '../../utils/psoDetector';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

interface SliceResult {
  index: number;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export default function PSOModePage() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [isDetecting, setIsDetecting] = useState(false);
  const [isSlicing, setIsSlicing] = useState(false);
  const [detection, setDetection] = useState<PSODetectionResult | null>(null);
  const [slices, setSlices] = useState<SliceResult[]>([]);
  const [progress, setProgress] = useState({ iteration: 0, fitness: 0 });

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
      message.success(`PSO Optimization complete! Found ${result.grid.rows}x${result.grid.cols} grid`);
    } catch (error) {
      console.error('PSO detection failed:', error);
      message.error('PSO detection failed');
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

      const cells = generatePSOCells(detection, imageSize.width, imageSize.height);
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
    saveAs(content, 'pso_slices.zip');
    message.success('Download started!');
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
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 flex items-center justify-center gap-2">
            <AimOutlined className="text-green-500" />
            PSO Mode - Swarm Optimization
          </h1>
          <p className="text-gray-500 mt-2">
            Uses Particle Swarm Optimization to find optimal grid parameters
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
                title="PSO Detection Preview"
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
                  {isDetecting && (
                    <div className="w-full">
                      <div className="text-xs text-gray-500 mb-1">
                        Iteration: {progress.iteration} / {maxIterations} |
                        Fitness: {progress.fitness.toFixed(2)}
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
              <Card title="Optimization Convergence" size="small">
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
                  <span>Iteration 0</span>
                  <span>Iteration {detection.optimization.iterations}</span>
                </div>
              </Card>
            )}

            {/* Results */}
            {slices.length > 0 && (
              <Card title={`Sliced Results (${slices.length})`}>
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
            <Card title="PSO Parameters">
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">Particle Count</span>
                  </div>
                  <Slider
                    min={10}
                    max={100}
                    value={particleCount}
                    onChange={setParticleCount}
                  />
                  <div className="text-xs text-gray-500 text-right">{particleCount} particles</div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-sm">Max Iterations</span>
                  </div>
                  <Slider
                    min={10}
                    max={200}
                    value={maxIterations}
                    onChange={setMaxIterations}
                  />
                  <div className="text-xs text-gray-500 text-right">{maxIterations} iterations</div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-sm mb-1">Min Cell Size</div>
                    <InputNumber
                      min={8}
                      max={100}
                      value={minCellSize}
                      onChange={(v) => setMinCellSize(v || 16)}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="text-sm mb-1">Max Rows</div>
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
                  <div className="text-sm mb-1">Max Cols</div>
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
                  {isDetecting ? 'Optimizing...' : 'Run PSO Detection'}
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
                  <Col span={12}>
                    <Statistic
                      title="Fitness"
                      value={detection.grid.fitness.toFixed(2)}
                      valueStyle={{ color: '#22c55e' }}
                    />
                  </Col>
                  <Col span={12}>
                    <Statistic
                      title="Iterations"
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
            <strong>PSO Algorithm:</strong> Simulates a swarm of particles exploring the parameter space
            (rows, cols, offsetX, offsetY). Each particle evaluates grid quality based on edge alignment,
            content consistency, and coverage. The swarm converges to the optimal solution.
          </div>
        </Card>
      </div>
    </div>
  );
}
