import {FloatingPanel} from './FloatingPanel';
import {
  BoxSelect,
  ChevronDown,
  ChevronUp,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  Hand,
  Highlighter,
  Lasso,
  Loader2,
  Pencil,
  PenLine,
  PenTool,
  Redo2,
  Scissors,
  Shapes,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import React, {useState} from 'react';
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

interface StylusToolbarProps {
  settings: StylusSettings;
  canUndo: boolean;
  canRedo: boolean;
  strokeCountOnPage: number;
  onPatchSettings: (patch: Partial<StylusSettings>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onInsertBlankPage?: () => void;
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
  icon: typeof PenLine;
  title: string;
}> = [
  {id: 'pen', label: 'Pen', icon: PenLine, title: 'Pressure-sensitive Pen'},
  {id: 'pencil', label: 'Pencil', icon: Pencil, title: 'Graphite Pencil'},
  {
    id: 'highlighter',
    label: 'Marker',
    icon: Highlighter,
    title: 'Translucent Highlighter (multiply)',
  },
  {
    id: 'eraser-stroke',
    label: 'Stroke',
    icon: Eraser,
    title: 'Stroke Eraser — removes whole strokes on contact',
  },
  {
    id: 'eraser-area',
    label: 'Area',
    icon: Scissors,
    title: 'Area Eraser — trims parts of strokes cleanly',
  },
  {
    id: 'lasso',
    label: 'Lasso',
    icon: Lasso,
    title: 'Lasso — circle strokes to move, recolor, or delete',
  },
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

  const isHighlighter = settings.tool === 'highlighter';
  const isEraser =
    settings.tool === 'eraser-stroke' || settings.tool === 'eraser-area';
  const activeColor = isHighlighter
    ? settings.highlighterColor
    : settings.color;
  const palette = isHighlighter ? STYLUS_HIGHLIGHTER_COLORS : STYLUS_PEN_COLORS;

  const thicknessVal = isHighlighter
    ? settings.highlighterWidth
    : isEraser
      ? settings.eraserRadius
      : settings.width;
  const thicknessMin = isHighlighter ? 10 : isEraser ? 8 : 1;
  const thicknessMax = isHighlighter ? 34 : isEraser ? 36 : 16;
  const thicknessStep = isHighlighter || isEraser ? 1 : 0.4;

  const handleThicknessChange = (val: number) => {
    if (isHighlighter) onPatchSettings({highlighterWidth: val});
    else if (isEraser) onPatchSettings({eraserRadius: val});
    else onPatchSettings({width: val});
  };

  if (collapsed) {
    return (
      <FloatingPanel
        panelId="stylus-options"
        title="Stylus & Pen"
        defaultWidth={240}
        defaultHeight={88}
        defaultPosition={{x: 24, y: 128}}
        onClose={onClose}
        collapsible={false}
      >
      <div
        className="flex items-center gap-1.5 px-2.5 py-1.5"
        role="toolbar"
        aria-label="Stylus Doodle (collapsed)"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="min-h-[36px] px-2 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          title="Expand Stylus Doodle bar"
        >
          <PenLine className="w-3.5 h-3.5 text-[#D93025]" />
          <span>Stylus</span>
          <ChevronUp className="w-3.5 h-3.5 text-[#5A6578]" />
        </button>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
          title="Undo ink"
          aria-label="Undo ink"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
          title="Exit Stylus Doodle"
          aria-label="Exit Stylus Doodle"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      </FloatingPanel>
    );
  }

  return (
    <FloatingPanel
      panelId="stylus-options"
      title="Stylus & Pen"
      defaultWidth={404}
      minWidth={340}
      resizable={false}
      defaultPosition={{x: 56, y: 132}}
      onClose={onClose}
    >
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="px-2.5 py-2 flex flex-col gap-1.5 select-none"
      role="toolbar"
      aria-label="Stylus Doodle tools"
    >
      {/* Row 1: Brush / Eraser / Lasso tools + Undo/Redo + Blank Page */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#E2E8F0] dark:border-[#283347]">
          {TOOL_ITEMS.map(({id, label, icon: Icon, title}) => {
            const isActive = settings.tool === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onPatchSettings({tool: id})}
                className={`min-h-[38px] sm:min-h-[34px] px-2 sm:px-2.5 rounded-lg inline-flex items-center gap-1 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#D93025] text-white'
                    : 'text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={`${label} — ${title}`}
                aria-label={label}
                aria-pressed={isActive}
              >
                <Icon className="w-4 h-4 shrink-0" />
              </button>
            );
          })}
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#E2E8F0] dark:border-[#283347]">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer shrink-0"
            title="Undo ink stroke (Ctrl+Z)"
            aria-label="Undo ink stroke"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer shrink-0"
            title="Redo ink stroke (Ctrl+Shift+Z)"
            aria-label="Redo ink stroke"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Insert Blank Page for freehand sketching */}
        {onInsertBlankPage && (
          <button
            type="button"
            onClick={onInsertBlankPage}
            className="min-h-[38px] sm:min-h-[34px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            title="Insert a blank page after the current page to sketch freely"
            aria-label="Insert blank page"
          >
            <FilePlus2 className="w-4 h-4 text-[#D93025]" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 ml-auto"
          title="Compact Stylus bar"
          aria-label="Compact Stylus bar"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {/* Row 2: Colours, Thickness, Shape Snap & Palm Rejection / Finger Draw */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap pt-1 border-t border-[#ECEFF4] dark:border-[#243044]">
        {/* Swatches + Custom Color Picker */}
        {!isEraser && settings.tool !== 'lasso' && (
          <div className="flex items-center gap-1.5">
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
                  className="w-7 h-7 sm:w-6 sm:h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
                  title={c.label}
                  aria-label={`${isHighlighter ? 'Marker' : 'Ink'} colour ${c.label}`}
                >
                  <span
                    style={{backgroundColor: c.hex}}
                    className={`w-4 h-4 rounded-full border border-black/20 ${
                      selected ? 'ring-2 ring-offset-1 ring-[#D93025]' : ''
                    }`}
                  />
                </button>
              );
            })}
            <label
              className="w-6 h-6 rounded-full border border-dashed border-slate-400 dark:border-slate-500 inline-flex items-center justify-center overflow-hidden cursor-pointer relative"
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
                className="w-3.5 h-3.5 rounded-full"
              />
            </label>
          </div>
        )}

        {/* Lasso selection mode toggle: Freehand loop or Rectangle box */}
        {settings.tool === 'lasso' && (
          <div
            data-stylus-selection-mode-toggle="true"
            className="flex items-center gap-0.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => onPatchSettings({selectionMode: 'lasso'})}
              aria-pressed={(settings.selectionMode ?? 'lasso') === 'lasso'}
              className={`min-h-[28px] px-2 rounded-md inline-flex items-center gap-1 font-medium cursor-pointer transition-colors whitespace-nowrap ${
                (settings.selectionMode ?? 'lasso') === 'lasso'
                  ? 'bg-[#D93025] text-white'
                  : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Freehand lasso selection"
            >
              <Lasso className="w-3.5 h-3.5" />
              <span>Freehand</span>
            </button>
            <button
              type="button"
              onClick={() => onPatchSettings({selectionMode: 'rect'})}
              aria-pressed={settings.selectionMode === 'rect'}
              className={`min-h-[28px] px-2 rounded-md inline-flex items-center gap-1 font-medium cursor-pointer transition-colors whitespace-nowrap ${
                settings.selectionMode === 'rect'
                  ? 'bg-[#D93025] text-white'
                  : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Rectangle box selection"
            >
              <BoxSelect className="w-3.5 h-3.5" />
              <span>Box</span>
            </button>
          </div>
        )}

        {/* Thickness / Eraser Size Slider */}
        {settings.tool !== 'lasso' && (
          <div className="flex items-center gap-1.5 text-[11px] text-[#5A6578] dark:text-slate-400">
            <span className="whitespace-nowrap">
              {isEraser ? 'Radius' : 'Size'}
            </span>
            <input
              type="range"
              min={thicknessMin}
              max={thicknessMax}
              step={thicknessStep}
              value={thicknessVal}
              onChange={(e) => handleThicknessChange(Number(e.target.value))}
              className="w-20 sm:w-24 accent-[#D93025] cursor-pointer"
              aria-label={isEraser ? 'Eraser radius' : 'Stroke thickness'}
            />
            <span className="font-mono tabular-nums text-[10.5px] w-7 text-right">
              {thicknessVal.toFixed(isHighlighter || isEraser ? 0 : 1)}
            </span>
          </div>
        )}

        {/* Shape Straightening + Palm Rejection / Finger-scroll toggles */}
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() =>
              onPatchSettings({shapeStraighten: !settings.shapeStraighten})
            }
            className={`min-h-[32px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              settings.shapeStraighten
                ? 'border-[#D93025]/40 bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#E2E8F0] dark:border-[#2A364B] text-[#5A6578] dark:text-slate-300'
            }`}
            title="Auto-straighten hand-drawn lines, circles, rectangles & triangles (or hold pen still)"
            aria-pressed={settings.shapeStraighten}
          >
            <Shapes className="w-3.5 h-3.5" />
            <span>Snap shapes</span>
          </button>

          <button
            type="button"
            data-mouse-smooth-toggle="true"
            onClick={() =>
              onPatchSettings({mouseSmoothing: !settings.mouseSmoothing})
            }
            className={`min-h-[32px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              settings.mouseSmoothing
                ? 'border-[#D93025]/40 bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#E2E8F0] dark:border-[#2A364B] text-[#5A6578] dark:text-slate-300'
            }`}
            title="Smooth mouse & trackpad strokes for neater handwriting without a stylus"
            aria-pressed={Boolean(settings.mouseSmoothing)}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Mouse smooth</span>
          </button>

          <button
            type="button"
            data-auto-pen-toggle="true"
            onClick={() =>
              onPatchSettings({
                autoActivateOnPen: !settings.autoActivateOnPen,
              })
            }
            className={`min-h-[32px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              settings.autoActivateOnPen
                ? 'border-[#D93025]/40 bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#E2E8F0] dark:border-[#2A364B] text-[#5A6578] dark:text-slate-300'
            }`}
            title={
              settings.autoActivateOnPen
                ? 'Auto pen ON: touching the page with a stylus automatically starts drawing (tap to let your pen read & scroll like your hand)'
                : 'Pen to read (default): your pen acts like your hand for reading & scrolling without triggering drawing (tap to auto-open ink on pen touch)'
            }
            aria-pressed={Boolean(settings.autoActivateOnPen)}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>{settings.autoActivateOnPen ? 'Auto pen' : 'Pen to read'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onPatchSettings({
                palmRejection: true,
                fingerDraws: !settings.fingerDraws,
              })
            }
            className={`min-h-[32px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              !settings.fingerDraws
                ? 'border-[#141B29]/25 dark:border-slate-500/40 bg-slate-100 dark:bg-slate-800 text-[#141B29] dark:text-slate-100'
                : 'border-[#D93025]/40 bg-[#D93025]/10 text-[#D93025]'
            }`}
            title={
              settings.fingerDraws
                ? 'Touch & stylus both draw (tap to switch to Pen draws, fingers scroll & pinch-zoom)'
                : 'Palm rejection on: Pen draws, fingers scroll & pinch-zoom (tap to let finger draw too)'
            }
            aria-pressed={!settings.fingerDraws}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>{settings.fingerDraws ? 'Touch draws' : 'Pen only'}</span>
          </button>

          {strokeCountOnPage > 0 && (
            <span className="hidden lg:inline text-[10.5px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400 pl-1">
              {strokeCountOnPage} {strokeCountOnPage === 1 ? 'stroke' : 'strokes'}
            </span>
          )}
        </div>
      </div>

      {/* Row 3: Offline Ink-to-Text (Handwriting Recognition) controls */}
      {handwritingSettings && onUpdateHandwritingSettings && (
        <div
          data-stylus-ink-to-text-bar="true"
          className="flex flex-col gap-1.5 pt-1.5 border-t border-[#ECEFF4] dark:border-[#243044]"
        >
          <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateHandwritingSettings({
                enabled: !handwritingSettings.enabled,
              })
            }
            className={`min-h-[30px] px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              handwritingSettings.enabled
                ? 'border-[#D93025]/50 bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#E2E8F0] dark:border-[#2A364B] text-[#141B29] dark:text-slate-200 hover:border-[#D93025]/40'
            }`}
            title="Enable offline Ink-to-text recognition (Manual lasso, Auto pause, or Write box)"
            aria-pressed={handwritingSettings.enabled}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ink to text</span>
          </button>

          <div className="flex items-center gap-0.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] p-0.5 text-[10.5px]">
            {(['manual', 'auto', 'write-box'] as HandwritingMode[]).map((m) => {
              const active =
                handwritingSettings.enabled && handwritingSettings.mode === m;
              const label =
                m === 'manual' ? 'Lasso' : m === 'auto' ? 'Auto' : 'Write box';
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onUpdateHandwritingSettings({enabled: true, mode: m});
                    if (m === 'manual') {
                      onPatchSettings({tool: 'lasso'});
                    } else if (m === 'auto' && settings.tool === 'lasso') {
                      onPatchSettings({tool: 'pen'});
                    } else if (m === 'write-box') {
                      onOpenWriteBox?.();
                    }
                  }}
                  title={
                    m === 'manual'
                      ? 'Select Lasso to circle ink strokes and convert them to text'
                      : m === 'auto'
                        ? 'Automatically convert neat handwriting after a short pause'
                        : 'Open floating Write box pad'
                  }
                  className={`px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#D93025] text-white'
                      : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          </div>
          <div className="flex items-center justify-between gap-1.5">
            {strokeCountOnPage > 0 && onConvertPageInk ? (
              <button
                type="button"
                onClick={onConvertPageInk}
                disabled={hwRecognizing}
                className="h-7 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-50 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Convert all unconverted ink on this page to editable text"
              >
                {hwRecognizing ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>{hwRecognizing ? 'Reading…' : 'Convert page'}</span>
              </button>
            ) : (
              <span className="text-[10px] text-[#64748B] dark:text-slate-400">
                Display &amp; language
              </span>
            )}
            <div className="flex items-center gap-1 ml-auto">
              <div className="flex items-center gap-0.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] p-0.5 text-[10px]">
                {(
                  [
                    {id: 'eng', label: 'EN', title: 'English block print'},
                    {id: 'hin', label: 'हि', title: 'Hindi (Devanagari)'},
                    {id: 'auto', label: 'Auto', title: 'English + Hindi'},
                  ] as const
                ).map((lang) => {
                  const active = handwritingSettings.language === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() =>
                        onUpdateHandwritingSettings({
                          enabled: true,
                          language: lang.id,
                        })
                      }
                      title={`Recognition language: ${lang.title}`}
                      className={`px-1.5 py-0.5 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29]'
                          : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>

              <div
                data-stylus-raw-neat-toggle="true"
                className="flex items-center gap-0.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] p-0.5 text-[10px]"
                title="Toggle between raw original strokes and neatened ink (straightened baseline, de-slanted, smoothed, snapped to ruled lines — lossless)"
              >
                {(['raw', 'neat'] as const).map((dm) => {
                  const isActive = (handwritingSettings.displayMode ?? 'raw') === dm;
                  return (
                    <button
                      key={dm}
                      type="button"
                      onClick={() =>
                        onUpdateHandwritingSettings({displayMode: dm})
                      }
                      aria-pressed={isActive}
                      className={`px-1.5 py-0.5 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29]'
                          : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {dm === 'raw' ? 'Raw' : 'Neat'}
                    </button>
                  );
                })}
              </div>

              {onOpenWriteBox && (
                <button
                  type="button"
                  onClick={onOpenWriteBox}
                  className="w-7 h-7 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] inline-flex items-center justify-center text-[#141B29] dark:text-slate-200 hover:border-[#D93025] cursor-pointer"
                  title="Open floating Write box pad (inserts into any focused field or Dictionary)"
                  aria-label="Open Write box"
                >
                  <PenTool className="w-3.5 h-3.5" />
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
                className="w-7 h-7 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:border-[#D93025] cursor-pointer"
                title={
                  handwritingSettings.keepOriginalInkVisible
                    ? 'Original ink stays visible after conversion (tap to hide converted ink)'
                    : 'Converted ink is hidden (never deleted — tap to show original ink)'
                }
                aria-label="Toggle converted ink visibility"
                aria-pressed={handwritingSettings.keepOriginalInkVisible}
              >
                {handwritingSettings.keepOriginalInkVisible ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Single quiet status line (active engine + helpful next step) */}
          <div
            data-stylus-hw-status-line="true"
            className="w-full flex items-center justify-between gap-2 pt-1 text-[10px] leading-tight text-[#5A6578] dark:text-slate-400"
          >
            <span className="truncate">
              {hwRecognizing ? (
                <span className="text-[#D93025] font-medium inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Converting ink offline…
                </span>
              ) : hwWriteTooLarge ? (
                <span className="text-amber-700 dark:text-amber-300 font-medium">
                  Write smaller (fit ~1 ruled line)
                </span>
              ) : hwStatusNote ? (
                <span>{hwStatusNote}</span>
              ) : handwritingSettings.enabled && handwritingSettings.mode === 'auto' ? (
                <span>
                  Auto active · pause {(handwritingSettings.autoPauseMs / 1000).toFixed(1)}s after writing
                </span>
              ) : handwritingSettings.enabled && handwritingSettings.mode === 'manual' ? (
                <span>Circle ink with Lasso, or click Convert page</span>
              ) : !hasStrongHwEngine ? (
                <span>Offline EN/HI print · use neat block letters</span>
              ) : (
                <span>{activeHwEngineLabel ?? 'Handwriting API ready'}</span>
              )}
            </span>

            {!hasStrongHwEngine && onOpenHandwritingSettings && (
              <button
                type="button"
                onClick={onOpenHandwritingSettings}
                className="shrink-0 font-semibold text-[#D93025] hover:underline cursor-pointer whitespace-nowrap"
              >
                Handwriting settings
              </button>
            )}
          </div>
        </div>
      )}
    </div>
    </FloatingPanel>
  );
};
