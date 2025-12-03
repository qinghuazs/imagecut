/**
 * AdSense 使用示例
 *
 * 这个文件展示了如何在页面中集成 Google AdSense 广告
 * 复制相关代码到你的实际页面中使用
 */

import AdSense from '../components/AdSense';
import { ADSENSE_CONFIG } from '../config/adsense';

/**
 * 示例 1: 在 Layout 中添加全局广告
 */
export function LayoutWithAds() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* 顶部导航栏 */}
      <header className="bg-white shadow">
        <nav className="container mx-auto px-4 py-4">
          {/* 导航内容 */}
        </nav>
      </header>

      {/* 顶部横幅广告 */}
      <AdSense
        adSlot={ADSENSE_CONFIG.AD_SLOTS.HEADER_BANNER}
        adFormat="horizontal"
        className="my-4"
        adStyle={{ display: 'block', minHeight: '90px' }}
      />

      {/* 主要内容 */}
      <main className="flex-1 container mx-auto px-4 py-8">
        {/* 页面内容 */}
      </main>

      {/* 底部广告 */}
      <AdSense
        adSlot={ADSENSE_CONFIG.AD_SLOTS.FOOTER}
        adFormat="horizontal"
        className="my-4"
      />

      {/* 页脚 */}
      <footer className="bg-gray-100 py-6">
        <div className="container mx-auto px-4 text-center text-gray-600">
          © 2024 ImageCut
        </div>
      </footer>
    </div>
  );
}

/**
 * 示例 2: 在网格模式页面中添加广告
 */
export function GridModeWithAds() {
  return (
    <div className="grid-mode-page p-6">
      {/* 页面标题 */}
      <h1 className="text-2xl font-bold mb-6">网格切割模式</h1>

      {/* 顶部广告 */}
      <AdSense
        adSlot={ADSENSE_CONFIG.AD_SLOTS.GRID_MODE_TOP}
        adFormat="horizontal"
        className="mb-6"
      />

      {/* 图片上传区域 */}
      <div className="upload-section mb-6">
        {/* ImageUploader 组件 */}
      </div>

      {/* 配置面板 */}
      <div className="config-section mb-6">
        {/* GridConfigPanel 组件 */}
      </div>

      {/* 预览区域 */}
      <div className="preview-section mb-6">
        {/* PreviewCanvas 组件 */}
      </div>

      {/* 结果区域上方的广告 */}
      <AdSense
        adSlot={ADSENSE_CONFIG.AD_SLOTS.GRID_MODE_RESULT}
        adFormat="rectangle"
        className="my-6 flex justify-center"
        adStyle={{ display: 'block', maxWidth: '728px', margin: '0 auto' }}
      />

      {/* 结果面板 */}
      <div className="result-section">
        {/* ResultPanel 组件 */}
      </div>
    </div>
  );
}

/**
 * 示例 3: 带侧边栏的布局
 */
export function LayoutWithSidebar() {
  return (
    <div className="flex gap-6 p-6">
      {/* 主内容区 */}
      <main className="flex-1">
        <h1 className="text-2xl font-bold mb-6">主要内容</h1>

        {/* 内容 */}
        <div className="content space-y-6">
          <p>段落内容...</p>

          {/* 内容中部广告 */}
          <AdSense
            adSlot={ADSENSE_CONFIG.AD_SLOTS.CONTENT_MIDDLE}
            adFormat="rectangle"
            className="my-8"
          />

          <p>更多内容...</p>
        </div>
      </main>

      {/* 侧边栏 */}
      <aside className="w-80">
        {/* 侧边栏广告（粘性定位） */}
        <div className="sticky top-4">
          <AdSense
            adSlot={ADSENSE_CONFIG.AD_SLOTS.SIDEBAR}
            adFormat="vertical"
            adStyle={{ display: 'block', minHeight: '600px' }}
          />
        </div>
      </aside>
    </div>
  );
}

/**
 * 示例 4: 响应式广告布局
 */
export function ResponsiveAdLayout() {
  return (
    <div className="responsive-ad-layout">
      {/* 桌面端：横幅广告 */}
      <div className="hidden md:block">
        <AdSense
          adSlot={ADSENSE_CONFIG.AD_SLOTS.HEADER_BANNER}
          adFormat="horizontal"
          className="my-4"
        />
      </div>

      {/* 移动端：自适应广告 */}
      <div className="block md:hidden">
        <AdSense
          adSlot={ADSENSE_CONFIG.AD_SLOTS.HEADER_BANNER}
          adFormat="auto"
          className="my-4"
          adStyle={{ display: 'block', minHeight: '50px' }}
        />
      </div>

      {/* 页面内容 */}
      <div className="content">
        {/* ... */}
      </div>
    </div>
  );
}

/**
 * 示例 5: 条件渲染广告（根据用户状态）
 */
export function ConditionalAdDisplay() {
  const isPremiumUser = false; // 假设这是从用户状态获取

  return (
    <div className="page">
      <h1>页面标题</h1>

      {/* 只向非会员用户显示广告 */}
      {!isPremiumUser && (
        <AdSense
          adSlot={ADSENSE_CONFIG.AD_SLOTS.CONTENT_MIDDLE}
          adFormat="auto"
          className="my-6"
        />
      )}

      <div className="content">
        {/* 页面内容 */}
      </div>
    </div>
  );
}
