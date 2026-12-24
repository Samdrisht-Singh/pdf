import {
  Check,
  ChevronDown,
  Clock,
  FolderPlus,
  Laptop,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  deleteCustomFont,
  importCustomFontFile,
  importCustomFontFilesBulk,
  loadAndRegisterAllCustomFonts,
  subscribeCustomFonts,
  type BulkFontImportProgress,
} from '../engines/customFontsDb';
import {
  getAllAvailableFonts,
  resolveFontSpec,
  type BundledFontCatalogEntry,
} from '../engines/handwritingFontsEngine';
import {
  clearSavedSystemFonts,
  isLocalFontAccessSupported,
  scanAndSaveSystemFonts,
  syncSystemFontsRegistry,
} from '../engines/systemFontsEngine';
import type {TextEditFontFamily} from '../types/document';
import {
  FONT_COLOR_PRESETS,
  FONT_PICKER_CATEGORIES,
  clampFontSizePx,
  getFontScriptWarnings,
  loadFavouriteFonts,
  loadRecentFonts,
  matchesFontCategory,
  recordRecentFont,
  subscribeFavouriteFonts,
  subscribeRecentFonts,
  toggleFavouriteFont,
  type FontPickerCategory,
} from '../utils/fontPickerStorage';
import {LaptopFontFolderGuide} from './LaptopFontFolderGuide';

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

const WORD_FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72] as const;

type FontStyleChoice = 'regular' | 'italic' | 'bold' | 'bold-italic';

const FONT_STYLE_OPTIONS: Array<{
  id: FontStyleChoice;
  label: string;
  bold: boolean;
  italic: boolean;
}> = [
  {id: 'regular', label: 'Regular', bold: false, italic: false},
  {id: 'italic', label: 'Italic', bold: false, italic: true},
  {id: 'bold', label: 'Bold', bold: true, italic: false},
  {id: 'bold-italic', label: 'Bold Italic', bold: true, italic: true},
];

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

function getStyleChoice(bold?: boolean, italic?: boolean): FontStyleChoice {
  if (bold && italic) return 'bold-italic';
  if (bold) return 'bold';
  if (italic) return 'italic';
  return 'regular';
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
  title = 'Font',
  showStyleControls = true,
  showSizeControl = true,
  showColorControl = true,
  compact = false,
  className = '',
  contextLabel,
}) => {
  const [activeTab, setActiveTab] = useState<'font' | 'advanced'>('font');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FontPickerCategory | 'favourites' | 'recent'>('all');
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
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [defaultSavedFlash, setDefaultSavedFlash] = useState(false);
  const [customFontsTick, setCustomFontsTick] = useState(0);
  const [importingFont, setImportingFont] = useState(false);
  const [bulkProgress, setBulkProgress] =
    useState<BulkFontImportProgress | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [loadingSystemFonts, setLoadingSystemFonts] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const initialValueRef = useRef<FontPickerValue>({...value});
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const importFolderInputRef = useRef<HTMLInputElement | null>(null);
  const bulkAbortRef = useRef<AbortController | null>(null);
  const colorWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleLimit(60);
  }, [query, category]);

  useEffect(() => {
    if (importFolderInputRef.current) {
      importFolderInputRef.current.setAttribute('webkitdirectory', '');
      importFolderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    return () => {
      bulkAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    syncSystemFontsRegistry();
    setCustomFontsTick((v) => v + 1);
    void loadAndRegisterAllCustomFonts();
    const unsubCustom = subscribeCustomFonts(() => {
      setCustomFontsTick((v) => v + 1);
    });
    const unsubFav = subscribeFavouriteFonts(() => {
      setFavourites(loadFavouriteFonts());
    });
    const unsubRec = subscribeRecentFonts(() => {
      setRecents(loadRecentFonts());
    });
    return () => {
      unsubCustom();
      unsubFav();
      unsubRec();
    };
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
    if (!colorMenuOpen) return undefined;
    const onDocDown = (e: MouseEvent) => {
      if (colorWrapRef.current && !colorWrapRef.current.contains(e.target as Node)) {
        setColorMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [colorMenuOpen]);

  useEffect(() => {
    if (mode !== 'popover') return undefined;
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        e.stopPropagation();
        if (colorMenuOpen) {
          setColorMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [mode, onClose, colorMenuOpen]);

  const availableFonts = useMemo(() => {
    void customFontsTick;
    return getAllAvailableFonts();
  }, [customFontsTick]);

  const systemCount = useMemo(
    () => availableFonts.filter((f) => f.isSystem).length,
    [availableFonts]
  );
  const customCount = useMemo(
    () => availableFonts.filter((f) => f.isCustom).length,
    [availableFonts]
  );

  const effectiveScope = activeScope ?? localScope;
  const activeSpec = useMemo(() => {
    void customFontsTick;
    return resolveFontSpec(value.fontFamily);
  }, [value.fontFamily, customFontsTick]);
  const previewSpec = useMemo(() => {
    void customFontsTick;
    return hoveredFontId ? resolveFontSpec(hoveredFontId) : activeSpec;
  }, [hoveredFontId, activeSpec, customFontsTick]);

  const activeStyleId = getStyleChoice(value.bold, value.italic);
  const activeStyleLabel =
    FONT_STYLE_OPTIONS.find((s) => s.id === activeStyleId)?.label ?? 'Regular';

  const previewWarnings = useMemo(
    () => getFontScriptWarnings(previewSpec.id, sampleText),
    [previewSpec.id, sampleText]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredFonts = useMemo(() => {
    return availableFonts.filter((entry) => {
      if (category === 'favourites') {
        if (!favourites.includes(entry.id as TextEditFontFamily)) return false;
      } else if (category === 'recent') {
        if (!recents.includes(entry.id as TextEditFontFamily)) return false;
      } else if (!matchesFontCategory(entry, category)) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        entry.label.toLowerCase().includes(normalizedQuery) ||
        entry.shortLabel.toLowerCase().includes(normalizedQuery) ||
        entry.scriptCoverage.toLowerCase().includes(normalizedQuery) ||
        entry.id.toLowerCase().includes(normalizedQuery) ||
        (entry.isCustom &&
          'imported custom user uploaded'.includes(normalizedQuery)) ||
        (entry.isSystem &&
          'laptop system windows microsoft local'.includes(normalizedQuery)) ||
        (entry.supportsDevanagari &&
          'hindi devanagari'.includes(normalizedQuery)) ||
        (entry.supportsGurmukhi &&
          'punjabi gurmukhi'.includes(normalizedQuery)) ||
        (entry.category === 'handwriting' &&
          'handwriting cursive pen'.includes(normalizedQuery))
      );
    });
  }, [availableFonts, category, favourites, recents, normalizedQuery]);

  const handleSelectFont = (entry: BundledFontCatalogEntry) => {
    const id = entry.id as TextEditFontFamily;
    setRecents(recordRecentFont(id));
    onChange({fontFamily: id}, effectiveScope);
  };

  const handleSelectStyle = (opt: (typeof FONT_STYLE_OPTIONS)[number]) => {
    onChange({bold: opt.bold, italic: opt.italic}, effectiveScope);
  };

  const commitSizeValue = (raw: string | number) => {
    const clamped = clampFontSizePx(raw, clampFontSizePx(value.fontSizePx, 14));
    setSizeInput(String(clamped));
    onChange({fontSizePx: clamped}, effectiveScope);
  };

  const handleLoadSystemFonts = async () => {
    setLoadingSystemFonts(true);
    setImportFeedback(null);
    try {
      const records = await scanAndSaveSystemFonts();
      setCustomFontsTick((v) => v + 1);
      setCategory('system');
      setActiveTab('font');
      setImportFeedback({
        kind: 'success',
        text:
          records.length === 0
            ? 'No laptop fonts returned by the browser.'
            : `Loaded ${records.length} laptop font families into “My Laptop”.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not read laptop fonts.';
      const lower = msg.toLowerCase();
      setActiveTab('advanced');
      setImportFeedback({
        kind: 'error',
        text:
          lower.includes('denied') || lower.includes('permission')
            ? 'Browser permission was declined. Allow font access in Chrome/Edge, or import files from your Fonts folder below.'
            : msg,
      });
    } finally {
      setLoadingSystemFonts(false);
    }
  };

  const handleClearSystemFonts = () => {
    clearSavedSystemFonts();
    setCustomFontsTick((v) => v + 1);
    setFavourites(loadFavouriteFonts());
    setRecents(loadRecentFonts());
    if (value.fontFamily.startsWith('sys:')) {
      onChange({fontFamily: 'kalam'}, effectiveScope);
    }
    setImportFeedback({
      kind: 'success',
      text: 'Cleared saved laptop font list.',
    });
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

    if (files.length === 1) {
      setBulkProgress(null);
      try {
        const saved = await importCustomFontFile(files[0]);
        setRecents(recordRecentFont(saved.fontFamilyId));
        onChange({fontFamily: saved.fontFamilyId}, effectiveScope);
        setImportFeedback({
          kind: 'success',
          text: `Added "${saved.name}" — now listed in Fonts, Notebook, Templates & Sticky Notes.`,
        });
      } catch (err) {
        setImportFeedback({
          kind: 'error',
          text:
            err instanceof Error
              ? err.message
              : `Could not import "${files[0].name}".`,
        });
      } finally {
        setImportingFont(false);
      }
      return;
    }

    const controller = new AbortController();
    bulkAbortRef.current = controller;
    setBulkProgress({
      processed: 0,
      total: files.length,
      imported: 0,
      skippedDuplicate: 0,
      failed: 0,
      currentFile: '',
    });

    try {
      const result = await importCustomFontFilesBulk(files, {
        signal: controller.signal,
        onProgress: (p) => setBulkProgress(p),
      });
      const parts: string[] = [`Added ${result.imported.length}`];
      if (result.skippedDuplicate > 0) {
        parts.push(`${result.skippedDuplicate} already saved`);
      }
      if (result.skippedUnsupported > 0) {
        parts.push(`${result.skippedUnsupported} non-font ignored`);
      }
      if (result.failed > 0) {
        parts.push(`${result.failed} failed`);
      }
      if (result.cancelled) {
        parts.push('cancelled');
      }
      if (result.imported.length > 0) {
        setCategory('custom');
        setRecents(recordRecentFont(result.imported[0].fontFamilyId));
      }
      setImportFeedback({
        kind:
          result.imported.length === 0 && result.failed > 0
            ? 'error'
            : 'success',
        text: `${parts.join(' · ')}.${result.lastError && result.imported.length === 0 ? ` (${result.lastError})` : ''}`,
      });
    } catch (err) {
      setImportFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Bulk font import failed.',
      });
    } finally {
      bulkAbortRef.current = null;
      setBulkProgress(null);
      setImportingFont(false);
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
          err instanceof Error
            ? err.message
            : 'Failed to remove imported font.',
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

  const handleCancel = () => {
    const init = initialValueRef.current;
    onChange(
      {
        fontFamily: resolveFontSpec(init.fontFamily).id as TextEditFontFamily,
        fontSizePx: clampFontSizePx(init.fontSizePx, 14),
        bold: init.bold,
        italic: init.italic,
        color: init.color,
      },
      effectiveScope
    );
    onClose?.();
  };

  const activeColorPreset = FONT_COLOR_PRESETS.find(
    (p) => p.value.toLowerCase() === (value.color ?? '').toLowerCase()
  );
  const activeColorValue = value.color || '#141B29';
  const activeColorLabel = activeColorPreset?.label ?? (value.color ? value.color.toUpperCase() : 'Automatic');

  const previewText =
    (sampleText && sampleText.trim().slice(0, 28)) || previewSpec.shortLabel;
  const previewCaption = previewSpec.isSystem
    ? `${previewSpec.label} — installed on your laptop. Import its .ttf/.otf file to embed inside exported PDFs.`
    : previewWarnings.warningText && !previewSpec.isCustom
      ? `${previewSpec.label} — ${previewWarnings.warningText}`
      : `${previewSpec.label} · ${previewSpec.scriptCoverage}`;

  const favouriteEntries = useMemo(
    () =>
      favourites
        .map((id) => availableFonts.find((f) => f.id === id))
        .filter((f): f is BundledFontCatalogEntry => Boolean(f)),
    [availableFonts, favourites]
  );

  const recentEntries = useMemo(
    () =>
      recents
        .filter((id) => !favourites.includes(id))
        .map((id) => availableFonts.find((f) => f.id === id))
        .filter((f): f is BundledFontCatalogEntry => Boolean(f)),
    [availableFonts, recents, favourites]
  );

  const hasSystemApi = isLocalFontAccessSupported();

  return (
    <div
      data-font-picker="true"
      data-font-picker-mode={mode}
      className={`text-[#141B29] dark:text-slate-100 select-none ${
        mode === 'popover'
          ? 'w-[min(96vw,560px)] max-w-full max-h-[min(88dvh,680px)] min-h-0 rounded-xl border border-[#CBD5E1] dark:border-[#2E3A50] bg-[#F3F4F6] dark:bg-[#151C28] shadow-2xl flex flex-col overflow-hidden'
          : 'w-full rounded-xl border border-[#CBD5E1] dark:border-[#2E3A50] bg-[#F3F4F6] dark:bg-[#111723] flex flex-col overflow-hidden'
      } ${className}`}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Hidden file & folder inputs */}
      <input
        ref={importInputRef}
        type="file"
        data-font-import-input="true"
        accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
        multiple
        className="hidden"
        onChange={(e) => void handleImportFontFiles(e)}
      />
      <input
        ref={importFolderInputRef}
        type="file"
        data-font-import-folder-input="true"
        multiple
        className="hidden"
        onChange={(e) => void handleImportFontFiles(e)}
      />

      {/* Title Bar */}
      <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-white/80 dark:bg-[#1A2232]">
        <div className="min-w-0 flex items-center gap-2">
          <span className="text-[13px] font-semibold tracking-tight truncate">
            {title}
          </span>
          {contextLabel && (
            <span className="hidden sm:inline text-[10.5px] text-[#64748B] dark:text-slate-400 truncate">
              · {contextLabel}
            </span>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close font dialog"
            className="flex items-center justify-center rounded hover:bg-slate-200/80 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 cursor-pointer min-w-[32px] min-h-[32px] xl:min-w-7 xl:min-h-7"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Classic Word-style Tabs: Font | Advanced */}
      <div className="px-3 flex items-end gap-1 border-b border-[#CBD5E1] dark:border-[#2E3A50] bg-white/60 dark:bg-[#1A2232]">
        <button
          type="button"
          data-font-dialog-tab="font"
          onClick={() => setActiveTab('font')}
          className={`px-3 py-1.5 text-[12px] font-medium rounded-t border border-b-0 cursor-pointer transition-colors -mb-px ${
            activeTab === 'font'
              ? 'bg-[#F3F4F6] dark:bg-[#151C28] border-[#CBD5E1] dark:border-[#2E3A50] text-[#141B29] dark:text-white'
              : 'bg-transparent border-transparent text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white'
          }`}
        >
          Font
        </button>
        <button
          type="button"
          data-font-dialog-tab="advanced"
          onClick={() => setActiveTab('advanced')}
          className={`px-3 py-1.5 text-[12px] font-medium rounded-t border border-b-0 cursor-pointer transition-colors -mb-px ${
            activeTab === 'advanced'
              ? 'bg-[#F3F4F6] dark:bg-[#151C28] border-[#CBD5E1] dark:border-[#2E3A50] text-[#141B29] dark:text-white'
              : 'bg-transparent border-transparent text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white'
          }`}
        >
          Advanced
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {activeTab === 'font' ? (
          <>
            {/* Quick-access Favorite Fonts strip */}
            {favouriteEntries.length > 0 && (
              <div
                data-font-picker-favourites-strip="true"
                className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#CBD5E1]/70 dark:border-[#2E3A50]"
              >
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-600 dark:text-amber-400 shrink-0 pr-0.5">
                  <Star className="w-3 h-3 fill-current" />
                  <span>Favorites</span>
                </span>
                {favouriteEntries.map((entry) => {
                  const isSel = activeSpec.id === entry.id;
                  return (
                    <button
                      key={`quick-fav-${entry.id}`}
                      type="button"
                      data-font-quick-fav={entry.id}
                      onClick={() => handleSelectFont(entry)}
                      className={`shrink-0 px-2 py-0.5 rounded-md border text-[11.5px] leading-snug cursor-pointer transition-colors ${
                        isSel
                          ? 'border-[#0078D4] bg-[#0078D4] text-white'
                          : 'border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 hover:border-amber-400'
                      }`}
                      style={{fontFamily: entry.cssFamily}}
                      title={entry.label}
                    >
                      {entry.shortLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Classic 3-Column Word Font Picker: Font | Font style | Size */}
            <div
              className={`grid gap-2.5 ${
                showStyleControls && showSizeControl
                  ? 'grid-cols-1 sm:grid-cols-[minmax(0,1.65fr)_minmax(0,0.85fr)_minmax(0,0.6fr)]'
                  : showSizeControl
                    ? 'grid-cols-1 sm:grid-cols-[minmax(0,1.8fr)_minmax(0,0.65fr)]'
                    : 'grid-cols-1'
              }`}
            >
              {/* Column 1: Font */}
              <div className="flex flex-col min-w-0">
                <label className="text-[11.5px] font-medium text-[#1F2937] dark:text-slate-200 mb-1">
                  Font: <span className="font-normal text-[#64748B]">({filteredFonts.length})</span>
                </label>
                <input
                  ref={searchInputRef}
                  type="text"
                  data-font-search-input="true"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={activeSpec.shortLabel}
                  className="w-full h-7 px-2 text-[12px] bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm focus:outline-none focus:border-[#0078D4] focus:ring-1 focus:ring-[#0078D4]"
                />
                <div
                  data-font-section="all"
                  role="listbox"
                  aria-label="Fonts"
                  onScroll={(e) => {
                    if (visibleLimit >= filteredFonts.length) return;
                    const el = e.currentTarget;
                    if (el.scrollHeight - el.scrollTop - el.clientHeight < 140) {
                      setVisibleLimit((prev) =>
                        Math.min(filteredFonts.length, prev + 60)
                      );
                    }
                  }}
                  className={`mt-1 bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm overflow-y-auto ${
                    compact ? 'h-[132px]' : 'h-[150px]'
                  }`}
                >
                  {filteredFonts.length === 0 ? (
                    <div className="px-2 py-4 text-[11px] text-[#64748B] text-center">
                      {category === 'system'
                        ? 'Click Laptop below to load your installed fonts.'
                        : category === 'custom'
                          ? 'No imported fonts yet. Click Import below.'
                          : `No fonts match “${query}”.`}
                    </div>
                  ) : (
                    <>
                      {filteredFonts.slice(0, visibleLimit).map((entry) => {
                        const isSelected = activeSpec.id === entry.id;
                        const isFav = favourites.includes(
                          entry.id as TextEditFontFamily
                        );
                        return (
                          <div
                            key={entry.id}
                            data-font-picker-row={entry.id}
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setHoveredFontId(entry.id)}
                            onMouseLeave={() =>
                              setHoveredFontId((curr) =>
                                curr === entry.id ? null : curr
                              )
                            }
                            onClick={() => handleSelectFont(entry)}
                            className={`group flex items-center justify-between gap-1 px-2 py-[3px] text-[12.5px] leading-snug cursor-pointer [content-visibility:auto] [contain-intrinsic-size:auto_24px] ${
                              isSelected
                                ? 'bg-[#0078D4] text-white'
                                : 'text-[#111827] dark:text-slate-100 hover:bg-[#E5F1FB] dark:hover:bg-[#1E293B]'
                            }`}
                          >
                            <div className="flex items-center gap-1 min-w-0 flex-1">
                              <span
                                className="truncate min-w-0"
                                style={{fontFamily: entry.cssFamily}}
                                title={entry.label}
                              >
                                {entry.label}
                              </span>
                              {(entry.isCustom || entry.isSystem) && (
                                <span
                                  className={`shrink-0 text-[9px] font-medium px-1 py-0 rounded ${
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : entry.isCustom
                                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                                  }`}
                                >
                                  {entry.isCustom ? 'Added' : 'Laptop'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                data-font-fav-toggle={entry.id}
                                onClick={(e) => handleToggleFav(e, entry)}
                                aria-label={
                                  isFav
                                    ? `Remove ${entry.shortLabel} from favourites`
                                    : `Add ${entry.shortLabel} to favourites`
                                }
                                title={
                                  isFav
                                    ? 'Remove from favourites'
                                    : 'Star as favourite'
                                }
                                className={`p-0.5 rounded cursor-pointer transition-opacity ${
                                  isFav
                                    ? isSelected
                                      ? 'text-amber-200 opacity-100'
                                      : 'text-amber-500 opacity-100'
                                    : isSelected
                                      ? 'text-white/75 hover:text-amber-200 opacity-85'
                                      : 'text-[#94A3B8] hover:text-amber-500 opacity-55 md:opacity-35 md:group-hover:opacity-100'
                                }`}
                              >
                                <Star
                                  className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`}
                                />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {filteredFonts.length > visibleLimit && (
                        <div
                          data-font-list-more="true"
                          className="flex items-center justify-between gap-1 px-2 py-1 text-[10px] border-t border-dashed border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#151C28] text-[#5A6578] dark:text-slate-400"
                        >
                          <span>
                            {visibleLimit}/{filteredFonts.length}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleLimit((prev) =>
                                  Math.min(filteredFonts.length, prev + 60)
                                )
                              }
                              className="text-[#0078D4] font-semibold hover:underline cursor-pointer"
                            >
                              More
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleLimit(filteredFonts.length)
                              }
                              className="hover:underline cursor-pointer"
                            >
                              All
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Column 2: Font style */}
              {showStyleControls && (
                <div className="flex flex-col min-w-0">
                  <label className="text-[11.5px] font-medium text-[#1F2937] dark:text-slate-200 mb-1">
                    Font style:
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={activeStyleLabel}
                    aria-label="Selected font style"
                    className="w-full h-7 px-2 text-[12px] bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm focus:outline-none focus:border-[#0078D4]"
                  />
                  <div
                    role="listbox"
                    aria-label="Font style"
                    className={`mt-1 bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm overflow-y-auto ${
                      compact ? 'h-[132px]' : 'h-[150px]'
                    }`}
                  >
                    {FONT_STYLE_OPTIONS.map((opt) => {
                      const isSelected = activeStyleId === opt.id;
                      return (
                        <div
                          key={opt.id}
                          data-font-style-option={opt.id}
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectStyle(opt)}
                          className={`px-2 py-[4px] text-[12.5px] cursor-pointer ${
                            isSelected
                              ? 'bg-[#0078D4] text-white'
                              : 'text-[#111827] dark:text-slate-100 hover:bg-[#E5F1FB] dark:hover:bg-[#1E293B]'
                          } ${opt.bold ? 'font-bold' : 'font-normal'} ${
                            opt.italic ? 'italic' : ''
                          }`}
                        >
                          {opt.label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Column 3: Size */}
              {showSizeControl && (
                <div className="flex flex-col min-w-0">
                  <label className="text-[11.5px] font-medium text-[#1F2937] dark:text-slate-200 mb-1">
                    Size:
                  </label>
                  <input
                    type="number"
                    data-font-size-input="true"
                    min={6}
                    max={96}
                    value={sizeInput}
                    aria-label="Font size"
                    onChange={(e) => {
                      const raw = e.target.value;
                      setSizeInput(raw);
                      const parsed = Number(raw);
                      if (
                        Number.isFinite(parsed) &&
                        parsed >= 6 &&
                        parsed <= 96
                      ) {
                        onChange({fontSizePx: Math.round(parsed)}, effectiveScope);
                      }
                    }}
                    onBlur={() => commitSizeValue(sizeInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitSizeValue(sizeInput);
                    }}
                    className="w-full h-7 px-2 text-[12px] bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm focus:outline-none focus:border-[#0078D4] focus:ring-1 focus:ring-[#0078D4]"
                  />
                  <div
                    data-font-size-presets="true"
                    role="listbox"
                    aria-label="Font sizes"
                    className={`mt-1 bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm overflow-y-auto ${
                      compact ? 'h-[132px]' : 'h-[150px]'
                    }`}
                  >
                    {WORD_FONT_SIZES.map((sz) => {
                      const active = clampFontSizePx(value.fontSizePx, 14) === sz;
                      return (
                        <div
                          key={sz}
                          data-font-size-option={sz}
                          data-font-size-preset={sz}
                          role="option"
                          aria-selected={active}
                          onClick={() => commitSizeValue(sz)}
                          className={`px-2 py-[3px] text-[12px] cursor-pointer ${
                            active
                              ? 'bg-[#0078D4] text-white'
                              : 'text-[#111827] dark:text-slate-100 hover:bg-[#E5F1FB] dark:hover:bg-[#1E293B]'
                          }`}
                        >
                          {sz}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Middle Dropdowns Row: Font color | Filter / Source | Apply to */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Font color dropdown */}
              {showStyleControls && showColorControl && (
                <div ref={colorWrapRef} className="relative min-w-0">
                  <label className="block text-[11px] font-medium text-[#1F2937] dark:text-slate-200 mb-0.5">
                    Font color:
                  </label>
                  <button
                    type="button"
                    data-font-color-dropdown="true"
                    onClick={() => setColorMenuOpen((v) => !v)}
                    className="w-full h-7 px-2 flex items-center justify-between gap-1.5 text-[11.5px] bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm hover:border-[#0078D4] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-[2px] border border-black/20 shrink-0"
                        style={{backgroundColor: activeColorValue}}
                      />
                      <span className="truncate">{activeColorLabel}</span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  </button>
                  {colorMenuOpen && (
                    <div className="absolute left-0 top-full mt-1 z-30 w-52 max-w-[calc(100vw-40px)] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#1A2232] shadow-xl p-2 space-y-2">
                      <div className="grid grid-cols-4 gap-1.5">
                        {FONT_COLOR_PRESETS.map((swatch) => {
                          const active =
                            activeColorValue.toLowerCase() ===
                            swatch.value.toLowerCase();
                          return (
                            <button
                              key={swatch.value}
                              type="button"
                              title={swatch.label}
                              aria-label={swatch.label}
                              onClick={() => {
                                onChange({color: swatch.value}, effectiveScope);
                                setColorMenuOpen(false);
                              }}
                              className={`h-6 rounded border cursor-pointer ${
                                active
                                  ? 'ring-2 ring-[#0078D4] border-white'
                                  : 'border-black/15 hover:scale-105'
                              }`}
                              style={{backgroundColor: swatch.value}}
                            />
                          );
                        })}
                      </div>
                      <label className="flex items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-slate-300 border-t border-[#E2E8F0] dark:border-[#2E3A50] pt-1.5 cursor-pointer">
                        <span>Custom color…</span>
                        <input
                          type="color"
                          aria-label="Custom text colour"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(activeColorValue)
                              ? activeColorValue
                              : '#141B29'
                          }
                          onChange={(e) =>
                            onChange({color: e.target.value}, effectiveScope)
                          }
                          className="w-7 h-5 rounded border border-[#CBD5E1] bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Source / Category Filter dropdown */}
              <div className="min-w-0">
                <label className="block text-[11px] font-medium text-[#1F2937] dark:text-slate-200 mb-0.5">
                  Show fonts from:
                </label>
                <select
                  data-font-category-select="true"
                  value={category}
                  onChange={(e) =>
                    setCategory(
                      e.target.value as
                        | FontPickerCategory
                        | 'favourites'
                        | 'recent'
                    )
                  }
                  className="w-full h-7 px-1.5 text-[11.5px] bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm focus:outline-none focus:border-[#0078D4] cursor-pointer"
                >
                  {FONT_PICKER_CATEGORIES.map((tab) => {
                    const count =
                      tab.id === 'system'
                        ? systemCount
                        : tab.id === 'custom'
                          ? customCount
                          : 0;
                    return (
                      <option key={tab.id} value={tab.id}>
                        {tab.label}
                        {count > 0 ? ` (${count})` : ''}
                      </option>
                    );
                  })}
                  <option value="favourites">
                    Favourites ({favouriteEntries.length})
                  </option>
                  <option value="recent">
                    Recently used ({recents.length})
                  </option>
                </select>
              </div>

              {/* Apply To scope dropdown */}
              {availableScopes && availableScopes.length > 0 && (
                <div className="min-w-0" data-font-scope-bar="true">
                  <label className="block text-[11px] font-medium text-[#1F2937] dark:text-slate-200 mb-0.5">
                    Apply to:
                  </label>
                  <select
                    data-font-scope-select="true"
                    value={effectiveScope}
                    onChange={(e) =>
                      handleScopeSelect(e.target.value as FontPickerScope)
                    }
                    className="w-full h-7 px-1.5 text-[11.5px] bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm focus:outline-none focus:border-[#0078D4] cursor-pointer"
                  >
                    {availableScopes.map((scope) => (
                      <option key={scope} value={scope}>
                        {SCOPE_LABELS[scope]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Compact Laptop / Import Action Strip */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#CBD5E1]/80 dark:border-[#2E3A50]">
              <button
                type="button"
                data-font-load-system-btn="true"
                disabled={loadingSystemFonts}
                onClick={() => void handleLoadSystemFonts()}
                title={
                  hasSystemApi
                    ? 'Load all installed Microsoft & laptop fonts (Chrome/Edge)'
                    : 'Open in Chrome/Edge to auto-load laptop fonts, or use Import folder'
                }
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium rounded-sm border border-[#94A3B8] dark:border-[#475569] bg-white dark:bg-[#1E293B] hover:border-[#0078D4] hover:text-[#0078D4] cursor-pointer disabled:opacity-60"
              >
                {loadingSystemFonts ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Laptop className="w-3.5 h-3.5 text-[#0078D4]" />
                )}
                <span>
                  {loadingSystemFonts
                    ? 'Loading…'
                    : systemCount > 0
                      ? `Laptop (${systemCount})`
                      : 'Load Laptop Fonts'}
                </span>
              </button>
              <button
                type="button"
                data-font-import-btn="true"
                disabled={importingFont}
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium rounded-sm border border-[#94A3B8] dark:border-[#475569] bg-white dark:bg-[#1E293B] hover:border-[#0078D4] hover:text-[#0078D4] cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{importingFont ? 'Importing…' : 'Import files'}</span>
              </button>
              <button
                type="button"
                data-font-import-folder-btn="true"
                disabled={importingFont}
                onClick={() => importFolderInputRef.current?.click()}
                title="Import an entire folder of fonts at once (e.g. 550 font files)"
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium rounded-sm border border-[#94A3B8] dark:border-[#475569] bg-white dark:bg-[#1E293B] hover:border-[#0078D4] hover:text-[#0078D4] cursor-pointer disabled:opacity-60"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Import folder</span>
              </button>
            </div>

            {bulkProgress && (
              <div
                data-font-bulk-progress="true"
                className="rounded border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-2.5 py-1.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-medium text-sky-900 dark:text-sky-200">
                  <span className="truncate">
                    Importing {bulkProgress.processed} / {bulkProgress.total} (
                    {bulkProgress.imported} added
                    {bulkProgress.skippedDuplicate > 0
                      ? `, ${bulkProgress.skippedDuplicate} duplicate`
                      : ''}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={() => bulkAbortRef.current?.abort()}
                    className="shrink-0 font-semibold text-[#D93025] hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="h-1.5 w-full rounded-full bg-sky-200/80 dark:bg-sky-900/60 overflow-hidden">
                  <div
                    className="h-full bg-[#0078D4] transition-all duration-150"
                    style={{
                      width: `${bulkProgress.total > 0 ? Math.min(100, Math.round((bulkProgress.processed / bulkProgress.total) * 100)) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {importFeedback && (
              <div
                data-font-import-feedback="true"
                className={`rounded border px-2 py-1 text-[10.5px] leading-snug ${
                  importFeedback.kind === 'error'
                    ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {importFeedback.text}
              </div>
            )}

            {/* Classic Word Preview Box with Baseline Rules */}
            <div data-font-picker-preview="true" data-preview-font-id={previewSpec.id}>
              <div className="text-[11px] font-medium text-[#1F2937] dark:text-slate-200 mb-1">
                Preview
              </div>
              <div className="h-[68px] px-3 flex items-center justify-center gap-3 bg-white dark:bg-[#0F141E] border border-[#94A3B8] dark:border-[#475569] rounded-sm overflow-hidden">
                <div className="h-px flex-1 bg-[#334155]/70 dark:bg-slate-500/70 translate-y-[4px]" />
                <span
                  data-font-picker-sample="true"
                  className="shrink-0 max-w-[72%] truncate leading-tight text-center px-2"
                  style={{
                    fontFamily: previewSpec.cssFamily,
                    fontSize: `${Math.min(28, Math.max(12, clampFontSizePx(value.fontSizePx, 14)))}px`,
                    fontWeight: value.bold ? 700 : 400,
                    fontStyle: value.italic ? 'italic' : 'normal',
                    color: value.color || undefined,
                  }}
                >
                  {previewText}
                </span>
                <div className="h-px flex-1 bg-[#334155]/70 dark:bg-slate-500/70 translate-y-[4px]" />
              </div>
              <p className="mt-1 text-[10.5px] text-[#475569] dark:text-slate-400 truncate">
                {previewCaption}
              </p>
            </div>
          </>
        ) : (
          /* Advanced Tab: Folder paths, Favourites, Recent, Manage Laptop/Imported */
          <div className="space-y-3">
            <LaptopFontFolderGuide />

            {systemCount > 0 && (
              <div className="rounded-lg border border-[#CBD5E1] dark:border-[#2E3A50] bg-white dark:bg-[#0F141E] p-2.5 flex items-center justify-between gap-2 text-[11.5px]">
                <span>
                  <strong>{systemCount}</strong> laptop font families loaded
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleLoadSystemFonts()}
                    className="text-[#0078D4] font-medium hover:underline cursor-pointer"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSystemFonts}
                    className="text-[#D93025] font-medium hover:underline cursor-pointer"
                  >
                    Clear list
                  </button>
                </div>
              </div>
            )}

            {favouriteEntries.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                  <Star className="w-3 h-3 fill-current" />
                  <span>Favourites ({favouriteEntries.length})</span>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {favouriteEntries.map((entry) => (
                    <div
                      key={`adv-fav-${entry.id}`}
                      onClick={() => {
                        handleSelectFont(entry);
                        setActiveTab('font');
                      }}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#2E3A50] bg-white dark:bg-[#0F141E] hover:border-[#0078D4] cursor-pointer text-[12px]"
                    >
                      <span
                        className="truncate"
                        style={{fontFamily: entry.cssFamily}}
                      >
                        {entry.label}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {entry.isCustom && (
                          <button
                            type="button"
                            onClick={(e) => void handleDeleteCustomFont(e, entry)}
                            aria-label={`Delete ${entry.label}`}
                            className="p-0.5 text-[#94A3B8] hover:text-[#D93025] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => handleToggleFav(e, entry)}
                          aria-label={`Unstar ${entry.label}`}
                          className="p-0.5 text-amber-500 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 fill-current" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recentEntries.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#5A6578] dark:text-slate-400">
                  <Clock className="w-3 h-3" />
                  <span>Recently used ({recentEntries.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentEntries.map((entry) => (
                    <button
                      key={`adv-rec-${entry.id}`}
                      type="button"
                      onClick={() => {
                        handleSelectFont(entry);
                        setActiveTab('font');
                      }}
                      className="px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F141E] hover:border-[#0078D4] text-[11.5px] cursor-pointer"
                      style={{fontFamily: entry.cssFamily}}
                    >
                      {entry.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Classic Word Footer: Set As Default (left) | OK & Cancel (right) */}
      <div className="px-3.5 py-2.5 border-t border-[#CBD5E1] dark:border-[#2E3A50] bg-[#ECEEF1] dark:bg-[#1A2232] flex items-center justify-between gap-2">
        {onSetDefault ? (
          <button
            type="button"
            data-font-set-default="true"
            onClick={handleSetDefault}
            className={`h-8 px-3 rounded-sm border text-[12px] font-medium cursor-pointer transition-colors flex items-center gap-1.5 ${
              defaultSavedFlash
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-[#94A3B8] dark:border-[#475569] bg-white dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 hover:border-[#0078D4]'
            }`}
          >
            {defaultSavedFlash ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Default Saved</span>
              </>
            ) : (
              <span>Set As Default</span>
            )}
          </button>
        ) : (
          <div />
        )}

        {mode === 'popover' && onClose && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-font-ok-btn="true"
              onClick={onClose}
              className="h-8 min-w-[78px] px-4 rounded-sm border border-[#0078D4] bg-white dark:bg-[#0F141E] hover:bg-[#0078D4] text-[#0078D4] hover:text-white text-[12px] font-medium cursor-pointer transition-colors shadow-[0_0_0_1px_rgba(0,120,212,0.2)]"
            >
              OK
            </button>
            <button
              type="button"
              data-font-cancel-btn="true"
              onClick={handleCancel}
              className="h-8 min-w-[78px] px-4 rounded-sm border border-[#94A3B8] dark:border-[#475569] bg-white dark:bg-[#0F141E] hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 text-[12px] font-medium cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
