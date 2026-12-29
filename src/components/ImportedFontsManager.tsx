import {AlertCircle, Check, FolderPlus, Search, Star, Trash2, Upload} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  clearAllCustomFonts,
  deleteCustomFont,
  importCustomFontFile,
  importCustomFontFilesBulk,
  listCustomFonts,
  loadAndRegisterAllCustomFonts,
  subscribeCustomFonts,
  type BulkFontImportProgress,
  type StoredCustomFontSummary,
} from '../engines/customFontsDb';
import type {NotebookFontFamily, TextEditFontFamily} from '../types/document';
import {formatBytes} from '../utils/download';
import {
  loadFavouriteFonts,
  subscribeFavouriteFonts,
  toggleFavouriteFont,
} from '../utils/fontPickerStorage';
import {useLicense} from '../context/LicenseContext';
import {ProBadge} from './ProBadge';

interface ImportedFontsManagerProps {
  activeDefaultFont?: string;
  onUseAsDefault: (fontFamily: NotebookFontFamily) => void;
}

export const ImportedFontsManager: React.FC<ImportedFontsManagerProps> = ({
  activeDefaultFont,
  onUseAsDefault,
}) => {
  const {isFeatureLocked, requirePro} = useLicense();
  const fontsLocked = isFeatureLocked('notebook-studio');
  const [fonts, setFonts] = useState<StoredCustomFontSummary[]>([]);
  const [favourites, setFavourites] = useState<TextEditFontFamily[]>(() =>
    loadFavouriteFonts()
  );
  const [busy, setBusy] = useState(false);
  const [bulkProgress, setBulkProgress] =
    useState<BulkFontImportProgress | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(40);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [status, setStatus] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const bulkAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
    return () => {
      bulkAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setVisibleLimit(40);
  }, [filterQuery]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void listCustomFonts()
        .then((items) => {
          if (active) setFonts(items);
        })
        .catch(() => {
          // ignore
        });
    };
    void loadAndRegisterAllCustomFonts().then(() => {
      if (active) refresh();
    });
    const unsub = subscribeCustomFonts(refresh);
    const unsubFav = subscribeFavouriteFonts(() => {
      if (active) setFavourites(loadFavouriteFonts());
    });
    return () => {
      active = false;
      unsub();
      unsubFav();
    };
  }, []);

  const filteredFonts = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return fonts;
    return fonts.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        f.format.toLowerCase().includes(q)
    );
  }, [fonts, filterQuery]);

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';

    setBusy(true);
    setStatus(null);
    setConfirmClearAll(false);

    if (files.length === 1) {
      setBulkProgress(null);
      try {
        const saved = await importCustomFontFile(files[0]);
        setStatus({
          kind: 'success',
          text: `Added "${saved.name}" — now listed in Fonts, Favorites picker, Notebook, Templates & Sticky Notes.`,
        });
      } catch (err) {
        setStatus({
          kind: 'error',
          text:
            err instanceof Error
              ? err.message
              : `Failed to import ${files[0].name}`,
        });
      } finally {
        setBusy(false);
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
      const parts: string[] = [`Imported ${result.imported.length} fonts`];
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
      setStatus({
        kind:
          result.imported.length === 0 && result.failed > 0
            ? 'error'
            : 'success',
        text: `${parts.join(' · ')}.${result.lastError && result.imported.length === 0 ? ` (${result.lastError})` : ''}`,
      });
    } catch (err) {
      setStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Bulk font import failed.',
      });
    } finally {
      bulkAbortRef.current = null;
      setBulkProgress(null);
      setBusy(false);
    }
  };

  const handleDelete = async (font: StoredCustomFontSummary) => {
    setBusy(true);
    setStatus(null);
    try {
      await deleteCustomFont(font.id);
      if (activeDefaultFont === font.fontFamilyId) {
        onUseAsDefault('kalam');
      }
      setStatus({
        kind: 'success',
        text: `Removed "${font.name}" from app storage.`,
      });
    } catch (err) {
      setStatus({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : `Could not remove "${font.name}".`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await clearAllCustomFonts();
      if (activeDefaultFont?.startsWith('custom:')) {
        onUseAsDefault('kalam');
      }
      setConfirmClearAll(false);
      setStatus({
        kind: 'success',
        text: 'Removed all imported fonts from device storage.',
      });
    } catch (err) {
      setStatus({
        kind: 'error',
        text:
          err instanceof Error ? err.message : 'Could not clear imported fonts.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="imported-fonts-manager"
      className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]/80 p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11.5px] font-semibold text-[#141B29] dark:text-slate-100">
            Imported Fonts ({fonts.length})
          </div>
          <p className="text-[10px] text-[#5A6578] dark:text-slate-400">
            Import single files or an entire folder of 500+ fonts (.ttf, .otf, .woff, .woff2). Stored permanently offline.
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            data-testid="settings-import-font-input"
            accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
            multiple
            className="hidden"
            onChange={(e) => void handleImportFiles(e)}
          />
          <input
            ref={folderInputRef}
            type="file"
            data-testid="settings-import-folder-input"
            multiple
            className="hidden"
            onChange={(e) => void handleImportFiles(e)}
          />
          <button
            type="button"
            data-testid="settings-import-folder-btn"
            disabled={busy}
            onClick={() => {
              if (!requirePro('notebook-studio', 'Custom Font Import')) return;
              folderInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] hover:border-[#D93025] hover:text-[#D93025] disabled:opacity-60 text-[#141B29] dark:text-slate-100 text-[11px] font-semibold px-2.5 min-h-[38px] xl:min-h-8 cursor-pointer transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Import folder</span>
            {fontsLocked && <ProBadge compact />}
          </button>
          <button
            type="button"
            data-testid="settings-import-font-btn"
            disabled={busy}
            onClick={() => {
              if (!requirePro('notebook-studio', 'Custom Font Import')) return;
              fileInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-[11px] font-semibold px-3 min-h-[38px] xl:min-h-8 cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{busy ? 'Importing…' : 'Import files'}</span>
            {fontsLocked && <ProBadge compact />}
          </button>
        </div>
      </div>

      {bulkProgress && (
        <div
          data-testid="settings-bulk-font-progress"
          className="rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 px-2.5 py-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-medium text-sky-900 dark:text-sky-200">
            <span className="truncate">
              Importing {bulkProgress.processed} / {bulkProgress.total} ({bulkProgress.imported} added
              {bulkProgress.skippedDuplicate > 0
                ? `, ${bulkProgress.skippedDuplicate} duplicate`
                : ''}
              )
            </span>
            <button
              type="button"
              onClick={() => bulkAbortRef.current?.abort()}
              className="shrink-0 text-[10.5px] font-semibold text-[#D93025] hover:underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="h-1.5 w-full rounded-full bg-sky-200/80 dark:bg-sky-900/60 overflow-hidden">
            <div
              className="h-full bg-sky-600 transition-all duration-150"
              style={{
                width: `${bulkProgress.total > 0 ? Math.min(100, Math.round((bulkProgress.processed / bulkProgress.total) * 100)) : 0}%`,
              }}
            />
          </div>
          {bulkProgress.currentFile && (
            <div className="text-[9.5px] text-sky-800/80 dark:text-sky-300/80 truncate">
              {bulkProgress.currentFile}
            </div>
          )}
        </div>
      )}

      {status && (
        <div
          data-testid="imported-fonts-status"
          className={`flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10.5px] ${
            status.kind === 'error'
              ? 'border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          {status.kind === 'error' ? (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {fonts.length > 0 && (
        <div className="flex items-center gap-2">
          {fonts.length > 10 && (
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={`Filter ${fonts.length} imported fonts…`}
                className="w-full rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] pl-7 pr-2 text-[11px] min-h-[32px] xl:min-h-7 focus:outline-none focus:ring-2 focus:ring-[#D93025]/30"
              />
            </div>
          )}
          {!confirmClearAll ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmClearAll(true)}
              className="ml-auto shrink-0 text-[10.5px] font-medium text-[#64748B] hover:text-[#D93025] cursor-pointer"
            >
              Remove all
            </button>
          ) : (
            <div className="ml-auto flex items-center gap-1.5 text-[10.5px]">
              <span className="text-[#D93025] font-medium">Delete all {fonts.length}?</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleClearAll()}
                className="px-2 py-0.5 rounded bg-[#D93025] text-white font-semibold cursor-pointer"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-2 py-0.5 rounded border border-[#CBD5E1] dark:border-[#334155] cursor-pointer"
              >
                No
              </button>
            </div>
          )}
        </div>
      )}

      {fonts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] py-3 px-2 text-center text-[10.5px] text-[#64748B] dark:text-slate-400">
          No custom fonts imported yet. Use <strong>Import folder</strong> or <strong>Import files</strong> to add hundreds of fonts at once.
        </div>
      ) : (
        <div
          onScroll={(e) => {
            if (visibleLimit >= filteredFonts.length) return;
            const el = e.currentTarget;
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) {
              setVisibleLimit((prev) =>
                Math.min(filteredFonts.length, prev + 40)
              );
            }
          }}
          className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5"
        >
          {filteredFonts.slice(0, visibleLimit).map((font) => {
            const isDefault = activeDefaultFont === font.fontFamilyId;
            const isFav = favourites.includes(
              font.fontFamilyId as TextEditFontFamily
            );
            return (
              <div
                key={font.id}
                data-imported-font-row={font.fontFamilyId}
                className={`rounded-lg border px-2.5 py-2 flex items-center gap-2 bg-white dark:bg-[#151C28] [content-visibility:auto] [contain-intrinsic-size:auto_52px] ${
                  isDefault
                    ? 'border-[#D93025]'
                    : 'border-[#E2E8F0] dark:border-[#283347]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[14px] leading-tight font-medium text-[#141B29] dark:text-slate-100 truncate"
                      style={{fontFamily: `"${font.cssFamily}", sans-serif`}}
                    >
                      {font.name}
                    </span>
                    <span className="text-[9.5px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300">
                      {font.format}
                    </span>
                    <span className="text-[9.5px] font-mono text-[#64748B] dark:text-slate-400">
                      {formatBytes(font.sizeBytes)}
                    </span>
                    {font.supportsDevanagari && (
                      <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                        Hindi
                      </span>
                    )}
                    {font.supportsGurmukhi && (
                      <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                        Punjabi
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[12px] text-[#5A6578] dark:text-slate-400 truncate mt-0.5"
                    style={{fontFamily: `"${font.cssFamily}", sans-serif`}}
                  >
                    The quick brown fox jumps over the lazy dog · 0123456789
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-imported-font-fav={font.fontFamilyId}
                    onClick={() =>
                      setFavourites(toggleFavouriteFont(font.fontFamilyId))
                    }
                    title={
                      isFav
                        ? `Remove ${font.name} from favorites`
                        : `Add ${font.name} to favorites`
                    }
                    aria-label={
                      isFav
                        ? `Remove ${font.name} from favorites`
                        : `Add ${font.name} to favorites`
                    }
                    className={`flex items-center justify-center rounded-md border cursor-pointer transition-colors min-w-[34px] min-h-[34px] xl:min-w-7 xl:min-h-7 ${
                      isFav
                        ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-500'
                        : 'border-[#E2E8F0] dark:border-[#283347] text-[#64748B] hover:text-amber-500 hover:border-amber-300'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    data-imported-font-use={font.fontFamilyId}
                    onClick={() => onUseAsDefault(font.fontFamilyId)}
                    className={`rounded-md border px-2 text-[10.5px] font-medium cursor-pointer transition-colors min-h-[34px] xl:min-h-7 ${
                      isDefault
                        ? 'border-[#D93025] bg-[#D93025] text-white'
                        : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] hover:text-[#D93025] text-[#334155] dark:text-slate-200'
                    }`}
                  >
                    {isDefault ? 'Default' : 'Use'}
                  </button>
                  <button
                    type="button"
                    data-imported-font-delete={font.fontFamilyId}
                    disabled={busy}
                    onClick={() => void handleDelete(font)}
                    title={`Delete ${font.name}`}
                    aria-label={`Delete imported font ${font.name}`}
                    className="flex items-center justify-center rounded-md border border-[#E2E8F0] dark:border-[#283347] text-[#64748B] hover:text-[#D93025] hover:border-red-300 dark:hover:border-red-800 cursor-pointer min-w-[34px] min-h-[34px] xl:min-w-7 xl:min-h-7"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
          {filteredFonts.length > visibleLimit && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] px-2.5 py-1.5 text-[10.5px] text-[#5A6578] dark:text-slate-400">
              <span>
                Showing {visibleLimit} of {filteredFonts.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleLimit((prev) =>
                      Math.min(filteredFonts.length, prev + 40)
                    )
                  }
                  className="font-semibold text-[#D93025] hover:underline cursor-pointer"
                >
                  Load more
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleLimit(filteredFonts.length)}
                  className="font-medium text-[#334155] dark:text-slate-200 hover:underline cursor-pointer"
                >
                  Show all
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="text-[10px] text-[#64748B] dark:text-slate-400 leading-snug">
        Fonts stay permanently on this device in browser storage (IndexedDB) and work offline. TTF/OTF fonts embed directly in exported PDFs; WOFF/WOFF2 fonts embed when supported or fall back safely to standard PDF text.
      </p>
    </div>
  );
};
