import { useEffect, useRef } from 'react';
import { ADSENSE_CONFIG, isAdSenseConfigured } from '../../config/adsense';

interface AdSenseProps {
  adSlot: string; // 广告单元 ID
  adFormat?: 'auto' | 'fluid' | 'rectangle' | 'vertical' | 'horizontal';
  adStyle?: React.CSSProperties;
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle: unknown[];
  }
}

/**
 * Google AdSense 广告组件
 * 使用前需要：
 * 1. 在 index.html 中添加 AdSense 脚本
 * 2. 在 src/config/adsense.ts 中配置发布商 ID 和广告单元 ID
 */
const AdSense: React.FC<AdSenseProps> = ({
  adSlot,
  adFormat = 'auto',
  adStyle = { display: 'block' },
  className = '',
}) => {
  const adRef = useRef<HTMLModElement>(null);
  const isAdPushed = useRef(false);

  useEffect(() => {
    // 如果未配置或未启用，跳过
    if (!isAdSenseConfigured()) return;

    // 避免重复推送广告
    if (isAdPushed.current) return;

    try {
      // 推送广告到 Google AdSense
      if (window.adsbygoogle && adRef.current) {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        isAdPushed.current = true;
      }
    } catch (error) {
      console.error('AdSense 加载失败:', error);
    }
  }, []);

  // 如果未配置或未启用，返回占位符（开发环境）
  if (!isAdSenseConfigured()) {
    if (import.meta.env.DEV) {
      return (
        <div
          className={`adsense-placeholder border-2 border-dashed border-gray-300 bg-gray-50 flex items-center justify-center ${className}`}
          style={{ minHeight: '90px', ...adStyle }}
        >
          <span className="text-gray-400 text-sm">AdSense 广告位 ({adSlot})</span>
        </div>
      );
    }
    return null;
  }

  return (
    <div className={`adsense-container ${className}`}>
      <ins
        ref={adRef}
        className="adsbygoogle"
        style={adStyle}
        data-ad-client={ADSENSE_CONFIG.PUBLISHER_ID}
        data-ad-slot={adSlot}
        data-ad-format={adFormat}
        data-full-width-responsive="true"
      />
    </div>
  );
};

export default AdSense;
