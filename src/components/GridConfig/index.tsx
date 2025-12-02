import { InputNumber, Collapse, Space, Switch, Tooltip } from 'antd';
import { SettingOutlined, InfoCircleOutlined } from '@ant-design/icons';
import type { GridConfig } from '../../types';

interface GridConfigProps {
  config: GridConfig;
  onChange: (config: GridConfig) => void;
  disabled?: boolean;
}

export default function GridConfigPanel({ config, onChange, disabled }: GridConfigProps) {
  const handleChange = (key: keyof GridConfig, value: number | null) => {
    if (value !== null && value >= 0) {
      onChange({ ...config, [key]: value });
    }
  };

  const handleBooleanChange = (key: keyof GridConfig, value: boolean) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <div className="space-y-4">
      {/* Basic Config */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Rows</label>
          <InputNumber
            min={1}
            max={100}
            value={config.rows}
            onChange={(v) => handleChange('rows', v)}
            disabled={disabled}
            className="w-full"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Columns</label>
          <InputNumber
            min={1}
            max={100}
            value={config.cols}
            onChange={(v) => handleChange('cols', v)}
            disabled={disabled}
            className="w-full"
          />
        </div>
      </div>

      {/* Advanced Config */}
      <Collapse
        ghost
        items={[
          {
            key: 'advanced',
            label: (
              <Space>
                <SettingOutlined />
                <span>Advanced Options</span>
              </Space>
            ),
            children: (
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Offset X (px)
                    </label>
                    <InputNumber
                      min={0}
                      value={config.offsetX}
                      onChange={(v) => handleChange('offsetX', v)}
                      disabled={disabled}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Offset Y (px)
                    </label>
                    <InputNumber
                      min={0}
                      value={config.offsetY}
                      onChange={(v) => handleChange('offsetY', v)}
                      disabled={disabled}
                      className="w-full"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Gap X (px)
                    </label>
                    <InputNumber
                      min={0}
                      value={config.gapX}
                      onChange={(v) => handleChange('gapX', v)}
                      disabled={disabled}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Gap Y (px)
                    </label>
                    <InputNumber
                      min={0}
                      value={config.gapY}
                      onChange={(v) => handleChange('gapY', v)}
                      disabled={disabled}
                      className="w-full"
                    />
                  </div>
                </div>

                {/* Content Centering */}
                <div className="border-t pt-4 mt-4">
                  <div className="flex items-center justify-between mb-3">
                    <Space>
                      <span className="text-sm font-medium text-gray-700">主体居中</span>
                      <Tooltip title="检测每个切片中的主体内容（非透明区域），并将其居中显示">
                        <InfoCircleOutlined className="text-gray-400" />
                      </Tooltip>
                    </Space>
                    <Switch
                      checked={config.centerContent ?? false}
                      onChange={(checked) => handleBooleanChange('centerContent', checked)}
                      disabled={disabled}
                    />
                  </div>
                  {config.centerContent && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        <Space>
                          <span>透明度阈值</span>
                          <Tooltip title="Alpha 值低于此阈值的像素被视为透明（0-255）">
                            <InfoCircleOutlined className="text-gray-400" />
                          </Tooltip>
                        </Space>
                      </label>
                      <InputNumber
                        min={0}
                        max={255}
                        value={config.alphaThreshold ?? 10}
                        onChange={(v) => handleChange('alphaThreshold', v)}
                        disabled={disabled}
                        className="w-full"
                      />
                    </div>
                  )}
                </div>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
