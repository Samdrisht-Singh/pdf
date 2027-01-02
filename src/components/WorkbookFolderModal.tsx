import {
  Check,
  FolderPlus,
  Package,
  Upload,
  X,
} from 'lucide-react';
import React, {useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {FOLDER_COLOR_PRESETS} from '../engines/vaultDb';
import {
  STARTER_SEMESTER_SUBJECTS,
  type CreateWorkbookPdfFolderOptions,
} from '../engines/workbookPdfFolderEngine';

export interface WorkbookFolderModalProps {
  open: boolean;
  initialMode?: 'create' | 'import-zip';
  onClose: () => void;
  onCreateFolder: (options: CreateWorkbookPdfFolderOptions) => Promise<void> | void;
  onImportZip: (
    file: File,
    options: {folderName?: string; folderColor?: string; enableWordMode: boolean}
  ) => Promise<void> | void;
}

export const WorkbookFolderModal: React.FC<WorkbookFolderModalProps> = ({
  open,
  initialMode = 'create',
  onClose,
  onCreateFolder,
  onImportZip,
}) => {
  const [mode, setMode] = useState<'create' | 'import-zip'>(initialMode);
  const [folderName, setFolderName] = useState('Semester 8-Subject Workbook');
  const [folderColor, setFolderColor] = useState('#0F766E');
  const [subjectsText, setSubjectsText] = useState(
    STARTER_SEMESTER_SUBJECTS.join('\n')
  );
  const [pageCount, setPageCount] = useState(3);
  const [wordMode, setWordMode] = useState(true);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipFolderName, setZipFolderName] = useState('');
  const [zipEnableWordMode, setZipEnableWordMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 195,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const parsedSubjects = subjectsText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const handleCreate = async () => {
    setError(null);
    if (!folderName.trim()) {
      setError('Enter a folder name for the workbook.');
      return;
    }
    if (parsedSubjects.length === 0) {
      setError('Add at least one subject / PDF name (one per line).');
      return;
    }
    setBusy(true);
    try {
      await onCreateFolder({
        folderName: folderName.trim(),
        folderColor,
        subjects: parsedSubjects,
        pageCountPerPdf: pageCount,
        wordMode,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    setError(null);
    if (!zipFile) {
      setError('Choose a .zip file containing PDFs.');
      return;
    }
    setBusy(true);
    try {
      await onImportZip(zipFile, {
        folderName: zipFolderName.trim() || undefined,
        folderColor,
        enableWordMode: zipEnableWordMode,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-[130] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Workbook PDF Folder"
        className={`w-full max-w-lg rounded-2xl border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#111827] shadow-2xl overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FolderPlus className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
            <h3 className="text-sm font-semibold text-[#141B29] dark:text-slate-100 truncate">
              Workbook PDF Folder
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-md text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="px-4 pt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError(null);
            }}
            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
              mode === 'create'
                ? 'bg-[#0F766E] text-white border-transparent'
                : 'border-[#E2E8F0] dark:border-[#243044] text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Create PDF Folder</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('import-zip');
              setError(null);
            }}
            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
              mode === 'import-zip'
                ? 'bg-[#0F766E] text-white border-transparent'
                : 'border-[#E2E8F0] dark:border-[#243044] text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import .zip Folder</span>
          </button>
        </div>

        <div className="p-4 space-y-3.5 max-h-[70vh] overflow-y-auto">
          {mode === 'create' ? (
            <>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  Folder name
                </label>
                <input
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="e.g., Semester 4 Workbook"
                  className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0B1220] text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                    Notebook PDFs inside this folder ({parsedSubjects.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => setSubjectsText(STARTER_SEMESTER_SUBJECTS.join('\n'))}
                    className="text-[11px] font-medium text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Load 8 semester subjects
                  </button>
                </div>
                <textarea
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  rows={7}
                  placeholder="One PDF name per line..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0B1220] text-xs leading-relaxed text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                    Blank pages per PDF
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={pageCount}
                    onChange={(e) =>
                      setPageCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))
                    }
                    className="w-24 h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0B1220] text-xs font-mono text-[#141B29] dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                    Folder color
                  </span>
                  <div className="flex items-center gap-1.5">
                    {FOLDER_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() => setFolderColor(c.hex)}
                        style={{backgroundColor: c.hex}}
                        className={`w-5 h-5 rounded-full inline-flex items-center justify-center cursor-pointer ${
                          folderColor === c.hex ? 'ring-2 ring-offset-2 ring-[#0F766E] dark:ring-offset-[#111827]' : ''
                        }`}
                      >
                        {folderColor === c.hex && <Check className="w-3 h-3 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0B1220] p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wordMode}
                  onChange={(e) => setWordMode(e.target.checked)}
                  className="mt-0.5 accent-[#0F766E]"
                />
                <div className="text-[11px] leading-snug">
                  <div className="font-semibold text-[#141B29] dark:text-slate-100">
                    MS Word-style blank writable pages
                  </div>
                  <div className="text-[#64748B] dark:text-slate-400">
                    Clean white A4 sheets with headings, bold/italic/underline, lists, tables, and images — applies only to the PDFs in this folder, never globally or as your default.
                  </div>
                </div>
              </label>
            </>
          ) : (
            <>
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setZipFile(file);
                  if (file && !zipFolderName) {
                    setZipFolderName(file.name.replace(/\.zip$/i, ''));
                  }
                }}
              />
              <button
                type="button"
                onClick={() => zipInputRef.current?.click()}
                className="w-full py-5 px-4 rounded-xl border-2 border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#0F766E] dark:hover:border-teal-400 text-center space-y-1 cursor-pointer transition-colors"
              >
                <Upload className="w-5 h-5 mx-auto text-[#0F766E] dark:text-teal-400" />
                <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                  {zipFile ? zipFile.name : 'Choose a .zip folder of PDFs'}
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Every .pdf inside the archive is added into a new local folder
                </div>
              </button>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  Destination folder name
                </label>
                <input
                  type="text"
                  value={zipFolderName}
                  onChange={(e) => setZipFolderName(e.target.value)}
                  placeholder="Defaults to the zip filename"
                  className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0B1220] text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0B1220] p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={zipEnableWordMode}
                  onChange={(e) => setZipEnableWordMode(e.target.checked)}
                  className="mt-0.5 accent-[#0F766E]"
                />
                <div className="text-[11px] leading-snug">
                  <div className="font-semibold text-[#141B29] dark:text-slate-100">
                    Add MS Word-style writable layer to imported PDFs
                  </div>
                  <div className="text-[#64748B] dark:text-slate-400">
                    Leave unchecked for normal reading PDFs. Only affects the PDFs imported here.
                  </div>
                </div>
              </label>
            </>
          )}

          {error && (
            <div className="rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-[11px] text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-[#243044] flex items-center justify-end gap-2 bg-[#F8FAFC] dark:bg-[#0B1220]">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-8 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] text-xs font-medium text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void (mode === 'create' ? handleCreate() : handleImport())}
            className="h-8 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {busy
              ? mode === 'create'
                ? 'Creating PDFs…'
                : 'Importing…'
              : mode === 'create'
                ? `Create ${parsedSubjects.length} PDF${parsedSubjects.length === 1 ? '' : 's'} in Folder`
                : 'Import into Folder'}
          </button>
        </div>
      </div>
    </div>
  );
};
