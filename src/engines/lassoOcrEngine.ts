/**
 * Lasso -> Offline OCR Engine (Run 6C — ₹0, 100% local & offline).
 *
 * Crops any lassoed region on a rendered PDF page canvas and runs the
 * bundled offline Tesseract.js (`eng+hin`) OCR engine, returning clean text
 * ready to insert either as an editable PDF text box or as a new Study Note block.
 */
import type {NormalizedRect} from '../types/document';
import {
  runOcrOnPages,
  type OcrLanguage,
  type OcrProgressEvent,
  type OcrWordBox,
} from './ocrEngine';

export interface LassoOcrResult {
  text: string;
  confidence: number;
  words: OcrWordBox[];
  pageNumber: number;
  language: OcrLanguage;
  rect: NormalizedRect;
}

/**
 * Computes a clamped normalized bounding box (0..1) from lasso points in canvas CSS px.
 */
export function computeNormalizedRectFromLassoPoints(
  points: Array<{x: number; y: number}>,
  surfaceWidth: number,
  surfaceHeight: number
): NormalizedRect | null {
  if (points.length < 3 || surfaceWidth < 4 || surfaceHeight < 4) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const wPx = maxX - minX;
  const hPx = maxY - minY;
  if (wPx < 14 || hPx < 10) return null;

  const x = Math.max(0, Math.min(0.98, minX / surfaceWidth));
  const y = Math.max(0, Math.min(0.98, minY / surfaceHeight));
  const w = Math.max(0.02, Math.min(1 - x, wPx / surfaceWidth));
  const h = Math.max(0.02, Math.min(1 - y, hPx / surfaceHeight));
  return {x, y, w, h};
}

/**
 * Crops a normalized rectangle from a rendered PDF `<canvas>`, upscales small crops
 * cleanly with white padding for higher Tesseract accuracy, and returns PNG bytes.
 */
export async function cropNormalizedRectFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  rect: NormalizedRect
): Promise<{imageBytes: Uint8Array; width: number; height: number}> {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW < 4 || srcH < 4) {
    throw new Error('PDF page canvas is not rendered yet.');
  }

  const sx = Math.max(0, Math.floor(rect.x * srcW));
  const sy = Math.max(0, Math.floor(rect.y * srcH));
  const sw = Math.max(4, Math.min(srcW - sx, Math.ceil(rect.w * srcW)));
  const sh = Math.max(4, Math.min(srcH - sy, Math.ceil(rect.h * srcH)));

  // Upscale small lasso regions to at least ~2x so Tesseract LSTM recognizes crisp strokes
  const upscale = Math.min(2.5, Math.max(1, 360 / Math.max(1, Math.min(sw, sh))));
  const pad = 16;
  const outW = Math.max(32, Math.round(sw * upscale) + pad * 2);
  const outH = Math.max(32, Math.round(sh * upscale) + pad * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for lasso OCR crop.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    sourceCanvas,
    sx,
    sy,
    sw,
    sh,
    pad,
    pad,
    Math.round(sw * upscale),
    Math.round(sh * upscale)
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode lasso OCR image.'))),
      'image/png'
    );
  });
  const imageBytes = new Uint8Array(await blob.arrayBuffer());
  outCanvas.width = 0;
  outCanvas.height = 0;

  return {imageBytes, width: outW, height: outH};
}

/**
 * Runs 100% offline Tesseract.js (`eng+hin`) OCR on a cropped lasso region.
 */
export async function runLassoOfflineOcr(input: {
  imageBytes: Uint8Array;
  width: number;
  height: number;
  pageNumber: number;
  rect: NormalizedRect;
  language?: OcrLanguage;
  onProgress?: (event: OcrProgressEvent) => void;
  signal?: AbortSignal;
  nodeLangPath?: string;
}): Promise<LassoOcrResult> {
  const language: OcrLanguage = input.language ?? 'eng+hin';
  const [res] = await runOcrOnPages(
    [
      {
        pageNumber: input.pageNumber,
        width: input.width,
        height: input.height,
        imageBytes: input.imageBytes,
        imageMime: 'image/png',
      },
    ],
    language,
    {
      onProgress: input.onProgress,
      signal: input.signal,
      nodeLangPath: input.nodeLangPath,
    }
  );

  const cleanedText = (res?.text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    text: cleanedText,
    confidence: res?.confidence ?? 0,
    words: res?.words ?? [],
    pageNumber: input.pageNumber,
    language,
    rect: input.rect,
  };
}
