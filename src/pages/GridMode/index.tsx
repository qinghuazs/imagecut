import { useState, useCallback, useEffect } from 'react';
import { Card, Button, Space, Divider, message, Statistic, Row, Col, Switch } from 'antd';
import { ScissorOutlined, DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import ImageUploader from '../../components/ImageUploader';
import GridConfigPanel from '../../components/GridConfig';
import PreviewCanvas from '../../components/PreviewCanvas';
import ResultPanel from '../../components/ResultPanel';
import { useImageCutter } from '../../hooks/useImageCutter';
import { calculateSliceDimensions } from '../../utils/imageProcessor';
import type { SliceInfo } from '../../types';

export default function GridModePage() {
  const {
    imageUrl,
    imageSize,
    gridConfig,
    slices,
    isProcessing,
    setImage,
    setGridConfig,
    processImage,
    downloadAll,
    downloadOne,
    reset,
  } = useImageCutter();

  const [, setSliceInfo] = useState<SliceInfo[]>([]);

  // Boundary line adjustment states
  const [enableBoundaryAdjust, setEnableBoundaryAdjust] = useState(false);
  const [rowBoundaries, setRowBoundaries] = useState<number[]>([]);
  const [colBoundaries, setColBoundaries] = useState<number[]>([]);

  // Generate default boundaries from gridConfig
  const generateBoundaries = useCallback(() => {
    if (!imageSize.width || !imageSize.height) return;

    const { rows, cols, offsetX, offsetY, gapX, gapY } = gridConfig;
    const { width: sliceWidth, height: sliceHeight } = calculateSliceDimensions(imageSize, gridConfig);

    if (!sliceWidth || !sliceHeight) return;

    const rowBounds: number[] = Array.from({ length: rows + 1 }, (_, i) => {
      const gapContribution = Math.min(i, Math.max(rows - 1, 0)) * gapY;
      return offsetY + i * sliceHeight + gapContribution;
    });

    const colBounds: number[] = Array.from({ length: cols + 1 }, (_, i) => {
      const gapContribution = Math.min(i, Math.max(cols - 1, 0)) * gapX;
      return offsetX + i * sliceWidth + gapContribution;
    });

    setRowBoundaries(rowBounds);
    setColBoundaries(colBounds);
  }, [gridConfig, imageSize]);

  // Reset boundaries when toggling off or when image changes
  useEffect(() => {
    if (!enableBoundaryAdjust) {
      setRowBoundaries([]);
      setColBoundaries([]);
    }
  }, [enableBoundaryAdjust]);

  // Generate boundaries when enabling the feature
  const handleToggleBoundaryAdjust = (checked: boolean) => {
    setEnableBoundaryAdjust(checked);
    if (checked) {
      generateBoundaries();
    }
  };

  // Regenerate boundaries when gridConfig changes (only if enabled)
  useEffect(() => {
    if (enableBoundaryAdjust && imageSize.width && imageSize.height) {
      generateBoundaries();
    }
  }, [gridConfig.rows, gridConfig.cols, enableBoundaryAdjust, generateBoundaries, imageSize.width, imageSize.height]);

  const handleProcess = async () => {
    const hasCustomBoundaries =
      enableBoundaryAdjust && rowBoundaries.length > 1 && colBoundaries.length > 1;
    try {
      await processImage(
        hasCustomBoundaries
          ? {
              rowBoundaries,
              colBoundaries,
            }
          : undefined
      );
      message.success('Image sliced successfully!');
    } catch {
      message.error('Failed to slice image');
    }
  };

  const handleDownloadAll = async () => {
    try {
      await downloadAll();
      message.success('Download started!');
    } catch {
      message.error('Failed to download');
    }
  };

  const handleReset = () => {
    reset();
    setEnableBoundaryAdjust(false);
    setRowBoundaries([]);
    setColBoundaries([]);
  };

  const sliceDimensions = imageSize.width
    ? calculateSliceDimensions(imageSize, gridConfig)
    : { width: 0, height: 0 };

  const totalSlices = gridConfig.rows * gridConfig.cols;

  return (
    <div className="py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 flex items-center justify-center gap-2">
            <ScissorOutlined className="text-blue-500" />
            Grid Mode - Manual Configuration
          </h1>
          <p className="text-gray-500 mt-2">
            Manually configure rows, columns and offsets to slice your image
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel - Preview */}
          <div className="lg:col-span-2 space-y-4">
            {/* Upload Area (shown when no image) */}
            {!imageUrl && (
              <Card>
                <ImageUploader onImageLoad={setImage} />
              </Card>
            )}

            {/* Preview Area */}
            {imageUrl && (
              <Card
                title="Preview"
                extra={
                  <Button
                    icon={<ReloadOutlined />}
                    onClick={handleReset}
                    size="small"
                  >
                    Reset
                  </Button>
                }
              >
                <PreviewCanvas
                  imageUrl={imageUrl}
                  imageSize={imageSize}
                  gridConfig={gridConfig}
                  onSliceInfoChange={setSliceInfo}
                  onGridConfigChange={setGridConfig}
                  rowBoundaries={enableBoundaryAdjust ? rowBoundaries : undefined}
                  colBoundaries={enableBoundaryAdjust ? colBoundaries : undefined}
                  onRowBoundariesChange={setRowBoundaries}
                  onColBoundariesChange={setColBoundaries}
                />
              </Card>
            )}

            {/* Results */}
            <ResultPanel slices={slices} onDownloadOne={downloadOne} />
          </div>

          {/* Right Panel - Config */}
          <div className="space-y-4">
            {/* Grid Config */}
            <Card title="Grid Configuration">
              <GridConfigPanel
                config={gridConfig}
                onChange={setGridConfig}
                disabled={isProcessing}
              />
            </Card>

            {/* Fine-tune Toggle */}
            {imageUrl && (
              <Card title="Fine-tune" size="small">
                <div className="flex items-center justify-between">
                  <span className="text-sm">Adjust grid lines</span>
                  <Switch
                    checked={enableBoundaryAdjust}
                    onChange={handleToggleBoundaryAdjust}
                    disabled={!imageUrl}
                  />
                </div>
                {enableBoundaryAdjust && (
                  <p className="text-xs text-gray-500 mt-2">
                    Drag the blue lines on the preview to fine-tune grid positions
                  </p>
                )}
              </Card>
            )}

            {/* Stats */}
            {imageUrl && (
              <Card title="Slice Info">
                <Row gutter={16}>
                  <Col span={12}>
                    <Statistic
                      title="Image Size"
                      value={`${imageSize.width} x ${imageSize.height}`}
                      valueStyle={{ fontSize: 14 }}
                    />
                  </Col>
                  <Col span={12}>
                    <Statistic
                      title="Slice Size"
                      value={`${sliceDimensions.width} x ${sliceDimensions.height}`}
                      valueStyle={{ fontSize: 14 }}
                    />
                  </Col>
                </Row>
                <Divider className="my-3" />
                <Row>
                  <Col span={24}>
                    <Statistic
                      title="Total Slices"
                      value={totalSlices}
                      suffix="images"
                      valueStyle={{ fontSize: 20, color: '#1890ff' }}
                    />
                  </Col>
                </Row>
              </Card>
            )}

            {/* Actions */}
            {imageUrl && (
              <Card>
                <Space direction="vertical" className="w-full">
                  <Button
                    type="primary"
                    icon={<ScissorOutlined />}
                    onClick={handleProcess}
                    loading={isProcessing}
                    block
                    size="large"
                  >
                    {isProcessing ? 'Processing...' : 'Slice Image'}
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

            {/* Upload button when image exists */}
            {imageUrl && (
              <Card size="small">
                <ImageUploader onImageLoad={setImage} disabled={isProcessing} />
              </Card>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-8 text-gray-400 text-sm">
          All processing is done locally in your browser. No images are uploaded to any server.
        </div>
      </div>
    </div>
  );
}
