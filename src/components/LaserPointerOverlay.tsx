import React, {useEffect, useRef} from 'react';
import {
  interpolateLaserSegment,
  pruneLaserStrokes,
  renderLaserFrame,
  resolveLaserPointerPosition,
  type LaserStroke,
} from '../engines/laserPointerEngine';
import type {LaserPointerSettings} from '../types/document';

interface LaserPointerOverlayProps {
  active: boolean;
  settings: LaserPointerSettings;
  /** The scrollable reader viewport container element (for touch-scroll forwarding & bounds) */
  containerRef: React.RefObject<HTMLElement | null>;
  performanceMode?: boolean;
  /** When true (default), touch fingers scroll cleanly while pen/mouse draw on the very first tap */
  palmRejection?: boolean;
  /** When true ("Finger Draws"), 1-finger touch draws laser trails on the very first tap */
  fingerDraws?: boolean;
  /** True when the active page surface is dark (adapts inner laser core) */
  isDarkSurface?: boolean;
  /** Called when a hardware stylus ('pen') event is detected */
  onPenDetected?: () => void;
}

/**
 * Ephemeral topmost Neon Laser Pointer overlay.
 * - Sits above PDF canvas, text layer, AnnotationLayer, and StylusInkLayer with pointer-events: auto.
 * - Zero setState calls inside pointerdown / pointermove / pointerup (all state lives in refs).
 * - Canvas sized immediately on mount & via ResizeObserver; never reassigned unless dimensions change.
 * - Single requestAnimationFrame loop runs continuously from pointerdown until all points expire,
 *   pruning the comet tail every frame even while actively drawing, then clears and stops cleanly.
 */
const LaserPointerOverlayInner: React.FC<LaserPointerOverlayProps> = ({
  active,
  settings,
  containerRef,
  performanceMode = false,
  palmRejection = true,
  fingerDraws = false,
  isDarkSurface = false,
  onPenDetected,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const settingsRef = useRef<LaserPointerSettings>(settings);
  settingsRef.current = settings;
  const perfRef = useRef<boolean>(performanceMode);
  perfRef.current = performanceMode;
  const palmRejectionRef = useRef<boolean>(palmRejection);
  palmRejectionRef.current = palmRejection;
  const fingerDrawsRef = useRef<boolean>(fingerDraws);
  fingerDrawsRef.current = fingerDraws;
  const isDarkRef = useRef<boolean>(isDarkSurface);
  isDarkRef.current = isDarkSurface;
  const onPenDetectedRef = useRef(onPenDetected);
  onPenDetectedRef.current = onPenDetected;

  const cursorRef = useRef<{x: number; y: number; active: boolean} | null>(null);
  const strokesRef = useRef<LaserStroke[]>([]);
  const activeStrokeRef = useRef<LaserStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const touchScrollRef = useRef<{
    id: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const strokeIdRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const sizeRef = useRef<{w: number; h: number; dpr: number}>({w: 0, h: 0, dpr: 1});
  const rectRef = useRef<{left: number; top: number; valid: boolean}>({
    left: 0,
    top: 0,
    valid: false,
  });

  const syncCanvasSize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    rectRef.current = {left: rect.left, top: rect.top, valid: true};
    const dpr = perfRef.current
      ? 1.0
      : Math.min(window.devicePixelRatio || 1, 2.0);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);

    // NEVER reassign canvas.width or canvas.height unless dimensions actually changed
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
    sizeRef.current = {w, h, dpr};
  };

  const renderFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const nowMs = performance.now();
    const s = settingsRef.current;

    if (strokesRef.current.length > 0) {
      strokesRef.current = pruneLaserStrokes(
        strokesRef.current,
        nowMs,
        s.fadeTimeMs
      );
    }

    const {w, h} = sizeRef.current;
    if (w <= 0 || h <= 0) return false;

    renderLaserFrame(ctx, w, h, {
      settings: perfRef.current ? {...s, glow: Math.min(s.glow, 8)} : s,
      cursor: cursorRef.current,
      trail: [],
      strokes: strokesRef.current,
      nowMs,
      isDarkSurface: isDarkRef.current,
    });

    return strokesRef.current.length > 0;
  };

  const tick = () => {
    rafRef.current = null;
    const hasRemainingPoints = renderFrame();

    if (hasRemainingPoints) {
      rafRef.current = requestAnimationFrame(tick);
      return;
    }

    // All points across all strokes expired — perform one final clean clear & stop loop
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      const {w, h} = sizeRef.current;
      if (ctx && w > 0 && h > 0) {
        ctx.clearRect(0, 0, w, h);
        // If user is still hovering in dot / reading-line mode, keep that live guide visible
        if (cursorRef.current && settingsRef.current.mode !== 'trail') {
          renderLaserFrame(ctx, w, h, {
            settings: perfRef.current
              ? {...settingsRef.current, glow: Math.min(settingsRef.current.glow, 8)}
              : settingsRef.current,
            cursor: cursorRef.current,
            trail: [],
            strokes: [],
            nowMs: performance.now(),
            isDarkSurface: isDarkRef.current,
          });
        }
      }
    }
  };

  const ensureLoopRunning = () => {
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(tick);
    }
  };

  const toLocalCoords = (
    clientX: number,
    clientY: number,
    pointerType: string
  ) => {
    const canvas = canvasRef.current;
    if (!rectRef.current.valid && canvas) {
      const r = canvas.getBoundingClientRect();
      rectRef.current = {left: r.left, top: r.top, valid: true};
    }
    const rawX = clientX - rectRef.current.left;
    const rawY = clientY - rectRef.current.top;
    return resolveLaserPointerPosition(
      rawX,
      rawY,
      pointerType,
      Math.max(1, sizeRef.current.h),
      settingsRef.current.mode
    );
  };

  // Mount & ResizeObserver sizing (zero canvas wipes during pointer events)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!active || !canvas) {
      cursorRef.current = null;
      strokesRef.current = [];
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      activeTouchIdsRef.current.clear();
      touchScrollRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    syncCanvasSize();
    const ro = new ResizeObserver(() => {
      syncCanvasSize();
      if (cursorRef.current || strokesRef.current.length > 0) {
        ensureLoopRunning();
      }
    });
    ro.observe(canvas);
    const onWindowResize = () => syncCanvasSize();
    window.addEventListener('resize', onWindowResize, {passive: true});

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onWindowResize);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [active]);

  // Immediately repaint if colour / glow / radius / surface theme changes while visible
  useEffect(() => {
    if (!active) return;
    if (cursorRef.current || strokesRef.current.length > 0) {
      ensureLoopRunning();
    }
  }, [active, settings, performanceMode, isDarkSurface]);

  // Native 1-finger touch scroll forwarding when Palm Rejection is ON and Finger Draws is OFF
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!active || !canvas) return;

    const onTouchStart = (ev: TouchEvent) => {
      if (!palmRejectionRef.current || fingerDrawsRef.current) return;
      if (ev.touches.length === 1) {
        const t = ev.touches[0];
        touchScrollRef.current = {
          id: t.identifier,
          lastX: t.clientX,
          lastY: t.clientY,
        };
      } else {
        // 2+ fingers: drop 1-finger pan so pinch-zoom is unimpeded
        touchScrollRef.current = null;
      }
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (!palmRejectionRef.current || fingerDrawsRef.current) return;
      if (ev.touches.length !== 1 || !touchScrollRef.current) return;
      const scroller = containerRef.current;
      if (!scroller) return;
      const t = ev.touches[0];
      if (t.identifier !== touchScrollRef.current.id) return;
      const dx = touchScrollRef.current.lastX - t.clientX;
      const dy = touchScrollRef.current.lastY - t.clientY;
      touchScrollRef.current.lastX = t.clientX;
      touchScrollRef.current.lastY = t.clientY;
      scroller.scrollLeft += dx;
      scroller.scrollTop += dy;
    };

    const onTouchEnd = (ev: TouchEvent) => {
      if (ev.touches.length < 1) {
        touchScrollRef.current = null;
      }
    };

    canvas.addEventListener('touchstart', onTouchStart, {passive: true});
    canvas.addEventListener('touchmove', onTouchMove, {passive: true});
    canvas.addEventListener('touchend', onTouchEnd, {passive: true});
    canvas.addEventListener('touchcancel', onTouchEnd, {passive: true});
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [active, containerRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // NO setState anywhere inside pointer handlers
    if (e.pointerType === 'pen') {
      onPenDetectedRef.current?.();
    }

    if (e.pointerType === 'touch') {
      if (palmRejectionRef.current && !fingerDrawsRef.current) {
        // Finger pans/scrolls cleanly; never triggers laser
        return;
      }
      activeTouchIdsRef.current.add(e.pointerId);
      if (activeTouchIdsRef.current.size >= 2) {
        activePointerIdRef.current = null;
        if (activeStrokeRef.current) {
          activeStrokeRef.current.ended = true;
          activeStrokeRef.current = null;
        }
        cursorRef.current = null;
        ensureLoopRunning();
        return;
      }
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    // Refresh bounding rect only once at stroke start (never during move)
    const r = e.currentTarget.getBoundingClientRect();
    rectRef.current = {left: r.left, top: r.top, valid: true};
    if (sizeRef.current.w <= 0 || sizeRef.current.h <= 0) {
      syncCanvasSize();
    }

    const pt = toLocalCoords(e.clientX, e.clientY, e.pointerType);
    const now = performance.now();
    activePointerIdRef.current = e.pointerId;
    strokeIdRef.current += 1;

    cursorRef.current = {x: pt.x, y: pt.y, active: true};

    if (settingsRef.current.mode === 'trail') {
      const stroke: LaserStroke = {
        id: strokeIdRef.current,
        points: [{x: pt.x, y: pt.y, t: now, strokeId: strokeIdRef.current}],
        ended: false,
        startedAt: now,
      };
      activeStrokeRef.current = stroke;
      strokesRef.current.push(stroke);
    }

    // Immediately kick off 60/120fps rAF loop on the very first tap
    ensureLoopRunning();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      e.pointerType === 'touch' &&
      palmRejectionRef.current &&
      !fingerDrawsRef.current
    ) {
      return;
    }
    if (e.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2) {
      return;
    }

    const isActiveDrag = activePointerIdRef.current === e.pointerId;
    const isHoverDevice = e.pointerType === 'mouse' || e.pointerType === 'pen';
    if (!isActiveDrag && !isHoverDevice) return;

    if (isActiveDrag) {
      e.preventDefault();
      e.stopPropagation();
    }

    const mode = settingsRef.current.mode;
    const pt = toLocalCoords(e.clientX, e.clientY, e.pointerType);

    cursorRef.current = {
      x: pt.x,
      y: pt.y,
      active: isActiveDrag || mode !== 'trail',
    };

    if (isActiveDrag && mode === 'trail' && activeStrokeRef.current) {
      const stroke = activeStrokeRef.current;
      const nativeEv = e.nativeEvent as PointerEvent & {
        getCoalescedEvents?: () => PointerEvent[];
      };
      const coalesced =
        typeof nativeEv.getCoalescedEvents === 'function'
          ? nativeEv.getCoalescedEvents()
          : [];
      const samples = coalesced.length > 0 ? coalesced : [nativeEv];
      const now = performance.now();

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const nextPt = toLocalCoords(s.clientX, s.clientY, e.pointerType);
        const rawPt = {x: nextPt.x, y: nextPt.y, t: now, strokeId: stroke.id};
        const last = stroke.points[stroke.points.length - 1];
        if (last) {
          const interpolated = interpolateLaserSegment(last, rawPt, 3);
          for (let j = 0; j < interpolated.length; j++) {
            stroke.points.push(interpolated[j]);
          }
        } else {
          stroke.points.push(rawPt);
        }
      }

      // Guard against runaway memory on ultra-long continuous strokes
      if (stroke.points.length > 1600) {
        stroke.points.splice(0, stroke.points.length - 1200);
      }
    }

    ensureLoopRunning();
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(e.pointerId);
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (activeStrokeRef.current) {
      activeStrokeRef.current.ended = true;
      activeStrokeRef.current = null;
    }

    if (settingsRef.current.mode === 'trail') {
      // Hide live cursor head immediately on lift so only the smoothly tapering tail remains
      cursorRef.current = null;
    } else if (e.pointerType === 'touch' && settingsRef.current.mode !== 'reading-line') {
      cursorRef.current = null;
    } else if (cursorRef.current) {
      cursorRef.current = {...cursorRef.current, active: false};
    }

    ensureLoopRunning();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null) return;
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      cursorRef.current = null;
      ensureLoopRunning();
    }
  };

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-laser-overlay="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        filter: 'none',
        mixBlendMode: 'normal',
        pointerEvents: 'auto',
        touchAction: palmRejection && !fingerDraws ? 'pan-x pan-y pinch-zoom' : 'none',
      }}
      className="absolute inset-0 z-[38] w-full h-full cursor-crosshair select-none"
    />
  );
};

export const LaserPointerOverlay = React.memo(LaserPointerOverlayInner);
