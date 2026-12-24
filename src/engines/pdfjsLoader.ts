import * as pdfjsLib from 'pdfjs-dist';
import type {PDFDocumentLoadingTask, PDFDocumentProxy} from 'pdfjs-dist';
import PdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';
import {resolveAppAssetUrl} from '../utils/assetUrl';

let workerConfigured = false;
const docTasks = new WeakMap<PDFDocumentProxy, PDFDocumentLoadingTask>();
const docWorkers = new WeakMap<PDFDocumentProxy, Worker>();
const docBlobUrls = new WeakMap<PDFDocumentProxy, string>();

export function ensurePdfjsWorkerConfigured(): {
  workerSrc: string;
  cMapUrl: string;
  standardFontDataUrl: string;
} {
  const workerSrc = resolveAppAssetUrl('pdfjs/pdf.worker.min.mjs');
  const cMapUrl = resolveAppAssetUrl('pdfjs/cmaps/');
  const standardFontDataUrl = resolveAppAssetUrl('pdfjs/standard_fonts/');

  if (!workerConfigured) {
    // Kept as a last-resort fallback; primary loading passes a Vite-bundled classic Worker port
    // so PDF.js never fails with dynamic `.mjs` imports while offline on mobile/GitHub Pages.
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
    workerConfigured = true;
  }

  return {workerSrc, cMapUrl, standardFontDataUrl};
}

function copyBytes(bytes: Uint8Array): Uint8Array {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

async function createCachedBlobWorker(
  workerSrc: string
): Promise<{worker: Worker; blobUrl: string} | null> {
  if (typeof caches === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  try {
    let matched: Response | undefined = await caches.match(workerSrc, {ignoreSearch: true});
    if (!matched) {
      const cacheNames = await caches.keys();
      for (const name of cacheNames) {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        const foundReq = keys.find((req) => /pdf\.worker.*\.m?js(\?|$)/i.test(req.url));
        if (foundReq) {
          matched = await cache.match(foundReq);
          if (matched) break;
        }
      }
    }
    if (!matched || !matched.ok) return null;
    const code = await matched.text();
    if (!code || code.length < 1024) return null;
    const blob = new Blob([code], {type: 'text/javascript'});
    const blobUrl = URL.createObjectURL(blob);
    const isEsm = /\bexport\s*\{/.test(code);
    const worker = isEsm ? new Worker(blobUrl, {type: 'module'}) : new Worker(blobUrl);
    return {worker, blobUrl};
  } catch {
    return null;
  }
}

async function loadWithWorker(
  bytes: Uint8Array,
  cMapUrl: string,
  standardFontDataUrl: string,
  rawWorker: Worker,
  blobUrl?: string
): Promise<PDFDocumentProxy> {
  const pdfWorker = new pdfjsLib.PDFWorker({
    port: rawWorker as unknown as ConstructorParameters<typeof pdfjsLib.PDFWorker>[0] extends {port?: infer P} ? P : never,
  });
  let workerErrored: Error | null = null;
  let rejectEarly: ((err: Error) => void) | null = null;

  const onWorkerError = (ev: ErrorEvent | Event) => {
    const msg =
      'message' in ev && ev.message
        ? ev.message
        : 'PDF.js worker failed to load.';
    workerErrored = new Error(msg);
    rejectEarly?.(workerErrored);
  };
  rawWorker.addEventListener('error', onWorkerError);

  const loadingTask = pdfjsLib.getDocument({
    data: copyBytes(bytes),
    worker: pdfWorker,
    cMapUrl,
    cMapPacked: true,
    standardFontDataUrl,
    useSystemFonts: false,
  });

  try {
    const earlyErrorPromise = new Promise<never>((_resolve, reject) => {
      rejectEarly = reject;
      if (workerErrored) reject(workerErrored);
    });
    const doc = await Promise.race([loadingTask.promise, earlyErrorPromise]);
    rawWorker.removeEventListener('error', onWorkerError);
    docTasks.set(doc, loadingTask);
    docWorkers.set(doc, rawWorker);
    if (blobUrl) docBlobUrls.set(doc, blobUrl);
    return doc;
  } catch (err) {
    rawWorker.removeEventListener('error', onWorkerError);
    try {
      await loadingTask.destroy();
    } catch {
      // ignore teardown errors on failed load
    }
    try {
      rawWorker.terminate();
    } catch {
      // ignore
    }
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    throw err;
  }
}

export async function loadPdfDocument(
  bytes: Uint8Array
): Promise<PDFDocumentProxy> {
  const {workerSrc, cMapUrl, standardFontDataUrl} = ensurePdfjsWorkerConfigured();

  // Tier 1: Vite-bundled classic `.js` Web Worker (precached & content-hashed; immune to `.mjs` quirks).
  if (typeof Worker !== 'undefined') {
    try {
      const bundledWorker = new PdfjsWorker();
      return await loadWithWorker(bytes, cMapUrl, standardFontDataUrl, bundledWorker);
    } catch (bundledErr) {
      // Tier 2: Check Cache Storage directly (works even if SW is inactive/mid-update while offline).
      const cached = await createCachedBlobWorker(workerSrc);
      if (cached) {
        try {
          return await loadWithWorker(
            bytes,
            cMapUrl,
            standardFontDataUrl,
            cached.worker,
            cached.blobUrl
          );
        } catch {
          // fall through to Tier 3
        }
      }

      // If this was a real PDF parsing/password error (not a worker load error), rethrow immediately.
      const errName = bundledErr instanceof Error ? bundledErr.name : '';
      const errMsg = bundledErr instanceof Error ? bundledErr.message : '';
      const isWorkerLoadFailure =
        /worker|fetch|import|script|network|load/i.test(errMsg) &&
        errName !== 'PasswordException' &&
        errName !== 'InvalidPDFException';
      if (!isWorkerLoadFailure) {
        throw bundledErr;
      }
    }
  }

  // Tier 3: Standard PDF.js workerSrc fallback.
  const loadingTask = pdfjsLib.getDocument({
    data: copyBytes(bytes),
    cMapUrl,
    cMapPacked: true,
    standardFontDataUrl,
    useSystemFonts: false,
  });

  const doc = await loadingTask.promise;
  docTasks.set(doc, loadingTask);
  return doc;
}

export async function destroyPdfDocument(doc: PDFDocumentProxy): Promise<void> {
  const task = docTasks.get(doc);
  if (task) {
    docTasks.delete(doc);
    await task.destroy();
  } else {
    await doc.cleanup();
  }
  const worker = docWorkers.get(doc);
  if (worker) {
    docWorkers.delete(doc);
    try {
      worker.terminate();
    } catch {
      // ignore
    }
  }
  const blobUrl = docBlobUrls.get(doc);
  if (blobUrl) {
    docBlobUrls.delete(doc);
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {
      // ignore
    }
  }
}

export {pdfjsLib};
