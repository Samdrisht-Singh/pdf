import type {PinchZoomTarget, ReadingWidthMode} from '../types/document';

export const MIN_DOC_ZOOM = 0.25;
export const MAX_DOC_ZOOM = 4.0;

export function clampDocZoom(scale: number): number {
  if (!Number.isFinite(scale)) return 1.0;
  return Math.max(
    MIN_DOC_ZOOM,
    Math.min(MAX_DOC_ZOOM, Math.round(scale * 1000) / 1000)
  );
}

export function getReadingWidthCapPx(mode?: ReadingWidthMode): number {
  switch (mode) {
    case 'narrow':
      return 760;
    case 'wide':
      return 1000;
    case 'comfortable':
    default:
      return 900;
  }
}

/**
 * Distinguishes browser-synthesized trackpad pinch wheel events (`ctrlKey: true` while
 * NO physical Control key is held) from genuine `Ctrl + mouse wheel` zoom shortcuts.
 *
 * When `pinchZoomTarget === 'page'`, touchpad pinches zoom ONLY the PDF/document canvas;
 * holding physical `Ctrl` + wheel or pressing `Ctrl++`/`Ctrl+-`/`Ctrl+0` leaves browser zoom alone.
 */
export function shouldHandleWheelAsPagePinch(opts: {
  ctrlKey: boolean;
  metaKey?: boolean;
  physicalCtrlHeld: boolean;
  pinchZoomTarget?: PinchZoomTarget;
}): boolean {
  if ((opts.pinchZoomTarget ?? 'page') !== 'page') return false;
  if (!opts.ctrlKey) return false;
  if (opts.physicalCtrlHeld) return false;
  return true;
}

/**
 * Converts a wheel pinch delta into the next document zoom factor smoothly.
 */
export function normalizeWheelPinchScale(
  currentScale: number,
  deltaY: number,
  deltaMode = 0
): number {
  const modeMultiplier = deltaMode === 1 ? 16 : deltaMode === 2 ? 120 : 1;
  const rawDy = deltaY * modeMultiplier;
  const clampedDy = Math.max(-120, Math.min(120, rawDy));
  const factor = Math.exp(-clampedDy * 0.0065);
  return clampDocZoom(currentScale * factor);
}

/**
 * Computes scroll offsets so the point directly beneath `(cursorViewportX, cursorViewportY)`
 * stays anchored at the same screen coordinates while scaling from `oldScale` to `newScale`.
 */
export function computeCursorAnchoredScroll(params: {
  oldScale: number;
  newScale: number;
  cursorViewportX: number;
  cursorViewportY: number;
  scrollLeft: number;
  scrollTop: number;
  contentOriginX?: number;
  contentOriginY?: number;
}): {scrollLeft: number; scrollTop: number} {
  const {
    oldScale,
    newScale,
    cursorViewportX,
    cursorViewportY,
    scrollLeft,
    scrollTop,
    contentOriginX = 0,
    contentOriginY = 0,
  } = params;

  if (!Number.isFinite(oldScale) || oldScale <= 0) {
    return {scrollLeft: Math.max(0, scrollLeft), scrollTop: Math.max(0, scrollTop)};
  }

  const ratio = newScale / oldScale;
  const contentX = scrollLeft + cursorViewportX - contentOriginX;
  const contentY = scrollTop + cursorViewportY - contentOriginY;

  return {
    scrollLeft: Math.max(0, contentOriginX + contentX * ratio - cursorViewportX),
    scrollTop: Math.max(0, contentOriginY + contentY * ratio - cursorViewportY),
  };
}

export interface TouchPointerPoint {
  pointerId: number;
  clientX: number;
  clientY: number;
}

export interface PinchGestureSnapshot {
  active: boolean;
  midX: number;
  midY: number;
  distance: number;
  targetScale: number;
}

/**
 * Pure Pointer Events two-finger touch pinch tracker.
 * Ignores stylus (`pointerType === 'pen'`) and mouse pointers so writing/clicking is never hijacked.
 */
export function createTwoFingerPinchTracker() {
  const activeTouches = new Map<number, TouchPointerPoint>();
  let startDistance = 0;
  let startScale = 1.0;

  const getPair = (): [TouchPointerPoint, TouchPointerPoint] | null => {
    if (activeTouches.size !== 2) return null;
    const vals = Array.from(activeTouches.values());
    return [vals[0], vals[1]];
  };

  const distanceBetween = (a: TouchPointerPoint, b: TouchPointerPoint) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

  return {
    onPointerDown(
      pt: {pointerId: number; pointerType: string; clientX: number; clientY: number},
      currentScale: number
    ): boolean {
      if (pt.pointerType !== 'touch') return false;
      activeTouches.set(pt.pointerId, {
        pointerId: pt.pointerId,
        clientX: pt.clientX,
        clientY: pt.clientY,
      });
      const pair = getPair();
      if (pair) {
        const dist = distanceBetween(pair[0], pair[1]);
        if (dist > 8) {
          startDistance = dist;
          startScale = currentScale;
          return true;
        }
      }
      return false;
    },

    onPointerMove(pt: {
      pointerId: number;
      pointerType: string;
      clientX: number;
      clientY: number;
    }): PinchGestureSnapshot | null {
      if (pt.pointerType !== 'touch') return null;
      if (!activeTouches.has(pt.pointerId)) return null;
      activeTouches.set(pt.pointerId, {
        pointerId: pt.pointerId,
        clientX: pt.clientX,
        clientY: pt.clientY,
      });
      const pair = getPair();
      if (!pair || startDistance <= 8) return null;
      const dist = distanceBetween(pair[0], pair[1]);
      const midX = (pair[0].clientX + pair[1].clientX) / 2;
      const midY = (pair[0].clientY + pair[1].clientY) / 2;
      const ratio = dist / startDistance;
      return {
        active: true,
        midX,
        midY,
        distance: dist,
        targetScale: clampDocZoom(startScale * ratio),
      };
    },

    onPointerUpOrCancel(pointerId: number): boolean {
      const had = activeTouches.delete(pointerId);
      if (activeTouches.size < 2) {
        startDistance = 0;
      }
      return had;
    },

    reset(): void {
      activeTouches.clear();
      startDistance = 0;
    },

    getTouchCount(): number {
      return activeTouches.size;
    },
  };
}

export interface GpuPinchTransformInput {
  curTx: number;
  curTy: number;
  curRatio: number;
  nextRatio: number;
  stageRectLeft: number;
  stageRectTop: number;
  prevFocalX: number;
  prevFocalY: number;
  nextFocalX: number;
  nextFocalY: number;
}

export interface GpuPinchTransformOutput {
  tx: number;
  ty: number;
  ratio: number;
}

/**
 * Computes incremental GPU CSS transform `translate3d(tx, ty, 0) scale(ratio)` (with
 * `transformOrigin: 0 0`) so the document point under `(prevFocalX, prevFocalY)`
 * tracks cleanly to `(nextFocalX, nextFocalY)` at `nextRatio` with 0 React renders.
 */
export function computeGpuPinchTransformStep(
  input: GpuPinchTransformInput
): GpuPinchTransformOutput {
  const safeCurRatio =
    Number.isFinite(input.curRatio) && input.curRatio > 0 ? input.curRatio : 1;
  const safeNextRatio =
    Number.isFinite(input.nextRatio) && input.nextRatio > 0
      ? input.nextRatio
      : safeCurRatio;

  const localX = (input.prevFocalX - input.stageRectLeft) / safeCurRatio;
  const localY = (input.prevFocalY - input.stageRectTop) / safeCurRatio;

  const panDx = input.nextFocalX - input.prevFocalX;
  const panDy = input.nextFocalY - input.prevFocalY;

  return {
    tx: input.curTx + panDx + localX * (safeCurRatio - safeNextRatio),
    ty: input.curTy + panDy + localY * (safeCurRatio - safeNextRatio),
    ratio: safeNextRatio,
  };
}

