import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CaseSensitive,
  Eraser,
  Feather,
  Highlighter,
  History,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Paintbrush,
  Plus,
  Redo2,
  Replace,
  RotateCcw,
  ShieldAlert,
  Strikethrough,
  Subscript,
  Superscript,
  Trash2,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {subscribeCustomFonts} from '../engines/customFontsDb';
import {
  getAllAvailableFonts,
  resolveFontSpec,
} from '../engines/handwritingFontsEngine';
import {getClearedTextFormat, getParagraphStylePreset} from '../engines/insertExtrasEngine';
import {
  loadFavouriteFonts,
  subscribeFavouriteFonts,
} from '../utils/fontPickerStorage';
import type {
  NotebookCustomTheme,
  NotebookFontFamily,
  ParagraphStyleId,
  TextCaseMode,
  TextEditFontFamily,
  TextEditFormatStyle,
  TextEditHistoryEntry,
} from '../types/document';
import {WritingStyleControls} from './WritingStyleControls';
import {FontPicker} from './FontPicker';

interface TextEditStudioBarProps {
  notebookMode: boolean;
  format: TextEditFormatStyle;
  hasSelectedBox: boolean;
  canResetLine: boolean;
  canUndo: boolean;
  canRedo: boolean;
  formatPainterActive: boolean;
  editHistory: TextEditHistoryEntry[];
  notebookTheme?: NotebookCustomTheme;
  activeTemplateId?: string;
  defaultWritingFont?: NotebookFontFamily;
  onPatchNotebookTheme?: (patch: Partial<NotebookCustomTheme>) => void;
  onPatchFormat: (patch: Partial<TextEditFormatStyle>) => void;
  onChangeCase?: (mode: TextCaseMode) => void;
  onToggleBullets?: () => void;
  onToggleNumbering?: () => void;
  onToggleFormatPainter: () => void;
  onAddTextAnywhere: () => void;
  onFindAndReplace: (query: string, replacement: string, caseSensitive: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetSelectedLine: () => void;
  onResetCurrentPage: () => void;
  onClose: () => void;
}

const TEXT_COLORS = [
  '#141b29',
  '#d93025',
  '#1d4ed8',
  '#15803d',
  '#7c3aed',
  '#b45309',
];

const HIGHLIGHT_BG_COLORS = [
  'transparent',
  '#fde047',
  '#bbf7d0',
  '#fbcfe8',
  '#bfdbfe',
];

const PARAGRAPH_STYLE_OPTIONS: Array<{id: ParagraphStyleId; label: string}> = [
  {id: 'normal', label: 'Normal'},
  {id: 'no-spacing', label: 'No Spacing'},
  {id: 'h1', label: 'Heading 1'},
  {id: 'h2', label: 'Heading 2'},
  {id: 'h3', label: 'Heading 3'},
];

const CASE_OPTIONS: Array<{id: TextCaseMode; label: string}> = [
  {id: 'sentence', label: 'Sentence case'},
  {id: 'lower', label: 'lowercase'},
  {id: 'upper', label: 'UPPERCASE'},
  {id: 'title', label: 'Title Case'},
  {id: 'toggle', label: 'tOGGLE cASE'},
];

export const TextEditStudioBar: React.FC<TextEditStudioBarProps> = ({
  notebookMode,
  format,
  hasSelectedBox,
  canResetLine,
  canUndo,
  canRedo,
  formatPainterActive,
  editHistory,
  notebookTheme,
  activeTemplateId = 'notebook',
  defaultWritingFont,
  onPatchNotebookTheme,
  onPatchFormat,
  onChangeCase,
  onToggleBullets,
  onToggleNumbering,
  onToggleFormatPainter,
  onAddTextAnywhere,
  onFindAndReplace,
  onUndo,
  onRedo,
  onResetSelectedLine,
  onResetCurrentPage,
  onClose,
}) => {
  const [popover, setPopover] = useState<
    'none' | 'spacing' | 'find' | 'history' | 'more-format' | 'writing-style' | 'font-picker'
  >('none');
  const [findQuery, setFindQuery] = useState('');
  const [replaceValue, setReplaceValue] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [customFontsTick, setCustomFontsTick] = useState(0);
  const [favouriteFonts, setFavouriteFonts] = useState<string[]>(() =>
    loadFavouriteFonts()
  );

  useEffect(() => {
    const unsubCustom = subscribeCustomFonts(() =>
      setCustomFontsTick((v) => v + 1)
    );
    const unsubFav = subscribeFavouriteFonts(() =>
      setFavouriteFonts(loadFavouriteFonts())
    );
    return () => {
      unsubCustom();
      unsubFav();
    };
  }, []);
  void customFontsTick;

  useEffect(() => {
    if (popover === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPopover('none');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [popover]);

  const stepFontSize = (delta: number) => {
    const next = Math.max(8, Math.min(72, Math.round(format.fontSize) + delta));
    onPatchFormat({fontSize: next});
  };

  return (
    <div
      data-text-edit-toolbar="true"
      className="fixed bottom-16 md:bottom-11 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[calc(100vw-16px)] select-none"
      role="region"
      aria-label="Text Editing Toolbar"
    >
      {/* Contextual Popover: Reusable Font Picker (viewport-safe fixed portal) */}
      {popover === 'font-picker' &&
        createPortal(
          <div
            data-text-edit-font-popover="true"
            className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-3 bg-black/20 max-h-[100dvh] ff-modal-backdrop-enter"
            onClick={() => setPopover('none')}
          >
          <div className="flex flex-col max-h-full max-w-full min-h-0 ff-modal-enter" onClick={(e) => e.stopPropagation()}>
            <FontPicker
              mode="popover"
              className="min-h-0 max-h-full"
              title="Edit Text Font & Style"
              contextLabel="Applies to selected text box or edit"
              value={{
                fontFamily: format.fontFamily,
                fontSizePx: Math.round(format.fontSize),
                bold: format.isBold,
                italic: format.isItalic,
                color: format.color,
              }}
              availableScopes={['selection', 'box', 'page', 'document']}
              activeScope="box"
              showStyleControls={true}
              showSizeControl={true}
              showColorControl={true}
              compact={true}
              onChange={(patch, scope) => {
                const nextFmt: Partial<TextEditFormatStyle> = {};
                if (patch.fontFamily) nextFmt.fontFamily = patch.fontFamily;
                if (patch.fontSizePx !== undefined) nextFmt.fontSize = patch.fontSizePx;
                if (patch.bold !== undefined) nextFmt.isBold = patch.bold;
                if (patch.italic !== undefined) nextFmt.isItalic = patch.italic;
                if (patch.color !== undefined) nextFmt.color = patch.color;
                onPatchFormat(nextFmt);
                if (
                  (scope === 'page' || scope === 'document') &&
                  notebookTheme &&
                  onPatchNotebookTheme &&
                  patch.fontFamily
                ) {
                  onPatchNotebookTheme({
                    fontFamily: patch.fontFamily as NotebookFontFamily,
                  });
                }
              }}
              onSetDefault={
                notebookTheme && onPatchNotebookTheme
                  ? (val) => {
                      onPatchFormat({
                        fontFamily: val.fontFamily,
                        fontSize: val.fontSizePx,
                        ...(val.bold !== undefined ? {isBold: val.bold} : {}),
                        ...(val.italic !== undefined ? {isItalic: val.italic} : {}),
                        ...(val.color ? {color: val.color} : {}),
                      });
                      onPatchNotebookTheme({
                        fontFamily: val.fontFamily as NotebookFontFamily,
                      });
                    }
                  : undefined
              }
              onClose={() => setPopover('none')}
            />
          </div>
        </div>,
          document.body
        )}

      {/* Contextual Popover: Live Writing Style + Paper Feel */}
      {popover === 'writing-style' && (
        <div
          data-writing-style-popover="true"
          className="w-80 sm:w-96 max-w-[calc(100vw-16px)] rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-3.5 space-y-2.5 text-xs text-[#141B29] dark:text-slate-100 max-h-[65dvh] overflow-y-auto ff-popover-enter"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">Writing Style &amp; Paper Feel</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Writing Style popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {notebookTheme && onPatchNotebookTheme ? (
            <WritingStyleControls
              theme={notebookTheme}
              activeTemplateId={activeTemplateId}
              defaultWritingFont={defaultWritingFont}
              onPatchTheme={onPatchNotebookTheme}
              compact={true}
              onSelectFontExtra={(fontId) => onPatchFormat({fontFamily: fontId})}
            />
          ) : (
            <div className="grid grid-cols-1 gap-1 max-h-60 overflow-y-auto">
              {(() => {
                const all = getAllAvailableFonts();
                const favSet = new Set(favouriteFonts);
                const ordered = [
                  ...all.filter((f) => favSet.has(f.id)),
                  ...all.filter((f) => !favSet.has(f.id) && f.isCustom),
                  ...all.filter((f) => !favSet.has(f.id) && !f.isCustom),
                ];
                return ordered.map((f) => {
                  const selected = format.fontFamily === f.id;
                  const isFav = favSet.has(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      data-writing-font-id={f.id}
                      onClick={() =>
                        onPatchFormat({fontFamily: f.id as TextEditFontFamily})
                      }
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border cursor-pointer flex items-center justify-between gap-2 ${
                        selected
                          ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025]'
                          : 'border-[#E2E8F0] dark:border-[#283347] hover:border-[#94A3B8]'
                      }`}
                    >
                      <span
                        className="text-[13px] font-medium truncate"
                        style={{fontFamily: f.cssFamily}}
                      >
                        {isFav ? '★ ' : ''}
                        {f.label}
                      </span>
                      {f.isCustom && (
                        <span className="text-[9px] px-1 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 shrink-0">
                          Added
                        </span>
                      )}
                    </button>
                  );
                });
              })()}
            </div>
          )}
        </div>
      )}

      {/* Contextual Popover: More Home Formatting (Case, Lists, Indent, Clear) */}
      {popover === 'more-format' && (
        <div className="w-80 max-w-[calc(100vw-16px)] max-h-[65dvh] overflow-y-auto rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-3.5 space-y-3 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Paragraph, Lists &amp; Case</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Paragraph, Lists and Case popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Paragraph Styles */}
          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5A6578] dark:text-slate-400">
              Paragraph Style
            </div>
            <div className="grid grid-cols-3 gap-1">
              {PARAGRAPH_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    const preset = getParagraphStylePreset(opt.id);
                    onPatchFormat(preset);
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    (format.paragraphStyle ?? 'normal') === opt.id
                      ? 'border-[#D93025] bg-[#FEF2F2] dark:bg-[#3B181A] text-[#D93025]'
                      : 'border-[#E2E8F0] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lists & Indent */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              {onToggleBullets && (
                <button
                  type="button"
                  onClick={onToggleBullets}
                  disabled={!hasSelectedBox}
                  title="Toggle bulleted list"
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Bullets</span>
                </button>
              )}
              {onToggleNumbering && (
                <button
                  type="button"
                  onClick={onToggleNumbering}
                  disabled={!hasSelectedBox}
                  title="Toggle numbered list"
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                  <span>1.2.3</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onPatchFormat({
                    indentLevel: Math.max(0, (format.indentLevel ?? 0) - 1),
                  })
                }
                title="Decrease indent"
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              >
                <IndentDecrease className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onPatchFormat({
                    indentLevel: Math.min(6, (format.indentLevel ?? 0) + 1),
                  })
                }
                title="Increase indent"
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              >
                <IndentIncrease className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Change Case */}
          {onChangeCase && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5A6578] dark:text-slate-400">
                Change Case
              </div>
              <div className="flex flex-wrap gap-1">
                {CASE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!hasSelectedBox}
                    onClick={() => onChangeCase(opt.id)}
                    className="px-2 py-1 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 text-[11px] cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Clear Formatting */}
          <button
            type="button"
            onClick={() => onPatchFormat(getClearedTextFormat())}
            className="w-full h-8 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Clear All Formatting</span>
          </button>
        </div>
      )}

      {/* Contextual Popovers: Spacing / Find & Replace / Edit History */}
      {popover === 'spacing' && (
        <div className="w-72 max-w-[calc(100vw-16px)] max-h-[65dvh] overflow-y-auto rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-3.5 space-y-3 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Line &amp; Letter Spacing</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Line and Letter Spacing popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[#5A6578] dark:text-slate-400">Line spacing</span>
              <span className="font-mono tabular-nums">{format.lineHeight.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={2.2}
              step={0.05}
              value={format.lineHeight}
              onChange={(e) => onPatchFormat({lineHeight: Number(e.target.value)})}
              className="w-full accent-[#D93025] cursor-pointer"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[#5A6578] dark:text-slate-400">Letter spacing</span>
              <span className="font-mono tabular-nums">{format.letterSpacing.toFixed(1)}px</span>
            </div>
            <input
              type="range"
              min={-1}
              max={6}
              step={0.5}
              value={format.letterSpacing}
              onChange={(e) =>
                onPatchFormat({letterSpacing: Number(e.target.value)})
              }
              className="w-full accent-[#D93025] cursor-pointer"
            />
          </label>
        </div>
      )}

      {popover === 'find' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!findQuery) return;
            onFindAndReplace(findQuery, replaceValue, matchCase);
          }}
          className="w-80 max-w-[calc(100vw-16px)] max-h-[65dvh] overflow-y-auto rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-3.5 space-y-2.5 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">Find &amp; Replace (This Page)</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Find and Replace popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text…"
            className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
          />
          <input
            type="text"
            value={replaceValue}
            onChange={(e) => setReplaceValue(e.target.value)}
            placeholder="Replace with…"
            className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
          />
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5A6578] dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={matchCase}
                onChange={(e) => setMatchCase(e.target.checked)}
                className="accent-[#D93025]"
              />
              <span>Match case</span>
            </label>
            <button
              type="submit"
              disabled={!findQuery}
              className="h-8 px-3 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Replace All
            </button>
          </div>
        </form>
      )}

      {popover === 'history' && (
        <div className="w-80 max-w-[calc(100vw-16px)] max-h-[min(15rem,65dvh)] flex flex-col rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl overflow-hidden text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter">
          <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
            <span className="font-semibold">
              Text Edit History ({editHistory.length})
            </span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Text Edit History popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#243044] p-2">
            {editHistory.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-[#5A6578] dark:text-slate-400">
                No text edits recorded yet.
              </div>
            ) : (
              editHistory.slice(0, 25).map((entry) => (
                <div key={entry.id} className="py-1.5 px-1.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span className="capitalize">
                      {entry.action.replace('-', ' ')} · p.{entry.pageNumber}
                    </span>
                    <span className="text-[10px] font-mono text-[#64748B]">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  {entry.afterText && (
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                      “{entry.afterText}”
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Subtle Visual Overlay Notice (Original PDF View only) */}
      {!notebookMode && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white/90 dark:bg-[#151C28]/90 border border-[#E2E8F0] dark:border-[#243044] text-[11px] text-[#5A6578] dark:text-slate-400 shadow-xs">
          <ShieldAlert className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Visual overlay — not secure redaction</span>
          {formatPainterActive && (
            <span className="text-[#D93025] font-medium">
              · Format painter active (click a text box)
            </span>
          )}
        </div>
      )}

      {/* Main Formatting Bar */}
      <div className="flex flex-wrap items-center justify-center gap-1 px-2.5 py-1.5 rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl text-xs text-[#141B29] dark:text-slate-100">
        {/* Reusable Font Picker Trigger (visible Aa + current font name) */}
        <button
          type="button"
          data-text-edit-font-btn="true"
          onClick={() =>
            setPopover((p) => (p === 'font-picker' ? 'none' : 'font-picker'))
          }
          title="Open Font & Text Style picker (search, favourites, script fallback)"
          className={`min-h-[44px] xl:min-h-8 h-8 max-w-[170px] px-2 rounded-lg border inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors ${
            popover === 'font-picker'
              ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
              : 'border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] hover:border-[#94A3B8]'
          }`}
        >
          <span className="font-bold text-[#D93025] shrink-0">Aa</span>
          <span
            className="truncate"
            style={{fontFamily: resolveFontSpec(format.fontFamily).cssFamily}}
          >
            {resolveFontSpec(format.fontFamily).shortLabel}
          </span>
        </button>

        <button
          type="button"
          data-writing-style-trigger="true"
          onClick={() =>
            setPopover((p) => (p === 'writing-style' ? 'none' : 'writing-style'))
          }
          title="Paper-feel options (ink presets, texture, pencil grain & wobble)"
          className={`min-h-[44px] xl:min-h-8 h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
            popover === 'writing-style'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Feather className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Paper feel</span>
        </button>

        {/* Font Size + Grow / Shrink */}
        <div className="flex items-center gap-0.5">
          <select
            value={Math.round(format.fontSize)}
            onChange={(e) => onPatchFormat({fontSize: Number(e.target.value)})}
            aria-label="Font size"
            className="h-8 w-14 px-1 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs font-mono tabular-nums cursor-pointer"
          >
            {[8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 44].map((sz) => (
              <option key={sz} value={sz}>
                {sz}pt
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => stepFontSize(2)}
            title="Grow font size"
            aria-label="Grow font size"
            className="w-7 h-8 rounded-lg inline-flex items-center justify-center text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            A+
          </button>
          <button
            type="button"
            onClick={() => stepFontSize(-2)}
            title="Shrink font size"
            aria-label="Shrink font size"
            className="w-7 h-8 rounded-lg inline-flex items-center justify-center text-[10px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            A-
          </button>
        </div>

        {/* B / I / U / Strike / Sub / Super */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onPatchFormat({isBold: !format.isBold})}
            aria-pressed={format.isBold}
            title="Bold"
            className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isBold
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPatchFormat({isItalic: !format.isItalic})}
            aria-pressed={format.isItalic}
            title="Italic"
            className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isItalic
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPatchFormat({isUnderline: !format.isUnderline})}
            aria-pressed={format.isUnderline}
            title="Underline"
            className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isUnderline
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onPatchFormat({isStrikethrough: !format.isStrikethrough})
            }
            aria-pressed={Boolean(format.isStrikethrough)}
            title="Strikethrough"
            className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isStrikethrough
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onPatchFormat({
                isSubscript: !format.isSubscript,
                isSuperscript: false,
              })
            }
            aria-pressed={Boolean(format.isSubscript)}
            title="Subscript"
            className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isSubscript
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Subscript className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onPatchFormat({
                isSuperscript: !format.isSuperscript,
                isSubscript: false,
              })
            }
            aria-pressed={Boolean(format.isSuperscript)}
            title="Superscript"
            className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isSuperscript
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Superscript className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-0.5" />

        {/* Text Color Swatches + Custom */}
        <div className="flex items-center gap-1" title="Text colour">
          {TEXT_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onPatchFormat({color: hex})}
              aria-label={`Text color ${hex}`}
              className={`w-4 h-4 rounded-full cursor-pointer ${
                format.color.toLowerCase() === hex
                  ? 'ring-2 ring-offset-1 ring-[#D93025]'
                  : ''
              }`}
              style={{backgroundColor: hex}}
            />
          ))}
          <input
            type="color"
            value={format.color}
            onChange={(e) => onPatchFormat({color: e.target.value})}
            aria-label="Custom text colour"
            className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
          />
        </div>

        {/* Highlight Background */}
        <div className="flex items-center gap-1 pl-1" title="Text highlight">
          <Highlighter className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400" />
          {HIGHLIGHT_BG_COLORS.map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => onPatchFormat({highlightBgColor: bg})}
              aria-label={bg === 'transparent' ? 'No highlight' : `Highlight ${bg}`}
              className={`w-4 h-4 rounded-xs border border-slate-300 dark:border-slate-600 cursor-pointer ${
                format.highlightBgColor === bg
                  ? 'ring-2 ring-offset-1 ring-[#D93025]'
                  : ''
              }`}
              style={{
                backgroundColor: bg === 'transparent' ? 'transparent' : bg,
                backgroundImage:
                  bg === 'transparent'
                    ? 'linear-gradient(135deg, transparent 45%, #dc2626 45%, #dc2626 55%, transparent 55%)'
                    : undefined,
              }}
            />
          ))}
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-0.5" />

        {/* Alignment */}
        <div className="flex items-center gap-0.5">
          {(
            [
              {id: 'left', icon: AlignLeft, label: 'Align left'},
              {id: 'center', icon: AlignCenter, label: 'Align center'},
              {id: 'right', icon: AlignRight, label: 'Align right'},
              {id: 'justify', icon: AlignJustify, label: 'Justify'},
            ] as const
          ).map(({id, icon: Icon, label}) => (
            <button
              key={id}
              type="button"
              onClick={() => onPatchFormat({textAlign: id})}
              title={label}
              aria-label={label}
              className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                format.textAlign === id
                  ? 'bg-[#D93025]/15 text-[#D93025]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>

        {/* Paragraph, Lists, Case & Clear Formatting popover trigger */}
        <button
          type="button"
          onClick={() =>
            setPopover((p) => (p === 'more-format' ? 'none' : 'more-format'))
          }
          title="Paragraph styles, lists, indent, change case, clear formatting"
          className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
            popover === 'more-format'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <CaseSensitive className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Styles</span>
        </button>

        {/* Spacing / Format Painter / Add Text / Find & Replace */}
        <button
          type="button"
          onClick={() =>
            setPopover((p) => (p === 'spacing' ? 'none' : 'spacing'))
          }
          title="Line & letter spacing"
          className={`h-8 px-2 rounded-lg text-[11px] font-medium cursor-pointer ${
            popover === 'spacing'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Spacing
        </button>

        <button
          type="button"
          onClick={onToggleFormatPainter}
          disabled={!hasSelectedBox && !formatPainterActive}
          title="Format painter (copy style from selected text to next clicked text)"
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center disabled:opacity-35 cursor-pointer ${
            formatPainterActive
              ? 'bg-[#D93025] text-white'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Paintbrush className="w-3.5 h-3.5" />
        </button>

        {!notebookMode && (
          <button
            type="button"
            onClick={onAddTextAnywhere}
            title="Add new text box anywhere on this page"
            className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Text</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setPopover((p) => (p === 'find' ? 'none' : 'find'))}
          title="Find & Replace text on this page"
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
            popover === 'find'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Replace className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-0.5" />

        {/* Undo / Redo / Reset Line / Reset Page / History */}
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo text edit"
          className="w-7 h-8 rounded-lg inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo text edit"
          className="w-7 h-8 rounded-lg inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        {canResetLine && (
          <button
            type="button"
            onClick={onResetSelectedLine}
            title="Reset selected line back to original PDF text"
            className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Line</span>
          </button>
        )}

        <button
          type="button"
          onClick={onResetCurrentPage}
          title="Reset all text edits on this page"
          className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium text-[#5A6578] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap"
        >
          <Trash2 className="w-3 h-3" />
          <span className="hidden lg:inline">Reset Page</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setPopover((p) => (p === 'history' ? 'none' : 'history'))
          }
          title="Text Edit History"
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
            popover === 'history'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <History className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Close text editing bar"
          aria-label="Close text editing bar"
          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
