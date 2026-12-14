import type {
  OriginalPageReflowShift,
  PdfAnnotation,
} from '../types/document';

const MIN_SHIFT_DELTA_NORM = 0.0025; // ~2px on an 842px page

/**
 * Computes active vertical push-down shifts for a single page when edited blocks
 * (`textEdit`, `text`, or `table`) grow taller than their original base-page box.
 * Automatically shrinks/removes shifts when text shrinks back.
 * Strictly O(N) over a single page's blocks (<0.1ms per keystroke even on 100-page PDFs).
 */
export function computeActivePageShifts(
  pageAnnotations: PdfAnnotation[],
  measuredHeightsPx: Record<string, number>,
  basePageHeightPx: number,
  options?: {includeTextReflow?: boolean}
): OriginalPageReflowShift[] {
  if (basePageHeightPx <= 10 || pageAnnotations.length === 0) return [];
  const includeTextReflow = options?.includeTextReflow ?? true;

  const shifts: OriginalPageReflowShift[] = [];

  for (const ann of pageAnnotations) {
    if (ann.deleted) continue;

    // Inline / Top & Bottom images always push lower page content down cleanly
    if (
      ann.tool === 'image' &&
      (ann.imageFormat?.wrapMode === 'inline' ||
        ann.imageFormat?.wrapMode === 'top-bottom')
    ) {
      const measuredPx = measuredHeightsPx[ann.id] ?? 0;
      const measuredNorm = measuredPx > 0 ? measuredPx / basePageHeightPx : 0;
      const clearance =
        ann.imageFormat.wrapMode === 'top-bottom' ? 0.024 : 0.012;
      const deltaYNorm = Math.max(ann.h, measuredNorm) + clearance;
      if (deltaYNorm > MIN_SHIFT_DELTA_NORM) {
        shifts.push({
          sourceId: ann.id,
          anchorY: Math.max(0, Math.min(0.98, ann.y)),
          deltaYNorm: Number(deltaYNorm.toFixed(5)),
          gapFillColor: ann.coverBgColor || '#FFFFFF',
        });
      }
      continue;
    }

    if (!includeTextReflow) continue;

    if (
      ann.tool !== 'textEdit' &&
      ann.tool !== 'text' &&
      ann.tool !== 'table'
    ) {
      continue;
    }

    const measuredPx = measuredHeightsPx[ann.id];
    if (!measuredPx || measuredPx <= 0) continue;

    const origHeightPx = Math.max(14, ann.h * basePageHeightPx);
    const extraPx = measuredPx - origHeightPx;
    const deltaYNorm = extraPx / basePageHeightPx;

    if (deltaYNorm > MIN_SHIFT_DELTA_NORM) {
      shifts.push({
        sourceId: ann.id,
        anchorY: Math.max(0, Math.min(0.99, ann.y + ann.h)),
        deltaYNorm: Number(deltaYNorm.toFixed(5)),
        gapFillColor: ann.coverBgColor || '#FFFFFF',
      });
    }
  }

  shifts.sort((a, b) => a.anchorY - b.anchorY);
  return shifts;
}

/**
 * Returns total cumulative vertical shift (in normalized base-page height units)
 * that should be added to any element positioned at `origNormY` (0..1).
 * Uses strict `origNormY >= shift.anchorY - 0.003` so blocks above or at the edited
 * block stay put while everything strictly below shifts down cleanly.
 */
export function getCumulativeShiftAtY(
  shifts: OriginalPageReflowShift[] | undefined,
  origNormY: number,
  excludeSourceId?: string
): number {
  if (!shifts || shifts.length === 0) return 0;
  let total = 0;
  for (const s of shifts) {
    if (excludeSourceId && s.sourceId === excludeSourceId) continue;
    if (origNormY >= s.anchorY - 0.003) {
      total += s.deltaYNorm;
    }
  }
  return total;
}

/**
 * Total vertical expansion (in normalized base-page height units) for a page.
 */
export function getTotalPageExpansionNorm(
  shifts: OriginalPageReflowShift[] | undefined
): number {
  if (!shifts || shifts.length === 0) return 0;
  return shifts.reduce((acc, s) => acc + Math.max(0, s.deltaYNorm), 0);
}

/**
 * Maps an original normalized Y (0..1) into expanded-page CSS pixels
 * given the base CSS page height.
 */
export function mapOriginalNormYToShiftedPx(
  origNormY: number,
  baseHeightPx: number,
  shifts: OriginalPageReflowShift[] | undefined,
  excludeSourceId?: string
): number {
  const shiftNorm = getCumulativeShiftAtY(shifts, origNormY, excludeSourceId);
  return (origNormY + shiftNorm) * baseHeightPx;
}

/**
 * Maps a pointer/click CSS Y coordinate on an expanded page back to original
 * unshifted normalized page coordinates (0..1) so newly drawn highlights/ink/notes
 * stay anchored accurately if shifts later shrink.
 */
export function mapShiftedPxToOriginalNormY(
  shiftedCssY: number,
  baseHeightPx: number,
  shifts: OriginalPageReflowShift[] | undefined
): number {
  if (baseHeightPx <= 1) return 0;
  if (!shifts || shifts.length === 0) {
    return Math.max(0, Math.min(1, shiftedCssY / baseHeightPx));
  }
  const shiftedNorm = shiftedCssY / baseHeightPx;
  let accShift = 0;
  for (const s of shifts) {
    const shiftedAnchor = s.anchorY + accShift;
    if (shiftedNorm < shiftedAnchor) {
      return Math.max(0, Math.min(1, shiftedNorm - accShift));
    }
    if (shiftedNorm < shiftedAnchor + s.deltaYNorm) {
      // Inside the opened gap -> clamp to anchorY
      return s.anchorY;
    }
    accShift += s.deltaYNorm;
  }
  return Math.max(0, Math.min(1, shiftedNorm - accShift));
}

/**
 * Shallow-compares two shift arrays to avoid unnecessary React state updates
 * or Working Copy writes when heights haven't changed.
 */
export function arePageShiftsEqual(
  a: OriginalPageReflowShift[] | undefined,
  b: OriginalPageReflowShift[] | undefined
): boolean {
  const listA = a ?? [];
  const listB = b ?? [];
  if (listA.length !== listB.length) return false;
  for (let i = 0; i < listA.length; i++) {
    if (
      listA[i].sourceId !== listB[i].sourceId ||
      Math.abs(listA[i].anchorY - listB[i].anchorY) > 0.0015 ||
      Math.abs(listA[i].deltaYNorm - listB[i].deltaYNorm) > 0.0015 ||
      listA[i].gapFillColor !== listB[i].gapFillColor
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Slices a clean rendered PDF canvas at each shift's `anchorY`, shifts lower slices
 * down by `deltaYNorm * baseHeight`, and fills every opened gap with the sampled
 * `gapFillColor`. When `shifts` is empty, copies the source canvas 1:1.
 */
export function paintShiftedCanvasFromSnapshot(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  shifts: OriginalPageReflowShift[] | undefined,
  baseCssWidth: number,
  baseCssHeight: number
): void {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW <= 0 || srcH <= 0) return;

  const totalExtraNorm = getTotalPageExpansionNorm(shifts);
  const targetH = Math.max(srcH, Math.round(srcH * (1 + totalExtraNorm)));
  const targetCssH = Math.round(baseCssHeight * (1 + totalExtraNorm));

  if (targetCanvas.width !== srcW || targetCanvas.height !== targetH) {
    targetCanvas.width = srcW;
    targetCanvas.height = targetH;
  }
  targetCanvas.style.width = `${baseCssWidth}px`;
  targetCanvas.style.height = `${targetCssH}px`;

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  if (!shifts || shifts.length === 0 || totalExtraNorm <= 0) {
    ctx.clearRect(0, 0, srcW, targetH);
    ctx.drawImage(sourceCanvas, 0, 0);
    return;
  }

  const sorted = [...shifts].sort((a, b) => a.anchorY - b.anchorY);
  ctx.fillStyle = sorted[0]?.gapFillColor || '#FFFFFF';
  ctx.fillRect(0, 0, srcW, targetH);

  let prevSrcY = 0;
  let dstOffsetY = 0;

  for (const s of sorted) {
    const cutSrcY = Math.max(prevSrcY, Math.min(srcH, Math.round(s.anchorY * srcH)));
    const sliceH = cutSrcY - prevSrcY;
    if (sliceH > 0) {
      ctx.drawImage(
        sourceCanvas,
        0,
        prevSrcY,
        srcW,
        sliceH,
        0,
        prevSrcY + dstOffsetY,
        srcW,
        sliceH
      );
    }
    const gapPx = Math.max(0, Math.round(s.deltaYNorm * srcH));
    if (gapPx > 0) {
      ctx.fillStyle = s.gapFillColor || '#FFFFFF';
      ctx.fillRect(0, cutSrcY + dstOffsetY, srcW, gapPx + 1);
    }
    dstOffsetY += gapPx;
    prevSrcY = cutSrcY;
  }

  // Paint remaining lower band of the page
  const tailH = srcH - prevSrcY;
  if (tailH > 0) {
    ctx.drawImage(
      sourceCanvas,
      0,
      prevSrcY,
      srcW,
      tailH,
      0,
      prevSrcY + dstOffsetY,
      srcW,
      tailH
    );
  }
}
