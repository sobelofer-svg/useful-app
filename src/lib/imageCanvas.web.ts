import { fitWithin } from './attachmentPaths';

/** Decodes an image blob, downscales it to `maxSide` and re-encodes it as JPEG (via a canvas). */
export async function blobToJpeg(blob: Blob, maxSide: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    // White behind transparent PNGs, since JPEG has no alpha.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    const out = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    canvas.width = 0; // release the pixel memory
    if (!out) throw new Error('Could not encode image');
    return out;
  } finally {
    bitmap.close();
  }
}
