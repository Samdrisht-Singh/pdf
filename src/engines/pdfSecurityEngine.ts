import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from '@cantoo/pdf-lib';
import {validatePdfBytes} from './pdfEngine';
import {destroyPdfDocument, loadPdfDocument} from './pdfjsLoader';

export interface EncryptPdfOptions {
  userPassword: string;
  ownerPassword?: string;
  allowPrinting: boolean;
  allowCopying: boolean;
  allowModifying: boolean;
}

export interface RedactionBox {
  id: string;
  pageNumber: number; // 1-based
  // Normalized 0..1 relative to page top-left
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RedactedPageImage {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  imageBytes: Uint8Array;
  imageMime: 'image/png' | 'image/jpeg';
}

export interface CompressResult {
  bytes: Uint8Array;
  originalSize: number;
  newSize: number;
  savedBytes: number;
  savedPercent: number;
  textPreserved: boolean;
}

export interface GrayscaleTextSafeResult {
  bytes: Uint8Array;
  transformedStreams: number;
  embeddedImageCount: number;
}

export interface RepairPdfResult {
  bytes: Uint8Array;
  salvagedPages: number;
  totalDetectedPages: number;
  warnings: string[];
}

export interface ExtractedPdfImage {
  name: string;
  mimeType: 'image/jpeg';
  bytes: Uint8Array;
  width?: number;
  height?: number;
}

/**
 * Strips all standard Info metadata and XMP /Metadata streams from a PDFDocument.
 */
export function stripAllPdfMetadata(doc: PDFDocument): void {
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setProducer('');
  doc.setCreator('');
  try {
    doc.catalog.delete(PDFName.of('Metadata'));
  } catch {
    // ignore if absent
  }
  try {
    const trailerInfo = doc.context.trailerInfo;
    if (trailerInfo && 'Info' in trailerInfo) {
      delete (trailerInfo as {Info?: unknown}).Info;
    }
  } catch {
    // ignore if absent
  }
}

/**
 * Checks whether a PDF requires a password to open.
 */
export async function isPdfPasswordProtected(bytes: Uint8Array): Promise<boolean> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) return false;
  try {
    await PDFDocument.load(bytes);
    return false;
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    return msg.includes('encrypt') || msg.includes('password');
  }
}

/**
 * Applies real AES-256 PDF encryption via @cantoo/pdf-lib (MIT).
 */
export async function encryptPdfBytes(
  bytes: Uint8Array,
  options: EncryptPdfOptions
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const userPassword = options.userPassword.trim();
  if (!userPassword) {
    throw new Error('Enter a document password to encrypt this PDF.');
  }

  const doc = await PDFDocument.load(bytes);
  doc.encrypt({
    userPassword,
    ownerPassword: options.ownerPassword?.trim() || userPassword,
    permissions: {
      printing: options.allowPrinting ? 'highResolution' : false,
      modifying: options.allowModifying,
      copying: options.allowCopying,
      annotating: options.allowModifying,
      fillingForms: options.allowModifying,
      contentAccessibility: options.allowCopying,
      documentAssembly: options.allowModifying,
    },
  });

  return new Uint8Array(await doc.save());
}

/**
 * Removes encryption from a password-protected PDF when the user supplies
 * the authorized password, rebuilding into a clean unencrypted PDF.
 */
export async function unlockPdfBytes(
  bytes: Uint8Array,
  password: string
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  if (!password) {
    throw new Error('Enter the authorized PDF password to unlock this document.');
  }

  let src: PDFDocument;
  try {
    src = await PDFDocument.load(bytes, {password});
  } catch {
    throw new Error(
      'Incorrect password or unsupported encryption algorithm. Verify your password and try again.'
    );
  }

  const fresh = await PDFDocument.create();
  const indices = Array.from({length: src.getPageCount()}, (_, i) => i);
  const copied = await fresh.copyPages(src, indices);
  for (const p of copied) {
    fresh.addPage(p);
  }
  return new Uint8Array(await fresh.save({useObjectStreams: true}));
}

/**
 * Browser helper: renders a PDF page at 216 DPI (scale = 3.0) and burns
 * opaque black (#000000) redaction rectangles directly over the pixel buffer.
 */
export async function renderRedactedPagesInBrowser(
  pdfBytes: Uint8Array,
  pageNumbers1Based: number[],
  redactions: RedactionBox[],
  onProgress?: (current: number, total: number) => void
): Promise<RedactedPageImage[]> {
  const pdfDoc = await loadPdfDocument(pdfBytes);
  const results: RedactedPageImage[] = [];

  try {
    const uniquePages = Array.from(new Set(pageNumbers1Based)).sort((a, b) => a - b);
    for (let i = 0; i < uniquePages.length; i++) {
      const pageNum = uniquePages[i];
      if (pageNum < 1 || pageNum > pdfDoc.numPages) continue;
      onProgress?.(i + 1, uniquePages.length);

      const page = await pdfDoc.getPage(pageNum);
      const baseVp = page.getViewport({scale: 1});
      const renderVp = page.getViewport({scale: 3.0}); // 216 DPI crisp burn-in

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderVp.width));
      canvas.height = Math.max(1, Math.round(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable for redaction.');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({canvasContext: ctx, viewport: renderVp, canvas}).promise;

      // Burn opaque black masks directly into the raster pixels
      const pageBoxes = redactions.filter((r) => r.pageNumber === pageNum);
      ctx.fillStyle = '#000000';
      for (const box of pageBoxes) {
        const bx = Math.floor(box.x * canvas.width);
        const by = Math.floor(box.y * canvas.height);
        const bw = Math.ceil(box.w * canvas.width);
        const bh = Math.ceil(box.h * canvas.height);
        ctx.fillRect(bx, by, Math.max(2, bw), Math.max(2, bh));
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode redacted page image.'))),
          'image/png'
        );
      });
      const imageBytes = new Uint8Array(await blob.arrayBuffer());
      canvas.width = 0;
      canvas.height = 0;

      results.push({
        pageNumber: pageNum,
        widthPt: baseVp.width,
        heightPt: baseVp.height,
        imageBytes,
        imageMime: 'image/png',
      });
    }
    return results;
  } finally {
    destroyPdfDocument(pdfDoc);
  }
}

/**
 * True content-destructive redaction:
 * 1. Builds a brand-new fresh PDF (never leaves incremental updates or orphaned objects).
 * 2. Replaces every redacted page (or all pages if `flattenAllPages` is enabled) with
 *    a rasterized burn-in image containing ZERO original text or vector streams.
 * 3. Strips ALL document metadata (Info dictionary & XMP /Metadata stream).
 */
export async function buildRedactedFreshPdf(
  originalBytes: Uint8Array,
  redactedImages: RedactedPageImage[],
  options?: {flattenAllPages?: boolean}
): Promise<Uint8Array> {
  const check = validatePdfBytes(originalBytes);
  if (!check.valid) throw new Error(check.error);
  if (redactedImages.length === 0) {
    throw new Error('Add at least one redaction box before applying permanent redaction.');
  }

  const src = await PDFDocument.load(originalBytes);
  const totalPages = src.getPageCount();
  const byPage = new Map(redactedImages.map((img) => [img.pageNumber, img]));

  const fresh = await PDFDocument.create();

  for (let pNum = 1; pNum <= totalPages; pNum++) {
    const burned = byPage.get(pNum);
    if (burned) {
      const embedded =
        burned.imageMime === 'image/jpeg'
          ? await fresh.embedJpg(burned.imageBytes)
          : await fresh.embedPng(burned.imageBytes);
      const page = fresh.addPage([burned.widthPt, burned.heightPt]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: burned.widthPt,
        height: burned.heightPt,
      });
    } else if (!options?.flattenAllPages) {
      const [copied] = await fresh.copyPages(src, [pNum - 1]);
      fresh.addPage(copied);
    }
  }

  stripAllPdfMetadata(fresh);
  return new Uint8Array(await fresh.save({useObjectStreams: true, addDefaultPage: false}));
}

/**
 * Default Compress PDF (Selectable-Text-First):
 * Rebuilds pages into a fresh PDF with object stream compression & orphan pruning
 * while keeping 100% of text vector and selectable.
 */
export async function compressPdfLossless(
  bytes: Uint8Array,
  options?: {stripMetadata?: boolean}
): Promise<CompressResult> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const src = await PDFDocument.load(bytes);
  const fresh = await PDFDocument.create();
  const indices = Array.from({length: src.getPageCount()}, (_, i) => i);
  const copied = await fresh.copyPages(src, indices);
  for (const p of copied) {
    fresh.addPage(p);
  }
  if (options?.stripMetadata) {
    stripAllPdfMetadata(fresh);
  }

  const compressed = new Uint8Array(
    await fresh.save({useObjectStreams: true, addDefaultPage: false})
  );
  const originalSize = bytes.byteLength;
  const newSize = compressed.byteLength;
  const savedBytes = Math.max(0, originalSize - newSize);
  const savedPercent =
    originalSize > 0 ? Math.round((savedBytes / originalSize) * 1000) / 10 : 0;

  return {
    bytes: compressed,
    originalSize,
    newSize,
    savedBytes,
    savedPercent,
    textPreserved: true,
  };
}

/**
 * Optional Maximum Raster Compression (MUST warn user first that text becomes images):
 * Renders pages at target DPI and JPEG quality into a fresh compact PDF.
 */
export async function compressPdfRaster(
  bytes: Uint8Array,
  options: {
    dpi: 96 | 120 | 150;
    jpegQuality: number; // 0.45..0.9
    onProgress?: (current: number, total: number) => void;
  }
): Promise<CompressResult> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const pdfDoc = await loadPdfDocument(bytes);
  const fresh = await PDFDocument.create();
  const scale = options.dpi / 72;

  try {
    for (let pNum = 1; pNum <= pdfDoc.numPages; pNum++) {
      options.onProgress?.(pNum, pdfDoc.numPages);
      const page = await pdfDoc.getPage(pNum);
      const baseVp = page.getViewport({scale: 1});
      const renderVp = page.getViewport({scale});

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderVp.width));
      canvas.height = Math.max(1, Math.round(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({canvasContext: ctx, viewport: renderVp, canvas}).promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode compressed page.'))),
          'image/jpeg',
          Math.max(0.4, Math.min(0.92, options.jpegQuality))
        );
      });
      const jpgBytes = new Uint8Array(await blob.arrayBuffer());
      canvas.width = 0;
      canvas.height = 0;

      const embedded = await fresh.embedJpg(jpgBytes);
      const newPage = fresh.addPage([baseVp.width, baseVp.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });
    }

    const out = new Uint8Array(await fresh.save({useObjectStreams: true}));
    const originalSize = bytes.byteLength;
    const newSize = out.byteLength;
    const savedBytes = Math.max(0, originalSize - newSize);
    const savedPercent =
      originalSize > 0 ? Math.round((savedBytes / originalSize) * 1000) / 10 : 0;

    return {
      bytes: out,
      originalSize,
      newSize,
      savedBytes,
      savedPercent,
      textPreserved: false,
    };
  } finally {
    destroyPdfDocument(pdfDoc);
  }
}

/**
 * Rewrites PDF RGB (rg/RG) and CMYK (k/K) color operators in a content stream
 * into exact Rec.709 grayscale (g/G) while leaving all text & fonts intact.
 */
function transformContentStreamToGrayscale(streamText: string): string {
  const num = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+))';
  // RGB non-stroking (rg) and stroking (RG)
  const rgbRe = new RegExp(`(^|[\\s\\]\\)])${num}\\s+${num}\\s+${num}\\s+(rg|RG)(?=\\s|$)`, 'g');
  let out = streamText.replace(
    rgbRe,
    (_m, prefix: string, rS: string, gS: string, bS: string, op: string) => {
      const r = parseFloat(rS);
      const g = parseFloat(gS);
      const b = parseFloat(bS);
      const lum = Math.max(0, Math.min(1, 0.2126 * r + 0.7152 * g + 0.0722 * b));
      const grayOp = op === 'RG' ? 'G' : 'g';
      return `${prefix}${lum.toFixed(4)} ${grayOp}`;
    }
  );

  // CMYK non-stroking (k) and stroking (K)
  const cmykRe = new RegExp(
    `(^|[\\s\\]\\)])${num}\\s+${num}\\s+${num}\\s+${num}\\s+(k|K)(?=\\s|$)`,
    'g'
  );
  out = out.replace(
    cmykRe,
    (_m, prefix: string, cS: string, mS: string, yS: string, kS: string, op: string) => {
      const c = parseFloat(cS);
      const m = parseFloat(mS);
      const y = parseFloat(yS);
      const k = parseFloat(kS);
      const r = (1 - c) * (1 - k);
      const g = (1 - m) * (1 - k);
      const b = (1 - y) * (1 - k);
      const lum = Math.max(0, Math.min(1, 0.2126 * r + 0.7152 * g + 0.0722 * b));
      const grayOp = op === 'K' ? 'G' : 'g';
      return `${prefix}${lum.toFixed(4)} ${grayOp}`;
    }
  );

  return out;
}

/**
 * Default Grayscale PDF (Selectable-Text-First):
 * Rewrites vector/text RGB & CMYK color operators in page content streams to Rec.709 grayscale
 * so all text remains 100% selectable. Counts embedded color images so the UI can transparently
 * advise if full raster grayscale is needed for color photographs.
 */
export async function convertPdfToGrayscaleTextSafe(
  bytes: Uint8Array
): Promise<GrayscaleTextSafeResult> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const doc = await PDFDocument.load(bytes);
  let transformedStreams = 0;
  let embeddedImageCount = 0;

  // Count embedded image XObjects
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream) {
      const subtype = obj.dict.get(PDFName.of('Subtype'));
      if (subtype === PDFName.of('Image')) {
        embeddedImageCount++;
      }
    }
  }

  const decoder = new TextDecoder('latin1');
  const encoder = new TextEncoder();

  const rewriteRawStreamRef = (ref: unknown) => {
    const obj = doc.context.lookup(ref as never);
    if (!(obj instanceof PDFRawStream)) return;
    try {
      const decodedBytes = decodePDFRawStream(obj).decode();
      const text = decoder.decode(decodedBytes);
      const nextText = transformContentStreamToGrayscale(text);
      if (nextText !== text) {
        const nextStream = doc.context.flateStream(encoder.encode(nextText));
        doc.context.assign(ref as never, nextStream);
        transformedStreams++;
      }
    } catch {
      // Skip non-flate / unusual stream encodings cleanly without breaking document
    }
  };

  for (const page of doc.getPages()) {
    const contents = page.node.get(PDFName.of('Contents'));
    if (!contents) continue;
    const resolved = doc.context.lookup(contents);
    if (resolved instanceof PDFArray) {
      for (let i = 0; i < resolved.size(); i++) {
        rewriteRawStreamRef(resolved.get(i));
      }
    } else {
      rewriteRawStreamRef(contents);
    }
  }

  return {
    bytes: new Uint8Array(await doc.save({useObjectStreams: true})),
    transformedStreams,
    embeddedImageCount,
  };
}

/**
 * Optional Guaranteed Full Raster Grayscale (MUST warn user first that text becomes images):
 * Renders every page including embedded photos/charts into crisp 150 DPI grayscale bitmaps.
 */
export async function convertPdfToGrayscaleRaster(
  bytes: Uint8Array,
  options?: {dpi?: 150 | 216; onProgress?: (current: number, total: number) => void}
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const pdfDoc = await loadPdfDocument(bytes);
  const fresh = await PDFDocument.create();
  const scale = (options?.dpi ?? 150) / 72;

  try {
    for (let pNum = 1; pNum <= pdfDoc.numPages; pNum++) {
      options?.onProgress?.(pNum, pdfDoc.numPages);
      const page = await pdfDoc.getPage(pNum);
      const baseVp = page.getViewport({scale: 1});
      const renderVp = page.getViewport({scale});

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderVp.width));
      canvas.height = Math.max(1, Math.round(renderVp.height));
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({canvasContext: ctx, viewport: renderVp, canvas}).promise;

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
        d[i] = lum;
        d[i + 1] = lum;
        d[i + 2] = lum;
      }
      ctx.putImageData(imgData, 0, 0);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode grayscale page.'))),
          'image/jpeg',
          0.9
        );
      });
      const jpgBytes = new Uint8Array(await blob.arrayBuffer());
      canvas.width = 0;
      canvas.height = 0;

      const embedded = await fresh.embedJpg(jpgBytes);
      const newPage = fresh.addPage([baseVp.width, baseVp.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });
    }

    return new Uint8Array(await fresh.save({useObjectStreams: true}));
  } finally {
    destroyPdfDocument(pdfDoc);
  }
}

/**
 * Leniently parses a damaged PDF (skipping invalid objects / trailing garbage where possible)
 * and salvages every recoverable page into a clean freshly written PDF.
 */
export async function repairDamagedPdf(bytes: Uint8Array): Promise<RepairPdfResult> {
  if (bytes.byteLength < 16) {
    throw new Error('File is too small to contain a valid PDF structure.');
  }
  const warnings: string[] = [];

  // Trim leading garbage bytes before %PDF- if present
  let workingBytes = bytes;
  const headerStr = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(2048, bytes.length)));
  const headerIdx = headerStr.indexOf('%PDF-');
  if (headerIdx > 0) {
    workingBytes = bytes.subarray(headerIdx);
    warnings.push(`Trimmed ${headerIdx} corrupted leading byte(s) before %PDF- header.`);
  } else if (headerIdx < 0) {
    throw new Error('No %PDF- signature found in file. This document cannot be repaired locally.');
  }

  let src: PDFDocument;
  try {
    src = await PDFDocument.load(workingBytes, {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
      updateMetadata: false,
    });
  } catch (err) {
    throw new Error(
      `PDF cross-reference structure is too severely damaged to recover (${
        err instanceof Error ? err.message : String(err)
      }).`
    );
  }

  const totalDetectedPages = src.getPageCount();
  if (totalDetectedPages === 0) {
    throw new Error('No recoverable pages found inside this PDF.');
  }

  const fresh = await PDFDocument.create();
  let salvagedPages = 0;
  for (let i = 0; i < totalDetectedPages; i++) {
    try {
      const [copied] = await fresh.copyPages(src, [i]);
      fresh.addPage(copied);
      salvagedPages++;
    } catch {
      warnings.push(`Page ${i + 1} could not be salvaged and was skipped.`);
    }
  }

  if (salvagedPages === 0) {
    throw new Error('None of the pages could be copied from the damaged PDF.');
  }

  const out = new Uint8Array(await fresh.save({useObjectStreams: true}));
  return {
    bytes: out,
    salvagedPages,
    totalDetectedPages,
    warnings,
  };
}

/**
 * Extracts raw embedded JPEG (/DCTDecode) images from PDF XObject streams.
 */
export async function extractEmbeddedImagesFromPdf(
  bytes: Uint8Array
): Promise<ExtractedPdfImage[]> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const doc = await PDFDocument.load(bytes);
  const extracted: ExtractedPdfImage[] = [];
  let idx = 1;

  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.get(PDFName.of('Subtype'));
    if (subtype !== PDFName.of('Image')) continue;

    const filter = obj.dict.get(PDFName.of('Filter'));
    const isJpeg =
      filter === PDFName.of('DCTDecode') ||
      (filter instanceof PDFArray &&
        Array.from({length: filter.size()}, (_, i) => filter.get(i)).some(
          (f) => f === PDFName.of('DCTDecode')
        ));

    if (isJpeg && obj.contents.byteLength > 100) {
      // Verify JPEG SOI marker 0xFF 0xD8
      if (obj.contents[0] === 0xff && obj.contents[1] === 0xd8) {
        extracted.push({
          name: `embedded-image-${idx}.jpg`,
          mimeType: 'image/jpeg',
          bytes: new Uint8Array(obj.contents),
        });
        idx++;
      }
    }
  }

  return extracted;
}
