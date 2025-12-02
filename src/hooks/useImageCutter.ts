import { useState, useCallback } from 'react';
import type { GridConfig, ImageSize, SliceResult } from '../types';
import { sliceImage } from '../utils/imageProcessor';
import type { SliceImageOptions } from '../utils/imageProcessor';
import { downloadAllAsZip, downloadSingle } from '../utils/downloadHelper';
import { DEFAULT_GRID_CONFIG } from '../types';

export interface UseImageCutterReturn {
  // State
  imageFile: File | null;
  imageUrl: string;
  imageSize: ImageSize;
  gridConfig: GridConfig;
  slices: SliceResult[];
  isProcessing: boolean;

  // Actions
  setImage: (file: File, url: string, width: number, height: number) => void;
  setGridConfig: (config: GridConfig) => void;
  processImage: (options?: SliceImageOptions) => Promise<void>;
  downloadAll: () => Promise<void>;
  downloadOne: (index: number) => void;
  reset: () => void;
}

export function useImageCutter(): UseImageCutterReturn {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string>('');
  const [imageSize, setImageSize] = useState<ImageSize>({ width: 0, height: 0 });
  const [gridConfig, setGridConfig] = useState<GridConfig>(DEFAULT_GRID_CONFIG);
  const [slices, setSlices] = useState<SliceResult[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const setImage = useCallback(
    (file: File, url: string, width: number, height: number) => {
      setImageFile(file);
      setImageUrl(url);
      setImageSize({ width, height });
      setSlices([]); // Clear previous slices
    },
    []
  );

  const processImage = useCallback(async (options?: SliceImageOptions) => {
    if (!imageUrl || !imageSize.width || !imageSize.height) return;

    setIsProcessing(true);
    try {
      const results = await sliceImage(imageUrl, imageSize, gridConfig, options);
      setSlices(results);
    } catch (error) {
      console.error('Failed to process image:', error);
      throw error;
    } finally {
      setIsProcessing(false);
    }
  }, [imageUrl, imageSize, gridConfig]);

  const downloadAll = useCallback(async () => {
    if (slices.length === 0) return;

    const prefix = imageFile?.name.replace(/\.[^/.]+$/, '') || 'slice';
    await downloadAllAsZip(slices, prefix);
  }, [slices, imageFile]);

  const downloadOne = useCallback(
    (index: number) => {
      const slice = slices.find((s) => s.index === index);
      if (!slice) return;

      const prefix = imageFile?.name.replace(/\.[^/.]+$/, '') || 'slice';
      downloadSingle(slice, prefix);
    },
    [slices, imageFile]
  );

  const reset = useCallback(() => {
    setImageFile(null);
    setImageUrl('');
    setImageSize({ width: 0, height: 0 });
    setSlices([]);
    setGridConfig(DEFAULT_GRID_CONFIG);
  }, []);

  return {
    imageFile,
    imageUrl,
    imageSize,
    gridConfig,
    slices,
    isProcessing,
    setImage,
    setGridConfig,
    processImage,
    downloadAll,
    downloadOne,
    reset,
  };
}
