import React, {useEffect, useRef} from 'react';
import {
  pruneLaserTrail,
  renderLaserFrame,
  type LaserTrailPoint,
} from '../engines/laserPointerEngine';
import type {LaserPointerSettings} from '../types/document';

interface LaserPointerOverlayProps {
  active: boolean;
  settings: LaserPointerSettings;
  /** The reader viewport container element to track hover & pointer input over */
  containerRef: React.RefObject<HTMLElement | null>;
}

/**
 * Ephemeral full-viewport Laser Pointer overlay supporting mouse, finger, and stylus.
 * - Dot & Reading-line modes respond smoothly to hover (mouse/stylus) AND drag (mouse/finger/stylus).
 * - Fading trail mode draws luminous vanishing ribbons on press+drag (mouse/finger/stylus)
 *   and shows a gentle guide dot on hover.
 * - Never saves anything to the PDF or document state.
 */
export const LaserPointerOverlay: React.FC<LaserPointerOverlayProps> = ({
  active,
  settings,
  containerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef<LaserPointerSettings>(settings);
  settingsRef.current = settings;

  const cursorRef = useRef<{x: number; y: number; active: boolean} | null>(null);
  const trailRef = useRef<LaserTrailPoint[]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const strokeIdRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const sizeRef = useRef<{w: number; h: number}>({w: 0, h: 0});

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
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      sizeRef.current = {w, h};
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    syncCanvasSize();
    const ro = new ResizeObserver(() => {
      syncCanvasSize();
      scheduleRender();
    });
    ro.observe(container);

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
        settings: s,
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

    const toLocalCoords = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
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

      for (const sample of samples) {
        const pt = toLocalCoords(sample.clientX, sample.clientY);
        const last = trailRef.current[trailRef.current.length - 1];
        if (
          last &&
          last.strokeId === strokeId &&
          Math.hypot(pt.x - last.x, pt.y - last.y) < 1.5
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
      // Keep trail buffer bounded for ultra-fast drawing
      if (trailRef.current.length > 900) {
        trailRef.current = trailRef.current.slice(-700);
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (isInsideInteractiveToolbar(ev.target)) return;

      if (ev.pointerType === 'touch') {
        activeTouchIdsRef.current.add(ev.pointerId);
        // If 2+ fingers are down (pinch-zoom / multi-finger scroll), cancel laser drag cleanly
        if (activeTouchIdsRef.current.size >= 2) {
          activePointerIdRef.current = null;
          cursorRef.current = null;
          scheduleRender();
          return;
        }
      }

      if (ev.pointerType === 'mouse' && ev.button !== 0) return;

      const pt = toLocalCoords(ev.clientX, ev.clientY);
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
      if (isInsideInteractiveToolbar(ev.target) && activePointerIdRef.current === null) {
        if (cursorRef.current) {
          cursorRef.current = null;
          scheduleRender();
        }
        return;
      }

      // Skip during 2-finger pinch zoom
      if (ev.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2) {
        return;
      }

      const isActiveDrag = activePointerIdRef.current === ev.pointerId;
      const isHoverDevice = ev.pointerType === 'mouse' || ev.pointerType === 'pen';

      if (!isActiveDrag && !isHoverDevice) return;

      const pt = toLocalCoords(ev.clientX, ev.clientY);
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

    const onPointerUpOrCancel = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        activeTouchIdsRef.current.delete(ev.pointerId);
      }
      if (activePointerIdRef.current === ev.pointerId) {
        activePointerIdRef.current = null;
        if (ev.pointerType === 'touch') {
          // For touch, lift finger smoothly hides dot/bar (trail continues fading!)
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
        activePointerIdRef.current = null;
        cursorRef.current = null;
        scheduleRender();
      }
    };

    container.addEventListener('pointerdown', onPointerDown, {passive: true});
    container.addEventListener('pointermove', onPointerMove, {passive: true});
    window.addEventListener('pointerup', onPointerUpOrCancel, {passive: true});
    window.addEventListener('pointercancel', onPointerUpOrCancel, {passive: true});
    container.addEventListener('pointerleave', onPointerLeave, {passive: true});

    return () => {
      ro.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      container.removeEventListener('pointerleave', onPointerLeave);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [active, containerRef]);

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
      settings,
      cursor: cursorRef.current,
      trail: trailRef.current,
      nowMs: performance.now(),
    });
  }, [active, settings]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-laser-overlay="true"
      className="pointer-events-none absolute inset-0 z-25 w-full h-full"
    />
  );
};
