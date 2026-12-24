import React from 'react';
import {
  BINDING_OPTIONS,
  MILDLINER_PALETTE,
  resolveBindingStyle,
} from '../engines/realNotebookEngine';
import {PAPER_THEMES} from '../engines/notebookPdfCreatorEngine';
import {FontPicker} from './FontPicker';
import type {
  NotebookBindingStyle,
  NotebookFontFamily,
} from '../types/document';
import {Blend, BookOpen, Highlighter, Sparkles, Type} from 'lucide-react';

export interface RealNotebookAppearanceValues {
  bindingStyle?: NotebookBindingStyle;
  legacySpineStyle?: 'stitched' | 'spiral' | 'none';
  paperThemeId?: string;
  paperGrain?: boolean;
  paperGrainOpacity?: number;
  inkBlendMode?: boolean;
  highlighterColor?: string;
  headerFontFamily?: NotebookFontFamily;
  bodyFontFamily?: NotebookFontFamily;
}

interface RealNotebookAppearancePanelProps {
  values: RealNotebookAppearanceValues;
  onChange: (patch: {
    bindingStyle?: NotebookBindingStyle;
    paperThemeId?: string;
    paperGrain?: boolean;
    paperGrainOpacity?: number;
    inkBlendMode?: boolean;
    highlighterColor?: string;
    headerFontFamily?: NotebookFontFamily;
    bodyFontFamily?: NotebookFontFamily;
  }) => void;
  showPaperThemes?: boolean;
  showTypographyPairing?: boolean;
  compact?: boolean;
}

/**
 * Reusable Real Notebook Mode appearance panel shared across:
 *  - Notebook Customise Panel
 *  - Infinite Canvas toolbar popover
 *  - Create New Notebook modal
 */
export const RealNotebookAppearancePanel: React.FC<RealNotebookAppearancePanelProps> = ({
  values,
  onChange,
  showPaperThemes = true,
  showTypographyPairing = true,
  compact = false,
}) => {
  const activeBinding = resolveBindingStyle(values.bindingStyle, values.legacySpineStyle);
  const grainEnabled = Boolean(values.paperGrain);
  const grainOpacity = values.paperGrainOpacity ?? 0.11;
  const inkBlend = values.inkBlendMode !== false;
  const activeHighlighter = values.highlighterColor ?? MILDLINER_PALETTE[0].hex;

  return (
    <div
      data-real-notebook-panel="true"
      className={`${compact ? 'space-y-2.5 text-[11px]' : 'space-y-3 text-xs'} text-[#141B29] dark:text-slate-100`}
    >
      {/* Binding & Spine */}
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#475569] dark:text-slate-300">
          <BookOpen className="h-3.5 w-3.5 text-[#D93025]" />
          <span>Binding &amp; Spine</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {BINDING_OPTIONS.map((opt) => {
            const active = activeBinding === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.hint}
                onClick={() => onChange({bindingStyle: opt.id})}
                className={`rounded-md border px-2 py-1.5 text-center font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-[#141B29] bg-[#141B29] text-white dark:border-slate-100 dark:bg-slate-100 dark:text-[#141B29]'
                    : 'border-[#DCE1EA] bg-white text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Paper Themes */}
      {showPaperThemes && (
        <div>
          <div className="mb-1.5 font-semibold text-[#475569] dark:text-slate-300">
            Paper Theme
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PAPER_THEMES.map((th) => {
              const active = (values.paperThemeId ?? 'white') === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => onChange({paperThemeId: th.id})}
                  title={th.label}
                  className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium cursor-pointer transition-all ${
                    active
                      ? 'border-[#D93025] bg-[#FEF2F2] text-[#991B1B] ring-1 ring-[#D93025]/40 dark:bg-[#2A191C] dark:text-red-300'
                      : 'border-[#DCE1EA] bg-white text-[#475569] hover:border-[#94A3B8] dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-slate-300'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/15"
                    style={{backgroundColor: th.bgHex}}
                  />
                  <span>{th.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Paper Grain & Ink-on-Paper Blending */}
      <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 sm:grid-cols-2 dark:border-[#252D3D] dark:bg-[#131822]">
        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-center justify-between gap-2 font-medium">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Paper Grain Texture</span>
            </span>
            <input
              type="checkbox"
              checked={grainEnabled}
              onChange={(e) => onChange({paperGrain: e.target.checked})}
              className="accent-[#D93025]"
            />
          </label>
          {grainEnabled && (
            <div className="flex items-center gap-2 text-[10.5px] text-[#64748B] dark:text-slate-400">
              <span>Opacity</span>
              <input
                type="range"
                min={0.04}
                max={0.28}
                step={0.01}
                value={grainOpacity}
                onChange={(e) =>
                  onChange({paperGrainOpacity: Number(e.target.value)})
                }
                className="flex-1 accent-[#D93025]"
              />
              <span className="w-8 text-right tabular-nums">
                {Math.round(grainOpacity * 100)}%
              </span>
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-2 font-medium">
          <span className="flex items-center gap-1.5">
            <Blend className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            <span>
              Ink-on-Paper Blending
              <span className="block text-[10px] font-normal text-[#64748B] dark:text-slate-400">
                Diagrams sit over ruled/dot lines
              </span>
            </span>
          </span>
          <input
            type="checkbox"
            checked={inkBlend}
            onChange={(e) => onChange({inkBlendMode: e.target.checked})}
            className="accent-[#D93025]"
          />
        </label>
      </div>

      {/* Mildliner Pastel Highlighter Swatch Bar */}
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#475569] dark:text-slate-300">
          <Highlighter className="h-3.5 w-3.5 text-[#D93025]" />
          <span>Mildliner Highlighter &amp; Callout Tint</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {MILDLINER_PALETTE.map((sw) => {
            const active = activeHighlighter.toLowerCase() === sw.hex.toLowerCase();
            return (
              <button
                key={sw.id}
                type="button"
                title={sw.label}
                onClick={() => onChange({highlighterColor: sw.hex})}
                className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer transition-all ${
                  active
                    ? 'scale-[1.03] border-[#141B29] ring-2 ring-[#141B29]/20 dark:border-white dark:ring-white/25'
                    : 'border-black/10 hover:scale-[1.02]'
                }`}
                style={{
                  backgroundColor: sw.hex,
                  color: sw.textHex,
                }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{backgroundColor: sw.borderHex}}
                />
                <span>{sw.label.split(' ')[1] ?? sw.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Typography Pairing (uses existing Font Manager) */}
      {showTypographyPairing && (
        <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#252D3D] dark:bg-[#131822]">
          <div className="flex items-center gap-1.5 font-semibold text-[#475569] dark:text-slate-300">
            <Type className="h-3.5 w-3.5 text-[#D93025]" />
            <span>Typography Pairing (Header + Body)</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-[10.5px] text-[#64748B] dark:text-slate-400">
                Handwritten / Display Header
              </span>
              <FontPicker
                value={{
                  fontFamily: values.headerFontFamily ?? 'caveat',
                  fontSizePx: 20,
                }}
                onChange={(patch) => {
                  if (patch.fontFamily) {
                    onChange({
                      headerFontFamily: patch.fontFamily as NotebookFontFamily,
                    });
                  }
                }}
                availableScopes={['notebook']}
                activeScope="notebook"
              />
            </div>
            <div>
              <span className="mb-1 block text-[10.5px] text-[#64748B] dark:text-slate-400">
                Readable Typed Body Font
              </span>
              <FontPicker
                value={{
                  fontFamily: values.bodyFontFamily ?? 'sans',
                  fontSizePx: 14,
                }}
                onChange={(patch) => {
                  if (patch.fontFamily) {
                    onChange({
                      bodyFontFamily: patch.fontFamily as NotebookFontFamily,
                    });
                  }
                }}
                availableScopes={['notebook']}
                activeScope="notebook"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
