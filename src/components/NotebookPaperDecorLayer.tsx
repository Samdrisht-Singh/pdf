import {EyeOff, RotateCcw, RotateCw, Trash2} from 'lucide-react';
import React, {useRef, useState} from 'react';
import {
  RIBBON_STYLES,
  STATIONERY_ELEMENT_GROUPS,
} from '../engines/notebookStudioEngine';
import type {
  NotebookCustomTheme,
  NotebookStudioConfig,
  StudioDecorationItem,
  StudioHeadingStyle,
} from '../types/document';

const ALL_SYMBOLS = new Map(
  STATIONERY_ELEMENT_GROUPS.flatMap((g) => g.items.map((it) => [it.id, it]))
);

function hexToRgbaSafe(hex: string, alpha: number): string {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#3B82F6';
  const n = parseInt(clean.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0.02, Math.min(1, alpha))})`;
}

function headingFrameClass(variant: string): string {
  switch (variant as StudioHeadingStyle) {
    case 'cloud':
      return 'rounded-[28px] border-2 border-dashed shadow-xs';
    case 'rounded':
      return 'rounded-xl border-2';
    case 'double-line':
      return 'rounded-md border-[3px] border-double';
    case 'wavy':
      return 'rounded-lg border-2 border-dotted';
    case 'ribbon':
      return 'rounded-sm border-y-2 border-x-0 shadow-xs';
    case 'floral':
      return 'rounded-2xl border-2 border-dotted';
    case 'dashed':
      return 'rounded-md border-2 border-dashed';
    case 'dotted':
      return 'rounded-md border-2 border-dotted';
    case 'label':
      return 'rounded-[3px] border border-solid shadow-xs';
    case 'vintage':
      return 'rounded-none border-[3px] border-double shadow-xs';
    case 'speech':
      return 'rounded-2xl rounded-bl-sm border-2';
    case 'hand-drawn':
      return 'rounded-[14px_6px_16px_8px] border-2';
    default:
      return 'rounded-lg border';
  }
}

function ribbonClipPath(style: NotebookStudioConfig['ribbon']['style']): string {
  switch (style) {
    case 'double-ended':
    case 'classic':
      return 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)';
    case 'wavy':
      return 'polygon(0 0, 100% 0, 100% 90%, 75% 100%, 50% 88%, 25% 100%, 0 90%)';
    case 'folded':
      return 'polygon(0 0, 100% 0, 100% 84%, 50% 100%, 0 84%)';
    default:
      return 'polygon(0 0, 100% 0, 100% 100%, 0 100%)';
  }
}

/**
 * Live Lines & Layout overlay for Page view (PdfPageCanvas) so ruled/wide/narrow/single/
 * graph (X/Y)/dot/bullet/Cornell/music presets and sliders visibly update in real time.
 */
export const StudioLayoutLinesOverlay: React.FC<{
  theme: NotebookCustomTheme;
  studio: NotebookStudioConfig;
}> = ({theme, studio}) => {
  const preset = studio.layout.preset;
  if (preset === 'blank' || preset === 'music') {
    if (!theme.showMarginLine) return null;
  }

  const lineThick = Math.max(0.5, studio.layout.lineThickness);
  const lineAlpha = Math.max(0.08, Math.min(0.92, studio.layout.lineOpacity));
  const lineColor = hexToRgbaSafe(theme.lineColor, lineAlpha);
  const lineColorV = hexToRgbaSafe(theme.lineColor, lineAlpha * 0.78);
  const marginColor = hexToRgbaSafe(theme.marginColor, 0.58);
  const unit = Math.max(16, theme.lineHeight || 24);

  let patternStyle: React.CSSProperties | undefined;
  if (preset === 'graph' || theme.paperStyle === 'grid') {
    const gx = Math.max(12, studio.layout.gridSizeX);
    const gy = Math.max(12, studio.layout.gridSizeY);
    patternStyle = {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${gy - lineThick}px, ${lineColor} ${gy - lineThick}px, ${lineColor} ${gy}px), repeating-linear-gradient(to right, transparent 0px, transparent ${gx - lineThick}px, ${lineColorV} ${gx - lineThick}px, ${lineColorV} ${gx}px)`,
      backgroundSize: `${gx}px ${gy}px`,
    };
  } else if (
    preset === 'dot' ||
    preset === 'bullet' ||
    theme.paperStyle === 'dotted'
  ) {
    const ds = Math.max(12, studio.layout.dotSpacing);
    const dr = Math.max(0.6, studio.layout.dotSize * 0.55);
    patternStyle = {
      backgroundImage: `radial-gradient(circle at 50% 50%, ${lineColor} ${dr}px, transparent ${dr + 0.35}px)`,
      backgroundSize: `${ds}px ${ds}px`,
    };
  } else if (preset !== 'blank' && preset !== 'music') {
    patternStyle = {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${unit - lineThick}px, ${lineColor} ${unit - lineThick}px, ${lineColor} ${unit}px)`,
      backgroundSize: `100% ${unit}px`,
    };
  }

  return (
    <div
      aria-hidden="true"
      data-studio-lines-overlay={preset}
      className="pointer-events-none absolute inset-0 z-[2] overflow-hidden"
      style={{mixBlendMode: 'multiply'}}
    >
      {patternStyle && <div className="absolute inset-x-0 top-10 bottom-0" style={patternStyle} />}
      {preset === 'cornell' && (
        <>
          <div
            className="absolute inset-x-0 top-[9%] border-b-2"
            style={{borderColor: marginColor}}
          />
          <div
            className="absolute top-[9%] bottom-[16%] left-[28%] border-l-2"
            style={{borderColor: marginColor}}
          />
          <div
            className="absolute inset-x-0 bottom-[16%] border-t-2"
            style={{borderColor: marginColor}}
          />
        </>
      )}
      {theme.showMarginLine && preset !== 'cornell' && (
        <div
          className="absolute inset-y-0"
          style={{
            left: `${Math.max(4, Math.min(30, studio.layout.marginLinePositionPct))}%`,
            width: '4px',
            borderLeft: `1px solid ${marginColor}`,
            borderRight: `1px solid ${marginColor}`,
          }}
        />
      )}
    </div>
  );
};

/**
 * Passive background chrome (music staves, full-page border, corner ornaments)
 * rendered strictly BELOW text and ink so it never blocks writing or selection.
 */
export const NotebookPaperDecorBackdrop: React.FC<{
  studio?: NotebookStudioConfig;
  bindingClearance?: {left: number; right: number; top: number; bottom: number};
}> = ({studio, bindingClearance}) => {
  const border = studio?.border;
  const isMusic = studio?.layout.preset === 'music';
  const clearTop = Math.max(0, bindingClearance?.top ?? 0);
  const clearRight = Math.max(0, bindingClearance?.right ?? 0);
  const clearBottom = Math.max(0, bindingClearance?.bottom ?? 0);
  const clearLeft = Math.max(0, bindingClearance?.left ?? 0);

  if (!isMusic && (!border || (border.style === 'none' && border.cornerOrnament === 'none'))) {
    return null;
  }

  const borderTop = (border?.spacing ?? 14) + clearTop;
  const borderRight = (border?.spacing ?? 14) + clearRight;
  const borderBottom = (border?.spacing ?? 14) + clearBottom;
  const borderLeft = (border?.spacing ?? 14) + clearLeft;

  return (
    <div
      aria-hidden="true"
      data-notebook-studio-backdrop="true"
      className="pointer-events-none absolute inset-0 z-[2] overflow-hidden rounded-[inherit]"
    >
      {/* Music Manuscript 5-Line Staves Background */}
      {isMusic && (
        <div
          className="pointer-events-none absolute flex flex-col justify-between opacity-75"
          style={{
            top: `${Math.max(56, borderTop + 28)}px`,
            bottom: `${Math.max(40, borderBottom + 20)}px`,
            left: `${Math.max(32, borderLeft + 18)}px`,
            right: `${Math.max(32, borderRight + 18)}px`,
          }}
        >
          {Array.from({length: 8}).map((_, idx) => (
            <div key={`staff-${idx}`} className="flex flex-col gap-[6px]">
              {Array.from({length: 5}).map((__, l) => (
                <div
                  key={l}
                  style={{
                    height: `${Math.max(0.7, studio?.layout.lineThickness ?? 1)}px`,
                    backgroundColor: studio?.border.color || '#334155',
                    opacity: Math.max(0.18, studio?.layout.lineOpacity ?? 0.35),
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Full-Page Decorative Border (respects spiral/binding clearance) */}
      {border && border.style !== 'none' && (
        <div
          data-notebook-decor-border="true"
          style={{
            top: `${borderTop}px`,
            right: `${borderRight}px`,
            bottom: `${borderBottom}px`,
            left: `${borderLeft}px`,
            borderColor: border.color,
            borderWidth:
              border.style === 'double' || border.style === 'vintage'
                ? `${Math.max(3, border.thickness * 2)}px`
                : `${border.thickness}px`,
            borderStyle:
              border.style === 'double' || border.style === 'vintage'
                ? 'double'
                : border.style === 'dotted' || border.style === 'floral'
                  ? 'dotted'
                  : border.style === 'wavy' || border.style === 'hand-drawn'
                    ? 'dashed'
                    : 'solid',
            borderRadius:
              border.style === 'hand-drawn'
                ? '14px 8px 16px 10px'
                : border.style === 'floral'
                  ? '18px'
                  : border.style === 'geometric'
                    ? '0px'
                    : '4px',
            opacity: border.opacity,
          }}
          className="pointer-events-none absolute"
        />
      )}

      {/* Corner Ornaments (respect spiral/binding clearance) */}
      {border && border.cornerOrnament !== 'none' && (
        <>
          {(
            [
              {
                cls: '',
                pos: {
                  top: `${Math.max(2, borderTop - 4)}px`,
                  left: `${Math.max(2, borderLeft - 4)}px`,
                },
              },
              {
                cls: '-scale-x-100',
                pos: {
                  top: `${Math.max(2, borderTop - 4)}px`,
                  right: `${Math.max(2, borderRight - 4)}px`,
                },
              },
              {
                cls: '-scale-y-100',
                pos: {
                  bottom: `${Math.max(2, borderBottom - 4)}px`,
                  left: `${Math.max(2, borderLeft - 4)}px`,
                },
              },
              {
                cls: '-scale-x-100 -scale-y-100',
                pos: {
                  bottom: `${Math.max(2, borderBottom - 4)}px`,
                  right: `${Math.max(2, borderRight - 4)}px`,
                },
              },
            ] as const
          ).map(({cls, pos}, i) => (
            <svg
              key={`cn-${i}`}
              width="34"
              height="34"
              viewBox="0 0 34 34"
              style={{
                color: border.color,
                opacity: border.opacity,
                ...pos,
              }}
              className={`pointer-events-none absolute ${cls}`}
            >
              {border.cornerOrnament === 'floral' ? (
                <path
                  d="M4 30 C4 14, 14 4, 30 4 M8 14 C12 10, 14 10, 16 14 C12 18, 10 18, 8 14 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={Math.max(1.2, border.thickness)}
                  strokeLinecap="round"
                />
              ) : border.cornerOrnament === 'vintage' ? (
                <path
                  d="M3 28 L3 3 L28 3 M7 22 L7 7 L22 7 M3 10 Q10 10 10 3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={Math.max(1.1, border.thickness)}
                />
              ) : border.cornerOrnament === 'geometric' ? (
                <path
                  d="M4 26 L4 4 L26 4 M4 14 L14 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={Math.max(1.3, border.thickness)}
                />
              ) : border.cornerOrnament === 'hand-drawn' ? (
                <path
                  d="M4 28 Q3 12 6 5 Q14 3 28 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={Math.max(1.2, border.thickness)}
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M4 22 L4 4 L22 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={Math.max(1.2, border.thickness)}
                />
              )}
            </svg>
          ))}
        </>
      )}
    </div>
  );
};

interface NotebookPaperDecorLayerProps {
  studio?: NotebookStudioConfig;
  pageNumber: number;
  decorations: StudioDecorationItem[];
  drawMode?: boolean;
  /** Render passive backdrop (borders, corners, music staves) together with interactive elements */
  includeBackdrop?: boolean;
  onUpdateDecoration: (id: string, patch: Partial<StudioDecorationItem>) => void;
  onDeleteDecoration: (id: string) => void;
  onPatchRibbon?: (patch: Partial<NotebookStudioConfig['ribbon']>) => void;
}

/**
 * Interactive Studio overlay sitting at z-[35] above writing & annotation layers
 * when NOT in draw mode (switches cleanly to pointer-events-none in drawMode so
 * stylus handwriting is never blocked):
 *  - Draggable, resizable, editable Bookmark Ribbon
 *  - Draggable, resizable, rotatable, recolorable, editable Stickers, Heading Frames,
 *    Washi Tape, Paper Clips, Push Pins, Page Tabs, Sticky Notes & Memo Cards
 */
export const NotebookPaperDecorLayer: React.FC<NotebookPaperDecorLayerProps> = ({
  studio,
  pageNumber,
  decorations,
  drawMode = false,
  includeBackdrop = false,
  onUpdateDecoration,
  onDeleteDecoration,
  onPatchRibbon,
}) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ribbonSelected, setRibbonSelected] = useState(false);

  const dragRef = useRef<{
    target: 'item' | 'ribbon';
    id?: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
    origW: number;
    origH: number;
  } | null>(null);

  const pageItems = decorations.filter((d) => d.pageNumber === pageNumber);
  const ribbon = studio?.ribbon;
  const ribbonWidth =
    ribbon?.widthPx ??
    (ribbon?.style === 'title' ? 88 : ribbon?.style === 'minimal' ? 16 : 28);
  const ribbonTopPct = ribbon?.topPct ?? 0;

  const handlePointerDownItem = (
    e: React.PointerEvent,
    item: StudioDecorationItem,
    mode: 'move' | 'resize'
  ) => {
    if (drawMode) return;
    e.stopPropagation();
    setRibbonSelected(false);
    setSelectedId(item.id);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      target: 'item',
      id: item.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origXPct: item.xPct,
      origYPct: item.yPct,
      origW: item.widthPx,
      origH: item.kind === 'sticker' ? item.widthPx : item.heightPx,
    };
  };

  const handlePointerDownRibbon = (
    e: React.PointerEvent,
    mode: 'move' | 'resize'
  ) => {
    if (drawMode || !ribbon || !onPatchRibbon) return;
    e.stopPropagation();
    setSelectedId(null);
    setRibbonSelected(true);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      target: 'ribbon',
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origXPct: ribbon.positionPct,
      origYPct: ribbon.topPct ?? 0,
      origW: ribbonWidth,
      origH: ribbon.lengthPx,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const rect = layerRef.current?.getBoundingClientRect();
    if (!d || !rect || rect.width <= 0 || rect.height <= 0) return;
    e.stopPropagation();
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (d.target === 'ribbon' && onPatchRibbon) {
      if (d.mode === 'move') {
        const nextX = Math.max(4, Math.min(96, d.origXPct + (dx / rect.width) * 100));
        const nextY = Math.max(0, Math.min(82, d.origYPct + (dy / rect.height) * 100));
        onPatchRibbon({
          positionPct: Math.round(nextX * 10) / 10,
          topPct: Math.round(nextY * 10) / 10,
        });
      } else {
        onPatchRibbon({
          widthPx: Math.max(14, Math.min(160, Math.round(d.origW + dx))),
          lengthPx: Math.max(36, Math.min(260, Math.round(d.origH + dy))),
        });
      }
      return;
    }

    if (d.target === 'item' && d.id) {
      if (d.mode === 'move') {
        const nextX = Math.max(0, Math.min(94, d.origXPct + (dx / rect.width) * 100));
        const nextY = Math.max(0, Math.min(94, d.origYPct + (dy / rect.height) * 100));
        onUpdateDecoration(d.id, {xPct: nextX, yPct: nextY});
      } else {
        onUpdateDecoration(d.id, {
          widthPx: Math.max(24, Math.min(520, Math.round(d.origW + dx))),
          heightPx: Math.max(24, Math.min(320, Math.round(d.origH + dy))),
        });
      }
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const cycleRibbonStyle = () => {
    if (!ribbon || !onPatchRibbon) return;
    const idx = RIBBON_STYLES.findIndex((r) => r.id === ribbon.style);
    const next = RIBBON_STYLES[(idx + 1) % RIBBON_STYLES.length];
    onPatchRibbon({
      style: next.id,
      ...(next.id === 'title' && ribbonWidth < 68 ? {widthPx: 88} : {}),
    });
  };

  return (
    <>
      {includeBackdrop && <NotebookPaperDecorBackdrop studio={studio} />}

      <div
        ref={layerRef}
        data-notebook-studio-decor="true"
        onClick={() => {
          setSelectedId(null);
          setRibbonSelected(false);
        }}
        className="pointer-events-none absolute inset-0 z-[35] overflow-visible rounded-[inherit]"
      >
        {/* Interactive Draggable / Resizable / Editable Bookmark Ribbon */}
        {ribbon && ribbon.enabled && (
          <div
            data-notebook-ribbon={ribbon.style}
            onPointerDown={(e) => handlePointerDownRibbon(e, 'move')}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onClick={(e) => {
              e.stopPropagation();
              if (!drawMode) {
                setSelectedId(null);
                setRibbonSelected(true);
              }
            }}
            style={{
              left: `${ribbon.positionPct}%`,
              top: `${ribbonTopPct}%`,
              height: `${ribbon.lengthPx}px`,
              width: `${ribbonWidth}px`,
              transform: 'translateX(-50%)',
            }}
            className={`absolute touch-none select-none ${
              drawMode ? 'pointer-events-none' : 'pointer-events-auto cursor-grab active:cursor-grabbing'
            } ${ribbonSelected && !drawMode ? 'z-40' : 'z-20'}`}
            title={drawMode ? undefined : 'Drag to move ribbon • Click for style & label'}
          >
            <div
              className={`w-full h-full shadow-md flex items-center justify-center px-1 ${
                ribbonSelected && !drawMode ? 'ring-2 ring-[#0F766E] ring-offset-1' : ''
              }`}
              style={{
                backgroundColor: ribbon.color,
                clipPath: ribbonClipPath(ribbon.style),
              }}
            >
              {(ribbon.style === 'title' || ribbonWidth >= 56) && ribbon.label && (
                <span className="text-[10px] font-semibold text-white truncate pb-1.5">
                  {ribbon.label}
                </span>
              )}
            </div>

            {ribbonSelected && !drawMode && onPatchRibbon && (
              <>
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute -bottom-9 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-md bg-slate-900/95 text-white px-1.5 py-1 shadow-lg whitespace-nowrap z-50"
                >
                  <input
                    type="text"
                    value={ribbon.label}
                    placeholder="Label"
                    maxLength={18}
                    onChange={(e) => onPatchRibbon({label: e.target.value})}
                    className="w-20 bg-white/10 rounded px-1.5 py-0.5 text-[10px] text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-400"
                  />
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(ribbon.color) ? ribbon.color : '#B91C1C'}
                    onChange={(e) => onPatchRibbon({color: e.target.value})}
                    className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                    title="Ribbon color"
                  />
                  <button
                    type="button"
                    onClick={cycleRibbonStyle}
                    className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[9.5px] cursor-pointer"
                    title="Cycle ribbon style"
                  >
                    Style
                  </button>
                  <button
                    type="button"
                    onClick={() => onPatchRibbon({positionPct: 82, topPct: 0, lengthPx: 88, widthPx: 26})}
                    className="p-0.5 hover:text-teal-300 cursor-pointer"
                    title="Reset ribbon position & size"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onPatchRibbon({enabled: false});
                      setRibbonSelected(false);
                    }}
                    className="p-0.5 hover:text-red-400 cursor-pointer"
                    title="Hide ribbon"
                  >
                    <EyeOff className="w-3 h-3" />
                  </button>
                </div>
                <div
                  onPointerDown={(e) => handlePointerDownRibbon(e, 'resize')}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  title="Drag to resize ribbon width & length"
                  className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-sm bg-[#0F766E] border-2 border-white shadow cursor-nwse-resize"
                />
              </>
            )}
          </div>
        )}

        {/* Movable / Resizable / Rotatable / Recolorable Stationery Decorations */}
        {pageItems.map((item) => {
          const isSelected = selectedId === item.id && !drawMode;
          const symMeta = ALL_SYMBOLS.get(item.variant);
          const blendClass = studio?.advanced.blendDecorations ? 'mix-blend-multiply' : '';

          return (
            <div
              key={item.id}
              data-studio-decor-item={item.kind}
              onPointerDown={(e) => handlePointerDownItem(e, item, 'move')}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onClick={(e) => {
                e.stopPropagation();
                if (!drawMode) {
                  setRibbonSelected(false);
                  setSelectedId(item.id);
                }
              }}
              style={{
                left: `${item.xPct}%`,
                top: `${item.yPct}%`,
                width: `${item.widthPx}px`,
                height: item.kind === 'sticker' ? `${item.widthPx}px` : `${item.heightPx}px`,
                transform: `rotate(${item.rotationDeg}deg)`,
                opacity: item.opacity,
              }}
              className={`absolute touch-none ${
                drawMode ? 'pointer-events-none' : 'pointer-events-auto cursor-move'
              } ${isSelected ? 'ring-2 ring-[#0F766E] ring-offset-1 z-40' : 'z-10'}`}
              title={drawMode ? undefined : 'Drag to move • Click to resize, rotate, or recolor'}
            >
              {item.kind === 'heading' && (
                <div
                  style={{
                    borderColor: item.color,
                    backgroundColor:
                      item.variant === 'ribbon'
                        ? `${item.color}22`
                        : item.accentColor || 'rgba(255,255,255,0.82)',
                    color: item.color,
                  }}
                  className={`w-full h-full px-3 flex items-center justify-center ${headingFrameClass(item.variant)}`}
                >
                  <input
                    type="text"
                    value={item.text ?? 'Section Title'}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateDecoration(item.id, {text: e.target.value})
                    }
                    className="w-full bg-transparent text-center font-semibold text-sm focus:outline-none"
                  />
                </div>
              )}

              {item.kind === 'sticker' && (
                <div
                  style={{
                    color: item.color,
                    fontSize: `${Math.max(18, Math.round(item.widthPx * 0.72))}px`,
                  }}
                  className={`w-full h-full flex items-center justify-center select-none leading-none ${blendClass}`}
                >
                  {symMeta?.symbol ?? '★'}
                </div>
              )}

              {item.kind === 'washi' && (
                <div
                  style={{
                    backgroundImage:
                      item.variant === 'dots'
                        ? `radial-gradient(${item.color} 2px, #FCE7F388 2px)`
                        : item.variant === 'mint'
                          ? `repeating-linear-gradient(90deg, ${item.color}bb, ${item.color}bb 8px, #86EFAC88 8px, #86EFAC88 16px)`
                          : `repeating-linear-gradient(45deg, ${item.color}bb, ${item.color}bb 7px, #FDE68A88 7px, #FDE68A88 14px)`,
                    backgroundSize: item.variant === 'dots' ? '10px 10px' : undefined,
                    clipPath: 'polygon(2% 0%, 98% 4%, 100% 94%, 0% 100%)',
                  }}
                  className="w-full h-full opacity-85 shadow-xs"
                />
              )}

              {item.kind === 'accessory' && (
                <div className="w-full h-full flex items-center justify-center">
                  {item.variant === 'paper-clip' ? (
                    <svg width="28" height="48" viewBox="0 0 26 46" className="drop-shadow-xs">
                      <path
                        d="M17 12 V32 A6 6 0 0 1 5 32 V10 A8 8 0 0 1 21 10 V35"
                        fill="none"
                        stroke={item.color}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : item.variant === 'push-pin' ? (
                    <div className="flex flex-col items-center">
                      <div
                        className="w-4 h-4 rounded-full border-2 border-white shadow"
                        style={{backgroundColor: item.color}}
                      />
                      <div className="w-0.5 h-3 bg-slate-500" />
                    </div>
                  ) : (
                    <div
                      style={{backgroundColor: item.color}}
                      className="w-full h-full rounded-r-md shadow-xs px-2 flex items-center text-[10.5px] font-semibold text-white truncate"
                    >
                      <input
                        type="text"
                        value={item.text ?? 'Tab'}
                        onPointerDown={(e) => e.stopPropagation()}
                        onChange={(e) => onUpdateDecoration(item.id, {text: e.target.value})}
                        className="w-full bg-transparent text-white focus:outline-none text-[10.5px]"
                      />
                    </div>
                  )}
                </div>
              )}

              {item.kind === 'memo' && (
                <div
                  style={{backgroundColor: item.color}}
                  className="w-full h-full rounded-sm shadow-md p-2 border border-black/10"
                >
                  <textarea
                    value={item.text ?? ''}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateDecoration(item.id, {text: e.target.value})}
                    placeholder="Write note..."
                    className="w-full h-full bg-transparent resize-none text-[11.5px] text-slate-800 focus:outline-none"
                  />
                </div>
              )}

              {/* Selected Item Controls (color, opacity, rotate, resize, delete) */}
              {isSelected && (
                <>
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute -top-8 right-0 flex items-center gap-1 rounded-md bg-slate-900/95 text-white px-1.5 py-0.5 shadow-lg z-50 whitespace-nowrap"
                  >
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(item.color) ? item.color : '#D93025'}
                      onChange={(e) => onUpdateDecoration(item.id, {color: e.target.value})}
                      className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent p-0"
                      title="Change color"
                    />
                    <button
                      type="button"
                      title="Cycle opacity"
                      onClick={() => {
                        const steps = [1, 0.8, 0.55, 0.35];
                        const cur = steps.findIndex((v) => Math.abs(v - item.opacity) < 0.12);
                        onUpdateDecoration(item.id, {opacity: steps[(cur + 1) % steps.length]});
                      }}
                      className="text-[9.5px] font-mono px-1 hover:text-teal-300 cursor-pointer"
                    >
                      {Math.round(item.opacity * 100)}%
                    </button>
                    <button
                      type="button"
                      title="Rotate -15°"
                      onClick={() =>
                        onUpdateDecoration(item.id, {
                          rotationDeg: (item.rotationDeg - 15 + 360) % 360,
                        })
                      }
                      className="p-0.5 hover:text-teal-300 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Rotate +15°"
                      onClick={() =>
                        onUpdateDecoration(item.id, {
                          rotationDeg: (item.rotationDeg + 15) % 360,
                        })
                      }
                      className="p-0.5 hover:text-teal-300 cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete element"
                      onClick={() => {
                        onDeleteDecoration(item.id);
                        setSelectedId(null);
                      }}
                      className="p-0.5 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDownItem(e, item, 'resize')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    title="Drag to resize"
                    className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-[#0F766E] border-2 border-white shadow cursor-nwse-resize"
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

/**
 * Draggable top-edge page bookmark tab: quick tap opens the bookmark editor,
 * horizontal drag repositions it anywhere along the top edge of the page.
 */
export const DraggablePageBookmarkTab: React.FC<{
  bookmarkId: string;
  title: string;
  color: string;
  tooltip: string;
  topOffsetClass?: string;
  onClick: () => void;
}> = ({bookmarkId, title, color, tooltip, topOffsetClass = 'top-0', onClick}) => {
  const storageKey = `folioforge_bm_tab_x_${bookmarkId}`;
  const [rightPct, setRightPct] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const val = raw ? parseFloat(raw) : NaN;
      if (Number.isFinite(val)) return Math.max(2, Math.min(82, val));
    } catch {
      // ignore
    }
    return 4;
  });
  const dragRef = useRef<{startX: number; startRightPct: number; moved: boolean} | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <button
      ref={btnRef}
      type="button"
      data-bookmark-ribbon="true"
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        dragRef.current = {startX: e.clientX, startRightPct: rightPct, moved: false};
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        const parentW = btnRef.current?.parentElement?.getBoundingClientRect().width ?? 0;
        if (!d || parentW <= 0) return;
        const dx = e.clientX - d.startX;
        if (Math.abs(dx) > 4) d.moved = true;
        if (d.moved) {
          e.stopPropagation();
          const next = Math.max(2, Math.min(82, d.startRightPct - (dx / parentW) * 100));
          setRightPct(next);
        }
      }}
      onPointerUp={(e) => {
        const d = dragRef.current;
        dragRef.current = null;
        if (!d) return;
        e.stopPropagation();
        if (d.moved) {
          try {
            localStorage.setItem(storageKey, rightPct.toFixed(1));
          } catch {
            // ignore
          }
        } else {
          onClick();
        }
      }}
      style={{
        right: `${rightPct}%`,
        backgroundColor: color,
        clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
      }}
      className={`absolute ${topOffsetClass} z-30 min-w-[26px] max-w-[140px] h-9 px-2 pb-2 flex items-center justify-center text-[10px] font-semibold text-white shadow-md hover:brightness-110 transition-colors cursor-grab active:cursor-grabbing select-none touch-none`}
      title={`${tooltip} — drag horizontally to move`}
      aria-label={`Bookmark ribbon: ${title}`}
    >
      <span className="truncate">{title}</span>
    </button>
  );
};
