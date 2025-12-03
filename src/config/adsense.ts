/**
 * Google AdSense 配置
 *
 * 使用说明：
 * 1. 将 PUBLISHER_ID 替换为你的发布商 ID（从 AdSense 获取）
 * 2. 创建广告单元后，将对应的 Slot ID 填入下方
 */

export const ADSENSE_CONFIG = {
  // 发布商 ID（格式：ca-pub-XXXXXXXXXXXXXXXX）
  PUBLISHER_ID: 'ca-pub-XXXXXXXXXXXXXXXX',

  // 广告单元 ID
  AD_SLOTS: {
    // 页面顶部横幅广告
    HEADER_BANNER: '1234567890',

    // 内容中部广告
    CONTENT_MIDDLE: '0987654321',

    // 侧边栏广告
    SIDEBAR: '1122334455',

    // 页面底部广告
    FOOTER: '5544332211',

    // 网格模式页面专用
    GRID_MODE_TOP: '6677889900',
    GRID_MODE_RESULT: '9988776655',

    // 智能模式页面专用
    SMART_MODE_TOP: '1231231234',
    SMART_MODE_RESULT: '4324324321',
  },

  // 是否启用广告（可用于开发环境关闭广告）
  ENABLED: import.meta.env.PROD, // 仅在生产环境启用
};

/**
 * 检查 AdSense 是否已正确配置
 */
export function isAdSenseConfigured(): boolean {
  return (
    ADSENSE_CONFIG.PUBLISHER_ID !== 'ca-pub-XXXXXXXXXXXXXXXX' &&
    ADSENSE_CONFIG.ENABLED
  );
}
