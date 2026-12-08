export interface OcrProgressUpdate {
  status: string;
  progress: number; // 0..100
}

/**
 * Upscales small images and converts colored text on light backgrounds to
 * high-contrast grayscale on an offscreen canvas for better Tesseract accuracy.
 */
async function preprocessImageForOcr(file: Blob): Promise<Blob> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    try {
      const targetMinWidth = 1500;
      const scale = bitmap.width < targetMinWidth ? Math.min(2.5, targetMinWidth / bitmap.width) : 1;
      const width = Math.round(bitmap.width * scale);
      const height = Math.round(bitmap.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);

      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      // Boost contrast on colored text (green/red/blue/brown) against white background
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] ?? 255;
        const g = data[i + 1] ?? 255;
        const b = data[i + 2] ?? 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Pull near-white pixels to pure white and darken colored text
        const out = lum > 225 ? 255 : Math.max(0, Math.round((lum - 40) * 1.1));
        data[i] = out;
        data[i + 1] = out;
        data[i + 2] = out;
      }
      ctx.putImageData(imageData, 0, 0);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      );
      return blob ?? file;
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}

export async function extractTextFromPlanImage(
  file: Blob,
  onProgress?: (update: OcrProgressUpdate) => void,
): Promise<string> {
  onProgress?.({ status: 'preparing', progress: 5 });
  const processedBlob = await preprocessImageForOcr(file);

  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('spa+eng', 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (typeof m.progress === 'number') {
        onProgress?.({
          status: m.status ?? 'recognizing',
          progress: Math.min(99, Math.max(10, Math.round(m.progress * 100))),
        });
      }
    },
  });

  try {
    const result = await worker.recognize(processedBlob);
    onProgress?.({ status: 'done', progress: 100 });
    return result.data.text ?? '';
  } finally {
    await worker.terminate();
  }
}
