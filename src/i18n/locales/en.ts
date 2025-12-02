export default {
  // Common
  common: {
    reset: 'Reset',
    preview: 'Preview',
    download: 'Download',
    processing: 'Processing...',
    success: 'Success',
    error: 'Error',
    images: 'images',
  },

  // Navigation
  nav: {
    gridMode: 'Grid Mode',
    smartDetection: 'Smart Detection',
    fftMode: 'FFT Mode',
    psoMode: 'PSO Mode',
  },

  // Image Uploader
  uploader: {
    title: 'Click or drag image to upload',
    hint: 'Supports PNG, JPG, WebP, GIF, BMP (max 20MB)',
    invalidType: 'Please upload a valid image file (PNG, JPG, WebP, GIF, BMP)',
    tooLarge: 'Image size must be less than 20MB',
    loadError: 'Failed to load image',
  },

  // Grid Config
  gridConfig: {
    title: 'Grid Configuration',
    rows: 'Rows',
    columns: 'Columns',
    advancedOptions: 'Advanced Options',
    offsetX: 'Offset X (px)',
    offsetY: 'Offset Y (px)',
    gapX: 'Gap X (px)',
    gapY: 'Gap Y (px)',
  },

  // Grid Mode Page
  gridMode: {
    title: 'Grid Mode - Manual Configuration',
    subtitle: 'Manually configure rows, columns and offsets to slice your image',
    fineTune: 'Fine-tune',
    adjustGridLines: 'Adjust grid lines',
    dragTip: 'Drag the blue lines on the preview to fine-tune grid positions',
    sliceInfo: 'Slice Info',
    imageSize: 'Image Size',
    sliceSize: 'Slice Size',
    totalSlices: 'Total Slices',
    sliceImage: 'Slice Image',
    downloadAll: 'Download All (ZIP)',
    sliceSuccess: 'Image sliced successfully!',
    sliceFailed: 'Failed to slice image',
    downloadStarted: 'Download started!',
    downloadFailed: 'Failed to download',
  },

  // Result Panel
  result: {
    title: 'Sliced Results',
    clickToPreview: 'Click to preview',
  },

  // Footer
  footer: {
    privacy: 'All processing is done locally in your browser. No images are uploaded to any server.',
  },

  // Smart Mode
  smartMode: {
    title: 'Smart Detection Mode',
    subtitle: 'Automatically detect and slice image based on content',
  },

  // FFT Mode
  fftMode: {
    title: 'FFT Mode',
    subtitle: 'Use FFT algorithm for image analysis and slicing',
  },

  // PSO Mode
  psoMode: {
    title: 'PSO Mode',
    subtitle: 'Use Particle Swarm Optimization for grid detection',
  },
};
