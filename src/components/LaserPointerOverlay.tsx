import React, {useEffect, useRef} from 'react';
import {
  interpolateLaserSegment,
  LASER_CSS_FADE_MS,
  LASER_HOLD_BEFORE_FADE_MS,
  renderLaserFrame,
  resolveLaserPointerPosition,
  type LaserStroke,
} from '../engines/laserPointerEngine';
import {computeSafeCanvasDimensions} from '../engines/pdfViewportLayout';
import {recordPenDebugEvent, recordPenDebugMove} from '../utils/penDebugLog';
import type {LaserPointerSettings} from '../types/document';

interface LaserPointerOverlayProps {
  active: boolean;
  settings: LaserPointerSettings;
  /** The scrollable reader viewport container element (for 1-finger pan when Palm Rejection is ON) */
  containerRef: React.RefObject<HTMLElement | null>;
  performanceMode?: boolean;
  /** When true (default), 1-finger touch pans the PDF container while pen/mouse draw laser */
  palmRejection?: boolean;
  /** When true ("Finger Draws"), 1-finger touch draws laser trails */
  fingerDraws?: boolean;
  /** Kept for prop compatibility */
  isDarkSurface?: boolean;
  /** Called when a hardware stylus ('pen') event is detected */
  onPenDetected?: () => void;
}

/**
 * NoteIn-style ephemeral laser pointer overlay.
 * - `pointer-events: none` unless `active` (laser tool selected), so it never blocks normal writing.
 * - `touch-action: none` while active so the browser never hijacks pen drags as scrolling.
 * - Tablet canvas strictly capped at 3,600,000 pixels and DPR 1.75 via `computeSafeCanvasDimensions`.
 * - Two-pass constant-width rendering at full opacity; after last pen lift, stays solid for 500ms,
 *   then fades the whole canvas via CSS opacity 1 -> 0 over 700ms and clears.
 * - A new stroke cancels any active fade and resets opacity immediately to 1.
 * - Zero setState calls inside pointer handlers.
 */
const LaserPointerOverlayInner: React.FC<LaserPointerOverlayProps> = ({
  active,
  settings,
  containerRef,
  performanceMode = false,
  palmRejection = true,
  fingerDraws = false,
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
  const onPenDetectedRef = useRef(onPenDetected);
  onPenDetectedRef.current = onPenDetected;

  const isPenDownRef = useRef<boolean>(false);
  const cursorRef = useRef<{x: number; y: number; active: boolean} | null>(null);
  const strokesRef = useRef<LaserStroke[]>([]);
  const activeStrokeRef = useRef<LaserStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const pinchGuardActiveRef = useRef<boolean>(false);
  const touchPanRef = useRef<{id: number; lastX: number; lastY: number} | null>(null);
  const strokeIdRef = useRef<number>(0);

  const rafRef = useRef<number | null>(null);
  const fadeStartTimerRef = useRef<number | null>(null);
  const fadeClearTimerRef = useRef<number | null>(null);
  const sizeRef = useRef<{w: number; h: number; dpr: number}>({w: 0, h: 0, dpr: 1});
  const rectRef = useRef<{left: number; top: number; valid: boolean}>({
    left: 0,
    top: 0,
    valid: false,
  });

  const cancelFadeTimers = () => {
    if (fadeStartTimerRef.current !== null) {
      window.clearTimeout(fadeStartTimerRef.current);
      fadeStartTimerRef.current = null;
    }
    if (fadeClearTimerRef.current !== null) {
      window.clearTimeout(fadeClearTimerRef.current);
      fadeClearTimerRef.current = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.style.transition = 'none';
      canvas.style.opacity = '1';
    }
  };

  const clearCanvasNow = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const {w, h} = sizeRef.current;
    if (ctx && w > 0 && h > 0) {
      ctx.clearRect(0, 0, w, h);
    }
  };

  const scheduleWholeCanvasFade = () => {
    cancelFadeTimers();
    if (strokesRef.current.length === 0) return;

    fadeStartTimerRef.current = window.setTimeout(() => {
      fadeStartTimerRef.current = null;
      const canvas = canvasRef.current;
      if (!canvas) return;
      // Trigger smooth GPU CSS opacity fade 1 -> 0 over 700ms
      canvas.style.transition = `opacity ${LASER_CSS_FADE_MS}ms linear`;
      canvas.style.opacity = '0';

      fadeClearTimerRef.current = window.setTimeout(() => {
        fadeClearTimerRef.current = null;
        strokesRef.current = [];
        activeStrokeRef.current = null;
        clearCanvasNow();
        if (canvasRef.current) {
          canvasRef.current.style.transition = 'none';
          canvasRef.current.style.opacity = '1';
        }
      }, LASER_CSS_FADE_MS + 20);
    }, LASER_HOLD_BEFORE_FADE_MS);
  };

  const syncCanvasSize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    rectRef.current = {left: rect.left, top: rect.top, valid: true};

    const dims = computeSafeCanvasDimensions(
      w,
      h,
      window.devicePixelRatio || 1,
      perfRef.current
    );

    if (canvas.width !== dims.pixelW || canvas.height !== dims.pixelH) {
      canvas.width = dims.pixelW;
      canvas.height = dims.pixelH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dims.effectiveDpr, 0, 0, dims.effectiveDpr, 0, 0);
      }
    }
    sizeRef.current = {w, h, dpr: dims.effectiveDpr};
  };

  const paintNow = () => {
    rafRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const {w, h, dpr} = sizeRef.current;
    if (w <= 0 || h <= 0) return;

    renderLaserFrame(ctx, w, h, {
      settings: settingsRef.current,
      cursor: cursorRef.current,
      strokes: strokesRef.current,
      dpr,
    });
  };

  const schedulePaint = () => {
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(paintNow);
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

  // Mount & ResizeObserver sizing (release backing store on deactivate/unmount)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!active || !canvas) {
      cancelFadeTimers();
      isPenDownRef.current = false;
      cursorRef.current = null;
      strokesRef.current = [];
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      activeTouchIdsRef.current.clear();
      pinchGuardActiveRef.current = false;
      touchPanRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      return;
    }

    syncCanvasSize();
    const ro = new ResizeObserver(() => {
      syncCanvasSize();
      if (cursorRef.current || strokesRef.current.length > 0) {
        schedulePaint();
      }
    });
    ro.observe(canvas);
    const onWindowResize = () => syncCanvasSize();
    window.addEventListener('resize', onWindowResize, {passive: true});

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onWindowResize);
      cancelFadeTimers();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [active]);

  // Repaint if colour / size / mode changes while strokes are visible
  useEffect(() => {
    if (!active) return;
    if (cursorRef.current || strokesRef.current.length > 0) {
      schedulePaint();
    }
  }, [active, settings, performanceMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    recordPenDebugEvent(
      'pointerdown',
      e,
      'LaserPointerOverlay',
      active ? undefined : {note: 'inactive'}
    );
    if (!active) return;

    // 1) Hardware Stylus ('pen') always takes immediate priority
    if (e.pointerType === 'pen') {
      isPenDownRef.current = true;
      onPenDetectedRef.current?.();
      // Immediately cancel any finger pan or pinch already in progress (palm landed first)
      touchPanRef.current = null;
      window.dispatchEvent(new CustomEvent('ff-pen-down'));
    }

    // 2) While pen is down, strictly ignore ALL finger input
    if (e.pointerType === 'touch' && isPenDownRef.current) {
      return;
    }

    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.add(e.pointerId);

      // 2+ fingers -> discard any active finger stroke/pan so the single viewport pinch handler takes over
      if (activeTouchIdsRef.current.size >= 2) {
        pinchGuardActiveRef.current = true;
        touchPanRef.current = null;
        if (activeStrokeRef.current) {
          const dropId = activeStrokeRef.current.id;
          strokesRef.current = strokesRef.current.filter((s) => s.id !== dropId);
          activeStrokeRef.current = null;
          activePointerIdRef.current = null;
          cursorRef.current = null;
          schedulePaint();
        }
        return;
      }

      // Remaining finger after a pinch ended -> ignore until all fingers lift
      if (pinchGuardActiveRef.current) {
        return;
      }

      // 1 finger with Palm Rejection ON -> never draw; pan the PDF scroll container
      if (palmRejectionRef.current && !fingerDrawsRef.current) {
        touchPanRef.current = {
          id: e.pointerId,
          lastX: e.clientX,
          lastY: e.clientY,
        };
        return;
      }
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    if (e.pointerType !== 'touch') {
      e.stopPropagation();
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // New stroke cancels any fade and resets opacity immediately to 1
    cancelFadeTimers();

    const r = e.currentTarget.getBoundingClientRect();
    rectRef.current = {left: r.left, top: r.top, valid: true};
    if (sizeRef.current.w <= 0 || sizeRef.current.h <= 0) {
      syncCanvasSize();
    }

    const pt = toLocalCoords(e.clientX, e.clientY, e.pointerType);
    activePointerIdRef.current = e.pointerId;
    strokeIdRef.current += 1;

    cursorRef.current = {x: pt.x, y: pt.y, active: true};

    if (settingsRef.current.mode === 'trail') {
      const stroke: LaserStroke = {
        id: strokeIdRef.current,
        points: [{x: pt.x, y: pt.y, strokeId: strokeIdRef.current}],
      };
      activeStrokeRef.current = stroke;
      strokesRef.current.push(stroke);
    }

    schedulePaint();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;

    if (e.pointerType === 'touch') {
      if (isPenDownRef.current) return;
      if (activeTouchIdsRef.current.size >= 2 || pinchGuardActiveRef.current) {
        return;
      }
      if (touchPanRef.current && touchPanRef.current.id === e.pointerId) {
        const scroller = containerRef.current;
        if (scroller) {
          const dx = e.clientX - touchPanRef.current.lastX;
          const dy = e.clientY - touchPanRef.current.lastY;
          touchPanRef.current.lastX = e.clientX;
          touchPanRef.current.lastY = e.clientY;
          scroller.scrollLeft -= dx;
          scroller.scrollTop -= dy;
        }
        return;
      }
      if (palmRejectionRef.current && !fingerDrawsRef.current) {
        return;
      }
    }

    const isActiveDrag = activePointerIdRef.current === e.pointerId;
    const isHoverDevice = e.pointerType === 'mouse' || e.pointerType === 'pen';
    if (!isActiveDrag && !isHoverDevice) return;

    if (isActiveDrag) {
      e.preventDefault();
      if (e.pointerType !== 'touch') {
        e.stopPropagation();
      }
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
      recordPenDebugMove(e, samples.length, 'LaserPointerOverlay');

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const nextPt = toLocalCoords(s.clientX, s.clientY, e.pointerType);
        const rawPt = {x: nextPt.x, y: nextPt.y, strokeId: stroke.id};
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

      if (stroke.points.length > 2400) {
        stroke.points.splice(0, stroke.points.length - 2000);
      }
    }

    schedulePaint();
  };

  const handlePointerFinish = (
    e: React.PointerEvent<HTMLCanvasElement>,
    eventName: 'pointerup' | 'pointercancel' | 'lostpointercapture' = 'pointerup'
  ) => {
    recordPenDebugEvent(eventName, e, 'LaserPointerOverlay');
    if (e.pointerType === 'pen') {
      isPenDownRef.current = false;
    }

    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(e.pointerId);
      if (touchPanRef.current?.id === e.pointerId) {
        touchPanRef.current = null;
      }
      if (activeTouchIdsRef.current.size === 0) {
        pinchGuardActiveRef.current = false;
      }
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

    activeStrokeRef.current = null;

    if (settingsRef.current.mode === 'trail') {
      cursorRef.current = null;
      schedulePaint();
      // Stay solid for 500ms after last pen lift, then fade whole canvas over 700ms and clear
      scheduleWholeCanvasFade();
    } else if (e.pointerType === 'touch' && settingsRef.current.mode !== 'reading-line') {
      cursorRef.current = null;
      schedulePaint();
    } else if (cursorRef.current) {
      cursorRef.current = {...cursorRef.current, active: false};
      schedulePaint();
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null) return;
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      cursorRef.current = null;
      schedulePaint();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-laser-overlay="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => handlePointerFinish(e, 'pointerup')}
      onPointerCancel={(e) => handlePointerFinish(e, 'pointercancel')}
      onLostPointerCapture={(e) => handlePointerFinish(e, 'lostpointercapture')}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        filter: 'none',
        mixBlendMode: 'normal',
        pointerEvents: active ? 'auto' : 'none',
        touchAction: active ? 'none' : 'auto',
      }}
      className="absolute inset-0 z-[38] w-full h-full cursor-crosshair select-none"
    />
  );
};

export const LaserPointerOverlay = React.memo(LaserPointerOverlayInner);
