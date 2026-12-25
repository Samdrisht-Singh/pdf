import {useCallback, useEffect, useRef, useState} from 'react';

interface UseContainedDiagramZoomOptions {
  enabled?: boolean;
  minZoom?: number;
  maxZoom?: number;
}

/**
 * Contained zoom & pan controller for inline diagrams, STEM previews, and Study Vault assets.
 *
 * Guarantees:
 *  - Native non-passive `wheel` listener prevents Ctrl+Scroll / trackpad pinch from
 *    zooming the entire PWA/browser window or causing irregular screen shifts.
 *  - Safari `gesturestart` / `gesturechange` / `gestureend` events are captured locally.
 *  - Two-finger Pointer Events pinch zooms ONLY the diagram on touchscreens/tablets.
 *  - Pan offsets stay cleanly clamped so diagrams never drift off-screen.
 */
export function useContainedDiagramZoom(options?: UseContainedDiagramZoomOptions) {
  const enabled = options?.enabled !== false;
  const minZoom = options?.minZoom ?? 0.6;
  const maxZoom = options?.maxZoom ?? 4;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoomState] = useState(1);
  const [pan, setPan] = useState({x: 0, y: 0});

  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  const activePointersRef = useRef<Map<number, {x: number; y: number}>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const clampPan = useCallback((nextX: number, nextY: number, z: number) => {
    if (z <= 1.01) return {x: 0, y: 0};
    const el = viewportRef.current;
    const maxOffsetX = el ? Math.max(120, (el.clientWidth * (z - 0.5)) / 2) : 480;
    const maxOffsetY = el ? Math.max(100, (el.clientHeight * (z - 0.5)) / 2) : 380;
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, nextX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, nextY)),
    };
  }, []);

  const applyZoomAt = useCallback(
    (targetZoom: number, clientX?: number, clientY?: number) => {
      const clampedZoom = Math.max(minZoom, Math.min(maxZoom, Number(targetZoom.toFixed(3))));
      const prevZoom = zoomRef.current;
      const prevPan = panRef.current;
      const el = viewportRef.current;

      if (clampedZoom <= 1.01 && prevZoom > 1.01 && targetZoom <= 1.01) {
        setZoomState(clampedZoom);
        setPan({x: 0, y: 0});
        return;
      }

      if (el && clientX !== undefined && clientY !== undefined && prevZoom > 0) {
        const rect = el.getBoundingClientRect();
        const cx = clientX - (rect.left + rect.width / 2);
        const cy = clientY - (rect.top + rect.height / 2);
        const ratio = clampedZoom / prevZoom;
        const nextPanX = cx - (cx - prevPan.x) * ratio;
        const nextPanY = cy - (cy - prevPan.y) * ratio;
        setZoomState(clampedZoom);
        setPan(clampPan(nextPanX, nextPanY, clampedZoom));
      } else {
        setZoomState(clampedZoom);
        setPan(clampPan(prevPan.x, prevPan.y, clampedZoom));
      }
    },
    [clampPan, maxZoom, minZoom]
  );

  const resetView = useCallback(() => {
    setZoomState(1);
    setPan({x: 0, y: 0});
  }, []);

  const zoomIn = useCallback(() => {
    applyZoomAt(zoomRef.current + (zoomRef.current >= 2 ? 0.4 : 0.25));
  }, [applyZoomAt]);

  const zoomOut = useCallback(() => {
    applyZoomAt(zoomRef.current - (zoomRef.current > 2 ? 0.4 : 0.25));
  }, [applyZoomAt]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !enabled) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        const delta = Math.max(-120, Math.min(120, e.deltaY));
        const factor = Math.exp(-delta * 0.0045);
        applyZoomAt(zoomRef.current * factor, e.clientX, e.clientY);
        return;
      }
      if (zoomRef.current > 1.02) {
        e.preventDefault();
        e.stopPropagation();
        setPan((prev) => clampPan(prev.x - e.deltaX, prev.y - e.deltaY, zoomRef.current));
      }
    };

    let gestureBase = zoomRef.current;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      gestureBase = zoomRef.current;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      const ge = e as unknown as {scale?: number; clientX?: number; clientY?: number};
      if (typeof ge.scale === 'number') {
        applyZoomAt(gestureBase * ge.scale, ge.clientX, ge.clientY);
      }
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    el.addEventListener('wheel', onWheel, {passive: false});
    el.addEventListener('gesturestart', onGestureStart, {passive: false});
    el.addEventListener('gesturechange', onGestureChange, {passive: false});
    el.addEventListener('gestureend', onGestureEnd, {passive: false});

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
    };
  }, [applyZoomAt, clampPan, enabled]);

  const onPointerDownZoom = useCallback(
    (e: React.PointerEvent<HTMLElement>, allowSingleFingerPan = true) => {
      if (!enabled) return;
      activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

      if (activePointersRef.current.size === 2) {
        panDragRef.current = null;
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        pinchRef.current = {
          startDist: dist,
          startZoom: zoomRef.current,
          startMidX: midX,
          startMidY: midY,
          startPanX: panRef.current.x,
          startPanY: panRef.current.y,
        };
        return;
      }

      if (
        allowSingleFingerPan &&
        zoomRef.current > 1.02 &&
        e.button === 0 &&
        !(e.target instanceof Element && e.target.closest('button, input, textarea, select'))
      ) {
        panDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          origPanX: panRef.current.x,
          origPanY: panRef.current.y,
        };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
    },
    [enabled]
  );

  const onPointerMoveZoom = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
      }

      if (activePointersRef.current.size === 2 && pinchRef.current) {
        e.preventDefault();
        e.stopPropagation();
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const ps = pinchRef.current;
        const nextZoom = Math.max(
          minZoom,
          Math.min(maxZoom, Number((ps.startZoom * (dist / ps.startDist)).toFixed(3)))
        );
        const dx = midX - ps.startMidX;
        const dy = midY - ps.startMidY;
        setZoomState(nextZoom);
        setPan(clampPan(ps.startPanX + dx, ps.startPanY + dy, nextZoom));
        return;
      }

      const pd = panDragRef.current;
      if (pd && pd.pointerId === e.pointerId) {
        setPan(
          clampPan(
            pd.origPanX + (e.clientX - pd.startX),
            pd.origPanY + (e.clientY - pd.startY),
            zoomRef.current
          )
        );
      }
    },
    [clampPan, enabled, maxZoom, minZoom]
  );

  const onPointerUpZoom = useCallback((e: React.PointerEvent<HTMLElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null;
    }
  }, []);

  return {
    viewportRef,
    zoom,
    pan,
    setZoom: applyZoomAt,
    zoomIn,
    zoomOut,
    resetView,
    onPointerDownZoom,
    onPointerMoveZoom,
    onPointerUpZoom,
    isPinching: () => activePointersRef.current.size >= 2,
  };
}
