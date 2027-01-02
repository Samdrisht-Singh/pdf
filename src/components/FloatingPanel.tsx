import {
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Pin,
  PinOff,
  CornerDownRight,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {getVisibleViewport} from '../utils/viewportPopover';

export interface FloatingPanelRect {
  x: number;
  y: number;
  w: number;
  h?: number;
  userResizedH?: number;
  collapsed?: boolean;
  pinned?: boolean;
  translucent?: boolean;
}

interface FloatingPanelProps {
  panelId: string;
  title: string;
  open?: boolean;
  onClose?: () => void;
  /** Default position near the launcher button if no saved position exists */
  defaultPosition?: {x: number; y: number};
  /** Optional anchor rect of the button that launched the panel */
  anchorRect?: {left: number; top: number; right: number; bottom: number} | null;
  defaultWidth?: number;
  defaultHeight?: number;
  minWidth?: number;
  maxWidth?: number;
  resizable?: boolean;
  collapsible?: boolean;
  /** 'floating' opens near launcher; 'dialog' opens centered (e.g. Settings/Export) and is still movable */
  variant?: 'floating' | 'dialog';
  /** Optional rect of selected text to avoid overlapping */
  avoidRect?: {left: number; top: number; right: number; bottom: number} | null;
  className?: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

const STORAGE_PREFIX = 'ff_floating_panel_v2';

function getScreenBucket(): string {
  if (typeof window === 'undefined') return '1280x800';
  const wBucket = Math.round(window.innerWidth / 64) * 64;
  const hBucket = Math.round(window.innerHeight / 64) * 64;
  return `${wBucket}x${hBucket}`;
}

function getDeviceKey(): string {
  try {
    return localStorage.getItem('folioforge_device_id_v1') || 'default';
  } catch {
    return 'default';
  }
}

function storageKeyForPanel(panelId: string): string {
  return `${STORAGE_PREFIX}::${getDeviceKey()}::${getScreenBucket()}::${panelId}`;
}

export function resetAllFloatingPanelPositions(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
    window.dispatchEvent(new CustomEvent('ff-reset-panel-positions'));
  } catch {
    // ignore
  }
}

/**
 * Measures the reserved vertical bounds between the locked TOP BAR and locked BOTTOM BAR
 * so no floating panel ever covers, pushes, or resizes either bar.
 */
export function getReservedViewportBounds(): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  if (typeof window === 'undefined') {
    return {minX: 8, maxX: 1272, minY: 84, maxY: 750};
  }
  const vv = getVisibleViewport();
  const minX = vv.offsetLeft + 8;
  const maxX = Math.max(minX + 200, vv.right - 8);
  const vh = vv.height;

  let minY = vv.offsetTop + 8;
  const topBars = document.querySelectorAll('[data-locked-top-bar="true"]');
  topBars.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.bottom > minY && r.top < vv.offsetTop + vh * 0.5) {
      minY = Math.max(minY, Math.ceil(r.bottom) + 6);
    }
  });

  let maxY = vv.bottom - 8;
  const bottomBars = document.querySelectorAll(
    '[data-locked-bottom-bar="true"], [data-mobile-bottom-bar="true"]'
  );
  bottomBars.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.top < maxY && r.top > vv.offsetTop + vh * 0.4) {
      maxY = Math.min(maxY, Math.floor(r.top) - 6);
    }
  });

  return {
    minX,
    maxX,
    minY: Math.min(minY, Math.max(vv.offsetTop + 8, vv.bottom - 120)),
    maxY: Math.max(minY + 80, maxY),
  };
}

export function clampRectToReservedBounds(
  rect: {x: number; y: number; w: number; h: number},
  bounds = getReservedViewportBounds()
): {x: number; y: number; w: number; h: number} {
  const w = Math.min(rect.w, bounds.maxX - bounds.minX);
  const h = Math.min(rect.h, bounds.maxY - bounds.minY);
  const x = Math.max(bounds.minX, Math.min(bounds.maxX - w, rect.x));
  const y = Math.max(bounds.minY, Math.min(bounds.maxY - h, rect.y));
  return {x, y, w, h};
}

export const FloatingPanel: React.FC<FloatingPanelProps> = ({
  panelId,
  title,
  open = true,
  onClose,
  defaultPosition,
  anchorRect,
  defaultWidth = 300,
  defaultHeight = 260,
  minWidth = 220,
  maxWidth = 680,
  resizable = true,
  collapsible = true,
  variant = 'floating',
  avoidRect,
  className = '',
  headerExtra,
  children,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [sheetHeightRatio, setSheetHeightRatio] = useState(0.48);

  const computeInitialRect = useCallback((): FloatingPanelRect => {
    try {
      const raw = localStorage.getItem(storageKeyForPanel(panelId));
      if (raw) {
        const parsed = JSON.parse(raw) as FloatingPanelRect;
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          const b = getReservedViewportBounds();
          const c = clampRectToReservedBounds({x: parsed.x, y: parsed.y, w: Math.max(minWidth, parsed.w || defaultWidth), h: parsed.h || defaultHeight}, b);
          return {...parsed, x: c.x, y: c.y, w: c.w};
        }
      }
    } catch {
      // ignore
    }

    const bounds = getReservedViewportBounds();
    const w = Math.min(defaultWidth, bounds.maxX - bounds.minX);
    const h = Math.min(defaultHeight, bounds.maxY - bounds.minY);

    if (variant === 'dialog') {
      const cx = Math.round((bounds.minX + bounds.maxX - w) / 2);
      const cy = Math.round((bounds.minY + bounds.maxY - h) / 2);
      return {x: cx, y: cy, w, h};
    }

    if (anchorRect) {
      const clamped = clampRectToReservedBounds(
        {
          x: anchorRect.left,
          y: anchorRect.bottom + 8,
          w,
          h,
        },
        bounds
      );
      return {x: clamped.x, y: clamped.y, w: clamped.w, h: clamped.h};
    }

    const pos = defaultPosition ?? {x: bounds.maxX - w - 8, y: bounds.minY + 8};
    const clamped = clampRectToReservedBounds(
      {x: pos.x, y: pos.y, w, h},
      bounds
    );
    return {x: clamped.x, y: clamped.y, w: clamped.w, h: clamped.h};
  }, [anchorRect, defaultHeight, defaultPosition, defaultWidth, panelId, variant]);

  const [rect, setRect] = useState<FloatingPanelRect>(() => computeInitialRect());

  const persistRect = useCallback(
    (next: FloatingPanelRect) => {
      try {
        localStorage.setItem(storageKeyForPanel(panelId), JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    [panelId]
  );

  // Re-clamp on window resize, zoom (visualViewport), orientation change, or reset event
  useEffect(() => {
    const handleReclamp = () => {
      setIsMobile(window.innerWidth < 768);
      setRect((prev) => {
        const bounds = getReservedViewportBounds();
        const actualH = panelRef.current?.offsetHeight || prev.h || defaultHeight;
        const clamped = clampRectToReservedBounds(
          {x: prev.x, y: prev.y, w: prev.w, h: actualH},
          bounds
        );
        return {...prev, x: clamped.x, y: clamped.y, w: clamped.w};
      });
    };

    const handleReset = () => {
      setRect(computeInitialRect());
    };

    window.addEventListener('resize', handleReclamp, {passive: true});
    window.addEventListener('orientationchange', handleReclamp, {passive: true});
    window.visualViewport?.addEventListener('resize', handleReclamp, {
      passive: true,
    });
    window.addEventListener('ff-reset-panel-positions', handleReset);
    return () => {
      window.removeEventListener('resize', handleReclamp);
      window.removeEventListener('orientationchange', handleReclamp);
      window.visualViewport?.removeEventListener('resize', handleReclamp);
      window.removeEventListener('ff-reset-panel-positions', handleReset);
    };
  }, [computeInitialRect, defaultHeight]);

  // Sync non-resizable panels when their dynamic defaultWidth changes (e.g. Laser Customise popover)
  useEffect(() => {
    if (resizable) return;
    setRect((prev) => {
      const bounds = getReservedViewportBounds();
      const targetW = Math.min(defaultWidth, bounds.maxX - bounds.minX);
      if (Math.abs(prev.w - targetW) <= 1) return prev;
      const actualH = panelRef.current?.offsetHeight || prev.h || defaultHeight;
      const clamped = clampRectToReservedBounds(
        {x: prev.x, y: prev.y, w: targetW, h: actualH},
        bounds
      );
      return {...prev, x: clamped.x, y: clamped.y, w: clamped.w};
    });
  }, [defaultWidth, defaultHeight, resizable]);

  // Avoid overlapping selected text if avoidRect is provided (below -> above -> right -> left)
  useEffect(() => {
    if (!open || !avoidRect || isMobile) return;
    setRect((prev) => {
      const actualH = panelRef.current?.offsetHeight || prev.h || defaultHeight;
      const doesOverlap = (rx: number, ry: number) =>
        rx < avoidRect.right + 4 &&
        rx + prev.w > avoidRect.left - 4 &&
        ry < avoidRect.bottom + 4 &&
        ry + actualH > avoidRect.top - 4;
      if (!doesOverlap(prev.x, prev.y)) return prev;
      const bounds = getReservedViewportBounds();
      const candidates = [
        {x: prev.x, y: avoidRect.bottom + 12},
        {x: prev.x, y: avoidRect.top - actualH - 12},
        {x: avoidRect.right + 14, y: prev.y},
        {x: avoidRect.left - prev.w - 14, y: prev.y},
      ];
      for (const cand of candidates) {
        const clamped = clampRectToReservedBounds(
          {x: cand.x, y: cand.y, w: prev.w, h: actualH},
          bounds
        );
        if (!doesOverlap(clamped.x, clamped.y)) {
          return {...prev, x: clamped.x, y: clamped.y};
        }
      }
      const fallback = clampRectToReservedBounds(
        {
          x: prev.x,
          y:
            avoidRect.bottom + 10 + actualH <= bounds.maxY
              ? avoidRect.bottom + 10
              : Math.max(bounds.minY, avoidRect.top - actualH - 10),
          w: prev.w,
          h: actualH,
        },
        bounds
      );
      return {...prev, x: fallback.x, y: fallback.y};
    });
  }, [open, avoidRect, defaultHeight, isMobile]);

  const panelPresence = useAnimatedPresence(open, {
    enterDurationMs: 180,
    exitDurationMs: 130,
  });

  if (!panelPresence.isMounted) return null;

  const startDragMove = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement)?.closest('button, input, select')) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = rect.x;
    const origY = rect.y;
    const actualH = panelRef.current?.offsetHeight || rect.h || defaultHeight;

    const onMove = (ev: PointerEvent) => {
      const bounds = getReservedViewportBounds();
      const clamped = clampRectToReservedBounds(
        {
          x: origX + (ev.clientX - startX),
          y: origY + (ev.clientY - startY),
          w: rect.w,
          h: actualH,
        },
        bounds
      );
      setRect((prev) => {
        const next = {...prev, x: clamped.x, y: clamped.y};
        persistRect(next);
        return next;
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = rect.w;
    const origH = panelRef.current?.offsetHeight || rect.h || defaultHeight;

    const onMove = (ev: PointerEvent) => {
      const bounds = getReservedViewportBounds();
      const nextW = Math.max(
        minWidth,
        Math.min(maxWidth, bounds.maxX - rect.x, origW + (ev.clientX - startX))
      );
      const nextH = Math.max(
        120,
        Math.min(bounds.maxY - rect.y, origH + (ev.clientY - startY))
      );
      setRect((prev) => {
        const next = {...prev, w: nextW, h: nextH, userResizedH: nextH};
        persistRect(next);
        return next;
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && onClose) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
      !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
    ) {
      e.preventDefault();
      const step = e.shiftKey ? 24 : 8;
      const dx =
        e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      const bounds = getReservedViewportBounds();
      const actualH = panelRef.current?.offsetHeight || rect.h || defaultHeight;
      const clamped = clampRectToReservedBounds(
        {x: rect.x + dx, y: rect.y + dy, w: rect.w, h: actualH},
        bounds
      );
      setRect((prev) => {
        const next = {...prev, x: clamped.x, y: clamped.y};
        persistRect(next);
        return next;
      });
    }
  };

  // Phone layout: draggable bottom sheet clamped above the locked mobile bottom bar
  if (isMobile) {
    const bounds = getReservedViewportBounds();
    const maxSheetH = Math.max(180, bounds.maxY - bounds.minY);
    const sheetH = rect.collapsed
      ? 42
      : Math.min(maxSheetH, Math.round(window.innerHeight * sheetHeightRatio));

    return (
      <div
        ref={panelRef}
        data-floating-panel={panelId}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          bottom: `${Math.max(60, window.innerHeight - bounds.maxY)}px`,
          height: `${sheetH}px`,
        }}
        onAnimationEnd={panelPresence.handleAnimationEnd}
        className={`fixed left-1.5 right-1.5 z-[42] rounded-t-2xl border border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col overflow-hidden ${
          rect.translucent
            ? 'bg-white/90 dark:bg-[#151C28]/90 backdrop-blur-md'
            : 'bg-white dark:bg-[#151C28]'
        } ${
          panelPresence.isExiting
            ? 'ff-sheet-exit pointer-events-none'
            : 'ff-sheet-enter'
        } ${className}`}
        role="dialog"
        aria-label={title}
      >
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement)?.closest('button')) return;
            e.preventDefault();
            e.stopPropagation();
            const startY = e.clientY;
            const startRatio = sheetHeightRatio;
            const onMove = (ev: PointerEvent) => {
              const deltaRatio = (startY - ev.clientY) / window.innerHeight;
              setSheetHeightRatio(Math.max(0.24, Math.min(0.78, startRatio + deltaRatio)));
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          }}
          className="h-12 px-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 touch-none select-none cursor-ns-resize shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-[13px] font-semibold truncate">{title}</span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {collapsible && (
              <button
                type="button"
                onClick={() =>
                  setRect((p) => ({...p, collapsed: !p.collapsed}))
                }
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={rect.collapsed ? 'Expand' : 'Collapse'}
              >
                {rect.collapsed ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {!rect.collapsed && (
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 min-h-0">{children}</div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      data-floating-panel={panelId}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.w}px`,
        height: !rect.collapsed && rect.userResizedH ? `${Math.min(rect.userResizedH, Math.max(140, getReservedViewportBounds().maxY - rect.y))}px` : undefined,
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: `${Math.max(140, getReservedViewportBounds().maxY - rect.y)}px`,
      }}
      onAnimationEnd={panelPresence.handleAnimationEnd}
      className={`fixed ${
        rect.pinned ? 'z-[45]' : 'z-[38]'
      } rounded-xl border border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col overflow-hidden focus:outline-none focus:ring-2 focus:ring-[#D93025]/50 ${
        rect.translucent
          ? 'bg-white/82 dark:bg-[#151C28]/82 backdrop-blur-md'
          : 'bg-white dark:bg-[#151C28]'
      } ${
        panelPresence.isExiting
          ? 'ff-modal-exit pointer-events-none'
          : 'ff-modal-enter'
      } ${className}`}
      role="dialog"
      aria-label={title}
    >
      {/* Drag Handle Header */}
      <div
        onPointerDown={startDragMove}
        className="h-9 px-2.5 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC]/90 dark:bg-[#101622]/90 flex items-center justify-between gap-1.5 cursor-move touch-none select-none shrink-0"
        title="Drag to move · Arrow keys when focused · Esc to close"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-[11.5px] font-bold truncate">{title}</span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {headerExtra}
          <button
            type="button"
            onClick={() => {
              const bounds = getReservedViewportBounds();
              const actualH = panelRef.current?.offsetHeight || rect.h || defaultHeight;
              const corners = [
                {x: bounds.maxX - rect.w, y: bounds.minY},
                {x: bounds.maxX - rect.w, y: bounds.maxY - actualH},
                {x: bounds.minX, y: bounds.maxY - actualH},
                {x: bounds.minX, y: bounds.minY},
              ];
              let bestIdx = 0;
              let bestDist = Infinity;
              corners.forEach((c, idx) => {
                const d = Math.hypot(c.x - rect.x, c.y - rect.y);
                if (d < bestDist) {
                  bestDist = d;
                  bestIdx = idx;
                }
              });
              const target = corners[(bestIdx + 1) % corners.length];
              const clamped = clampRectToReservedBounds(
                {x: target.x, y: target.y, w: rect.w, h: actualH},
                bounds
              );
              const next = {...rect, x: clamped.x, y: clamped.y};
              setRect(next);
              persistRect(next);
            }}
            className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
            title="Dock to next corner"
            aria-label="Dock to corner"
          >
            <CornerDownRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = {...rect, translucent: !rect.translucent};
              setRect(next);
              persistRect(next);
            }}
            className={`px-1 py-0.5 rounded text-[9.5px] hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer ${
              rect.translucent ? 'text-[#D93025] font-semibold' : 'text-slate-400'
            }`}
            title="Toggle see-through transparency"
          >
            α
          </button>
          <button
            type="button"
            onClick={() => {
              const next = {...rect, pinned: !rect.pinned};
              setRect(next);
              persistRect(next);
            }}
            className={`p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer ${
              rect.pinned ? 'text-[#D93025]' : 'text-slate-400'
            }`}
            title={rect.pinned ? 'Unpin from top' : 'Pin on top'}
            aria-label="Pin on top"
          >
            {rect.pinned ? (
              <Pin className="w-3 h-3" />
            ) : (
              <PinOff className="w-3 h-3" />
            )}
          </button>
          {collapsible && (
            <button
              type="button"
              onClick={() => {
                const next = {...rect, collapsed: !rect.collapsed};
                setRect(next);
                persistRect(next);
              }}
              className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              title={rect.collapsed ? 'Expand panel' : 'Collapse to slim bar'}
              aria-label={rect.collapsed ? 'Expand panel' : 'Collapse panel'}
            >
              {rect.collapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-red-500/15 hover:text-[#DC2626] text-slate-500 cursor-pointer"
              title="Close (Esc)"
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {!rect.collapsed && (
        <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 relative">
          {children}
          {resizable && (
            <div
              onPointerDown={startResize}
              className="absolute right-0.5 bottom-0.5 w-3.5 h-3.5 cursor-nwse-resize text-slate-400 hover:text-[#D93025] flex items-end justify-end"
              title="Drag corner to resize"
            >
              <svg width="10" height="10" viewBox="0 0 10 10">
                <path
                  d="M9 1L1 9M9 5L5 9"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
