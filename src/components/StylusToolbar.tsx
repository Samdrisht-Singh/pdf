import {
  BoxSelect,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FilePlus2,
  Hand,
  Lasso,
  Loader2,
  PenTool,
  Redo2,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  STYLUS_HIGHLIGHTER_COLORS,
  STYLUS_PEN_COLORS,
} from '../engines/stylusInkEngine';
import type {
  HandwritingMode,
  HandwritingSettings,
  StylusSettings,
  StylusTool,
} from '../types/document';

interface PenFavoritePreset {
  id: string;
  tool: StylusTool;
  color: string;
  width: number;
}

const PEN_FAVORITES_KEY = 'folioforge_pen_favorites_v1';

const NOTEIN_PEN_COLORS = [
  {id: 'black', label: 'Ink Black', hex: '#141b29'},
  {id: 'white', label: 'Pure White', hex: '#ffffff'},
  {id: 'blue', label: 'Electric Blue', hex: '#2563eb'},
  {id: 'sky', label: 'Sky Blue', hex: '#38bdf8'},
  {id: 'crimson', label: 'Crimson', hex: '#ef4444'},
  {id: 'orange', label: 'Amber Orange', hex: '#f97316'},
  {id: 'yellow', label: 'Sun Yellow', hex: '#facc15'},
  {id: 'green', label: 'Emerald', hex: '#22c55e'},
  {id: 'purple', label: 'Violet', hex: '#8b5cf6'},
  {id: 'rose', label: 'Rose Pink', hex: '#f43f5e'},
];

const THICKNESS_DOTS: Record<
  'pen' | 'highlighter' | 'eraser',
  Array<{id: string; label: string; value: number; dotPx: number}>
> = {
  pen: [
    {id: 'fine', label: 'Fine', value: 1.8, dotPx: 4},
    {id: 'medium', label: 'Medium', value: 3.4, dotPx: 7},
    {id: 'bold', label: 'Bold', value: 6.2, dotPx: 11},
  ],
  highlighter: [
    {id: 'fine', label: 'Narrow', value: 14, dotPx: 5},
    {id: 'medium', label: 'Medium', value: 20, dotPx: 8},
    {id: 'bold', label: 'Wide', value: 28, dotPx: 12},
  ],
  eraser: [
    {id: 'small', label: 'Small', value: 12, dotPx: 5},
    {id: 'medium', label: 'Medium', value: 20, dotPx: 8},
    {id: 'large', label: 'Large', value: 30, dotPx: 12},
  ],
};

function loadPenFavorites(): PenFavoritePreset[] {
  try {
    const raw = localStorage.getItem(PEN_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function savePenFavorites(list: PenFavoritePreset[]): void {
  try {
    localStorage.setItem(PEN_FAVORITES_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    // ignore storage errors
  }
}

// Realistic compact SVG tool nibs inspired by NoteIn's tactile pen case
const PenNibIcon: React.FC<{
  kind: StylusTool | 'laser';
  color: string;
  active: boolean;
}> = ({kind, color, active}) => {
  const accent = kind === 'eraser-stroke' || kind === 'eraser-area' ? '#f4a99b' : color;
  if (kind === 'pen') {
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <path d="M8 2h8v14l-4 10-4-10V2z" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
        <path d="M9.5 16h5l-2.5 9-2.5-9z" fill="#e2e8f0" />
        <rect x="8" y="2" width="8" height="4" rx="1" fill={accent} />
        {active && <circle cx="12" cy="11" r="1.4" fill="#fff" opacity="0.85" />}
      </svg>
    );
  }
  if (kind === 'highlighter') {
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <rect x="7" y="2" width="10" height="16" rx="1.5" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
        <polygon points="8,18 16,18 14.5,25 9.5,23.2" fill={accent} />
        <rect x="7" y="13" width="10" height="3" fill={accent} />
      </svg>
    );
  }
  if (kind === 'pencil') {
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <rect x="8.5" y="2" width="7" height="16" rx="1" fill="#64748b" stroke="#cbd5e1" strokeWidth="0.9" />
        <polygon points="8.5,18 15.5,18 12,26" fill="#fde68a" />
        <polygon points="10.8,22.8 13.2,22.8 12,26" fill={accent} />
      </svg>
    );
  }
  if (kind === 'eraser-stroke' || kind === 'eraser-area') {
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <rect x="6.5" y="4" width="11" height="15" rx="1.5" fill={kind === 'eraser-area' ? '#94a3b8' : '#334155'} stroke="#cbd5e1" strokeWidth="0.9" />
        <rect x="6.5" y="18" width="11" height="6.5" rx="2" fill={accent} />
        {kind === 'eraser-area' && (
          <line x1="8" y1="9" x2="16" y2="14" stroke="#f8fafc" strokeWidth="1.2" strokeDasharray="2 1.5" />
        )}
      </svg>
    );
  }
  if (kind === 'lasso') {
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <ellipse
          cx="12"
          cy="12"
          rx="7.5"
          ry="6"
          fill="none"
          stroke={active ? '#60a5fa' : '#cbd5e1'}
          strokeWidth="1.6"
          strokeDasharray="3 2"
        />
        <path d="M12 18c0 3 2.5 5 5 5" fill="none" stroke={active ? '#60a5fa' : '#94a3b8'} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  // Glowing laser pen icon matching NoteIn Screenshot 1/2/4
  return (
    <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
      <rect x="8.5" y="2" width="7" height="14" rx="1.2" fill="#cbd5e1" stroke="#475569" strokeWidth="0.9" />
      <polygon points="9.5,16 14.5,16 13,22 11,22" fill="#3b82f6" />
      <circle cx="12" cy="24" r="2.6" fill="#3b82f6" opacity="0.55" />
      <circle cx="12" cy="24" r="1.2" fill="#ffffff" />
    </svg>
  );
};

interface StylusToolbarProps {
  settings: StylusSettings;
  canUndo: boolean;
  canRedo: boolean;
  strokeCountOnPage: number;
  onPatchSettings: (patch: Partial<StylusSettings>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onInsertBlankPage?: () => void;
  onToggleLaser?: () => void;
  laserActive?: boolean;
  handwritingSettings?: HandwritingSettings;
  onUpdateHandwritingSettings?: (patch: Partial<HandwritingSettings>) => void;
  onOpenWriteBox?: () => void;
  onOpenHandwritingSettings?: () => void;
  activeHwEngineLabel?: string;
  hasStrongHwEngine?: boolean;
  hwStatusNote?: string | null;
  hwWriteTooLarge?: boolean;
  hwRecognizing?: boolean;
  onConvertPageInk?: () => void;
  onClose: () => void;
}

const TOOL_ITEMS: Array<{
  id: StylusTool;
  label: string;
  title: string;
}> = [
  {id: 'pen', label: 'Pen', title: 'Pressure-sensitive Fountain / Ballpoint Pen'},
  {id: 'highlighter', label: 'Marker', title: 'Translucent Highlighter (multiply)'},
  {id: 'pencil', label: 'Pencil', title: 'Graphite Pencil'},
  {id: 'eraser-stroke', label: 'Stroke Eraser', title: 'Stroke Eraser — deletes whole strokes on contact'},
  {id: 'eraser-area', label: 'Area Eraser', title: 'Area Eraser — trims parts of strokes cleanly'},
  {id: 'lasso', label: 'Lasso', title: 'Lasso — circle strokes to move, recolor, or delete'},
];

export const StylusToolbar: React.FC<StylusToolbarProps> = ({
  settings,
  canUndo,
  canRedo,
  strokeCountOnPage,
  onPatchSettings,
  onUndo,
  onRedo,
  onInsertBlankPage,
  onToggleLaser,
  laserActive = false,
  handwritingSettings,
  onUpdateHandwritingSettings,
  onOpenWriteBox,
  onOpenHandwritingSettings,
  activeHwEngineLabel,
  hasStrongHwEngine = false,
  hwStatusNote = null,
  hwWriteTooLarge = false,
  hwRecognizing = false,
  onConvertPageInk,
  onClose,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [favorites, setFavorites] = useState<PenFavoritePreset[]>(loadPenFavorites);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!adjustOpen) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setAdjustOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [adjustOpen]);

  const isHighlighter = settings.tool === 'highlighter';
  const isEraser =
    settings.tool === 'eraser-stroke' || settings.tool === 'eraser-area';
  const activeColor = isHighlighter
    ? settings.highlighterColor
    : settings.color;
  const palette = isHighlighter
    ? STYLUS_HIGHLIGHTER_COLORS
    : [...NOTEIN_PEN_COLORS, ...STYLUS_PEN_COLORS.filter((c) => !NOTEIN_PEN_COLORS.some((n) => n.hex.toLowerCase() === c.hex.toLowerCase()))].slice(0, 10);

  const thicknessCategory = isHighlighter
    ? 'highlighter'
    : isEraser
      ? 'eraser'
      : 'pen';
  const thicknessVal = isHighlighter
    ? settings.highlighterWidth
    : isEraser
      ? settings.eraserRadius
      : settings.width;
  const thicknessMin = isHighlighter ? 10 : isEraser ? 8 : 0.8;
  const thicknessMax = isHighlighter ? 36 : isEraser ? 40 : 18;
  const thicknessStep = isHighlighter || isEraser ? 1 : 0.2;

  const handleThicknessChange = (val: number) => {
    if (isHighlighter) onPatchSettings({highlighterWidth: val});
    else if (isEraser) onPatchSettings({eraserRadius: val});
    else onPatchSettings({width: val});
  };

  const handleSaveFavorite = () => {
    if (settings.tool === 'lasso' || isEraser) return;
    const nextPreset: PenFavoritePreset = {
      id: `fav-${Date.now()}`,
      tool: settings.tool,
      color: activeColor,
      width: thicknessVal,
    };
    const dedup = favorites.filter(
      (f) =>
        !(
          f.tool === nextPreset.tool &&
          f.color.toLowerCase() === nextPreset.color.toLowerCase() &&
          Math.abs(f.width - nextPreset.width) < 0.5
        )
    );
    const updated = [nextPreset, ...dedup].slice(0, 8);
    setFavorites(updated);
    savePenFavorites(updated);
  };

  const handleApplyFavorite = (fav: PenFavoritePreset) => {
    if (fav.tool === 'highlighter') {
      onPatchSettings({
        tool: fav.tool,
        highlighterColor: fav.color,
        highlighterWidth: fav.width,
      });
    } else {
      onPatchSettings({
        tool: fav.tool,
        color: fav.color,
        width: fav.width,
      });
    }
  };

  const handleRemoveFavorite = (id: string) => {
    const updated = favorites.filter((f) => f.id !== id);
    setFavorites(updated);
    savePenFavorites(updated);
  };

  if (collapsed) {
    return (
      <div
        ref={rootRef}
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed top-[88px] md:top-[96px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#1E2025]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-lg select-none"
        role="toolbar"
        aria-label="Pen Studio (collapsed)"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="h-8 px-2 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
          title="Expand Pen Studio bar"
        >
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{backgroundColor: activeColor}}
          />
          <span>Pen</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400" />
        </button>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          title="Undo"
          aria-label="Undo ink"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        {onToggleLaser && (
          <button
            type="button"
            onClick={onToggleLaser}
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer ${
              laserActive
                ? 'bg-[#2563EB]/20 text-[#3B82F6]'
                : 'text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
            title="Glowing Laser Pointer (L)"
            aria-label="Laser Pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
          title="Exit Pen Studio"
          aria-label="Exit Pen Studio"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed top-[88px] md:top-[96px] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px)] flex flex-col items-center gap-2 select-none"
      role="toolbar"
      aria-label="NoteIn-style Pen Studio"
    >
      {/* Main Sleek Docked Horizontal Pen Case Strip */}
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/95 dark:bg-[#1E2025]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-[0_8px_28px_rgba(0,0,0,0.22)] max-w-full overflow-x-auto no-scrollbar">
        {/* Realistic Pen / Highlighter / Eraser / Lasso / Laser Nibs */}
        <div className="flex items-center gap-0.5 shrink-0">
          {TOOL_ITEMS.map(({id, label, title}) => {
            const isActive = !laserActive && settings.tool === id;
            const iconColor =
              id === 'highlighter' ? settings.highlighterColor : settings.color;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onPatchSettings({tool: id})}
                title={`${label} — ${title}`}
                aria-label={label}
                aria-pressed={isActive}
                className={`h-10 w-9 sm:w-10 rounded-lg inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#2563EB]/20 ring-1 ring-[#3B82F6]/70 -translate-y-0.5 shadow-sm'
                    : 'hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <PenNibIcon kind={id} color={iconColor} active={isActive} />
              </button>
            );
          })}
          {onToggleLaser && (
            <button
              type="button"
              onClick={onToggleLaser}
              title="Glowing Laser Pointer (L) — NoteIn-style fading neon beam"
              aria-label="Glowing Laser Pointer"
              aria-pressed={laserActive}
              className={`h-10 w-9 sm:w-10 rounded-lg inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                laserActive
                  ? 'bg-[#2563EB]/25 ring-1 ring-[#3B82F6]/80 -translate-y-0.5 shadow-sm'
                  : 'hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <PenNibIcon kind="laser" color="#3b82f6" active={laserActive} />
            </button>
          )}
        </div>

        <div className="h-6 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* Inline Color Swatches + Custom Color + Save Favorite Star */}
        {!isEraser && settings.tool !== 'lasso' && (
          <div className="flex items-center gap-1 shrink-0">
            {palette.map((c) => {
              const selected =
                activeColor.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onPatchSettings(
                      isHighlighter
                        ? {highlighterColor: c.hex}
                        : {color: c.hex}
                    )
                  }
                  className={`w-[22px] h-[22px] rounded-sm border transition-transform cursor-pointer shrink-0 ${
                    c.hex.toLowerCase() === '#ffffff'
                      ? 'border-slate-300 dark:border-white/30'
                      : 'border-black/15 dark:border-white/15'
                  } ${
                    selected
                      ? 'ring-2 ring-offset-1 ring-[#3B82F6] dark:ring-offset-[#1E2025] scale-110'
                      : 'hover:scale-110'
                  }`}
                  style={{backgroundColor: c.hex}}
                  title={c.label}
                  aria-label={`${isHighlighter ? 'Marker' : 'Ink'} colour ${c.label}`}
                />
              );
            })}
            <label
              className="w-[22px] h-[22px] rounded-sm border border-dashed border-slate-400 dark:border-white/30 inline-flex items-center justify-center overflow-hidden cursor-pointer relative shrink-0"
              title="Custom ink colour"
            >
              <input
                type="color"
                value={activeColor}
                onChange={(e) =>
                  onPatchSettings(
                    isHighlighter
                      ? {highlighterColor: e.target.value}
                      : {color: e.target.value}
                  )
                }
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                aria-label="Custom ink colour"
              />
              <span
                style={{backgroundColor: activeColor}}
                className="w-3 h-3 rounded-xs"
              />
            </label>
            <button
              type="button"
              onClick={handleSaveFavorite}
              title="Save current pen colour & thickness to Favorites"
              aria-label="Save pen preset"
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[#64748B] dark:text-slate-300 hover:text-amber-500 hover:bg-amber-500/10 cursor-pointer shrink-0"
            >
              <Star className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Lasso selection mode toggle */}
        {settings.tool === 'lasso' && (
          <div
            data-stylus-selection-mode-toggle="true"
            className="flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px] shrink-0"
          >
            <button
              type="button"
              onClick={() => onPatchSettings({selectionMode: 'lasso'})}
              aria-pressed={(settings.selectionMode ?? 'lasso') === 'lasso'}
              className={`h-7 px-2 rounded-md inline-flex items-center gap-1 font-medium cursor-pointer whitespace-nowrap ${
                (settings.selectionMode ?? 'lasso') === 'lasso'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              <Lasso className="w-3.5 h-3.5" />
              <span>Loop</span>
            </button>
            <button
              type="button"
              onClick={() => onPatchSettings({selectionMode: 'rect'})}
              aria-pressed={settings.selectionMode === 'rect'}
              className={`h-7 px-2 rounded-md inline-flex items-center gap-1 font-medium cursor-pointer whitespace-nowrap ${
                settings.selectionMode === 'rect'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              <BoxSelect className="w-3.5 h-3.5" />
              <span>Box</span>
            </button>
          </div>
        )}

        {/* 3 Quick Thickness Dots (NoteIn signature) */}
        {settings.tool !== 'lasso' && (
          <>
            <div className="h-6 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />
            <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Thickness presets">
              {THICKNESS_DOTS[thicknessCategory].map((dot) => {
                const isSelected =
                  Math.abs(thicknessVal - dot.value) <=
                  (thicknessCategory === 'pen' ? 0.9 : 3);
                return (
                  <button
                    key={dot.id}
                    type="button"
                    onClick={() => {
                      if (isSelected) setAdjustOpen((v) => !v);
                      else handleThicknessChange(dot.value);
                    }}
                    title={`${dot.label} (${dot.value.toFixed(thicknessCategory === 'pen' ? 1 : 0)}px) — tap active dot to fine-tune`}
                    aria-label={`${dot.label} thickness`}
                    aria-pressed={isSelected}
                    className={`w-8 h-8 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                      isSelected
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15'
                        : 'border-[#CBD5E1] dark:border-white/20 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="rounded-full"
                      style={{
                        width: dot.dotPx,
                        height: dot.dotPx,
                        backgroundColor: isEraser ? '#94a3b8' : activeColor,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="h-6 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* Quick Undo / Redo + Fine-Tune Adjustments + Blank Page + Collapse + Close */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            title="Undo ink stroke (Ctrl+Z)"
            aria-label="Undo ink stroke"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            title="Redo ink stroke (Ctrl+Shift+Z)"
            aria-label="Redo ink stroke"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAdjustOpen((v) => !v)}
            aria-expanded={adjustOpen}
            title="Adjustable Pen Settings — size slider, palm rejection, auto-pen, snap shapes & ink-to-text"
            aria-label="Pen adjustments"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
              adjustOpen
                ? 'bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]'
                : 'text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          {onInsertBlankPage && (
            <button
              type="button"
              onClick={onInsertBlankPage}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              title="Insert blank page after current page"
              aria-label="Insert blank page"
            >
              <FilePlus2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            title="Compact pen bar"
            aria-label="Compact pen bar"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:text-[#DC2626] hover:bg-red-500/10 cursor-pointer"
            title="Close Pen Studio"
            aria-label="Close Pen Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expandable Favorites + Adjustments Drawer */}
      {adjustOpen && (
        <div className="w-[380px] max-w-[calc(100vw-20px)] rounded-xl bg-white/98 dark:bg-[#1A1C22]/98 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-2xl p-3.5 space-y-3 text-xs text-[#141B29] dark:text-slate-100">
          {/* Saved Favorite Pen Presets */}
          {favorites.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                Favorite Pens (tap to switch · right-click to remove)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {favorites.map((fav) => (
                  <button
                    key={fav.id}
                    type="button"
                    onClick={() => handleApplyFavorite(fav)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleRemoveFavorite(fav.id);
                    }}
                    className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-white/12 bg-slate-50 dark:bg-black/30 inline-flex items-center gap-1.5 hover:border-[#3B82F6] cursor-pointer"
                    title={`${fav.tool} · ${fav.width.toFixed(1)}px (right-click to remove)`}
                  >
                    <span
                      className="rounded-full border border-black/15"
                      style={{
                        width: Math.max(6, Math.min(14, fav.width * 1.4)),
                        height: Math.max(6, Math.min(14, fav.width * 1.4)),
                        backgroundColor: fav.color,
                      }}
                    />
                    <span className="capitalize text-[11px] font-mono tabular-nums">
                      {fav.width.toFixed(fav.tool === 'highlighter' ? 0 : 1)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Fine Size Slider */}
          {settings.tool !== 'lasso' && (
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">
                  {isEraser ? 'Eraser radius' : 'Fine stroke thickness'}
                </span>
                <span className="font-mono tabular-nums font-medium">
                  {thicknessVal.toFixed(isHighlighter || isEraser ? 0 : 1)}px
                </span>
              </div>
              <input
                type="range"
                min={thicknessMin}
                max={thicknessMax}
                step={thicknessStep}
                value={thicknessVal}
                onChange={(e) => handleThicknessChange(Number(e.target.value))}
                className="w-full accent-[#3B82F6] cursor-pointer"
                aria-label={isEraser ? 'Eraser radius' : 'Stroke thickness'}
              />
            </label>
          )}

          {/* Device & Ergonomic Toggles (Tablet & Laptop) */}
          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#E2E8F0] dark:border-white/10">
            <button
              type="button"
              onClick={() => onPatchSettings({shapeStraighten: !settings.shapeStraighten})}
              aria-pressed={settings.shapeStraighten}
              className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium border cursor-pointer ${
                settings.shapeStraighten
                  ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E2E8F0] dark:border-white/12 text-[#475569] dark:text-slate-300'
              }`}
            >
              <Shapes className="w-3.5 h-3.5 shrink-0" />
              <span>Snap shapes</span>
            </button>

            <button
              type="button"
              data-mouse-smooth-toggle="true"
              onClick={() => onPatchSettings({mouseSmoothing: !settings.mouseSmoothing})}
              aria-pressed={Boolean(settings.mouseSmoothing)}
              className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium border cursor-pointer ${
                settings.mouseSmoothing
                  ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E2E8F0] dark:border-white/12 text-[#475569] dark:text-slate-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Mouse smooth</span>
            </button>

            <button
              type="button"
              data-auto-pen-toggle="true"
              onClick={() =>
                onPatchSettings({autoActivateOnPen: !settings.autoActivateOnPen})
              }
              aria-pressed={Boolean(settings.autoActivateOnPen)}
              className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium border cursor-pointer ${
                settings.autoActivateOnPen
                  ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E2E8F0] dark:border-white/12 text-[#475569] dark:text-slate-300'
              }`}
            >
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>{settings.autoActivateOnPen ? 'Auto pen ON' : 'Pen to read'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onPatchSettings({
                  palmRejection: true,
                  fingerDraws: !settings.fingerDraws,
                })
              }
              aria-pressed={!settings.fingerDraws}
              className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium border cursor-pointer ${
                !settings.fingerDraws
                  ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E2E8F0] dark:border-white/12 text-[#475569] dark:text-slate-300'
              }`}
            >
              <Hand className="w-3.5 h-3.5 shrink-0" />
              <span>{settings.fingerDraws ? 'Touch draws' : 'Pen only (palm safe)'}</span>
            </button>
          </div>

          {/* Offline Ink-to-Text Controls */}
          {handwritingSettings && onUpdateHandwritingSettings && (
            <div
              data-stylus-ink-to-text-bar="true"
              className="flex flex-col gap-2 pt-2 border-t border-[#E2E8F0] dark:border-white/10"
            >
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateHandwritingSettings({enabled: !handwritingSettings.enabled})
                  }
                  className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold border cursor-pointer ${
                    handwritingSettings.enabled
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-[#E2E8F0] dark:border-white/12 text-[#334155] dark:text-slate-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ink to text</span>
                </button>
                <div className="flex items-center gap-0.5 rounded-lg border border-[#E2E8F0] dark:border-white/12 p-0.5 text-[10.5px]">
                  {(['manual', 'auto', 'write-box'] as HandwritingMode[]).map((m) => {
                    const active = handwritingSettings.enabled && handwritingSettings.mode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          onUpdateHandwritingSettings({enabled: true, mode: m})
                        }
                        className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        {m === 'manual' ? 'Lasso' : m === 'auto' ? 'Auto' : 'Box'}
                      </button>
                    );
                  })}
                </div>
                {onConvertPageInk && (
                  <button
                    type="button"
                    onClick={onConvertPageInk}
                    disabled={hwRecognizing || strokeCountOnPage === 0}
                    className="h-8 px-2 rounded-lg text-[10.5px] font-semibold bg-[#2563EB] text-white disabled:opacity-40 cursor-pointer"
                  >
                    Convert page
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#5A6578] dark:text-slate-400">
                <div className="flex items-center gap-1">
                  {(['raw', 'neat'] as const).map((dm) => {
                    const active = (handwritingSettings.displayMode ?? 'raw') === dm;
                    return (
                      <button
                        key={dm}
                        type="button"
                        onClick={() => onUpdateHandwritingSettings({displayMode: dm})}
                        className={`px-2 py-0.5 rounded border text-[10.5px] cursor-pointer ${
                          active
                            ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] border-transparent'
                            : 'border-[#E2E8F0] dark:border-white/12'
                        }`}
                      >
                        {dm === 'raw' ? 'Raw' : 'Neat'}
                      </button>
                    );
                  })}
                  {onOpenWriteBox && (
                    <button
                      type="button"
                      onClick={onOpenWriteBox}
                      className="px-2 py-0.5 rounded border border-[#E2E8F0] dark:border-white/12 cursor-pointer"
                    >
                      Write box
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateHandwritingSettings({
                        keepOriginalInkVisible: !handwritingSettings.keepOriginalInkVisible,
                      })
                    }
                    className="w-6 h-6 rounded border border-[#E2E8F0] dark:border-white/12 inline-flex items-center justify-center cursor-pointer"
                    title="Toggle original ink visibility after conversion"
                  >
                    {handwritingSettings.keepOriginalInkVisible ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                  </button>
                </div>

                <span className="truncate">
                  {hwRecognizing ? (
                    <span className="text-[#3B82F6] inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Converting…
                    </span>
                  ) : hwWriteTooLarge ? (
                    'Write smaller'
                  ) : hwStatusNote ? (
                    hwStatusNote
                  ) : hasStrongHwEngine ? (
                    activeHwEngineLabel ?? 'Ready'
                  ) : (
                    'Offline EN/HI print'
                  )}
                </span>
              </div>

              {!hasStrongHwEngine && onOpenHandwritingSettings && (
                <button
                  type="button"
                  onClick={onOpenHandwritingSettings}
                  className="self-start text-[10.5px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Handwriting settings
                </button>
              )}
            </div>
          )}

          {strokeCountOnPage > 0 && (
            <div className="text-[10.5px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
              {strokeCountOnPage} {strokeCountOnPage === 1 ? 'stroke' : 'strokes'} on page
            </div>
          )}
        </div>
      )}
    </div>
  );
};
