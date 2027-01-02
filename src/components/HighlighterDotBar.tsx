import {Pin, PinOff, RotateCcw, Trash2} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {getVisibleViewport, useViewportChange} from '../utils/viewportPopover';
import {
  removeToolbarDot,
  reorderToolbarDots,
  replaceToolbarDotColor,
  resetToolbarDotsToDefaults,
  resolveHighlighterMeaning,
  selectHighlighterColorIntoToolbar,
  togglePinToolbarDot,
  type HighlighterPaletteSettings,
  type ToolbarHighlighterDot,
} from '../engines/highlighterPaletteEngine';

interface HighlighterDotBarProps {
  activeColor: string;
  settings: HighlighterPaletteSettings;
  onSelectColor: (hex: string, nextSettings: HighlighterPaletteSettings) => void;
  onUpdateSettings: (next: HighlighterPaletteSettings) => void;
  /** Compact size for Selection Popup / Mobile bar */
  size?: 'sm' | 'md';
  /** Allow drag-reorder and right-click / long-press dot menu (default true) */
  editable?: boolean;
  className?: string;
}

export const HighlighterDotBar: React.FC<HighlighterDotBarProps> = ({
  activeColor,
  settings,
  onSelectColor,
  onUpdateSettings,
  size = 'sm',
  editable = true,
  className = '',
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [menuState, setMenuState] = useState<{
    dot: ToolbarHighlighterDot;
    x: number;
    y: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuState) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setMenuState(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuState(null);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [menuState]);

  const dots = settings.toolbarDots;
  const dotDim = size === 'md' ? 'w-5 h-5' : 'w-4 h-4';

  const clampMenuPoint = useCallback((x: number, y: number) => {
    const vv = getVisibleViewport();
    const menuW = 176;
    const menuH = 180;
    return {
      x: Math.max(
        vv.offsetLeft + 8,
        Math.min(Math.round(x), vv.right - menuW - 8)
      ),
      y: Math.max(
        vv.offsetTop + 8,
        Math.min(Math.round(y), vv.bottom - menuH - 8)
      ),
    };
  }, []);

  useViewportChange(Boolean(menuState), () => {
    setMenuState((prev) => {
      if (!prev) return null;
      const clamped = clampMenuPoint(prev.x, prev.y);
      if (clamped.x === prev.x && clamped.y === prev.y) return prev;
      return {...prev, x: clamped.x, y: clamped.y};
    });
  });

  const openMenuAt = (dot: ToolbarHighlighterDot, clientX: number, clientY: number) => {
    if (!editable) return;
    const clamped = clampMenuPoint(clientX, clientY + 8);
    setMenuState({dot, x: clamped.x, y: clamped.y});
  };

  return (
    <>
      <div
        data-highlighter-dot-bar="true"
        className={`inline-flex items-center gap-1 shrink-0 ${className}`}
      >
        {dots.map((dot, idx) => {
          const selected =
            activeColor.toLowerCase() === dot.hex.toLowerCase();
          const info = resolveHighlighterMeaning(dot.hex, settings);
          return (
            <button
              key={dot.id}
              type="button"
              data-highlighter-dot={dot.hex}
              data-dot-pinned={dot.pinned ? 'true' : undefined}
              draggable={editable}
              onDragStart={(e) => {
                if (!editable) return;
                setDragIdx(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(idx));
              }}
              onDragOver={(e) => {
                if (!editable || dragIdx === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(e) => {
                if (!editable || dragIdx === null) return;
                e.preventDefault();
                if (dragIdx !== idx) {
                  onUpdateSettings(reorderToolbarDots(settings, dragIdx, idx));
                }
                setDragIdx(null);
              }}
              onDragEnd={() => setDragIdx(null)}
              onContextMenu={(e) => {
                if (!editable) return;
                e.preventDefault();
                e.stopPropagation();
                openMenuAt(dot, e.clientX, e.clientY);
              }}
              onPointerDown={(e) => {
                if (!editable || e.button === 2) return;
                longPressedRef.current = false;
                if (longPressTimerRef.current !== null) {
                  window.clearTimeout(longPressTimerRef.current);
                }
                const cx = e.clientX;
                const cy = e.clientY;
                longPressTimerRef.current = window.setTimeout(() => {
                  longPressedRef.current = true;
                  openMenuAt(dot, cx, cy);
                }, 460);
              }}
              onPointerUp={() => {
                if (longPressTimerRef.current !== null) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onPointerCancel={() => {
                if (longPressTimerRef.current !== null) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (longPressedRef.current) {
                  longPressedRef.current = false;
                  return;
                }
                const next = selectHighlighterColorIntoToolbar(settings, dot.hex);
                onSelectColor(dot.hex, next);
              }}
              style={{backgroundColor: dot.hex}}
              className={`relative ${dotDim} rounded-full border border-black/25 transition-transform cursor-pointer shrink-0 ${
                selected
                  ? 'ring-2 ring-offset-1 ring-[#D93025] dark:ring-offset-[#0F141E] scale-110'
                  : 'hover:scale-110'
              }`}
              title={`${info.label}${info.meaning ? ` — ${info.meaning}` : ''}${dot.pinned ? ' (Pinned)' : ''} · Right-click or hold for options, drag to reorder`}
              aria-label={`${info.label} highlighter${dot.pinned ? ' (pinned)' : ''}`}
            >
              {dot.pinned && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#141B29] dark:bg-white border border-white dark:border-[#141B29]"
                />
              )}
            </button>
          );
        })}
      </div>

      {menuState &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Highlighter dot options"
            data-highlighter-dot-menu="true"
            style={{
              left: menuState.x,
              top: menuState.y,
              maxHeight: `${Math.max(140, getVisibleViewport().height - 16)}px`,
            }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="fixed z-[110] w-44 overflow-y-auto rounded-xl border border-[#DDE2EA] dark:border-[#2A374E] bg-white dark:bg-[#151C28] shadow-2xl p-1.5 text-xs text-[#141B29] dark:text-slate-100 space-y-0.5 select-none ff-popover-enter"
          >
            <button
              type="button"
              onClick={() => {
                onUpdateSettings(togglePinToolbarDot(settings, menuState.dot.id));
                setMenuState(null);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
            >
              {menuState.dot.pinned ? (
                <>
                  <PinOff className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Unpin dot</span>
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Pin dot</span>
                </>
              )}
            </button>

            <label className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
              <span>Replace colour</span>
              <input
                type="color"
                value={menuState.dot.hex}
                onChange={(e) => {
                  const next = replaceToolbarDotColor(
                    settings,
                    menuState.dot.id,
                    e.target.value
                  );
                  onSelectColor(e.target.value, next);
                  setMenuState(null);
                }}
                className="w-5 h-5 rounded border border-black/20 cursor-pointer bg-transparent"
                aria-label="Replace dot colour"
              />
            </label>

            {dots.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings(removeToolbarDot(settings, menuState.dot.id));
                  setMenuState(null);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-[#DC2626] text-left cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove dot</span>
              </button>
            )}

            <div className="border-t border-[#E2E8F0] dark:border-[#243044] my-0.5" />
            <button
              type="button"
              onClick={() => {
                const next = resetToolbarDotsToDefaults(settings);
                onUpdateSettings(next);
                setMenuState(null);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-[#5A6578] dark:text-slate-300 text-left cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset defaults</span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
};
