# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

图片切割工具 - 基于 React 19 + TypeScript + Vite 的单页应用，支持网格模式和智能检测模式的图片切割功能。

## 常用命令

```bash
npm run dev      # 启动开发服务器 (Vite HMR)
npm run build    # TypeScript 编译 + 生产构建
npm run lint     # ESLint 代码检查
npm run preview  # 预览生产构建
```

## 技术栈

- **框架**: React 19 + React Router DOM 7
- **语言**: TypeScript 5.9 (严格模式)
- **构建**: Vite 7
- **样式**: Tailwind CSS 4
- **UI**: Ant Design 6
- **工具**: JSZip (压缩), FileSaver (下载)

## 代码架构

```
src/
├── App.tsx                 # 路由配置 (/ 网格模式, /smart 智能模式)
├── main.tsx               # 应用入口
├── components/            # 可复用 UI 组件
│   ├── Layout/           # 导航布局
│   ├── ImageUploader/    # 图片上传
│   ├── PreviewCanvas/    # 网格预览画布
│   ├── GridConfig/       # 网格配置面板
│   └── ResultPanel/      # 结果展示
├── pages/                 # 页面组件
│   ├── GridMode/         # 网格切割模式
│   └── SmartMode/        # 智能检测模式
├── hooks/
│   └── useImageCutter.ts # 图片切割核心逻辑 (状态管理 + 方法)
├── utils/
│   ├── imageProcessor.ts # 图片切割算法
│   ├── downloadHelper.ts # 下载功能 (ZIP批量/单个)
│   └── smartDetector.ts  # 智能检测算法
└── types/
    └── index.ts          # 类型定义 (GridConfig, SliceResult 等)
```

## 核心数据流

1. **ImageUploader** → 用户上传图片
2. **useImageCutter hook** → 管理状态 (imageFile, gridConfig, slices)
3. **GridConfig** → 用户配置切割参数 (rows, cols, offset, gap)
4. **PreviewCanvas** → 实时预览网格
5. **imageProcessor.sliceImage()** → 执行切割
6. **ResultPanel** → 展示结果，支持下载

## 关键类型

```typescript
interface GridConfig {
  rows: number;      // 切割行数
  cols: number;      // 切割列数
  offsetX: number;   // X轴偏移
  offsetY: number;   // Y轴偏移
  gapX: number;      // 水平间距
  gapY: number;      // 垂直间距
}

interface SliceResult {
  index: number;
  row: number;
  col: number;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}
```

## 开发约定

- 组件采用目录结构 `ComponentName/index.tsx`
- Hook 以 `use` 前缀命名
- 工具函数放在 `utils/` 下按功能分文件
- 类型定义集中在 `types/index.ts`
- 严格 TypeScript 配置：禁止未使用变量和参数
