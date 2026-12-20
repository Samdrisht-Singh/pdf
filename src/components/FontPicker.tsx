import {
  AlertTriangle,
  Bold,
  Check,
  Clock,
  Italic,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  deleteCustomFont,
  importCustomFontFile,
  loadAndRegisterAllCustomFonts,
  subscribeCustomFonts,
} from '../engines/customFontsDb';
import {
  getAllAvailableFonts,
  resolveFontSpec,
  type BundledFontCatalogEntry,
} from '../engines/handwritingFontsEngine';
import type {TextEditFontFamily} from '../types/document';
import {
  FONT_COLOR_PRESETS,
  FONT_PICKER_CATEGORIES,
  FONT_SAMPLE_LINE,
  FONT_SIZE_PRESETS,
  clampFontSizePx,
  getFontScriptWarnings,
  loadFavouriteFonts,
  loadRecentFonts,
  matchesFontCategory,
  recordRecentFont,
  toggleFavouriteFont,
  type FontPickerCategory,
} from '../utils/fontPickerStorage';

export type FontPickerScope =
  | 'selection'
  | 'box'
  | 'page'
  | 'document'
  | 'notebook';

const SCOPE_LABELS: Record<FontPickerScope, string> = {
  selection: 'Selection',
  box: 'This box',
  page: 'This page',
  document: 'Whole doc',
  notebook: 'Notebook',
};

export interface FontPickerValue {
  fontFamily: string;
  fontSizePx: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
}

export interface FontPickerChangePatch {
  fontFamily?: TextEditFontFamily;
  fontSizePx?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
}

export interface FontPickerProps {
  value: FontPickerValue;
  onChange: (patch: FontPickerChangePatch, scope?: FontPickerScope) => void;
  availableScopes?: FontPickerScope[];
  activeScope?: FontPickerScope;
  onScopeChange?: (scope: FontPickerScope) => void;
  onSetDefault?: (value: {
    fontFamily: TextEditFontFamily;
    fontSizePx: number;
    bold?: boolean;
    italic?: boolean;
    color?: string;
  }) => void;
  onClose?: () => void;
  sampleText?: string;
  mode?: 'popover' | 'inline';
  title?: string;
  showStyleControls?: boolean;
  showSizeControl?: boolean;
  showColorControl?: boolean;
  compact?: boolean;
  className?: string;
  contextLabel?: string;
}

export const FontPicker: React.FC<FontPickerProps> = ({
  value,
  onChange,
  availableScopes,
  activeScope,
  onScopeChange,
  onSetDefault,
  onClose,
  sampleText,
  mode = 'popover',
  title = 'Font & Text Style',
  showStyleControls = true,
  showSizeControl = true,
  showColorControl = true,
  compact = false,
  className = '',
  contextLabel,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FontPickerCategory>('all');
  const [hoveredFontId, setHoveredFontId] = useState<string | null>(null);
  const [recents, setRecents] = useState<TextEditFontFamily[]>(() =>
    loadRecentFonts()
  );
  const [favourites, setFavourites] = useState<TextEditFontFamily[]>(() =>
    loadFavouriteFonts()
  );
  const [localScope, setLocalScope] = useState<FontPickerScope>(
    activeScope ?? availableScopes?.[0] ?? 'page'
  );
  const [sizeInput, setSizeInput] = useState<string>(
    String(clampFontSizePx(value.fontSizePx, 14))
  );
  const [defaultSavedFlash, setDefaultSavedFlash] = useState(false);
  const [customFontsTick, setCustomFontsTick] = useState(0);
  const [importingFont, setImportingFont] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void loadAndRegisterAllCustomFonts();
    return subscribeCustomFonts(() => {
      setCustomFontsTick((v) => v + 1);
    });
  }, []);

  useEffect(() => {
    setSizeInput(String(clampFontSizePx(value.fontSizePx, 14)));
  }, [value.fontSizePx]);

  useEffect(() => {
    if (activeScope) {
      setLocalScope(activeScope);
    }
  }, [activeScope]);

  useEffect(() => {
    if (mode !== 'popover') return undefined;
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [mode, onClose]);

  const availableFonts = useMemo(() => {
    void customFontsTick;
    return getAllAvailableFonts();
  }, [customFontsTick]);

  const effectiveScope = activeScope ?? localScope;
  const activeSpec = useMemo(() => {
    void customFontsTick;
    return resolveFontSpec(value.fontFamily);
  }, [value.fontFamily, customFontsTick]);
  const previewSpec = useMemo(() => {
    void customFontsTick;
    return hoveredFontId ? resolveFontSpec(hoveredFontId) : activeSpec;
  }, [hoveredFontId, activeSpec, customFontsTick]);

  const previewWarnings = useMemo(
    () => getFontScriptWarnings(previewSpec.id, sampleText ?? FONT_SAMPLE_LINE),
    [previewSpec.id, sampleText]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredFonts = useMemo(() => {
    return availableFonts.filter((entry) => {
      if (!matchesFontCategory(entry, category)) return false;
      if (!normalizedQuery) return true;
      return (
        entry.label.toLowerCase().includes(normalizedQuery) ||
        entry.shortLabel.toLowerCase().includes(normalizedQuery) ||
        entry.scriptCoverage.toLowerCase().includes(normalizedQuery) ||
        entry.id.toLowerCase().includes(normalizedQuery) ||
        (entry.isCustom && 'imported custom user uploaded'.includes(normalizedQuery)) ||
        (entry.supportsDevanagari && 'hindi devanagari'.includes(normalizedQuery)) ||
        (entry.supportsGurmukhi && 'punjabi gurmukhi'.includes(normalizedQuery)) ||
        (entry.category === 'handwriting' && 'handwriting cursive pen'.includes(normalizedQuery))
      );
    });
  }, [availableFonts, category, normalizedQuery]);

  const favouriteEntries = useMemo(() => {
    if (normalizedQuery || category !== 'all') return [];
    return favourites
      .map((id) => availableFonts.find((f) => f.id === id))
      .filter((f): f is BundledFontCatalogEntry => Boolean(f));
  }, [availableFonts, favourites, normalizedQuery, category]);

  const recentEntries = useMemo(() => {
    if (normalizedQuery || category !== 'all') return [];
    return recents
      .filter((id) => !favourites.includes(id))
      .map((id) => availableFonts.find((f) => f.id === id))
      .filter((f): f is BundledFontCatalogEntry => Boolean(f));
  }, [availableFonts, recents, favourites, normalizedQuery, category]);

  const handleSelectFont = (entry: BundledFontCatalogEntry) => {
    const id = entry.id as TextEditFontFamily;
    setRecents(recordRecentFont(id));
    onChange({fontFamily: id}, effectiveScope);
  };

  const handleImportFontFiles = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';

    setImportingFont(true);
    setImportFeedback(null);
    let lastImportedId: TextEditFontFamily | null = null;
    let lastImportedName = '';
    let errorMsg: string | null = null;
    let count = 0;

    for (const file of files) {
      try {
        const saved = await importCustomFontFile(file);
        lastImportedId = saved.fontFamilyId;
        lastImportedName = saved.name;
        count += 1;
      } catch (err) {
        errorMsg =
          err instanceof Error
            ? err.message
            : `Could not import "${file.name}".`;
      }
    }

    setImportingFont(false);

    if (lastImportedId) {
      setRecents(recordRecentFont(lastImportedId));
      onChange({fontFamily: lastImportedId}, effectiveScope);
      setImportFeedback({
        kind: errorMsg ? 'error' : 'success',
        text: errorMsg
          ? `Imported ${count}, one failed: ${errorMsg}`
          : count === 1
            ? `Imported "${lastImportedName}" permanently & applied.`
            : `Imported ${count} fonts permanently.`,
      });
    } else if (errorMsg) {
      setImportFeedback({kind: 'error', text: errorMsg});
    }
  };

  const handleDeleteCustomFont = async (
    e: React.MouseEvent,
    entry: BundledFontCatalogEntry
  ) => {
    e.stopPropagation();
    if (!entry.customFontId) return;
    try {
      await deleteCustomFont(entry.customFontId);
      setFavourites(loadFavouriteFonts());
      setRecents(loadRecentFonts());
      if (value.fontFamily === entry.id) {
        onChange({fontFamily: 'kalam'}, effectiveScope);
      }
      setImportFeedback({
        kind: 'success',
        text: `Removed "${entry.label}".`,
      });
    } catch (err) {
      setImportFeedback({
        kind: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to remove imported font.',
      });
    }
  };

  const handleToggleFav = (
    e: React.MouseEvent,
    entry: BundledFontCatalogEntry
  ) => {
    e.stopPropagation();
    setFavourites(toggleFavouriteFont(entry.id));
  };

  const commitSizeValue = (raw: string | number) => {
    const clamped = clampFontSizePx(raw, clampFontSizePx(value.fontSizePx, 14));
    setSizeInput(String(clamped));
    onChange({fontSizePx: clamped}, effectiveScope);
  };

  const handleScopeSelect = (scope: FontPickerScope) => {
    setLocalScope(scope);
    onScopeChange?.(scope);
  };

  const handleSetDefault = () => {
    const spec = resolveFontSpec(value.fontFamily);
    onSetDefault?.({
      fontFamily: spec.id as TextEditFontFamily,
      fontSizePx: clampFontSizePx(value.fontSizePx, 14),
      bold: value.bold,
      italic: value.italic,
      color: value.color,
    });
    setDefaultSavedFlash(true);
    window.setTimeout(() => setDefaultSavedFlash(false), 1600);
  };

  const renderFontRow = (
    entry: BundledFontCatalogEntry,
    sectionPrefix: string
  ) => {
    const isSelected = activeSpec.id === entry.id;
    const isFav = favourites.includes(entry.id as TextEditFontFamily);
    const warnings = getFontScriptWarnings(entry.id, sampleText);
    const hasPartialScript = warnings.missingHindi || warnings.missingPunjabi;

    return (
      <div
        key={`${sectionPrefix}-${entry.id}`}
        data-font-picker-row={entry.id}
        data-font-picker-section={sectionPrefix}
        onMouseEnter={() => setHoveredFontId(entry.id)}
        onMouseLeave={() =>
          setHoveredFontId((curr) => (curr === entry.id ? null : curr))
        }
        onClick={() => handleSelectFont(entry)}
        role="option"
        aria-selected={isSelected}
        className={`group flex items-center gap-2 rounded-lg border px-2.5 transition-colors cursor-pointer select-none min-h-[44px] xl:min-h-9 ${
          isSelected
            ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025]'
            : 'border-[#E2E8F0] dark:border-[#283347] bg-white/80 dark:bg-[#0F141E]/70 hover:border-[#94A3B8] text-[#141B29] dark:text-slate-100'
        }`}
      >
        <div className="min-w-0 flex-1 py-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="text-[14px] leading-tight truncate"
              style={{fontFamily: entry.cssFamily}}
            >
              {entry.label}
            </span>
            {entry.isCustom && (
              <span className="text-[9px] font-semibold uppercase px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                Imported
              </span>
            )}
            {isSelected && (
              <Check className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[#64748B] dark:text-slate-400">
            <span className="truncate">{entry.scriptCoverage}</span>
            {hasPartialScript && (
              <span
                data-font-script-warning={entry.id}
                title={warnings.warningText ?? undefined}
                className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-400 shrink-0"
              >
                <AlertTriangle className="w-3 h-3" />
                <span className="hidden sm:inline">Fallback</span>
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center shrink-0">
          {entry.isCustom && (
            <button
              type="button"
              data-font-delete-custom={entry.id}
              onClick={(e) => void handleDeleteCustomFont(e, entry)}
              aria-label={`Remove imported font ${entry.label}`}
              title="Delete imported font"
              className="shrink-0 flex items-center justify-center rounded-md text-[#94A3B8] hover:text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer min-w-[38px] min-h-[38px] xl:min-w-7 xl:min-h-7"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            data-font-fav-toggle={entry.id}
            onClick={(e) => handleToggleFav(e, entry)}
            aria-label={
              isFav
                ? `Remove ${entry.shortLabel} from favourites`
                : `Add ${entry.shortLabel} to favourites`
            }
            title={isFav ? 'Remove from favourites' : 'Star as favourite'}
            className={`shrink-0 flex items-center justify-center rounded-md transition-colors cursor-pointer min-w-[44px] min-h-[44px] xl:min-w-7 xl:min-h-7 ${
              isFav
                ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                : 'text-[#94A3B8] hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      data-font-picker="true"
      data-font-picker-mode={mode}
      className={`text-[#141B29] dark:text-slate-100 ${
        mode === 'popover'
          ? 'w-[min(94vw,420px)] max-h-[min(86vh,680px)] rounded-2xl border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] shadow-2xl flex flex-col overflow-hidden'
          : 'w-full rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC]/80 dark:bg-[#101622]/80 flex flex-col overflow-hidden'
      } ${className}`}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 bg-white/90 dark:bg-[#151C28]">
        <div className="min-w-0 flex items-center gap-2">
          <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-[#D93025]/10 text-[#D93025] font-bold text-xs shrink-0">
            Aa
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{title}</div>
            {contextLabel && (
              <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                {contextLabel}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-[#283347] truncate max-w-[120px]"
            style={{fontFamily: activeSpec.cssFamily}}
          >
            {activeSpec.shortLabel}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close font picker"
              className="flex items-center justify-center rounded-lg text-[#5A6578] hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-w-[44px] min-h-[44px] xl:min-w-7 xl:min-h-7"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {/* Live Preview Sample Box */}
        <div
          data-font-picker-preview="true"
          data-preview-font-id={previewSpec.id}
          className="rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-[#FFFDF8] dark:bg-[#0F141E] px-2.5 py-1.5 space-y-0.5"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] text-[#64748B] dark:text-slate-400">
            <span className="truncate font-medium">
              {hoveredFontId ? `Previewing: ${previewSpec.label}` : previewSpec.label}
            </span>
            <span className="shrink-0 font-mono">
              {clampFontSizePx(value.fontSizePx, 14)}px
            </span>
          </div>
          <div
            data-font-picker-sample="true"
            className="leading-snug break-words"
            style={{
              fontFamily: previewSpec.cssFamily,
              fontSize: `${Math.min(26, Math.max(13, clampFontSizePx(value.fontSizePx, 14)))}px`,
              fontWeight: value.bold ? 700 : 400,
              fontStyle: value.italic ? 'italic' : 'normal',
              color: value.color || undefined,
            }}
          >
            {FONT_SAMPLE_LINE}
          </div>
          {previewWarnings.warningText && (
            <div
              data-font-picker-warning-banner="true"
              className="flex items-center gap-1 text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded px-1.5 py-0.5 mt-0.5"
            >
              <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="truncate">{previewWarnings.warningText}</span>
            </div>
          )}
        </div>

        {/* Size + Style Controls Row */}
        {(showSizeControl || showStyleControls) && (
          <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-white/80 dark:bg-[#0F141E]/60 p-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {showSizeControl && (
                <div className="flex items-center gap-1">
                  <label className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                    Size
                  </label>
                  <input
                    type="number"
                    data-font-size-input="true"
                    min={6}
                    max={96}
                    value={sizeInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setSizeInput(raw);
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed >= 6 && parsed <= 96) {
                        onChange({fontSizePx: Math.round(parsed)}, effectiveScope);
                      }
                    }}
                    onBlur={() => commitSizeValue(sizeInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitSizeValue(sizeInput);
                      }
                    }}
                    className="w-14 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] px-1.5 text-xs font-mono text-center min-h-[44px] xl:min-h-7 focus:outline-none focus:ring-2 focus:ring-[#D93025]/40"
                    aria-label="Font size in pixels"
                  />
                  <span className="text-[10px] text-[#64748B]">px</span>
                </div>
              )}

              {showStyleControls && (
                <div className="flex items-center gap-1 ml-auto">
                  <button
                    type="button"
                    data-font-bold-toggle="true"
                    onClick={() =>
                      onChange({bold: !value.bold}, effectiveScope)
                    }
                    aria-pressed={Boolean(value.bold)}
                    title="Bold"
                    aria-label="Toggle bold"
                    className={`flex items-center justify-center rounded-md border cursor-pointer transition-colors min-w-[44px] min-h-[44px] xl:min-w-7 xl:min-h-7 ${
                      value.bold
                        ? 'border-[#D93025] bg-[#D93025] text-white'
                        : 'border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-font-italic-toggle="true"
                    onClick={() =>
                      onChange({italic: !value.italic}, effectiveScope)
                    }
                    aria-pressed={Boolean(value.italic)}
                    title="Italic"
                    aria-label="Toggle italic"
                    className={`flex items-center justify-center rounded-md border cursor-pointer transition-colors min-w-[44px] min-h-[44px] xl:min-w-7 xl:min-h-7 ${
                      value.italic
                        ? 'border-[#D93025] bg-[#D93025] text-white'
                        : 'border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {showSizeControl && (
              <div
                data-font-size-presets="true"
                className="flex items-center gap-1 overflow-x-auto pb-0.5"
              >
                {FONT_SIZE_PRESETS.map((preset) => {
                  const active = clampFontSizePx(value.fontSizePx, 14) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-font-size-preset={preset}
                      onClick={() => commitSizeValue(preset)}
                      className={`shrink-0 rounded border px-1.5 text-[10.5px] font-mono cursor-pointer transition-colors min-h-[34px] xl:min-h-6 ${
                        active
                          ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                          : 'border-[#E2E8F0] dark:border-[#283347] hover:border-[#94A3B8] text-[#475569] dark:text-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            )}

            {showStyleControls && showColorControl && (
              <div className="flex items-center gap-1.5 pt-0.5 overflow-x-auto">
                <span className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400 shrink-0">
                  Colour
                </span>
                {FONT_COLOR_PRESETS.map((swatch) => {
                  const active =
                    (value.color ?? '').toLowerCase() ===
                    swatch.value.toLowerCase();
                  return (
                    <button
                      key={swatch.value}
                      type="button"
                      title={swatch.label}
                      aria-label={swatch.label}
                      onClick={() =>
                        onChange({color: swatch.value}, effectiveScope)
                      }
                      className={`w-5 h-5 shrink-0 rounded-full border-2 cursor-pointer transition-transform ${
                        active
                          ? 'border-[#D93025] scale-110'
                          : 'border-white dark:border-[#1E293B] shadow-xs hover:scale-105'
                      }`}
                      style={{backgroundColor: swatch.value}}
                    />
                  );
                })}
                <input
                  type="color"
                  aria-label="Custom text colour"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(value.color ?? '')
                      ? value.color
                      : '#141B29'
                  }
                  onChange={(e) =>
                    onChange({color: e.target.value}, effectiveScope)
                  }
                  className="w-6 h-5 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-transparent cursor-pointer"
                />
              </div>
            )}
          </div>
        )}

        {/* Scope Selector */}
        {availableScopes && availableScopes.length > 0 && (
          <div
            className="flex items-center gap-1 overflow-x-auto pb-0.5"
            data-font-scope-bar="true"
          >
            <span className="text-[10px] font-semibold text-[#5A6578] dark:text-slate-400 mr-0.5 shrink-0">
              Apply:
            </span>
            {availableScopes.map((scope) => {
              const active = effectiveScope === scope;
              return (
                <button
                  key={scope}
                  type="button"
                  data-font-scope={scope}
                  onClick={() => handleScopeSelect(scope)}
                  className={`shrink-0 rounded-md border px-1.5 text-[10.5px] font-medium cursor-pointer transition-colors min-h-[34px] xl:min-h-6 ${
                    active
                      ? 'border-[#D93025] bg-[#D93025] text-white'
                      : 'border-[#E2E8F0] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[#334155] dark:text-slate-300 hover:border-[#94A3B8]'
                  }`}
                >
                  {SCOPE_LABELS[scope]}
                </button>
              );
            })}
          </div>
        )}

        {/* Search Input + Import Font */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              data-font-search-input="true"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search fonts (Kalam, Hindi, Punjabi, Serif)..."
              className="w-full rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F141E] pl-8 pr-8 text-xs min-h-[44px] xl:min-h-8 focus:outline-none focus:ring-2 focus:ring-[#D93025]/40"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear font search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <input
            ref={importInputRef}
            type="file"
            data-font-import-input="true"
            accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
            multiple
            className="hidden"
            onChange={(e) => void handleImportFontFiles(e)}
          />
          <button
            type="button"
            data-font-import-btn="true"
            disabled={importingFont}
            onClick={() => importInputRef.current?.click()}
            title="Import .ttf, .otf, .woff, or .woff2 font permanently"
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#D93025]/40 bg-[#D93025]/10 hover:bg-[#D93025] text-[#D93025] hover:text-white px-2.5 text-[11px] font-semibold cursor-pointer transition-colors min-h-[44px] xl:min-h-8 disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{importingFont ? 'Adding…' : 'Import'}</span>
          </button>
        </div>

        {importFeedback && (
          <div
            data-font-import-feedback="true"
            className={`rounded-lg border px-2 py-1 text-[10.5px] ${
              importFeedback.kind === 'error'
                ? 'border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
            }`}
          >
            {importFeedback.text}
          </div>
        )}

        {/* Category Filter Tabs */}
        <div
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
          data-font-category-tabs="true"
        >
          {FONT_PICKER_CATEGORIES.map((tab) => {
            const active = category === tab.id;
            const customCount =
              tab.id === 'custom'
                ? availableFonts.filter((f) => f.isCustom).length
                : 0;
            return (
              <button
                key={tab.id}
                type="button"
                data-font-category={tab.id}
                onClick={() => setCategory(tab.id)}
                className={`shrink-0 rounded-md border px-1.5 text-[10.5px] font-medium cursor-pointer transition-colors min-h-[34px] xl:min-h-6 ${
                  active
                    ? 'border-[#141B29] dark:border-slate-100 bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29]'
                    : 'border-[#E2E8F0] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[#475569] dark:text-slate-300 hover:border-[#94A3B8]'
                }`}
              >
                {tab.label}
                {customCount > 0 ? ` (${customCount})` : ''}
              </button>
            );
          })}
        </div>

        {/* Favourites */}
        {favouriteEntries.length > 0 && (
          <div className="space-y-1" data-font-section="favourites">
            <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              <Star className="w-3 h-3 fill-current" />
              <span>Favourites ({favouriteEntries.length})</span>
            </div>
            <div className="space-y-1" role="listbox" aria-label="Favourite fonts">
              {favouriteEntries.map((entry) => renderFontRow(entry, 'fav'))}
            </div>
          </div>
        )}

        {/* Recently Used */}
        {recentEntries.length > 0 && (
          <div className="space-y-1" data-font-section="recent">
            <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#5A6578] dark:text-slate-400">
              <Clock className="w-3 h-3" />
              <span>Recently used ({recentEntries.length})</span>
            </div>
            <div className="space-y-1" role="listbox" aria-label="Recently used fonts">
              {recentEntries.map((entry) => renderFontRow(entry, 'recent'))}
            </div>
          </div>
        )}

        {/* Main Font List */}
        <div className="space-y-1" data-font-section="all">
          <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-[#5A6578] dark:text-slate-400">
            <span>
              {category === 'all'
                ? 'All fonts'
                : FONT_PICKER_CATEGORIES.find((c) => c.id === category)?.label}{' '}
              ({filteredFonts.length})
            </span>
            <span className="font-normal normal-case text-[10px]">
              Offline · bundled + imported
            </span>
          </div>
          {filteredFonts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] py-5 px-3 text-center text-xs text-[#64748B]">
              {category === 'custom' && !query
                ? 'No imported fonts yet. Click Import to add .ttf, .otf, .woff, or .woff2 files.'
                : `No fonts match “${query}”.`}
            </div>
          ) : (
            <div
              className={`space-y-1 overflow-y-auto pr-0.5 ${
                compact ? 'max-h-52' : mode === 'inline' ? 'max-h-72' : 'max-h-64'
              }`}
              role="listbox"
              aria-label="Fonts"
            >
              {filteredFonts.map((entry) => renderFontRow(entry, 'list'))}
            </div>
          )}
        </div>
      </div>

      {/* Footer Action: Set as default for new text */}
      {onSetDefault && (
        <div className="px-3 py-2 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex items-center justify-between gap-2">
          <button
            type="button"
            data-font-set-default="true"
            onClick={handleSetDefault}
            className={`w-full rounded-lg border px-3 text-xs font-medium cursor-pointer transition-colors min-h-[44px] xl:min-h-8 flex items-center justify-center gap-1.5 ${
              defaultSavedFlash
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] hover:border-[#D93025] hover:text-[#D93025]'
            }`}
          >
            {defaultSavedFlash ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Saved as default for new text</span>
              </>
            ) : (
              <span>Set as default for new text</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
