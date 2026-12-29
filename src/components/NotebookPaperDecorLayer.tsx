import {RotateCw, Trash2} from 'lucide-react';
import React, {useRef, useState} from 'react';
import type {
  NotebookStudioConfig,
  StudioDecorationItem,
  StudioHeadingStyle,
} from '../types/document';
import {STATIONERY_ELEMENT_GROUPS} from '../engines/notebookStudioEngine';

interface NotebookPaperDecorLayerProps {
  studio?: NotebookStudioConfig;
  pageNumber: number;
  decorations: StudioDecorationItem[];
  drawMode?: boolean;
  onUpdateDecoration: (id: string, patch: Partial<StudioDecorationItem>) => void;
  onDeleteDecoration: (id: string) => void;
}

const ALL_SYMBOLS = new Map(
  STATIONERY_ELEMENT_GROUPS.flatMap((g) => g.items.map((it) => [it.id, it]))
);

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

export const NotebookPaperDecorLayer: React.FC<NotebookPaperDecorLayerProps> = ({
  studio,
  pageNumber,
  decorations,
  drawMode = false,
  onUpdateDecoration,
  onDeleteDecoration,
}) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origXPct: number;
    origYPct: number;
    origW: number;
    origH: number;
  } | null>(null);

  const pageItems = decorations.filter((d) => d.pageNumber === pageNumber);
  const border = studio?.border;
  const ribbon = studio?.ribbon;
  const isMusic = studio?.layout.preset === 'music';

  const handlePointerDownItem = (
    e: React.PointerEvent,
    item: StudioDecorationItem,
    mode: 'move' | 'resize'
  ) => {
    if (drawMode) return;
    e.stopPropagation();
    setSelectedId(item.id);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      id: item.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origXPct: item.xPct,
      origYPct: item.yPct,
      origW: item.widthPx,
      origH: item.heightPx,
    };
  };

  const handlePointerMoveItem = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const rect = layerRef.current?.getBoundingClientRect();
    if (!d || !rect || rect.width <= 0 || rect.height <= 0) return;
    e.stopPropagation();
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.mode === 'move') {
      const nextX = Math.max(0, Math.min(94, d.origXPct + (dx / rect.width) * 100));
      const nextY = Math.max(0, Math.min(94, d.origYPct + (dy / rect.height) * 100));
      onUpdateDecoration(d.id, {xPct: nextX, yPct: nextY});
    } else {
      onUpdateDecoration(d.id, {
        widthPx: Math.max(36, Math.min(480, Math.round(d.origW + dx))),
        heightPx: Math.max(28, Math.min(260, Math.round(d.origH + dy))),
      });
    }
  };

  const handlePointerUpItem = () => {
    dragRef.current = null;
  };

  return (
    <div
      ref={layerRef}
      data-notebook-studio-decor="true"
      onClick={() => setSelectedId(null)}
      className="pointer-events-none absolute inset-0 z-[4] overflow-hidden rounded-[inherit]"
    >
      {/* Music Manuscript 5-Line Staves Background */}
      {isMusic && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-14 bottom-10 flex flex-col justify-between opacity-75"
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

      {/* Full-Page Decorative Border */}
      {border && border.style !== 'none' && (
        <div
          aria-hidden="true"
          style={{
            inset: `${border.spacing}px`,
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

      {/* Corner Ornaments */}
      {border && border.cornerOrnament !== 'none' && (
        <>
          {(
            [
              'top-0 left-0',
              'top-0 right-0 -scale-x-100',
              'bottom-0 left-0 -scale-y-100',
              'bottom-0 right-0 -scale-x-100 -scale-y-100',
            ] as const
          ).map((cls, i) => (
            <svg
              key={`cn-${i}`}
              aria-hidden="true"
              width="34"
              height="34"
              viewBox="0 0 34 34"
              style={{
                color: border.color,
                opacity: border.opacity,
                margin: `${Math.max(2, (border.spacing ?? 14) - 4)}px`,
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

      {/* Bookmark Ribbon */}
      {ribbon && ribbon.enabled && (
        <div
          aria-hidden="true"
          data-notebook-ribbon={ribbon.style}
          style={{
            left: `${ribbon.positionPct}%`,
            height: `${ribbon.lengthPx}px`,
            width: ribbon.style === 'title' ? 76 : ribbon.style === 'minimal' ? 14 : 26,
            backgroundColor: ribbon.color,
            transform: 'translateX(-50%)',
            clipPath:
              ribbon.style === 'double-ended' || ribbon.style === 'classic'
                ? 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)'
                : ribbon.style === 'wavy'
                  ? 'polygon(0 0, 100% 0, 100% 90%, 75% 100%, 50% 88%, 25% 100%, 0 90%)'
                  : ribbon.style === 'folded'
                    ? 'polygon(0 0, 100% 0, 100% 84%, 50% 100%, 0 84%)'
                    : 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
          }}
          className="pointer-events-none absolute top-0 shadow-md flex items-center justify-center px-1"
        >
          {ribbon.style === 'title' && ribbon.label && (
            <span className="text-[10px] font-semibold text-white truncate">
              {ribbon.label}
            </span>
          )}
        </div>
      )}

      {/* Movable / Resizable / Rotatable Stationery Decorations */}
      {pageItems.map((item) => {
        const isSelected = selectedId === item.id && !drawMode;
        const symMeta = ALL_SYMBOLS.get(item.variant);
        const blendClass = studio?.advanced.blendDecorations ? 'mix-blend-multiply' : '';

        return (
          <div
            key={item.id}
            data-studio-decor-item={item.kind}
            onPointerDown={(e) => handlePointerDownItem(e, item, 'move')}
            onPointerMove={handlePointerMoveItem}
            onPointerUp={handlePointerUpItem}
            onClick={(e) => {
              e.stopPropagation();
              if (!drawMode) setSelectedId(item.id);
            }}
            style={{
              left: `${item.xPct}%`,
              top: `${item.yPct}%`,
              width: `${item.widthPx}px`,
              height: item.kind === 'sticker' ? `${item.widthPx}px` : `${item.heightPx}px`,
              transform: `rotate(${item.rotationDeg}deg)`,
              opacity: item.opacity,
            }}
            className={`absolute ${
              drawMode ? 'pointer-events-none' : 'pointer-events-auto cursor-move'
            } ${isSelected ? 'ring-1 ring-[#0F766E] ring-offset-1 z-20' : 'z-10'}`}
          >
            {item.kind === 'heading' && (
              <div
                style={{
                  borderColor: item.color,
                  backgroundColor:
                    item.variant === 'ribbon'
                      ? `${item.color}22`
                      : item.accentColor || 'rgba(255,255,255,0.72)',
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
                  <svg width="26" height="46" viewBox="0 0 26 46" className="drop-shadow-xs">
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

            {/* Selected Item Controls (rotate, resize, delete) */}
            {isSelected && (
              <>
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute -top-7 right-0 flex items-center gap-0.5 rounded bg-slate-900/90 text-white px-1 py-0.5 shadow"
                >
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
                  title="Drag to resize"
                  className="absolute -bottom-1 -right-1 w-3 h-3 rounded-sm bg-[#0F766E] border border-white cursor-nwse-resize"
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
