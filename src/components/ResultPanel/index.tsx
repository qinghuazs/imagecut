import { Button, Card, Image, Tooltip, Space } from 'antd';
import { DownloadOutlined, ZoomInOutlined } from '@ant-design/icons';
import type { SliceResult } from '../../types';
import { useI18n } from '../../i18n';

interface ResultPanelProps {
  slices: SliceResult[];
  onDownloadOne: (index: number) => void;
}

export default function ResultPanel({ slices, onDownloadOne }: ResultPanelProps) {
  const { t } = useI18n();

  if (slices.length === 0) return null;

  return (
    <Card
      title={`${t.result.title} (${slices.length} ${t.common.images})`}
      className="mt-4"
      extra={
        <Space className="text-gray-500 text-sm">
          <ZoomInOutlined />
          <span>{t.result.clickToPreview}</span>
        </Space>
      }
    >
      <Image.PreviewGroup
        preview={{
          toolbarRender: (
            _,
            {
              transform: { scale },
              actions: { onZoomOut, onZoomIn, onRotateLeft, onRotateRight, onFlipX, onFlipY },
            }
          ) => (
            <Space size={12} className="toolbar-wrapper">
              <ZoomInOutlined onClick={onZoomIn} style={{ fontSize: 20, color: '#fff', cursor: 'pointer' }} />
              <span style={{ color: '#fff' }}>{Math.round(scale * 100)}%</span>
              <Button size="small" onClick={onZoomOut}>-</Button>
              <Button size="small" onClick={onZoomIn}>+</Button>
              <Button size="small" onClick={onRotateLeft}>↺</Button>
              <Button size="small" onClick={onRotateRight}>↻</Button>
              <Button size="small" onClick={onFlipX}>⇆</Button>
              <Button size="small" onClick={onFlipY}>⇅</Button>
            </Space>
          ),
          countRender: (current, total) => (
            <span style={{ color: '#fff', fontSize: 16 }}>
              {current} / {total}
            </span>
          ),
        }}
      >
        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2">
          {slices.map((slice) => (
            <div
              key={slice.index}
              className="relative group border border-gray-200 rounded overflow-hidden bg-white"
            >
              <Image
                src={slice.dataUrl}
                alt={`Slice ${slice.index + 1}`}
                className="w-full h-auto cursor-zoom-in"
                style={{ display: 'block' }}
                preview={{
                  mask: (
                    <div className="flex flex-col items-center justify-center h-full">
                      <ZoomInOutlined className="text-lg" />
                      <span className="text-xs mt-1">{t.common.preview}</span>
                    </div>
                  ),
                }}
              />
              {/* Hover overlay with download button */}
              <div
                className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={(e) => e.stopPropagation()}
              >
                <Tooltip title={t.common.download}>
                  <Button
                    type="primary"
                    size="small"
                    icon={<DownloadOutlined />}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownloadOne(slice.index);
                    }}
                  />
                </Tooltip>
              </div>
              {/* Index badge */}
              <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs text-center py-0.5">
                #{slice.index + 1}
                <span className="ml-1 text-gray-300">
                  ({slice.width}x{slice.height})
                </span>
              </div>
            </div>
          ))}
        </div>
      </Image.PreviewGroup>
    </Card>
  );
}
