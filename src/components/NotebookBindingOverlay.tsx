import React, {useId} from 'react';
import {
  getBindingCoilPositions,
  getPaperGrainOverlayStyle,
  resolveBindingStyle,
} from '../engines/realNotebookEngine';
import {resolveSpiralPalette} from '../engines/notebookStudioEngine';
import type {
  NotebookBindingStyle,
  NotebookStudioConfig,
} from '../types/document';

interface NotebookBindingOverlayProps {
  bindingStyle?: NotebookBindingStyle;
  legacySpineStyle?: 'stitched' | 'spiral' | 'none';
  paperGrain?: boolean;
  paperGrainOpacity?: number;
  isDark?: boolean;
  /** Number of spiral coils for side/top edges */
  coilCount?: number;
  /** Full Advanced Notebook Customization Studio binding/paper config (optional) */
  studio?: NotebookStudioConfig;
}

/**
 * Non-interactive physical realism overlays for Real Notebook Mode & Studio:
 *  - Procedural matte paper grain & noise overlay (zero network)
 *  - Realistic spiral wire binding (metal, double-loop, plastic, minimal) on any edge (left/right/top/bottom)
 *  - Cover/spine chrome (leather, hardcover, softcover, ring binder, stitched, composition)
 */
export const NotebookBindingOverlay: React.FC<NotebookBindingOverlayProps> = ({
  bindingStyle,
  legacySpineStyle,
  paperGrain = false,
  paperGrainOpacity = 0.11,
  isDark = false,
  coilCount = 14,
  studio,
}) => {
  const uid = useId().replace(/:/g, '');
  const effectiveLegacy = resolveBindingStyle(bindingStyle, legacySpineStyle);

  // Merge studio binding config with legacy defaults
  const hasStudioBinding = Boolean(studio);
  const b = studio?.binding;
  const pos = b?.bindingPosition ?? (effectiveLegacy === 'spiral-top' ? 'top' : 'left');
  const spiralType = hasStudioBinding
    ? b!.spiralType
    : effectiveLegacy === 'spiral-left' || effectiveLegacy === 'spiral-top'
      ? 'metal'
      : 'none';
  const coverStyle = hasStudioBinding
    ? b!.coverStyle
    : effectiveLegacy === 'stitched'
      ? 'stitched'
      : 'none';
  const coverColor = b?.coverColor ?? '#334155';
  const palette = resolveSpiralPalette(
    b?.spiralMaterial ?? 'silver',
    b?.spiralCustomColor ?? '#94A3B8'
  );
  const diameter = Math.max(10, Math.min(30, b?.coilDiameter ?? 18));
  const thickness = Math.max(1.2, Math.min(5, b?.coilThickness ?? 2.4));
  const effectiveCount = Math.max(
    4,
    Math.min(28, hasStudioBinding ? b!.coilCount : coilCount)
  );
  const lengthPct = Math.max(50, Math.min(100, b?.spiralLengthPct ?? 92));
  const edgeOffset = b?.edgeOffset ?? 0;

  const isHorizontal = pos === 'top' || pos === 'bottom';
  const startMarginPct = (100 - lengthPct) / 2;

  const effectiveGrainEnabled = studio
    ? studio.paper.textureIntensity > 0.02 || studio.paper.grain > 0.02 || paperGrain
    : paperGrain;
  const effectiveGrainOpacity = studio
    ? Math.max(
        0.02,
        Math.min(
          0.32,
          (studio.paper.grain * 0.22 + studio.paper.noise * 0.14) *
            (0.4 + studio.paper.textureIntensity)
        )
      )
    : paperGrainOpacity;
  const grainStyle = getPaperGrainOverlayStyle(
    effectiveGrainEnabled,
    effectiveGrainOpacity,
    isDark
  );

  // Compute coil percentage positions evenly within spiralLengthPct
  const coilPositions: number[] = hasStudioBinding
    ? Array.from({length: effectiveCount}, (_, i) => {
        if (effectiveCount === 1) return 50;
        return startMarginPct + (i / (effectiveCount - 1)) * lengthPct;
      })
    : getBindingCoilPositions(isHorizontal ? 'top' : 'left', effectiveCount);

  const holeSize = Math.max(6, Math.round(diameter * 0.48));
  const ringOpacity = b?.spiralMaterial === 'transparent' ? 0.72 : 1;

  // Render single spiral coil SVG
  const renderCoil = (idx: number, pct: number) => {
    const gradId = `ff-sp-${uid}-${idx}`;
    const strokeMain = `url(#${gradId})`;
    const isDouble = spiralType === 'double-loop';
    const isMinimal = spiralType === 'minimal';
    const isPlastic = spiralType === 'plastic';
    const sw = isMinimal ? Math.max(1.1, thickness * 0.65) : isPlastic ? thickness * 1.18 : thickness;

    if (isHorizontal) {
      const w = Math.round(diameter * 0.95);
      const h = Math.round(diameter * 1.45);
      const isBottom = pos === 'bottom';
      const wrapperStyle: React.CSSProperties = {
        left: `${pct}%`,
        transform: `translateX(-50%) ${isBottom ? 'scaleY(-1)' : ''}`,
        ...(isBottom ? {bottom: `${edgeOffset}px`} : {top: `${edgeOffset}px`}),
      };
      return (
        <div
          key={`sh-${idx}`}
          className="absolute flex flex-col items-center"
          style={wrapperStyle}
        >
          {/* Punched hole */}
          <div
            className="rounded-full border shadow-inner"
            style={{
              marginTop: `${Math.round(diameter * 0.56)}px`,
              width: holeSize,
              height: holeSize,
              backgroundColor: isDark ? '#0B0E14' : '#DCE1E8',
              borderColor: isDark ? '#334155' : '#94A3B8',
            }}
          />
          <svg
            width={w}
            height={h}
            viewBox={`0 0 ${w} ${h}`}
            style={{
              top: `${-Math.round(diameter * 0.35)}px`,
              opacity: ringOpacity,
              filter: `drop-shadow(0 1px 1.2px ${palette.shadow})`,
            }}
            className="absolute left-1/2 -translate-x-1/2 overflow-visible"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={palette.lo} />
                <stop offset="46%" stopColor={palette.hi} />
                <stop offset="100%" stopColor={palette.lo} />
              </linearGradient>
            </defs>
            {isDouble ? (
              <>
                <path
                  d={`M ${w * 0.3} 1 C ${w * 0.08} ${h * 0.32}, ${w * 0.08} ${h * 0.7}, ${w * 0.32} ${h * 0.74}`}
                  fill="none"
                  stroke={strokeMain}
                  strokeWidth={sw * 0.85}
                  strokeLinecap="round"
                />
                <path
                  d={`M ${w * 0.68} 1 C ${w * 0.46} ${h * 0.32}, ${w * 0.46} ${h * 0.7}, ${w * 0.7} ${h * 0.74}`}
                  fill="none"
                  stroke={strokeMain}
                  strokeWidth={sw * 0.85}
                  strokeLinecap="round"
                />
              </>
            ) : isMinimal ? (
              <rect
                x={w * 0.42}
                y={0}
                width={Math.max(2, sw * 1.4)}
                height={h * 0.72}
                rx={sw}
                fill={strokeMain}
              />
            ) : (
              <path
                d={`M ${w * 0.32} 1 C ${w * 0.05} ${h * 0.32}, ${w * 0.06} ${h * 0.75}, ${w * 0.44} ${h * 0.79} C ${w * 0.76} ${h * 0.82}, ${w * 0.88} ${h * 0.56}, ${w * 0.76} ${h * 0.25}`}
                fill="none"
                stroke={strokeMain}
                strokeWidth={sw}
                strokeLinecap="round"
              />
            )}
          </svg>
        </div>
      );
    }

    // Left / Right vertical spiral
    const w = Math.round(diameter * 1.45);
    const h = Math.round(diameter * 0.95);
    const isRight = pos === 'right';
    const wrapperStyle: React.CSSProperties = {
      top: `${pct}%`,
      transform: `translateY(-50%) ${isRight ? 'scaleX(-1)' : ''}`,
      ...(isRight ? {right: `${edgeOffset}px`} : {left: `${edgeOffset}px`}),
    };
    return (
      <div
        key={`sv-${idx}`}
        className="absolute flex items-center"
        style={wrapperStyle}
      >
        <div
          className="rounded-full border shadow-inner"
          style={{
            marginLeft: `${Math.round(diameter * 0.56)}px`,
            width: holeSize,
            height: holeSize,
            backgroundColor: isDark ? '#0B0E14' : '#DCE1E8',
            borderColor: isDark ? '#334155' : '#94A3B8',
          }}
        />
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          style={{
            left: `${-Math.round(diameter * 0.35)}px`,
            opacity: ringOpacity,
            filter: `drop-shadow(0 1px 1.3px ${palette.shadow})`,
          }}
          className="absolute top-1/2 -translate-y-1/2 overflow-visible"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.mid} />
              <stop offset="44%" stopColor={palette.hi} />
              <stop offset="100%" stopColor={palette.lo} />
            </linearGradient>
          </defs>
          {isDouble ? (
            <>
              <path
                d={`M 1 ${h * 0.28} C ${w * 0.34} ${h * 0.04}, ${w * 0.7} ${h * 0.06}, ${w * 0.75} ${h * 0.32}`}
                fill="none"
                stroke={strokeMain}
                strokeWidth={sw * 0.85}
                strokeLinecap="round"
              />
              <path
                d={`M 1 ${h * 0.68} C ${w * 0.34} ${h * 0.44}, ${w * 0.7} ${h * 0.46}, ${w * 0.75} ${h * 0.72}`}
                fill="none"
                stroke={strokeMain}
                strokeWidth={sw * 0.85}
                strokeLinecap="round"
              />
            </>
          ) : isMinimal ? (
            <rect
              x={0}
              y={h * 0.4}
              width={w * 0.72}
              height={Math.max(2, sw * 1.4)}
              rx={sw}
              fill={strokeMain}
            />
          ) : (
            <>
              <path
                d={`M 1 ${h * 0.3} C ${w * 0.3} ${h * 0.04}, ${w * 0.72} ${h * 0.05}, ${w * 0.78} ${h * 0.4} C ${w * 0.82} ${h * 0.68}, ${w * 0.56} ${h * 0.82}, ${w * 0.22} ${h * 0.72}`}
                fill="none"
                stroke={strokeMain}
                strokeWidth={sw}
                strokeLinecap="round"
              />
              {!isPlastic && (
                <path
                  d={`M 3 ${h * 0.58} C ${w * 0.34} ${h * 0.88}, ${w * 0.7} ${h * 0.86}, ${w * 0.78} ${h * 0.55}`}
                  fill="none"
                  stroke={palette.lo}
                  strokeWidth={Math.max(1, sw * 0.5)}
                  strokeOpacity="0.4"
                  strokeLinecap="round"
                />
              )}
            </>
          )}
        </svg>
      </div>
    );
  };

  // Edge shadow gradient direction matching binding position
  const shadowGradientStyle: React.CSSProperties =
    pos === 'right'
      ? {background: `linear-gradient(to left, rgba(15,23,42,${isDark ? 0.48 : 0.14}), transparent)`}
      : pos === 'top'
        ? {background: `linear-gradient(to bottom, rgba(15,23,42,${isDark ? 0.48 : 0.14}), transparent)`}
        : pos === 'bottom'
          ? {background: `linear-gradient(to top, rgba(15,23,42,${isDark ? 0.48 : 0.14}), transparent)`}
          : {background: `linear-gradient(to right, rgba(15,23,42,${isDark ? 0.48 : 0.14}), transparent)`};

  return (
    <>
      {/* Subtle Paper Grain / Fiber Texture */}
      {grainStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit]"
          style={grainStyle}
        />
      )}

      {/* Cover / Spine Binding Style */}
      {coverStyle === 'stitched' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-[2] select-none ${
            pos === 'right'
              ? 'top-0 bottom-0 right-0 w-6'
              : pos === 'top'
                ? 'top-0 left-0 right-0 h-6'
                : pos === 'bottom'
                  ? 'bottom-0 left-0 right-0 h-6'
                  : 'top-0 bottom-0 left-0 w-6'
          }`}
        >
          <div className="absolute inset-0" style={shadowGradientStyle} />
          <div
            className={`absolute ${
              isHorizontal
                ? `left-3 right-3 ${pos === 'bottom' ? 'bottom-2.5 border-b' : 'top-2.5 border-t'} h-px border-dashed`
                : `top-3 bottom-3 ${pos === 'right' ? 'right-2.5 border-r' : 'left-2.5 border-l'} w-px border-dashed`
            }`}
            style={{
              borderColor: isDark ? 'rgba(203,213,225,0.34)' : 'rgba(71,85,105,0.42)',
            }}
          />
        </div>
      )}

      {(coverStyle === 'leather' || coverStyle === 'hardcover' || coverStyle === 'softcover' || coverStyle === 'composition') && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] select-none overflow-hidden rounded-[inherit]"
        >
          {/* Spine tape / strip */}
          <div
            style={{
              backgroundColor: coverColor,
              opacity: coverStyle === 'softcover' ? 0.55 : coverStyle === 'composition' ? 0.92 : 0.88,
              ...(isHorizontal
                ? {
                    height: coverStyle === 'leather' ? 16 : coverStyle === 'composition' ? 18 : 11,
                    left: 0,
                    right: 0,
                    ...(pos === 'bottom' ? {bottom: 0} : {top: 0}),
                  }
                : {
                    width: coverStyle === 'leather' ? 16 : coverStyle === 'composition' ? 18 : 11,
                    top: 0,
                    bottom: 0,
                    ...(pos === 'right' ? {right: 0} : {left: 0}),
                  }),
            }}
            className="absolute"
          >
            {coverStyle === 'leather' && (
              <div
                className={`absolute ${
                  isHorizontal
                    ? 'left-2 right-2 top-1/2 -translate-y-1/2 border-t border-dashed'
                    : 'top-2 bottom-2 left-1/2 -translate-x-1/2 border-l border-dashed'
                }`}
                style={{borderColor: 'rgba(255,248,230,0.48)'}}
              />
            )}
            {coverStyle === 'composition' && (
              <div
                className="absolute inset-0 opacity-30"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 20% 20%, #fff 1px, transparent 1.5px), radial-gradient(circle at 75% 55%, #fff 1px, transparent 1.8px), radial-gradient(circle at 40% 80%, #fff 1.2px, transparent 2px)',
                  backgroundSize: '18px 18px',
                }}
              />
            )}
          </div>
          {/* Soft book-gutter crease */}
          <div
            className="absolute"
            style={{
              ...shadowGradientStyle,
              ...(isHorizontal
                ? {height: 22, left: 0, right: 0, ...(pos === 'bottom' ? {bottom: 10} : {top: 10})}
                : {width: 24, top: 0, bottom: 0, ...(pos === 'right' ? {right: 10} : {left: 10})}),
            }}
          />
        </div>
      )}

      {coverStyle === 'ring-binder' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-[3] select-none ${
            pos === 'right'
              ? 'top-0 bottom-0 right-0 w-9'
              : 'top-0 bottom-0 left-0 w-9'
          }`}
        >
          <div className="absolute inset-0" style={shadowGradientStyle} />
          {[14, 30, 46, 54, 70, 86].map((pct) => (
            <div
              key={`rb-${pct}`}
              className="absolute flex items-center"
              style={{
                top: `${pct}%`,
                transform: `translateY(-50%) ${pos === 'right' ? 'scaleX(-1)' : ''}`,
                [pos === 'right' ? 'right' : 'left']: 0,
              }}
            >
              <div
                className="ml-4 h-3 w-3 rounded-full border shadow-inner"
                style={{
                  backgroundColor: isDark ? '#0B0E14' : '#DCE1E8',
                  borderColor: isDark ? '#475569' : '#94A3B8',
                }}
              />
              <div
                className="absolute -left-2 top-1/2 -translate-y-1/2 h-3.5 w-7 rounded-full border-[3px] shadow-sm"
                style={{
                  borderColor: palette.mid,
                  background: `linear-gradient(180deg, ${palette.hi}33, transparent)`,
                }}
              />
            </div>
          ))}
        </div>
      )}

      {/* Spiral Coils (left / right / top / bottom) */}
      {spiralType !== 'none' && (
        <div
          aria-hidden="true"
          data-notebook-spiral={`${spiralType}-${pos}`}
          className={`pointer-events-none absolute z-[3] select-none ${
            pos === 'left'
              ? 'top-0 bottom-0 left-0 w-8'
              : pos === 'right'
                ? 'top-0 bottom-0 right-0 w-8'
                : pos === 'top'
                  ? 'top-0 left-0 right-0 h-8'
                  : 'bottom-0 left-0 right-0 h-8'
          }`}
        >
          <div className="absolute inset-0" style={shadowGradientStyle} />
          {coilPositions.map((pct, i) => renderCoil(i, pct))}
        </div>
      )}
    </>
  );
};
