import {diffWords, type Change} from 'diff';
import {extractStructuredPdfPages} from './officeConvertEngine';
import type {RgbaBuffer} from './scannerEngine';

export interface PageTextDiff {
  pageNumber: number;
  status: 'identical' | 'modified' | 'added' | 'removed';
  changes: Change[];
  addedWords: number;
  removedWords: number;
}

export interface PdfCompareReport {
  pagesA: number;
  pagesB: number;
  pageDiffs: PageTextDiff[];
  totalAddedWords: number;
  totalRemovedWords: number;
  changedPageCount: number;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Compares two PDFs page-by-page using extracted reading-order text and `diff` (BSD-3-Clause).
 */
export async function comparePdfDocuments(
  bytesA: Uint8Array,
  bytesB: Uint8Array
): Promise<PdfCompareReport> {
  const [pagesA, pagesB] = await Promise.all([
    extractStructuredPdfPages(bytesA),
    extractStructuredPdfPages(bytesB),
  ]);

  const maxPages = Math.max(pagesA.length, pagesB.length);
  const pageDiffs: PageTextDiff[] = [];
  let totalAddedWords = 0;
  let totalRemovedWords = 0;
  let changedPageCount = 0;

  for (let i = 0; i < maxPages; i++) {
    const pA = pagesA[i];
    const pB = pagesB[i];
    const textA = pA?.plainText ?? '';
    const textB = pB?.plainText ?? '';

    const changes = diffWords(textA, textB);
    let addedWords = 0;
    let removedWords = 0;
    for (const c of changes) {
      if (c.added) addedWords += countWords(c.value);
      if (c.removed) removedWords += countWords(c.value);
    }

    let status: PageTextDiff['status'] = 'identical';
    if (!pA && pB) status = 'added';
    else if (pA && !pB) status = 'removed';
    else if (addedWords > 0 || removedWords > 0) status = 'modified';

    if (status !== 'identical') changedPageCount++;
    totalAddedWords += addedWords;
    totalRemovedWords += removedWords;

    pageDiffs.push({
      pageNumber: i + 1,
      status,
      changes,
      addedWords,
      removedWords,
    });
  }

  return {
    pagesA: pagesA.length,
    pagesB: pagesB.length,
    pageDiffs,
    totalAddedWords,
    totalRemovedWords,
    changedPageCount,
  };
}

/**
 * Computes a pixel-level visual difference overlay between two rendered page buffers.
 * Matching pixels fade into light grayscale; changed pixels highlight in crimson (#D93025).
 */
export function computeVisualDiffRgba(
  imgA: RgbaBuffer,
  imgB: RgbaBuffer,
  threshold = 24
): {diff: RgbaBuffer; changedPixels: number; changedPercent: number} {
  const width = Math.max(imgA.width, imgB.width);
  const height = Math.max(imgA.height, imgB.height);
  const out = new Uint8ClampedArray(width * height * 4);
  let changedPixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dstIdx = (y * width + x) * 4;
      const inA = x < imgA.width && y < imgA.height;
      const inB = x < imgB.width && y < imgB.height;
      const idxA = (y * imgA.width + x) * 4;
      const idxB = (y * imgB.width + x) * 4;

      const rA = inA ? imgA.data[idxA] : 255;
      const gA = inA ? imgA.data[idxA + 1] : 255;
      const bA = inA ? imgA.data[idxA + 2] : 255;

      const rB = inB ? imgB.data[idxB] : 255;
      const gB = inB ? imgB.data[idxB + 1] : 255;
      const bB = inB ? imgB.data[idxB + 2] : 255;

      const delta = Math.abs(rA - rB) + Math.abs(gA - gB) + Math.abs(bA - bB);
      if (delta > threshold * 3) {
        changedPixels++;
        out[dstIdx] = 217;
        out[dstIdx + 1] = 48;
        out[dstIdx + 2] = 37;
        out[dstIdx + 3] = 255;
      } else {
        const lum = Math.round(0.2126 * rB + 0.7152 * gB + 0.0722 * bB);
        const faded = Math.round(lum * 0.35 + 255 * 0.65);
        out[dstIdx] = faded;
        out[dstIdx + 1] = faded;
        out[dstIdx + 2] = faded;
        out[dstIdx + 3] = 255;
      }
    }
  }

  const total = Math.max(1, width * height);
  return {
    diff: {width, height, data: out},
    changedPixels,
    changedPercent: Math.round((changedPixels / total) * 10000) / 100,
  };
}
