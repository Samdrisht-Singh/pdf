import {FloatingPanel} from './FloatingPanel';
import {
  AlertTriangle,
  AlignJustify,
  AlignLeft,
  BookMarked,
  BookmarkPlus,
  Check,
  ListTree,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import React, {useState} from 'react';
import type {
  NotebookCustomTheme,
  NotebookFontFamily,
  NotebookPaperStyle,
  NotebookPreset,
  NotebookSpineStyle,
  NotebookTocEntry,
} from '../types/document';
import {
  PAPER_COLOR_SWATCHES,
  assessReadabilityContrast,
  getThemeLineAlignment,
  getWritingStyleForTemplate,
  withTemplateWritingStyle,
  withThemeLineAlignment,
} from '../utils/notebookTheme';
import {WritingStyleControls} from './WritingStyleControls';
import {FontPicker} from './FontPicker';
import {RealNotebookAppearancePanel} from './RealNotebookAppearancePanel';

interface NotebookCustomisePanelProps {
  theme: NotebookCustomTheme;
  applyScope: 'file' | 'all';
  hasFileOverride: boolean;
  presets: NotebookPreset[];
  activeTemplateId?: string;
  defaultWritingFont?: NotebookFontFamily;
  onChangeScope: (scope: 'file' | 'all') => void;
  onPatchTheme: (patch: Partial<NotebookCustomTheme>) => void;
  onSetDefaultFont?: (fontFamily: NotebookFontFamily, fontSizePx: number) => void;
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: NotebookPreset) => void;
  onDeletePreset: (id: string) => void;
  onResetDefault: () => void;
  onOpenRegisterDesigner?: () => void;
  onClose: () => void;
}

const PAPER_STYLES: {id: NotebookPaperStyle; label: string}[] = [
  {id: 'ruled', label: 'Ruled'},
  {id: 'grid', label: 'Grid'},
  {id: 'dotted', label: 'Dotted'},
  {id: 'plain', label: 'Plain'},
  {id: 'cornell', label: 'Cornell'},
  {id: 'twocolumn', label: 'Two-column'},
];

const SPINE_OPTIONS: {id: NotebookSpineStyle; label: string}[] = [
  {id: 'stitched', label: 'Stitched'},
  {id: 'spiral', label: 'Spiral'},
  {id: 'none', label: 'None'},
];

export const NotebookCustomisePanel: React.FC<NotebookCustomisePanelProps> = ({
  theme,
  applyScope,
  hasFileOverride,
  presets,
  activeTemplateId = 'notebook',
  defaultWritingFont,
  onChangeScope,
  onPatchTheme,
  onSetDefaultFont,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  onResetDefault,
  onOpenRegisterDesigner,
  onClose,
}) => {
  const [section, setSection] = useState<'paper' | 'real' | 'writing' | 'layout' | 'presets'>('paper');
  const [presetName, setPresetName] = useState('');

  const activeWritingStyle = getWritingStyleForTemplate(
    theme,
    activeTemplateId,
    defaultWritingFont
  );
  const contrast = assessReadabilityContrast(theme.inkColor, theme.paperColor);
  const currentLineAlignPx = getThemeLineAlignment(
    theme,
    activeTemplateId,
    activeWritingStyle.fontFamily
  );

  return (
    <FloatingPanel
      panelId="notebook-customise"
      title="Customise Notebook"
      defaultWidth={412}
      defaultHeight={500}
      onClose={onClose}
    >
    <div
      data-notebook-customise-panel="true"
      className="flex flex-col text-xs text-[#141B29] dark:text-slate-100"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] shrink-0">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#D93025]" />
          <span
            className="text-[13px] font-bold tracking-tight"
            style={{fontFamily: 'var(--font-display)'}}
          >
            Customise Notebook
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:text-[#141B29] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Close Customise Panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scope Bar + Segmented Tabs */}
      <div className="px-3.5 pt-2.5 pb-2 space-y-2 border-b border-[#E2E8F0] dark:border-[#243044] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
            Apply changes to
          </span>
          <div className="inline-flex items-center rounded-lg bg-[#F1F5F9] dark:bg-[#0F141E] p-0.5 border border-[#E2E8F0] dark:border-[#243044]">
            <button
              type="button"
              onClick={() => onChangeScope('file')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                applyScope === 'file'
                  ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-2xs'
                  : 'text-[#5A6578] dark:text-slate-400'
              }`}
            >
              This file{hasFileOverride ? ' •' : ''}
            </button>
            <button
              type="button"
              onClick={() => onChangeScope('all')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                applyScope === 'all'
                  ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-2xs'
                  : 'text-[#5A6578] dark:text-slate-400'
              }`}
            >
              All files
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1 p-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#0F141E]">
          {(
            [
              {id: 'paper', label: 'Paper'},
              {id: 'real', label: 'Real Look'},
              {id: 'writing', label: 'Writing'},
              {id: 'layout', label: 'Layout'},
              {id: 'presets', label: `Presets${presets.length ? ` (${presets.length})` : ''}`},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-customise-tab={tab.id}
              onClick={() => setSection(tab.id)}
              className={`h-8 px-1 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                section === tab.id
                  ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-2xs'
                  : 'text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Contrast Readability Warning (always visible regardless of tab!) */}
      {contrast.level !== 'ok' && (
        <div
          data-contrast-warning="true"
          className={`mx-3.5 mt-2.5 rounded-xl px-3 py-2 flex items-start justify-between gap-2 border ${
            contrast.level === 'poor'
              ? 'bg-red-50/90 dark:bg-red-950/50 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
              : 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-snug">{contrast.warning}</p>
          </div>
          <button
            type="button"
            onClick={() => onPatchTheme({inkColor: contrast.suggestedInkHex})}
            className="shrink-0 px-2 py-1 rounded-md bg-white/90 dark:bg-[#141B29] border border-current/25 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap hover:opacity-90"
          >
            Fix ink
          </button>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
        {section === 'paper' && (
          <>
            {/* Paper Style */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Paper style
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PAPER_STYLES.map((st) => {
                  const active = theme.paperStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onPatchTheme({paperStyle: st.id})}
                      className={`h-9 px-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025] font-semibold'
                          : 'border-[#E2E8F0] dark:border-[#283347] text-[#334155] dark:text-slate-300 hover:border-[#94A3B8]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paper Colour Swatches + Custom Picker */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  Paper colour
                </span>
                <span className="text-[10.5px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                  {theme.paperColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {PAPER_COLOR_SWATCHES.map((sw) => {
                  const active =
                    theme.paperColor.toLowerCase() === sw.paperColor.toLowerCase();
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() =>
                        onPatchTheme({
                          paperColor: sw.paperColor,
                          deskColor: sw.deskColor,
                          lineColor: sw.lineColor,
                          marginColor: sw.marginColor,
                          inkColor: sw.inkColor,
                        })
                      }
                      style={{backgroundColor: sw.paperColor}}
                      className={`h-8 w-8 rounded-lg border transition-transform cursor-pointer flex items-center justify-center ${
                        active
                          ? 'ring-2 ring-offset-2 ring-[#D93025] dark:ring-offset-[#141B29] border-black/30 scale-105'
                          : 'border-black/20 hover:scale-105'
                      }`}
                      title={sw.label}
                      aria-label={`${sw.label} paper`}
                    >
                      {active && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{color: sw.inkColor}}
                        />
                      )}
                    </button>
                  );
                })}
                <label
                  className="h-8 px-2 rounded-lg border border-dashed border-[#94A3B8] dark:border-slate-600 inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer hover:border-[#D93025]"
                  title="Pick any custom paper colour"
                >
                  <input
                    type="color"
                    value={theme.paperColor}
                    onChange={(e) => onPatchTheme({paperColor: e.target.value})}
                    className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer p-0"
                    aria-label="Custom paper colour"
                  />
                  <span>Custom</span>
                </label>
              </div>
            </div>

            {/* Individual Colour Pickers (Desk, Line, Margin, Ink) */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Fine-tune colours
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {key: 'deskColor', label: 'Outer desk'},
                    {key: 'lineColor', label: 'Line colour'},
                    {key: 'marginColor', label: 'Margin colour'},
                    {key: 'inkColor', label: 'Ink colour'},
                  ] as const
                ).map(({key, label}) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] cursor-pointer hover:border-[#94A3B8]"
                  >
                    <span className="text-[11px] font-medium truncate">
                      {label}
                    </span>
                    <input
                      type="color"
                      value={theme[key]}
                      onChange={(e) => {
                        if (key === 'inkColor') {
                          const updated = withTemplateWritingStyle(
                            theme,
                            activeTemplateId,
                            {inkStyleId: 'custom', inkColor: e.target.value},
                            true
                          );
                          onPatchTheme({
                            inkStyleId: 'custom',
                            inkColor: e.target.value,
                            writingStylesByTemplate: updated.writingStylesByTemplate,
                          });
                        } else {
                          onPatchTheme({[key]: e.target.value});
                        }
                      }}
                      className="w-5 h-5 rounded border border-black/15 cursor-pointer bg-transparent p-0 shrink-0"
                      aria-label={label}
                    />
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        {section === 'writing' && (
          <div className="space-y-3">
            {(() => {
              const activeStyle = getWritingStyleForTemplate(
                theme,
                activeTemplateId,
                defaultWritingFont
              );
              const currentSizePx = Math.round(
                (theme.lineHeight || 24) * activeStyle.fontSizeRatio
              );
              return (
                <FontPicker
                  mode="inline"
                  title="Page & Notebook Font"
                  contextLabel={
                    applyScope === 'all'
                      ? 'Applies to whole notebook'
                      : 'Applies to this page / file'
                  }
                  value={{
                    fontFamily: activeStyle.fontFamily,
                    fontSizePx: currentSizePx,
                    color: activeStyle.inkColor,
                  }}
                  availableScopes={['page', 'notebook']}
                  activeScope={applyScope === 'all' ? 'notebook' : 'page'}
                  onScopeChange={(sc) =>
                    onChangeScope(sc === 'notebook' ? 'all' : 'file')
                  }
                  showStyleControls={true}
                  showSizeControl={true}
                  showColorControl={true}
                  compact={true}
                  onChange={(patch, scope) => {
                    if (scope === 'notebook' && applyScope !== 'all') {
                      onChangeScope('all');
                    } else if (scope === 'page' && applyScope !== 'file') {
                      onChangeScope('file');
                    }
                    const stylePatch: Partial<typeof activeStyle> = {};
                    if (patch.fontFamily) {
                      stylePatch.fontFamily =
                        patch.fontFamily as NotebookFontFamily;
                    }
                    if (patch.fontSizePx !== undefined) {
                      const lh = theme.lineHeight || 24;
                      stylePatch.fontSizeRatio = Math.max(
                        0.45,
                        Math.min(1.2, patch.fontSizePx / lh)
                      );
                    }
                    if (patch.color) {
                      stylePatch.inkStyleId = 'custom';
                      stylePatch.inkColor = patch.color;
                    }
                    const syncRoot =
                      !activeTemplateId || activeTemplateId === 'notebook';
                    const next = withTemplateWritingStyle(
                      theme,
                      activeTemplateId || 'notebook',
                      stylePatch,
                      syncRoot
                    );
                    onPatchTheme({
                      writingStylesByTemplate: next.writingStylesByTemplate,
                      ...(syncRoot
                        ? {
                            fontFamily: next.fontFamily,
                            fontSizeRatio: next.fontSizeRatio,
                            inkStyleId: next.inkStyleId,
                            inkColor: next.inkColor,
                          }
                        : {}),
                    });
                  }}
                  onSetDefault={
                    onSetDefaultFont
                      ? (val) =>
                          onSetDefaultFont(
                            val.fontFamily as NotebookFontFamily,
                            val.fontSizePx
                          )
                      : undefined
                  }
                />
              );
            })()}
            <WritingStyleControls
              theme={theme}
              activeTemplateId={activeTemplateId}
              defaultWritingFont={defaultWritingFont}
              onPatchTheme={onPatchTheme}
            />
          </div>
        )}

        {section === 'layout' && (
          <>
            {/* Line Spacing */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="nb-line-spacing"
                  className="text-[11px] font-semibold text-[#475569] dark:text-slate-300"
                >
                  Line spacing
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                  {theme.lineHeight} px
                </span>
              </div>
              <input
                id="nb-line-spacing"
                type="range"
                min={20}
                max={32}
                step={2}
                value={theme.lineHeight}
                onChange={(e) =>
                  onPatchTheme({lineHeight: Number(e.target.value)})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </div>

            {/* Active Writing Style Quick Jump + Text Size */}
            <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  Writing style ({activeTemplateId})
                </span>
                <button
                  type="button"
                  onClick={() => setSection('writing')}
                  className="text-[11px] font-semibold text-[#D93025] hover:underline cursor-pointer"
                >
                  Choose font &amp; paper feel
                </button>
              </div>
              <div className="text-[11px] text-[#5A6578] dark:text-slate-400 flex items-center justify-between">
                <span>Font: {activeWritingStyle.fontFamily}</span>
                <span>Ink: {activeWritingStyle.inkStyleId}</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="nb-font-size"
                  className="text-[11px] font-semibold text-[#475569] dark:text-slate-300"
                >
                  Text size
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                  {Math.round(theme.lineHeight * activeWritingStyle.fontSizeRatio)} px
                </span>
              </div>
              <input
                id="nb-font-size"
                type="range"
                min={0.5}
                max={0.78}
                step={0.02}
                value={activeWritingStyle.fontSizeRatio}
                onChange={(e) => {
                  const ratio = Number(e.target.value);
                  const next = withTemplateWritingStyle(
                    theme,
                    activeTemplateId,
                    {fontSizeRatio: ratio},
                    activeTemplateId === 'notebook'
                  );
                  onPatchTheme({
                    fontSizeRatio: ratio,
                    writingStylesByTemplate: next.writingStylesByTemplate,
                  });
                }}
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </div>

            {/* Line Alignment Nudge (-10..+10 px, saved per template & per font) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="nb-line-alignment"
                  className="text-[11px] font-semibold text-[#475569] dark:text-slate-300"
                >
                  Line alignment
                </label>
                <div className="flex items-center gap-1.5">
                  {currentLineAlignPx !== 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onPatchTheme({
                          lineAlignmentOffsets: withThemeLineAlignment(
                            theme,
                            activeTemplateId,
                            0,
                            activeWritingStyle.fontFamily
                          ),
                        })
                      }
                      className="text-[10px] font-medium text-[#D93025] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                    {currentLineAlignPx > 0
                      ? `+${currentLineAlignPx.toFixed(1)}`
                      : currentLineAlignPx.toFixed(1)}{' '}
                    px
                  </span>
                </div>
              </div>
              <input
                id="nb-line-alignment"
                data-line-alignment-slider="true"
                type="range"
                min={-10}
                max={10}
                step={0.5}
                value={currentLineAlignPx}
                onChange={(e) =>
                  onPatchTheme({
                    lineAlignmentOffsets: withThemeLineAlignment(
                      theme,
                      activeTemplateId,
                      Number(e.target.value),
                      activeWritingStyle.fontFamily
                    ),
                  })
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
              <div className="text-[10px] text-[#64748B] dark:text-slate-400 flex items-center justify-between">
                <span>Nudge text up/down</span>
                <span className="font-mono truncate max-w-[160px]">
                  {activeTemplateId} · {activeWritingStyle.fontFamily}
                </span>
              </div>
            </div>

            {/* Page Width & Side Margins */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="nb-page-width"
                  className="text-[11px] font-semibold text-[#475569] dark:text-slate-300"
                >
                  Page width
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                  {theme.pageWidth} px
                </span>
              </div>
              <input
                id="nb-page-width"
                type="range"
                min={600}
                max={1100}
                step={20}
                value={theme.pageWidth}
                onChange={(e) =>
                  onPatchTheme({pageWidth: Number(e.target.value)})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="nb-side-margins"
                  className="text-[11px] font-semibold text-[#475569] dark:text-slate-300"
                >
                  Side margins
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                  {theme.sideMarginUnits.toFixed(1)} lines
                </span>
              </div>
              <input
                id="nb-side-margins"
                type="range"
                min={0.8}
                max={3.4}
                step={0.2}
                value={theme.sideMarginUnits}
                onChange={(e) =>
                  onPatchTheme({sideMarginUnits: Number(e.target.value)})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </div>

            {/* Text Alignment */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Text alignment
              </span>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#0F141E]">
                <button
                  type="button"
                  onClick={() => onPatchTheme({textAlign: 'justify'})}
                  className={`h-8 px-2.5 rounded-md inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                    theme.textAlign === 'justify'
                      ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-2xs'
                      : 'text-[#5A6578] dark:text-slate-400'
                  }`}
                >
                  <AlignJustify className="w-3.5 h-3.5" />
                  <span>Justify</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPatchTheme({textAlign: 'left'})}
                  className={`h-8 px-2.5 rounded-md inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                    theme.textAlign === 'left'
                      ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-2xs'
                      : 'text-[#5A6578] dark:text-slate-400'
                  }`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                  <span>Left</span>
                </button>
              </div>
            </div>

            {/* Margin Line On/Off + Position */}
            <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  Margin line
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={theme.showMarginLine}
                  onClick={() =>
                    onPatchTheme({showMarginLine: !theme.showMarginLine})
                  }
                  className={`h-7 px-3 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme.showMarginLine
                      ? 'bg-[#D93025] text-white'
                      : 'bg-[#F1F5F9] dark:bg-[#0F141E] text-[#5A6578] dark:text-slate-400 border border-[#E2E8F0] dark:border-[#283347]'
                  }`}
                >
                  {theme.showMarginLine ? 'On' : 'Off'}
                </button>
              </div>

              {theme.showMarginLine && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="nb-margin-pos"
                      className="text-[11px] text-[#64748B] dark:text-slate-400"
                    >
                      Margin position
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                      {theme.marginLineUnits.toFixed(1)} lines
                    </span>
                  </div>
                  <input
                    id="nb-margin-pos"
                    type="range"
                    min={1.4}
                    max={4.8}
                    step={0.2}
                    value={theme.marginLineUnits}
                    onChange={(e) =>
                      onPatchTheme({marginLineUnits: Number(e.target.value)})
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Hide / Show Notebook Page Header Label */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Hide page header label
              </span>
              <button
                type="button"
                role="switch"
                data-hide-page-header="true"
                aria-checked={Boolean(theme.hidePageHeader)}
                onClick={() =>
                  onPatchTheme({hidePageHeader: !theme.hidePageHeader})
                }
                className={`h-7 px-3 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  theme.hidePageHeader
                    ? 'bg-[#D93025] text-white'
                    : 'bg-[#F1F5F9] dark:bg-[#0F141E] text-[#5A6578] dark:text-slate-400 border border-[#E2E8F0] dark:border-[#283347]'
                }`}
              >
                {theme.hidePageHeader ? 'On' : 'Off'}
              </button>
            </div>

            {/* Spine Style */}
            <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Spine style
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SPINE_OPTIONS.map((sp) => {
                  const active = theme.spineStyle === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onPatchTheme({spineStyle: sp.id})}
                      className={`h-8 px-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025] font-semibold'
                          : 'border-[#E2E8F0] dark:border-[#283347] text-[#334155] dark:text-slate-300 hover:border-[#94A3B8]'
                      }`}
                    >
                      {sp.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {section === 'real' && (
          <RealNotebookAppearancePanel
            compact
            showPaperThemes={false}
            values={{
              bindingStyle: theme.bindingStyle,
              legacySpineStyle: theme.spineStyle,
              paperGrain: theme.paperGrain,
              paperGrainOpacity: theme.paperGrainOpacity,
              inkBlendMode: theme.inkBlendMode,
              highlighterColor: theme.highlighterColor,
              headerFontFamily: theme.headerFontFamily,
              bodyFontFamily: theme.bodyFontFamily,
            }}
            onChange={(patch) => {
              const next: Partial<NotebookCustomTheme> = {};
              if (patch.bindingStyle !== undefined) {
                next.bindingStyle = patch.bindingStyle;
                next.spineStyle =
                  patch.bindingStyle === 'spiral-left' || patch.bindingStyle === 'spiral-top'
                    ? 'spiral'
                    : patch.bindingStyle === 'stitched'
                    ? 'stitched'
                    : 'none';
              }
              if (patch.paperGrain !== undefined) next.paperGrain = patch.paperGrain;
              if (patch.paperGrainOpacity !== undefined) next.paperGrainOpacity = patch.paperGrainOpacity;
              if (patch.inkBlendMode !== undefined) next.inkBlendMode = patch.inkBlendMode;
              if (patch.highlighterColor !== undefined) next.highlighterColor = patch.highlighterColor;
              if (patch.headerFontFamily !== undefined) next.headerFontFamily = patch.headerFontFamily;
              if (patch.bodyFontFamily !== undefined) next.bodyFontFamily = patch.bodyFontFamily;
              onPatchTheme(next);
            }}
          />
        )}

        {section === 'presets' && (
          <>
            {/* Save Current Style as Custom Preset */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!presetName.trim()) return;
                onSavePreset(presetName.trim());
                setPresetName('');
              }}
              className="space-y-1.5"
            >
              <label
                htmlFor="nb-preset-name"
                className="text-[11px] font-semibold text-[#475569] dark:text-slate-300 block"
              >
                Save current style as preset
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="nb-preset-name"
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="e.g. Night Revision, UPSC Copy"
                  className="flex-1 min-w-0 h-9 rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                />
                <button
                  type="submit"
                  disabled={!presetName.trim()}
                  className="h-9 px-3 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            </form>

            {/* Saved Presets List */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                My saved presets
              </div>
              {presets.length === 0 ? (
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 py-3 text-center">
                  No custom presets yet. Adjust paper &amp; layout, then save a preset above.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {presets.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onApplyPreset(p)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <span
                          className="w-5 h-5 rounded border border-black/20 shrink-0"
                          style={{backgroundColor: p.theme.paperColor}}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[11.5px] truncate group-hover:text-[#D93025]">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-[#64748B] dark:text-slate-400">
                            {p.theme.paperStyle} · {p.theme.lineHeight}px ·{' '}
                            {p.theme.spineStyle}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(p.id)}
                        className="h-7 w-7 rounded-md inline-flex items-center justify-center text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                        aria-label={`Delete preset ${p.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Footer: Register Designer + Reset to Default */}
      <div className="px-3.5 py-2.5 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E]/80 shrink-0 space-y-2">
        {onOpenRegisterDesigner && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRegisterDesigner();
            }}
            className="w-full h-8 px-2.5 rounded-lg border border-[#D93025]/40 bg-[#D93025]/8 hover:bg-[#D93025]/14 text-[#D93025] text-[11px] font-semibold cursor-pointer"
          >
            Open Register Designer (mm · double-margin · stamps)
          </button>
        )}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onResetDefault}
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5A6578] dark:text-slate-300 hover:text-[#D93025] hover:bg-white dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to default</span>
          </button>
          <span className="text-[10.5px] text-[#64748B] dark:text-slate-400 tabular-nums">
            Contrast {contrast.ratio.toFixed(1)}:1
          </span>
        </div>
      </div>
    </div>
    </FloatingPanel>
  );
};

interface NotebookContentsPopoverProps {
  entries: NotebookTocEntry[];
  loading: boolean;
  currentPage: number;
  onJumpToEntry: (entry: NotebookTocEntry) => void;
  onClose: () => void;
}

export const NotebookContentsPopover: React.FC<NotebookContentsPopoverProps> = ({
  entries,
  loading,
  currentPage,
  onJumpToEntry,
  onClose,
}) => (
  <FloatingPanel
    panelId="notebook-contents"
    title={`Contents${entries.length > 0 ? ` · ${entries.length}` : ''}`}
    defaultWidth={296}
    defaultHeight={400}
    defaultPosition={{x: 16, y: 96}}
    onClose={onClose}
  >
  <div
    data-notebook-toc-panel="true"
    className="flex flex-col text-xs text-[#141B29] dark:text-slate-100"
  >
    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] shrink-0">
      <div className="flex items-center gap-2">
        <ListTree className="w-3.5 h-3.5 text-[#D93025]" />
        <span
          className="text-[13px] font-bold tracking-tight"
          style={{fontFamily: 'var(--font-display)'}}
        >
          Contents
        </span>
        {entries.length > 0 && (
          <span className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
            · {entries.length}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:text-[#141B29] dark:text-slate-400 dark:hover:text-white cursor-pointer"
        aria-label="Close Contents"
      >
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
      {loading ? (
        <div className="py-8 text-center text-[11px] text-[#64748B] dark:text-slate-400">
          Building contents list...
        </div>
      ) : entries.length === 0 ? (
        <div className="py-8 px-3 text-center text-[11px] text-[#64748B] dark:text-slate-400 space-y-1">
          <BookMarked className="w-5 h-5 mx-auto opacity-50" />
          <p>No headings detected yet in this document.</p>
        </div>
      ) : (
        entries.map((entry) => {
          const isCurrent = entry.pageNumber === currentPage;
          const indentClass =
            entry.level === 1 ? 'pl-2' : entry.level === 2 ? 'pl-5' : 'pl-8';
          return (
            <button
              key={`${entry.pageNumber}-${entry.id}`}
              type="button"
              onClick={() => onJumpToEntry(entry)}
              className={`w-full ${indentClass} pr-2.5 py-2 rounded-lg flex items-baseline justify-between gap-2 text-left transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-[#D93025]/10 text-[#D93025]'
                  : 'hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
              }`}
            >
              <span
                className={`truncate ${
                  entry.level === 1
                    ? 'font-semibold text-[12px]'
                    : entry.level === 2
                      ? 'font-medium text-[11.5px]'
                      : 'text-[11px] opacity-85'
                }`}
              >
                {entry.text}
              </span>
              <span className="text-[10.5px] font-mono tabular-nums text-[#64748B] dark:text-slate-400 shrink-0">
                p.{entry.pageNumber}
              </span>
            </button>
          );
        })
      )}
    </div>
  </div>
  </FloatingPanel>
);
