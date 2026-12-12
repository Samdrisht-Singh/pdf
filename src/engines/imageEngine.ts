import {PDFDocument} from '@cantoo/pdf-lib';
import JSZip from 'jszip';
import type {ImageEditOptions, ImageOutputFormat, PageSizeKey} from '../types/document';
import {encodeImageDataToBmpBlob} from './bmpEncoder';
import {PAGE_DIMENSIONS} from './pdfEngine';
import {destroyPdfDocument, loadPdfDocument} from './pdfjsLoader';

let cachedWebpSupport: boolean | null = null;

/**
 * Checks whether the current browser canvas encoder genuinely emits image/webp.
 * If false (e.g. older Safari), WEBP output options are hidden in the UI.
 */
export function detectWebpEncodeSupport(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      cachedWebpSupport = false;
      return false;
    }
    ctx.fillStyle = '#d93025';
    ctx.fillRect(0, 0, 2, 2);
    const dataUrl = canvas.toDataURL('image/webp', 0.8);
    cachedWebpSupport = dataUrl.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

export function getSupportedImageOutputFormats(): {
  mime: ImageOutputFormat;
  label: string;
  ext: string;
}[] {
  const list: {mime: ImageOutputFormat; label: string; ext: string}[] = [
    {mime: 'image/png', label: 'PNG', ext: 'png'},
    {mime: 'image/jpeg', label: 'JPG', ext: 'jpg'},
  ];
  if (detectWebpEncodeSupport()) {
    list.push({mime: 'image/webp', label: 'WEBP', ext: 'webp'});
  }
  list.push({mime: 'image/bmp', label: 'BMP (24-bit)', ext: 'bmp'});
  return list;
}

export function extensionForMime(mime: ImageOutputFormat): string {
  switch (mime) {
    case 'image/png':
      return 'png';
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/bmp':
      return 'bmp';
  }
}

export async function verifyWebpBlob(blob: Blob): Promise<boolean> {
  if (blob.type !== 'image/webp') return false;
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (header.length < 12) return false;
  const riff =
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46;
  const webp =
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50;
  return riff && webp;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode image as ${mime}.`));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

export async function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Unable to decode image. Format may be unsupported by this browser.'));
    img.src = src;
  });
}

export async function processImageOnCanvas(
  img: HTMLImageElement,
  options: ImageEditOptions
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  mimeType: ImageOutputFormat;
}> {
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;

  const cropX = Math.max(0, Math.min(1, options.crop.x)) * natW;
  const cropY = Math.max(0, Math.min(1, options.crop.y)) * natH;
  const cropW = Math.max(1, Math.min(natW - cropX, options.crop.w * natW));
  const cropH = Math.max(1, Math.min(natH - cropY, options.crop.h * natH));

  const outW = Math.max(1, Math.round(options.targetWidth));
  const outH = Math.max(1, Math.round(options.targetHeight));
  const rotatedSwap =
    options.rotateDegrees === 90 || options.rotateDegrees === 270;

  const canvasW = rotatedSwap ? outH : outW;
  const canvasH = rotatedSwap ? outW : outH;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  // Fill background for opaque formats (JPG and 24-bit BMP)
  if (options.format === 'image/jpeg' || options.format === 'image/bmp') {
    ctx.fillStyle = options.backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  ctx.save();
  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.rotate((options.rotateDegrees * Math.PI) / 180);
  ctx.scale(options.flipHorizontal ? -1 : 1, options.flipVertical ? -1 : 1);
  ctx.drawImage(img, cropX, cropY, cropW, cropH, -outW / 2, -outH / 2, outW, outH);
  ctx.restore();

  if (options.format === 'image/bmp') {
    const imageData = ctx.getImageData(0, 0, canvasW, canvasH);
    const blob = encodeImageDataToBmpBlob(
      imageData,
      options.backgroundColor || '#ffffff'
    );
    return {blob, width: canvasW, height: canvasH, mimeType: 'image/bmp'};
  }

  if (options.format === 'image/webp') {
    if (!detectWebpEncodeSupport()) {
      throw new Error('This browser does not support WEBP encoding.');
    }
    const blob = await canvasToBlob(canvas, 'image/webp', options.quality);
    const validWebp = await verifyWebpBlob(blob);
    if (!validWebp) {
      throw new Error(
        'Browser returned a non-WEBP fallback instead of real WEBP bytes.'
      );
    }
    return {blob, width: canvasW, height: canvasH, mimeType: 'image/webp'};
  }

  const blob = await canvasToBlob(
    canvas,
    options.format,
    options.format === 'image/jpeg' ? options.quality : undefined
  );
  return {blob, width: canvasW, height: canvasH, mimeType: options.format};
}

export interface ImagesToPdfItem {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

export interface ImagesToPdfOptions {
  pageSize: PageSizeKey;
  orientation: 'auto' | 'portrait' | 'landscape';
  marginPt: number;
}

async function normalizeToEmbeddableImage(
  item: ImagesToPdfItem
): Promise<{bytes: Uint8Array; kind: 'png' | 'jpg'}> {
  // Fast path: check actual PNG / JPEG magic bytes so Node tests & browser work cleanly.
  const b = item.bytes;
  const isPng =
    b.length > 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47;
  if (isPng) return {bytes: b, kind: 'png'};

  const isJpg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (isJpg) return {bytes: b, kind: 'jpg'};

  // Browser conversion path for WEBP / BMP / GIF -> PNG via Canvas
  if (typeof document === 'undefined') {
    throw new Error(
      `Unsupported non-PNG/JPEG image "${item.name}" in non-browser environment.`
    );
  }
  const blob = new Blob([b.buffer as ArrayBuffer], {type: item.mimeType || 'image/png'});
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadHtmlImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0);
    const pngBlob = await canvasToBlob(canvas, 'image/png');
    return {
      bytes: new Uint8Array(await pngBlob.arrayBuffer()),
      kind: 'png',
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imagesToPdf(
  items: ImagesToPdfItem[],
  options: ImagesToPdfOptions
): Promise<Uint8Array> {
  if (items.length === 0) {
    throw new Error('Add at least one image to create a PDF.');
  }
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('FolioForge');

  for (const item of items) {
    const normalized = await normalizeToEmbeddableImage(item);
    const embedded =
      normalized.kind === 'png'
        ? await pdfDoc.embedPng(normalized.bytes)
        : await pdfDoc.embedJpg(normalized.bytes);

    const imgW = embedded.width;
    const imgH = embedded.height;

    if (options.pageSize === 'Fit') {
      const margin = Math.max(0, options.marginPt);
      const page = pdfDoc.addPage([imgW + margin * 2, imgH + margin * 2]);
      page.drawImage(embedded, {
        x: margin,
        y: margin,
        width: imgW,
        height: imgH,
      });
    } else {
      const [baseW, baseH] = PAGE_DIMENSIONS[options.pageSize];
      const useLandscape =
        options.orientation === 'landscape' ||
        (options.orientation === 'auto' && imgW > imgH);
      const pageW = useLandscape ? baseH : baseW;
      const pageH = useLandscape ? baseW : baseH;
      const margin = Math.max(0, Math.min(options.marginPt, Math.min(pageW, pageH) / 4));
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;
      const scale = Math.min(availW / imgW, availH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  return new Uint8Array(await pdfDoc.save());
}

export interface PdfToImagesOptions {
  pageNumbers: number[]; // 1-based
  format: ImageOutputFormat;
  quality: number;
  scale: number; // 1 = 72dpi, 2 = 144dpi, 3 = 216dpi
  backgroundColor: string;
}

export async function pdfPagesToImages(
  pdfBytes: Uint8Array,
  baseName: string,
  options: PdfToImagesOptions,
  onProgress?: (done: number, total: number) => void,
  signal?: {cancelled: boolean}
): Promise<{name: string; blob: Blob; pageNumber: number}[]> {
  if (options.format === 'image/webp' && !detectWebpEncodeSupport()) {
    throw new Error('This browser cannot encode WEBP images.');
  }

  const pdfDoc = await loadPdfDocument(pdfBytes);
  const results: {name: string; blob: Blob; pageNumber: number}[] = [];
  const cleanBase = baseName.replace(/\.pdf$/i, '');
  const ext = extensionForMime(options.format);

  try {
    const validPages = options.pageNumbers.filter(
      (p) => p >= 1 && p <= pdfDoc.numPages
    );
    for (let i = 0; i < validPages.length; i++) {
      if (signal?.cancelled) {
        throw new Error('Export cancelled.');
      }
      const pageNum = validPages[i];
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({scale: options.scale});

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      ctx.fillStyle = options.backgroundColor || '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      let blob: Blob;
      if (options.format === 'image/bmp') {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        blob = encodeImageDataToBmpBlob(
          imgData,
          options.backgroundColor || '#ffffff'
        );
      } else if (options.format === 'image/webp') {
        blob = await canvasToBlob(canvas, 'image/webp', options.quality);
        if (!(await verifyWebpBlob(blob))) {
          throw new Error('Browser did not output valid WEBP bytes.');
        }
      } else {
        blob = await canvasToBlob(
          canvas,
          options.format,
          options.format === 'image/jpeg' ? options.quality : undefined
        );
      }

      results.push({
        name: `${cleanBase}_page-${String(pageNum).padStart(3, '0')}.${ext}`,
        blob,
        pageNumber: pageNum,
      });
      onProgress?.(i + 1, validPages.length);
    }
  } finally {
    await destroyPdfDocument(pdfDoc);
  }

  return results;
}

export async function bundleFilesAsZip(
  files: {name: string; blob: Blob}[]
): Promise<Blob> {
  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.name, f.blob);
  }
  return zip.generateAsync({type: 'blob', compression: 'DEFLATE'});
}
