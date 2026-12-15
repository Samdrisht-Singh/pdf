import {resetAllFloatingPanelPositions} from './FloatingPanel';
import {
  BookOpen,
  BookPlus,
  Check,
  Clock,
  Download,
  FileCheck2,
  FilePlus,
  FileText,
  Folder,
  FolderArchive,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Layers,
  Monitor,
  Moon,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Star,
  Sun,
  Trash2,
  Upload,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  loadHighlighterSettings,
  resetToolbarDotsToDefaults,
  setToolbarDotCount,
  type HighlighterPaletteSettings,
  type ToolbarDotCount,
} from '../engines/highlighterPaletteEngine';
import {bundleFilesAsZip, detectWebpEncodeSupport} from '../engines/imageEngine';
import {mergePdfs, validatePdfBytes} from '../engines/pdfEngine';
import {
  clearMirrorDirectoryHandle,
  deleteEntireSafetyVault,
  getSafetyVaultStats,
  hasDirectoryPickerSupport,
  loadAutoMirrorSettings,
  pickAutoMirrorFolder,
  saveAutoMirrorSettings,
  type AutoMirrorSettings,
} from '../engines/safetyVaultDb';
import {
  clearHistory,
  clearVaultFiles,
  createFolder,
  deleteFolder,
  deleteVaultFiles,
  FOLDER_COLOR_PRESETS,
  getVaultStorageStats,
  listFolders,
  listHistory,
  listVaultFiles,
  moveVaultFile,
  moveVaultFiles,
  registerPdfInVault,
  renameFolder,
  renameVaultFile,
  saveVaultFile,
  toggleFavoriteVaultFile,
} from '../engines/vaultDb';
import {computePdfSha256} from '../engines/workingCopyDb';
import {
  formatRelativeDateTime,
  type RecentDocumentRecord,
} from '../engines/sessionRestoreEngine';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import type {
  AppPreferences,
  DocumentTab,
  HistoryEntry,
  NotebookPaperStyle,
  PageSizeKey,
  SelectionMode,
  StudyNoteFont,
  ThemeMode,
  VaultFile,
  VaultFolder,
} from '../types/document';
import {downloadBlob, formatBytes} from '../utils/download';
import {PWAInstallButton} from './PWAInstallButton';
import {
  renderDiagnostics,
  type RenderDiagnosticEntry,
} from '../engines/pdfTabDocumentManager';

interface FilesDrawerProps {
  open: boolean;
  onClose: () => void;
  activeTab: DocumentTab | null;
  preferences: AppPreferences;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onResetPreferences: () => void;
  onOpenPdfFiles: (files: FileList | null) => Promise<void>;
  onOpenVaultPdf: (name: string, bytes: Uint8Array, vaultFileId: string) => Promise<void>;
  onSaveActiveToVault: () => Promise<void>;
  onCreateBlankPdf: (size: Exclude<PageSizeKey, 'Fit'>, pages: number) => Promise<void>;
  onOpenSamplePdf: () => Promise<void>;
  onOpenSampleFormPdf: () => Promise<void>;
  onDownloadActivePdf: () => void;
  recentDocs?: RecentDocumentRecord[];
  onReopenRecentDoc?: (entry: RecentDocumentRecord) => Promise<void>;
  onDeleteRecentDoc?: (contentHash: string) => Promise<void>;
  onOpenNewNotebookModal?: () => void;
  onVaultChanged?: () => void;
  onBackupSafetyVaultNow?: () => Promise<void>;
  onSafetyVaultDeleted?: () => void;
  onRerenderAllPages?: () => void;
  onReloadActiveDocument?: () => Promise<void> | void;
  ctrlWCapabilityNotice?: string;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type DrawerSection = 'recent' | 'library' | 'documents' | 'history' | 'settings' | 'status';
type LibraryFilter = 'all' | 'recent' | 'favorites' | 'converted' | string; // string = folderId
type SortBy = 'date' | 'name' | 'size' | 'type';

export const FilesDrawer: React.FC<FilesDrawerProps> = ({
  open,
  onClose,
  activeTab,
  preferences,
  onUpdatePreferences,
  onResetPreferences,
  onOpenPdfFiles,
  onOpenVaultPdf,
  onSaveActiveToVault,
  onCreateBlankPdf,
  onOpenSamplePdf,
  onOpenSampleFormPdf,
  onDownloadActivePdf,
  recentDocs = [],
  onReopenRecentDoc,
  onDeleteRecentDoc,
  onOpenNewNotebookModal,
  onVaultChanged,
  onBackupSafetyVaultNow,
  onSafetyVaultDeleted,
  onRerenderAllPages,
  onReloadActiveDocument,
  ctrlWCapabilityNotice,
  onNotify,
}) => {
  const [diagnosticEntries, setDiagnosticEntries] = useState<RenderDiagnosticEntry[]>(
    () => renderDiagnostics.getEntries()
  );
  useEffect(() => {
    setDiagnosticEntries(renderDiagnostics.getEntries());
    return renderDiagnostics.subscribe(() => {
      setDiagnosticEntries(renderDiagnostics.getEntries());
    });
  }, [open]);
  const [section, setSection] = useState<DrawerSection>('recent');
  const [blankSize, setBlankSize] = useState<Exclude<PageSizeKey, 'Fit'>>(
    preferences.defaultPageSize
  );
  const [blankPages, setBlankPages] = useState(1);

  // Vault state
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [stats, setStats] = useState<{
    fileCount: number;
    totalBytes: number;
    historyCount: number;
    signatureCount: number;
    studyNoteCount?: number;
    quotaBytes: number | null;
  } | null>(null);

  const [libFilter, setLibFilter] = useState<LibraryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<string>(
    FOLDER_COLOR_PRESETS[0].hex
  );
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');
  const [renameFolderColor, setRenameFolderColor] = useState<string>(
    FOLDER_COLOR_PRESETS[0].hex
  );
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Safety Vault & Auto-Mirror settings state
  const [mirrorSettings, setMirrorSettings] = useState<AutoMirrorSettings>(() =>
    loadAutoMirrorSettings()
  );
  const [safetyStats, setSafetyStats] = useState<{
    totalCheckpoints: number;
    pdfCount: number;
    latestAt: number | null;
  }>({totalCheckpoints: 0, pdfCount: 0, latestAt: null});
  const [confirmDeleteVault, setConfirmDeleteVault] = useState(false);
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<{
    id: string;
    name: string;
    count: number;
  } | null>(null);
  const [hlSettings, setHlSettings] = useState<HighlighterPaletteSettings>(() =>
    loadHighlighterSettings()
  );
  const vaultRefreshSeqRef = useRef(0);

  useEffect(() => {
    const sync = () => setHlSettings(loadHighlighterSettings());
    window.addEventListener('ff-highlighter-settings-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('ff-highlighter-settings-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const isOnline = useOnlineStatus();
  const webpOk = detectWebpEncodeSupport();
  const dirPickerSupported = hasDirectoryPickerSupport();

  const refreshVault = useCallback(async () => {
    const seq = ++vaultRefreshSeqRef.current;
    try {
      const [fList, fldList, histList, st, svStats] = await Promise.all([
        listVaultFiles(),
        listFolders(),
        listHistory(),
        getVaultStorageStats(),
        getSafetyVaultStats(),
      ]);
      if (seq !== vaultRefreshSeqRef.current) return;
      setFiles(fList);
      setFolders(fldList);
      setHistory(histList);
      setStats(st);
      setSafetyStats(svStats);
      setMirrorSettings(loadAutoMirrorSettings());
      onVaultChanged?.();
    } catch {
      // ignore if IndexedDB is restricted
    }
  }, [onVaultChanged]);

  const applyOptimisticMove = useCallback(
    async (ids: string[], folderId: string | null) => {
      const idSet = new Set(ids);
      setFiles((prev) =>
        prev.map((f) => (idSet.has(f.id) ? {...f, folderId} : f))
      );
      const moved = await moveVaultFiles(ids, folderId);
      await refreshVault();
      return moved;
    },
    [refreshVault]
  );

  useEffect(() => {
    if (open) {
      void refreshVault();
    }
  }, [open, refreshVault]);

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of files) {
      if (f.folderId) {
        map.set(f.folderId, (map.get(f.folderId) ?? 0) + 1);
      }
    }
    return map;
  }, [files]);

  const favoritesCount = useMemo(
    () => files.filter((f) => f.isFavorite).length,
    [files]
  );
  const convertedCount = useMemo(
    () => files.filter((f) => f.source === 'converted' || f.source === 'edited').length,
    [files]
  );

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = files.slice();

    if (libFilter === 'favorites') {
      list = list.filter((f) => f.isFavorite);
    } else if (libFilter === 'converted') {
      list = list.filter((f) => f.source === 'converted' || f.source === 'edited');
    } else if (libFilter === 'recent') {
      list = list.slice(0, 15);
    } else if (libFilter !== 'all') {
      list = list.filter((f) => f.folderId === libFilter);
    }

    if (q) {
      list = list.filter(
        (f) =>
          f.name.toLowerCase().includes(q) || f.extension.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'size') return b.size - a.size;
      if (sortBy === 'type') return a.extension.localeCompare(b.extension);
      return b.updatedAt - a.updatedAt;
    });

    return list;
  }, [files, libFilter, searchQuery, sortBy]);

  if (!open) return null;

  const handleImportToVault = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    let added = 0;
    for (const file of Array.from(fileList)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'bin';
      if (ext === 'pdf' && !validatePdfBytes(bytes).valid) {
        onNotify('error', `Skipped "${file.name}"`, 'File does not have a valid %PDF- header.');
        continue;
      }
      const targetFolderId =
        libFilter !== 'all' &&
        libFilter !== 'recent' &&
        libFilter !== 'favorites' &&
        libFilter !== 'converted'
          ? libFilter
          : null;
      if (ext === 'pdf') {
        const contentHash = await computePdfSha256(bytes);
        await registerPdfInVault({
          name: file.name,
          bytes,
          contentHash,
          source: 'imported',
          folderId: targetFolderId,
        });
      } else {
        await saveVaultFile({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          extension: ext,
          size: bytes.byteLength,
          folderId: targetFolderId,
          isFavorite: false,
          source: 'imported',
          bytes,
        });
      }
      added++;
    }
    if (added > 0) {
      await refreshVault();
      onNotify('success', `Imported ${added} file${added === 1 ? '' : 's'} to Local Library`);
    }
  };

  const handleShareOrDownload = async (file: VaultFile) => {
    const blob = new Blob([file.bytes.buffer as ArrayBuffer], {type: file.mimeType});
    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
      const shareFile = new File([blob], file.name, {type: file.mimeType});
      if (navigator.canShare({files: [shareFile]})) {
        try {
          await navigator.share({files: [shareFile], title: file.name});
          return;
        } catch {
          // User cancelled or share unavailable — fallback to download
        }
      }
    }
    downloadBlob(blob, file.name);
  };

  const handleBatchMerge = async () => {
    const selectedPdfs = files.filter(
      (f) => selectedIds.includes(f.id) && f.extension === 'pdf'
    );
    if (selectedPdfs.length < 2) {
      onNotify('info', 'Select at least 2 PDF files to merge.');
      return;
    }
    try {
      const {bytes, pageCount} = await mergePdfs(
        selectedPdfs.map((f) => ({name: f.name, bytes: f.bytes}))
      );
      const saved = await saveVaultFile({
        name: `merged-${selectedPdfs.length}-files.pdf`,
        mimeType: 'application/pdf',
        extension: 'pdf',
        size: bytes.byteLength,
        folderId: null,
        isFavorite: false,
        source: 'converted',
        bytes,
      });
      await refreshVault();
      await onOpenVaultPdf(saved.name, saved.bytes, saved.id);
      setSelectedIds([]);
      onClose();
      onNotify('success', `Merged ${selectedPdfs.length} PDFs (${pageCount} pages)`);
    } catch (err) {
      onNotify('error', 'Batch merge failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleBatchZip = async () => {
    const selected = files.filter((f) => selectedIds.includes(f.id));
    if (selected.length === 0) return;
    const zip = await bundleFilesAsZip(
      selected.map((f) => ({
        name: f.name,
        blob: new Blob([f.bytes.buffer as ArrayBuffer], {type: f.mimeType}),
      }))
    );
    downloadBlob(zip, `folioforge-files-${selected.length}.zip`);
    onNotify('success', `Downloaded ZIP with ${selected.length} files`);
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    await deleteVaultFiles(selectedIds);
    setSelectedIds([]);
    await refreshVault();
    onNotify('info', `Removed ${selectedIds.length} file${selectedIds.length === 1 ? '' : 's'} from library`);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex bg-black/45">
      <div className="w-full max-w-4xl bg-white dark:bg-[#18202F] border-r border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col sm:flex-row h-full overflow-hidden">
        {/* Left Navigation Strip */}
        <nav className="w-full sm:w-52 bg-[#162032] dark:bg-[#0B0F17] text-slate-200 p-4 flex flex-col justify-between shrink-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span
                className="text-base font-bold tracking-tight text-white"
                style={{fontFamily: 'var(--font-display)'}}
              >
                FolioForge
              </span>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
                aria-label="Close Files Backstage"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex sm:flex-col gap-1 overflow-x-auto">
              {(
                [
                  {id: 'recent', label: `Recent Documents (${recentDocs.length})`},
                  {id: 'library', label: `File Library (${files.length})`},
                  {id: 'documents', label: 'Quick Actions'},
                  {id: 'history', label: `History (${history.length})`},
                  {id: 'settings', label: 'Settings & Privacy'},
                  {id: 'status', label: 'About & Licenses'},
                ] as {id: DrawerSection; label: string}[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`text-left px-3 py-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    section === item.id
                      ? 'bg-[#D93025] text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden sm:block space-y-2 pt-4 border-t border-white/10 text-[11px] text-slate-400">
            <div className="flex items-center justify-between gap-1.5 text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                {isOnline ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-[#D97706]" />
                )}
                <span>{isOnline ? 'Local IndexedDB Vault' : 'Offline Mode Active'}</span>
              </span>
            </div>
            <p>Stored strictly on this device. Zero cloud accounts or uploads.</p>
            <div className="pt-1 font-mono text-[10.5px] text-slate-300">
              FolioForge v1.0
            </div>
          </div>
        </nav>

        {/* Right Backstage Workspace */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[#141B29] dark:text-slate-100">
          {section === 'recent' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className="text-base font-semibold"
                    style={{fontFamily: 'var(--font-display)'}}
                  >
                    Recent Documents
                  </h2>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    All previously opened PDFs &amp; notebooks saved locally. Resume right where you left off.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onOpenNewNotebookModal && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenNewNotebookModal();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      <BookPlus className="w-3.5 h-3.5" />
                      <span>New Notebook PDF</span>
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap">
                    <FolderOpen className="w-3.5 h-3.5 text-[#D93025]" />
                    <span>Open PDF</span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        void onOpenPdfFiles(e.target.files).then(() => onClose());
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {recentDocs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD2DD] dark:border-[#283347] p-10 text-center space-y-2">
                  <FileText className="w-7 h-7 mx-auto text-[#94A3B8]" />
                  <p className="text-xs font-medium text-[#141B29] dark:text-slate-200">
                    No recent documents yet
                  </p>
                  <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                    Open a PDF from your device or create a New Notebook PDF from scratch. Documents stay saved locally until you explicitly delete them.
                  </p>
                </div>
              ) : (
                <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-xl divide-y divide-[#DDE2EA] dark:divide-[#283347] overflow-hidden">
                  {recentDocs.map((doc) => (
                    <div
                      key={doc.contentHash}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#F7F8FA] dark:hover:bg-[#1B2435] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!onReopenRecentDoc) return;
                          void onReopenRecentDoc(doc).then(() => onClose());
                        }}
                        className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-lg bg-[#D93025]/10 text-[#D93025] flex items-center justify-center shrink-0 mt-0.5">
                          {doc.isNotebookPdf ? (
                            <BookOpen className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-semibold truncate text-[#141B29] dark:text-slate-100">
                              {doc.name}
                            </span>
                            {doc.isNotebookPdf && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                                Notebook
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#5A6578] dark:text-slate-400">
                            <span className="font-mono tabular-nums font-medium text-[#141B29] dark:text-slate-200">
                              Page {Math.max(1, doc.lastPage)} of {Math.max(1, doc.numPages)}
                            </span>
                            <span>·</span>
                            <span>Opened {formatRelativeDateTime(doc.lastOpenedAt)}</span>
                            <span>·</span>
                            <span>Edited {formatRelativeDateTime(doc.lastModifiedAt)}</span>
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (!onReopenRecentDoc) return;
                            void onReopenRecentDoc(doc).then(() => onClose());
                          }}
                          className="px-2.5 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] text-[11px] font-semibold cursor-pointer"
                        >
                          Resume
                        </button>
                        {onDeleteRecentDoc && (
                          <button
                            type="button"
                            onClick={() => void onDeleteRecentDoc(doc.contentHash)}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                            title={`Remove "${doc.name}" from Recent Documents`}
                            aria-label={`Delete ${doc.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {section === 'library' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className="text-base font-semibold"
                    style={{fontFamily: 'var(--font-display)'}}
                  >
                    Local File Library
                  </h2>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    IndexedDB offline storage · {files.length} files ·{' '}
                    {formatBytes(stats?.totalBytes ?? 0)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewFolderOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D93025]/50 bg-[#D93025]/[0.06] hover:bg-[#D93025]/[0.12] px-3 py-1.5 text-xs font-semibold text-[#D93025] cursor-pointer whitespace-nowrap"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>+ New Folder</span>
                  </button>
                  {activeTab && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onSaveActiveToVault();
                        await refreshVault();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5 text-[#D93025]" />
                      <span>Save Active Tab</span>
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3 py-1.5 text-xs font-medium text-white cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import Files</span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf,image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        void handleImportToVault(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Inline + New Folder Creator (name + optional colour) */}
              {newFolderOpen && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newFolderName.trim()) return;
                    const created = await createFolder(newFolderName, newFolderColor);
                    setNewFolderName('');
                    setNewFolderOpen(false);
                    await refreshVault();
                    setLibFilter(created.id);
                    onNotify('success', `Created folder "${created.name}"`);
                  }}
                  className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111723] p-3 flex flex-wrap items-center gap-2.5"
                >
                  <input
                    autoFocus
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name (e.g. Physics, Sem 4, Exam Prep)…"
                    className="flex-1 min-w-[160px] rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#D93025]"
                  />
                  <div className="flex items-center gap-1" aria-label="Folder colour">
                    {FOLDER_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewFolderColor(c.hex)}
                        title={c.label}
                        aria-label={`Folder colour ${c.label}`}
                        className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                          newFolderColor === c.hex
                            ? 'ring-2 ring-offset-1 ring-[#141B29] dark:ring-white scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{backgroundColor: c.hex}}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-md bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold cursor-pointer"
                    >
                      Create
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewFolderOpen(false)}
                      className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Filter Tabs + Drag-and-Drop Folder Bar with File-Count Badges */}
              <div className="space-y-2 pb-2 border-b border-[#DDE2EA] dark:border-[#283347]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLibFilter('all')}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverFolderId('all');
                    }}
                    onDragLeave={() => setDragOverFolderId(null)}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setDragOverFolderId(null);
                      const raw = e.dataTransfer.getData('text/folioforge-file-ids');
                      const ids = raw ? raw.split(',').filter(Boolean) : [];
                      if (ids.length > 0) {
                        await applyOptimisticMove(ids, null);
                        onNotify('success', `Moved ${ids.length} file${ids.length === 1 ? '' : 's'} to All Files`);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      dragOverFolderId === 'all'
                        ? 'ring-2 ring-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : libFilter === 'all'
                          ? 'bg-[#162032] dark:bg-slate-700 text-white'
                          : 'text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>All Files</span>
                    <span className="font-mono text-[10px] opacity-80">({files.length})</span>
                  </button>

                  {(
                    [
                      {id: 'recent', label: 'Recent', count: Math.min(15, files.length)},
                      {id: 'favorites', label: 'Favorites', count: favoritesCount},
                      {id: 'converted', label: 'Converted', count: convertedCount},
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLibFilter(f.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        libFilter === f.id
                          ? 'bg-[#162032] dark:bg-slate-700 text-white'
                          : 'text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className="font-mono text-[10px] opacity-75">({f.count})</span>
                    </button>
                  ))}

                  {folders.map((fld) => {
                    const count = folderCounts.get(fld.id) ?? 0;
                    const isDropTarget = dragOverFolderId === fld.id;
                    const isEditing = renamingFolderId === fld.id;

                    if (isEditing) {
                      return (
                        <form
                          key={fld.id}
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (renameFolderDraft.trim()) {
                              await renameFolder(
                                fld.id,
                                renameFolderDraft.trim(),
                                renameFolderColor
                              );
                              await refreshVault();
                              onNotify('success', `Renamed folder to "${renameFolderDraft.trim()}"`);
                            }
                            setRenamingFolderId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D93025] bg-white dark:bg-[#0F141E] px-1.5 py-0.5"
                        >
                          <input
                            autoFocus
                            type="text"
                            value={renameFolderDraft}
                            onChange={(e) => setRenameFolderDraft(e.target.value)}
                            className="w-24 bg-transparent text-xs focus:outline-none"
                          />
                          {FOLDER_COLOR_PRESETS.slice(0, 5).map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setRenameFolderColor(c.hex)}
                              className={`w-3.5 h-3.5 rounded-full cursor-pointer ${
                                renameFolderColor === c.hex ? 'ring-1 ring-[#141B29] dark:ring-white' : 'opacity-65'
                              }`}
                              style={{backgroundColor: c.hex}}
                              aria-label={`Color ${c.label}`}
                            />
                          ))}
                          <button
                            type="submit"
                            className="px-1.5 py-0.5 rounded bg-[#D93025] text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingFolderId(null)}
                            className="p-0.5 text-[#5A6578] cursor-pointer"
                            aria-label="Cancel rename"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={fld.id}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverFolderId(fld.id);
                        }}
                        onDragLeave={() => setDragOverFolderId(null)}
                        onDrop={async (e) => {
                          e.preventDefault();
                          setDragOverFolderId(null);
                          const raw = e.dataTransfer.getData('text/folioforge-file-ids');
                          const ids = raw ? raw.split(',').filter(Boolean) : [];
                          if (ids.length > 0) {
                            await applyOptimisticMove(ids, fld.id);
                            onNotify(
                              'success',
                              `Moved ${ids.length} file${ids.length === 1 ? '' : 's'} to "${fld.name}"`
                            );
                          }
                        }}
                        className={`inline-flex items-center rounded-md border transition-colors ${
                          isDropTarget
                            ? 'border-[#D93025] ring-2 ring-[#D93025]/40 bg-[#D93025]/10'
                            : libFilter === fld.id
                              ? 'border-[#D93025] bg-[#D93025] text-white'
                              : 'border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111723] text-[#141B29] dark:text-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setLibFilter(fld.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium cursor-pointer"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                libFilter === fld.id ? '#FFFFFF' : fld.color || '#D93025',
                            }}
                          />
                          <Folder className="w-3 h-3 shrink-0" />
                          <span>{fld.name}</span>
                          <span className="font-mono text-[10px] opacity-80">
                            ({count})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolderId(fld.id);
                            setRenameFolderDraft(fld.name);
                            setRenameFolderColor(fld.color || FOLDER_COLOR_PRESETS[0].hex);
                          }}
                          className={`p-1 cursor-pointer ${
                            libFilter === fld.id
                              ? 'text-white/80 hover:text-white'
                              : 'text-[#5A6578] hover:text-[#141B29] dark:hover:text-white'
                          }`}
                          title={`Rename folder ${fld.name}`}
                          aria-label={`Rename folder ${fld.name}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteFolder({
                              id: fld.id,
                              name: fld.name,
                              count,
                            })
                          }
                          className={`pr-1.5 pl-0.5 py-1 cursor-pointer ${
                            libFilter === fld.id
                              ? 'text-white/80 hover:text-white'
                              : 'text-[#5A6578] hover:text-[#DC2626]'
                          }`}
                          title={`Delete folder ${fld.name} (files return to All Files)`}
                          aria-label={`Delete folder ${fld.name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                {confirmDeleteFolder && (
                  <div
                    data-confirm-delete-folder="true"
                    className="rounded-lg border border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100"
                  >
                    <span>
                      Delete folder <strong>&ldquo;{confirmDeleteFolder.name}&rdquo;</strong>?{' '}
                      {confirmDeleteFolder.count > 0
                        ? `Its ${confirmDeleteFolder.count} file${confirmDeleteFolder.count === 1 ? '' : 's'} will return to All Files (no files deleted).`
                        : 'No files will be deleted.'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFolder(null)}
                        className="px-2.5 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-200 font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const target = confirmDeleteFolder;
                          setConfirmDeleteFolder(null);
                          await deleteFolder(target.id);
                          if (libFilter === target.id) setLibFilter('all');
                          await refreshVault();
                          onNotify(
                            'info',
                            `Deleted folder "${target.name}"`,
                            'All files inside were safely moved back to All Files.'
                          );
                        }}
                        className="px-2.5 py-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold cursor-pointer"
                      >
                        Delete folder
                      </button>
                    </div>
                  </div>
                )}
                {folders.length > 0 && (
                  <p className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                    Tip: Drag any file onto a folder above, use the folder selector on each card, or select multiple files to bulk move.
                  </p>
                )}
              </div>

              {/* Search, Sort & Multi-Select Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-[#5A6578] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search library files..."
                    className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs"
                  aria-label="Sort files"
                >
                  <option value="date">Sort: Date</option>
                  <option value="name">Sort: Name</option>
                  <option value="size">Sort: Size</option>
                  <option value="type">Sort: Type</option>
                </select>
              </div>

              {selectedIds.length > 0 && (
                <div className="rounded-md bg-[#F7F8FA] dark:bg-[#0F141E] border border-[#DDE2EA] dark:border-[#283347] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums font-medium">
                      {selectedIds.length} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-[11px] text-[#5A6578] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      defaultValue=""
                      onChange={async (e) => {
                        const target = e.target.value;
                        if (target === '') return;
                        const destFolderId = target === '__all__' ? null : target;
                        const idsToMove = selectedIds.slice();
                        setSelectedIds([]);
                        const moved = await applyOptimisticMove(idsToMove, destFolderId);
                        const destName =
                          destFolderId === null
                            ? 'All Files'
                            : folders.find((f) => f.id === destFolderId)?.name ?? 'folder';
                        onNotify(
                          'success',
                          `Moved ${moved} file${moved === 1 ? '' : 's'} to ${destName}`
                        );
                        e.target.value = '';
                      }}
                      aria-label="Bulk move selected files to folder"
                      className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] px-2 py-1 text-xs cursor-pointer"
                    >
                      <option value="" disabled>
                        Move to folder…
                      </option>
                      <option value="__all__">All Files (No folder)</option>
                      {folders.map((fld) => (
                        <option key={fld.id} value={fld.id}>
                          {fld.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleBatchMerge()}
                      className="inline-flex items-center gap-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] px-2.5 py-1 hover:border-[#D93025] cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#D93025]" />
                      <span>Merge PDFs</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBatchZip()}
                      className="inline-flex items-center gap-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] px-2.5 py-1 hover:border-[#D93025] cursor-pointer"
                    >
                      <FolderArchive className="w-3.5 h-3.5" />
                      <span>ZIP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBatchDelete()}
                      className="inline-flex items-center gap-1 rounded border border-[#DC2626]/40 text-[#DC2626] px-2.5 py-1 hover:bg-[#DC2626]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              )}

              {/* File Rows */}
              {filteredFiles.length === 0 ? (
                <div className="rounded-md border border-dashed border-[#CBD2DD] dark:border-[#283347] p-10 text-center space-y-2">
                  <p className="text-sm font-medium">No files in this view</p>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    Every opened, uploaded, dragged-in, or newly created PDF registers here automatically.
                  </p>
                </div>
              ) : (
                <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                  {filteredFiles.map((file) => {
                    const checked = selectedIds.includes(file.id);
                    const isRenaming = renamingId === file.id;
                    const assignedFolder = file.folderId
                      ? folders.find((f) => f.id === file.folderId)
                      : null;
                    return (
                      <div
                        key={file.id}
                        draggable={!isRenaming}
                        onDragStart={(e) => {
                          const dragIds = checked
                            ? selectedIds
                            : [file.id];
                          e.dataTransfer.setData(
                            'text/folioforge-file-ids',
                            dragIds.join(',')
                          );
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        className="px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2.5 text-xs hover:bg-[#F7F8FA] dark:hover:bg-[#131A26] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSelect(file.id)}
                          className={`w-4 h-4 rounded-xs border flex items-center justify-center shrink-0 cursor-pointer ${
                            checked
                              ? 'bg-[#D93025] border-[#D93025] text-white'
                              : 'border-[#94A3B8]'
                          }`}
                          aria-label={`Select ${file.name}`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            await toggleFavoriteVaultFile(file.id);
                            await refreshVault();
                          }}
                          className="p-0.5 text-[#5A6578] hover:text-amber-500 cursor-pointer shrink-0"
                          aria-label="Toggle favorite"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              file.isFavorite
                                ? 'fill-amber-400 text-amber-500'
                                : ''
                            }`}
                          />
                        </button>

                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                await renameVaultFile(file.id, renameValue);
                                setRenamingId(null);
                                await refreshVault();
                              }}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                autoFocus
                                type="text"
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                className="flex-1 rounded border border-[#D93025] bg-white dark:bg-[#0F141E] px-2 py-0.5 text-xs"
                              />
                              <button
                                type="submit"
                                className="px-2 py-0.5 rounded bg-[#D93025] text-white text-[11px] cursor-pointer"
                              >
                                Save
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (file.extension === 'pdf') {
                                    await onOpenVaultPdf(file.name, file.bytes, file.id);
                                    onClose();
                                  } else {
                                    void handleShareOrDownload(file);
                                  }
                                }}
                                className="font-medium text-left hover:text-[#D93025] truncate block max-w-full cursor-pointer"
                              >
                                {file.name}
                              </button>
                              <div className="text-[11px] text-[#5A6578] dark:text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-1.5">
                                <span>{file.extension.toUpperCase()}</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatBytes(file.size)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-sans">
                                  {new Date(file.updatedAt).toLocaleDateString()}
                                </span>
                                {assignedFolder && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 font-sans text-[#141B29] dark:text-slate-300">
                                      <span
                                        className="w-1.5 h-1.5 rounded-full"
                                        style={{
                                          backgroundColor:
                                            assignedFolder.color || '#D93025',
                                        }}
                                      />
                                      {assignedFolder.name}
                                    </span>
                                  </>
                                )}
                              </div>
                            </>
                          )}
                        </div>

                        <select
                          value={file.folderId ?? ''}
                          onChange={async (e) => {
                            const nextFolder = e.target.value || null;
                            setFiles((prev) =>
                              prev.map((f) =>
                                f.id === file.id ? {...f, folderId: nextFolder} : f
                              )
                            );
                            await moveVaultFile(file.id, nextFolder);
                            await refreshVault();
                          }}
                          className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-1.5 py-1 text-[11px] max-w-[120px] cursor-pointer"
                          aria-label={`Move ${file.name} to folder`}
                          title="Move to folder"
                        >
                          <option value="">All Files</option>
                          {folders.map((fld) => (
                            <option key={fld.id} value={fld.id}>
                              {fld.name}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(file.id);
                              setRenameValue(file.name);
                            }}
                            className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                            title="Rename"
                            aria-label="Rename"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleShareOrDownload(file)}
                            className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                            title="Share or Download"
                            aria-label="Share or Download"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteVaultFiles([file.id]);
                              await refreshVault();
                            }}
                            className="p-1 rounded text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                            title="Delete"
                            aria-label="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {section === 'documents' && (
            <>
              <div>
                <h2
                  className="text-base font-semibold mb-1"
                  style={{fontFamily: 'var(--font-display)'}}
                >
                  Quick Document Actions
                </h2>
                <p className="text-xs text-[#5A6578] dark:text-slate-400">
                  Open local PDFs, download your active document, or generate sample/blank PDFs.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {onOpenNewNotebookModal && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenNewNotebookModal();
                    }}
                    className="flex items-center gap-3 p-3.5 rounded-md border border-[#D93025]/40 bg-[#D93025]/[0.05] hover:border-[#D93025] text-left cursor-pointer transition-colors"
                  >
                    <BookPlus className="w-5 h-5 text-[#D93025] shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-[#D93025]">
                        New Notebook PDF
                      </div>
                      <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Ruled, Cornell, Grid, Dot Grid, Sketch &amp; 17 templates
                      </div>
                    </div>
                  </button>
                )}

                <label className="flex items-center gap-3 p-3.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] cursor-pointer transition-colors">
                  <FolderOpen className="w-5 h-5 text-[#D93025] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">Open PDF from Device</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Multi-file import into studio tabs
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void onOpenPdfFiles(e.target.files).then(() => onClose());
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  type="button"
                  disabled={!activeTab}
                  onClick={() => {
                    onDownloadActivePdf();
                    onClose();
                  }}
                  className="flex items-center gap-3 p-3.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-left disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Download className="w-5 h-5 text-[#D93025] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Download Active PDF</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                      {activeTab
                        ? `${activeTab.name} · ${formatBytes(activeTab.bytes.byteLength)}`
                        : 'No document open'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void onOpenSamplePdf().then(() => onClose());
                  }}
                  className="flex items-center gap-3 p-3.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-left cursor-pointer transition-colors"
                >
                  <BookOpen className="w-5 h-5 text-[#D93025] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">Open Reference Sample PDF</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      4-page searchable test document
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void onOpenSampleFormPdf().then(() => onClose());
                  }}
                  className="flex items-center gap-3 p-3.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-left cursor-pointer transition-colors"
                >
                  <FileCheck2 className="w-5 h-5 text-[#D93025] shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">Open Sample Fillable Form</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      AcroForm PDF with text, radio, dropdown &amp; checkbox
                    </div>
                  </div>
                </button>
              </div>

              <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-5 space-y-3">
                <div className="flex items-center gap-2">
                  <FilePlus className="w-4 h-4 text-[#D93025]" />
                  <h3 className="text-xs font-semibold">Create Blank PDF</h3>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs">
                    <span className="block text-[11px] text-[#5A6578] dark:text-slate-400 mb-1">
                      Page Size
                    </span>
                    <select
                      value={blankSize}
                      onChange={(e) =>
                        setBlankSize(e.target.value as Exclude<PageSizeKey, 'Fit'>)
                      }
                      className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs"
                    >
                      <option value="A4">A4</option>
                      <option value="Letter">Letter</option>
                      <option value="Legal">Legal</option>
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="block text-[11px] text-[#5A6578] dark:text-slate-400 mb-1">
                      Pages
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={blankPages}
                      onChange={(e) =>
                        setBlankPages(
                          Math.max(1, Math.min(20, Number(e.target.value) || 1))
                        )
                      }
                      className="w-20 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs font-mono tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      void onCreateBlankPdf(blankSize, blankPages).then(() =>
                        onClose()
                      );
                    }}
                    className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Create Blank PDF
                  </button>
                </div>
              </div>
            </>
          )}

          {section === 'history' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2
                    className="text-base font-semibold"
                    style={{fontFamily: 'var(--font-display)'}}
                  >
                    Conversion &amp; Edit History
                  </h2>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    Local activity log stored strictly in browser IndexedDB.
                  </p>
                </div>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await clearHistory();
                      await refreshVault();
                      onNotify('info', 'Conversion history cleared');
                    }}
                    className="rounded border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1 text-xs hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
                  >
                    Clear History
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <div className="rounded-md border border-dashed border-[#CBD2DD] dark:border-[#283347] p-10 text-center text-xs text-[#5A6578] dark:text-slate-400">
                  No local operations recorded yet. Merge, split, watermark, annotate, or
                  convert files to see history here.
                </div>
              ) : (
                <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {item.operation} · {item.outputName}
                        </div>
                        <div className="text-[11px] text-[#5A6578] dark:text-slate-400 font-mono tabular-nums">
                          {formatBytes(item.sourceSize)} → {formatBytes(item.outputSize)}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400 shrink-0">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(item.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {section === 'settings' && (
            <>
              <div>
                <h2
                  className="text-base font-semibold mb-1"
                  style={{fontFamily: 'var(--font-display)'}}
                >
                  Settings &amp; Local Privacy
                </h2>
                <p className="text-xs text-[#5A6578] dark:text-slate-400">
                  All files, signatures, history, and preferences remain on this device.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <span className="block text-xs font-semibold mb-2">Appearance</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {mode: 'light', label: 'Light', icon: Sun},
                        {mode: 'dark', label: 'Dark', icon: Moon},
                        {mode: 'system', label: 'System', icon: Monitor},
                      ] as {mode: ThemeMode; label: string; icon: typeof Sun}[]
                    ).map(({mode, label, icon: Icon}) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdatePreferences({theme: mode})}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                          preferences.theme === mode
                            ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                            : 'border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Notebook Theme (View Only) & Study Notes Font */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 space-y-3 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[#D93025]" />
                        <span>Notebook Theme (View Only)</span>
                      </div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Indian school copy / register look with cream paper, blue lines, red margin &amp; spine. Never alters PDF files.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({
                          notebookMode: !preferences.notebookMode,
                        })
                      }
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        preferences.notebookMode
                          ? 'bg-[#D93025] text-white'
                          : 'border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                      }`}
                      aria-pressed={preferences.notebookMode}
                    >
                      {preferences.notebookMode ? 'Enabled' : 'Off'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] font-semibold text-[#5A6578] dark:text-slate-400 mb-1.5">
                        Notebook Paper Style
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['ruled', 'grid', 'plain'] as NotebookPaperStyle[]).map(
                          (style) => (
                            <button
                              key={style}
                              type="button"
                              onClick={() =>
                                onUpdatePreferences({notebookPaper: style})
                              }
                              className={`py-1.5 px-2 rounded-md border text-xs font-medium capitalize cursor-pointer transition-colors ${
                                preferences.notebookPaper === style
                                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                                  : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                              }`}
                            >
                              {style}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-[#5A6578] dark:text-slate-400 mb-1.5">
                        Study Notes Font
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            {id: 'handwriting', label: 'Handwriting'},
                            {id: 'normal', label: 'Normal'},
                          ] as {id: StudyNoteFont; label: string}[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdatePreferences({notesFont: opt.id})
                            }
                            className={`py-1.5 px-2 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                              preferences.notesFont === opt.id
                                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                                : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-[#5A6578] dark:text-slate-400">
                        Shared Line Grid Unit (Notebook &amp; Cornell Notes)
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#141B29] dark:text-slate-100">
                        {preferences.notebookLineHeight}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={32}
                      step={2}
                      value={preferences.notebookLineHeight}
                      onChange={(e) =>
                        onUpdatePreferences({
                          notebookLineHeight: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#D93025] cursor-pointer"
                      aria-label="Shared notebook line height"
                    />
                  </div>
                </div>

                {/* Highlighter Toolbar Dots Count (4 / 5 / 6) */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">Dots in toolbar</div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Choose how many live highlighter dots show in the desktop toolbar, selection pop-up, and mobile bar. Right-click or hold any dot to pin, replace, or reset.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {([4, 5, 6] as ToolbarDotCount[]).map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() =>
                            setHlSettings(setToolbarDotCount(hlSettings, count))
                          }
                          className={`w-8 h-8 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                            hlSettings.toolbarDotCount === count
                              ? 'border-[#D93025] bg-[#D93025] text-white'
                              : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025]'
                          }`}
                        >
                          {count}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setHlSettings(resetToolbarDotsToDefaults(hlSettings))
                        }
                        className="px-2.5 h-8 rounded-md text-[11px] font-medium border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025] cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>

                {/* Reset Floating Panel Positions */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">Floating panels &amp; dialogs</div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Restore default positions and sizes for all movable floating toolbars and pop-overs on this device.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => resetAllFloatingPanelPositions()}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025] text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0"
                    >
                      Reset all panel positions
                    </button>
                  </div>
                </div>

                {/* Performance Mode */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-[#D93025]" />
                        <span>Performance mode</span>
                      </div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Lowers page canvas resolution cap, disables shadows, blur, and animations for smoother 60 FPS scrolling on large PDFs and older devices.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({
                          performanceMode: !preferences.performanceMode,
                        })
                      }
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        preferences.performanceMode
                          ? 'bg-[#D93025] text-white'
                          : 'border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                      }`}
                      aria-pressed={Boolean(preferences.performanceMode)}
                    >
                      {preferences.performanceMode ? 'Enabled' : 'Off'}
                    </button>
                  </div>

                  {/* Run 2B: Experimental Original-View Push-Down Reflow (OFF by default) */}
                  <div className="pt-3 mt-3 border-t border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        Experimental: push content down while editing
                      </div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        In Original View, dynamically shifts lower page content, highlights, notes, and ink down on every keystroke as edited text or pasted tables grow, and saves the layout in your Working Copy. (Notebook View always reflows naturally.)
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-experimental-push-down"
                      onClick={() =>
                        onUpdatePreferences({
                          experimentalOriginalPushDown: !preferences.experimentalOriginalPushDown,
                        })
                      }
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        preferences.experimentalOriginalPushDown
                          ? 'bg-[#D93025] text-white'
                          : 'border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                      }`}
                      aria-pressed={Boolean(preferences.experimentalOriginalPushDown)}
                    >
                      {preferences.experimentalOriginalPushDown ? 'Enabled' : 'Off'}
                    </button>
                  </div>
                </div>

                {/* Selection Mode (Touch / Tablet / Desktop Native Menu Conflict Control) */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723] space-y-2.5">
                  <div>
                    <div className="text-xs font-semibold">Selection mode</div>
                    <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Controls how FolioForge handles text selection on phones, tablets, stylus, and desktop to avoid overlapping the browser’s native Copy / Search / Share bar.
                    </p>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Selection mode"
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    {(
                      [
                        {
                          id: 'auto',
                          label: 'Auto',
                          desc: 'Default — keeps our menu below touch selections, above for stylus & mouse.',
                        },
                        {
                          id: 'app',
                          label: 'App menu only',
                          desc: 'Custom app handles with zero native browser pop-up.',
                        },
                        {
                          id: 'browser',
                          label: 'Browser menu only',
                          desc: 'Native OS menu only; hides FolioForge’s floating selection bar.',
                        },
                      ] as Array<{id: SelectionMode; label: string; desc: string}>
                    ).map((opt) => {
                      const active = (preferences.selectionMode ?? 'auto') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() =>
                            onUpdatePreferences({selectionMode: opt.id})
                          }
                          className={`text-left rounded-md border p-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#D93025] bg-[#D93025]/8 text-[#141B29] dark:text-slate-100'
                              : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025]/60'
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center justify-between gap-1">
                            <span>{opt.label}</span>
                            {active && (
                              <Check className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                            )}
                          </div>
                          <p className="mt-1 text-[10.5px] leading-snug text-[#5A6578] dark:text-slate-400">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  {/* Sticky Notes Preferences */}
                  <div className="pt-3 border-t border-[#DDE2EA] dark:border-[#283347] space-y-2">
                    <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                      Sticky Notes &amp; Comments
                    </div>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#5A6578] dark:text-slate-300 cursor-pointer">
                      <span>Start sticky notes collapsed as margin tabs</span>
                      <input
                        type="checkbox"
                        checked={preferences.stickyStartCollapsed ?? true}
                        onChange={(e) =>
                          onUpdatePreferences({stickyStartCollapsed: e.target.checked})
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#5A6578] dark:text-slate-300 cursor-pointer">
                      <span>Show connector lines to anchored text</span>
                      <input
                        type="checkbox"
                        checked={preferences.stickyShowConnectors ?? true}
                        onChange={(e) =>
                          onUpdatePreferences({stickyShowConnectors: e.target.checked})
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#5A6578] dark:text-slate-300 cursor-pointer">
                      <span>Allow soft shadow &amp; slight tilt on sticky notes</span>
                      <input
                        type="checkbox"
                        checked={preferences.stickyAllowShadowTilt ?? true}
                        onChange={(e) =>
                          onUpdatePreferences({stickyAllowShadowTilt: e.target.checked})
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Default PDF Page Size
                    </label>
                    <select
                      value={preferences.defaultPageSize}
                      onChange={(e) =>
                        onUpdatePreferences({
                          defaultPageSize: e.target.value as Exclude<PageSizeKey, 'Fit'>,
                        })
                      }
                      className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs"
                    >
                      <option value="A4">A4 (210 × 297 mm)</option>
                      <option value="Letter">US Letter (8.5 × 11 in)</option>
                      <option value="Legal">US Legal (8.5 × 14 in)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-semibold">Default Image Quality</span>
                      <span className="font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                        {Math.round(preferences.defaultImageQuality * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={100}
                      step={5}
                      value={Math.round(preferences.defaultImageQuality * 100)}
                      onChange={(e) =>
                        onUpdatePreferences({
                          defaultImageQuality: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-[#D93025] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Isolated Safety Vault & Local Folder Auto-Mirror */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723] space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Safety Vault &amp; Auto-Mirror Backups</span>
                      </div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400 mt-0.5">
                        Append-only local vault (<span className="font-mono">folioforge_safety_vault</span>) ·{' '}
                        <span className="font-mono tabular-nums font-medium text-[#141B29] dark:text-slate-200">
                          {safetyStats.totalCheckpoints} checkpoint{safetyStats.totalCheckpoints === 1 ? '' : 's'} across {safetyStats.pdfCount} PDF{safetyStats.pdfCount === 1 ? '' : 's'}
                        </span>
                      </p>
                    </div>
                    {onBackupSafetyVaultNow && (
                      <button
                        type="button"
                        onClick={() => void onBackupSafetyVaultNow().then(() => refreshVault())}
                        className="px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5 text-[#D93025]" />
                        <span>Back up now</span>
                      </button>
                    )}
                  </div>

                  {/* Auto-Mirror Backups to Local Folder */}
                  <div className="pt-2.5 border-t border-[#DDE2EA] dark:border-[#283347] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">
                          Auto-Mirror Backups to Local Folder
                        </div>
                        <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                          {dirPickerSupported
                            ? 'Writes rolling .folio backups automatically to a folder you pick on this device.'
                            : 'Automatic folder mirroring uses the File System Access API (Chrome / Edge). On Safari or Firefox, use “Back up now” to save a .folio copy anytime.'}
                        </p>
                      </div>
                      {dirPickerSupported && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (mirrorSettings.enabled) {
                              const next = saveAutoMirrorSettings({enabled: false});
                              setMirrorSettings(next);
                              onNotify('info', 'Folder auto-mirror paused');
                              return;
                            }
                            try {
                              const {settings} = await pickAutoMirrorFolder();
                              setMirrorSettings(settings);
                              onNotify(
                                'success',
                                `Auto-mirroring backups to "${settings.folderName}"`
                              );
                            } catch (err) {
                              if (
                                err instanceof Error &&
                                err.name !== 'AbortError'
                              ) {
                                onNotify('error', 'Could not choose folder', err.message);
                              }
                            }
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                            mirrorSettings.enabled
                              ? 'bg-emerald-600 text-white'
                              : 'border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                          }`}
                          aria-pressed={mirrorSettings.enabled}
                        >
                          {mirrorSettings.enabled ? 'Enabled' : 'Off'}
                        </button>
                      )}
                    </div>

                    {dirPickerSupported && mirrorSettings.folderName && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6578] dark:text-slate-400">
                        <span>
                          Folder: <span className="font-mono font-medium text-[#141B29] dark:text-slate-200">{mirrorSettings.folderName}</span>
                          {mirrorSettings.lastMirroredAt
                            ? ` · Last mirrored ${formatRelativeDateTime(mirrorSettings.lastMirroredAt)}`
                            : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const {settings} = await pickAutoMirrorFolder();
                                setMirrorSettings(settings);
                                onNotify('success', `Switched backup folder to "${settings.folderName}"`);
                              } catch {
                                // cancelled
                              }
                            }}
                            className="underline hover:text-[#D93025] cursor-pointer"
                          >
                            Change folder
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await clearMirrorDirectoryHandle();
                              setMirrorSettings(
                                saveAutoMirrorSettings({enabled: false, folderName: null})
                              );
                              onNotify('info', 'Unlinked backup folder');
                            }}
                            className="underline hover:text-[#DC2626] cursor-pointer"
                          >
                            Unlink
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="text-[10.5px] text-amber-800 dark:text-amber-300/90">
                      Reminder: Clearing browser site data can wipe IndexedDB storage including the Safety Vault. Keep periodic .folio backups in a local folder.
                    </p>
                  </div>

                  {/* Delete Safety Vault (Privacy) */}
                  <div className="pt-2.5 border-t border-[#DDE2EA] dark:border-[#283347] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">Delete safety vault</div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Permanently removes all saved Safety Vault checkpoints on this device for privacy.
                      </p>
                    </div>
                    {confirmDeleteVault ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteVault(false)}
                          className="px-2.5 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteEntireSafetyVault();
                            setConfirmDeleteVault(false);
                            await refreshVault();
                            onSafetyVaultDeleted?.();
                            onNotify('info', 'Safety Vault deleted from this device');
                          }}
                          className="px-2.5 py-1 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteVault(true)}
                        disabled={safetyStats.totalCheckpoints === 0}
                        className="px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#DC2626] hover:text-[#DC2626] disabled:opacity-40 text-xs font-medium cursor-pointer shrink-0"
                      >
                        Delete safety vault
                      </button>
                    )}
                  </div>
                </div>

                <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <HardDrive className="w-4 h-4 text-[#5A6578] mt-0.5" />
                    <div>
                      <div className="text-xs font-semibold">Local IndexedDB Storage</div>
                      <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                        {stats
                          ? `${stats.fileCount} files (${formatBytes(stats.totalBytes)}) · ${stats.signatureCount} signatures · ${stats.studyNoteCount ?? 0} study notebooks · ${stats.historyCount} logs`
                          : 'Calculating...'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearVaultFiles();
                      await refreshVault();
                      onNotify('info', 'Local file library cleared');
                    }}
                    className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
                  >
                    Clear Library
                  </button>
                </div>

                <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">Install Offline PWA</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Install to Android home screen or desktop for standalone offline use.
                    </div>
                  </div>
                  <PWAInstallButton />
                </div>

                <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">Reset Preferences</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Clears theme, defaults, and saved reading positions.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onResetPreferences}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">Diagnostics · Page Renderer</div>
                      <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Automatic 1.5s blank-page watchdog &amp; per-tab document isolation.
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!activeTab || !onRerenderAllPages}
                        onClick={() => {
                          onRerenderAllPages?.();
                          onNotify('info', 'Re-rendering all visible pages');
                        }}
                        className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1 text-[11px] font-medium hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-40 cursor-pointer"
                      >
                        Re-render all pages
                      </button>
                      <button
                        type="button"
                        disabled={!activeTab || !onReloadActiveDocument}
                        onClick={async () => {
                          await onReloadActiveDocument?.();
                          onNotify('info', 'Reloading active PDF document');
                        }}
                        className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1 text-[11px] font-medium hover:border-[#D93025] hover:text-[#D93025] disabled:opacity-40 cursor-pointer"
                      >
                        Reload document
                      </button>
                      {diagnosticEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={() => renderDiagnostics.clear()}
                          className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2 py-1 text-[11px] text-[#5A6578] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                        >
                          Clear log
                        </button>
                      )}
                    </div>
                  </div>
                  {ctrlWCapabilityNotice && (
                    <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-[11px] text-[#5A6578] dark:text-slate-300">
                      <span className="font-semibold text-[#141B29] dark:text-slate-100">
                        Tab close shortcut (Ctrl+W):{' '}
                      </span>
                      {ctrlWCapabilityNotice}
                    </div>
                  )}
                  <div className="max-h-36 overflow-y-auto rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] p-2 font-mono text-[10px]">
                    {diagnosticEntries.length === 0 ? (
                      <div className="text-[#5A6578] dark:text-slate-400">
                        No render errors recorded in this session.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {diagnosticEntries.slice(0, 25).map((entry) => (
                          <div
                            key={entry.id}
                            className="flex flex-wrap gap-x-2 text-[#141B29] dark:text-slate-200 border-b border-[#DDE2EA]/60 dark:border-[#283347]/60 pb-1 last:border-b-0"
                          >
                            <span className="text-[#5A6578] dark:text-slate-400">
                              {new Date(entry.timestamp).toLocaleTimeString()}
                            </span>
                            <span className="font-semibold truncate max-w-[140px]">
                              {entry.tabName}
                            </span>
                            <span className="text-[#D93025]">p.{entry.pageNumber}</span>
                            <span className="text-[#5A6578] dark:text-slate-300">
                              {entry.reason}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">About FolioForge</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      100% local, offline-first, open-source PDF &amp; study workspace.
                    </div>
                  </div>
                  <span
                    data-testid="folioforge-version-badge"
                    className="px-2.5 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] font-mono text-xs font-semibold text-[#141B29] dark:text-slate-100 shrink-0"
                  >
                    FolioForge v1.0
                  </span>
                </div>
              </div>
            </>
          )}

          {section === 'status' && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    className="text-base font-semibold mb-1"
                    style={{fontFamily: 'var(--font-display)'}}
                  >
                    FolioForge v1.0 · Scope &amp; Licenses
                  </h2>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    100% static ₹0 PWA · Zero external CDNs · Runtime WEBP encoding:{' '}
                    <span className="font-mono font-medium text-[#141B29] dark:text-slate-200">
                      {webpOk ? 'Supported' : 'Hidden (unsupported in this browser)'}
                    </span>
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-[#D93025]/10 text-[#D93025] font-mono text-xs font-semibold shrink-0">
                  v1.0.0
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                  <div className="px-3 py-2 font-semibold bg-[#F7F8FA] dark:bg-[#0F141E]">
                    Active Capabilities (Phases 1–4 Complete)
                  </div>
                  <div className="px-3 py-2 space-y-1 text-[#5A6578] dark:text-slate-300">
                    <p>• P1: Multi-tab PDF Reader, Page Organizer (Merge/Split/Reorder/Rotate/Resize), Image Studio (real 24-bit BMP &amp; verified WEBP), Offline PWA</p>
                    <p>• P2: Annotations (Highlight, Underline, Strikethrough, Area, Shapes, Ink, Text, Notes, Stamps, Undo/Redo, Real PDF Baking), Edit &amp; Fill &amp; Sign (Watermarks, Page Numbers, Headers/Footers, Signatures, AcroForm Fill &amp; Flatten), IndexedDB File Library</p>
                    <p>• P3: Self-hosted Offline OCR (English + Hindi Devanagari, bundled WASM &amp; models, Searchable PDF with embedded Noto Sans Devanagari), Document Scanner (Camera/Photo, 4-Corner 3×3 Homography, Magic Color / Grayscale / Adaptive B&amp;W)</p>
                    <p>• P4: Real AES-256 Encryption &amp; Authorized Unlock, Content-Destructive Fresh-PDF Metadata-Stripped Redaction, Selectable-Text-First Compress &amp; Grayscale (with pre-raster warnings), PDF Compare (Text + Visual Diff), Lenient Repair, Embedded JPEG Extraction, and Bidirectional PDF ↔ Office/Docs Conversion</p>
                    <p>• Study Suite: View-Only Indian School Copy Notebook Theme (Ruled/Grid/Plain, dark-mode readable) and Cornell / Q&amp;A / Outline / Two-Column / Blank Study Notes with Page Links, Revision Mode, Self-Hosted Handwriting Font (Kalam), Offline Autosave, Search, PDF/Markdown Export &amp; JSON Backup/Restore</p>
                  </div>
                </div>

                <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                  <div className="px-3 py-2 font-semibold bg-[#F7F8FA] dark:bg-[#0F141E]">
                    Intentionally Omitted (₹0 / Local-Only Rules)
                  </div>
                  <div className="px-3 py-2 space-y-1 text-[#5A6578] dark:text-slate-300">
                    <p>• Cloud AI Assistant (excluded from P1–P4 to guarantee ₹0 cost and zero cloud uploads)</p>
                    <p>• Legacy binary .doc / .ppt OLE2 formats (save as .docx / .pptx first)</p>
                    <p>• Trusted-CA X.509 cryptographic certificates &amp; password cracking</p>
                  </div>
                </div>

                <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                  <div className="px-3 py-2 font-semibold bg-[#F7F8FA] dark:bg-[#0F141E]">
                    Open-Source Libraries &amp; Licenses (₹0 Verified)
                  </div>
                  <div className="px-3 py-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px] text-[#5A6578] dark:text-slate-300">
                    <span>pdfjs-dist · Apache-2.0</span>
                    <span>@cantoo/pdf-lib · MIT</span>
                    <span>tesseract.js + core · Apache-2.0</span>
                    <span>@tesseract.js-data/eng+hin · Apache-2.0</span>
                    <span>fontkit · MIT</span>
                    <span>Noto Sans Devanagari · OFL-1.1</span>
                    <span>@fontsource/kalam · OFL-1.1</span>
                    <span>docx · MIT</span>
                    <span>xlsx (SheetJS CE) · Apache-2.0</span>
                    <span>pptxgenjs · MIT</span>
                    <span>mammoth · BSD-2-Clause</span>
                    <span>marked · MIT</span>
                    <span>diff · BSD-3-Clause</span>
                    <span>idb · ISC</span>
                    <span>jszip · MIT</span>
                    <span>vite-plugin-pwa · MIT</span>
                    <span>@fontsource/* · OFL-1.1 / MIT</span>
                    <span>react / tailwindcss · MIT</span>
                    <span>lucide-react · ISC</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="flex-1 cursor-default"
        aria-label="Dismiss Files Menu"
      />
    </div>
  );
};
