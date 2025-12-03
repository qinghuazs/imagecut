# Google AdSense 集成指南

## 配置步骤

### 1. 获取 AdSense 账号信息

1. 访问 [Google AdSense](https://www.google.com/adsense/)
2. 登录或注册账号
3. 完成网站审核流程
4. 获取你的**发布商 ID**（格式：`ca-pub-XXXXXXXXXXXXXXXX`）

### 2. 创建广告单元

1. 在 AdSense 控制台，点击「广告」→「按广告单元」→「展示广告」
2. 创建新的广告单元，选择类型：
   - **自适应广告**（推荐）- 自动调整大小
   - **固定尺寸** - 如 728×90, 300×250 等
3. 获取**广告单元 ID**（格式：`1234567890`）

### 3. 更新代码中的 ID

#### 3.1 更新 index.html

将 `index.html` 中的发布商 ID 替换为你的真实 ID：

```html
<!-- 将 XXXXXXXXXXXXXXXX 替换为你的发布商 ID -->
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX"
     crossorigin="anonymous"></script>
```

#### 3.2 更新 AdSense 组件

打开 `src/components/AdSense/index.tsx`，将组件中的两处替换：

```tsx
// 第 47 行左右，替换发布商 ID
data-ad-client="ca-pub-XXXXXXXXXXXXXXXX"  // 替换为你的真实 ID
```

## 使用方法

### 在页面中添加广告

```tsx
import AdSense from '../../components/AdSense';

function MyPage() {
  return (
    <div>
      {/* 页面顶部横幅广告 */}
      <AdSense
        adSlot="1234567890"  // 替换为你的广告单元 ID
        adFormat="horizontal"
        className="my-4"
      />

      {/* 页面内容 */}
      <div>...</div>

      {/* 侧边栏广告 */}
      <AdSense
        adSlot="0987654321"  // 另一个广告单元 ID
        adFormat="vertical"
        adStyle={{ display: 'block', minHeight: '250px' }}
      />
    </div>
  );
}
```

### AdSense 组件参数

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `adSlot` | string | *必填* | 广告单元 ID |
| `adFormat` | string | `'auto'` | 广告格式：`auto`, `fluid`, `rectangle`, `vertical`, `horizontal` |
| `adStyle` | object | `{ display: 'block' }` | 自定义样式 |
| `className` | string | `''` | CSS 类名 |

## 推荐广告位置

### 1. 页面顶部（Header）
```tsx
<AdSense
  adSlot="YOUR_SLOT_ID"
  adFormat="horizontal"
  className="mb-6"
/>
```

### 2. 内容中间
```tsx
<div className="my-content">
  <p>一些内容...</p>

  <AdSense
    adSlot="YOUR_SLOT_ID"
    adFormat="rectangle"
    className="my-8 mx-auto max-w-4xl"
  />

  <p>更多内容...</p>
</div>
```

### 3. 侧边栏
```tsx
<aside className="sidebar">
  <AdSense
    adSlot="YOUR_SLOT_ID"
    adFormat="vertical"
    className="sticky top-4"
  />
</aside>
```

### 4. 页面底部
```tsx
<footer>
  <AdSense
    adSlot="YOUR_SLOT_ID"
    adFormat="horizontal"
    className="mt-8"
  />
</footer>
```

## 注意事项

### ⚠️ 策略违规风险

- ❌ **不要**在图片上传/处理按钮附近放置广告（可能误导点击）
- ❌ **不要**在弹窗、模态框中放置广告
- ❌ **不要**在一个页面放置超过 3 个广告单元
- ✅ **推荐**在内容自然分隔处放置广告
- ✅ **推荐**使用自适应格式提升用户体验

### 📊 广告显示说明

1. **测试阶段**：新广告单元可能显示空白，等待 AdSense 审核通过
2. **开发环境**：localhost 可能不显示广告，需要部署到真实域名
3. **生效时间**：新代码部署后，广告可能需要 10-30 分钟生效

### 🔍 调试

查看浏览器控制台是否有 AdSense 相关错误：

```javascript
// 检查 AdSense 是否加载
console.log(window.adsbygoogle);  // 应该是一个数组

// 检查广告请求
// 在 Network 标签中搜索 "googlesyndication"
```

## 示例：在 GridMode 页面添加广告

```tsx
// src/pages/GridMode/index.tsx
import AdSense from '../../components/AdSense';

export default function GridModePage() {
  return (
    <div className="grid-mode-page">
      {/* 顶部广告 */}
      <AdSense
        adSlot="1234567890"
        adFormat="horizontal"
        className="mb-6"
      />

      {/* 原有内容 */}
      <ImageUploader onImageSelect={setImage} />
      <GridConfigPanel config={gridConfig} onChange={setGridConfig} />

      {/* 结果区域上方广告 */}
      {slices.length > 0 && (
        <>
          <AdSense
            adSlot="0987654321"
            adFormat="rectangle"
            className="my-6 flex justify-center"
          />
          <ResultPanel slices={slices} />
        </>
      )}
    </div>
  );
}
```

## 收益优化建议

1. **位置测试**：尝试不同广告位置，观察点击率（CTR）
2. **颜色融合**：使用自适应广告自动匹配网站风格
3. **移动优化**：确保移动端广告不影响用户体验
4. **A/B 测试**：创建多个广告单元，测试最佳组合

## 相关资源

- [AdSense 官方文档](https://support.google.com/adsense)
- [AdSense 政策中心](https://support.google.com/adsense/answer/48182)
- [广告代码实施指南](https://support.google.com/adsense/answer/9274019)
