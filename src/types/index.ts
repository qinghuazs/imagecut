/**
 * Grid configuration for image slicing
 */
export interface GridConfig {
  /** Number of rows */
  rows: number;
  /** Number of columns */
  cols: number;
  /** X-axis offset from left edge */
  offsetX: number;
  /** Y-axis offset from top edge */
  offsetY: number;
  /** Horizontal gap between slices */
  gapX: number;
  /** Vertical gap between slices */
  gapY: number;
  /** Center the main content in each slice */
  centerContent?: boolean;
  /** Alpha threshold for detecting transparent pixels (0-255) */
  alphaThreshold?: number;
}

/**
 * Image size information
 */
export interface ImageSize {
  width: number;
  height: number;
}

/**
 * Single slice result after cutting
 */
export interface SliceResult {
  /** Slice index (0-based) */
  index: number;
  /** Row position (0-based) */
  row: number;
  /** Column position (0-based) */
  col: number;
  /** Image blob data */
  blob: Blob;
  /** Data URL for preview */
  dataUrl: string;
  /** Slice width */
  width: number;
  /** Slice height */
  height: number;
}

/**
 * Slice info for preview (without actual image data)
 */
export interface SliceInfo {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Default grid configuration
 */
export const DEFAULT_GRID_CONFIG: GridConfig = {
  rows: 4,
  cols: 6,
  offsetX: 0,
  offsetY: 0,
  gapX: 0,
  gapY: 0,
  centerContent: false,
  alphaThreshold: 10,
};
