import {resetAllFloatingPanelPositions} from './FloatingPanel';
import {
  FoldersFirstExplorer,
  type ConfirmDeleteFolderState,
} from './FoldersFirstExplorer';
import {
  BookOpen,
  BookPlus,
  Check,
  Clock,
  Download,
  FileCheck2,
  FilePlus,
  FileText,
  FolderArchive,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Keyboard,
  Layers,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Shield,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  WifiOff,
  X,
  Zap,
  Sparkles,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import {useLicense} from '../context/LicenseContext';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  loadHighlighterSettings,
  resetToolbarDotsToDefaults,
  setToolbarDotCount,
  type HighlighterPaletteSettings,
  type ToolbarDotCount,
} from '../engines/highlighterPaletteEngine';
import {bundleFilesAsZip, detectWebpEncodeSupport} from '../engines/imageEngine';
import {
  countShortcutCustomizations,
  SHORTCUT_PRESETS,
} from '../engines/shortcutsEngine';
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
  getVaultStorageStats,
  listFolders,
  listHistory,
  listVaultFiles,
  moveVaultFiles,
  registerPdfInVault,
  renameFolder,
  renameVaultFile,
  reorderFolders,
  saveVaultFile,
  toggleFavoriteVaultFile,
} from '../engines/vaultDb';
import {computePdfSha256} from '../engines/workingCopyDb';
import {
  formatRelativeDateTime,
  type RecentDocumentRecord,
} from '../engines/sessionRestoreEngine';
import {
  formatShortFileName,
  groupNearDuplicateItems,
  reconcileRecentDocumentsList,
} from '../engines/fileDisplayEngine';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {
  getBundledFontLicencesReport,
  resolveFontSpec,
} from '../engines/handwritingFontsEngine';
import type {
  AppPreferences,
  DocumentTab,
  HistoryEntry,
  NotebookFontFamily,
  NotebookPaperStyle,
  PageSizeKey,
  PinchZoomTarget,
  ReadingWidthMode,
  SelectionMode,
  StudyNoteFont,
  StudyNoteTemplate,
  StudyNotebook,
  ThemeMode,
  VaultFile,
  VaultFolder,
} from '../types/document';
import {downloadBlob, formatBytes} from '../utils/download';
import {NotebooksShelf} from './NotebooksShelf';
import {WorkbookFolderModal} from './WorkbookFolderModal';
import {
  createWorkbookPdfFolder,
  exportVaultFolderAsZip,
  importWorkbookZipToFolder,
} from '../engines/workbookPdfFolderEngine';
import {PWAInstallButton} from './PWAInstallButton';
import {FontPicker} from './FontPicker';
import {FavoriteFontsSection} from './FavoriteFontsSection';
import {HandwritingSettingsPanel} from './HandwritingSettingsPanel';
import {ImportedFontsManager} from './ImportedFontsManager';
import {LaptopFontFolderGuide} from './LaptopFontFolderGuide';
import {subscribeCustomFonts} from '../engines/customFontsDb';
import {DEFAULT_HANDWRITING_SETTINGS} from '../utils/storage';
import {
  renderDiagnostics,
  type RenderDiagnosticEntry,
} from '../engines/pdfTabDocumentManager';
import {
  getDictionaryPackStatuses,
  installDictionaryPack,
  removeDictionaryPack,
  type DictionaryPackId,
  type DictionaryPackStatus,
} from '../engines/dictionaryEngine';
import {
  checkForAppUpdate,
  forceRefreshKeepData,
  formatUpdateStatusLine,
  getAppUpdateState,
  subscribeAppUpdateState,
  type AppUpdateState,
} from '../engines/appUpdateEngine';
import {requestPersistentStorage} from '../engines/workingCopyDb';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';

interface FilesDrawerProps {
  open: boolean;
  onClose: () => void;
  activeTab: DocumentTab | null;
  preferences: AppPreferences;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onResetPreferences: () => void;
  onOpenPdfFiles: (files: FileList | File[] | null) => Promise<void>;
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
  onVaultFilesDeleted?: (deletedFiles: VaultFile[]) => Promise<void> | void;
  onBackupSafetyVaultNow?: () => Promise<void>;
  onSafetyVaultDeleted?: () => void;
  onRerenderAllPages?: () => void;
  onReloadActiveDocument?: () => Promise<void> | void;
  ctrlWCapabilityNotice?: string;
  onOpenDictionarySources?: () => void;
  onOpenWriteBox?: () => void;
  onOpenShortcuts?: () => void;
  onOpenUserGuide?: () => void;
  notebooks?: StudyNotebook[];
  activeNotebookId?: string | null;
  onSelectNotebook?: (id: string) => void;
  onCreateNotebook?: (template?: StudyNoteTemplate) => void;
  onDeleteNotebook?: (id: string) => void;
  onImportNotebooks?: (
    notebooks: StudyNotebook[],
    mode: 'merge' | 'copy'
  ) => Promise<void> | void;
  /** Optional one-shot request to jump directly to a drawer section & scroll to an element ID */
  initialSectionRequest?: {
    nonce: number;
    section: DrawerSection;
    scrollToId?: string;
  } | null;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export type DrawerSection = 'library' | 'notebooks' | 'recent' | 'documents' | 'history' | 'settings' | 'status';

function formatAppBuildDate(): string {
  try {
    const raw =
      typeof __APP_BUILD_DATE__ !== 'undefined' ? __APP_BUILD_DATE__ : '';
    const d = raw ? new Date(raw) : new Date();
    if (Number.isNaN(d.getTime())) return '20 Dec 2026';
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '20 Dec 2026';
  }
}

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
  onVaultFilesDeleted,
  onBackupSafetyVaultNow,
  onSafetyVaultDeleted,
  onRerenderAllPages,
  onReloadActiveDocument,
  ctrlWCapabilityNotice,
  onOpenDictionarySources,
  onOpenWriteBox,
  onOpenShortcuts,
  onOpenUserGuide,
  notebooks = [],
  activeNotebookId = null,
  onSelectNotebook,
  onCreateNotebook,
  onDeleteNotebook,
  onImportNotebooks,
  initialSectionRequest,
  onNotify,
}) => {
  const {
    isPro,
    isDevBypass,
    licenseInfo,
    openUpgradeModal,
    openPrivacyModal,
    devSetTier,
  } = useLicense();
  const [diagnosticEntries, setDiagnosticEntries] = useState<RenderDiagnosticEntry[]>(
    () => renderDiagnostics.getEntries()
  );
  useEffect(() => {
    setDiagnosticEntries(renderDiagnostics.getEntries());
    return renderDiagnostics.subscribe(() => {
      setDiagnosticEntries(renderDiagnostics.getEntries());
    });
  }, [open]);
  const [section, setSection] = useState<DrawerSection>('library');
  useEffect(() => {
    if (!open || !initialSectionRequest) return;
    setSection(initialSectionRequest.section);
    if (initialSectionRequest.scrollToId) {
      const targetId = initialSectionRequest.scrollToId;
      const t = window.setTimeout(() => {
        const el = document.getElementById(targetId);
        el?.scrollIntoView({behavior: 'smooth', block: 'start'});
      }, 160);
      return () => window.clearTimeout(t);
    }
  }, [open, initialSectionRequest]);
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

  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [workbookFolderModal, setWorkbookFolderModal] = useState<{
    open: boolean;
    mode: 'create' | 'import-zip';
  }>({open: false, mode: 'create'});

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
  const [confirmDeleteFolder, setConfirmDeleteFolder] =
    useState<ConfirmDeleteFolderState | null>(null);
  const [hlSettings, setHlSettings] = useState<HighlighterPaletteSettings>(() =>
    loadHighlighterSettings()
  );
  const [dictPacks, setDictPacks] = useState<DictionaryPackStatus[]>([]);
  const [dictBusyId, setDictBusyId] = useState<DictionaryPackId | null>(null);
  const [updateState, setUpdateState] = useState<AppUpdateState>(() =>
    getAppUpdateState()
  );
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [forceRefreshing, setForceRefreshing] = useState(false);
  const [customFontsTick, setCustomFontsTick] = useState(0);
  const vaultRefreshSeqRef = useRef(0);
  const drawerPresence = useAnimatedPresence(open, {
    exitDurationMs: 165,
    enterDurationMs: 220,
  });

  useEffect(() => {
    const unsubUpdate = subscribeAppUpdateState(setUpdateState);
    const unsubCustom = subscribeCustomFonts(() =>
      setCustomFontsTick((v) => v + 1)
    );
    return () => {
      unsubUpdate();
      unsubCustom();
    };
  }, []);

  useEffect(() => {
    if (!open || section !== 'status') return;
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persisted === 'function'
    ) {
      void navigator.storage
        .persisted()
        .then(setStoragePersisted)
        .catch(() => setStoragePersisted(null));
    }
  }, [open, section]);

  useEffect(() => {
    if (!open || section !== 'settings') return;
    void getDictionaryPackStatuses().then(setDictPacks).catch(() => {});
  }, [open, section]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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

  const onVaultChangedRef = useRef(onVaultChanged);
  onVaultChangedRef.current = onVaultChanged;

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
      onVaultChangedRef.current?.();
    } catch {
      // ignore if IndexedDB is restricted
    }
  }, []);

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
      if (!initialSectionRequest) {
        setSection('library');
      }
      void refreshVault();
    }
  }, [open, refreshVault, initialSectionRequest]);

  const explorerItems = useMemo(
    () =>
      files.map((f) => ({
        ...f,
        sizeBytes: f.size,
      })),
    [files]
  );

  const groupedLibraryCount = useMemo(
    () => groupNearDuplicateItems(explorerItems).length,
    [explorerItems]
  );

  const reconciledRecents = useMemo(
    () => reconcileRecentDocumentsList(recentDocs, files),
    [recentDocs, files]
  );

  const recentItemIds = useMemo(() => {
    const hashSet = new Set(reconciledRecents.map((r) => r.contentHash));
    const idSet = new Set(
      reconciledRecents
        .map((r) => r.vaultFileId)
        .filter((id): id is string => Boolean(id))
    );
    return files
      .filter((f) => idSet.has(f.id) || (f.contentHash && hashSet.has(f.contentHash)))
      .map((f) => f.id);
  }, [reconciledRecents, files]);

  const folderNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const fl of folders) m.set(fl.id, fl.name);
    return m;
  }, [folders]);

  const recentFolderByDoc = useMemo(() => {
    const byId = new Map(files.map((f) => [f.id, f]));
    const byHash = new Map<string, (typeof files)[number]>();
    for (const f of files) {
      if (f.contentHash && !byHash.has(f.contentHash)) byHash.set(f.contentHash, f);
    }
    return (doc: RecentDocumentRecord): string => {
      const match =
        (doc.vaultFileId ? byId.get(doc.vaultFileId) : undefined) ??
        byHash.get(doc.contentHash);
      if (!match?.folderId) return 'Not in a folder';
      return folderNameById.get(match.folderId) ?? 'Not in a folder';
    };
  }, [files, folderNameById]);

  const duplicateRecentNameCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of reconciledRecents) {
      const k = formatShortFileName(doc.name).toLowerCase();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return counts;
  }, [reconciledRecents]);

  if (!drawerPresence.isMounted) return null;

  const handleImportToVault = async (fileList: FileList | File[] | null) => {
    const picked = fileList ? Array.from(fileList) : [];
    if (picked.length === 0) return;
    let added = 0;
    for (const file of picked) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
        const ext = extMatch ? extMatch[1].toLowerCase() : 'bin';
        if (ext === 'pdf' && !validatePdfBytes(bytes).valid) {
          onNotify('error', `Skipped "${file.name}"`, 'File does not have a valid %PDF- header.');
          continue;
        }
        const targetFolderId = activeFolderId;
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
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        onNotify('error', `Could not import "${file.name}"`, msg);
      }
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
    const idSet = new Set(selectedIds);
    const deletedFiles = files.filter((f) => idSet.has(f.id));
    await deleteVaultFiles(selectedIds);
    await onVaultFilesDeleted?.(deletedFiles);
    setSelectedIds([]);
    await refreshVault();
    onNotify('info', `Removed ${deletedFiles.length} file${deletedFiles.length === 1 ? '' : 's'} from library`);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/45 ${
        drawerPresence.isExiting ? 'ff-modal-backdrop-exit' : 'ff-modal-backdrop-enter'
      }`}
    >
      <div
        onAnimationEnd={drawerPresence.handleAnimationEnd}
        className={`w-full max-w-4xl bg-white dark:bg-[#18202F] border-r border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col sm:flex-row h-full overflow-hidden ${
          drawerPresence.isExiting ? 'ff-drawer-left-exit' : 'ff-drawer-left-enter'
        }`}
      >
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
                  {id: 'library', label: `File Library (${groupedLibraryCount})`},
                  {id: 'notebooks', label: `Notebooks & Bundles (${notebooks.length})`},
                  {id: 'recent', label: `Recent (${reconciledRecents.length})`},
                  {id: 'documents', label: 'Quick Actions'},
                  {id: 'history', label: `History (${history.length})`},
                  {id: 'settings', label: 'Settings'},
                  {id: 'status', label: 'About'},
                ] as {id: DrawerSection; label: string}[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`text-left px-3 py-2 rounded text-xs font-medium ff-nav-item ff-focus-ring cursor-pointer whitespace-nowrap ${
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
              FolioForge v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}
            </div>
          </div>
        </nav>

        {/* Right Backstage Workspace */}
        <div
          key={section}
          className="flex-1 overflow-y-auto p-6 space-y-5 text-[#141B29] dark:text-slate-100 ff-view-fade"
        >
          {section === 'notebooks' && (
            <div className="space-y-4">
              <div>
                <h2
                  className="text-base font-semibold"
                  style={{fontFamily: 'var(--font-display)'}}
                >
                  Notebooks &amp; Workbook Bundles
                </h2>
                <p className="text-xs text-[#5A6578] dark:text-slate-400">
                  Open, create, import, or export individual notebooks and multi-subject workbook packs from any screen.
                </p>
              </div>
              {onSelectNotebook && onCreateNotebook && onDeleteNotebook && onImportNotebooks ? (
                <NotebooksShelf
                  notebooks={notebooks}
                  activeNotebookId={activeNotebookId}
                  folders={folders}
                  onSelectNotebook={(id) => {
                    onSelectNotebook(id);
                    onClose();
                  }}
                  onCreateNotebook={(tpl) => {
                    onCreateNotebook(tpl);
                    onClose();
                  }}
                  onDeleteNotebook={onDeleteNotebook}
                  onImportNotebooks={onImportNotebooks}
                  onWorkbookFolderChanged={async (folder) => {
                    await refreshVault();
                    setActiveFolderId(folder.id);
                    setSection('library');
                    await onVaultChanged?.();
                  }}
                  onNotify={onNotify}
                />
              ) : (
                <div className="rounded-xl border border-dashed border-[#CBD2DD] dark:border-[#283347] p-8 text-center text-xs text-[#5A6578] dark:text-slate-400">
                  Notebooks are unavailable right now.
                </div>
              )}
            </div>
          )}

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
                        const picked = e.target.files ? Array.from(e.target.files) : [];
                        e.target.value = '';
                        if (picked.length > 0) {
                          void onOpenPdfFiles(picked).then(() => onClose());
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {reconciledRecents.length === 0 ? (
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
                  {reconciledRecents.map((doc) => (
                    <div
                      key={doc.contentHash}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#F7F8FA] dark:hover:bg-[#1B2435] transition-colors"
                    >
                      <button
                        type="button"
                        title={doc.name}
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
                            <span
                              className="text-xs font-semibold truncate text-[#141B29] dark:text-slate-100"
                              title={doc.name}
                            >
                              {formatShortFileName(doc.name)}
                            </span>
                            {doc.isNotebookPdf && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                                Notebook
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5A6578] dark:text-slate-400">
                            <span className="font-mono tabular-nums font-medium text-[#141B29] dark:text-slate-200">
                              Page {Math.max(1, doc.lastPage)} of {Math.max(1, doc.numPages)}
                            </span>
                            <span>·</span>
                            <span>
                              {(duplicateRecentNameCounts.get(
                                formatShortFileName(doc.name).toLowerCase()
                              ) ?? 0) > 1
                                ? `${new Date(doc.lastModifiedAt).toLocaleDateString()} ${new Date(
                                    doc.lastModifiedAt
                                  ).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`
                                : `Opened ${formatRelativeDateTime(doc.lastOpenedAt)}`}
                            </span>
                            {(duplicateRecentNameCounts.get(
                              formatShortFileName(doc.name).toLowerCase()
                            ) ?? 0) > 1 && (
                              <>
                                <span>·</span>
                                <span className="px-1.5 py-0.2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-[10px] text-[#141B29] dark:text-slate-200">
                                  {recentFolderByDoc(doc)}
                                </span>
                              </>
                            )}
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
                    IndexedDB offline storage · Folders first, unfiled under Not in a folder · {files.length} files ·{' '}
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
                  <button
                    type="button"
                    onClick={() =>
                      setWorkbookFolderModal({open: true, mode: 'create'})
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#0F766E]/45 bg-[#0F766E]/[0.07] hover:bg-[#0F766E]/[0.14] px-3 py-1.5 text-xs font-semibold text-[#0F766E] dark:text-teal-300 cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>+ Workbook Folder</span>
                  </button>
                  {activeFolderId && (() => {
                    const activeFolder = folders.find((f) => f.id === activeFolderId);
                    if (!activeFolder) return null;
                    return (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const {blob, fileName, fileCount} =
                              await exportVaultFolderAsZip(activeFolder, folders, files);
                            downloadBlob(blob, fileName);
                            onNotify(
                              'success',
                              `Exported "${activeFolder.name}"`,
                              `${fileCount} PDF${fileCount === 1 ? '' : 's'} packed into ${fileName}.`
                            );
                          } catch (err) {
                            onNotify(
                              'info',
                              'Nothing to export',
                              err instanceof Error ? err.message : String(err)
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#0F766E] px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                        <span>Export folder (.zip)</span>
                      </button>
                    );
                  })()}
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
                        const picked = e.target.files ? Array.from(e.target.files) : [];
                        e.target.value = '';
                        if (picked.length > 0) void handleImportToVault(picked);
                      }}
                    />
                  </label>
                </div>
              </div>

              {reconciledRecents.length > 0 && (
                <div className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111723] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Continue where you left off
                    </span>
                    <button
                      type="button"
                      onClick={() => setSection('recent')}
                      className="text-[11px] font-semibold text-[#D93025] hover:underline cursor-pointer"
                    >
                      See all recent ({reconciledRecents.length})
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {reconciledRecents.slice(0, 4).map((doc) => {
                      const pct = Math.max(
                        4,
                        Math.min(
                          100,
                          Math.round(
                            (Math.max(1, doc.lastPage) /
                              Math.max(1, doc.numPages)) *
                              100
                          )
                        )
                      );
                      return (
                        <button
                          key={doc.contentHash}
                          type="button"
                          title={doc.name}
                          onClick={() => {
                            if (!onReopenRecentDoc) return;
                            void onReopenRecentDoc(doc).then(() => onClose());
                          }}
                          className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025] p-2 text-left transition-colors cursor-pointer space-y-1.5 min-w-0"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                            <span className="text-[11.5px] font-semibold truncate text-[#141B29] dark:text-slate-100">
                              {formatShortFileName(doc.name)}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                            Page {Math.max(1, doc.lastPage)} of {Math.max(1, doc.numPages)}
                          </div>
                          <div className="h-1 w-full rounded-full bg-[#E2E8F0] dark:bg-[#243044] overflow-hidden">
                            <div
                              className="h-full w-full bg-[#D93025] ff-progress-scale"
                              style={{'--ff-progress': Math.max(0, Math.min(1, pct / 100))} as React.CSSProperties}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <FoldersFirstExplorer
                items={explorerItems}
                folders={folders}
                recentItemIds={recentItemIds}
                activeFolderId={activeFolderId}
                onActiveFolderChange={setActiveFolderId}
                selectedIds={selectedIds}
                onSelectedIdsChange={setSelectedIds}
                newFolderOpen={newFolderOpen}
                onNewFolderOpenChange={setNewFolderOpen}
                confirmDeleteFolder={confirmDeleteFolder}
                onConfirmDeleteFolderChange={setConfirmDeleteFolder}
                showRename={true}
                showShare={true}
                showDelete={true}
                searchPlaceholder="Search library files across all folders..."
                emptyLabel="No files in this folder yet. Drag files here or use Move on any file."
                onOpenItem={(file) => {
                  if (file.extension === 'pdf') {
                    void onOpenVaultPdf(file.name, file.bytes, file.id).then(() =>
                      onClose()
                    );
                  } else {
                    void handleShareOrDownload(file);
                  }
                }}
                onMoveItems={async (ids, folderId) => {
                  const moved = await applyOptimisticMove(ids, folderId);
                  if (moved > 0) {
                    const dest =
                      folderId === null
                        ? 'Not in a folder'
                        : folders.find((f) => f.id === folderId)?.name ?? 'folder';
                    onNotify(
                      'success',
                      `Moved ${moved} file${moved === 1 ? '' : 's'} to ${dest}`
                    );
                  }
                }}
                onToggleFavorite={async (file) => {
                  await toggleFavoriteVaultFile(file.id);
                  await refreshVault();
                }}
                onRenameItem={async (file, nextName) => {
                  await renameVaultFile(file.id, nextName);
                  await refreshVault();
                }}
                onShareItem={(file) => handleShareOrDownload(file)}
                onDeleteItem={async (file) => {
                  await deleteVaultFiles([file.id]);
                  await onVaultFilesDeleted?.([file]);
                  await refreshVault();
                }}
                onCreateFolder={async (name, color, parentId) => {
                  const created = await createFolder(name, color, parentId);
                  await refreshVault();
                  setActiveFolderId(created.id);
                  onNotify('success', `Created folder "${created.name}"`);
                  return created;
                }}
                onRenameFolder={async (id, name, color) => {
                  await renameFolder(id, name, color);
                  await refreshVault();
                  onNotify('success', `Renamed folder to "${name}"`);
                }}
                onDeleteFolder={async (id, name) => {
                  await deleteFolder(id);
                  await refreshVault();
                  onNotify(
                    'info',
                    `Deleted folder "${name}"`,
                    'All files inside were safely preserved.'
                  );
                }}
                onReorderFolders={async (orderedIds) => {
                  await reorderFolders(orderedIds);
                  await refreshVault();
                }}
                renderBulkExtraActions={() => (
                  <>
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
                  </>
                )}
              />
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
                      const picked = e.target.files ? Array.from(e.target.files) : [];
                      e.target.value = '';
                      if (picked.length > 0) {
                        void onOpenPdfFiles(picked).then(() => onClose());
                      }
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
                {/* FolioForge Pro License Status Card */}
                <div
                  data-testid="settings-license-card"
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    isPro
                      ? 'border-emerald-300/70 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25'
                      : 'border-[#2997FF]/35 bg-[#F8FAFC] dark:bg-[#0F172A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isPro
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-[#2997FF]/15 text-[#2997FF]'
                        }`}
                      >
                        {isPro ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-1.5">
                          <span>FolioForge Pro</span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                              licenseInfo?.status === 'refunded'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : isPro
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {licenseInfo?.status === 'refunded'
                              ? 'Expired'
                              : isDevBypass && isPro
                                ? 'Dev Bypass'
                                : isPro
                                  ? 'Active'
                                  : 'Free Tier'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                          {licenseInfo?.status === 'refunded'
                            ? `License ended (${licenseInfo.keyDisplay}) — your files & notes stay safe.`
                            : isDevBypass && isPro
                              ? 'VITE_DEV_PRO bypass enabled locally'
                              : isPro && licenseInfo
                                ? `${licenseInfo.provider === 'gift' ? 'VIP Gift Key' : 'Gumroad'} · ${licenseInfo.keyDisplay}`
                                : 'Reader, annotations, Safety Vault & 6 starter templates stay free forever.'}
                        </p>
                      </div>
                    </div>
                  </div>
                  {isPro && licenseInfo?.email && (
                    <div className="text-[10.5px] text-[#475569] dark:text-slate-400">
                      Licensed to <span className="font-medium">{licenseInfo.email}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openUpgradeModal()}
                      className={`h-8 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isPro
                          ? 'border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-slate-800'
                          : 'bg-[#2997FF] hover:bg-[#1E88E5] text-white'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{isPro ? 'Manage License Key' : 'Unlock Pro / Enter Key'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={openPrivacyModal}
                      className="h-8 px-2.5 rounded-lg text-[11px] font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Privacy &amp; Terms
                    </button>
                    {onOpenUserGuide && (
                      <button
                        type="button"
                        onClick={() => onOpenUserGuide()}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#D93025]" />
                        <span>User Guide</span>
                      </button>
                    )}
                    {import.meta.env.DEV && devSetTier && (
                      <div
                        className="ml-auto inline-flex items-center gap-0.5 rounded-lg border border-dashed border-[#2997FF]/50 bg-[#2997FF]/[0.06] p-0.5"
                        title="Dev only: excluded from production builds"
                      >
                        <span className="px-1.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#2997FF]">
                          Dev
                        </span>
                        <button
                          type="button"
                          onClick={() => void devSetTier('free')}
                          className={`h-6 px-2 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors ${
                            !isPro
                              ? 'bg-[#0F172A] text-white'
                              : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                          }`}
                        >
                          Free
                        </button>
                        <button
                          type="button"
                          onClick={() => void devSetTier('pro')}
                          className={`h-6 px-2 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors ${
                            isPro
                              ? 'bg-[#2997FF] text-white'
                              : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                          }`}
                        >
                          Pro
                        </button>
                      </div>
                    )}
                  </div>
                </div>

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

                {/* Personalization: Accent Color, UI Scale, Motion & Notifications */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 space-y-3 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[#D93025]" />
                    <span>Personalization &amp; Interface</span>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400 mb-1.5">
                      Accent color
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {(
                        [
                          {id: 'red', label: 'Red', hex: '#D93025'},
                          {id: 'blue', label: 'Blue', hex: '#2563EB'},
                          {id: 'emerald', label: 'Green', hex: '#059669'},
                          {id: 'violet', label: 'Violet', hex: '#7C3AED'},
                          {id: 'amber', label: 'Amber', hex: '#D97706'},
                          {id: 'slate', label: 'Slate', hex: '#334155'},
                        ] as Array<{
                          id: NonNullable<AppPreferences['accentColor']>;
                          label: string;
                          hex: string;
                        }>
                      ).map((sw) => {
                        const active = (preferences.accentColor ?? 'red') === sw.id;
                        return (
                          <button
                            key={sw.id}
                            type="button"
                            onClick={() => onUpdatePreferences({accentColor: sw.id})}
                            aria-pressed={active}
                            data-accent-choice={sw.id}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                              active
                                ? 'border-[#141B29] dark:border-white bg-white dark:bg-[#18202F] font-semibold'
                                : 'border-[#DDE2EA] dark:border-[#283347] bg-white/70 dark:bg-[#151C28] hover:border-[#94A3B8]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                              style={{backgroundColor: sw.hex}}
                            />
                            <span>{sw.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400 mb-1.5">
                        Interface text size
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {([0.9, 1, 1.1, 1.2] as const).map((sc) => {
                          const active = (preferences.uiScale ?? 1) === sc;
                          return (
                            <button
                              key={sc}
                              type="button"
                              onClick={() => onUpdatePreferences({uiScale: sc})}
                              className={`py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                active
                                  ? 'bg-[#D93025] border-[#D93025] text-white'
                                  : 'bg-white dark:bg-[#18202F] border-[#DDE2EA] dark:border-[#283347] hover:border-[#94A3B8]'
                              }`}
                            >
                              {Math.round(sc * 100)}%
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400 mb-1.5">
                        Notification pop-up duration
                      </div>
                      <select
                        aria-label="Notification pop-up duration"
                        value={preferences.toastDurationMs ?? 4200}
                        onChange={(e) =>
                          onUpdatePreferences({
                            toastDurationMs: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        <option value={2000}>Short (2 seconds)</option>
                        <option value={4200}>Normal (4 seconds)</option>
                        <option value={7000}>Long (7 seconds)</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#DDE2EA] dark:border-[#283347] space-y-2">
                    <label className="flex items-center justify-between gap-2 text-xs text-[#141B29] dark:text-slate-200 cursor-pointer">
                      <span>Reduce animations &amp; transitions (accessibility)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(preferences.reducedMotion)}
                        onChange={(e) =>
                          onUpdatePreferences({reducedMotion: e.target.checked})
                        }
                        className="h-4 w-4 accent-[#D93025] cursor-pointer shrink-0"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#141B29] dark:text-slate-200 cursor-pointer">
                      <span>Confirm before closing a tab with unsaved changes</span>
                      <input
                        type="checkbox"
                        checked={Boolean(preferences.confirmBeforeCloseUnsaved)}
                        onChange={(e) =>
                          onUpdatePreferences({
                            confirmBeforeCloseUnsaved: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#D93025] cursor-pointer shrink-0"
                      />
                    </label>
                  </div>
                </div>

                {/* Keyboard Shortcuts Customization Card */}
                <div
                  id="settings-shortcuts-card"
                  className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <Keyboard className="w-3.5 h-3.5 text-[#D93025]" />
                      <span>Keyboard Shortcuts</span>
                    </div>
                    <p className="text-[11px] text-[#5A6578] dark:text-slate-400 mt-0.5">
                      Preset:{' '}
                      <span className="font-semibold text-[#141B29] dark:text-slate-200">
                        {SHORTCUT_PRESETS[preferences.shortcutPreset ?? 'default'].label}
                      </span>
                      {' · '}
                      {(() => {
                        const c = countShortcutCustomizations(
                          preferences.customShortcuts,
                          preferences.disabledShortcuts
                        );
                        return c > 0
                          ? `${c} custom change${c === 1 ? '' : 's'}`
                          : 'All defaults active';
                      })()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onOpenUserGuide && (
                      <button
                        type="button"
                        data-testid="open-user-guide-from-settings"
                        onClick={() => onOpenUserGuide()}
                        className="px-3 py-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] hover:border-[#D93025] text-[#141B29] dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#D93025]" />
                        <span>User Guide</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="open-shortcuts-from-settings"
                      onClick={() => onOpenShortcuts?.()}
                      className="px-3 py-1.5 rounded-md bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Keyboard className="w-3.5 h-3.5" />
                      <span>Customize Shortcuts</span>
                    </button>
                  </div>
                </div>

                {/* Workflow Defaults (View, Zoom, Tool & Startup) */}
                <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 space-y-3 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#D93025]" />
                    <span>Document &amp; Startup Defaults</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                        Default page layout
                      </span>
                      <select
                        value={preferences.defaultViewMode ?? 'continuous'}
                        onChange={(e) =>
                          onUpdatePreferences({
                            defaultViewMode: e.target.value as AppPreferences['defaultViewMode'],
                          })
                        }
                        className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        <option value="continuous">Continuous scroll</option>
                        <option value="single">Single page</option>
                        <option value="double">Double-page spread</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                        Default zoom
                      </span>
                      <select
                        value={preferences.defaultZoomPreset ?? 'fit-width'}
                        onChange={(e) =>
                          onUpdatePreferences({
                            defaultZoomPreset: e.target.value as AppPreferences['defaultZoomPreset'],
                          })
                        }
                        className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        <option value="fit-width">Fit Width</option>
                        <option value="fit-page">Fit Page</option>
                        <option value="100">100%</option>
                        <option value="125">125%</option>
                        <option value="150">150%</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                        Default tool when opening a file
                      </span>
                      <select
                        value={preferences.defaultToolOnOpen ?? 'select'}
                        onChange={(e) =>
                          onUpdatePreferences({
                            defaultToolOnOpen: e.target.value as AppPreferences['defaultToolOnOpen'],
                          })
                        }
                        className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        <option value="select">Select / Pointer</option>
                        <option value="highlight">Highlighter</option>
                        <option value="text">Add / Edit Text</option>
                        <option value="stylus">Stylus &amp; Pen</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                        When app opens
                      </span>
                      <select
                        value={preferences.startupBehavior ?? 'restore'}
                        onChange={(e) =>
                          onUpdatePreferences({
                            startupBehavior: e.target.value as AppPreferences['startupBehavior'],
                          })
                        }
                        className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-2.5 py-1.5 text-xs cursor-pointer"
                      >
                        <option value="restore">Reopen last session</option>
                        <option value="start-screen">Show Start screen</option>
                      </select>
                    </label>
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

                  {/* Settings → Fonts (App-wide default font & size) */}
                  <div
                    id="settings-fonts-section"
                    data-settings-fonts="true"
                    className="pt-2 border-t border-[#DDE2EA] dark:border-[#283347] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                        Fonts — App-wide default font &amp; size
                      </span>
                      <span
                        className="text-[11.5px] font-semibold text-[#141B29] dark:text-slate-100"
                        data-custom-fonts-tick={customFontsTick}
                        style={{
                          fontFamily: resolveFontSpec(
                            preferences.defaultWritingFont ?? 'kalam'
                          ).cssFamily,
                        }}
                      >
                        {
                          resolveFontSpec(preferences.defaultWritingFont ?? 'kalam')
                            .shortLabel
                        }{' '}
                        · {preferences.defaultFontSizePx ?? 14}px
                      </span>
                    </div>
                    <FontPicker
                      mode="inline"
                      title="Default Font & Size"
                      contextLabel="Applies to new pages, text boxes & templates"
                      value={{
                        fontFamily: preferences.defaultWritingFont ?? 'kalam',
                        fontSizePx: preferences.defaultFontSizePx ?? 14,
                      }}
                      showStyleControls={false}
                      showSizeControl={true}
                      showColorControl={false}
                      compact={true}
                      onChange={(patch) => {
                        const updates: Partial<AppPreferences> = {};
                        if (patch.fontFamily) {
                          updates.defaultWritingFont =
                            patch.fontFamily as NotebookFontFamily;
                        }
                        if (patch.fontSizePx !== undefined) {
                          updates.defaultFontSizePx = Math.max(
                            8,
                            Math.min(72, Math.round(patch.fontSizePx))
                          );
                        }
                        if (Object.keys(updates).length > 0) {
                          onUpdatePreferences(updates);
                        }
                      }}
                      onSetDefault={(val) => {
                        onUpdatePreferences({
                          defaultWritingFont:
                            val.fontFamily as NotebookFontFamily,
                          defaultFontSizePx: Math.max(
                            8,
                            Math.min(72, Math.round(val.fontSizePx))
                          ),
                        });
                      }}
                    />
                    <FavoriteFontsSection
                      activeDefaultFont={preferences.defaultWritingFont ?? 'kalam'}
                      onUseAsDefault={(fontFamily) => {
                        onUpdatePreferences({defaultWritingFont: fontFamily});
                      }}
                    />
                    <ImportedFontsManager
                      activeDefaultFont={preferences.defaultWritingFont ?? 'kalam'}
                      onUseAsDefault={(fontFamily) => {
                        onUpdatePreferences({defaultWritingFont: fontFamily});
                      }}
                    />
                    <LaptopFontFolderGuide />
                    <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                      Used across new text boxes, notebook pages, and templates before per-template style overrides.
                    </p>
                  </div>

                  {/* Settings → Handwriting (Ink to text, engines, offline packs, test pad) */}
                  <HandwritingSettingsPanel
                    settings={
                      preferences.handwritingSettings ??
                      DEFAULT_HANDWRITING_SETTINGS
                    }
                    onUpdateSettings={(patch) => {
                      const prev =
                        preferences.handwritingSettings ??
                        DEFAULT_HANDWRITING_SETTINGS;
                      onUpdatePreferences({
                        handwritingSettings: {...prev, ...patch},
                      });
                    }}
                    onOpenWriteBox={onOpenWriteBox}
                  />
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

                  {/* Template Field Spell-Check (OFF by default to prevent red squiggles overlapping ruled lines) */}
                  <div className="pt-3 mt-3 border-t border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        Template field spell-check underlines
                      </div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Off by default so browser red wavy lines never overlap notebook or template rules.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-template-spellcheck"
                      onClick={() =>
                        onUpdatePreferences({
                          templateSpellcheck: !preferences.templateSpellcheck,
                        })
                      }
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        preferences.templateSpellcheck
                          ? 'bg-[#D93025] text-white'
                          : 'border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                      }`}
                      aria-pressed={Boolean(preferences.templateSpellcheck)}
                    >
                      {preferences.templateSpellcheck ? 'Enabled' : 'Off'}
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

                {/* Reading Width & Pinch-Zoom Target */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723] space-y-2">
                    <div>
                      <div className="text-xs font-semibold">Reading width</div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Caps Fit Width so lines stay easy to scan on wide monitors.
                      </p>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="Reading width"
                      className="grid grid-cols-3 gap-1.5"
                    >
                      {(
                        [
                          {id: 'narrow', label: 'Narrow', sub: '760px'},
                          {id: 'comfortable', label: 'Comfortable', sub: '900px'},
                          {id: 'wide', label: 'Wide', sub: '1000px'},
                        ] as Array<{id: ReadingWidthMode; label: string; sub: string}>
                      ).map((opt) => {
                        const active =
                          (preferences.readingWidth ?? 'comfortable') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() =>
                              onUpdatePreferences({readingWidth: opt.id})
                            }
                            className={`rounded-md border px-2 py-1.5 text-center transition-colors cursor-pointer ${
                              active
                                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                                : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                            }`}
                          >
                            <div className="text-[11px]">{opt.label}</div>
                            <div className="text-[9.5px] font-mono opacity-75">
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3.5 bg-[#F8FAFC] dark:bg-[#111723] space-y-2">
                    <div>
                      <div className="text-xs font-semibold">Pinch zooms</div>
                      <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Choose whether touchpad/touchscreen pinch zooms only the PDF page or the whole app.
                      </p>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="Pinch zooms"
                      className="grid grid-cols-2 gap-1.5"
                    >
                      {(
                        [
                          {
                            id: 'page',
                            label: 'Page only',
                            sub: 'Bars stay fixed (25–400%)',
                          },
                          {
                            id: 'app',
                            label: 'Whole app',
                            sub: 'Browser default zoom',
                          },
                        ] as Array<{id: PinchZoomTarget; label: string; sub: string}>
                      ).map((opt) => {
                        const active =
                          (preferences.pinchZoomTarget ?? 'page') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() =>
                              onUpdatePreferences({pinchZoomTarget: opt.id})
                            }
                            className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                                : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                            }`}
                          >
                            <div className="text-[11px]">{opt.label}</div>
                            <div className="text-[9.5px] opacity-75">
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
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
                      const prevFiles = files.slice();
                      await clearVaultFiles();
                      await onVaultFilesDeleted?.(prevFiles);
                      await refreshVault();
                      onNotify('info', 'Local file library cleared');
                    }}
                    className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
                  >
                    Clear Library
                  </button>
                </div>

                <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">
                        Dictionary &amp; Offline Packs
                      </div>
                      <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                        Loaded lazily from IndexedDB and precached by the service worker for offline use.
                      </div>
                    </div>
                    {onOpenDictionarySources && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDictionarySources();
                        }}
                        className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1 text-[11px] font-semibold hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                      >
                        Dictionary sources
                      </button>
                    )}
                  </div>

                  {/* Settings → Dictionary behavior toggles */}
                  <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111723] divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                    <label className="px-3 py-2.5 flex items-start justify-between gap-3 cursor-pointer">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                          Open dictionary on double-click
                        </div>
                        <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                          OFF by default — double-clicking a word only selects it. Turn ON to open meanings automatically on double-click or double-tap.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(preferences.openDictionaryOnDoubleClick)}
                        onChange={(e) =>
                          onUpdatePreferences({
                            openDictionaryOnDoubleClick: e.target.checked,
                          })
                        }
                        className="mt-0.5 h-4 w-4 accent-[#D93025] cursor-pointer shrink-0"
                        aria-label="Open dictionary on double-click"
                      />
                    </label>

                    <label className="px-3 py-2.5 flex items-start justify-between gap-3 cursor-pointer">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                          Show Meaning button in selection pop-up
                        </div>
                        <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                          Displays the book icon and Meaning label next to Copy and Highlight when you select text.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={preferences.showMeaningInSelectionPopup !== false}
                        onChange={(e) =>
                          onUpdatePreferences({
                            showMeaningInSelectionPopup: e.target.checked,
                          })
                        }
                        className="mt-0.5 h-4 w-4 accent-[#D93025] cursor-pointer shrink-0"
                        aria-label="Show Meaning button in selection pop-up"
                      />
                    </label>
                  </div>

                  <div className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                    Offline Dictionary Packs
                  </div>

                  <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] divide-y divide-[#DDE2EA] dark:divide-[#283347] bg-[#F8FAFC] dark:bg-[#111723]">
                    {dictPacks.map((pack) => {
                      const busy = dictBusyId === pack.id;
                      return (
                        <div
                          key={pack.id}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#141B29] dark:text-slate-100">
                              {pack.label}{' '}
                              <span className="font-normal text-[#5A6578] dark:text-slate-400">
                                ({pack.nativeLabel})
                              </span>
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                              {formatBytes(pack.compressedBytes)} gz ·{' '}
                              {pack.lemmaCount.toLocaleString()} words · v{pack.version} ·{' '}
                              {pack.installed ? 'Installed' : 'Removed'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setDictBusyId(pack.id);
                              try {
                                if (pack.installed) {
                                  const next = await removeDictionaryPack(pack.id);
                                  setDictPacks(next);
                                  onNotify('info', `Removed ${pack.label}`);
                                } else {
                                  const next = await installDictionaryPack(pack.id);
                                  setDictPacks(next);
                                  onNotify('success', `Installed ${pack.label} offline`);
                                }
                              } catch (err) {
                                onNotify(
                                  'error',
                                  `Could not update ${pack.label}`,
                                  err instanceof Error ? err.message : String(err)
                                );
                              } finally {
                                setDictBusyId(null);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50 ${
                              pack.installed
                                ? 'border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#DC2626] hover:text-[#DC2626]'
                                : 'bg-[#D93025] hover:bg-[#B9261C] text-white'
                            }`}
                          >
                            {busy
                              ? 'Working…'
                              : pack.installed
                                ? 'Remove'
                                : 'Add pack'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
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

                <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">Backup, Restore &amp; Reset Preferences</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Export all preferences and custom shortcuts as a JSON file, or reset to defaults.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const payload = {
                          type: 'folioforge-preferences',
                          version: 1,
                          exportedAt: new Date().toISOString(),
                          preferences,
                        };
                        const blob = new Blob([JSON.stringify(payload, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'folioforge-settings.json';
                        a.click();
                        URL.revokeObjectURL(url);
                        onNotify('success', 'Exported settings JSON');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1.5 text-xs font-medium hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export</span>
                    </button>
                    <label className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1.5 text-xs font-medium hover:border-[#D93025] hover:text-[#D93025] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import</span>
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const raw = JSON.parse(await file.text()) as {
                              preferences?: Partial<AppPreferences>;
                            };
                            const patch = raw.preferences ?? (raw as Partial<AppPreferences>);
                            if (!patch || typeof patch !== 'object') {
                              throw new Error('Invalid file');
                            }
                            onUpdatePreferences(patch);
                            onNotify(
                              'success',
                              'Settings imported',
                              'Preferences and custom shortcuts have been restored.'
                            );
                          } catch {
                            onNotify(
                              'error',
                              'Could not import settings JSON',
                              'Select a valid FolioForge settings backup file.'
                            );
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={onResetPreferences}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1.5 text-xs font-medium hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>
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
                    <div
                      data-testid="folioforge-last-updated"
                      className="text-[10.5px] text-[#5A6578] dark:text-slate-400 mt-0.5"
                    >
                      Last updated:{' '}
                      <span className="font-mono text-[#141B29] dark:text-slate-200">
                        {formatAppBuildDate()}
                      </span>
                    </div>
                  </div>
                  <span
                    data-testid="folioforge-version-badge"
                    className="px-2.5 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] font-mono text-xs font-semibold text-[#141B29] dark:text-slate-100 shrink-0"
                  >
                    FolioForge v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}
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
                    FolioForge v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'} · Scope &amp; Licenses
                  </h2>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    100% static ₹0 PWA · Zero external CDNs · Runtime WEBP encoding:{' '}
                    <span className="font-mono font-medium text-[#141B29] dark:text-slate-200">
                      {webpOk ? 'Supported' : 'Hidden (unsupported in this browser)'}
                    </span>
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-[#D93025]/10 text-[#D93025] font-mono text-xs font-semibold shrink-0">
                  v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div
                  data-testid="about-update-info"
                  className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]"
                >
                  <div className="px-3 py-2 font-semibold bg-[#F7F8FA] dark:bg-[#0F141E] flex items-center justify-between gap-2">
                    <span>Version &amp; Automatic Updates</span>
                    <span className="font-mono text-[11px] text-[#5A6578] dark:text-slate-400 font-normal">
                      {formatAppBuildDate()}
                    </span>
                  </div>
                  <div className="px-3 py-2.5 space-y-2.5 text-[#5A6578] dark:text-slate-300">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
                      <span>
                        Version:{' '}
                        <strong
                          data-testid="about-app-version"
                          className="font-mono text-[#141B29] dark:text-slate-100"
                        >
                          v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}
                        </strong>
                      </span>
                      <span>
                        Build date:{' '}
                        <strong
                          data-testid="about-build-date"
                          className="font-mono text-[#141B29] dark:text-slate-100"
                        >
                          {formatAppBuildDate()}
                        </strong>
                      </span>
                    </div>

                    <div
                      data-testid="about-update-status"
                      className={`text-[11.5px] font-medium flex items-center gap-1.5 ${
                        updateState.status === 'update-ready'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : updateState.status === 'error'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-[#141B29] dark:text-slate-200'
                      }`}
                    >
                        <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          updateState.status === 'update-ready'
                            ? 'bg-emerald-500'
                            : updateState.status === 'checking' ||
                                updateState.status === 'downloading'
                              ? 'bg-amber-500 animate-pulse'
                              : updateState.status === 'error'
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                        }`}
                      />
                      <span>Update status: {formatUpdateStatusLine(updateState)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        data-testid="about-check-updates-btn"
                        disabled={updateState.status === 'checking' || forceRefreshing}
                        onClick={() => {
                          void checkForAppUpdate({force: true}).then((st) => {
                            if (st.status === 'update-ready') {
                              onNotify('success', 'Update ready — tap Reload in the banner to apply.');
                            } else if (st.status === 'downloading') {
                              onNotify('info', 'Update found — downloading in the background.');
                            } else if (st.status === 'up-to-date') {
                              onNotify('info', 'You are on the latest version.');
                            } else if (st.status === 'offline') {
                              onNotify(
                                'info',
                                `You're offline — using cached v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}.`
                              );
                            } else if (st.status === 'error') {
                              onNotify(
                                'info',
                                st.errorMessage || "Couldn't reach update server — try again later."
                              );
                            } else if (st.status === 'idle' && st.errorMessage) {
                              onNotify('info', st.errorMessage);
                            }
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] hover:border-[#D93025] text-[#141B29] dark:text-slate-100 font-medium cursor-pointer disabled:opacity-50"
                      >
                        {updateState.status === 'checking' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>Check for updates</span>
                      </button>

                      <button
                        type="button"
                        data-testid="about-force-refresh-btn"
                        disabled={forceRefreshing}
                        onClick={() => {
                          setForceRefreshing(true);
                          void forceRefreshKeepData().then((res) => {
                            if (!res.refreshed) {
                              setForceRefreshing(false);
                              onNotify(
                                'info',
                                res.reason === 'offline'
                                  ? 'You are offline — kept your offline cache safe so PDFs stay readable.'
                                  : 'Could not reach the server — kept your offline cache safe.'
                              );
                            } else {
                              onNotify(
                                'info',
                                'Refreshing app code caches… Your IndexedDB notes, PDFs, and settings stay untouched.'
                              );
                            }
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] hover:border-[#D93025] text-[#141B29] dark:text-slate-100 font-medium cursor-pointer disabled:opacity-50"
                        title="Unregisters the service worker and clears only app code caches (never IndexedDB or localStorage)"
                      >
                        {forceRefreshing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Force refresh (keep my data)</span>
                      </button>
                    </div>

                    <div className="pt-2 mt-1 border-t border-[#DDE2EA]/70 dark:border-[#283347]/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Persistent storage:{' '}
                          <strong
                            data-testid="about-persistent-storage-status"
                            className="text-[#141B29] dark:text-slate-100"
                          >
                            {storagePersisted === true
                              ? 'Protected'
                              : storagePersisted === false
                                ? 'Not yet granted'
                                : 'Browser-managed'}
                          </strong>
                        </span>
                      </div>
                      {storagePersisted !== true && (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await requestPersistentStorage();
                            setStoragePersisted(ok);
                            onNotify(
                              ok ? 'success' : 'info',
                              ok
                                ? 'Browser granted persistent storage for your local notes and PDFs.'
                                : 'Browser did not grant persistent storage yet; keep periodic .folio backups.'
                            );
                          }}
                          className="px-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[10.5px] font-medium text-[#141B29] dark:text-slate-100 cursor-pointer"
                        >
                          Request persistent storage
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/40 rounded px-2.5 py-1.5">
                      Updates download automatically and keep all notes, copies, and IndexedDB data intact.
                      <strong> Always export a .folio or JSON backup before uninstalling the app</strong> — uninstalling can clear local browser storage.
                    </p>
                  </div>
                </div>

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
                    <span>@pdf-lib/fontkit · MIT</span>
                    <span>docx · MIT</span>
                    <span>xlsx (SheetJS CE) · Apache-2.0</span>
                    <span>pptxgenjs · MIT</span>
                    <span>mammoth · BSD-2-Clause</span>
                    <span>marked · MIT</span>
                    <span>diff · BSD-3-Clause</span>
                    <span>idb · ISC</span>
                    <span>jszip · MIT</span>
                    <span>katex · MIT</span>
                    <span>vite-plugin-pwa · MIT</span>
                    <span>react / tailwindcss · MIT</span>
                    <span>lucide-react · ISC</span>
                  </div>
                </div>

                <div
                  data-bundled-font-licences="true"
                  className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]"
                >
                  <div className="px-3 py-2 font-semibold bg-[#F7F8FA] dark:bg-[#0F141E] flex items-center justify-between gap-2">
                    <span>Locally Bundled Offline Fonts &amp; Script Coverage</span>
                    <span className="text-[10.5px] font-normal text-[#5A6578] dark:text-slate-400">
                      Zero external Google Fonts CDN calls
                    </span>
                  </div>
                  <div className="px-3 py-2 space-y-1.5 text-[11px] text-[#5A6578] dark:text-slate-300">
                    <p className="text-[10.5px] text-[#475569] dark:text-slate-400">
                      <strong>Devanagari (Hindi) &amp; Gurmukhi (Punjabi) coverage:</strong>{' '}
                      Kalam covers Latin + Devanagari; Baloo Paaji 2 covers Latin + Gurmukhi. Other Latin-only handwriting fonts fall back locally to Kalam / Noto Sans Devanagari (Hindi) and Baloo Paaji 2 / Noto Sans Gurmukhi (Punjabi).
                    </p>
                    <div className="divide-y divide-[#E2E8F0] dark:divide-[#243044]">
                      {getBundledFontLicencesReport()
                        .filter((f) => f.id !== 'serif')
                        .map((font) => (
                          <div
                            key={font.id}
                            className="py-1.5 flex flex-wrap items-baseline justify-between gap-1.5"
                          >
                            <div className="min-w-0">
                              <span
                                className="font-semibold text-[#141B29] dark:text-slate-100 mr-1.5 text-[12.5px]"
                                style={{fontFamily: resolveFontSpec(font.id).cssFamily}}
                              >
                                {font.label}
                              </span>
                              <span className="font-mono text-[10px] text-[#64748B] dark:text-slate-400">
                                {font.packageName}@{font.version}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[10px]">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#334155] dark:text-slate-300">
                                {font.scriptCoverage}
                              </span>
                              <span className="font-mono font-semibold text-[#0F766E] dark:text-emerald-400">
                                {font.license}
                              </span>
                              <span className="text-[#64748B] dark:text-slate-400">
                                {font.attribution}
                              </span>
                            </div>
                          </div>
                        ))}
                    </div>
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
      {workbookFolderModal.open && (
        <WorkbookFolderModal
          open={workbookFolderModal.open}
          initialMode={workbookFolderModal.mode}
          onClose={() => setWorkbookFolderModal((s) => ({...s, open: false}))}
          onCreateFolder={async (options) => {
            const result = await createWorkbookPdfFolder(options);
            await refreshVault();
            setActiveFolderId(result.folder.id);
            await onVaultChanged?.();
            onNotify(
              'success',
              `Created folder "${result.folder.name}"`,
              `${result.files.length} blank PDF${result.files.length === 1 ? '' : 's'} saved. Your defaults were not changed.`
            );
          }}
          onImportZip={async (file, options) => {
            const result = await importWorkbookZipToFolder(file, options);
            await refreshVault();
            setActiveFolderId(result.folder.id);
            await onVaultChanged?.();
            onNotify(
              'success',
              `Imported ${result.importedFiles.length} PDF${result.importedFiles.length === 1 ? '' : 's'}`,
              `Saved into folder "${result.folder.name}". Your defaults were not changed.`
            );
          }}
        />
      )}
    </div>
  );
};
