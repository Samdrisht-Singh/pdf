import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  BookOpen,
  BookPlus,
  Check,
  Download,
  FileJson,
  FolderOpen,
  FolderPlus,
  Package,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildSemesterEightSubjectWorkbook,
  countNotebookContent,
  exportSingleNotebookJson,
  exportWorkbookBundleJson,
  getNotebookCoverPalette,
  getNotebookMonogram,
  parseNotebookImportFile,
  prepareNotebooksForImport,
  TEMPLATE_DISPLAY_NAMES,
  type ParsedNotebookImport,
} from '../engines/notebookWorkbookEngine';
import type {
  StudyNoteTemplate,
  StudyNotebook,
  VaultFolder,
} from '../types/document';
import {
  createWorkbookPdfFolder,
  importWorkbookZipToFolder,
  STARTER_SEMESTER_SUBJECTS,
  type CreateWorkbookPdfFolderOptions,
} from '../engines/workbookPdfFolderEngine';
import {downloadBlob} from '../utils/download';
import {WorkbookFolderModal} from './WorkbookFolderModal';

export interface NotebooksShelfProps {
  notebooks: StudyNotebook[];
  activeNotebookId?: string | null;
  folders?: VaultFolder[];
  compact?: boolean;
  onSelectNotebook: (id: string) => void;
  onCreateNotebook: (template?: StudyNoteTemplate) => void;
  onDeleteNotebook: (id: string) => void;
  onImportNotebooks: (
    notebooks: StudyNotebook[],
    mode: 'merge' | 'copy'
  ) => Promise<void> | void;
  /** Optional callback fired after creating or importing a real Vault folder of Notebook PDFs */
  onWorkbookFolderChanged?: (folder: VaultFolder) => Promise<void> | void;
  onNotify: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}

const SEMESTER_BUNDLE_URL = './bundles/semester-8-subject-workbook.workbook.json';

function formatNotebookDate(rawDate: string | undefined, fallbackMs: number): string {
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const dt = new Date(`${rawDate}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  const d = new Date(fallbackMs);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const NotebooksShelf: React.FC<NotebooksShelfProps> = ({
  notebooks,
  activeNotebookId,
  folders = [],
  compact = false,
  onSelectNotebook,
  onCreateNotebook,
  onDeleteNotebook,
  onImportNotebooks,
  onWorkbookFolderChanged,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportSelectedIds, setExportSelectedIds] = useState<string[]>([]);
  const [exportTitle, setExportTitle] = useState('FolioForge Workbook');
  const [exportDesc, setExportDesc] = useState('');

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importDragActive, setImportDragActive] = useState(false);
  const [importPreview, setImportPreview] = useState<ParsedNotebookImport | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSelectedIds, setImportSelectedIds] = useState<string[]>([]);
  const [importMode, setImportMode] = useState<'merge' | 'copy'>('merge');
  const [busyImport, setBusyImport] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [folderModalState, setFolderModalState] = useState<{
    open: boolean;
    mode: 'create' | 'import-zip';
  }>({open: false, mode: 'create'});
  const [busyPdfFolder, setBusyPdfFolder] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!exportModalOpen && !importModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (importModalOpen) setImportModalOpen(false);
        else if (exportModalOpen) setExportModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [exportModalOpen, importModalOpen]);

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) map.set(f.id, f.name);
    return map;
  }, [folders]);

  const filteredNotebooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...notebooks].sort(
      (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
    );
    if (!q) return sorted;
    return sorted.filter((nb) => {
      const folderName = nb.folderId ? folderNameById.get(nb.folderId) ?? '' : '';
      return (
        nb.title.toLowerCase().includes(q) ||
        nb.subject.toLowerCase().includes(q) ||
        nb.summary.toLowerCase().includes(q) ||
        TEMPLATE_DISPLAY_NAMES[nb.template].toLowerCase().includes(q) ||
        folderName.toLowerCase().includes(q)
      );
    });
  }, [notebooks, query, folderNameById]);

  const semesterPackAlreadyLoaded = useMemo(() => {
    const existingIds = new Set(notebooks.map((n) => n.id));
    const pack = buildSemesterEightSubjectWorkbook();
    return pack.notebooks.every((n) => existingIds.has(n.id));
  }, [notebooks]);

  const openExportWorkbookModal = () => {
    setExportSelectedIds(notebooks.map((n) => n.id));
    setExportTitle(
      notebooks.length === 1
        ? `${notebooks[0].title} Workbook`
        : 'FolioForge Study Workbook'
    );
    setExportDesc('');
    setExportModalOpen(true);
  };

  const handleExportSingle = (nb: StudyNotebook, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const {json, fileName} = exportSingleNotebookJson(nb);
    downloadBlob(
      new Blob([json], {type: 'application/json;charset=utf-8'}),
      fileName
    );
    onNotify('success', `Exported "${nb.title}"`, fileName);
  };

  const handleConfirmExportWorkbook = () => {
    const chosen = notebooks.filter((n) => exportSelectedIds.includes(n.id));
    if (chosen.length === 0) {
      onNotify('info', 'Select at least one notebook to export');
      return;
    }
    if (chosen.length === 1) {
      const {json, fileName} = exportSingleNotebookJson(chosen[0]);
      downloadBlob(
        new Blob([json], {type: 'application/json;charset=utf-8'}),
        fileName
      );
      setExportModalOpen(false);
      onNotify('success', `Exported "${chosen[0].title}"`, fileName);
      return;
    }
    const {json, fileName} = exportWorkbookBundleJson(chosen, {
      title: exportTitle,
      description: exportDesc,
    });
    downloadBlob(
      new Blob([json], {type: 'application/json;charset=utf-8'}),
      fileName
    );
    setExportModalOpen(false);
    onNotify(
      'success',
      `Exported ${chosen.length} notebooks as workbook`,
      fileName
    );
  };

  const resetImportModal = () => {
    setImportPreview(null);
    setImportError(null);
    setImportSelectedIds([]);
    setImportMode('merge');
    setImportDragActive(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const loadImportText = (rawText: string) => {
    const parsed = parseNotebookImportFile(rawText);
    if (!parsed.valid) {
      setImportPreview(null);
      setImportSelectedIds([]);
      setImportError(parsed.error);
      return;
    }
    setImportError(null);
    setImportPreview(parsed);
    setImportSelectedIds(parsed.notebooks.map((n) => n.id));
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      loadImportText(text);
    } catch (err) {
      setImportPreview(null);
      setImportError(
        err instanceof Error ? err.message : 'Could not read the selected file.'
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    const chosen = importPreview.notebooks.filter((n) =>
      importSelectedIds.includes(n.id)
    );
    if (chosen.length === 0) {
      onNotify('info', 'Select at least one notebook to import');
      return;
    }
    setBusyImport(true);
    try {
      const prepared = prepareNotebooksForImport(chosen, importMode);
      await onImportNotebooks(prepared, importMode);
      setImportModalOpen(false);
      resetImportModal();
      onNotify(
        'success',
        `Imported ${prepared.length} notebook${prepared.length === 1 ? '' : 's'}`,
        importMode === 'copy'
          ? 'Added as new copies on your shelf.'
          : 'Merged into your notebooks shelf.'
      );
    } catch (err) {
      onNotify(
        'error',
        'Import failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusyImport(false);
    }
  };

  const handleLoadSemesterWorkbook = async () => {
    setBusyImport(true);
    try {
      const bundle = buildSemesterEightSubjectWorkbook();
      const prepared = prepareNotebooksForImport(bundle.notebooks, 'merge');
      await onImportNotebooks(prepared, 'merge');
      onNotify(
        'success',
        'Loaded Semester 8-Subject Workbook',
        'Biochemistry, Molecular Biology, Computer, Genetics, Statistical Biology, Perl Programming, German, and Open Elective.'
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not load workbook',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusyImport(false);
    }
  };

  const handleDownloadSemesterWorkbook = () => {
    const bundle = buildSemesterEightSubjectWorkbook();
    const json = JSON.stringify(bundle, null, 2);
    downloadBlob(
      new Blob([json], {type: 'application/json;charset=utf-8'}),
      'semester-8-subject-workbook.workbook.json'
    );
    onNotify(
      'success',
      'Downloaded 8-subject workbook',
      'semester-8-subject-workbook.workbook.json'
    );
  };

  const handleCreateWorkbookPdfFolder = async (
    options: CreateWorkbookPdfFolderOptions
  ) => {
    setBusyPdfFolder(true);
    try {
      const result = await createWorkbookPdfFolder(options);
      await onWorkbookFolderChanged?.(result.folder);
      onNotify(
        'success',
        `Created folder "${result.folder.name}"`,
        `${result.files.length} clean blank PDF${result.files.length === 1 ? '' : 's'} saved inside Folders. Your defaults were not changed.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not create workbook folder',
        err instanceof Error ? err.message : String(err)
      );
      throw err;
    } finally {
      setBusyPdfFolder(false);
    }
  };

  const handleImportWorkbookZip = async (
    file: File,
    options: {folderName?: string; folderColor?: string; enableWordMode: boolean}
  ) => {
    setBusyPdfFolder(true);
    try {
      const result = await importWorkbookZipToFolder(file, options);
      await onWorkbookFolderChanged?.(result.folder);
      onNotify(
        'success',
        `Imported ${result.importedFiles.length} PDF${result.importedFiles.length === 1 ? '' : 's'}`,
        `Saved into folder "${result.folder.name}". Your defaults were not changed.`
      );
    } catch (err) {
      onNotify(
        'error',
        'ZIP import failed',
        err instanceof Error ? err.message : String(err)
      );
      throw err;
    } finally {
      setBusyPdfFolder(false);
    }
  };

  const handleQuickCreateEightPdfFolder = () => {
    void handleCreateWorkbookPdfFolder({
      folderName: 'Semester 8-Subject Workbook',
      folderColor: '#0F766E',
      subjects: [...STARTER_SEMESTER_SUBJECTS],
      pageCountPerPdf: 3,
      wordMode: true,
    });
  };

  return (
    <div className="space-y-3" data-notebooks-shelf="true">
      {/* Header & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
            Notebooks
          </h2>
          <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-slate-400">
            {notebooks.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCreateNotebook('cornell')}
            className="h-8 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookPlus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
          <button
            type="button"
            data-notebooks-import-btn="true"
            onClick={() => {
              resetImportModal();
              setImportModalOpen(true);
            }}
            className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:border-[#94A3B8] dark:hover:border-slate-500 text-[11.5px] font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400" />
            <span>Import</span>
          </button>
          {notebooks.length > 0 && (
            <button
              type="button"
              data-notebooks-export-btn="true"
              onClick={openExportWorkbookModal}
              className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:border-[#94A3B8] dark:hover:border-slate-500 text-[11.5px] font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400" />
              <span>Export workbook</span>
            </button>
          )}
        </div>
      </div>

      {/* Real Folder of Blank MS Word-Style Notebook PDFs */}
      <div
        data-semester-bundle-strip="true"
        className="rounded-xl border border-[#0F766E]/25 dark:border-teal-500/25 bg-[#F0FDFA]/70 dark:bg-[#0D1E1D] px-3.5 py-3 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141B29] dark:text-slate-100">
              <FolderPlus className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span>Workbook PDF Folder (MS Word-Style Blank PDFs)</span>
            </div>
            <p className="text-[11px] text-[#475569] dark:text-slate-400 leading-snug">
              Creates a real folder in Files with clean blank white A4 PDFs — no lines, margins, or pre-filled notes. Applies only to PDFs in that folder and never changes your defaults.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busyPdfFolder}
              data-create-sem8-pdf-folder="true"
              onClick={handleQuickCreateEightPdfFolder}
              className="h-8 px-2.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{busyPdfFolder ? 'Creating…' : 'Create 8-PDF Folder'}</span>
            </button>
            <button
              type="button"
              disabled={busyPdfFolder}
              onClick={() => setFolderModalState({open: true, mode: 'create'})}
              className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#2A3B3B] bg-white dark:bg-[#132224] hover:border-[#0F766E] dark:hover:border-teal-400 text-[11px] font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
              <span>Custom Folder</span>
            </button>
            <button
              type="button"
              disabled={busyPdfFolder}
              onClick={() => setFolderModalState({open: true, mode: 'import-zip'})}
              className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#2A3B3B] bg-white dark:bg-[#132224] hover:border-[#0F766E] dark:hover:border-teal-400 text-[11px] font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
              <span>Import .zip</span>
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-[#0F766E]/15 dark:border-teal-500/15 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#475569] dark:text-slate-400">
          <span className="min-w-0">
            8 starter subjects: Biochemistry · Molecular Biology · Computer · Genetics · Statistical Biology · Perl Programming · German · Open Elective
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyImport}
              data-load-sem8-workbook="true"
              onClick={() => void handleLoadSemesterWorkbook()}
              className="font-medium text-[#0F766E] dark:text-teal-300 hover:underline cursor-pointer whitespace-nowrap"
            >
              {semesterPackAlreadyLoaded ? 'Refresh side notes' : 'Load as side notes'}
            </button>
            <span>·</span>
            <a
              href={SEMESTER_BUNDLE_URL}
              download="semester-8-subject-workbook.workbook.json"
              onClick={(e) => {
                e.preventDefault();
                handleDownloadSemesterWorkbook();
              }}
              className="font-medium text-[#0F766E] dark:text-teal-300 hover:underline cursor-pointer whitespace-nowrap"
            >
              .workbook.json
            </a>
          </div>
        </div>
      </div>

      {/* Search (when there are multiple notebooks) */}
      {notebooks.length > 2 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter notebooks by title, subject, or template…"
            className="w-full h-8 pl-8 pr-8 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] dark:placeholder:text-slate-500 focus:outline-none ff-input-focus"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear notebook filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#141B29] dark:hover:text-white ff-clear-btn ff-focus-ring rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Notebook Cover Grid */}
      {filteredNotebooks.length > 0 ? (
        <div
          className={
            compact
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
              : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'
          }
        >
          {filteredNotebooks.map((nb) => {
            const palette = getNotebookCoverPalette(nb);
            const monogram = getNotebookMonogram(nb);
            const counts = countNotebookContent(nb);
            const isActive = activeNotebookId === nb.id;
            const folderName = nb.folderId ? folderNameById.get(nb.folderId) : null;
            const dateLabel = formatNotebookDate(nb.date, nb.updatedAt || nb.createdAt);
            const isConfirmDelete = confirmDeleteId === nb.id;

            return (
              <div
                key={nb.id}
                onClick={() => onSelectNotebook(nb.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNotebook(nb.id);
                  }
                }}
                data-notebook-card={nb.id}
                className={`group flex flex-col rounded-xl border bg-white dark:bg-[#161E2E] overflow-hidden text-left ff-card-lift ff-focus-ring cursor-pointer ${
                  isActive
                    ? 'border-[#D93025] ring-1 ring-[#D93025]/25'
                    : 'border-[#E2E8F0] dark:border-[#243044] hover:border-[#94A3B8] dark:hover:border-slate-500'
                }`}
              >
                {/* Book-cloth Cover Band */}
                <div
                  className={`relative w-full flex items-end justify-between px-3 py-2.5 ${
                    compact ? 'h-14' : 'h-20'
                  }`}
                  style={{background: palette.band}}
                >
                  <span
                    className="font-mono text-[11px] font-bold tracking-wider uppercase text-white/90"
                    aria-hidden="true"
                  >
                    {monogram}
                  </span>
                  <span className="text-[10px] font-medium tracking-wide text-white/80">
                    {TEMPLATE_DISPLAY_NAMES[nb.template]}
                  </span>
                </div>

                {/* Notebook Details */}
                <div className="flex-1 flex flex-col p-3 gap-1.5 min-w-0">
                  <div className="text-[13px] font-semibold text-[#141B29] dark:text-slate-100 leading-snug line-clamp-1">
                    {nb.title || 'Untitled Notebook'}
                  </div>

                  {!compact && nb.summary && (
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed line-clamp-2">
                      {nb.summary}
                    </p>
                  )}

                  <div className="mt-auto pt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-[#64748B] dark:text-slate-400 tabular-nums">
                    <span>{counts.label}</span>
                    {folderName && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 truncate max-w-[110px]">
                          <FolderOpen className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{folderName}</span>
                        </span>
                      </>
                    )}
                    {dateLabel && (
                      <>
                        <span>·</span>
                        <span>{dateLabel}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Quiet Footer Actions */}
                <div
                  className="px-2.5 py-1.5 border-t border-[#F1F5F9] dark:border-[#1E293B] flex items-center justify-between gap-1 bg-[#F8FAFC]/70 dark:bg-[#101622]/70"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onSelectNotebook(nb.id)}
                    className="h-6 px-2 rounded-md text-[11px] font-semibold text-[#141B29] dark:text-slate-200 hover:bg-[#E2E8F0]/70 dark:hover:bg-[#1E293B] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3 h-3 text-[#64748B] dark:text-slate-400" />
                    <span>{isActive ? 'Active' : 'Open'}</span>
                  </button>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => handleExportSingle(nb, e)}
                      className="h-6 w-6 rounded-md inline-flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white hover:bg-[#E2E8F0]/70 dark:hover:bg-[#1E293B] cursor-pointer"
                      title={`Export "${nb.title}" (.notebook.json)`}
                      aria-label={`Export ${nb.title}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    {notebooks.length > 1 &&
                      (isConfirmDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteNotebook(nb.id);
                            }}
                            className="h-6 px-1.5 rounded bg-[#DC2626] text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-6 px-1.5 rounded text-[10px] text-[#64748B] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#1E293B] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(nb.id)}
                          className="h-6 w-6 rounded-md inline-flex items-center justify-center text-[#64748B] dark:text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          title={`Delete "${nb.title}"`}
                          aria-label={`Delete ${nb.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] px-4 py-6 text-center space-y-2">
          <div className="text-xs font-medium text-[#334155] dark:text-slate-300">
            {query.trim()
              ? `No notebooks match "${query.trim()}".`
              : 'No notebooks on your shelf yet.'}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {query.trim() ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="h-7 px-3 rounded-md border border-[#E2E8F0] dark:border-[#243044] text-[11px] font-medium text-[#141B29] dark:text-slate-200 cursor-pointer"
              >
                Clear filter
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onCreateNotebook('cornell')}
                  className="h-8 px-3 rounded-lg bg-[#D93025] text-white text-xs font-semibold cursor-pointer"
                >
                  Create notebook
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetImportModal();
                    setImportModalOpen(true);
                  }}
                  className="h-8 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] text-xs font-medium text-[#141B29] dark:text-slate-200 cursor-pointer"
                >
                  Import workbook
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Export Workbook Modal */}
      {exportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Export Workbook Bundle"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-3 ff-modal-backdrop-enter"
          onClick={() => setExportModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden ff-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
              <div className="text-sm font-semibold text-[#141B29] dark:text-white">
                Export Workbook Bundle
              </div>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer"
                aria-label="Close export workbook dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  Workbook name
                </label>
                <input
                  type="text"
                  value={exportTitle}
                  onChange={(e) => setExportTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                  placeholder="e.g. Semester 4 Workbook"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={exportDesc}
                  onChange={(e) => setExportDesc(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                  placeholder="Short note about this bundle"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                    Include notebooks ({exportSelectedIds.length}/{notebooks.length})
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setExportSelectedIds(notebooks.map((n) => n.id))}
                      className="text-[#D93025] hover:underline cursor-pointer"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportSelectedIds([])}
                      className="text-[#64748B] hover:underline cursor-pointer"
                    >
                      None
                    </button>
                  </div>
                </div>
                <div className="max-h-52 overflow-y-auto rounded-lg border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044]">
                  {notebooks.map((nb) => {
                    const checked = exportSelectedIds.includes(nb.id);
                    const counts = countNotebookContent(nb);
                    const palette = getNotebookCoverPalette(nb);
                    return (
                      <label
                        key={nb.id}
                        className="flex items-center gap-2.5 px-3 py-2 hover:bg-[#F8FAFC] dark:hover:bg-[#1A2232] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setExportSelectedIds((prev) =>
                              prev.includes(nb.id)
                                ? prev.filter((id) => id !== nb.id)
                                : [...prev, nb.id]
                            )
                          }
                          className="accent-[#D93025] cursor-pointer"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                          style={{backgroundColor: palette.spine}}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate text-[#141B29] dark:text-slate-100">
                            {nb.title || 'Untitled Notebook'}
                          </div>
                          <div className="text-[10.5px] text-[#64748B] dark:text-slate-400 tabular-nums">
                            {TEMPLATE_DISPLAY_NAMES[nb.template]} · {counts.label}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-[#243044] flex items-center justify-end gap-2 bg-[#F8FAFC] dark:bg-[#101622]">
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="h-8 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] text-xs font-medium text-[#334155] dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={exportSelectedIds.length === 0}
                onClick={handleConfirmExportWorkbook}
                className="h-8 px-3.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {exportSelectedIds.length === 1
                    ? 'Export .notebook.json'
                    : `Export ${exportSelectedIds.length} (.workbook.json)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Notebook / Workbook Modal */}
      {importModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import Notebook or Workbook"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-3 ff-modal-backdrop-enter"
          onClick={() => setImportModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden ff-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
              <div className="text-sm font-semibold text-[#141B29] dark:text-white">
                Import Notebook or Workbook
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer"
                aria-label="Close import dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.notebook.json,.workbook.json,application/json"
                className="hidden"
                onChange={(e) => void handleImportFile(e.target.files?.[0])}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setImportDragActive(true);
                }}
                onDragLeave={() => setImportDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setImportDragActive(false);
                  void handleImportFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border border-dashed px-4 py-5 text-center space-y-1.5 transition-colors cursor-pointer ${
                  importDragActive
                    ? 'border-[#D93025] bg-[#D93025]/5'
                    : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F141E] hover:border-[#94A3B8]'
                }`}
              >
                <FileJson className="w-6 h-6 mx-auto text-[#64748B] dark:text-slate-400" />
                <div className="font-medium text-[#141B29] dark:text-slate-100">
                  Choose a file or drop it here
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Supports .workbook.json, .notebook.json, and FolioForge backups
                </div>
              </div>

              {importError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-[11px] text-[#B91C1C] dark:text-red-300">
                  {importError}
                </div>
              )}

              {importPreview && (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#141B29] dark:text-slate-100">
                        {importPreview.title}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                        {importPreview.kind === 'notebook'
                          ? 'Single notebook'
                          : importPreview.kind === 'workbook'
                            ? 'Workbook bundle'
                            : 'Legacy notes backup'}
                        {' · '}
                        <span className="tabular-nums">
                          {importPreview.notebooks.length} notebook
                          {importPreview.notebooks.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setImportSelectedIds(importPreview.notebooks.map((n) => n.id))
                        }
                        className="text-[#D93025] hover:underline cursor-pointer"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportSelectedIds([])}
                        className="text-[#64748B] hover:underline cursor-pointer"
                      >
                        None
                      </button>
                    </div>
                  </div>

                  <div className="max-h-44 overflow-y-auto rounded-lg border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044]">
                    {importPreview.notebooks.map((nb) => {
                      const checked = importSelectedIds.includes(nb.id);
                      const counts = countNotebookContent(nb);
                      const palette = getNotebookCoverPalette(nb);
                      return (
                        <label
                          key={nb.id}
                          className="flex items-center gap-2.5 px-3 py-2 hover:bg-[#F8FAFC] dark:hover:bg-[#1A2232] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setImportSelectedIds((prev) =>
                                prev.includes(nb.id)
                                  ? prev.filter((id) => id !== nb.id)
                                  : [...prev, nb.id]
                              )
                            }
                            className="accent-[#D93025] cursor-pointer"
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                            style={{backgroundColor: palette.spine}}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium truncate text-[#141B29] dark:text-slate-100">
                              {nb.title}
                            </div>
                            <div className="text-[10.5px] text-[#64748B] dark:text-slate-400 tabular-nums">
                              {TEMPLATE_DISPLAY_NAMES[nb.template]} · {counts.label}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setImportMode('merge')}
                      className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        importMode === 'merge'
                          ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025] font-semibold'
                          : 'border-[#E2E8F0] dark:border-[#243044] text-[#475569] dark:text-slate-300'
                      }`}
                    >
                      Merge with existing
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode('copy')}
                      className={`h-8 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        importMode === 'copy'
                          ? 'border-[#D93025] bg-[#D93025]/8 text-[#D93025] font-semibold'
                          : 'border-[#E2E8F0] dark:border-[#243044] text-[#475569] dark:text-slate-300'
                      }`}
                    >
                      Add as new copies
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-[#243044] flex items-center justify-end gap-2 bg-[#F8FAFC] dark:bg-[#101622]">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="h-8 px-3 rounded-lg border border-[#E2E8F0] dark:border-[#243044] text-xs font-medium text-[#334155] dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyImport || !importPreview || importSelectedIds.length === 0}
                onClick={() => void handleConfirmImport()}
                className="h-8 px-3.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {busyImport
                    ? 'Importing…'
                    : importPreview
                      ? `Import ${importSelectedIds.length}`
                      : 'Import'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      <WorkbookFolderModal
        open={folderModalState.open}
        initialMode={folderModalState.mode}
        onClose={() => setFolderModalState((s) => ({...s, open: false}))}
        onCreateFolder={handleCreateWorkbookPdfFolder}
        onImportZip={handleImportWorkbookZip}
      />
    </div>
  );
};
