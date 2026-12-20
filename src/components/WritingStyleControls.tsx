import {Feather, RotateCcw} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {
  loadAndRegisterAllCustomFonts,
  subscribeCustomFonts,
} from '../engines/customFontsDb';
import {
  FONT_CATALOG,
  INK_STYLE_PRESETS,
  getCustomFontCatalogEntries,
  resolveFontSpec,
  type InkStylePreset,
} from '../engines/handwritingFontsEngine';
import type {
  NotebookCustomTheme,
  NotebookFontFamily,
  TemplateWritingStyle,
  TextEditFontFamily,
} from '../types/document';
import {
  getWritingStyleForTemplate,
  withTemplateWritingStyle,
} from '../utils/notebookTheme';

interface WritingStyleControlsProps {
  theme: NotebookCustomTheme;
  activeTemplateId: string;
  activeTemplateLabel?: string;
  defaultWritingFont?: NotebookFontFamily;
  onPatchTheme: (patch: Partial<NotebookCustomTheme>) => void;
  compact?: boolean;
  showSizeSlider?: boolean;
  onSelectFontExtra?: (fontId: TextEditFontFamily) => void;
}

export const WritingStyleControls: React.FC<WritingStyleControlsProps> = ({
  theme,
  activeTemplateId,
  activeTemplateLabel,
  defaultWritingFont,
  onPatchTheme,
  compact = false,
  showSizeSlider = true,
  onSelectFontExtra,
}) => {
  const [customFontsTick, setCustomFontsTick] = useState(0);
  useEffect(() => {
    void loadAndRegisterAllCustomFonts();
    return subscribeCustomFonts(() => setCustomFontsTick((v) => v + 1));
  }, []);
  void customFontsTick;

  const tplId = (activeTemplateId || 'notebook').trim().toLowerCase() || 'notebook';
  const style = getWritingStyleForTemplate(theme, tplId, defaultWritingFont);
  const activeSpec = resolveFontSpec(style.fontFamily);

  const customFonts = getCustomFontCatalogEntries();
  const handwritingFonts = FONT_CATALOG.filter((f) => f.category === 'handwriting');
  const coreFonts = FONT_CATALOG.filter((f) =>
    ['sans', 'display', 'serif', 'mono'].includes(f.id)
  );

  const applyPatch = (patch: Partial<TemplateWritingStyle>) => {
    const syncRoot = tplId === 'notebook';
    const next = withTemplateWritingStyle(theme, tplId, patch, syncRoot);
    onPatchTheme({
      writingStylesByTemplate: next.writingStylesByTemplate,
      ...(syncRoot
        ? {
            fontFamily: next.fontFamily,
            fontSizeRatio: next.fontSizeRatio,
            inkStyleId: next.inkStyleId,
            inkColor: next.inkColor,
            inkTexture: next.inkTexture,
            pencilGrain: next.pencilGrain,
            baselineWobble: next.baselineWobble,
          }
        : {}),
    });
  };

  const applyInkPreset = (preset: InkStylePreset) => {
    applyPatch({
      inkStyleId: preset.id,
      inkColor: preset.inkColor,
      inkTexture: preset.defaultInkTexture,
      pencilGrain: preset.defaultPencilGrain,
    });
  };

  const effectiveSizePx = Math.round(
    (theme.lineHeight || 24) * style.fontSizeRatio
  );

  return (
    <div
      data-writing-style-controls="true"
      className="space-y-3 text-xs text-[#141B29] dark:text-slate-100"
    >
      {/* Active Template Memory Pill */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Feather className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
          <span className="text-[11px] font-medium truncate">
            Remembered for{' '}
            <strong className="font-semibold">
              {activeTemplateLabel || tplId}
            </strong>
          </span>
        </div>
        <span
          className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#283347] shrink-0"
          style={{fontFamily: activeSpec.cssFamily}}
        >
          {activeSpec.shortLabel}
        </span>
      </div>

      {/* Live Preview Handwriting Fonts */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
            Handwriting styles ({handwritingFonts.length})
          </span>
          <span className="text-[10px] text-[#64748B] dark:text-slate-400">
            Live offline preview
          </span>
        </div>
        <div
          className={`grid grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 ${
            compact ? 'max-h-44' : 'max-h-56'
          }`}
        >
          {handwritingFonts.map((font) => {
            const selected =
              style.fontFamily === font.id ||
              (style.fontFamily === 'handwriting' && font.id === 'kalam');
            return (
              <button
                key={font.id}
                type="button"
                data-writing-font-id={font.id}
                onClick={() => {
                  applyPatch({
                    fontFamily: font.id as NotebookFontFamily,
                    fontSizeRatio: font.recommendedSizeRatio,
                  });
                  onSelectFontExtra?.(font.id as TextEditFontFamily);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  selected
                    ? 'border-[#D93025] bg-[#D93025]/8'
                    : 'border-[#E2E8F0] dark:border-[#283347] hover:border-[#94A3B8] bg-white/70 dark:bg-[#0F141E]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[14px] leading-tight truncate ${
                      selected
                        ? 'text-[#D93025] font-semibold'
                        : 'text-[#141B29] dark:text-slate-100'
                    }`}
                    style={{fontFamily: font.cssFamily}}
                  >
                    {font.label}
                  </span>
                  <span className="text-[9.5px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 shrink-0">
                    {font.supportsDevanagari
                      ? 'Hindi + Latin'
                      : font.supportsGurmukhi
                        ? 'Punjabi + Latin'
                        : 'Latin'}
                  </span>
                </div>
                <div
                  className="text-[12.5px] text-[#5A6578] dark:text-slate-400 truncate mt-0.5"
                  style={{fontFamily: font.cssFamily}}
                >
                  {font.previewSample}
                </div>
              </button>
            );
          })}
        </div>

        {/* Imported Custom Fonts */}
        {customFonts.length > 0 && (
          <div className="pt-1">
            <div className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
              Imported fonts ({customFonts.length})
            </div>
            <div className="grid grid-cols-1 gap-1">
              {customFonts.map((font) => {
                const selected = style.fontFamily === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    data-writing-font-id={font.id}
                    onClick={() => {
                      applyPatch({
                        fontFamily: font.id as NotebookFontFamily,
                        fontSizeRatio: font.recommendedSizeRatio,
                      });
                      onSelectFontExtra?.(font.id as TextEditFontFamily);
                    }}
                    className={`h-8 px-2 rounded-lg border text-left text-[12px] truncate transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025] font-semibold'
                        : 'border-[#E2E8F0] dark:border-[#283347] text-[#334155] dark:text-slate-300 hover:border-[#94A3B8]'
                    }`}
                    style={{fontFamily: font.cssFamily}}
                  >
                    {font.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Core Document Fonts */}
        <div className="pt-1">
          <div className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400 mb-1">
            Print &amp; notebook fonts
          </div>
          <div className="grid grid-cols-2 gap-1">
            {coreFonts.map((font) => {
              const selected = style.fontFamily === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  data-writing-font-id={font.id}
                  onClick={() => {
                    applyPatch({
                      fontFamily: font.id as NotebookFontFamily,
                      fontSizeRatio: font.recommendedSizeRatio,
                    });
                    onSelectFontExtra?.(font.id as TextEditFontFamily);
                  }}
                  className={`h-8 px-2 rounded-lg border text-left text-[11.5px] truncate transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025] font-semibold'
                      : 'border-[#E2E8F0] dark:border-[#283347] text-[#334155] dark:text-slate-300 hover:border-[#94A3B8]'
                  }`}
                  style={{fontFamily: font.cssFamily}}
                >
                  {font.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Honest Script Fallback Info */}
        <div className="text-[10px] text-[#64748B] dark:text-slate-400 leading-snug">
          <span className="font-semibold">Scripts:</span> {activeSpec.scriptCoverage}.{' '}
          {activeSpec.fallbackNote}
        </div>
      </div>

      {/* Size Slider */}
      {showSizeSlider && (
        <div className="space-y-1 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`ws-size-${tplId}`}
              className="text-[11px] font-semibold text-[#475569] dark:text-slate-300"
            >
              Writing size
            </label>
            <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
              {effectiveSizePx} px ({Math.round(style.fontSizeRatio * 100)}%)
            </span>
          </div>
          <input
            id={`ws-size-${tplId}`}
            data-writing-size-slider="true"
            type="range"
            min={0.5}
            max={0.78}
            step={0.02}
            value={style.fontSizeRatio}
            onChange={(e) =>
              applyPatch({fontSizeRatio: Number(e.target.value)})
            }
            className="w-full accent-[#D93025] cursor-pointer"
          />
        </div>
      )}

      {/* Feels Like Paper Options */}
      <div className="space-y-2 pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
            Feels like paper
          </span>
          {(style.inkStyleId !== 'custom' ||
            style.inkTexture ||
            style.pencilGrain ||
            style.baselineWobble) && (
            <button
              type="button"
              onClick={() =>
                applyPatch({
                  inkStyleId: 'custom',
                  inkColor: theme.inkColor,
                  inkTexture: false,
                  pencilGrain: false,
                  baselineWobble: false,
                })
              }
              className="inline-flex items-center gap-1 text-[10px] font-medium text-[#D93025] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clean ink</span>
            </button>
          )}
        </div>

        {/* Ink Presets */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
          {INK_STYLE_PRESETS.map((preset) => {
            const active = style.inkStyleId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-ink-preset={preset.id}
                onClick={() => applyInkPreset(preset)}
                className={`h-8 px-2 rounded-lg border inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025] font-semibold'
                    : 'border-[#E2E8F0] dark:border-[#283347] text-[#334155] dark:text-slate-300 hover:border-[#94A3B8]'
                }`}
                title={preset.label}
              >
                <span
                  className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                  style={{backgroundColor: preset.inkColor}}
                />
                <span className="truncate">{preset.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Switchable Paper Feel Effects */}
        <div className="space-y-1.5">
          {(
            [
              {
                key: 'inkTexture',
                label: 'Ink texture',
                hint: 'Subtle pen density variation',
                checked: style.inkTexture,
              },
              {
                key: 'pencilGrain',
                label: 'Pencil grain',
                hint: 'Soft graphite paper grain',
                checked: style.pencilGrain,
              },
              {
                key: 'baselineWobble',
                label: 'Baseline wobble',
                hint: 'Natural ±1 px / ±1° per-word jitter',
                checked: style.baselineWobble,
              },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC]/80 dark:bg-[#0F141E]/70"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#141B29] dark:text-slate-100">
                  {item.label}
                </div>
                <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                  {item.hint}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                data-paper-feel-switch={item.key}
                aria-checked={item.checked}
                onClick={() => applyPatch({[item.key]: !item.checked})}
                className={`h-6 w-11 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer flex items-center ${
                  item.checked
                    ? 'bg-[#D93025] justify-end'
                    : 'bg-slate-300 dark:bg-slate-700 justify-start'
                }`}
                aria-label={item.label}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
