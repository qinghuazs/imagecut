# Grid 模式图片处理流程文档

## 一、流程概述

Grid 模式允许用户按照网格配置将一张图片切割成多个等大小的小图。整个处理流程分为 **6 个核心阶段**：

```
图片上传 → 配置网格 → 实时预览 → 执行切割 → 结果展示 → 批量下载
```

## 二、核心数据结构

### 2.1 GridConfig - 网格配置
```typescript
interface GridConfig {
  rows: number;      // 行数（纵向切割）
  cols: number;      // 列数（横向切割）
  offsetX: number;   // X轴偏移（从左边缘开始的像素）
  offsetY: number;   // Y轴偏移（从顶部开始的像素）
  gapX: number;      // 横向间距（列之间的像素）
  gapY: number;      // 纵向间距（行之间的像素）
}

// 默认配置
DEFAULT_GRID_CONFIG = {
  rows: 4,
  cols: 6,
  offsetX: 0,
  offsetY: 0,
  gapX: 0,
  gapY: 0,
}
```

### 2.2 SliceInfo - 切片位置信息（预览用）
```typescript
interface SliceInfo {
  index: number;   // 切片索引（0 开始，从左到右、从上到下）
  row: number;     // 所在行
  col: number;     // 所在列
  x: number;       // 在原图中的 X 坐标
  y: number;       // 在原图中的 Y 坐标
  width: number;   // 切片宽度
  height: number;  // 切片高度
}
```

### 2.3 SliceResult - 切片结果（包含实际图片数据）
```typescript
interface SliceResult {
  index: number;    // 切片索引
  row: number;      // 所在行
  col: number;      // 所在列
  blob: Blob;       // 图片二进制数据
  dataUrl: string;  // Base64 数据URL（用于预览）
  width: number;    // 实际宽度
  height: number;   // 实际高度
}
```

## 三、处理流程详解

### 阶段 1: 图片上传（ImageUploader 组件）

**文件位置**: `src/components/ImageUploader/index.tsx`

**执行步骤**:

1. **文件验证**
   - 检查文件类型（支持 png/jpeg/jpg/webp/gif/bmp）
   - 检查文件大小（最大 20MB）
   ```typescript
   const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/bmp'];
   const MAX_SIZE = 20 * 1024 * 1024; // 20MB
   ```

2. **读取图片文件**
   ```typescript
   const reader = new FileReader();
   reader.readAsDataURL(file);
   ```

3. **加载图片并获取尺寸**
   ```typescript
   const img = new Image();
   img.onload = () => {
     onImageLoad(file, imageUrl, img.width, img.height);
   };
   img.src = imageUrl;
   ```

4. **调用 Hook 存储状态**
   - 触发 `useImageCutter` 的 `setImage` 方法
   - 存储: File 对象、DataURL、图片宽高

**代码位置**: ImageUploader/index.tsx:39-51

---

### 阶段 2: 配置网格（GridConfig 组件）

**文件位置**: `src/components/GridConfig/index.tsx`

**可调参数**:
- 行数（rows）: 1-20
- 列数（cols）: 1-20
- X 偏移（offsetX）: 0-图片宽度
- Y 偏移（offsetY）: 0-图片高度
- X 间距（gapX）: 0-100px
- Y 间距（gapY）: 0-100px

**高级功能: 边界微调模式**

用户可启用「精细调整」模式，手动拖拽网格线调整边界：

1. **生成默认边界线**（GridMode/index.tsx:36-57）
   ```typescript
   // 行边界 = [y0, y1, y2, ..., yn]
   // 列边界 = [x0, x1, x2, ..., xm]

   const rowBounds = Array.from({ length: rows + 1 }, (_, i) => {
     const gapContribution = Math.min(i, Math.max(rows - 1, 0)) * gapY;
     return offsetY + i * sliceHeight + gapContribution;
   });
   ```

2. **用户手动调整**
   - 在 PreviewCanvas 上拖拽网格线
   - 实时更新 `rowBoundaries` 和 `colBoundaries` 数组

---

### 阶段 3: 实时预览（PreviewCanvas 组件）

**文件位置**: `src/components/PreviewCanvas/index.tsx`

**功能**:
1. 在 Canvas 上绘制原图
2. 根据 GridConfig 或自定义边界绘制网格线
3. 支持拖拽边界线进行微调
4. 计算并显示每个切片的尺寸信息

---

### 阶段 4: 执行切割（核心算法）

**文件位置**: `src/utils/imageProcessor.ts`

#### 4.1 计算切片尺寸

**函数**: `calculateSliceDimensions(imageSize, gridConfig)`
**代码位置**: imageProcessor.ts:12-26

```typescript
// 公式解析:
可用宽度 = 图片总宽度 - 左偏移 - (列数-1) × 横向间距
可用高度 = 图片总高度 - 上偏移 - (行数-1) × 纵向间距

单个切片宽度 = Math.floor(可用宽度 / 列数)
单个切片高度 = Math.floor(可用高度 / 行数)
```

**示例计算**:
```
图片: 1200×800px
配置: rows=4, cols=6, offsetX=10, offsetY=10, gapX=5, gapY=5

可用宽度 = 1200 - 10 - (6-1)×5 = 1165px
可用高度 = 800 - 10 - (4-1)×5 = 775px

切片宽度 = floor(1165 / 6) = 194px
切片高度 = floor(775 / 4) = 193px
```

---

#### 4.2 生成切片位置信息

有两种模式:

**模式 A: 标准网格模式**（基于 GridConfig）

**函数**: `generateSlicesFromConfig(imageSize, gridConfig)`
**代码位置**: imageProcessor.ts:28-54

```typescript
for (let row = 0; row < rows; row++) {
  for (let col = 0; col < cols; col++) {
    const x = offsetX + col * (sliceWidth + gapX);
    const y = offsetY + row * (sliceHeight + gapY);

    slices.push({
      index: row * cols + col,  // 索引顺序: 从左到右、从上到下
      row, col, x, y,
      width: sliceWidth,
      height: sliceHeight,
    });
  }
}
```

**模式 B: 自定义边界模式**（用户手动调整）

**函数**: `generateSlicesFromBoundaries(rowBoundaries, colBoundaries)`
**代码位置**: imageProcessor.ts:56-97

```typescript
// rowBoundaries = [0, 200, 400, 600, 800]
// colBoundaries = [0, 200, 400, 600, 800, 1000, 1200]

for (let row = 0; row < rows; row++) {
  const top = sortedRowBounds[row];
  const bottom = sortedRowBounds[row + 1];
  const height = Math.round(bottom - top);

  for (let col = 0; col < cols; col++) {
    const left = sortedColBounds[col];
    const right = sortedColBounds[col + 1];
    const width = Math.round(right - left);

    // 每个切片的宽高可能不同
    slices.push({ x: left, y: top, width, height, ... });
  }
}
```

---

#### 4.3 执行图片切割

**函数**: `sliceImage(imageUrl, imageSize, gridConfig, options)`
**代码位置**: imageProcessor.ts:102-156

**核心步骤**:

1. **加载原图**
   ```typescript
   const img = await loadImage(imageUrl);  // 创建 HTMLImageElement
   ```

2. **选择切片定义**
   ```typescript
   const sliceDefinitions = (有自定义边界)
     ? generateSlicesFromBoundaries(rowBoundaries, colBoundaries)
     : generateSlicesFromConfig(imageSize, gridConfig);
   ```

3. **逐个切割并转换**
   ```typescript
   for (const slice of sliceDefinitions) {
     // 1. 创建临时画布
     const canvas = document.createElement('canvas');
     canvas.width = slice.width;
     canvas.height = slice.height;

     // 2. 从原图绘制指定区域到画布
     const ctx = canvas.getContext('2d');
     ctx.drawImage(
       img,
       slice.x, slice.y, slice.width, slice.height,  // 源区域
       0, 0, slice.width, slice.height                // 目标区域
     );

     // 3. 转换为 Blob 和 DataURL
     const blob = await canvasToBlob(canvas, 'image/png');
     const dataUrl = canvas.toDataURL('image/png');

     results.push({
       ...slice,
       blob,      // 用于下载
       dataUrl,   // 用于预览
     });
   }
   ```

4. **边界安全处理**（imageProcessor.ts:124-131）
   ```typescript
   // 防止越界
   const safeX = Math.max(0, Math.round(slice.x));
   const safeY = Math.max(0, Math.round(slice.y));
   const safeWidth = Math.max(1, Math.min(rawWidth, imageSize.width - safeX));
   const safeHeight = Math.max(1, Math.min(rawHeight, imageSize.height - safeY));
   ```

---

### 阶段 5: 结果展示（ResultPanel 组件）

**文件位置**: `src/components/ResultPanel/index.tsx`

**功能**:
- 网格布局展示所有切片的缩略图
- 显示每个切片的尺寸信息
- 提供单个切片的下载按钮

---

### 阶段 6: 批量下载

**文件位置**: `src/utils/downloadHelper.ts`

#### 6.1 下载单个切片

**函数**: `downloadSingle(slice, prefix, format)`
**代码位置**: downloadHelper.ts:29-36

```typescript
const fileName = `${prefix}_001.png`;  // 例如: myimage_001.png
saveAs(slice.blob, fileName);          // 使用 file-saver 库
```

#### 6.2 批量下载 ZIP

**函数**: `downloadAllAsZip(slices, prefix, format)`
**代码位置**: downloadHelper.ts:8-24

```typescript
const zip = new JSZip();

// 将所有切片添加到 ZIP
slices.forEach((slice) => {
  const fileName = `${prefix}_${String(slice.index + 1).padStart(3, '0')}.png`;
  zip.file(fileName, slice.blob);
});

// 生成并下载 ZIP 文件
const content = await zip.generateAsync({ type: 'blob' });
saveAs(content, `${prefix}_slices.zip`);
```

**输出示例**:
```
myimage_slices.zip
├── myimage_001.png
├── myimage_002.png
├── myimage_003.png
├── ...
└── myimage_024.png  (4行×6列=24张)
```

---

## 四、状态管理（useImageCutter Hook）

**文件位置**: `src/hooks/useImageCutter.ts`

### 状态定义

```typescript
const [imageFile, setImageFile] = useState<File | null>(null);      // 原始文件
const [imageUrl, setImageUrl] = useState<string>('');               // DataURL
const [imageSize, setImageSize] = useState<ImageSize>({ width: 0, height: 0 });
const [gridConfig, setGridConfig] = useState<GridConfig>(DEFAULT_GRID_CONFIG);
const [slices, setSlices] = useState<SliceResult[]>([]);          // 切割结果
const [isProcessing, setIsProcessing] = useState(false);           // 处理中标志
```

### 核心方法

| 方法 | 功能 | 代码位置 |
|------|------|----------|
| `setImage()` | 存储上传的图片信息 | useImageCutter.ts:34-42 |
| `processImage()` | 调用切割算法执行切割 | useImageCutter.ts:44-57 |
| `downloadAll()` | 批量下载为 ZIP | useImageCutter.ts:59-64 |
| `downloadOne()` | 下载单个切片 | useImageCutter.ts:66-75 |
| `reset()` | 重置所有状态 | useImageCutter.ts:77-83 |

---

## 五、完整数据流图

```
┌─────────────────┐
│  用户上传图片    │
│ (ImageUploader) │
└────────┬────────┘
         │
         ↓
┌─────────────────────────┐
│  FileReader.readAsDataURL│  ← 读取文件为 Base64
└────────┬────────────────┘
         │
         ↓
┌─────────────────────────┐
│  new Image()            │  ← 获取图片尺寸
│  img.width / img.height │
└────────┬────────────────┘
         │
         ↓
┌──────────────────────────────┐
│  useImageCutter.setImage()   │  ← 存储到 Hook 状态
│  - imageFile: File           │
│  - imageUrl: string          │
│  - imageSize: {w, h}         │
└────────┬─────────────────────┘
         │
         ↓
┌──────────────────────────────┐
│  用户配置网格参数             │  ← GridConfig 组件
│  - rows, cols               │
│  - offsetX, offsetY         │
│  - gapX, gapY               │
│  [可选] 拖拽边界微调         │
└────────┬─────────────────────┘
         │
         ↓
┌──────────────────────────────┐
│  PreviewCanvas 实时预览      │  ← Canvas 绘制网格线
└────────┬─────────────────────┘
         │
         ↓
┌──────────────────────────────┐
│  点击「开始切割」按钮         │
└────────┬─────────────────────┘
         │
         ↓
┌──────────────────────────────────────────┐
│  useImageCutter.processImage()           │
│    ↓                                     │
│  imageProcessor.sliceImage()             │
│    ├─ calculateSliceDimensions()  ← 计算尺寸 │
│    ├─ generateSlicesFromConfig()  ← 生成位置 │
│    │   或 generateSlicesFromBoundaries() │
│    ├─ loadImage()                ← 加载原图 │
│    └─ for each slice:                   │
│        ├─ document.createElement('canvas')│
│        ├─ ctx.drawImage(...)      ← 绘制切片│
│        ├─ canvasToBlob()          ← 转 Blob │
│        └─ canvas.toDataURL()      ← 转 URL  │
└────────┬─────────────────────────────────┘
         │
         ↓
┌──────────────────────────────┐
│  setSlices(results)          │  ← 存储切割结果
│  - SliceResult[]             │
└────────┬─────────────────────┘
         │
         ↓
┌──────────────────────────────┐
│  ResultPanel 展示结果        │  ← 显示所有切片
└────────┬─────────────────────┘
         │
         ↓
┌──────────────────────────────┐
│  用户选择下载方式             │
├──────────────┬───────────────┤
│  下载单个     │  批量下载 ZIP  │
│downloadSingle│ downloadAllAsZip│
└──────────────┴───────────────┘
         │              │
         ↓              ↓
    saveAs()      JSZip.generate()
    (单文件)       → saveAs() (ZIP)
```

---

## 六、关键技术点

### 6.1 Canvas 图片切割原理

使用 `CanvasRenderingContext2D.drawImage()` 的 9 参数版本：

```typescript
ctx.drawImage(
  image,                              // 源图片
  sx, sy, sWidth, sHeight,           // 源矩形区域 (要裁剪的部分)
  dx, dy, dWidth, dHeight            // 目标矩形区域 (画布上的位置和大小)
);
```

**实际应用**（imageProcessor.ts:139）:
```typescript
ctx.drawImage(
  img,
  safeX, safeY, safeWidth, safeHeight,  // 从原图 (x, y) 取 width×height 区域
  0, 0, safeWidth, safeHeight           // 绘制到画布 (0,0) 位置，保持原尺寸
);
```

### 6.2 异步 Blob 转换

```typescript
function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to create blob'));
      },
      mimeType,
      0.95  // JPEG 质量参数 (PNG 会忽略)
    );
  });
}
```

### 6.3 切片索引顺序

切片按 **从左到右、从上到下** 的顺序编号：

```
4行×6列的索引分布:
┌───┬───┬───┬───┬───┬───┐
│ 0 │ 1 │ 2 │ 3 │ 4 │ 5 │  ← 第0行
├───┼───┼───┼───┼───┼───┤
│ 6 │ 7 │ 8 │ 9 │10 │11 │  ← 第1行
├───┼───┼───┼───┼───┼───┤
│12 │13 │14 │15 │16 │17 │  ← 第2行
├───┼───┼───┼───┼───┼───┤
│18 │19 │20 │21 │22 │23 │  ← 第3行
└───┴───┴───┴───┴───┴───┘

计算公式: index = row * cols + col
```

---

## 七、性能优化

1. **内存管理**
   - 每处理完一个切片立即转换为 Blob，释放 Canvas
   - 使用 `canvas.toBlob()` 而非 `canvas.toDataURL()` 减少内存占用

2. **并发处理**
   - 切片处理循环是同步的（避免浏览器卡顿）
   - 但每个 `canvasToBlob()` 是异步的，利用事件循环

3. **边界检查**
   - 所有坐标和尺寸都经过 `Math.max()` 和 `Math.min()` 校验
   - 防止负数或越界导致的渲染错误

---

## 八、错误处理

| 场景 | 处理方式 | 代码位置 |
|------|----------|----------|
| 图片加载失败 | `img.onerror` 捕获并提示 | ImageUploader/index.tsx:46 |
| 文件类型错误 | 上传前验证，拒绝非图片文件 | ImageUploader/index.tsx:27-29 |
| 文件过大 | 验证大小 > 20MB 则拒绝 | ImageUploader/index.tsx:33-35 |
| Canvas 上下文获取失败 | 抛出异常并终止处理 | imageProcessor.ts:137 |
| Blob 转换失败 | Promise reject 并向上传递 | imageProcessor.ts:173-188 |
| 切割失败 | try-catch 捕获并显示错误消息 | GridMode/index.tsx:82-97 |

---

## 九、扩展性

当前架构支持以下扩展：

1. **输出格式**
   - 可通过 `SliceImageOptions.outputFormat` 支持 PNG/JPEG/WebP
   - 修改 `mimeType` 参数即可

2. **压缩质量**
   - `canvasToBlob()` 的第三个参数可调整 JPEG 质量
   - 当前固定为 0.95（imageProcessor.ts:187）

3. **智能检测模式**
   - 已实现 Smart Mode（基于边缘检测）
   - 复用相同的切割引擎，只需改变 `sliceDefinitions` 的生成方式

4. **批处理**
   - 可扩展 Hook 支持多图片队列处理
   - 修改 `imageFile` 为数组即可

---

## 十、总结

Grid 模式的核心是 **坐标计算 + Canvas 裁剪** 的组合：

1. 根据网格配置计算每个切片的 (x, y, width, height)
2. 使用 Canvas API 从原图绘制指定区域到独立画布
3. 将画布转换为 Blob/DataURL 用于预览和下载
4. 通过 JSZip 打包所有切片实现批量下载

整个流程 **无需服务器**，完全在浏览器端完成，保护用户隐私的同时提供高效的切割体验。

---

**文档版本**: 1.0
**最后更新**: 2025-12-03
**维护者**: AI Assistant
