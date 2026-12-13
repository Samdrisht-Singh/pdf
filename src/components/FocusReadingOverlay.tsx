import React, {useEffect, useRef, useState} from 'react';
import type {FocusOverlayMode} from '../engines/focusToolsEngine';

interface FocusReadingOverlayProps {
  mode: FocusOverlayMode;
  bandHeightPx: number;
  dimOpacity: number;
  followLaserAndTouch: boolean;
  sprintDimActive: boolean;
  warmTintOpacity: number;
  dailyPagesRead: number;
  dailyPageGoal: number;
  showGoalBar: boolean;
}

/**
 * Calm, non-blocking reading overlays rendered over the reader viewport:
 * - Reading Ruler / Spotlight following mouse, touch, or Laser pointer Y
 * - Optional Sprint edge dimming
 * - Optional Scheduled Warm Tint filter
 * - Quiet Daily Reading Goal ink bar (zero streaks, zero pressure)
 */
export const FocusReadingOverlay: React.FC<FocusReadingOverlayProps> = ({
  mode,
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
  const [bandCenterY, setBandCenterY] = useState(240);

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

    const onPointerMove = (e: PointerEvent) => {
      updateFromClientY(e.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        updateFromClientY(e.touches[0].clientY);
      }
    };

    window.addEventListener('pointermove', onPointerMove, {passive: true});
    window.addEventListener('touchmove', onTouchMove, {passive: true});
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, [mode, followLaserAndTouch, bandHeightPx]);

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
          className="absolute inset-x-0 border-y border-[#D93025]/45 bg-[#FEF08A]/18 dark:bg-amber-300/10 transition-[top] duration-75"
        />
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
            className="absolute top-0 inset-x-0 transition-[height] duration-75"
          />
          <div
            style={{
              top: `${topH}px`,
              height: `${bandHeightPx}px`,
            }}
            className="absolute inset-x-0 border-y border-white/25"
          />
          <div
            style={{
              top: `${topH + bandHeightPx}px`,
              backgroundColor: `rgba(10, 14, 22, ${dimOpacity})`,
            }}
            className="absolute bottom-0 inset-x-0 transition-[top] duration-75"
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
