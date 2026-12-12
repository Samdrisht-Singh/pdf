import * as pdfjsLib from 'pdfjs-dist';
import type {PDFDocumentLoadingTask, PDFDocumentProxy} from 'pdfjs-dist';

let workerConfigured = false;
const docTasks = new WeakMap<PDFDocumentProxy, PDFDocumentLoadingTask>();

export function ensurePdfjsWorkerConfigured(): {
  workerSrc: string;
  cMapUrl: string;
  standardFontDataUrl: string;
} {
  const base =
    typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : 'http://localhost/';
  const workerSrc = new URL('pdfjs/pdf.worker.min.mjs', base).toString();
  const cMapUrl = new URL('pdfjs/cmaps/', base).toString();
  const standardFontDataUrl = new URL('pdfjs/standard_fonts/', base).toString();

  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
    workerConfigured = true;
  }

  return {workerSrc, cMapUrl, standardFontDataUrl};
}

export async function loadPdfDocument(
  bytes: Uint8Array
): Promise<PDFDocumentProxy> {
  const {cMapUrl, standardFontDataUrl} = ensurePdfjsWorkerConfigured();
  // Always copy the buffer so PDF.js worker transfer cannot detach state bytes.
  const dataCopy = new Uint8Array(bytes.byteLength);
  dataCopy.set(bytes);

  const loadingTask = pdfjsLib.getDocument({
    data: dataCopy,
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
}

export {pdfjsLib};
