import { Button, Card, Image, Tooltip } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import type { SliceResult } from '../../types';

interface ResultPanelProps {
  slices: SliceResult[];
  onDownloadOne: (index: number) => void;
}

export default function ResultPanel({ slices, onDownloadOne }: ResultPanelProps) {
  if (slices.length === 0) return null;

  return (
    <Card title={`Sliced Results (${slices.length} images)`} className="mt-4">
      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2">
        {slices.map((slice) => (
          <div
            key={slice.index}
            className="relative group border border-gray-200 rounded overflow-hidden"
          >
            <Image
              src={slice.dataUrl}
              alt={`Slice ${slice.index + 1}`}
              className="w-full h-auto"
              preview={{
                mask: <span className="text-xs">Preview</span>,
              }}
            />
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Tooltip title="Download this slice">
                <Button
                  type="primary"
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={() => onDownloadOne(slice.index)}
                />
              </Tooltip>
            </div>
            <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs text-center py-0.5">
              {slice.index + 1}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
