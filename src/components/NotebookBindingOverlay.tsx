import React from 'react';
import {
  getBindingCoilPositions,
  getPaperGrainOverlayStyle,
  resolveBindingStyle,
} from '../engines/realNotebookEngine';
import type {NotebookBindingStyle} from '../types/document';

interface NotebookBindingOverlayProps {
  bindingStyle?: NotebookBindingStyle;
  legacySpineStyle?: 'stitched' | 'spiral' | 'none';
  paperGrain?: boolean;
  paperGrainOpacity?: number;
  isDark?: boolean;
  /** Number of spiral coils for side/top edges */
  coilCount?: number;
}

/**
 * Non-interactive physical realism overlays for Real Notebook Mode:
 *  - Procedural matte paper grain overlay (zero network)
 *  - Realistic metallic Spiral Wire Binding (left or top edge)
 *  - Subtle Stitched Spine crease
 */
export const NotebookBindingOverlay: React.FC<NotebookBindingOverlayProps> = ({
  bindingStyle,
  legacySpineStyle,
  paperGrain = false,
  paperGrainOpacity = 0.11,
  isDark = false,
  coilCount = 14,
}) => {
  const effectiveBinding = resolveBindingStyle(bindingStyle, legacySpineStyle);
  const grainStyle = getPaperGrainOverlayStyle(paperGrain, paperGrainOpacity, isDark);
  const coilPositions = getBindingCoilPositions(
    effectiveBinding === 'spiral-top' ? 'top' : 'left',
    coilCount
  );

  return (
    <>
      {grainStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit]"
          style={grainStyle}
        />
      )}

      {effectiveBinding === 'spiral-left' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-0 z-[3] w-7 select-none"
        >
          <div
            className="absolute top-0 bottom-0 left-0 w-3"
            style={{
              background: isDark
                ? 'linear-gradient(to right, rgba(0,0,0,0.45), transparent)'
                : 'linear-gradient(to right, rgba(15,23,42,0.12), transparent)',
            }}
          />
          {coilPositions.map((pct, i) => (
            <div
              key={`sl-${i}`}
              className="absolute left-0 flex items-center"
              style={{top: `${pct}%`, transform: 'translateY(-50%)'}}
            >
              {/* Punched hole */}
              <div
                className="ml-2.5 h-2.5 w-2.5 rounded-full border shadow-inner"
                style={{
                  backgroundColor: isDark ? '#0B0E14' : '#DCE1E8',
                  borderColor: isDark ? '#334155' : '#94A3B8',
                }}
              />
              {/* Metallic wire loop */}
              <svg
                width="26"
                height="16"
                viewBox="0 0 26 16"
                className="absolute -left-2 top-1/2 -translate-y-1/2 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
              >
                <defs>
                  <linearGradient id={`ff-coil-l-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={isDark ? '#CBD5E1' : '#94A3B8'} />
                    <stop offset="45%" stopColor={isDark ? '#F8FAFC' : '#E2E8F0'} />
                    <stop offset="100%" stopColor={isDark ? '#475569' : '#475569'} />
                  </linearGradient>
                </defs>
                <path
                  d="M 1 5 C 7 1, 18 1, 21 6 C 22 9, 17 12, 8 11"
                  fill="none"
                  stroke={`url(#ff-coil-l-${i})`}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
                <path
                  d="M 2 9 C 8 14, 18 14, 21 9"
                  fill="none"
                  stroke={isDark ? '#1E293B' : '#334155'}
                  strokeWidth="1.4"
                  strokeOpacity="0.45"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          ))}
        </div>
      )}

      {effectiveBinding === 'spiral-top' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 left-0 z-[3] h-7 select-none"
        >
          <div
            className="absolute top-0 right-0 left-0 h-3"
            style={{
              background: isDark
                ? 'linear-gradient(to bottom, rgba(0,0,0,0.45), transparent)'
                : 'linear-gradient(to bottom, rgba(15,23,42,0.12), transparent)',
            }}
          />
          {coilPositions.map((pct, i) => (
            <div
              key={`st-${i}`}
              className="absolute top-0 flex flex-col items-center"
              style={{left: `${pct}%`, transform: 'translateX(-50%)'}}
            >
              <div
                className="mt-2.5 h-2.5 w-2.5 rounded-full border shadow-inner"
                style={{
                  backgroundColor: isDark ? '#0B0E14' : '#DCE1E8',
                  borderColor: isDark ? '#334155' : '#94A3B8',
                }}
              />
              <svg
                width="16"
                height="24"
                viewBox="0 0 16 24"
                className="absolute -top-2 left-1/2 -translate-x-1/2 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
              >
                <defs>
                  <linearGradient id={`ff-coil-t-${i}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={isDark ? '#94A3B8' : '#64748B'} />
                    <stop offset="48%" stopColor={isDark ? '#F8FAFC' : '#E2E8F0'} />
                    <stop offset="100%" stopColor={isDark ? '#334155' : '#475569'} />
                  </linearGradient>
                </defs>
                <path
                  d="M 5 1 C 1 7, 1 17, 6 20 C 9 21, 12 16, 11 8"
                  fill="none"
                  stroke={`url(#ff-coil-t-${i})`}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          ))}
        </div>
      )}

      {effectiveBinding === 'stitched' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-0 z-[2] w-6 select-none"
        >
          <div
            className="absolute top-0 bottom-0 left-0 w-5"
            style={{
              background: isDark
                ? 'linear-gradient(to right, rgba(0,0,0,0.52), rgba(0,0,0,0.16) 55%, transparent)'
                : 'linear-gradient(to right, rgba(15,23,42,0.14), rgba(15,23,42,0.04) 55%, transparent)',
            }}
          />
          <div
            className="absolute top-3 bottom-3 left-2.5 w-px border-l border-dashed"
            style={{
              borderColor: isDark ? 'rgba(203,213,225,0.28)' : 'rgba(71,85,105,0.36)',
            }}
          />
        </div>
      )}
    </>
  );
};
