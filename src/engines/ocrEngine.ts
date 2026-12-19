import {PDFDocument, StandardFonts, type PDFFont} from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit';
import {createWorker, OEM, type Block} from 'tesseract.js';
import {resolveAppAssetUrl} from '../utils/assetUrl';
import {destroyPdfDocument, loadPdfDocument} from './pdfjsLoader';
import {
  extractLinesFromTesseractBlocks,
  segmentLinesIntoStructuredBlocks,
  type OcrStructuredBlock,
} from './ocrLayoutEngine';

export type OcrLanguage = 'eng' | 'hin' | 'eng+hin';

export interface OcrLanguageMeta {
  code: string;
  label: string;
  shortLabel: string;
  bundledOffline: boolean;
}

/** Honest inventory of offline Tesseract traineddata bundled in public/tesseract/lang */
export const BUNDLED_OCR_LANGUAGES: OcrLanguageMeta[] = [
  {code: 'eng', label: 'English', shortLabel: 'English', bundledOffline: true},
  {code: 'hin', label: 'Hindi (देवनागरी)', shortLabel: 'Hindi', bundledOffline: true},
  {code: 'pan', label: 'Punjabi (ਪੰਜਾਬੀ — not bundled offline)', shortLabel: 'Punjabi', bundledOffline: false},
];

export function formatOcrLanguageLabel(lang: OcrLanguage | 'auto'): string {
  if (lang === 'auto') return 'Auto-detect';
  if (lang === 'eng+hin') return 'English + Hindi';
  if (lang === 'hin') return 'Hindi';
  return 'English';
}

export interface OcrWordBox {
  text: string;
  confidence: number;
  bbox: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

export interface OcrInputPage {
  pageNumber: number; // 1-based
  width: number;
  height: number;
  imageBytes: Uint8Array;
  imageMime: 'image/png' | 'image/jpeg';
  /** Optional PDF point width/height to preserve original document size */
  pdfWidthPt?: number;
  pdfHeightPt?: number;
}

export interface OcrPageResult extends OcrInputPage {
  text: string;
  confidence: number;
  words: OcrWordBox[];
  blocks: OcrStructuredBlock[];
}

export interface OcrProgressEvent {
  phase: 'loading' | 'rendering' | 'recognizing' | 'building';
  currentPage: number;
  totalPages: number;
  pageProgress: number; // 0..1
  status: string;
}

export interface LocalOcrAssetPaths {
  workerPath: string;
  corePath: string;
  langPath: string;
  devanagariFontUrl: string;
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;

let cachedDevanagariFontBytes: Uint8Array | null = null;

export function getLocalOcrAssetPaths(): LocalOcrAssetPaths {
  return {
    workerPath: resolveAppAssetUrl('tesseract/worker.min.js'),
    corePath: resolveAppAssetUrl('tesseract/core'),
    langPath: resolveAppAssetUrl('tesseract/lang'),
    devanagariFontUrl: resolveAppAssetUrl('fonts/noto-sans-devanagari-regular.woff'),
  };
}

export function extractWordsFromBlocks(blocks: Block[] | null | undefined): OcrWordBox[] {
  if (!blocks || blocks.length === 0) return [];
  const words: OcrWordBox[] = [];
  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        for (const word of line.words ?? []) {
          const clean = (word.text ?? '').replace(/[\r\n\t]+/g, ' ').trim();
          if (!clean || !word.bbox) continue;
          const {x0, y0, x1, y1} = word.bbox;
          if (x1 <= x0 || y1 <= y0) continue;
          words.push({
            text: clean,
            confidence: Number.isFinite(word.confidence) ? word.confidence : 0,
            bbox: {x0, y0, x1, y1},
          });
        }
      }
    }
  }
  return words;
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && (err.name === 'AbortError' || err.message === 'OCR cancelled');
}

/**
 * Renders selected pages of a PDF to PNG bytes using the self-hosted PDF.js worker
 * so they can be processed by the offline Tesseract.js OCR engine.
 */
export async function renderPdfPagesForOcr(
  pdfBytes: Uint8Array,
  pages1Based: number[],
  options?: {
    scale?: number;
    onProgress?: (event: OcrProgressEvent) => void;
    signal?: AbortSignal;
  }
): Promise<OcrInputPage[]> {
  const scale = options?.scale ?? 2.0;
  const pdfDoc = await loadPdfDocument(pdfBytes);
  const results: OcrInputPage[] = [];

  try {
    const validPages = pages1Based.filter((p) => p >= 1 && p <= pdfDoc.numPages);
    const total = validPages.length;

    for (let i = 0; i < total; i++) {
      if (options?.signal?.aborted) {
        throw new DOMException('OCR cancelled', 'AbortError');
      }
      const pageNum = validPages[i];
      options?.onProgress?.({
        phase: 'rendering',
        currentPage: i + 1,
        totalPages: total,
        pageProgress: i / Math.max(1, total),
        status: `Rendering page ${pageNum} of ${pdfDoc.numPages} for OCR…`,
      });

      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({scale: 1});
      const viewport = page.getViewport({scale});

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      if (!ctx) {
        throw new Error('Could not acquire 2D canvas context for OCR rendering.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({canvasContext: ctx, viewport, canvas}).promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode OCR page image.'))),
          'image/png'
        );
      });
      const imageBytes = new Uint8Array(await blob.arrayBuffer());

      // Release GPU/canvas backing store promptly
      canvas.width = 0;
      canvas.height = 0;

      results.push({
        pageNumber: pageNum,
        width: Math.max(1, Math.round(viewport.width)),
        height: Math.max(1, Math.round(viewport.height)),
        imageBytes,
        imageMime: 'image/png',
        pdfWidthPt: baseViewport.width,
        pdfHeightPt: baseViewport.height,
      });
    }

    return results;
  } finally {
    destroyPdfDocument(pdfDoc);
  }
}

/**
 * Runs 100% local offline OCR (English, Hindi Devanagari, or bilingual eng+hin)
 * on one or more raster page images using self-hosted Tesseract.js worker, WASM,
 * and bundled .traineddata.gz models.
 */
export async function runOcrOnPages(
  pages: OcrInputPage[],
  language: OcrLanguage,
  options?: {
    onProgress?: (event: OcrProgressEvent) => void;
    signal?: AbortSignal;
    /** Optional overrides for Node.js automated tests */
    nodeLangPath?: string;
  }
): Promise<OcrPageResult[]> {
  if (pages.length === 0) {
    throw new Error('No pages provided for OCR.');
  }
  if (options?.signal?.aborted) {
    throw new DOMException('OCR cancelled', 'AbortError');
  }

  const isBrowser = typeof window !== 'undefined' && typeof Worker !== 'undefined';
  const assetPaths = getLocalOcrAssetPaths();
  let activePageIdx = 0;

  options?.onProgress?.({
    phase: 'loading',
    currentPage: 1,
    totalPages: pages.length,
    pageProgress: 0,
    status: `Loading offline ${language === 'eng+hin' ? 'English + Hindi' : language === 'hin' ? 'Hindi (Devanagari)' : 'English'} OCR engine…`,
  });

  const workerOptions = isBrowser
    ? {
        workerPath: assetPaths.workerPath,
        corePath: assetPaths.corePath,
        langPath: assetPaths.langPath,
        workerBlobURL: false,
        gzip: true,
        cacheMethod: 'none' as const,
        logger: (m: {status?: string; progress?: number}) => {
          if (options?.signal?.aborted) return;
          const p = typeof m.progress === 'number' ? m.progress : 0;
          options?.onProgress?.({
            phase: m.status === 'recognizing text' ? 'recognizing' : 'loading',
            currentPage: Math.min(pages.length, activePageIdx + 1),
            totalPages: pages.length,
            pageProgress: p,
            status: m.status ? `${m.status} (${Math.round(p * 100)}%)` : 'Processing…',
          });
        },
      }
    : {
        langPath: options?.nodeLangPath ?? assetPaths.langPath,
        gzip: true,
        cacheMethod: 'none' as const,
      };

  const worker = await createWorker(language, OEM.LSTM_ONLY, workerOptions);

  const onAbort = () => {
    void worker.terminate();
  };
  options?.signal?.addEventListener('abort', onAbort, {once: true});

  const results: OcrPageResult[] = [];
  try {
    for (let i = 0; i < pages.length; i++) {
      if (options?.signal?.aborted) {
        throw new DOMException('OCR cancelled', 'AbortError');
      }
      activePageIdx = i;
      const page = pages[i];
      options?.onProgress?.({
        phase: 'recognizing',
        currentPage: i + 1,
        totalPages: pages.length,
        pageProgress: 0,
        status: `Recognizing text on page ${page.pageNumber} (${i + 1}/${pages.length})…`,
      });

      const input =
        typeof Blob !== 'undefined' && isBrowser
          ? new Blob([new Uint8Array(page.imageBytes)], {type: page.imageMime})
          : Buffer.from(page.imageBytes);

      const recognized = await worker.recognize(input, {}, {text: true, blocks: true});
      const words = extractWordsFromBlocks(recognized.data.blocks);
      const lines = extractLinesFromTesseractBlocks(recognized.data.blocks);
      const structuredBlocks = segmentLinesIntoStructuredBlocks(
        lines,
        page.width,
        page.height,
        `p${page.pageNumber}`
      );
      const rawText =
        structuredBlocks.length > 0
          ? structuredBlocks.map((b) => b.text).join('\n\n').trim()
          : (recognized.data.text ?? '').trim();

      results.push({
        ...page,
        text: rawText,
        confidence: Number.isFinite(recognized.data.confidence)
          ? Math.round(recognized.data.confidence)
          : 0,
        words,
        blocks: structuredBlocks,
      });
    }
    return results;
  } catch (err) {
    if (options?.signal?.aborted || isAbortError(err)) {
      throw new DOMException('OCR cancelled', 'AbortError');
    }
    throw err;
  } finally {
    options?.signal?.removeEventListener('abort', onAbort);
    await worker.terminate().catch(() => undefined);
  }
}

async function loadDevanagariFontBytes(override?: Uint8Array): Promise<Uint8Array> {
  if (override) return override;
  if (cachedDevanagariFontBytes) return cachedDevanagariFontBytes;
  const {devanagariFontUrl} = getLocalOcrAssetPaths();
  const res = await fetch(devanagariFontUrl);
  if (!res.ok) {
    throw new Error(`Could not load self-hosted Devanagari font (${res.status}).`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  cachedDevanagariFontBytes = bytes;
  return bytes;
}

/**
 * Strips characters that WinAnsi Helvetica cannot encode when no Unicode fallback is used.
 */
function sanitizeWinAnsi(text: string): string {
  // Keep basic printable ASCII + Latin-1 supplement; replace smart quotes/dashes cleanly
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

/**
 * Builds a real Searchable PDF by embedding each scanned page image and placing
 * an aligned invisible text layer (opacity: 0) at every OCR word bounding box.
 * Automatically embeds the self-hosted Noto Sans Devanagari font via fontkit when
 * Hindi/Devanagari characters are present.
 */
export async function buildSearchablePdf(
  pages: OcrPageResult[],
  options?: {
    title?: string;
    devanagariFontBytes?: Uint8Array;
    onProgress?: (event: OcrProgressEvent) => void;
  }
): Promise<Uint8Array> {
  if (pages.length === 0) {
    throw new Error('No OCR pages available to build a searchable PDF.');
  }

  options?.onProgress?.({
    phase: 'building',
    currentPage: 1,
    totalPages: pages.length,
    pageProgress: 0.1,
    status: 'Building searchable PDF with aligned invisible text layer…',
  });

  const doc = await PDFDocument.create();
  const latinFont = await doc.embedFont(StandardFonts.Helvetica);

  const needsDevanagari = pages.some(
    (p) =>
      DEVANAGARI_RE.test(p.text) || p.words.some((w) => DEVANAGARI_RE.test(w.text))
  );

  let devanagariFont: PDFFont | null = null;
  if (needsDevanagari) {
    doc.registerFontkit(fontkit as never);
    const fontBytes = await loadDevanagariFontBytes(options?.devanagariFontBytes);
    devanagariFont = await doc.embedFont(fontBytes, {subset: true});
  }

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    options?.onProgress?.({
      phase: 'building',
      currentPage: i + 1,
      totalPages: pages.length,
      pageProgress: (i + 1) / pages.length,
      status: `Embedding searchable layer on page ${i + 1}/${pages.length}…`,
    });

    const embeddedImg =
      p.imageMime === 'image/jpeg'
        ? await doc.embedJpg(p.imageBytes)
        : await doc.embedPng(p.imageBytes);

    // Determine output page size in PDF points (72 pt/in)
    let pageW = p.pdfWidthPt;
    let pageH = p.pdfHeightPt;
    if (!pageW || !pageH) {
      // Scale image proportionally into ~A4-friendly point width while preserving aspect ratio
      const maxPt = 842;
      const scale = Math.min(1, maxPt / Math.max(p.width, p.height));
      pageW = Math.max(72, p.width * scale);
      pageH = Math.max(72, p.height * scale);
    }

    const pdfPage = doc.addPage([pageW, pageH]);
    pdfPage.drawImage(embeddedImg, {
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
    });

    const scaleX = pageW / Math.max(1, p.width);
    const scaleY = pageH / Math.max(1, p.height);

    // Place every recognized word invisibly over its exact visual bounding box
    if (p.words.length > 0) {
      for (const word of p.words) {
        const isDevanagari = DEVANAGARI_RE.test(word.text);
        const font = isDevanagari && devanagariFont ? devanagariFont : latinFont;
        const textToDraw =
          isDevanagari && devanagariFont ? word.text : sanitizeWinAnsi(word.text);
        if (!textToDraw) continue;

        const boxX = word.bbox.x0 * scaleX;
        const boxW = Math.max(4, (word.bbox.x1 - word.bbox.x0) * scaleX);
        const boxH = Math.max(5, (word.bbox.y1 - word.bbox.y0) * scaleY);
        const pdfY = Math.max(0, pageH - word.bbox.y1 * scaleY);

        let fontSize = Math.max(5, Math.min(72, boxH * 0.86));
        try {
          const measured = font.widthOfTextAtSize(textToDraw, fontSize);
          if (measured > boxW * 1.15 && measured > 0) {
            fontSize = Math.max(4, fontSize * (boxW / measured));
          }
          pdfPage.drawText(textToDraw, {
            x: boxX,
            y: pdfY,
            size: fontSize,
            font,
            opacity: 0,
          });
        } catch {
          // Skip rare unmapped glyph without breaking the rest of the document
        }
      }
    } else if (p.text.trim()) {
      // Fallback if OCR returned plain text without word boxes
      const lines = p.text.split('\n').filter((l) => l.trim());
      let curY = pageH - 36;
      for (const line of lines) {
        const isDev = DEVANAGARI_RE.test(line);
        const font = isDev && devanagariFont ? devanagariFont : latinFont;
        const drawStr = isDev && devanagariFont ? line : sanitizeWinAnsi(line);
        if (!drawStr) continue;
        try {
          pdfPage.drawText(drawStr, {
            x: 24,
            y: Math.max(12, curY),
            size: 10,
            font,
            opacity: 0,
          });
        } catch {
          // Skip unsupported glyphs
        }
        curY -= 14;
      }
    }
  }

  doc.setTitle(options?.title ?? 'Searchable OCR Document');
  doc.setCreator('FolioForge Offline OCR');
  doc.setProducer('FolioForge (tesseract.js + @cantoo/pdf-lib)');
  return new Uint8Array(await doc.save());
}
