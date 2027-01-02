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
  RotateCcw,
  Shapes,
  Sparkles,
  Star,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  LASER_COLOR_PRESETS,
  LASER_SIZE_PRESETS,
} from '../engines/laserPointerEngine';
import {
  STYLUS_HIGHLIGHTER_COLORS,
  STYLUS_PEN_COLORS,
} from '../engines/stylusInkEngine';
import type {
  HandwritingMode,
  HandwritingSettings,
  LaserPointerMode,
  LaserPointerSettings,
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
  'pen' | 'highlighter' | 'eraser' | 'laser',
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
  laser: LASER_SIZE_PRESETS.map((p, idx) => ({
    id: p.id,
    label: p.label,
    value: p.radius,
    dotPx: idx === 0 ? 5 : idx === 1 ? 8 : 12,
  })),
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

type StudioSlot = 'text' | 'pen' | 'highlighter' | 'eraser' | 'lasso' | 'laser';

const StudioToolIcon: React.FC<{
  slot: StudioSlot;
  subTool: StylusTool;
  color: string;
  active: boolean;
}> = ({slot, subTool, color, active}) => {
  if (slot === 'text') {
    return <Type className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
  if (slot === 'pen') {
    if (subTool === 'pencil') {
      return (
        <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
          <rect x="8.5" y="2" width="7" height="16" rx="1" fill="#64748b" stroke="#cbd5e1" strokeWidth="0.9" />
          <polygon points="8.5,18 15.5,18 12,26" fill="#fde68a" />
          <polygon points="10.8,22.8 13.2,22.8 12,26" fill={color} />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <path d="M8 2h8v14l-4 10-4-10V2z" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
        <path d="M9.5 16h5l-2.5 9-2.5-9z" fill="#e2e8f0" />
        <rect x="8" y="2" width="8" height="4" rx="1" fill={color} />
        {active && <circle cx="12" cy="11" r="1.4" fill="#fff" opacity="0.9" />}
      </svg>
    );
  }
  if (slot === 'highlighter') {
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <rect x="7" y="2" width="10" height="16" rx="1.5" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
        <polygon points="8,18 16,18 14.5,25 9.5,23.2" fill={color} />
        <rect x="7" y="13" width="10" height="3" fill={color} />
      </svg>
    );
  }
  if (slot === 'eraser') {
    const isArea = subTool === 'eraser-area';
    return (
      <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
        <rect x="6.5" y="4" width="11" height="15" rx="1.5" fill={isArea ? '#94a3b8' : '#334155'} stroke="#cbd5e1" strokeWidth="0.9" />
        <rect x="6.5" y="18" width="11" height="6.5" rx="2" fill="#f4a99b" />
        {isArea && (
          <line x1="8" y1="9" x2="16" y2="14" stroke="#f8fafc" strokeWidth="1.2" strokeDasharray="2 1.5" />
        )}
      </svg>
    );
  }
  if (slot === 'lasso') {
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
  // Standalone Glowing Laser Pointer nib
  return (
    <svg viewBox="0 0 24 28" className="w-5 h-6 shrink-0" aria-hidden="true">
      <rect x="8.5" y="2" width="7" height="14" rx="1.2" fill="#cbd5e1" stroke="#475569" strokeWidth="0.9" />
      <polygon points="9.5,16 14.5,16 13,22 11,22" fill={color} />
      <circle cx="12" cy="24" r="2.8" fill={color} opacity="0.55" />
      <circle cx="12" cy="24" r="1.25" fill="#ffffff" />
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
  onActivateTextTool?: () => void;
  textToolActive?: boolean;
  onToggleLaser?: () => void;
  laserActive?: boolean;
  laserSettings?: LaserPointerSettings;
  onPatchLaserSettings?: (patch: Partial<LaserPointerSettings>) => void;
  onResetLaserSettings?: () => void;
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

export const StylusToolbar: React.FC<StylusToolbarProps> = ({
  settings,
  canUndo,
  canRedo,
  strokeCountOnPage,
  onPatchSettings,
  onUndo,
  onRedo,
  onInsertBlankPage,
  onActivateTextTool,
  textToolActive = false,
  onToggleLaser,
  laserActive = false,
  laserSettings,
  onPatchLaserSettings,
  onResetLaserSettings,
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
  const [popoverSlot, setPopoverSlot] = useState<StudioSlot | 'favorites' | null>(null);
  const [showMorePenOptions, setShowMorePenOptions] = useState(false);
  const [favorites, setFavorites] = useState<PenFavoritePreset[]>(loadPenFavorites);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lastPenVariantRef = useRef<'pen' | 'pencil'>(
    settings.tool === 'pencil' ? 'pencil' : 'pen'
  );
  const lastEraserVariantRef = useRef<'eraser-stroke' | 'eraser-area'>(
    settings.tool === 'eraser-area' ? 'eraser-area' : 'eraser-stroke'
  );

  useEffect(() => {
    if (settings.tool === 'pen' || settings.tool === 'pencil') {
      lastPenVariantRef.current = settings.tool;
    } else if (settings.tool === 'eraser-stroke' || settings.tool === 'eraser-area') {
      lastEraserVariantRef.current = settings.tool;
    }
  }, [settings.tool]);

  useEffect(() => {
    if (!popoverSlot) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setPopoverSlot(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPopoverSlot(null);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [popoverSlot]);

  const isLaserActive = laserActive || settings.tool === 'laser';
  const activeSlot: StudioSlot = isLaserActive
    ? 'laser'
    : textToolActive
      ? 'text'
      : settings.tool === 'highlighter'
        ? 'highlighter'
        : settings.tool === 'eraser-stroke' || settings.tool === 'eraser-area'
          ? 'eraser'
          : settings.tool === 'lasso'
            ? 'lasso'
            : 'pen';

  const isHighlighter = activeSlot === 'highlighter';
  const isEraser = activeSlot === 'eraser';
  const isLasso = activeSlot === 'lasso';
  const isLaser = activeSlot === 'laser';

  const laserColor = laserSettings?.color ?? '#2997FF';
  const laserRadius = laserSettings?.radius ?? 7;
  const laserGlow = laserSettings?.glow ?? 20;
  const laserOpacity = laserSettings?.opacity ?? 0.98;
  const laserFadeMs = laserSettings?.fadeTimeMs ?? 1400;
  const laserMode = laserSettings?.mode ?? 'trail';

  const activeColor = isLaser
    ? laserColor
    : isHighlighter
      ? settings.highlighterColor
      : settings.color;

  const palette = isLaser
    ? LASER_COLOR_PRESETS.map((c, idx) => ({id: `lz-${idx}`, label: c.name, hex: c.hex}))
    : isHighlighter
      ? STYLUS_HIGHLIGHTER_COLORS
      : [
          ...NOTEIN_PEN_COLORS,
          ...STYLUS_PEN_COLORS.filter(
            (c) => !NOTEIN_PEN_COLORS.some((n) => n.hex.toLowerCase() === c.hex.toLowerCase())
          ),
        ].slice(0, 10);

  const thicknessCategory: 'pen' | 'highlighter' | 'eraser' | 'laser' = isLaser
    ? 'laser'
    : isHighlighter
      ? 'highlighter'
      : isEraser
        ? 'eraser'
        : 'pen';

  const thicknessVal = isLaser
    ? laserRadius
    : isHighlighter
      ? settings.highlighterWidth
      : isEraser
        ? settings.eraserRadius
        : settings.width;

  const thicknessMin = isLaser ? 4 : isHighlighter ? 10 : isEraser ? 8 : 0.8;
  const thicknessMax = isLaser ? 24 : isHighlighter ? 36 : isEraser ? 40 : 18;
  const thicknessStep = isLaser || isHighlighter || isEraser ? 1 : 0.2;

  const handleThicknessChange = (val: number) => {
    if (isLaser) onPatchLaserSettings?.({radius: Math.round(val)});
    else if (isHighlighter) onPatchSettings({highlighterWidth: val});
    else if (isEraser) onPatchSettings({eraserRadius: val});
    else onPatchSettings({width: val});
  };

  const handleColorSelect = (hex: string) => {
    if (isLaser) {
      onPatchLaserSettings?.({color: hex});
    } else if (isHighlighter) {
      onPatchSettings({highlighterColor: hex});
    } else {
      onPatchSettings({color: hex});
    }
  };

  const handleToolButtonClick = (slot: StudioSlot) => {
    if (slot === 'text') {
      setPopoverSlot(null);
      onActivateTextTool?.();
      return;
    }

    if (activeSlot === slot) {
      // Tapping an ALREADY-active tool opens/closes its compact anchored settings popover
      setPopoverSlot((prev) => (prev === slot ? null : slot));
      return;
    }

    setPopoverSlot(null);
    if (slot === 'laser') {
      if (!laserActive && onToggleLaser) {
        onToggleLaser();
      } else {
        onPatchSettings({tool: 'laser'});
      }
      return;
    }

    if (laserActive && onToggleLaser) {
      // Leaving laser cleanly turns laser off before activating ink/eraser/lasso
      onToggleLaser();
    }

    if (slot === 'pen') {
      onPatchSettings({tool: lastPenVariantRef.current});
    } else if (slot === 'highlighter') {
      onPatchSettings({tool: 'highlighter'});
    } else if (slot === 'eraser') {
      onPatchSettings({tool: lastEraserVariantRef.current});
    } else if (slot === 'lasso') {
      onPatchSettings({tool: 'lasso'});
    }
  };

  const handleSaveFavorite = () => {
    if (isLasso || isEraser || isLaser) return;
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
    setPopoverSlot('favorites');
  };

  const handleApplyFavorite = (fav: PenFavoritePreset) => {
    if (laserActive && onToggleLaser) {
      onToggleLaser();
    }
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
    setPopoverSlot(null);
  };

  const handleRemoveFavorite = (id: string) => {
    const updated = favorites.filter((f) => f.id !== id);
    setFavorites(updated);
    savePenFavorites(updated);
  };

  const penOnlyActive = settings.palmRejection && !settings.fingerDraws;

  const renderPalmRejectionToggle = () => (
    <div
      className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px]"
      role="group"
      aria-label="Input mode"
    >
      <button
        type="button"
        data-palm-rejection-pans="true"
        onClick={() => onPatchSettings({palmRejection: true, fingerDraws: false})}
        aria-pressed={penOnlyActive}
        className={`flex-1 h-7 px-2 rounded-md inline-flex items-center justify-center gap-1 font-medium cursor-pointer whitespace-nowrap transition-colors ${
          penOnlyActive
            ? 'bg-[#2563EB] text-white shadow-sm'
            : 'text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
        }`}
      >
        <Hand className="w-3 h-3 shrink-0" />
        <span>Pen only</span>
      </button>
      <button
        type="button"
        data-palm-rejection-draws="true"
        onClick={() => onPatchSettings({palmRejection: false, fingerDraws: true})}
        aria-pressed={!penOnlyActive}
        className={`flex-1 h-7 px-2.5 rounded-md inline-flex items-center justify-center font-medium cursor-pointer whitespace-nowrap transition-colors ${
          !penOnlyActive
            ? 'bg-[#2563EB] text-white shadow-sm'
            : 'text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
        }`}
      >
        <span>Touch draws</span>
      </button>
    </div>
  );

  if (collapsed) {
    return (
      <div
        ref={rootRef}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#1E2025]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-lg select-none"
        role="toolbar"
        aria-label="Studio toolbar (collapsed)"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="h-8 px-2 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
          title="Expand Studio toolbar"
        >
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{backgroundColor: activeColor}}
          />
          <span>{isLaser ? 'Laser' : 'Tools'}</span>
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
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
          title="Close toolbar"
          aria-label="Close toolbar"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const slots: Array<{id: StudioSlot; label: string; title: string}> = [
    {id: 'text', label: 'Text (T)', title: 'Text tool (T) — edit or add typed text'},
    {id: 'pen', label: 'Pen', title: 'Pen (tap again for nib, size & palm rejection)'},
    {id: 'highlighter', label: 'Highlighter', title: 'Highlighter (tap again for size & palm rejection)'},
    {id: 'eraser', label: 'Eraser', title: 'Eraser (tap again for Stroke/Area mode & radius)'},
    {id: 'lasso', label: 'Lasso', title: 'Lasso select (tap again for Loop/Box mode)'},
    {id: 'laser', label: 'Laser', title: 'Standalone Neon Laser Pointer (tap again for fade time & glow)'},
  ];

  return (
    <div
      ref={rootRef}
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px)] flex flex-col items-center gap-2 select-none"
      role="toolbar"
      aria-label="NoteIn-style Studio Toolbar"
    >
      {/* Single-Row Horizontal Studio Toolbar: Text (T) | Pen | Highlighter | Eraser | Lasso | Laser | Swatches | ★ | 3 Dots */}
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/95 dark:bg-[#1E2025]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-[0_8px_28px_rgba(0,0,0,0.28)] max-w-full overflow-x-auto no-scrollbar">
        {/* Exact 6 Top-Level Tools */}
        <div className="flex items-center gap-0.5 shrink-0">
          {slots.map(({id, label, title}) => {
            const isActive = activeSlot === id;
            const iconColor =
              id === 'highlighter'
                ? settings.highlighterColor
                : id === 'laser'
                  ? laserColor
                  : settings.color;
            return (
              <React.Fragment key={id}>
                <button
                  type="button"
                  data-studio-tool={id}
                  onClick={() => handleToolButtonClick(id)}
                  title={title}
                  aria-label={label}
                  aria-pressed={isActive}
                  className={`h-10 w-9 sm:w-10 rounded-lg inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#2563EB]/25 ring-1 ring-[#3B82F6]/80 text-[#2563EB] dark:text-[#60A5FA] -translate-y-0.5 shadow-sm'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  <StudioToolIcon
                    slot={id}
                    subTool={
                      id === 'pen'
                        ? lastPenVariantRef.current
                        : id === 'eraser'
                          ? lastEraserVariantRef.current
                          : settings.tool
                    }
                    color={iconColor}
                    active={isActive}
                  />
                </button>
                {id === 'text' && (
                  <div className="h-6 w-px bg-[#E2E8F0] dark:bg-white/12 mx-0.5 shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>

        <div className="h-6 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* Compact Row of 8–10 Inline Color Swatches + ★ Favorite Presets */}
        <div className="flex items-center gap-1 shrink-0">
          {palette.map((c) => {
            const selected =
              !isEraser && !isLasso && activeColor.toLowerCase() === c.hex.toLowerCase();
            return (
              <button
                key={c.id}
                type="button"
                disabled={isEraser || isLasso}
                onClick={() => handleColorSelect(c.hex)}
                className={`w-[21px] h-[21px] rounded-sm border transition-transform cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-default ${
                  c.hex.toLowerCase() === '#ffffff'
                    ? 'border-slate-300 dark:border-white/30'
                    : 'border-black/15 dark:border-white/15'
                } ${
                  selected
                    ? 'ring-2 ring-offset-1 ring-[#3B82F6] dark:ring-offset-[#1E2025] scale-110'
                    : 'hover:scale-110'
                }`}
                style={{backgroundColor: c.hex}}
                title={isLaser ? `Laser colour ${c.label}` : c.label}
                aria-label={isLaser ? `Laser colour ${c.label}` : `Colour ${c.label}`}
              />
            );
          })}
          <button
            type="button"
            onClick={() =>
              isLaser || isEraser || isLasso
                ? setPopoverSlot((prev) => (prev === 'favorites' ? null : 'favorites'))
                : handleSaveFavorite()
            }
            title={
              isLaser || isEraser || isLasso
                ? 'Open saved pen favorites'
                : 'Save current pen preset to Favorites'
            }
            aria-label="Favorite pen presets"
            aria-pressed={popoverSlot === 'favorites'}
            className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer shrink-0 ${
              popoverSlot === 'favorites'
                ? 'text-amber-500 bg-amber-500/15'
                : 'text-[#64748B] dark:text-slate-300 hover:text-amber-500 hover:bg-amber-500/10'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-6 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* 3 Quick Thickness Dots */}
        <div
          className="flex items-center gap-1 shrink-0"
          role="group"
          aria-label="Quick thickness dots"
        >
          {THICKNESS_DOTS[thicknessCategory].map((dot) => {
            const isSelected =
              !isLasso &&
              Math.abs(thicknessVal - dot.value) <=
                (thicknessCategory === 'pen' ? 0.9 : 2.5);
            return (
              <button
                key={dot.id}
                type="button"
                disabled={isLasso}
                onClick={() => {
                  if (isSelected) {
                    setPopoverSlot((prev) => (prev === activeSlot ? null : activeSlot));
                  } else {
                    handleThicknessChange(dot.value);
                  }
                }}
                title={`${dot.label} — tap active dot to fine-tune`}
                aria-label={`${dot.label} thickness`}
                aria-pressed={isSelected}
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-default ${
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

        <div className="h-6 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* Compact Undo / Redo / Collapse / Close */}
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
            title="Collapse toolbar"
            aria-label="Collapse toolbar"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:text-[#DC2626] hover:bg-red-500/10 cursor-pointer"
            title="Close Studio toolbar"
            aria-label="Close Studio toolbar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Anchored Per-Tool Settings Popover (opens when tapping an already-active tool or ★) */}
      {popoverSlot && (
        <div
          data-studio-popover={popoverSlot}
          className="w-[320px] max-w-[calc(100vw-20px)] max-h-[calc(100dvh-160px)] overflow-y-auto rounded-xl bg-white/98 dark:bg-[#1A1C22]/98 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-2xl p-3 space-y-2.5 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold capitalize">
              {popoverSlot === 'favorites'
                ? 'Saved Pen Favorites'
                : popoverSlot === 'laser'
                  ? 'Glowing Laser Pointer Settings'
                  : popoverSlot === 'pen' || popoverSlot === 'highlighter'
                    ? 'Pen & Highlighter'
                    : `${popoverSlot} Settings`}
            </span>
            <button
              type="button"
              onClick={() => setPopoverSlot(null)}
              className="w-6 h-6 rounded-md inline-flex items-center justify-center text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Close tool popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {popoverSlot === 'favorites' && (
            <div className="space-y-2">
              {favorites.length === 0 ? (
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Pick a pen color &amp; size, then tap the star icon to save a quick preset.
                </p>
              ) : (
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
              )}
            </div>
          )}

          {(popoverSlot === 'pen' || popoverSlot === 'highlighter') && (
            <div className="space-y-2.5">
              {/* 1. Style: Pen / Pencil (plus Highlighter switch so either tool opens the exact same panel) */}
              <div className="space-y-1">
                <div className="text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400">
                  Style
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px]">
                  {(
                    [
                      {id: 'pen', label: 'Pen'},
                      {id: 'pencil', label: 'Pencil'},
                      {id: 'highlighter', label: 'Highlighter'},
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        onPatchSettings({tool: v.id});
                        setPopoverSlot(v.id === 'highlighter' ? 'highlighter' : 'pen');
                      }}
                      aria-pressed={settings.tool === v.id}
                      className={`flex-1 h-7 rounded-md font-medium cursor-pointer transition-colors ${
                        settings.tool === v.id
                          ? 'bg-[#2563EB] text-white shadow-sm'
                          : 'text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Colour swatches */}
              <div className="space-y-1">
                <div className="text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400">
                  Colour
                </div>
                <div className="flex items-center flex-wrap gap-1.5">
                  {palette.map((c) => {
                    const selected = activeColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={`pop-${c.id}`}
                        type="button"
                        onClick={() => handleColorSelect(c.hex)}
                        aria-label={`Colour ${c.label}`}
                        title={c.label}
                        className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                          c.hex.toLowerCase() === '#ffffff'
                            ? 'border-slate-300 dark:border-white/30'
                            : 'border-black/15 dark:border-white/15'
                        } ${
                          selected
                            ? 'ring-2 ring-offset-1 ring-[#3B82F6] dark:ring-offset-[#1A1C22] scale-110'
                            : 'hover:scale-105'
                        }`}
                        style={{backgroundColor: c.hex}}
                      />
                    );
                  })}
                </div>
              </div>

              {/* 3. Thickness slider */}
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#5A6578] dark:text-slate-400">Thickness</span>
                  <span className="font-mono tabular-nums">
                    {isHighlighter
                      ? `${settings.highlighterWidth}px`
                      : `${settings.width.toFixed(1)}px`}
                  </span>
                </div>
                <input
                  type="range"
                  min={isHighlighter ? 10 : 0.8}
                  max={isHighlighter ? 36 : 18}
                  step={isHighlighter ? 1 : 0.2}
                  value={isHighlighter ? settings.highlighterWidth : settings.width}
                  onChange={(e) => handleThicknessChange(Number(e.target.value))}
                  className="w-full accent-[#3B82F6] cursor-pointer"
                />
              </label>

              {/* 4. Shape straightening */}
              <button
                type="button"
                onClick={() => onPatchSettings({shapeStraighten: !settings.shapeStraighten})}
                aria-pressed={settings.shapeStraighten}
                className={`w-full h-8 px-2.5 rounded-lg inline-flex items-center justify-between text-[11px] font-medium border cursor-pointer transition-colors ${
                  settings.shapeStraighten
                    ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                    : 'border-[#E2E8F0] dark:border-white/12 text-[#334155] dark:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Shapes className="w-3.5 h-3.5" />
                  <span>Shape straightening</span>
                </span>
                <span className="text-[10px] font-semibold">
                  {settings.shapeStraighten ? 'On' : 'Off'}
                </span>
              </button>

              {/* 5. Pen only / Touch draws */}
              {renderPalmRejectionToggle()}

              {/* Secondary pen & ink-to-text controls tucked cleanly below (zero features removed) */}
              <div className="pt-1 border-t border-[#E2E8F0] dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setShowMorePenOptions((v) => !v)}
                  className="w-full flex items-center justify-between py-1 text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                  aria-expanded={showMorePenOptions}
                >
                  <span>More options (Smooth, Auto pen, Ink to text)</span>
                  {showMorePenOptions ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {showMorePenOptions && (
                  <div className="pt-2 space-y-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        data-mouse-smooth-toggle="true"
                        onClick={() =>
                          onPatchSettings({mouseSmoothing: !settings.mouseSmoothing})
                        }
                        aria-pressed={Boolean(settings.mouseSmoothing)}
                        className={`h-8 px-2 rounded-lg inline-flex items-center justify-center gap-1 text-[10.5px] font-medium border cursor-pointer ${
                          settings.mouseSmoothing
                            ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                            : 'border-[#E2E8F0] dark:border-white/12'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Smooth</span>
                      </button>
                      <button
                        type="button"
                        data-auto-pen-toggle="true"
                        onClick={() =>
                          onPatchSettings({autoActivateOnPen: !settings.autoActivateOnPen})
                        }
                        aria-pressed={Boolean(settings.autoActivateOnPen)}
                        className={`h-8 px-2 rounded-lg inline-flex items-center justify-center gap-1 text-[10.5px] font-medium border cursor-pointer ${
                          settings.autoActivateOnPen
                            ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                            : 'border-[#E2E8F0] dark:border-white/12'
                        }`}
                      >
                        <PenTool className="w-3 h-3" />
                        <span>Auto pen</span>
                      </button>
                    </div>

                    {handwritingSettings && onUpdateHandwritingSettings && (
                      <div
                        data-stylus-ink-to-text-bar="true"
                        className="flex flex-col gap-1.5 pt-2 border-t border-[#E2E8F0] dark:border-white/10"
                      >
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateHandwritingSettings({
                                enabled: !handwritingSettings.enabled,
                              })
                            }
                            className={`h-7 px-2 rounded-lg inline-flex items-center gap-1 text-[10.5px] font-semibold border cursor-pointer ${
                              handwritingSettings.enabled
                                ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                                : 'border-[#E2E8F0] dark:border-white/12'
                            }`}
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Ink to text</span>
                          </button>
                          <div className="flex items-center gap-0.5 rounded-lg border border-[#E2E8F0] dark:border-white/12 p-0.5 text-[10px]">
                            {(['manual', 'auto', 'write-box'] as HandwritingMode[]).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  onUpdateHandwritingSettings({enabled: true, mode: m})
                                }
                                className={`px-1.5 py-0.5 rounded font-medium cursor-pointer ${
                                  handwritingSettings.enabled &&
                                  handwritingSettings.mode === m
                                    ? 'bg-[#2563EB] text-white'
                                    : 'text-[#5A6578] dark:text-slate-300'
                                }`}
                              >
                                {m === 'manual' ? 'Lasso' : m === 'auto' ? 'Auto' : 'Box'}
                              </button>
                            ))}
                          </div>
                          {onConvertPageInk && (
                            <button
                              type="button"
                              onClick={onConvertPageInk}
                              disabled={hwRecognizing || strokeCountOnPage === 0}
                              className="h-7 px-2 rounded-lg text-[10px] font-semibold bg-[#2563EB] text-white disabled:opacity-40 cursor-pointer"
                            >
                              Convert
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#5A6578] dark:text-slate-400">
                          <div className="flex items-center gap-1">
                            {(['raw', 'neat'] as const).map((dm) => (
                              <button
                                key={dm}
                                type="button"
                                onClick={() =>
                                  onUpdateHandwritingSettings({displayMode: dm})
                                }
                                className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                                  (handwritingSettings.displayMode ?? 'raw') === dm
                                    ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] border-transparent'
                                    : 'border-[#E2E8F0] dark:border-white/12'
                                }`}
                              >
                                {dm === 'raw' ? 'Raw' : 'Neat'}
                              </button>
                            ))}
                            {onOpenWriteBox && (
                              <button
                                type="button"
                                onClick={onOpenWriteBox}
                                className="px-1.5 py-0.5 rounded border border-[#E2E8F0] dark:border-white/12 cursor-pointer"
                              >
                                Write box
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateHandwritingSettings({
                                  keepOriginalInkVisible:
                                    !handwritingSettings.keepOriginalInkVisible,
                                })
                              }
                              className="w-6 h-5 rounded border border-[#E2E8F0] dark:border-white/12 inline-flex items-center justify-center cursor-pointer"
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
                              'Offline EN/HI'
                            )}
                          </span>
                        </div>
                        {!hasStrongHwEngine && onOpenHandwritingSettings && (
                          <button
                            type="button"
                            onClick={onOpenHandwritingSettings}
                            className="self-start text-[10px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                          >
                            Handwriting settings
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {popoverSlot === 'eraser' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onPatchSettings({tool: 'eraser-stroke'})}
                  className={`flex-1 h-7 rounded-md font-medium cursor-pointer ${
                    settings.tool === 'eraser-stroke'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  Stroke Eraser
                </button>
                <button
                  type="button"
                  onClick={() => onPatchSettings({tool: 'eraser-area'})}
                  className={`flex-1 h-7 rounded-md font-medium cursor-pointer ${
                    settings.tool === 'eraser-area'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  Area Eraser
                </button>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#5A6578] dark:text-slate-400">Eraser radius</span>
                  <span className="font-mono tabular-nums">{settings.eraserRadius}px</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={40}
                  step={1}
                  value={settings.eraserRadius}
                  onChange={(e) => handleThicknessChange(Number(e.target.value))}
                  className="w-full accent-[#3B82F6] cursor-pointer"
                />
              </label>
              {renderPalmRejectionToggle()}
            </div>
          )}

          {popoverSlot === 'lasso' && (
            <div className="space-y-2.5">
              <div
                data-stylus-selection-mode-toggle="true"
                className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => onPatchSettings({selectionMode: 'lasso'})}
                  aria-pressed={(settings.selectionMode ?? 'lasso') === 'lasso'}
                  className={`flex-1 h-7 px-2 rounded-md inline-flex items-center justify-center gap-1 font-medium cursor-pointer ${
                    (settings.selectionMode ?? 'lasso') === 'lasso'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <Lasso className="w-3.5 h-3.5" />
                  <span>Loop Select</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPatchSettings({selectionMode: 'rect'})}
                  aria-pressed={settings.selectionMode === 'rect'}
                  className={`flex-1 h-7 px-2 rounded-md inline-flex items-center justify-center gap-1 font-medium cursor-pointer ${
                    settings.selectionMode === 'rect'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <BoxSelect className="w-3.5 h-3.5" />
                  <span>Box Select</span>
                </button>
              </div>
              {renderPalmRejectionToggle()}
            </div>
          )}

          {popoverSlot === 'laser' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px]">
                {(
                  [
                    {id: 'trail', label: 'Neon Trail'},
                    {id: 'dot', label: 'Laser Dot'},
                    {id: 'reading-line', label: 'Reading Line'},
                  ] as Array<{id: LaserPointerMode; label: string}>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onPatchLaserSettings?.({mode: m.id})}
                    className={`flex-1 h-7 rounded-md font-medium cursor-pointer ${
                      laserMode === m.id
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#5A6578] dark:text-slate-400">Beam size</span>
                  <span className="font-mono tabular-nums">{laserRadius}px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={24}
                  step={1}
                  value={laserRadius}
                  onChange={(e) =>
                    onPatchLaserSettings?.({radius: Number(e.target.value)})
                  }
                  className="w-full accent-[#2997FF] cursor-pointer"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#5A6578] dark:text-slate-400">Fade time</span>
                  <span className="font-mono tabular-nums">
                    {(laserFadeMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={800}
                  max={3000}
                  step={100}
                  value={Math.max(800, Math.min(3000, laserFadeMs))}
                  onChange={(e) =>
                    onPatchLaserSettings?.({fadeTimeMs: Number(e.target.value)})
                  }
                  className="w-full accent-[#2997FF] cursor-pointer"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#5A6578] dark:text-slate-400">Glow</span>
                    <span className="font-mono tabular-nums">{laserGlow}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={2}
                    value={laserGlow}
                    onChange={(e) =>
                      onPatchLaserSettings?.({glow: Number(e.target.value)})
                    }
                    className="w-full accent-[#2997FF] cursor-pointer"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#5A6578] dark:text-slate-400">Opacity</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(laserOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={laserOpacity}
                    onChange={(e) =>
                      onPatchLaserSettings?.({opacity: Number(e.target.value)})
                    }
                    className="w-full accent-[#2997FF] cursor-pointer"
                  />
                </label>
              </div>
              {renderPalmRejectionToggle()}
              {onResetLaserSettings && (
                <button
                  type="button"
                  onClick={onResetLaserSettings}
                  className="h-7 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-white/12 text-[10.5px] font-medium inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset laser defaults</span>
                </button>
              )}
            </div>
          )}

          {strokeCountOnPage > 0 && popoverSlot !== 'laser' && popoverSlot !== 'favorites' && (
            <div className="text-[10.5px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
              {strokeCountOnPage} {strokeCountOnPage === 1 ? 'stroke' : 'strokes'} on page
            </div>
          )}
        </div>
      )}
    </div>
  );
};
