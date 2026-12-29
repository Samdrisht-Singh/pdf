import React, {useEffect, useRef, useState} from 'react';
import type {FocusOverlayMode, FocusRulerTint} from '../engines/focusToolsEngine';

interface FocusReadingOverlayProps {
  mode: FocusOverlayMode;
  rulerTint?: FocusRulerTint;
  bandHeightPx: number;
  dimOpacity: number;
  followLaserAndTouch: boolean;
  sprintDimActive: boolean;
  warmTintOpacity: number;
  dailyPagesRead: number;
  dailyPageGoal: number;
  showGoalBar: boolean;
}

const RULER_TINT_CLASSES: Record<FocusRulerTint, string> = {
  amber:
    'border-y border-[#D97706]/55 bg-[#FEF08A]/22 dark:border-amber-400/50 dark:bg-amber-300/12',
  teal:
    'border-y border-[#0F766E]/55 bg-[#99F6E4]/22 dark:border-teal-400/50 dark:bg-teal-300/12',
  slate:
    'border-y border-slate-500/50 bg-slate-200/20 dark:border-slate-300/40 dark:bg-white/8',
};

/**
 * Calm, non-blocking reading overlays rendered over the reader viewport:
 * - Reading Ruler / Spotlight following mouse, touch, tap, or Laser pointer Y
 * - Keyboard ArrowUp/ArrowDown nudging and direct grip drag when unlocked/locked
 * - Optional Sprint edge dimming
 * - Optional Scheduled Warm Tint filter
 * - Quiet Daily Reading Goal ink bar
 */
export const FocusReadingOverlay: React.FC<FocusReadingOverlayProps> = ({
  mode,
  rulerTint = 'amber',
  bandHeightPx,
  dimOpacity,
  followLaserAndTouch,
  sprintDimActive,
  warmTintOpacity,
  dailyPagesRead,
  dailyPageGoal,
  showGoalBar,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [bandCenterY, setBandCenterY] = useState(220);
  const draggingRef = useRef(false);

  // Clamp band nicely inside container when mode turns on or bandHeight changes
  useEffect(() => {
    if (mode === 'off') return;
    const el = containerRef.current;
    if (!el) return;
    const h = el.getBoundingClientRect().height;
    if (h > bandHeightPx) {
      setBandCenterY((prev) =>
        Math.max(bandHeightPx / 2, Math.min(h - bandHeightPx / 2, prev || h * 0.35))
      );
    }
  }, [mode, bandHeightPx]);

  useEffect(() => {
    if (mode === 'off' || !followLaserAndTouch) return;
    const updateFromClientY = (clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (clientY < rect.top || clientY > rect.bottom) return;
      const localY = Math.max(
        bandHeightPx / 2,
        Math.min(rect.height - bandHeightPx / 2, clientY - rect.top)
      );
      setBandCenterY(localY);
    };

    const onPointer = (e: PointerEvent) => {
      updateFromClientY(e.clientY);
    };
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        updateFromClientY(e.touches[0].clientY);
      }
    };

    window.addEventListener('pointermove', onPointer, {passive: true});
    window.addEventListener('pointerdown', onPointer, {passive: true});
    window.addEventListener('touchstart', onTouch, {passive: true});
    window.addEventListener('touchmove', onTouch, {passive: true});
    return () => {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('touchmove', onTouch);
    };
  }, [mode, followLaserAndTouch, bandHeightPx]);

  // Allow Alt+Up / Alt+Down nudging of the Reading Ruler / Spotlight at any time
  useEffect(() => {
    if (mode === 'off') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      const step = e.shiftKey ? 40 : 18;
      const el = containerRef.current;
      const h = el ? el.getBoundingClientRect().height : 800;
      setBandCenterY((prev) =>
        Math.max(
          bandHeightPx / 2,
          Math.min(Math.max(bandHeightPx / 2, h - bandHeightPx / 2), prev + (e.key === 'ArrowDown' ? step : -step))
        )
      );
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, bandHeightPx]);

  const handleGripPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handleGripPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const localY = Math.max(
      bandHeightPx / 2,
      Math.min(rect.height - bandHeightPx / 2, e.clientY - rect.top)
    );
    setBandCenterY(localY);
  };

  const handleGripPointerUp = () => {
    draggingRef.current = false;
  };

  const half = bandHeightPx / 2;
  const topH = Math.max(0, bandCenterY - half);
  const goalPct =
    dailyPageGoal > 0
      ? Math.min(100, Math.round((dailyPagesRead / dailyPageGoal) * 100))
      : 0;

  return (
    <div
      ref={containerRef}
      data-focus-reading-overlay="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      aria-hidden="true"
    >
      {/* Reading Ruler */}
      {mode === 'ruler' && (
        <div
          data-reading-ruler="true"
          style={{
            top: `${topH}px`,
            height: `${bandHeightPx}px`,
          }}
          className={`absolute inset-x-0 ${RULER_TINT_CLASSES[rulerTint]} shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]`}
        >
          {!followLaserAndTouch && (
            <div
              onPointerDown={handleGripPointerDown}
              onPointerMove={handleGripPointerMove}
              onPointerUp={handleGripPointerUp}
              onPointerCancel={handleGripPointerUp}
              title="Drag to move reading ruler"
              className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 h-6 px-2 rounded-full bg-slate-900/75 text-white text-[10px] font-medium flex items-center cursor-ns-resize select-none shadow"
            >
              Drag
            </div>
          )}
        </div>
      )}

      {/* Spotlight (dims everything except the active reading line band) */}
      {mode === 'spotlight' && (
        <>
          <div
            data-reading-spotlight="true"
            style={{
              height: `${topH}px`,
              backgroundColor: `rgba(10, 14, 22, ${dimOpacity})`,
            }}
            className="absolute top-0 inset-x-0"
          />
          <div
            style={{
              top: `${topH}px`,
              height: `${bandHeightPx}px`,
            }}
            className="absolute inset-x-0 border-y border-white/30"
          >
            {!followLaserAndTouch && (
              <div
                onPointerDown={handleGripPointerDown}
                onPointerMove={handleGripPointerMove}
                onPointerUp={handleGripPointerUp}
                onPointerCancel={handleGripPointerUp}
                title="Drag to move spotlight"
                className="pointer-events-auto absolute right-3 top-1/2 -translate-y-1/2 h-6 px-2 rounded-full bg-slate-900/80 text-white text-[10px] font-medium flex items-center cursor-ns-resize select-none shadow"
              >
                Drag
              </div>
            )}
          </div>
          <div
            style={{
              top: `${topH + bandHeightPx}px`,
              backgroundColor: `rgba(10, 14, 22, ${dimOpacity})`,
            }}
            className="absolute bottom-0 inset-x-0"
          />
        </>
      )}

      {/* Optional calm Sprint edge dimming */}
      {sprintDimActive && (
        <div
          data-sprint-dimming="true"
          style={{
            boxShadow: 'inset 0 0 96px rgba(10, 14, 22, 0.34)',
          }}
          className="absolute inset-0"
        />
      )}

      {/* Optional Warm Tint (scheduled or manual) */}
      {warmTintOpacity > 0.01 && (
        <div
          data-warm-tint-overlay="true"
          style={{
            backgroundColor: `rgba(255, 178, 72, ${warmTintOpacity})`,
            mixBlendMode: 'multiply',
          }}
          className="absolute inset-0"
        />
      )}

      {/* Quiet Daily Reading Goal Ink Bar */}
      {showGoalBar && dailyPagesRead > 0 && (
        <div
          data-daily-goal-ink-bar="true"
          className="absolute top-0 inset-x-0 h-[3px] bg-slate-200/50 dark:bg-slate-800/50"
          title={`Daily reading goal: ${dailyPagesRead} / ${dailyPageGoal} pages`}
        >
          <div
            style={{width: `${goalPct}%`}}
            className="h-full bg-[#141B29]/75 dark:bg-amber-400/80 transition-all duration-500"
          />
        </div>
      )}
    </div>
  );
};
