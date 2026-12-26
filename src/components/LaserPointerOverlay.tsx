import React, {useEffect, useRef} from 'react';
import {
  pruneLaserTrail,
  renderLaserFrame,
  resolveLaserPointerPosition,
  type LaserTrailPoint,
} from '../engines/laserPointerEngine';
import type {LaserPointerSettings} from '../types/document';

interface LaserPointerOverlayProps {
  active: boolean;
  settings: LaserPointerSettings;
  /** The reader viewport container element to track hover & pointer input over */
  containerRef: React.RefObject<HTMLElement | null>;
  performanceMode?: boolean;
  /** When true (default), touch fingers pan/pinch instead of firing the laser */
  palmRejection?: boolean;
  /** When true, allows 1-finger touch to draw laser trails */
  fingerDraws?: boolean;
  /** Called when a hardware stylus ('pen') event is detected */
  onPenDetected?: () => void;
}

/**
 * Ephemeral full-viewport NoteIn-style glowing neon Laser Pointer overlay.
 * - Mounted outside any CSS filter: invert() / hue-rotate() ancestor.
 * - Strictly routes PointerEvent.pointerType: pen & mouse always draw the glowing beam;
 *   touch fingers are ignored (allowing smooth 1-finger pan & 2-finger pinch) whenever
 *   Palm Rejection is ON and Finger Draws is OFF.
 * - Never saves anything to the PDF or document state.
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

  const cursorRef = useRef<{x: number; y: number; active: boolean} | null>(null);
  const trailRef = useRef<LaserTrailPoint[]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const strokeIdRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const sizeRef = useRef<{w: number; h: number}>({w: 0, h: 0});
  // Cached bounding rect updated ONLY on ResizeObserver / resize (0 layout reads during pointermove!)
  const rectRef = useRef<{left: number; top: number}>({left: 0, top: 0});

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!active || !canvas || !container) {
      cursorRef.current = null;
      trailRef.current = [];
      activePointerIdRef.current = null;
      activeTouchIdsRef.current.clear();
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

    // Protect laser drag from native text selection; ONLY lock touch-action when Finger Draws is ON
    const prevTouchAction = container.style.touchAction;
    const prevUserSelect = container.style.userSelect;
    const prevWebkitUserSelect = (
      container.style as CSSStyleDeclaration & {webkitUserSelect?: string}
    ).webkitUserSelect;
    const prevWebkitTouchCallout = (
      container.style as CSSStyleDeclaration & {webkitTouchCallout?: string}
    ).webkitTouchCallout;

    container.dataset.laserActive = 'true';
    container.style.touchAction =
      palmRejection && !fingerDraws ? 'pan-x pan-y' : 'none';
    container.style.userSelect = 'none';
    (
      container.style as CSSStyleDeclaration & {webkitUserSelect?: string}
    ).webkitUserSelect = 'none';
    (
      container.style as CSSStyleDeclaration & {webkitTouchCallout?: string}
    ).webkitTouchCallout = 'none';

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      rectRef.current = {left: rect.left, top: rect.top};
      const dpr = perfRef.current
        ? 1.0
        : Math.min(window.devicePixelRatio || 1, 2.0);
      sizeRef.current = {w, h};
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const drawLoop = () => {
      rafRef.current = null;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const nowMs = performance.now();
      const s = settingsRef.current;
      if (trailRef.current.length > 0) {
        trailRef.current = pruneLaserTrail(trailRef.current, nowMs, s.fadeTimeMs);
      }

      const {w, h} = sizeRef.current;
      renderLaserFrame(ctx, w, h, {
        settings: perfRef.current ? {...s, glow: Math.min(s.glow, 8)} : s,
        cursor: cursorRef.current,
        trail: trailRef.current,
        nowMs,
      });

      // Keep animating ONLY while fading trail points remain (0% idle CPU otherwise)
      if (trailRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(drawLoop);
      }
    };

    const scheduleRender = () => {
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(drawLoop);
      }
    };

    syncCanvasSize();
    const ro = new ResizeObserver(() => {
      syncCanvasSize();
      scheduleRender();
    });
    ro.observe(container);
    const onWindowResize = () => syncCanvasSize();
    window.addEventListener('resize', onWindowResize, {passive: true});

    const toLocalCoords = (
      clientX: number,
      clientY: number,
      pointerType: string
    ) => {
      const rawX = clientX - rectRef.current.left;
      const rawY = clientY - rectRef.current.top;
      return resolveLaserPointerPosition(
        rawX,
        rawY,
        pointerType,
        sizeRef.current.h,
        settingsRef.current.mode
      );
    };

    const isInsideInteractiveToolbar = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      return Boolean(
        target.closest('[data-laser-toolbar="true"]') ||
          target.closest('button, input, select, textarea, a, [role="dialog"]')
      );
    };

    const pushTrailSamples = (ev: PointerEvent, strokeId: number) => {
      const coalesced =
        typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
      const samples = coalesced.length > 0 ? coalesced : [ev];
      const nowMs = performance.now();
      const minStep = perfRef.current ? 3.0 : 1.5;

      for (const sample of samples) {
        const pt = toLocalCoords(
          sample.clientX,
          sample.clientY,
          ev.pointerType
        );
        const last = trailRef.current[trailRef.current.length - 1];
        if (
          last &&
          last.strokeId === strokeId &&
          Math.hypot(pt.x - last.x, pt.y - last.y) < minStep
        ) {
          continue;
        }
        trailRef.current.push({
          x: pt.x,
          y: pt.y,
          t: nowMs,
          strokeId,
        });
      }
      // Keep trail buffer tightly bounded for ultra-fast drawing
      const maxLen = perfRef.current ? 140 : 320;
      if (trailRef.current.length > maxLen) {
        trailRef.current = trailRef.current.slice(-Math.round(maxLen * 0.75));
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (isInsideInteractiveToolbar(ev.target)) return;

      if (ev.pointerType === 'pen') {
        onPenDetectedRef.current?.();
      }

      if (ev.pointerType === 'touch') {
        if (palmRejectionRef.current && !fingerDrawsRef.current) {
          return;
        }
        activeTouchIdsRef.current.add(ev.pointerId);
        // If 2+ fingers are down (pinch-zoom / 2-finger scroll), pause laser cleanly
        if (activeTouchIdsRef.current.size >= 2) {
          activePointerIdRef.current = null;
          cursorRef.current = null;
          scheduleRender();
          return;
        }
      }

      if (ev.pointerType === 'mouse' && ev.button !== 0) return;

      // Refresh cached rect once on gesture start in case parent panels shifted
      const rect = container.getBoundingClientRect();
      rectRef.current = {left: rect.left, top: rect.top};

      const pt = toLocalCoords(ev.clientX, ev.clientY, ev.pointerType);
      activePointerIdRef.current = ev.pointerId;
      strokeIdRef.current += 1;
      cursorRef.current = {x: pt.x, y: pt.y, active: true};

      if (settingsRef.current.mode === 'trail') {
        trailRef.current.push({
          x: pt.x,
          y: pt.y,
          t: performance.now(),
          strokeId: strokeIdRef.current,
        });
      }

      scheduleRender();
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (
        ev.pointerType === 'touch' &&
        palmRejectionRef.current &&
        !fingerDrawsRef.current
      ) {
        return;
      }

      const isActiveDrag = activePointerIdRef.current === ev.pointerId;

      if (isInsideInteractiveToolbar(ev.target) && !isActiveDrag) {
        if (cursorRef.current) {
          cursorRef.current = null;
          scheduleRender();
        }
        return;
      }

      // Skip during 2-finger pinch zoom / 2-finger scroll
      if (ev.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2) {
        return;
      }

      const isHoverDevice = ev.pointerType === 'mouse' || ev.pointerType === 'pen';
      if (!isActiveDrag && !isHoverDevice) return;

      // For hover (non-drag), only track while pointer is inside the reader container
      if (!isActiveDrag && ev.target instanceof Node && !container.contains(ev.target)) {
        return;
      }

      const pt = toLocalCoords(ev.clientX, ev.clientY, ev.pointerType);
      cursorRef.current = {
        x: pt.x,
        y: pt.y,
        active: isActiveDrag || settingsRef.current.mode !== 'trail',
      };

      if (isActiveDrag && settingsRef.current.mode === 'trail') {
        pushTrailSamples(ev, strokeIdRef.current);
      }

      scheduleRender();
    };

    const onTouchMove = (ev: TouchEvent) => {
      // When Palm Rejection is ON and Finger Draws is OFF, NEVER block touch scrolling/panning!
      if (palmRejectionRef.current && !fingerDrawsRef.current) {
        return;
      }
      // Single-finger laser drag (only when Finger Draws is ON): prevent browser scroll hijack.
      // Two or more fingers pass through untouched for pinch-zoom / 2-finger scroll.
      if (
        ev.touches.length === 1 &&
        activePointerIdRef.current !== null &&
        !isInsideInteractiveToolbar(ev.target)
      ) {
        ev.preventDefault();
      }
    };

    const onContextMenu = (ev: MouseEvent) => {
      if (!isInsideInteractiveToolbar(ev.target)) {
        ev.preventDefault();
      }
    };

    const onPointerUpOrCancel = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        activeTouchIdsRef.current.delete(ev.pointerId);
      }
      if (activePointerIdRef.current === ev.pointerId) {
        activePointerIdRef.current = null;
        if (ev.pointerType === 'touch') {
          if (settingsRef.current.mode !== 'reading-line') {
            cursorRef.current = null;
          } else if (cursorRef.current) {
            cursorRef.current = {...cursorRef.current, active: false};
          }
        } else if (cursorRef.current) {
          cursorRef.current = {...cursorRef.current, active: false};
        }
        scheduleRender();
      }
    };

    const onPointerLeave = (ev: PointerEvent) => {
      if (ev.pointerType === 'mouse' || ev.pointerType === 'pen') {
        if (activePointerIdRef.current === null) {
          cursorRef.current = null;
          scheduleRender();
        }
      }
    };

    container.addEventListener('pointerdown', onPointerDown, {passive: true});
    window.addEventListener('pointermove', onPointerMove, {passive: true});
    container.addEventListener('touchmove', onTouchMove, {passive: false});
    container.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointerup', onPointerUpOrCancel, {passive: true});
    window.addEventListener('pointercancel', onPointerUpOrCancel, {passive: true});
    container.addEventListener('pointerleave', onPointerLeave, {passive: true});

    return () => {
      delete container.dataset.laserActive;
      container.style.touchAction = prevTouchAction;
      container.style.userSelect = prevUserSelect;
      (
        container.style as CSSStyleDeclaration & {webkitUserSelect?: string}
      ).webkitUserSelect = prevWebkitUserSelect ?? '';
      (
        container.style as CSSStyleDeclaration & {webkitTouchCallout?: string}
      ).webkitTouchCallout = prevWebkitTouchCallout ?? '';

      ro.disconnect();
      window.removeEventListener('resize', onWindowResize);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      container.removeEventListener('pointerleave', onPointerLeave);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [active, containerRef, performanceMode, palmRejection, fingerDraws]);

  // Re-render immediately if user tweaks colour/radius/glow/opacity while laser is visible
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const {w, h} = sizeRef.current;
    if (w <= 0 || h <= 0) return;
    renderLaserFrame(ctx, w, h, {
      settings: performanceMode
        ? {...settings, glow: Math.min(settings.glow, 8)}
        : settings,
      cursor: cursorRef.current,
      trail: trailRef.current,
      nowMs: performance.now(),
    });
  }, [active, settings, performanceMode]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-laser-overlay="true"
      style={{filter: 'none', mixBlendMode: 'normal'}}
      className="pointer-events-none absolute inset-0 z-25 w-full h-full"
    />
  );
};

export const LaserPointerOverlay = React.memo(LaserPointerOverlayInner);
