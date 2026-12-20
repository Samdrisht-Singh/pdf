import {AlertCircle, Check, Trash2, Upload} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  deleteCustomFont,
  importCustomFontFile,
  listCustomFonts,
  loadAndRegisterAllCustomFonts,
  subscribeCustomFonts,
  type StoredCustomFontSummary,
} from '../engines/customFontsDb';
import type {NotebookFontFamily} from '../types/document';
import {formatBytes} from '../utils/download';

interface ImportedFontsManagerProps {
  activeDefaultFont?: string;
  onUseAsDefault: (fontFamily: NotebookFontFamily) => void;
}

export const ImportedFontsManager: React.FC<ImportedFontsManagerProps> = ({
  activeDefaultFont,
  onUseAsDefault,
}) => {
  const [fonts, setFonts] = useState<StoredCustomFontSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';

    setBusy(true);
    setStatus(null);
    const imported: StoredCustomFontSummary[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const saved = await importCustomFontFile(file);
        imported.push(saved);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Failed to import ${file.name}`
        );
      }
    }

    setBusy(false);

    if (imported.length > 0 && errors.length === 0) {
      setStatus({
        kind: 'success',
        text:
          imported.length === 1
            ? `Imported "${imported[0].name}" permanently inside the app.`
            : `Imported ${imported.length} fonts permanently inside the app.`,
      });
    } else if (errors.length > 0) {
      setStatus({
        kind: 'error',
        text:
          imported.length > 0
            ? `Imported ${imported.length}, but ${errors.length} failed: ${errors[0]}`
            : errors[0],
      });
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
            Import any .ttf, .otf, .woff, or .woff2 font. Stored permanently offline inside this app.
          </p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            data-testid="settings-import-font-input"
            accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
            multiple
            className="hidden"
            onChange={(e) => void handleImportFiles(e)}
          />
          <button
            type="button"
            data-testid="settings-import-font-btn"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-[11px] font-semibold px-3 min-h-[38px] xl:min-h-8 cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{busy ? 'Importing…' : 'Import font'}</span>
          </button>
        </div>
      </div>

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

      {fonts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] py-3 px-2 text-center text-[10.5px] text-[#64748B] dark:text-slate-400">
          No custom fonts imported yet. Import a font to use it across Notebook pages, templates, text boxes, notes, tables, and stickers.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
          {fonts.map((font) => {
            const isDefault = activeDefaultFont === font.fontFamilyId;
            return (
              <div
                key={font.id}
                data-imported-font-row={font.fontFamilyId}
                className={`rounded-lg border px-2.5 py-2 flex items-center gap-2 bg-white dark:bg-[#151C28] ${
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
        </div>
      )}

      <p className="text-[10px] text-[#64748B] dark:text-slate-400 leading-snug">
        Fonts stay permanently on this device in browser storage (IndexedDB) and work offline. TTF/OTF fonts embed directly in exported PDFs; WOFF/WOFF2 fonts embed when supported or fall back safely to standard PDF text.
      </p>
    </div>
  );
};
