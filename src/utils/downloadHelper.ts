import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import type { SliceResult } from '../types';

/**
 * Download all slices as a ZIP file
 */
export async function downloadAllAsZip(
  slices: SliceResult[],
  prefix: string = 'slice',
  format: 'png' | 'jpeg' | 'webp' = 'png'
): Promise<void> {
  const zip = new JSZip();

  // Add each slice to the ZIP
  slices.forEach((slice) => {
    const fileName = `${prefix}_${String(slice.index + 1).padStart(3, '0')}.${format}`;
    zip.file(fileName, slice.blob);
  });

  // Generate and download the ZIP
  const content = await zip.generateAsync({ type: 'blob' });
  saveAs(content, `${prefix}_slices.zip`);
}

/**
 * Download a single slice
 */
export function downloadSingle(
  slice: SliceResult,
  prefix: string = 'slice',
  format: 'png' | 'jpeg' | 'webp' = 'png'
): void {
  const fileName = `${prefix}_${String(slice.index + 1).padStart(3, '0')}.${format}`;
  saveAs(slice.blob, fileName);
}
