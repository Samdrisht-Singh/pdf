import {Check, Plus, Trash2, X} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {clampPopoverPosition, useViewportChange} from '../utils/viewportPopover';
import {
  addCustomHighlighterSwatch,
  removeCustomHighlighterSwatch,
  resetToolbarDotsToDefaults,
  saveHighlighterSettings,
  setToolbarDotCount,
  type HighlighterIntensity,
  type HighlighterPaletteSettings,
  type ToolbarDotCount,
} from '../engines/highlighterPaletteEngine';
import {MARKER_PRESETS} from '../engines/textSelectionGeometry';

interface HighlighterPalettePopoverProps {
  activeColor: string;
  settings: HighlighterPaletteSettings;
  anchorRect?: {left: number; top: number; right: number; bottom: number} | null;
  onSelectColor: (hex: string) => void;
  onUpdateSettings: (next: HighlighterPaletteSettings) => void;
  onClose: () => void;
}

export const HighlighterPalettePopover: React.FC<
  HighlighterPalettePopoverProps
> = ({
  activeColor,
  settings,
  anchorRect,
  onSelectColor,
  onUpdateSettings,
  onClose,
}) => {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [customHex, setCustomHex] = useState('#A7F3D0');
  const [customLabel, setCustomLabel] = useState('');
  const [editingMeaningId, setEditingMeaningId] = useState<string | null>(null);
  const [meaningDraft, setMeaningDraft] = useState('');
  const [, setViewportTick] = useState(0);
  const bumpViewport = useCallback(() => setViewportTick((t) => t + 1), []);
  useViewportChange(true, bumpViewport);

  // Dismiss immediately when tapping outside or pressing Escape so user goes straight back to highlighting
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest('[data-more-highlighter-colors="true"]')) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  const activePreset = MARKER_PRESETS.find(
    (p) => p.hex.toLowerCase() === activeColor.toLowerCase()
  );
  const activeCustom = settings.customSwatches.find(
    (s) => s.hex.toLowerCase() === activeColor.toLowerCase()
  );
  const activeMeaning = activePreset
    ? settings.customMeanings[activePreset.id] || activePreset.meaning
    : activeCustom?.label;

  // Anchor cleanly right below the "+" trigger button, clamped inside visible viewport (incl. soft keyboard)
  const clamped = clampPopoverPosition({
    anchorRect: anchorRect ?? null,
    popoverWidth: 276,
    estimatedHeight: 360,
    margin: 10,
    gap: 8,
    bottomReserve: 12,
    align: 'center',
    fallbackTop: 88,
    maxHeightCap: 540,
  });

  const content = (
    <div
      ref={popoverRef}
      data-highlighter-palette-popover="true"
      style={{
        top: clamped.top,
        left: clamped.left,
        maxHeight: clamped.maxHeight,
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed w-[276px] max-w-[calc(100vw-20px)] overflow-y-auto rounded-xl border border-[#DDE2EA] dark:border-[#2A374E] bg-white dark:bg-[#151C28] shadow-2xl p-3 space-y-2.5 text-xs select-none z-[95] ff-popover-enter"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold text-[#141B29] dark:text-slate-100 leading-tight">
            Highlighter Colours
          </div>
          {activeMeaning && (
            <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400 truncate">
              Active: {activePreset?.label ?? activeCustom?.label} — {activeMeaning}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[#5A6578] hover:text-[#141B29] dark:text-slate-400 dark:hover:text-white cursor-pointer"
          aria-label="Close highlighter palette"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 12 Curated Study Highlighter Colours — 1 click selects & returns straight to highlighting */}
      <div className="grid grid-cols-6 gap-1.5">
        {MARKER_PRESETS.map((preset) => {
          const selected =
            activeColor.toLowerCase() === preset.hex.toLowerCase();
          const meaning =
            settings.customMeanings[preset.id] || preset.meaning;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onSelectColor(preset.hex);
                onClose();
              }}
              onDoubleClick={() => {
                setEditingMeaningId(preset.id);
                setMeaningDraft(meaning);
              }}
              style={{backgroundColor: preset.hex}}
              className={`h-7 rounded-lg border border-black/15 flex items-center justify-center transition-transform cursor-pointer ${
                selected
                  ? 'ring-2 ring-offset-1 ring-[#D93025] dark:ring-offset-[#151C28] scale-105'
                  : 'hover:scale-105'
              }`}
              title={`${preset.label} — ${meaning}`}
              aria-label={`${preset.label} (${meaning})`}
            >
              {selected && <Check className="w-3.5 h-3.5 text-[#141B29]" />}
            </button>
          );
        })}
      </div>

      {/* Optional inline meaning rename for active preset */}
      {editingMeaningId && (
        <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-[#0F141E] p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044]">
          <input
            type="text"
            value={meaningDraft}
            onChange={(e) => setMeaningDraft(e.target.value)}
            placeholder="Study meaning (e.g. Formulas)"
            className="flex-1 min-w-0 text-[11px] bg-transparent outline-none text-[#141B29] dark:text-slate-100"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const next = saveHighlighterSettings({
                  ...settings,
                  customMeanings: {
                    ...settings.customMeanings,
                    [editingMeaningId]: meaningDraft.trim(),
                  },
                });
                onUpdateSettings(next);
                setEditingMeaningId(null);
              }
            }}
          />
          <button
            type="button"
            onClick={() => {
              const next = saveHighlighterSettings({
                ...settings,
                customMeanings: {
                  ...settings.customMeanings,
                  [editingMeaningId]: meaningDraft.trim(),
                },
              });
              onUpdateSettings(next);
              setEditingMeaningId(null);
            }}
            className="px-2 py-0.5 rounded bg-[#D93025] text-white text-[10px] font-medium cursor-pointer"
          >
            Save
          </button>
        </div>
      )}

      {/* Highlight Intensity / Opacity */}
      <div className="space-y-1">
        <div className="text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400">
          Marker intensity
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              {id: 'soft', label: 'Soft'},
              {id: 'normal', label: 'Normal'},
              {id: 'vivid', label: 'Vivid'},
            ] as {id: HighlighterIntensity; label: string}[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onUpdateSettings(
                  saveHighlighterSettings({...settings, intensity: opt.id})
                )
              }
              className={`py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                settings.intensity === opt.id
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                  : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dots in toolbar: 4 / 5 / 6 */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400">
            Dots in toolbar
          </span>
          <button
            type="button"
            onClick={() => onUpdateSettings(resetToolbarDotsToDefaults(settings))}
            className="text-[10px] text-[#5A6578] hover:text-[#D93025] cursor-pointer"
          >
            Reset defaults
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {([4, 5, 6] as ToolbarDotCount[]).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => onUpdateSettings(setToolbarDotCount(settings, cnt))}
              className={`py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                settings.toolbarDotCount === cnt
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                  : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cnt} dots
            </button>
          ))}
        </div>
      </div>

      {/* Custom Saved Swatches */}
      <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
        <div className="text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400">
          Custom colour
        </div>
        <div className="flex items-center gap-1.5">
          <label
            className="w-7 h-7 rounded-lg border border-black/20 overflow-hidden cursor-pointer shrink-0 relative"
            style={{backgroundColor: customHex}}
            title="Pick any custom colour"
          >
            <input
              type="color"
              value={customHex}
              onChange={(e) => {
                setCustomHex(e.target.value);
                onSelectColor(e.target.value);
              }}
              className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
              aria-label="Pick custom highlighter colour"
            />
          </label>
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="Label (e.g. Dates)"
            className="flex-1 min-w-0 h-7 px-2 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#0F141E] text-[11px] text-[#141B29] dark:text-slate-100 outline-none focus:border-[#D93025]"
          />
          <button
            type="button"
            onClick={() => {
              const next = addCustomHighlighterSwatch(
                settings,
                customHex,
                customLabel
              );
              onUpdateSettings(next);
              onSelectColor(customHex);
              setCustomLabel('');
              onClose();
            }}
            className="h-7 px-2 rounded-md bg-[#141B29] dark:bg-slate-200 text-white dark:text-slate-900 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
            title="Save custom colour swatch"
          >
            <Plus className="w-3 h-3" />
            <span>Save</span>
          </button>
        </div>

        {settings.customSwatches.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {settings.customSwatches.map((sw) => {
              const selected =
                activeColor.toLowerCase() === sw.hex.toLowerCase();
              return (
                <div
                  key={sw.id}
                  className="inline-flex items-center gap-1 rounded-full pl-1 pr-1.5 py-0.5 border border-[#E2E8F0] dark:border-[#243044] bg-slate-50 dark:bg-[#0F141E]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectColor(sw.hex);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 cursor-pointer"
                    title={`Use ${sw.label}`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full border border-black/20 ${
                        selected ? 'ring-1 ring-[#D93025]' : ''
                      }`}
                      style={{backgroundColor: sw.hex}}
                    />
                    <span className="text-[10.5px] text-[#141B29] dark:text-slate-200 max-w-[72px] truncate">
                      {sw.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings(
                        removeCustomHighlighterSwatch(settings, sw.id)
                      )
                    }
                    className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                    aria-label={`Remove ${sw.label}`}
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};
