import {useCallback, useEffect, useRef, useState} from 'react';
import {
  clampDocZoom,
  computeGpuPinchTransformStep,
  createTwoFingerPinchTracker,
} from '../engines/pinchZoomEngine';

export interface PinchOnlyZoomOptions {
  /** Minimum scale factor (default 0.5) */
  minScale?: number;
  /** Maximum scale factor (default 4.0) */
  maxScale?: number;
  /** Disable 1-finger pan (e.g. while dragging a crop handle or drawing box) */
  disablePan?: boolean;
  /** Return true if a touch pointerdown target should NOT start panning */
  shouldIgnorePan?: (target: EventTarget | null) => boolean;
}

export interface PinchOnlyZoomReturn {
  containerRef: React.RefObject<HTMLDivElement | null>;
  stageRef: React.RefObject<HTMLDivElement | null>;
  scale: number;
  pan: {x: number; y: number};
  setScale: (next: number) => void;
  resetView: () => void;
  zoomBy: (factor: number) => void;
}

/**
 * Reusable Pointer Events hook for `touch-action: none` image/preview stages
 * (OCR preview, Document Scanner, Image Converter).
 *
 * - Two-finger touch pinch zooms ONLY the stage via GPU CSS transform, anchored at pinch midpoint.
 * - One-finger touch drag pans smoothly inside the stage (ignoring handles/buttons/inputs).
 * - Stylus (`pointerType === 'pen'`) is never hijacked.
 * - Double-tap browser zoom is suppressed; desktop Ctrl +/- remains untouched.
 */
export function usePinchOnlyZoom(
  opts: PinchOnlyZoomOptions = {}
): PinchOnlyZoomReturn {
  const minScale = opts.minScale ?? 0.5;
  const maxScale = opts.maxScale ?? 4.0;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [scale, setScaleState] = useState(1);
  const [pan, setPanState] = useState({x: 0, y: 0});

  const scaleRef = useRef(1);
  const panRef = useRef({x: 0, y: 0});
  const disablePanRef = useRef(Boolean(opts.disablePan));
  const shouldIgnorePanRef = useRef(opts.shouldIgnorePan);
  disablePanRef.current = Boolean(opts.disablePan);
  shouldIgnorePanRef.current = opts.shouldIgnorePan;

  const clampLocal = useCallback(
    (v: number) => Math.max(minScale, Math.min(maxScale, clampDocZoom(v))),
    [minScale, maxScale]
  );

  const applyStageTransform = useCallback((tx: number, ty: number, sc: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.transformOrigin = '0 0';
    stage.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
  }, []);

  const setScale = useCallback(
    (next: number) => {
      const clamped = clampLocal(next);
      scaleRef.current = clamped;
      if (clamped <= 1.001) {
        panRef.current = {x: 0, y: 0};
        setPanState({x: 0, y: 0});
        applyStageTransform(0, 0, clamped);
      } else {
        applyStageTransform(panRef.current.x, panRef.current.y, clamped);
      }
      setScaleState(clamped);
    },
    [applyStageTransform, clampLocal]
  );

  const resetView = useCallback(() => {
    scaleRef.current = 1;
    panRef.current = {x: 0, y: 0};
    setScaleState(1);
    setPanState({x: 0, y: 0});
    applyStageTransform(0, 0, 1);
  }, [applyStageTransform]);

  const zoomBy = useCallback(
    (factor: number) => {
      setScale(scaleRef.current * factor);
    },
    [setScale]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const tracker = createTwoFingerPinchTracker();

    let pinching = false;
    let tx = panRef.current.x;
    let ty = panRef.current.y;
    let ratio = scaleRef.current;
    let prevMidX = 0;
    let prevMidY = 0;

    let panPointerId: number | null = null;
    let panLastX = 0;
    let panLastY = 0;
    let lastTapTime = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'pen') return;

      // Suppress double-tap browser zoom on touch
      if (e.pointerType === 'touch') {
        const now = Date.now();
        if (tracker.getTouchCount() === 0 && now - lastTapTime < 280) {
          e.preventDefault();
        }
        lastTapTime = now;
      }

      const beganPinch = tracker.onPointerDown(e, scaleRef.current);
      if (beganPinch) {
        // Wait for first onPointerMove snapshot to capture true midpoint of both fingers
        pinching = false;
        panPointerId = null;
        tx = panRef.current.x;
        ty = panRef.current.y;
        ratio = scaleRef.current;
        const stage = stageRef.current;
        if (stage) stage.style.willChange = 'transform';
        return;
      }

      if (
        e.pointerType === 'touch' &&
        tracker.getTouchCount() === 1 &&
        !disablePanRef.current &&
        !shouldIgnorePanRef.current?.(e.target)
      ) {
        panPointerId = e.pointerId;
        panLastX = e.clientX;
        panLastY = e.clientY;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'pen') return;

      const snap = tracker.onPointerMove(e);
      if (snap && stageRef.current) {
        if (!pinching) {
          pinching = true;
          tx = panRef.current.x;
          ty = panRef.current.y;
          ratio = scaleRef.current;
          prevMidX = snap.midX;
          prevMidY = snap.midY;
        }
        const stageRect = stageRef.current.getBoundingClientRect();
        const nextScale = clampLocal(snap.targetScale);
        const step = computeGpuPinchTransformStep({
          curTx: tx,
          curTy: ty,
          curRatio: ratio,
          nextRatio: nextScale,
          stageRectLeft: stageRect.left,
          stageRectTop: stageRect.top,
          prevFocalX: prevMidX,
          prevFocalY: prevMidY,
          nextFocalX: snap.midX,
          nextFocalY: snap.midY,
        });
        tx = step.tx;
        ty = step.ty;
        ratio = step.ratio;
        prevMidX = snap.midX;
        prevMidY = snap.midY;
        applyStageTransform(tx, ty, ratio);
        return;
      }

      if (
        e.pointerType === 'touch' &&
        panPointerId === e.pointerId &&
        !disablePanRef.current
      ) {
        const dx = e.clientX - panLastX;
        const dy = e.clientY - panLastY;
        panLastX = e.clientX;
        panLastY = e.clientY;

        if (scaleRef.current > 1.01) {
          panRef.current = {x: panRef.current.x + dx, y: panRef.current.y + dy};
          applyStageTransform(panRef.current.x, panRef.current.y, scaleRef.current);
        } else if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) {
          el.scrollTop -= dy;
          el.scrollLeft -= dx;
        }
      }
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      if (panPointerId === e.pointerId) {
        panPointerId = null;
        if (scaleRef.current > 1.01) {
          setPanState({...panRef.current});
        }
      }
      const had = tracker.onPointerUpOrCancel(e.pointerId);
      if (had && pinching && tracker.getTouchCount() < 2) {
        pinching = false;
        const finalScale = clampLocal(ratio);
        scaleRef.current = finalScale;
        panRef.current = finalScale <= 1.001 ? {x: 0, y: 0} : {x: tx, y: ty};
        applyStageTransform(panRef.current.x, panRef.current.y, finalScale);
        if (stageRef.current) stageRef.current.style.willChange = 'auto';
        setScaleState(finalScale);
        setPanState({...panRef.current});
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    el.addEventListener('touchmove', onTouchMove, {passive: false});
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUpOrCancel);
    el.addEventListener('pointercancel', onPointerUpOrCancel);

    return () => {
      tracker.reset();
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUpOrCancel);
      el.removeEventListener('pointercancel', onPointerUpOrCancel);
    };
  }, [applyStageTransform, clampLocal]);

  return {
    containerRef,
    stageRef,
    scale,
    pan,
    setScale,
    resetView,
    zoomBy,
  };
}
