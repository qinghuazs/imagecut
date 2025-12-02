export default {
  // Common
  common: {
    reset: '重置',
    preview: '预览',
    download: '下载',
    processing: '处理中...',
    success: '成功',
    error: '错误',
    images: '张图片',
  },

  // Navigation
  nav: {
    gridMode: '网格模式',
    smartDetection: '智能检测',
    fftMode: 'FFT 模式',
    psoMode: 'PSO 模式',
  },

  // Image Uploader
  uploader: {
    title: '点击或拖拽图片上传',
    hint: '支持 PNG、JPG、WebP、GIF、BMP（最大 20MB）',
    invalidType: '请上传有效的图片文件（PNG、JPG、WebP、GIF、BMP）',
    tooLarge: '图片大小不能超过 20MB',
    loadError: '图片加载失败',
  },

  // Grid Config
  gridConfig: {
    title: '网格配置',
    rows: '行数',
    columns: '列数',
    advancedOptions: '高级选项',
    offsetX: 'X 偏移 (px)',
    offsetY: 'Y 偏移 (px)',
    gapX: '水平间距 (px)',
    gapY: '垂直间距 (px)',
  },

  // Grid Mode Page
  gridMode: {
    title: '网格模式 - 手动配置',
    subtitle: '手动配置行数、列数和偏移量来切割图片',
    fineTune: '微调',
    adjustGridLines: '调整网格线',
    dragTip: '拖动预览图上的蓝色线条来微调网格位置',
    sliceInfo: '切片信息',
    imageSize: '图片尺寸',
    sliceSize: '切片尺寸',
    totalSlices: '切片总数',
    sliceImage: '切割图片',
    downloadAll: '下载全部 (ZIP)',
    sliceSuccess: '图片切割成功！',
    sliceFailed: '图片切割失败',
    downloadStarted: '开始下载！',
    downloadFailed: '下载失败',
  },

  // Result Panel
  result: {
    title: '切割结果',
    clickToPreview: '点击预览',
  },

  // Footer
  footer: {
    privacy: '所有处理均在浏览器本地完成，不会上传任何图片到服务器。',
  },

  // Smart Mode
  smartMode: {
    title: '智能检测模式',
    subtitle: '根据内容自动检测并切割图片',
  },

  // FFT Mode
  fftMode: {
    title: 'FFT 模式',
    subtitle: '使用 FFT 算法进行图片分析和切割',
  },

  // PSO Mode
  psoMode: {
    title: 'PSO 模式',
    subtitle: '使用粒子群优化算法进行网格检测',
  },
};
