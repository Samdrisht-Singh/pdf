import {Check, Eye, EyeOff, RotateCcw, Trash2, X} from 'lucide-react';
import React, {useRef, useState} from 'react';
import type {
  ImageOcclusionMask,
  StudyReviewMeta,
} from '../engines/studyModeEngine';

export type OcclusionLayerMode = 'off' | 'draw' | 'study';

interface ImageOcclusionLayerProps {
  pageNumber: number;
  width: number;
  height: number;
  mode: OcclusionLayerMode;
  activeColor: string;
  masks: ImageOcclusionMask[];
  reviews: Record<string, StudyReviewMeta>;
  onAddMask: (mask: Omit<ImageOcclusionMask, 'id' | 'createdAt'>) => void;
  onUpdateMask: (id: string, patch: Partial<ImageOcclusionMask>) => void;
  onDeleteMask: (id: string) => void;
  onGradeMask: (id: string, result: 'knew' | 'missed') => void;
}

interface DragRect {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  pointerId: number;
}

export const ImageOcclusionLayer: React.FC<ImageOcclusionLayerProps> = ({
  pageNumber,
  width,
  height,
  mode,
  activeColor,
  masks,
  reviews,
  onAddMask,
  onUpdateMask,
  onDeleteMask,
  onGradeMask,
}) => {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<DragRect | null>(null);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [gradedSession, setGradedSession] = useState<
    Record<string, 'knew' | 'missed'>
  >({});
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);

  if (mode === 'off' || width <= 0 || height <= 0) return null;

  const pageMasks = masks.filter((m) => m.pageNumber === pageNumber);

  const toNormalized = (clientX: number, clientY: number) => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return {x: 0, y: 0};
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'draw') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Don't start drawing when clicking inside a mask control
    if ((e.target as HTMLElement).closest('[data-occlusion-mask]')) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = toNormalized(e.clientX, e.clientY);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDrag({
      startX: pt.x,
      startY: pt.y,
      curX: pt.x,
      curY: pt.y,
      pointerId: e.pointerId,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const pt = toNormalized(e.clientX, e.clientY);
    setDrag((prev) => (prev ? {...prev, curX: pt.x, curY: pt.y} : null));
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const x = Math.min(drag.startX, drag.curX);
    const y = Math.min(drag.startY, drag.curY);
    const w = Math.abs(drag.curX - drag.startX);
    const h = Math.abs(drag.curY - drag.startY);
    setDrag(null);
    if (w >= 0.018 && h >= 0.012) {
      onAddMask({
        pageNumber,
        x,
        y,
        w,
        h,
        color: activeColor,
        label: `Mask ${pageMasks.length + 1}`,
      });
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleGrade = (id: string, result: 'knew' | 'missed') => {
    onGradeMask(id, result);
    setGradedSession((prev) => ({...prev, [id]: result}));
  };

  const draftBox = drag
    ? {
        x: Math.min(drag.startX, drag.curX) * width,
        y: Math.min(drag.startY, drag.curY) * height,
        w: Math.abs(drag.curX - drag.startX) * width,
        h: Math.abs(drag.curY - drag.startY) * height,
      }
    : null;

  return (
    <div
      ref={layerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={() => setDrag(null)}
      onMouseUp={(e) => {
        if (mode === 'draw') e.stopPropagation();
      }}
      className={`absolute inset-0 z-25 select-none ${
        mode === 'draw'
          ? 'cursor-crosshair touch-none'
          : 'pointer-events-none'
      }`}
      style={{width, height}}
      aria-label="Image Occlusion Layer"
    >
      {/* Subtle mode hint in draw mode */}
      {mode === 'draw' && (
        <div
          data-occlusion-mask="hint"
          className="pointer-events-none absolute top-2 left-2 rounded-md bg-[#141B29]/85 text-white px-2 py-0.5 text-[10.5px] font-medium shadow-xs"
        >
          Drag over diagram labels to create occlusion masks ({pageMasks.length}{' '}
          on page)
        </div>
      )}

      {/* Existing Masks */}
      {pageMasks.map((mask, idx) => {
        const left = mask.x * width;
        const top = mask.y * height;
        const boxW = Math.max(22, mask.w * width);
        const boxH = Math.max(18, mask.h * height);
        const isRevealed = revealedIds.has(mask.id);
        const review = reviews[mask.id];
        const sessionGrade = gradedSession[mask.id];
        const isDue = !review || review.nextReviewAt <= Date.now();
        const placeBarAbove = top + boxH + 40 > height;

        if (mode === 'draw') {
          return (
            <div
              key={mask.id}
              data-occlusion-mask={mask.id}
              style={{
                left,
                top,
                width: boxW,
                height: boxH,
                backgroundColor: `${mask.color}CC`,
                borderColor: mask.color,
              }}
              className="pointer-events-auto absolute rounded-[3px] border-2 border-dashed flex items-center justify-center group"
            >
              {editingLabelId === mask.id ? (
                <input
                  type="text"
                  autoFocus
                  defaultValue={mask.label ?? ''}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      onUpdateMask(mask.id, {
                        label: e.currentTarget.value.trim() || `Mask ${idx + 1}`,
                      });
                      setEditingLabelId(null);
                    }
                  }}
                  onBlur={(e) => {
                    onUpdateMask(mask.id, {
                      label: e.currentTarget.value.trim() || `Mask ${idx + 1}`,
                    });
                    setEditingLabelId(null);
                  }}
                  className="w-[90%] max-w-[140px] rounded bg-white text-[#141B29] text-[10px] px-1 py-0.5 focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingLabelId(mask.id);
                  }}
                  className="text-[10px] font-semibold text-white truncate px-1 cursor-text"
                  title="Click to rename mask"
                >
                  {mask.label || `#${idx + 1}`}
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteMask(mask.id);
                }}
                className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#141B29] hover:bg-[#D93025] text-white flex items-center justify-center shadow cursor-pointer"
                title="Delete occlusion mask"
                aria-label="Delete occlusion mask"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            </div>
          );
        }

        // Study / Quiz Mode
        return (
          <div
            key={mask.id}
            data-occlusion-mask={mask.id}
            style={{left, top, width: boxW, height: boxH}}
            className="pointer-events-auto absolute"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleReveal(mask.id);
              }}
              style={
                isRevealed
                  ? {
                      borderColor: mask.color,
                      backgroundColor: `${mask.color}18`,
                    }
                  : {
                      backgroundColor: mask.color,
                      borderColor: 'rgba(255,255,255,0.45)',
                    }
              }
              className={`w-full h-full rounded-[3px] border transition-all flex items-center justify-center gap-1 cursor-pointer ${
                isRevealed
                  ? 'border-dashed text-[#141B29] dark:text-white'
                  : 'shadow-xs text-white hover:brightness-110'
              }`}
              title={
                isRevealed
                  ? 'Tap to hide again'
                  : `Tap to reveal ${mask.label || `Mask #${idx + 1}`}`
              }
            >
              {!isRevealed && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-1 truncate">
                  <Eye className="w-3 h-3 shrink-0 opacity-85" />
                  <span className="truncate">
                    {mask.label || `#${idx + 1}`}
                  </span>
                </span>
              )}
              {sessionGrade && (
                <span
                  className={`absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-white shadow ${
                    sessionGrade === 'knew' ? 'bg-emerald-600' : 'bg-amber-600'
                  }`}
                  title={
                    sessionGrade === 'knew'
                      ? 'Marked Knew it'
                      : 'Marked Missed — returns tomorrow'
                  }
                >
                  {sessionGrade === 'knew' ? (
                    <Check className="w-2.5 h-2.5" />
                  ) : (
                    <RotateCcw className="w-2.5 h-2.5" />
                  )}
                </span>
              )}
              {!sessionGrade && !isDue && !isRevealed && (
                <span
                  className="absolute bottom-0.5 right-1 text-[8.5px] opacity-75 font-mono"
                  title="Reviewed"
                >
                  ✓
                </span>
              )}
            </button>

            {/* Compact Knew / Missed bar when revealed */}
            {isRevealed && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 rounded-lg bg-[#141B29]/95 text-white border border-white/15 px-1.5 py-1 shadow-lg whitespace-nowrap ${
                  placeBarAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleGrade(mask.id, 'knew')}
                  className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Knew it</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGrade(mask.id, 'missed')}
                  className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Missed</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleReveal(mask.id)}
                  className="p-0.5 rounded text-slate-300 hover:text-white cursor-pointer"
                  title="Hide mask"
                  aria-label="Hide mask"
                >
                  <EyeOff className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Live drag rectangle preview */}
      {draftBox && draftBox.w > 2 && draftBox.h > 2 && (
        <div
          style={{
            left: draftBox.x,
            top: draftBox.y,
            width: draftBox.w,
            height: draftBox.h,
            backgroundColor: `${activeColor}88`,
            borderColor: activeColor,
          }}
          className="pointer-events-none absolute rounded-[3px] border-2 border-dashed"
        />
      )}
    </div>
  );
};
