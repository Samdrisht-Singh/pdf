import {
  applyPendingUpdateAndReload,
  getAppUpdateState,
  subscribeAppUpdateState,
  type AppUpdateState,
} from './engines/appUpdateEngine';
import {UpdateReadyBanner} from './components/UpdateReadyBanner';
import {PenDebugPanel} from './components/PenDebugPanel';
import {ProBadge} from './components/ProBadge';
import {useLicense} from './context/LicenseContext';
import type {ProFeatureKey} from './config/license';
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  BarChart3,
  BookA,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  BookPlus,
  Bold,
  BrainCircuit,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Columns2,
  Command,
  Contrast,
  Diamond,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Feather,
  FileCheck2,
  FileDiff,
  FileImage,
  FileOutput,
  FilePlus,
  FilePlus2,
  FileText,
  Focus,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GraduationCap,
  Grid3x3,
  Hash,
  Highlighter,
  Home,
  ImagePlus,
  Info,
  Italic,
  Keyboard,
  Lasso,
  Layers,
  LayoutTemplate,
  Library,
  Link2,
  Lock,
  Maximize2,
  Menu,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Minimize2,
  Minus,
  Moon,
  MoreHorizontal,
  MousePointer2,
  NotebookPen,
  Package,
  PanelLeft,
  PanelTop,
  PenLine,
  PenOff,
  PenTool,
  Plus,
  Presentation,
  Printer,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scaling,
  ScanLine,
  ScanText,
  Scissors,
  Search,
  ShieldCheck,
  Sigma,
  SlidersHorizontal,
  Smile,
  Square,
  Stamp,
  Strikethrough,
  Sun,
  Table2,
  Trash2,
  Triangle,
  Type,
  Underline,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  WifiOff,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ConvertStudio, type ConvertSubMode} from './components/ConvertStudio';
import {DocumentScanner} from './components/DocumentScanner';
import {
  HeaderFooterModal,
  PageNumbersModal,
  WatermarkModal,
} from './components/EditModals';
import {
  ExamPowerToolsModal,
  type ExamPowerTab,
} from './components/ExamPowerToolsModal';
import {FilesDrawer, type DrawerSection} from './components/FilesDrawer';
import {FontPicker} from './components/FontPicker';
import {HandwritingWriteBox} from './components/HandwritingWriteBox';
import {HandwritingAlternativesPopup} from './components/HandwritingAlternativesPopup';
import {
  detectHandwritingEngines,
  hasStrongRecognizer,
  LOW_CONFIDENCE_THRESHOLD,
  recognizeStrokes,
} from './engines/handwritingRecognitionEngine';
import {extractWordsFromText} from './engines/handwritingLexiconEngine';
import {DEFAULT_HANDWRITING_SETTINGS} from './utils/storage';
import {sanitizeSafeUrl} from './utils/safeUrl';
import {useDoubleBackExit} from './hooks/useDoubleBackExit';
import {
  loadAndRegisterAllCustomFonts,
  subscribeCustomFonts,
} from './engines/customFontsDb';
import {
  getAllAvailableFonts,
  loadStudyPresetDropInFonts,
  resolveFontSpec,
} from './engines/handwritingFontsEngine';
import {useAnimatedPresence} from './hooks/useAnimatedPresence';
import {
  StickersDrawer,
  type StickerPlacementRequest,
} from './components/StickersDrawer';
import {FormFillerModal, SignatureModal} from './components/FillSignModals';
import type {OcclusionLayerMode} from './components/ImageOcclusionLayer';
import {
  ImagesPdfStudio,
  type ImagesStudioSubMode,
} from './components/ImagesPdfStudio';
import {MobileBottomBar} from './components/MobileBottomBar';
import {OcrStudio, type OcrQueuedImage} from './components/OcrStudio';
import {PWAInstallButton} from './components/PWAInstallButton';
import {PageOrganizer} from './components/PageOrganizer';
import {PdfReader} from './components/PdfReader';
import {ProtectStudio, type ProtectSubMode} from './components/ProtectStudio';
import {
  SplitScreenPane,
  type SplitScreenSource,
} from './components/SplitScreenPane';
import {
  DoubtParkingPopover,
  GatekeeperModal,
  SprintInkBar,
  StudyModePanel,
  type SprintSessionState,
} from './components/StudyModeUI';
import {
  FoldersFirstExplorer,
  type ConfirmDeleteFolderState,
} from './components/FoldersFirstExplorer';
import {StudyNotesPanel} from './components/StudyNotesPanel';
import {NotebooksShelf} from './components/NotebooksShelf';
import {MAX_DOC_ZOOM, MIN_DOC_ZOOM} from './engines/pinchZoomEngine';
import {
  StudyPackModal,
  type StudyPackModalTab,
} from './components/StudyPackModal';
import {TemplateStudioModal} from './components/TemplateStudioModal';
import {TextEditStudioBar} from './components/TextEditStudioBar';
import {ToolFinderModal} from './components/ToolFinderModal';
import {HighlighterDotBar} from './components/HighlighterDotBar';
import {HighlighterPalettePopover} from './components/HighlighterPalettePopover';
import {ToolsStudio, type ToolsSubMode} from './components/ToolsStudio';
import {WorkingCopyBar} from './components/WorkingCopyBar';
import {ToolbarCustomizerModal} from './components/ToolbarCustomizerModal';
import {
  loadTopBarPrefs,
  saveTopBarPrefs,
  type CopyBarItemId,
  type FileBarItemId,
  type TopBarPrefs,
} from './engines/topBarPrefsEngine';
import {SyncSettingsModal} from './components/SyncSettingsModal';
import {NewNotebookPdfModal} from './components/NewNotebookPdfModal';
import {InfiniteCanvasView} from './components/InfiniteCanvasView';
import {createEmptyInfiniteCanvas} from './engines/infiniteCanvasEngine';
import {PictureFormatPanel} from './components/PictureFormatPanel';
import {TableGridPickerModal} from './components/TableGridPicker';
import {ChartStudioModal} from './components/ChartStudioModal';
import {DiagramStudioModal} from './components/DiagramStudioModal';
import {StudyAssetVaultModal} from './components/StudyAssetVaultModal';
import {
  AssetsHubTabs,
  type AssetsHubTabId,
} from './components/AssetsHubTabs';
import {getVaultArtDataUrl} from './components/VaultAssetViewer';
import {DEFAULT_IMAGE_FORMAT} from './engines/imageFormatEngine';
import {BUILTIN_VAULT_ASSETS} from './engines/studyAssetVaultCatalog';
import {
  InsertImageModal,
  type InsertImagePayload,
} from './components/InsertImageModal';
import {
  InsertExtrasModal,
  type InsertExtrasTab,
} from './components/InsertExtrasModal';
import {DocumentStatsModal} from './components/DocumentStatsModal';
import {
  QuickCaptureModal,
  type QuickCaptureKind,
} from './components/QuickCaptureModal';
import {RevisionSlidesModal} from './components/RevisionSlidesModal';
import {DueTodayPanel} from './components/DueTodayPanel';
import {RegisterDesignerModal} from './components/RegisterDesignerModal';
import {OrganisePagesModal} from './components/OrganisePagesModal';
import {KeyboardShortcutsModal} from './components/KeyboardShortcutsModal';
import {UserGuideModal} from './components/UserGuideModal';
import {matchesShortcutAction} from './engines/shortcutsEngine';
import {DictionaryPopup} from './components/DictionaryPopup';
import {resetAllFloatingPanelPositions} from './components/FloatingPanel';
import {
  findOrphanedRecentHashesAfterVaultDelete,
  formatShortFileName,
  reconcileRecentDocumentsList,
} from './engines/fileDisplayEngine';
import {extractLookupPhrase} from './engines/dictionaryEngine';
import {findNotebookByTitle, normalizeLinkTitle} from './engines/crossLinkEngine';
import {createNoteBlock} from './engines/noteBlocksEngine';
import {createEmptyTable} from './engines/tableFormulaEngine';
import {
  toggleBulletList,
  toggleNumberedList,
  transformTextCase,
} from './engines/insertExtrasEngine';
import type {
  CalloutKind,
  CanvasBackgroundStyle,
  ChartData,
  CustomStampPreset,
  DiagramData,
  PlacedVaultAsset,
  NoteBlock,
  TextCaseMode,
} from './types/document';
import {
  appendTemplatePageToPdf,
  createNotebookPdf,
  type NotebookLineSpacing,
  type NotebookOrientation,
  type NotebookPageSize,
  type NotebookPaperThemeId,
  type NotebookPdfConfig,
  type NotebookPdfTemplateId,
} from './engines/notebookPdfCreatorEngine';
import {
  deleteRecentDocument,
  formatRelativeDateTime,
  getRecentDocumentByHash,
  listRecentDocuments,
  loadSessionSnapshot,
  saveSessionSnapshot,
  saveSessionSnapshotSync,
  upsertRecentDocument,
  type PersistedTabEntry,
  type RecentDocumentRecord,
} from './engines/sessionRestoreEngine';
import {
  intensityToOpacity,
  loadHighlighterSettings,
  saveHighlighterSettings,
  selectHighlighterColorIntoToolbar,
  type HighlighterPaletteSettings,
} from './engines/highlighterPaletteEngine';
import {
  clampPopoverPosition,
  useViewportChange,
  type ClampedPopoverPosition,
  type PopoverAnchorRect,
} from './utils/viewportPopover';
import {
  extractBookmarkPageNumbers,
  reconcileBookmarkItems,
  removeNotebookBookmark,
  upsertNotebookBookmark,
} from './engines/notebookBookmarksEngine';
import {
  loadFocusToolsSettings,
  recordPageReadToday,
  saveFocusToolsSettings,
  type FocusToolsSettings,
} from './engines/focusToolsEngine';
import {
  addManualFlashcard,
  loadRevisionMemoryStore,
  rateFlashcard,
  reviewSpacedReminder,
  toggleMistakeResolved,
  type RevisionMemoryStore,
} from './engines/revisionMemoryEngine';
import {
  loadNotePowerStore,
  playSubtleTactileSound,
  type NotePowerStore,
} from './engines/notePowerEngine';
import {
  loadReadingAidsStore,
  recordStudyMinutesToday,
  recordVisitedPageForDoc,
  saveReadingAidsStore,
  type ReadingAidsStore,
} from './engines/readingAidsEngine';
import {
  clearCrashRecoverySnapshot,
  readCrashRecoverySnapshot,
  writeCrashRecoverySnapshot,
} from './engines/autosaveRecovery';
import {
  decryptSyncPayload,
  encryptSyncPayload,
  forgetThisDevice,
  loadSyncConflicts,
  loadSyncFileHandle,
  loadSyncSettings,
  mergeSyncPayloads,
  pickSyncFileViaPicker,
  readEnvelopeFromHandle,
  recordSyncVersionHistory,
  saveSyncConflicts,
  saveSyncSettings,
  workingCopyToSyncBundle,
  writeEnvelopeToHandle,
  type SyncConflictItem,
  type SyncPayload,
  type SyncSettingsState,
} from './engines/syncEngine';
import {listAllWorkingCopies} from './engines/workingCopyDb';
import {downloadBytes} from './utils/download';
import {
  WorkingCopyModal,
  type WorkingCopyModalTab,
} from './components/WorkingCopyModal';
import {
  loadDocumentSnips,
  saveDocumentSnips,
  type GlobalSearchResult,
  type ScannedSnipRecord,
} from './engines/examPowerEngine';
import {loadHtmlImage} from './engines/imageEngine';
import {
  DEFAULT_LASER_SETTINGS,
  loadLaserSettings,
  saveLaserSettings,
} from './engines/laserPointerEngine';
import {
  bakeAnnotationsToPdf,
  createSampleFormPdf,
  fillPdfFormFields,
} from './engines/pdfAnnotateEngine';
import {
  createBlankPdf,
  createSamplePdf,
  deletePages,
  extractPages,
  getPdfPageCount,
  insertBlankPage,
  insertExternalPdf,
  parsePageRange,
  resizePages,
  rotatePages,
  validatePdfBytes,
} from './engines/pdfEngine';
import type {ReflowPageData} from './engines/pdfReflowEngine';
import {
  applyFormatToAnnotationPatch,
  DEFAULT_TEXT_EDIT_FORMAT,
  extractFormatFromAnnotation,
  findAndReplaceTextEdits,
  type GroupedPdfTextLine,
} from './engines/pdfTextEditEngine';
import {
  collectBreakCornellCues,
  DEFAULT_STUDY_MODE_STATE,
  findBlockingGatekeeper,
  gradeStudyCard,
  loadDocumentStudyMode,
  OCCLUSION_MASK_COLORS,
  pickBreakCornellCue,
  recordStudySessionStats,
  sanitizeStudyModeState,
  saveDocumentStudyMode,
  type DocumentStudyModeState,
  type GatekeeperPageRule,
  type ImageOcclusionMask,
} from './engines/studyModeEngine';
import {
  createEmptyNotebook,
  createNoteEntry,
  loadAllStudyNotebooks,
  makeQuestionFromSelection,
  mergeNotebookLists,
  persistStudyNotebook,
  removeStudyNotebook,
  saveStudyNotebooksLocal,
} from './engines/studyNotesEngine';
import {
  computeStudyPackCounts,
  exportStudyPackFolio,
  normalizeStudyPackPayload,
  stampOptionalAttributionFooter,
  type InspectStudyPackResult,
} from './engines/studyPackEngine';
import {PDFDocument} from '@cantoo/pdf-lib';
import {
  createTemplateInstanceFromDef,
  deleteCustomTemplate,
  deleteTemplateInstance,
  getWritableTemplateDefinition,
  insertTemplatePageIntoPdf,
  listCustomTemplates,
  listTemplateInstancesForDoc,
  saveCustomTemplate,
  saveTemplateInstance,
  shouldRenderTemplateOnPdfPage,
  stampTemplateInstanceOnPdfPage,
  type TemplateDefinition,
  type TemplatePageInstance,
} from './engines/templatesEngine';
import {DEFAULT_MARKER_HEX} from './engines/textSelectionGeometry';
import {pdfTabDocumentManager} from './engines/pdfTabDocumentManager';
import {
  decideTabCloseAction,
  detectKeyboardLockSupport,
  isReopenClosedTabShortcut,
  isTabCloseShortcut,
  popRecentlyClosedTab,
  pushRecentlyClosedTab,
  releaseCtrlWKeyboardLock,
  shouldWarnBeforeUnload,
  tryAcquireCtrlWKeyboardLock,
  type KeyboardLockCapability,
  type RecentlyClosedTabEntry,
} from './engines/tabCloseEngine';
import {planBulkDeleteTextItems} from './engines/textMultiSelectEngine';
import {
  buildSafetyBackupFolioJson,
  getSafetyVaultCheckpointById,
  getSafetyVaultStats,
  listSafetyVaultCheckpoints,
  loadAutoMirrorSettings,
  needsBackupReminder,
  recordSafetyVaultCheckpoint,
  saveAutoMirrorSettings,
  writeRollingMirrorBackup,
  type SafetyVaultCheckpoint,
  type SafetyVaultReason,
} from './engines/safetyVaultDb';
import {
  addHistoryEntry,
  bulkPutStudyNotesToDb,
  createFolder,
  deleteFolder,
  deleteSignature,
  deleteStudyNoteFromDb,
  exportVaultFoldersSnapshot,
  importVaultFoldersSnapshot,
  listFolders,
  listSignatures,
  listStudyNotesFromDb,
  listVaultFiles,
  moveVaultFiles,
  registerPdfInVault,
  renameFolder,
  reorderFolders,
  saveSignature,
  saveStudyNoteToDb,
  saveVaultFile,
} from './engines/vaultDb';
import {
  computePayloadItemCounts,
  createEmptyStudyProgress,
  createWorkingCopy,
  createWorkingCopySnapshot,
  deleteWorkingCopy,
  deleteWorkingCopySnapshot,
  duplicateWorkingCopy,
  ensureImmutableOriginalPdf,
  exportWorkingCopiesBackupJson,
  extractSnapshotPayload,
  getOriginalPdfByHash,
  getWorkingCopyStorageStatus,
  importWorkingCopiesBackupJson,
  listSnapshotsForCopy,
  listWorkingCopiesForHash,
  renameWorkingCopy,
  requestPersistentStorage,
  resolveWorkingCopyForPdf,
  restoreWorkingCopySnapshot,
  saveWorkingCopyPatch,
} from './engines/workingCopyDb';
import {arePageShiftsEqual} from './engines/pageReflowShiftEngine';
import {
  applyPageDeleteToDocumentState,
  applyPageInsertToDocumentState,
  applyPageReorderToDocumentState,
  ensureDocumentPageIds,
  recomputeShiftsFromCurrentEdits,
  repairPageLayout,
  stampMissingPageIds,
} from './engines/pageIdentityEngine';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import type {
  AnnotationTool,
  AppPreferences,
  BookmarkCategory,
  DocumentTab,
  HistoryEntry,
  LaserPointerSettings,
  LeftPanelMode,
  NotebookCustomTheme,
  NotebookDocState,
  NotebookPaperStyle,
  NotebookPreset,
  OriginalPageReflowShift,
  PageSizeKey,
  PdfAnnotation,
  ReadingFilter,
  RibbonTab,
  SavedSignature,
  StampKind,
  StorageQuotaStatus,
  StudyNoteTemplate,
  StudyNotebook,
  StylusSettings,
  StylusStroke,
  StylusSurface,
  TextEditFormatStyle,
  TextEditHistoryEntry,
  ToastMessage,
  VaultFile,
  VaultFolder,
  ViewMode,
  WorkingCopyRecord,
  WorkingCopySnapshot,
  WorkingCopySnapshotPayload,
  WorkingCopyViewMode,
} from './types/document';
import {downloadBlob, downloadPdfBytes, formatBytes} from './utils/download';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
  clearFileNotebookTheme,
  deleteNotebookPreset,
  loadAllFileNotebookThemes,
  loadGlobalNotebookTheme,
  loadNotebookDocState,
  loadNotebookPresets,
  sanitizeNotebookTheme,
  saveFileNotebookTheme,
  saveGlobalNotebookTheme,
  saveNotebookDocState,
  saveNotebookPreset,
} from './utils/notebookTheme';
import {
  clearPreferences,
  docPositionKey,
  loadLeftPanelMode,
  loadPreferences,
  saveLeftPanelMode,
  savePreferences,
} from './utils/storage';
import {
  EMPTY_STYLUS_HISTORY,
  commitStylusChange,
  loadDocumentStylusStrokes,
  loadDocumentStylusStrokesAsync,
  loadStylusSettings,
  migrateLegacyLocalStorageInkToIdb,
  redoStylusHistory,
  saveDocumentStylusStrokes,
  saveStylusSettings,
  subscribeStylusSaveError,
  undoStylusHistory,
  type StylusHistoryState,
} from './utils/stylusStorage';
import {
  computeDesktopToolbarLayout,
  STUDIO_ITEMS,
  type ToolbarItemId,
  type ToolbarLayoutMode,
} from './utils/toolbarLayout';

const SWATCH_COLORS = [
  '#D93025',
  '#F59E0B',
  '#FACC15',
  '#16A34A',
  '#2563EB',
  '#141B29',
];
const EMPTY_STYLUS_STROKES: StylusStroke[] = [];
const EMPTY_TEMPLATE_INSTANCES: TemplatePageInstance[] = [];

function getStudioProFeature(tab: RibbonTab): ProFeatureKey | null {
  if (tab === 'convert') return 'office-convert';
  if (tab === 'ocr') return 'offline-ocr';
  if (tab === 'protect' || tab === 'tools') return 'pdf-toolkit';
  return null;
}

export default function App() {
  const {isFeatureLocked, isPro, openUpgradeModal, openPrivacyModal} = useLicense();
  const [preferences, setPreferences] = useState<AppPreferences>(() =>
    loadPreferences()
  );
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const prefsSaveTimerRef = useRef<number | null>(null);
  const [globalNotebookTheme, setGlobalNotebookTheme] =
    useState<NotebookCustomTheme>(() => {
      const saved = loadGlobalNotebookTheme();
      const prefs = loadPreferences();
      return sanitizeNotebookTheme({
        ...saved,
        fontFamily:
          saved.fontFamily && saved.fontFamily !== 'sans'
            ? saved.fontFamily
            : prefs.defaultWritingFont || saved.fontFamily,
        paperStyle: saved.paperStyle ?? prefs.notebookPaper,
        lineHeight: saved.lineHeight ?? prefs.notebookLineHeight,
      });
    });
  const [fileNotebookOverrides, setFileNotebookOverrides] = useState<
    Record<string, NotebookCustomTheme>
  >(() => loadAllFileNotebookThemes());
  const [notebookPresets, setNotebookPresets] = useState<NotebookPreset[]>(() =>
    loadNotebookPresets()
  );
  const [notebookApplyScope, setNotebookApplyScope] = useState<'file' | 'all'>(
    'all'
  );
  const [tabs, setTabs] = useState<DocumentTab[]>([]);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [imagesSubMode, setImagesSubMode] =
    useState<ImagesStudioSubMode>('convert');
  const [leftPanel, setLeftPanelState] = useState<LeftPanelMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024
      ? 'none'
      : loadLeftPanelMode()
  );
  const setLeftPanel = useCallback(
    (updater: React.SetStateAction<LeftPanelMode>) => {
      setLeftPanelState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveLeftPanelMode(next);
        return next;
      });
    },
    []
  );
  const [filesDrawerOpen, setFilesDrawerOpen] = useState(false);
  const [toolFinderOpen, setToolFinderOpen] = useState(false);
  const [sessionHistoryEntries, setSessionHistoryEntries] = useState<HistoryEntry[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [showStartScreen, setShowStartScreen] = useState(false);
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const {isMounted: renderInsertMenu, isExiting: insertMenuExiting} = useAnimatedPresence(
    insertMenuOpen,
    {exitDurationMs: 110, enterDurationMs: 140}
  );
  const [fontPickerOpen, setFontPickerOpen] = useState(false);
  const [customFontsVersion, setCustomFontsVersion] = useState(0);
  const allFormatFonts = useMemo(() => {
    void customFontsVersion;
    return getAllAvailableFonts();
  }, [customFontsVersion]);
  const fontPickerAnchorRef = useRef<PopoverAnchorRect | null>(null);
  const [fontPickerPos, setFontPickerPos] = useState<ClampedPopoverPosition>(() => ({
    top: 84,
    left: 200,
    right: 16,
    maxHeight: 620,
    maxWidth: 560,
  }));
  const [insertSearch, setInsertSearch] = useState('');
  const [insertMenuPos, setInsertMenuPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  }>({top: 84, left: 240, maxHeight: 480});
  const [signFormsMenuOpen, setSignFormsMenuOpen] = useState(false);
  const {isMounted: renderSignFormsMenu, isExiting: signFormsMenuExiting} =
    useAnimatedPresence(signFormsMenuOpen, {
      exitDurationMs: 110,
      enterDurationMs: 140,
    });
  const [signFormsMenuPos, setSignFormsMenuPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  }>({top: 84, left: 320, maxHeight: 480});
  const [flattenConfirmOpen, setFlattenConfirmOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const {isMounted: renderMoreMenu, isExiting: moreMenuExiting} = useAnimatedPresence(
    moreMenuOpen,
    {exitDurationMs: 110, enterDurationMs: 140}
  );
  const [moreMenuPos, setMoreMenuPos] = useState<{
    top: number;
    right: number;
    maxHeight: number;
  }>({top: 84, right: 12, maxHeight: 520});
  const [toolbarWidth, setToolbarWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [dragHover, setDragHover] = useState(false);
  const [topBarPrefs, setTopBarPrefs] = useState<TopBarPrefs>(() =>
    loadTopBarPrefs()
  );
  const [toolbarCustomizerOpen, setToolbarCustomizerOpen] = useState(false);
  const handleUpdateTopBarPrefs = useCallback((next: TopBarPrefs) => {
    setTopBarPrefs(next);
    saveTopBarPrefs(next);
  }, []);
  const copyBarHiddenSet = useMemo(
    () => new Set<CopyBarItemId>(topBarPrefs.copyBarHidden),
    [topBarPrefs.copyBarHidden]
  );
  const fileBarHiddenSet = useMemo(
    () => new Set<FileBarItemId>(topBarPrefs.fileBarHidden),
    [topBarPrefs.fileBarHidden]
  );

  // v1.0 Persistent Session Restore, Recent Documents & New Notebook PDF Creator
  const [recentDocs, setRecentDocs] = useState<RecentDocumentRecord[]>([]);
  const [notebookModalMode, setNotebookModalMode] = useState<'none' | 'create' | 'append'>('none');
  const [standaloneCanvasNotebookId, setStandaloneCanvasNotebookId] = useState<string | null>(null);
  const [newTabMenuOpen, setNewTabMenuOpen] = useState(false);

  // Run 3: Insert & Format Studio state
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [tableGridOpen, setTableGridOpen] = useState(false);
  const [chartModalState, setChartModalState] = useState<{
    open: boolean;
    editingAnnotationId?: string;
    editingNotebookPage?: number;
    initialChart?: ChartData | null;
  }>({open: false});
  const [diagramModalState, setDiagramModalState] = useState<{
    open: boolean;
    editingAnnotationId?: string;
    editingNotebookPage?: number;
    initialDiagram?: DiagramData | null;
  }>({open: false});
  const [insertExtrasTab, setInsertExtrasTab] = useState<InsertExtrasTab | null>(
    null
  );
  const [insertImageModalOpen, setInsertImageModalOpen] = useState(false);
  const [docStatsOpen, setDocStatsOpen] = useState(false);
  // Run 6: Quick Capture (Alt+N), Revision Slides, Unified Due Today, Register Designer
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [revisionSlidesNotebook, setRevisionSlidesNotebook] =
    useState<StudyNotebook | null>(null);
  const [dueTodayOpen, setDueTodayOpen] = useState(false);
  const [registerDesignerOpen, setRegisterDesignerOpen] = useState(false);
  // Run 7: Organise Pages Modal, Keyboard Shortcuts (?) Sheet, Delete Pages Confirmation
  const [organiseModalOpen, setOrganiseModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [userGuideOpen, setUserGuideOpen] = useState(false);
  const [pendingDeletePages, setPendingDeletePages] = useState<number[] | null>(
    null
  );
  const [syncSplitScroll, setSyncSplitScroll] = useState(false);
  const [primaryScrollRatio, setPrimaryScrollRatio] = useState(0);
  const [externalSyncScrollRatio, setExternalSyncScrollRatio] = useState<
    number | null
  >(null);
  const newTabMenuRef = useRef<HTMLDivElement | null>(null);
  const sessionRestoredRef = useRef(false);
  const tabScrollMapRef = useRef<
    Record<string, {pageNumber: number; scrollTop: number; scrollOffsetRatio: number}>
  >({});
  const getLiveScrollPositionRef = useRef<
    | (() => {
        tabId: string;
        pageNumber: number;
        scrollTop: number;
        scrollOffsetRatio: number;
      } | null)
    | null
  >(null);
  const lastOpenedMapRef = useRef<Record<string, number>>({});
  const lastModifiedMapRef = useRef<Record<string, number>>({});
  const activeTabIdRef = useRef<string | null>(activeTabId);
  activeTabIdRef.current = activeTabId;

  // P1 Page Organizer state
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [rangeInput, setRangeInput] = useState('');
  const [organizerModal, setOrganizerModal] = useState<
    'none' | 'merge' | 'split' | 'resize'
  >('none');

  // P2 Annotation, Edit & Fill/Sign state
  const [activeTool, setActiveTool] = useState<AnnotationTool>('select');
  const [highlighterSettings, setHighlighterSettings] =
    useState<HighlighterPaletteSettings>(() => loadHighlighterSettings());
  const [activeColor, setActiveColor] = useState(
    () => loadHighlighterSettings().toolbarDots[0]?.hex || DEFAULT_MARKER_HEX
  );
  useEffect(() => {
    const syncHl = () => setHighlighterSettings(loadHighlighterSettings());
    window.addEventListener('ff-highlighter-settings-changed', syncHl);
    window.addEventListener('storage', syncHl);
    return () => {
      window.removeEventListener('ff-highlighter-settings-changed', syncHl);
      window.removeEventListener('storage', syncHl);
    };
  }, []);
  const [highlighterPaletteOpen, setHighlighterPaletteOpen] = useState(false);
  const [highlighterPaletteAnchor, setHighlighterPaletteAnchor] = useState<{
    left: number;
    top: number;
    right: number;
    bottom: number;
  } | null>(null);
  const highlighterPaletteBtnRef = useRef<HTMLButtonElement | null>(null);
  const [readAloudOpen, setReadAloudOpen] = useState(false);
  // Steps 8–11: Focus Tools, Revision & Memory, Note Power, and Reading Aids (100% local, ₹0)
  const [focusToolsOpen, setFocusToolsOpen] = useState(false);
  const [focusToolsSettings, setFocusToolsSettings] = useState<FocusToolsSettings>(
    () => loadFocusToolsSettings()
  );
  const [revisionMemoryOpen, setRevisionMemoryOpen] = useState(false);
  const [revisionStore, setRevisionStore] = useState<RevisionMemoryStore>(() =>
    loadRevisionMemoryStore()
  );
  const [notePowerOpen, setNotePowerOpen] = useState(false);
  const [notePowerStore, setNotePowerStore] = useState<NotePowerStore>(() =>
    loadNotePowerStore()
  );
  const [readingAidsOpen, setReadingAidsOpen] = useState(false);
  const [readingAidsStore, setReadingAidsStore] = useState<ReadingAidsStore>(() =>
    loadReadingAidsStore()
  );
  const [dictQuery, setDictQuery] = useState('');
  const [dictOpen, setDictOpen] = useState(false);
  const [dictTab, setDictTab] = useState<'lookup' | 'wordlist' | 'sources'>('lookup');
  const [dictAvoidRect, setDictAvoidRect] = useState<{
    left: number;
    top: number;
    right: number;
    bottom: number;
  } | null>(null);
  const openDictionaryPopup = useCallback(
    (
      rawText: string,
      avoidRect?: {left: number; top: number; right: number; bottom: number},
      tab: 'lookup' | 'wordlist' | 'sources' = 'lookup'
    ) => {
      const cleaned = extractLookupPhrase(rawText);
      if (cleaned || tab !== 'lookup' || !rawText.trim()) {
        setDictQuery(cleaned);
      } else {
        setDictQuery(rawText.trim());
      }
      setDictAvoidRect(avoidRect ?? null);
      setDictTab(tab);
      setDictOpen(true);
    },
    []
  );
  const getSelectedLookupWordAndRect = useCallback((): {
    word: string;
    avoidRect?: {left: number; top: number; right: number; bottom: number};
  } => {
    const ae = typeof document !== 'undefined' ? document.activeElement : null;
    if (
      ae instanceof HTMLTextAreaElement ||
      (ae instanceof HTMLInputElement &&
        ['text', 'search', 'url', 'tel', ''].includes(ae.type))
    ) {
      const start = ae.selectionStart ?? 0;
      const end = ae.selectionEnd ?? 0;
      if (end > start) {
        const cleaned = extractLookupPhrase(ae.value.slice(start, end));
        if (cleaned) {
          const r = ae.getBoundingClientRect();
          return {
            word: cleaned,
            avoidRect: {left: r.left, top: r.top, right: r.right, bottom: r.bottom},
          };
        }
      }
    }
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
      const cleaned = extractLookupPhrase(sel.toString());
      if (cleaned) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        return {
          word: cleaned,
          avoidRect:
            r.width > 0 || r.height > 0
              ? {left: r.left, top: r.top, right: r.right, bottom: r.bottom}
              : undefined,
        };
      }
    }
    if (typeof document !== 'undefined') {
      const customEl =
        document.querySelector('[data-ff-pending-selection-text]') ??
        document.querySelector('[data-ff-custom-selection-text]');
      if (customEl) {
        const raw =
          customEl.getAttribute('data-ff-pending-selection-text') ??
          customEl.getAttribute('data-ff-custom-selection-text') ??
          '';
        const cleaned = extractLookupPhrase(raw);
        if (cleaned) {
          const r = customEl.getBoundingClientRect();
          return {
            word: cleaned,
            avoidRect:
              r.width > 0 || r.height > 0
                ? {left: r.left, top: r.top, right: r.right, bottom: r.bottom}
                : undefined,
          };
        }
      }
    }
    return {word: ''};
  }, []);
  const handleToolbarOpenDictionary = useCallback(() => {
    const {word, avoidRect} = getSelectedLookupWordAndRect();
    openDictionaryPopup(word, avoidRect, 'lookup');
  }, [getSelectedLookupWordAndRect, openDictionaryPopup]);
  const lastHighlightColorRef = useRef<string>(
    loadHighlighterSettings().toolbarDots[0]?.hex || DEFAULT_MARKER_HEX
  );
  const [strokeWidth, setStrokeWidth] = useState(2.5);
  const [fontSize, setFontSize] = useState(13);
  const [activeStamp, setActiveStamp] = useState<StampKind>('APPROVED');
  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(
    null
  );
  const [pendingImageAspect, setPendingImageAspect] = useState(2.2);
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [editModal, setEditModal] = useState<
    'none' | 'watermark' | 'pagenumbers' | 'headerfooter' | 'signature' | 'forms'
  >('none');
  const [ocrQueuedImages, setOcrQueuedImages] = useState<OcrQueuedImage[]>([]);
  const [ocrHeaderLangLabel, setOcrHeaderLangLabel] = useState<string>('English');
  const [protectSubMode, setProtectSubMode] = useState<ProtectSubMode>('encrypt');
  const [toolsSubMode, setToolsSubMode] = useState<ToolsSubMode>('compress');
  const [convertSubMode, setConvertSubMode] = useState<ConvertSubMode>('pdf-to-office');

  // Study Notes (Cornell & multi-template) offline state
  const [studyNotebooks, setStudyNotebooks] = useState<StudyNotebook[]>([]);
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [stickersDrawerOpen, setStickersDrawerOpen] = useState(false);
  const [studyVaultOpen, setStudyVaultOpen] = useState(false);
  const [assetsHubTab, setAssetsHubTab] =
    useState<AssetsHubTabId>('study-vault');

  // Stylus Doodle (tablet Pointer Events ink) offline state
  const [stylusActive, setStylusActive] = useState(false);
  const [stylusSettings, setStylusSettings] = useState<StylusSettings>(() =>
    loadStylusSettings()
  );
  const userChoseFingerDrawsRef = useRef(false);
  const [stylusHistory, setStylusHistory] =
    useState<StylusHistoryState>(EMPTY_STYLUS_HISTORY);

  // Handwriting-to-text (100% offline ink recognition) UI state
  const [writeBoxOpen, setWriteBoxOpen] = useState(false);
  const [activeHwEngineLabel, setActiveHwEngineLabel] = useState(
    'Local Tesseract Block-Print Fallback'
  );
  const [hasStrongHwEngine, setHasStrongHwEngine] = useState(false);
  const [hwStatusNote, setHwStatusNote] = useState<string | null>(null);
  const [hwWriteTooLarge, setHwWriteTooLarge] = useState(false);
  const [hwRecognizing, setHwRecognizing] = useState(false);
  const lastAddedTextAnnIdRef = useRef<string | null>(null);
  const [quietInkMarkers, setQuietInkMarkers] = useState<
    import('./types/document').QuietInkMarker[]
  >([]);
  const [drawerSectionRequest, setDrawerSectionRequest] = useState<{
    nonce: number;
    section: DrawerSection;
    scrollToId?: string;
  } | null>(null);
  const [lastFocusedFieldLabel, setLastFocusedFieldLabel] = useState('');
  const lastEditableElRef = useRef<HTMLElement | null>(null);
  const [hwAltPopup, setHwAltPopup] = useState<{
    result: import('./types/document').HandwritingRecognitionResult;
    anchorRect: {left: number; top: number};
    conversionId: string;
    annotationId: string | null;
    strokeIds: string[];
    pageNumber: number;
    surface: 'pdf' | 'notebook';
  } | null>(null);
  const [hwUndoChip, setHwUndoChip] = useState<{
    conversionId: string;
    annotationId: string | null;
    pageNumber: number;
    surface: 'pdf' | 'notebook';
    strokeIds: string[];
    text: string;
  } | null>(null);
  const hwUndoChipRef = useRef<typeof hwUndoChip>(null);
  hwUndoChipRef.current = hwUndoChip;

  useEffect(() => {
    if (!hwUndoChip) return;
    const t = window.setTimeout(() => setHwUndoChip(null), 6500);
    return () => window.clearTimeout(t);
  }, [hwUndoChip]);

  const handwritingSettings =
    preferences.handwritingSettings ?? DEFAULT_HANDWRITING_SETTINGS;

  useEffect(() => {
    void detectHandwritingEngines().then((r) => {
      setActiveHwEngineLabel(r.activeEngineLabel);
      setHasStrongHwEngine(hasStrongRecognizer(r));
    });
  }, []);

  const handleOpenHandwritingSettings = useCallback(() => {
    setFilesDrawerOpen(true);
    setDrawerSectionRequest({
      nonce: Date.now(),
      section: 'settings',
      scrollToId: 'settings-handwriting-section',
    });
  }, []);

  const handleOpenNotebooksDrawer = useCallback(() => {
    setFilesDrawerOpen(true);
    setDrawerSectionRequest({
      nonce: Date.now(),
      section: 'notebooks',
    });
  }, []);

  // Track last focused text input / textarea / contenteditable so Write box
  // inserts into notes, sticky notes, table cells, Cornell fields, templates, or Dictionary search.
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-handwriting-write-box="true"]')) return;
      const isEditable =
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' &&
          !['checkbox', 'radio', 'range', 'color', 'file', 'button', 'submit'].includes(
            (target as HTMLInputElement).type
          )) ||
        target.isContentEditable;
      if (!isEditable) return;
      lastEditableElRef.current = target;
      const label =
        target.getAttribute('aria-label') ||
        target.getAttribute('placeholder') ||
        (target.closest('[data-dictionary-popup]') ? 'Dictionary search' : '') ||
        target.tagName.toLowerCase();
      setLastFocusedFieldLabel(label.slice(0, 32));
    };
    document.addEventListener('focusin', onFocusIn, true);
    return () => document.removeEventListener('focusin', onFocusIn, true);
  }, []);

  const handleUpdateHandwritingSettings = useCallback(
    (patch: Partial<import('./types/document').HandwritingSettings>) => {
      setPreferences((prev) => ({
        ...prev,
        handwritingSettings: {
          ...(prev.handwritingSettings ?? DEFAULT_HANDWRITING_SETTINGS),
          ...patch,
        },
      }));
    },
    []
  );

  const handleInsertFromWriteBox = useCallback((text: string): boolean => {
    const el = lastEditableElRef.current;
    if (!el || !el.isConnected) return false;
    el.focus();
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      const input = el as HTMLInputElement | HTMLTextAreaElement;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      const before = input.value.slice(0, start);
      const after = input.value.slice(end);
      const prefix = before && !/\s$/.test(before) ? ' ' : '';
      const nextVal = `${before}${prefix}${text}${after}`;
      const proto =
        el.tagName === 'TEXTAREA'
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(input, nextVal);
      else input.value = nextVal;
      input.dispatchEvent(new Event('input', {bubbles: true}));
      input.dispatchEvent(new Event('change', {bubbles: true}));
      return true;
    }
    if (el.isContentEditable) {
      document.execCommand('insertText', false, text);
      return true;
    }
    return false;
  }, []);

  const handleConvertStrokesToText = useCallback(
    async (payload: {
      pageNumber: number;
      surface: 'pdf' | 'notebook';
      strokes: StylusStroke[];
      source: 'manual' | 'auto';
      surfaceWidth: number;
      surfaceHeight: number;
      languageOverride?: import('./types/document').HandwritingLanguage;
      caseModeOverride?: import('./types/document').HandwritingCaseMode;
      onAddTextBox: (
        text: string,
        normRect: {x: number; y: number; w: number; h: number},
        fontSizePx: number,
        meta?: {
          handwritingWords?: import('./types/document').HandwritingWordResult[];
          sourceConversionId?: string;
          baselineY?: number;
        }
      ) => void;
      onMarkConverted: (conversionId: string, strokeIds: string[]) => void;
    }) => {
      if (payload.strokes.length === 0) return;

      const strokeIds = payload.strokes.map((s) => s.id);
      const idSet = new Set(strokeIds);

      // Compute tight bounding rect of the target strokes for quiet marker placement
      let minX = 1,
        minY = 1,
        maxX = 0,
        maxY = 0;
      for (const s of payload.strokes) {
        for (const pt of s.points) {
          if (pt.x < minX) minX = pt.x;
          if (pt.y < minY) minY = pt.y;
          if (pt.x > maxX) maxX = pt.x;
          if (pt.y > maxY) maxY = pt.y;
        }
      }
      const normRect = {
        x: Math.max(0.01, minX),
        y: Math.max(0.01, minY),
        w: Math.max(0.14, Math.min(0.92, maxX - minX + 0.04)),
        h: Math.max(0.04, Math.min(0.45, maxY - minY + 0.02)),
      };

      const upsertQuietMarker = (
        marker: import('./types/document').QuietInkMarker
      ) => {
        setQuietInkMarkers((prev) => [
          ...prev.filter(
            (m) =>
              !(
                m.pageNumber === payload.pageNumber &&
                m.surface === payload.surface &&
                m.strokeIds.some((id) => idSet.has(id))
              )
          ),
          marker,
        ]);
      };

      const clearQuietMarkers = () => {
        setQuietInkMarkers((prev) =>
          prev.filter(
            (m) =>
              !(
                m.pageNumber === payload.pageNumber &&
                m.surface === payload.surface &&
                m.strokeIds.some((id) => idSet.has(id))
              )
          )
        );
      };

      setHwRecognizing(true);
      try {
        const curTab = tabsRef.current.find((t) => t.id === activeTabId);
        const pageContextText = (curTab?.annotations ?? [])
          .filter(
            (a) =>
              a.pageNumber === payload.pageNumber &&
              (a.text || a.title)
          )
          .map((a) => `${a.title ?? ''} ${a.text ?? ''}`)
          .join(' ');
        const res = await recognizeStrokes(payload.strokes, {
          language: payload.languageOverride ?? handwritingSettings.language,
          preferredEngine: handwritingSettings.preferredEngine,
          caseMode: payload.caseModeOverride ?? handwritingSettings.caseMode ?? 'preserve',
          pageWords: extractWordsFromText(pageContextText),
          surfaceWidth: payload.surfaceWidth,
          surfaceHeight: payload.surfaceHeight,
          ruledLineHeightPx:
            payload.surface === 'notebook'
              ? preferences.notebookLineHeight
              : undefined,
        });
        const clean = res.text.trim();
        if (!clean) {
          upsertQuietMarker({
            id: `hw-m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            pageNumber: payload.pageNumber,
            surface: payload.surface,
            x: Math.min(0.96, maxX),
            y: Math.max(0.01, minY),
            strokeIds,
            reason: 'failed',
            suggestedFontSizePx: res.suggestedFontSizePx,
            bbox: normRect,
          });
          setHwStatusNote('Kept unreadable ink — tap ? beside ink or write larger.');
          return;
        }

        // In Auto mode, keep low-confidence strokes as ink with an amber dot.
        // In Manual/Lasso/Convert page mode, always show the editable result popup immediately.
        if (payload.source === 'auto' && res.overallConfidence < LOW_CONFIDENCE_THRESHOLD) {
          const firstWordAlts = res.words[0]?.alternatives ?? [];
          upsertQuietMarker({
            id: `hw-m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            pageNumber: payload.pageNumber,
            surface: payload.surface,
            x: Math.min(0.96, maxX),
            y: Math.max(0.01, minY),
            strokeIds,
            reason: 'low-confidence',
            candidateText: clean,
            confidence: res.overallConfidence,
            alternatives: firstWordAlts,
            suggestedFontSizePx: res.suggestedFontSizePx,
            bbox: normRect,
          });
          setHwStatusNote(
            `Uncertain (${Math.round(res.overallConfidence * 100)}%) — kept as ink; tap amber dot.`
          );
          return;
        }

        // Replace ink cleanly in place with editable typed text matching page typography.
        // Keep ink hidden non-destructively so Undo chip / Ctrl+Z restores it atomically.
        clearQuietMarkers();
        setHwStatusNote(`Converted (${Math.round(res.overallConfidence * 100)}%)`);
        const conversionId = `hw-conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        lastAddedTextAnnIdRef.current = null;
        payload.onAddTextBox(clean, normRect, res.suggestedFontSizePx, {
          handwritingWords: res.words,
          sourceConversionId: conversionId,
          baselineY: res.baselineY,
        });
        const createdAnnId = lastAddedTextAnnIdRef.current;
        payload.onMarkConverted(conversionId, strokeIds);
        setHwAltPopup(null);
        setHwUndoChip({
          conversionId,
          annotationId: createdAnnId,
          pageNumber: payload.pageNumber,
          surface: payload.surface,
          strokeIds,
          text: clean,
        });
      } catch (err) {
        upsertQuietMarker({
          id: `hw-m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber: payload.pageNumber,
          surface: payload.surface,
          x: Math.min(0.96, maxX),
          y: Math.max(0.01, minY),
          strokeIds,
          reason: 'failed',
          bbox: normRect,
        });
        setHwStatusNote(
          err instanceof Error
            ? `Recognition issue: ${err.message.slice(0, 48)}`
            : 'Recognition unavailable — kept as ink.'
        );
      } finally {
        setHwRecognizing(false);
      }
    },
    [
      handwritingSettings.language,
      handwritingSettings.preferredEngine,
      preferences.notebookLineHeight,
    ]
  );

  // Step 3: Study Mode & Image Occlusion offline state
  const [studyModeOpen, setStudyModeOpen] = useState(false);
  const [studyState, setStudyState] = useState<DocumentStudyModeState>(() =>
    sanitizeStudyModeState(DEFAULT_STUDY_MODE_STATE)
  );
  const [sprintState, setSprintState] = useState<SprintSessionState>({
    active: false,
    phase: 'focus',
    paused: false,
    totalSeconds: 25 * 60,
    remainingSeconds: 25 * 60,
    sessionCardsReviewed: 0,
    sessionCardsKnew: 0,
    sessionDoubtsCaptured: 0,
  });
  const [occlusionMode, setOcclusionMode] = useState<OcclusionLayerMode>('off');
  const [occlusionColor, setOcclusionColor] = useState<string>(
    OCCLUSION_MASK_COLORS[0]
  );
  const [doubtPopoverOpen, setDoubtPopoverOpen] = useState(false);
  const [unlockedGatekeepers, setUnlockedGatekeepers] = useState<Set<number>>(
    () => new Set()
  );
  const [pendingGatekeeper, setPendingGatekeeper] = useState<{
    rule: GatekeeperPageRule;
    targetPage: number;
  } | null>(null);
  const [breakCueIndex, setBreakCueIndex] = useState(0);

  // Step 5: Ephemeral Laser Pointer (never persisted to PDF or Working Copy)
  const [laserActive, setLaserActive] = useState(false);
  const [laserSettings, setLaserSettings] = useState<LaserPointerSettings>(() =>
    loadLaserSettings()
  );

  // Step 6: 17 Study Templates & Custom Templates Studio (IndexedDB)
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<TemplateDefinition[]>([]);
  const [docTemplateInstances, setDocTemplateInstances] = useState<
    TemplatePageInstance[]
  >([]);

  // Step 7: Exam & Multi-Doc Power Tools (Cheat Sheet, Global Search, Split-Screen, Scanned Snips)
  const [examModalTab, setExamModalTab] = useState<'none' | ExamPowerTab>('none');
  const [docSnips, setDocSnips] = useState<ScannedSnipRecord[]>([]);
  const [snipModeActive, setSnipModeActive] = useState(false);
  const [splitScreenOpen, setSplitScreenOpen] = useState(false);
  const [splitSource, setSplitSource] = useState<SplitScreenSource | null>(null);
  const [vaultFilesForSplit, setVaultFilesForSplit] = useState<VaultFile[]>([]);

  // Step 8: Offline .folio Study Packs & Export Attribution
  const [studyPackModalTab, setStudyPackModalTab] = useState<
    'none' | StudyPackModalTab
  >('none');
  const [pendingFolioFile, setPendingFolioFile] = useState<File | null>(null);

  const studyStateRef = useRef(studyState);
  studyStateRef.current = studyState;
  const unlockedGatekeepersRef = useRef(unlockedGatekeepers);
  unlockedGatekeepersRef.current = unlockedGatekeepers;
  const pendingGatekeeperRef = useRef(pendingGatekeeper);
  pendingGatekeeperRef.current = pendingGatekeeper;
  const getPagePlainTextRef = useRef<
    ((pageNumber: number) => Promise<string>) | null
  >(null);
  const rerenderAllPagesRef = useRef<(() => void) | null>(null);
  const reloadDocumentRef = useRef<(() => Promise<void>) | null>(null);
  const [recentlyClosedTabs, setRecentlyClosedTabs] = useState<
    RecentlyClosedTabEntry[]
  >([]);
  const [recentlyClosedMenuOpen, setRecentlyClosedMenuOpen] = useState(false);
  const [pendingCloseFailTabId, setPendingCloseFailTabId] = useState<
    string | null
  >(null);
  const [ctrlWCapability, setCtrlWCapability] = useState<KeyboardLockCapability>(
    () => detectKeyboardLockSupport()
  );
  const [ctrlWLockGranted, setCtrlWLockGranted] = useState(false);

  const [notesSaveStatus, setNotesSaveStatus] = useState<'saved' | 'saving'>(
    'saved'
  );
  const notesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Working Copies & Persistence (IndexedDB + SHA-256 immutable originals)
  const [workingCopies, setWorkingCopies] = useState<WorkingCopyRecord[]>([]);
  const [workingSnapshots, setWorkingSnapshots] = useState<WorkingCopySnapshot[]>([]);
  const [safetyCheckpoints, setSafetyCheckpoints] = useState<SafetyVaultCheckpoint[]>([]);
  const [showBackupReminder, setShowBackupReminder] = useState(false);
  const [workingCopyModal, setWorkingCopyModal] = useState<
    'none' | WorkingCopyModalTab
  >('none');
  const [workingCopySavedAt, setWorkingCopySavedAt] = useState<number | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const flushAutosaveRef = useRef<(() => void) | null>(null);
  const captureSafetyVaultRef = useRef<
    ((reason: SafetyVaultReason, label?: string) => Promise<SafetyVaultCheckpoint | null>) | null
  >(null);
  const preRestoreUndoRef = useRef<{
    copyId: string;
    payload: WorkingCopySnapshotPayload;
  } | null>(null);
  const lastEditSourceRef = useRef<'canvas' | 'template'>('canvas');
  const [templateHistoryState, setTemplateHistoryState] = useState<{
    instanceId: string;
    canUndo: boolean;
    canRedo: boolean;
  }>({instanceId: '', canUndo: false, canRedo: false});

  // Automatic PWA updates (non-interrupting banner + safe flush & vault checkpoint before reload)
  const [appUpdateState, setAppUpdateState] = useState<AppUpdateState>(() =>
    getAppUpdateState()
  );
  const {showExitPrompt} = useDoubleBackExit({
    windowMs: 2500,
    onInterceptBack: () => {
      if (fontPickerOpen) {
        setFontPickerOpen(false);
        return true;
      }
      if (filesDrawerOpen) {
        setFilesDrawerOpen(false);
        return true;
      }
      return false;
    },
    onBeforeExit: () => {
      flushAutosaveRef.current?.();
    },
  });
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  useEffect(() => {
    return subscribeAppUpdateState((next) => {
      setAppUpdateState(next);
      if (next.status === 'update-ready') {
        setUpdateBannerDismissed(false);
      }
    });
  }, []);

  const handleReloadForUpdate = useCallback(async () => {
    try {
      flushAutosaveRef.current?.();
      await captureSafetyVaultRef.current?.('before-update', 'Before App Update');
    } catch {
      // Never block update reload if checkpoint fails
    }
    await applyPendingUpdateAndReload();
  }, []);

  useEffect(() => {
    const onTemplateEdited = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          instanceId: string;
          canUndo: boolean;
          canRedo: boolean;
        }>
      ).detail;
      if (!detail) return;
      lastEditSourceRef.current = 'template';
      setTemplateHistoryState({
        instanceId: detail.instanceId,
        canUndo: Boolean(detail.canUndo),
        canRedo: Boolean(detail.canRedo),
      });
    };
    window.addEventListener('ff-template-edited', onTemplateEdited);
    return () => {
      window.removeEventListener('ff-template-edited', onTemplateEdited);
    };
  }, []);

  useEffect(() => {
    lastEditSourceRef.current = 'canvas';
    setTemplateHistoryState({instanceId: '', canUndo: false, canRedo: false});
  }, [activeTabId]);
  const [vaultLibraryFiles, setVaultLibraryFiles] = useState<VaultFile[]>([]);
  const [vaultLibraryFolders, setVaultLibraryFolders] = useState<VaultFolder[]>([]);
  const [syncSettings, setSyncSettings] = useState<SyncSettingsState>(() =>
    loadSyncSettings()
  );
  const [syncPassphrase, setSyncPassphrase] = useState('');
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    'idle' | 'syncing' | 'error' | 'paused' | 'conflict'
  >('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflictItem[]>(() =>
    loadSyncConflicts()
  );
  const [storageQuotaStatus, setStorageQuotaStatus] =
    useState<StorageQuotaStatus | null>(null);
  const [notebookStateRev, setNotebookStateRev] = useState(0);
  const [textEditHistory, setTextEditHistory] = useState<TextEditHistoryEntry[]>([]);
  const [textEditFormat, setTextEditFormat] = useState<TextEditFormatStyle>(() => ({
    ...DEFAULT_TEXT_EDIT_FORMAT,
    fontFamily: preferences.defaultWritingFont ?? DEFAULT_TEXT_EDIT_FORMAT.fontFamily,
  }));
  const [selectedTextAnnId, setSelectedTextAnnId] = useState<string | null>(null);
  const [formatPainterStyle, setFormatPainterStyle] =
    useState<TextEditFormatStyle | null>(null);
  const pageGroupedLinesRef = useRef<Map<number, GroupedPdfTextLine[]>>(new Map());
  const getReflowPageDataRef = useRef<
    ((pageNumber: number) => ReflowPageData | undefined) | null
  >(null);
  const notebookDocStateRef = useRef<NotebookDocState | null>(null);
  const exportNotebookPdfRef = useRef<(() => Promise<void>) | null>(null);
  const persistRequestedRef = useRef(false);
  const skipNextCopyAutosaveRef = useRef(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const isOnline = useOnlineStatus();

  const openFileInputRef = useRef<HTMLInputElement | null>(null);
  const insertPdfInputRef = useRef<HTMLInputElement | null>(null);
  const insertImgInputRef = useRef<HTMLInputElement | null>(null);
  const insertMenuRef = useRef<HTMLDivElement | null>(null);
  const signFormsMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const desktopToolbarRef = useRef<HTMLDivElement | null>(null);
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const [tabScrollArrows, setTabScrollArrows] = useState<{
    left: boolean;
    right: boolean;
  }>({left: false, right: false});

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;

  const updateTabScrollArrows = useCallback(() => {
    const el = tabStripRef.current;
    if (!el) {
      setTabScrollArrows({left: false, right: false});
      return;
    }
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setTabScrollArrows((prev) =>
      prev.left === left && prev.right === right ? prev : {left, right}
    );
  }, []);

  useEffect(() => {
    updateTabScrollArrows();
    const id = window.requestAnimationFrame(updateTabScrollArrows);
    return () => window.cancelAnimationFrame(id);
  }, [tabs.length, toolbarWidth, showStartScreen, updateTabScrollArrows]);

  const vaultRefreshSeqRef = useRef(0);

  const refreshVaultLibrary = useCallback(async () => {
    const seq = ++vaultRefreshSeqRef.current;
    try {
      const [fList, fldList] = await Promise.all([
        listVaultFiles(),
        listFolders(),
      ]);
      if (seq !== vaultRefreshSeqRef.current) return;
      setVaultLibraryFiles(fList);
      setVaultLibraryFolders(fldList);
    } catch {
      // ignore if IndexedDB unavailable
    }
  }, []);

  useEffect(() => {
    void refreshVaultLibrary();
  }, [refreshVaultLibrary]);

  const notify = useCallback(
    (
      kind: 'success' | 'error' | 'info',
      title: string,
      detail?: string,
      opts?: {actionLabel?: string; onAction?: () => void; durationMs?: number}
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          kind,
          title,
          detail,
          actionLabel: opts?.actionLabel,
          onAction: opts?.onAction,
          durationMs: opts?.durationMs,
        },
      ]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, opts?.durationMs ?? preferencesRef.current.toastDurationMs ?? 4200);
    },
    []
  );

  // Stage 2: Migrate any legacy localStorage stylus ink into IndexedDB on startup
  // and surface any ink/settings storage failure visibly (never swallow errors).
  useEffect(() => {
    let lastErrorKey = '';
    let lastErrorAt = 0;
    const unsubscribe = subscribeStylusSaveError((err) => {
      const key = `${err.scope}:${err.message}`;
      const now = Date.now();
      if (key === lastErrorKey && now - lastErrorAt < 4000) return;
      lastErrorKey = key;
      lastErrorAt = now;
      notify(
        'error',
        err.scope === 'migration'
          ? 'Old ink migration failed'
          : err.scope === 'settings'
            ? 'Pen settings not saved'
            : 'Ink not saved',
        err.message,
        {durationMs: 8000}
      );
    });
    void migrateLegacyLocalStorageInkToIdb();
    return unsubscribe;
  }, [notify]);

  const logHistory = useCallback(
    (
      operation: string,
      sourceName: string,
      outputName: string,
      sourceSize: number,
      outputSize: number
    ) => {
      const entryData = {
        operation,
        sourceName,
        outputName,
        sourceSize,
        outputSize,
      };
      setSessionHistoryEntries((prev) => [
        {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
          ...entryData,
        },
        ...prev.slice(0, 99),
      ]);
      void addHistoryEntry(entryData).catch(() => {
        // ignore if IndexedDB is unavailable
      });
    },
    []
  );

  // Load saved signatures & study notebooks from local offline storage
  useEffect(() => {
    void listSignatures()
      .then(setSavedSignatures)
      .catch(() => {
        // ignore
      });
    void loadAllStudyNotebooks(listStudyNotesFromDb)
      .then((loaded) => {
        setStudyNotebooks(loaded);
      })
      .catch(() => {
        // ignore
      });
    void listCustomTemplates()
      .then(setCustomTemplates)
      .catch(() => {
        // ignore
      });
    void loadAndRegisterAllCustomFonts().catch(() => {
      // ignore
    });
    void loadStudyPresetDropInFonts().catch(() => {
      // ignore
    });
    const unsubCustomFonts = subscribeCustomFonts(() => {
      setCustomFontsVersion((v) => v + 1);
    });
    return () => {
      unsubCustomFonts();
      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current);
    };
  }, []);

  // Theme & Performance Mode sync
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const dark =
        preferences.theme === 'dark' ||
        (preferences.theme === 'system' && media.matches);
      root.classList.toggle('dark', dark);
    };

    applyTheme();
    root.classList.toggle('ff-perf-mode', Boolean(preferences.performanceMode));
    root.classList.toggle('ff-reduced-motion', Boolean(preferences.reducedMotion));
    root.dataset.accent = preferences.accentColor ?? 'red';
    root.dataset.uiScale = String(preferences.uiScale ?? 1);
    media.addEventListener('change', applyTheme);
    if (prefsSaveTimerRef.current !== null) {
      window.clearTimeout(prefsSaveTimerRef.current);
    }
    prefsSaveTimerRef.current = window.setTimeout(() => {
      prefsSaveTimerRef.current = null;
      savePreferences(preferencesRef.current);
    }, 250);
    return () => {
      media.removeEventListener('change', applyTheme);
      if (prefsSaveTimerRef.current !== null) {
        window.clearTimeout(prefsSaveTimerRef.current);
        prefsSaveTimerRef.current = null;
      }
    };
  }, [preferences]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const openPdfBytesInTab = useCallback(
    async (
      name: string,
      bytes: Uint8Array,
      markDirty = false,
      vaultFileId?: string,
      restoreOpts?: {
        isNotebookPdf?: boolean;
        initialPage?: number;
        initialScrollTop?: number;
        initialScrollOffsetRatio?: number;
        initialZoom?: number;
        initialFitMode?: 'custom' | 'width' | 'page';
        initialViewMode?: ViewMode;
        initialReadingFilter?: ReadingFilter;
        activeCopyId?: string;
        notebookMode?: boolean;
        initialPageIds?: string[];
        folderId?: string | null;
      }
    ) => {
      const check = validatePdfBytes(bytes);
      if (!check.valid) {
        notify('error', `Cannot open "${name}"`, check.error);
        return;
      }
      try {
        const immutableInput = bytes.slice();
        const resolved = await resolveWorkingCopyForPdf(immutableInput, name);
        const targetCopy =
          (restoreOpts?.activeCopyId
            ? resolved.allCopies.find((c) => c.id === restoreOpts.activeCopyId)
            : null) ?? resolved.activeCopy;
        const workingBytes = targetCopy.mutatedPdfBytes
          ? targetCopy.mutatedPdfBytes.slice()
          : resolved.originalBytes.slice();
        const numPages = await getPdfPageCount(workingBytes);
        const posKey = docPositionKey(name, workingBytes.byteLength);
        const recentMatch = await getRecentDocumentByHash(resolved.contentHash);
        const savedPage =
          restoreOpts?.initialPage ??
          recentMatch?.lastPage ??
          (resolved.matchedExisting && targetCopy.studyProgress?.lastPage
            ? targetCopy.studyProgress.lastPage
            : (preferences.lastPositions[posKey] ?? 1));
        const startPage = Math.max(1, Math.min(numPages, savedPage));
        const startScrollTop =
          restoreOpts?.initialScrollTop ?? recentMatch?.scrollTop ?? 0;
        const startScrollRatio =
          restoreOpts?.initialScrollOffsetRatio ??
          recentMatch?.scrollOffsetRatio ??
          0;
        const defaultZoomPreset = preferencesRef.current.defaultZoomPreset ?? 'fit-width';
        const fallbackZoom =
          defaultZoomPreset === '100'
            ? 1.0
            : defaultZoomPreset === '125'
              ? 1.25
              : defaultZoomPreset === '150'
                ? 1.5
                : 1.0;
        const fallbackFitMode: 'custom' | 'width' | 'page' =
          defaultZoomPreset === 'fit-page'
            ? 'page'
            : defaultZoomPreset === 'fit-width'
              ? 'width'
              : 'custom';
        const startZoom = restoreOpts?.initialZoom ?? recentMatch?.zoom ?? fallbackZoom;
        const startFitMode =
          restoreOpts?.initialFitMode ?? recentMatch?.fitMode ?? fallbackFitMode;
        const startViewMode =
          restoreOpts?.initialViewMode ??
          recentMatch?.viewMode ??
          preferencesRef.current.defaultViewMode ??
          'continuous';
        const startFilter =
          restoreOpts?.initialReadingFilter ??
          recentMatch?.readingFilter ??
          'normal';
        const isNotebookPdf = Boolean(
          restoreOpts?.isNotebookPdf ?? recentMatch?.isNotebookPdf
        );

        if (resolved.matchedExisting) {
          saveNotebookDocState(posKey, targetCopy.notebookDocState);
          saveDocumentStylusStrokes(posKey, targetCopy.stylusStrokes);
          const extraStudy = targetCopy.studyProgress?.extra?.studyMode as
            | Partial<DocumentStudyModeState>
            | undefined;
          if (extraStudy) {
            saveDocumentStudyMode(posKey, sanitizeStudyModeState(extraStudy));
          }
          const extraSnips = targetCopy.studyProgress?.extra?.snips as
            | ScannedSnipRecord[]
            | undefined;
          if (Array.isArray(extraSnips)) {
            saveDocumentSnips(posKey, extraSnips);
          }
          setNotebookStateRev((r) => r + 1);
        }

        const now = Date.now();
        const newTabId = `doc-${now}-${Math.random().toString(36).slice(2, 7)}`;
        const resolvedPageIds = ensureDocumentPageIds(
          restoreOpts?.initialPageIds ?? targetCopy.pageIds,
          numPages
        );
        const stamped = stampMissingPageIds(
          resolvedPageIds,
          targetCopy.annotations ?? [],
          targetCopy.pageReflowShifts
        );
        const newTab: DocumentTab = {
          id: newTabId,
          vaultFileId,
          name,
          bytes: workingBytes,
          originalBytes: resolved.originalBytes,
          contentHash: resolved.contentHash,
          activeCopyId: targetCopy.id,
          copyViewMode: 'copy',
          numPages,
          pageIds: resolvedPageIds,
          currentPage: startPage,
          initialScrollTop: startScrollTop,
          initialScrollOffsetRatio: startScrollRatio,
          isNotebookPdf,
          zoom: startZoom,
          fitMode: startFitMode,
          viewMode: startViewMode,
          readingFilter: startFilter,
          bookmarks: targetCopy.studyProgress?.bookmarks ?? [],
          bookmarkItems: reconcileBookmarkItems(
            targetCopy.studyProgress?.bookmarks ?? [],
            targetCopy.studyProgress?.bookmarkItems
          ),
          annotations: stamped.annotations,
          pageReflowShifts:
            Object.keys(stamped.pageReflowShifts).length > 0
              ? stamped.pageReflowShifts
              : undefined,
          undoStack: [],
          redoStack: [],
          hideAnnotations: false,
          isDirty: markDirty,
          version: 1,
        };
        tabScrollMapRef.current[newTabId] = {
          pageNumber: startPage,
          scrollTop: startScrollTop,
          scrollOffsetRatio: startScrollRatio,
        };
        lastOpenedMapRef.current[resolved.contentHash] = now;
        lastModifiedMapRef.current[resolved.contentHash] =
          targetCopy.updatedAt || now;
        if (typeof restoreOpts?.notebookMode === 'boolean') {
          setPreferences((prev) => ({
            ...prev,
            notebookMode: restoreOpts.notebookMode!,
          }));
        }
        skipNextCopyAutosaveRef.current = true;
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        setWorkingCopies(resolved.allCopies);
        setWorkingCopySavedAt(targetCopy.updatedAt);
        setTextEditHistory(targetCopy.textEditHistory ?? []);
        setShowStartScreen(false);
        setSelectedPages([]);
        setRangeInput('');
        if (!restoreOpts) {
          const defTool = preferencesRef.current.defaultToolOnOpen ?? 'select';
          if (defTool === 'stylus') {
            setStylusActive(true);
            setLaserActive(false);
            setActiveTool('select');
          } else {
            setStylusActive(false);
            setLaserActive(false);
            setActiveTool(defTool);
          }
        }

        // Register immediately in vaultDb so Start screen & Files → Library always show this PDF
        let registeredVaultId = vaultFileId;
        try {
          const registered = await registerPdfInVault({
            name,
            bytes: workingBytes,
            contentHash: resolved.contentHash,
            source: isNotebookPdf ? 'created' : markDirty ? 'created' : 'imported',
            vaultFileId,
            folderId: restoreOpts?.folderId,
          });
          registeredVaultId = registered.id;
          setTabs((prev) =>
            prev.map((t) =>
              t.id === newTabId ? {...t, vaultFileId: registered.id} : t
            )
          );
          void refreshVaultLibrary();
        } catch {
          // Non-fatal if IndexedDB vault write fails
        }

        // Persist in Recent Documents immediately (never auto-evicted)
        await upsertRecentDocument({
          contentHash: resolved.contentHash,
          name,
          numPages,
          lastPage: startPage,
          scrollTop: startScrollTop,
          scrollOffsetRatio: startScrollRatio,
          zoom: startZoom,
          fitMode: startFitMode,
          viewMode: startViewMode,
          readingFilter: startFilter,
          notebookMode:
            typeof restoreOpts?.notebookMode === 'boolean'
              ? restoreOpts.notebookMode
              : preferencesRef.current.notebookMode,
          activeCopyId: targetCopy.id,
          vaultFileId: registeredVaultId,
          isNotebookPdf,
          lastOpenedAt: now,
          lastModifiedAt: targetCopy.updatedAt || now,
        });
        setRecentDocs(await listRecentDocuments());

        if (resolved.matchedExisting && !restoreOpts?.isNotebookPdf) {
          const editCount =
            targetCopy.annotations.length + targetCopy.stylusStrokes.length;
          notify(
            'info',
            `Restored "${targetCopy.name}"`,
            editCount > 0
              ? `Resumed at page ${startPage} · ${editCount} saved edit${editCount === 1 ? '' : 's'} loaded.`
              : `Resumed at page ${startPage} · original preserved read-only.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('encrypt') || msg.toLowerCase().includes('password')) {
          setRibbonTab('protect');
          setProtectSubMode('unlock');
          notify(
            'info',
            `"${name}" is password-protected`,
            'Use Protect → Unlock PDF with your authorized password to open it.'
          );
        } else {
          notify(
            'error',
            `Failed to load "${name}"`,
            msg || 'PDF appears corrupted. Try Tools → Repair PDF.'
          );
        }
      }
    },
    [notify, preferences.lastPositions]
  );

  // Build & flush active session snapshot (open tabs, active tab, exact page + scroll + view settings)
  const buildCurrentSessionTabs = useCallback((): {
    openTabs: PersistedTabEntry[];
    activeId: string | null;
  } => {
    const live = getLiveScrollPositionRef.current?.();
    if (live) {
      tabScrollMapRef.current[live.tabId] = {
        pageNumber: live.pageNumber,
        scrollTop: live.scrollTop,
        scrollOffsetRatio: live.scrollOffsetRatio,
      };
    }
    const now = Date.now();
    const persistedTabs: PersistedTabEntry[] = tabsRef.current
      .filter((t) => Boolean(t.contentHash))
      .map((t) => {
        const sc = tabScrollMapRef.current[t.id];
        const hash = t.contentHash!;
        return {
          tabId: t.id,
          contentHash: hash,
          name: t.name,
          activeCopyId: t.activeCopyId ?? '',
          vaultFileId: t.vaultFileId,
          currentPage: Math.max(
            1,
            Math.min(t.numPages || 1, sc?.pageNumber || t.currentPage || 1)
          ),
          numPages: Math.max(1, t.numPages || 1),
          scrollTop: Math.max(0, Math.round(sc?.scrollTop ?? t.initialScrollTop ?? 0)),
          scrollOffsetRatio: Math.max(
            0,
            Math.min(0.99, sc?.scrollOffsetRatio ?? t.initialScrollOffsetRatio ?? 0)
          ),
          zoom: t.zoom,
          fitMode: t.fitMode,
          viewMode: t.viewMode,
          readingFilter: t.readingFilter,
          notebookMode: preferencesRef.current.notebookMode,
          copyViewMode: t.copyViewMode ?? 'copy',
          isNotebookPdf: t.isNotebookPdf,
          lastOpenedAt: lastOpenedMapRef.current[hash] || now,
          lastModifiedAt: lastModifiedMapRef.current[hash] || now,
        };
      });
    return {
      openTabs: persistedTabs,
      activeId: activeTabIdRef.current,
    };
  }, []);

  const sessionFlushTimerRef = useRef<number | null>(null);

  const flushSessionStateNow = useCallback(
    (syncOnly = false) => {
      if (!sessionRestoredRef.current) return;
      const {openTabs, activeId} = buildCurrentSessionTabs();
      saveSessionSnapshotSync(openTabs, activeId);
      if (!syncOnly) {
        void saveSessionSnapshot(openTabs, activeId);
      }
      const activePersisted = openTabs.find((t) => t.tabId === activeId);
      if (activePersisted && !syncOnly) {
        const entry: RecentDocumentRecord = {
          contentHash: activePersisted.contentHash,
          name: activePersisted.name,
          numPages: activePersisted.numPages,
          lastPage: activePersisted.currentPage,
          scrollTop: activePersisted.scrollTop,
          scrollOffsetRatio: activePersisted.scrollOffsetRatio,
          zoom: activePersisted.zoom,
          fitMode: activePersisted.fitMode,
          viewMode: activePersisted.viewMode,
          readingFilter: activePersisted.readingFilter,
          notebookMode: activePersisted.notebookMode,
          activeCopyId: activePersisted.activeCopyId,
          vaultFileId: activePersisted.vaultFileId,
          isNotebookPdf: activePersisted.isNotebookPdf,
          lastOpenedAt: activePersisted.lastOpenedAt,
          lastModifiedAt: activePersisted.lastModifiedAt,
        };
        void upsertRecentDocument(entry)
          .then(() => listRecentDocuments())
          .then((list) => setRecentDocs(list));
      }
    },
    [buildCurrentSessionTabs]
  );

  const flushSessionState = useCallback(
    (syncOnly = false) => {
      if (!sessionRestoredRef.current) return;
      if (syncOnly) {
        if (sessionFlushTimerRef.current !== null) {
          window.clearTimeout(sessionFlushTimerRef.current);
          sessionFlushTimerRef.current = null;
        }
        flushSessionStateNow(true);
        return;
      }
      if (sessionFlushTimerRef.current !== null) {
        window.clearTimeout(sessionFlushTimerRef.current);
      }
      sessionFlushTimerRef.current = window.setTimeout(() => {
        sessionFlushTimerRef.current = null;
        flushSessionStateNow(false);
      }, 450);
    },
    [flushSessionStateNow]
  );

  // Keyboard Lock API lifecycle for Ctrl+W in Chromium fullscreen / installed PWA (honest fallback otherwise)
  useEffect(() => {
    let active = true;
    const syncKeyboardLock = async () => {
      const cap = detectKeyboardLockSupport();
      if (!active) return;
      setCtrlWCapability(cap);
      if (cap.ctrlWInterceptable) {
        const granted = await tryAcquireCtrlWKeyboardLock();
        if (active) setCtrlWLockGranted(granted);
      } else {
        releaseCtrlWKeyboardLock();
        setCtrlWLockGranted(false);
      }
    };
    void syncKeyboardLock();
    document.addEventListener('fullscreenchange', syncKeyboardLock);
    return () => {
      active = false;
      document.removeEventListener('fullscreenchange', syncKeyboardLock);
      releaseCtrlWKeyboardLock();
    };
  }, []);

  // Crash- & close-safe listeners: visibilitychange, pagehide, beforeunload (warn ONLY when unsaved changes exist)
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushSessionState(true);
      }
    };
    const onPageHide = () => {
      flushSessionState(true);
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      flushSessionState(true);
      if (shouldWarnBeforeUnload(tabsRef.current)) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [flushSessionState]);

  // Keep session snapshot synced whenever open tabs, active tab, page, zoom, view, or edits change
  useEffect(() => {
    if (!sessionRestoredRef.current) return;
    if (activeTab?.contentHash) {
      lastOpenedMapRef.current[activeTab.contentHash] = Date.now();
      if (activeTab.isDirty || activeTab.version > 1) {
        lastModifiedMapRef.current[activeTab.contentHash] = Date.now();
      }
    }
    flushSessionState(false);
  }, [
    tabs.length,
    activeTabId,
    activeTab?.currentPage,
    activeTab?.zoom,
    activeTab?.fitMode,
    activeTab?.viewMode,
    activeTab?.readingFilter,
    activeTab?.copyViewMode,
    activeTab?.version,
    activeTab?.annotations.length,
    preferences.notebookMode,
    flushSessionState,
  ]);

  // Handle debounced (~450ms) exact vertical scroll position updates from PdfReader
  const handleReaderScrollPositionChange = useCallback(
    (info: {
      tabId: string;
      pageNumber: number;
      scrollTop: number;
      scrollOffsetRatio: number;
    }) => {
      tabScrollMapRef.current[info.tabId] = {
        pageNumber: info.pageNumber,
        scrollTop: info.scrollTop,
        scrollOffsetRatio: info.scrollOffsetRatio,
      };
      flushSessionState(false);
    },
    [flushSessionState]
  );

  // Boot: request persistent storage, automatically restore previously open tabs & exact scroll position,
  // and only open FolioForge-Guide.pdf on first-ever visit (no saved session & no recent documents).
  useEffect(() => {
    let mounted = true;
    async function bootSessionOrSample() {
      try {
        void requestPersistentStorage();
        const [savedSession, savedRecents] = await Promise.all([
          loadSessionSnapshot(),
          listRecentDocuments(),
        ]);
        if (!mounted) return;
        setRecentDocs(savedRecents);

        if (savedSession && savedSession.openTabs.length > 0) {
          const restoredTabs: DocumentTab[] = [];
          let activeAllCopies: WorkingCopyRecord[] = [];
          let activeUpdatedAt = Date.now();
          let activeTextHistory: TextEditHistoryEntry[] = [];
          let activeNotebookModePref: boolean | null = null;

          for (const pt of savedSession.openTabs) {
            const origRec = await getOriginalPdfByHash(pt.contentHash);
            if (!origRec) continue;
            const copies = await listWorkingCopiesForHash(pt.contentHash);
            let targetCopy =
              (pt.activeCopyId
                ? copies.find((c) => c.id === pt.activeCopyId)
                : null) ?? copies[0];
            if (!targetCopy) {
              const resolved = await resolveWorkingCopyForPdf(
                origRec.bytes,
                pt.name
              );
              targetCopy = resolved.activeCopy;
            }
            const workingBytes = targetCopy.mutatedPdfBytes
              ? targetCopy.mutatedPdfBytes.slice()
              : origRec.bytes.slice();
            const numPages = await getPdfPageCount(workingBytes);
            const safePage = Math.max(1, Math.min(numPages, pt.currentPage || 1));
            const posKey = docPositionKey(pt.name, workingBytes.byteLength);
            saveNotebookDocState(posKey, targetCopy.notebookDocState);
            saveDocumentStylusStrokes(posKey, targetCopy.stylusStrokes);
            const extraStudy = targetCopy.studyProgress?.extra?.studyMode as
              | Partial<DocumentStudyModeState>
              | undefined;
            if (extraStudy) {
              saveDocumentStudyMode(posKey, sanitizeStudyModeState(extraStudy));
            }
            const extraSnips = targetCopy.studyProgress?.extra?.snips as
              | ScannedSnipRecord[]
              | undefined;
            if (Array.isArray(extraSnips)) {
              saveDocumentSnips(posKey, extraSnips);
            }

            const tabObj: DocumentTab = {
              id: pt.tabId,
              vaultFileId: pt.vaultFileId,
              name: pt.name,
              bytes: workingBytes,
              originalBytes: origRec.bytes,
              contentHash: pt.contentHash,
              activeCopyId: targetCopy.id,
              copyViewMode: pt.copyViewMode ?? 'copy',
              numPages,
              currentPage: safePage,
              initialScrollTop: pt.scrollTop ?? 0,
              initialScrollOffsetRatio: pt.scrollOffsetRatio ?? 0,
              isNotebookPdf: pt.isNotebookPdf,
              zoom: pt.zoom || 1.0,
              fitMode: pt.fitMode || 'width',
              viewMode: pt.viewMode || 'continuous',
              readingFilter: pt.readingFilter || 'normal',
              bookmarks: targetCopy.studyProgress?.bookmarks ?? [],
              bookmarkItems: reconcileBookmarkItems(
                targetCopy.studyProgress?.bookmarks ?? [],
                targetCopy.studyProgress?.bookmarkItems
              ),
              annotations: targetCopy.annotations ?? [],
              pageReflowShifts: targetCopy.pageReflowShifts,
              pageIds: targetCopy.pageIds,
              undoStack: [],
              redoStack: [],
              hideAnnotations: false,
              isDirty: false,
              version: 1,
            };
            restoredTabs.push(tabObj);
            tabScrollMapRef.current[pt.tabId] = {
              pageNumber: safePage,
              scrollTop: pt.scrollTop ?? 0,
              scrollOffsetRatio: pt.scrollOffsetRatio ?? 0,
            };
            lastOpenedMapRef.current[pt.contentHash] = pt.lastOpenedAt || Date.now();
            lastModifiedMapRef.current[pt.contentHash] =
              pt.lastModifiedAt || targetCopy.updatedAt || Date.now();

            if (pt.tabId === savedSession.activeTabId) {
              activeAllCopies = copies.length > 0 ? copies : [targetCopy];
              activeUpdatedAt = targetCopy.updatedAt;
              activeTextHistory = targetCopy.textEditHistory ?? [];
              activeNotebookModePref = Boolean(pt.notebookMode);
            }
          }

          if (!mounted) return;
          if (restoredTabs.length > 0) {
            const resolvedActive =
              restoredTabs.find((t) => t.id === savedSession.activeTabId) ??
              restoredTabs[0];
            if (activeAllCopies.length === 0 && resolvedActive.contentHash) {
              activeAllCopies = await listWorkingCopiesForHash(
                resolvedActive.contentHash
              );
            }
            if (activeNotebookModePref !== null) {
              setPreferences((prev) => ({
                ...prev,
                notebookMode: activeNotebookModePref!,
              }));
            }
            skipNextCopyAutosaveRef.current = true;
            setTabs(restoredTabs);
            setActiveTabId(resolvedActive.id);
            setShowStartScreen(preferencesRef.current.startupBehavior === 'start-screen');
            setWorkingCopies(activeAllCopies);
            setWorkingCopySavedAt(activeUpdatedAt);
            setTextEditHistory(activeTextHistory);
            sessionRestoredRef.current = true;
            return;
          }
        }

        // If the user explicitly closed all tabs previously but has Recent Documents,
        // stay calmly on the Start Screen showing their Recent Documents instead of forcing the sample guide.
        if (savedRecents.length > 0) {
          setShowStartScreen(true);
          sessionRestoredRef.current = true;
          return;
        }

        // First-ever visit: generate and open the friendly local FolioForge-Guide.pdf
        const sampleBytes = await createSamplePdf();
        if (!mounted) return;
        const resolved = await resolveWorkingCopyForPdf(
          sampleBytes,
          'FolioForge-Guide.pdf',
          {
            studyProgress: {
              ...createEmptyStudyProgress(),
              bookmarks: [1],
            },
          }
        );
        if (!mounted) return;
        const workingBytes = resolved.activeCopy.mutatedPdfBytes
          ? resolved.activeCopy.mutatedPdfBytes.slice()
          : resolved.originalBytes.slice();
        const numPages = await getPdfPageCount(workingBytes);
        const posKey = docPositionKey('FolioForge-Guide.pdf', workingBytes.byteLength);
        if (resolved.matchedExisting) {
          saveNotebookDocState(posKey, resolved.activeCopy.notebookDocState);
          saveDocumentStylusStrokes(posKey, resolved.activeCopy.stylusStrokes);
          const extraStudy = resolved.activeCopy.studyProgress?.extra?.studyMode as
            | Partial<DocumentStudyModeState>
            | undefined;
          if (extraStudy) {
            saveDocumentStudyMode(posKey, sanitizeStudyModeState(extraStudy));
          }
          const extraSnips = resolved.activeCopy.studyProgress?.extra?.snips as
            | ScannedSnipRecord[]
            | undefined;
          if (Array.isArray(extraSnips)) {
            saveDocumentSnips(posKey, extraSnips);
          }
        }
        const now = Date.now();
        const startPage = Math.max(
          1,
          Math.min(numPages, resolved.activeCopy.studyProgress?.lastPage ?? 1)
        );
        const initial: DocumentTab = {
          id: 'sample-doc-1',
          name: 'FolioForge-Guide.pdf',
          bytes: workingBytes,
          originalBytes: resolved.originalBytes,
          contentHash: resolved.contentHash,
          activeCopyId: resolved.activeCopy.id,
          copyViewMode: 'copy',
          numPages,
          currentPage: startPage,
          initialScrollTop: 0,
          initialScrollOffsetRatio: 0,
          zoom: 1.0,
          fitMode: 'width',
          viewMode: 'continuous',
          readingFilter: 'normal',
          bookmarks: resolved.activeCopy.studyProgress?.bookmarks ?? [1],
          annotations: resolved.activeCopy.annotations ?? [],
          pageReflowShifts: resolved.activeCopy.pageReflowShifts,
          undoStack: [],
          redoStack: [],
          hideAnnotations: false,
          isDirty: false,
          version: 1,
        };
        lastOpenedMapRef.current[resolved.contentHash] = now;
        lastModifiedMapRef.current[resolved.contentHash] =
          resolved.activeCopy.updatedAt || now;
        skipNextCopyAutosaveRef.current = true;
        setTabs([initial]);
        setActiveTabId(initial.id);
        setWorkingCopies(resolved.allCopies);
        setWorkingCopySavedAt(resolved.activeCopy.updatedAt);
        setTextEditHistory(resolved.activeCopy.textEditHistory ?? []);
        try {
          const regSample = await registerPdfInVault({
            name: initial.name,
            bytes: workingBytes,
            contentHash: resolved.contentHash,
            source: 'imported',
          });
          initial.vaultFileId = regSample.id;
          void refreshVaultLibrary();
        } catch {
          // ignore
        }
        await upsertRecentDocument({
          contentHash: resolved.contentHash,
          name: initial.name,
          numPages,
          lastPage: startPage,
          scrollTop: 0,
          scrollOffsetRatio: 0,
          zoom: 1.0,
          fitMode: 'width',
          viewMode: 'continuous',
          readingFilter: 'normal',
          notebookMode: preferencesRef.current.notebookMode,
          activeCopyId: resolved.activeCopy.id,
          vaultFileId: initial.vaultFileId,
          lastOpenedAt: now,
          lastModifiedAt: resolved.activeCopy.updatedAt || now,
        });
        const recents = await listRecentDocuments();
        if (mounted) {
          setRecentDocs(recents);
          sessionRestoredRef.current = true;
        }
      } catch (err) {
        sessionRestoredRef.current = true;
        if (mounted) {
          notify(
            'error',
            'Session restore failed',
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    }
    void bootSessionOrSample();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reopen a document from Recent Documents directly at its saved page, scroll & view state
  const handleReopenRecentDoc = useCallback(
    async (entry: RecentDocumentRecord) => {
      const existing = tabsRef.current.find(
        (t) => t.contentHash && t.contentHash === entry.contentHash
      );
      if (existing) {
        setActiveTabId(existing.id);
        setShowStartScreen(false);
        setRibbonTab('home');
        return;
      }
      const orig = await getOriginalPdfByHash(entry.contentHash);
      if (!orig) {
        notify(
          'error',
          `Original PDF for "${entry.name}" is no longer in local storage`,
          'You can re-open the file from your device.'
        );
        return;
      }
      await openPdfBytesInTab(entry.name, orig.bytes, false, entry.vaultFileId, {
        isNotebookPdf: entry.isNotebookPdf,
        initialPage: entry.lastPage,
        initialScrollTop: entry.scrollTop,
        initialScrollOffsetRatio: entry.scrollOffsetRatio,
        initialZoom: entry.zoom,
        initialFitMode: entry.fitMode,
        initialViewMode: entry.viewMode,
        initialReadingFilter: entry.readingFilter,
        activeCopyId: entry.activeCopyId,
        notebookMode: entry.notebookMode,
      });
      setRibbonTab('home');
    },
    [notify, openPdfBytesInTab]
  );

  // Explicitly delete a document from Recent Documents (never auto-deleted)
  const handleDeleteRecentDoc = useCallback(
    async (contentHash: string) => {
      await deleteRecentDocument(contentHash);
      setRecentDocs(await listRecentDocuments());
      notify('info', 'Removed document from Recent Documents');
    },
    [notify]
  );

  // Create a multi-page Notebook PDF from scratch (Ruled, Indian School Copy, Grid, Dot Grid, Sketch, 17 templates)
  const handleCreateNotebookPdf = useCallback(
    async (config: NotebookPdfConfig) => {
      const created = await createNotebookPdf(config);
      const newDocKey = docPositionKey(created.fileName, created.bytes.byteLength);
      const initialPageIds = ensureDocumentPageIds(undefined, created.pageCount);
      const createdInstances: TemplatePageInstance[] = [];
      const firstContentPageNum = config.includeCoverPage ? 2 : 1;
      for (let p = 1; p <= created.pageCount; p++) {
        const isCover = Boolean(config.includeCoverPage) && p === 1;
        const useFirstPageOverride =
          !isCover &&
          Boolean(config.firstPageDifferent) &&
          Boolean(config.firstPageTemplateId) &&
          p === firstContentPageNum;
        const targetTplId = isCover
          ? 'blank'
          : useFirstPageOverride
            ? config.firstPageTemplateId!
            : config.templateId;
        const pageDef = getWritableTemplateDefinition(
          targetTplId,
          customTemplates
        );
        const inst = createTemplateInstanceFromDef(pageDef, newDocKey, p, 'page');
        inst.pageId = initialPageIds[p - 1];
        if (!isCover) {
          if (config.paperTheme) inst.paperTheme = config.paperTheme;
          if (config.lineSpacing) inst.lineSpacing = config.lineSpacing;
        }
        if (isCover && config.title) {
          inst.title = config.title;
        }
        await saveTemplateInstance(inst);
        createdInstances.push(inst);
      }
      await openPdfBytesInTab(created.fileName, created.bytes, false, undefined, {
        isNotebookPdf: true,
        initialPage: 1,
        initialScrollTop: 0,
        initialScrollOffsetRatio: 0,
        initialPageIds,
        folderId: config.folderId ?? null,
      });
      setDocTemplateInstances(createdInstances);
      setRibbonTab('home');
      logHistory(
        'New Notebook PDF',
        config.templateId,
        created.fileName,
        0,
        created.bytes.byteLength
      );
      const targetFolderName = config.folderId
        ? vaultLibraryFolders.find((f) => f.id === config.folderId)?.name
        : null;
      notify(
        'success',
        `Created "${created.fileName}"`,
        `${created.pageCount} writable page${created.pageCount === 1 ? '' : 's'} · saved locally${
          targetFolderName ? ` to "${targetFolderName}"` : ' to your workspace'
        }.`
      );
    },
    [customTemplates, logHistory, notify, openPdfBytesInTab, vaultLibraryFolders]
  );

  const updateActiveTab = useCallback(
    (patch: Partial<DocumentTab>) => {
      if (!activeTabId) return;
      const current = tabsRef.current.find((t) => t.id === activeTabId);
      if (!current) return;

      let effectivePatch = patch;
      if (
        patch.currentPage &&
        patch.currentPage > current.currentPage &&
        !pendingGatekeeperRef.current &&
        studyStateRef.current.gatekeepers.length > 0
      ) {
        const blocker = findBlockingGatekeeper(
          current.currentPage,
          patch.currentPage,
          studyStateRef.current.gatekeepers,
          unlockedGatekeepersRef.current
        );
        if (blocker) {
          setPendingGatekeeper({rule: blocker, targetPage: patch.currentPage});
          const {currentPage: _blockedPage, ...restPatch} = patch;
          if (Object.keys(restPatch).length === 0) return;
          effectivePatch = restPatch;
        }
      }

      // Persist last reading position quietly (debounced localStorage) without triggering App re-renders
      if (
        effectivePatch.currentPage &&
        effectivePatch.currentPage !== current.currentPage
      ) {
        const key = docPositionKey(current.name, current.bytes.byteLength);
        preferencesRef.current = {
          ...preferencesRef.current,
          lastPositions: {
            ...preferencesRef.current.lastPositions,
            [key]: effectivePatch.currentPage,
          },
        };
        if (prefsSaveTimerRef.current !== null) {
          window.clearTimeout(prefsSaveTimerRef.current);
        }
        prefsSaveTimerRef.current = window.setTimeout(() => {
          prefsSaveTimerRef.current = null;
          savePreferences(preferencesRef.current);
        }, 400);
      }

      setTabs((prev) =>
        prev.map((t) => (t.id === activeTabId ? {...t, ...effectivePatch} : t))
      );
    },
    [activeTabId]
  );

  const replaceActiveTabBytes = useCallback(
    (
      newBytes: Uint8Array,
      newNumPages: number,
      toastTitle: string,
      clearAnnotations = false,
      structuralOp?:
        | {kind: 'insert'; afterPage: number; count: number}
        | {kind: 'delete'; pages: number[]}
        | {kind: 'reorder'; order: number[]},
      toastOpts?: {actionLabel?: string; onAction?: () => void; durationMs?: number},
      newInsertedTemplates?: TemplatePageInstance[]
    ) => {
      if (!activeTabId) return;
      const curTab = tabsRef.current.find((t) => t.id === activeTabId);
      if (!curTab) return;
      const prevName = curTab.name;
      const prevSize = curTab.bytes.byteLength;
      if (clearAnnotations) {
        void captureSafetyVaultRef.current?.('before-clear-annotations');
      }

      const oldDocKey = docPositionKey(curTab.name, curTab.bytes.byteLength);
      const newDocKey = docPositionKey(curTab.name, newBytes.byteLength);
      const currentPageIds = ensureDocumentPageIds(curTab.pageIds, curTab.numPages);

      let nextPageIds = ensureDocumentPageIds(currentPageIds, newNumPages);
      let nextAnnotations = clearAnnotations ? [] : curTab.annotations;
      let nextPageReflowShifts = clearAnnotations ? undefined : curTab.pageReflowShifts;
      let nextBookmarks = curTab.bookmarks.filter((b) => b <= newNumPages);
      let nextBookmarkItems = curTab.bookmarkItems;

      if (structuralOp && !clearAnnotations) {
        const nbBefore = notebookDocStateRef.current ?? loadNotebookDocState(oldDocKey);
        const boundState = {
          pageIds: currentPageIds,
          annotations: curTab.annotations,
          pageReflowShifts: curTab.pageReflowShifts,
          stylusStrokes: stylusHistory.strokes,
          bookmarks: curTab.bookmarks,
          bookmarkItems: curTab.bookmarkItems,
          templateInstances: docTemplateInstances,
          notebookDocState: nbBefore,
        };
        const reconciled =
          structuralOp.kind === 'insert'
            ? applyPageInsertToDocumentState(
                boundState,
                structuralOp.afterPage,
                structuralOp.count
              )
            : structuralOp.kind === 'delete'
              ? applyPageDeleteToDocumentState(boundState, structuralOp.pages)
              : applyPageReorderToDocumentState(boundState, structuralOp.order);

        nextPageIds = ensureDocumentPageIds(reconciled.pageIds, newNumPages);
        nextAnnotations = reconciled.annotations;
        nextPageReflowShifts =
          Object.keys(reconciled.pageReflowShifts).length > 0
            ? reconciled.pageReflowShifts
            : undefined;
        nextBookmarks = reconciled.bookmarks;
        nextBookmarkItems = reconciled.bookmarkItems;

        // Migrate stylus strokes, notebook state, and template instances onto the new docKey
        saveDocumentStylusStrokes(newDocKey, reconciled.stylusStrokes);
        setStylusHistory({
          strokes: reconciled.stylusStrokes,
          undoStack: [],
          redoStack: [],
        });
        if (reconciled.notebookDocState) {
          saveNotebookDocState(newDocKey, reconciled.notebookDocState);
          notebookDocStateRef.current = reconciled.notebookDocState;
          setNotebookStateRev((r) => r + 1);
        }
        const insertedById = new Set((newInsertedTemplates ?? []).map((t) => t.id));
        const survivingExisting = reconciled.templateInstances
          .filter((inst) => !insertedById.has(inst.id))
          .map((inst) => ({
            ...inst,
            docKey: newDocKey,
            updatedAt: Date.now(),
          }));
        const boundInserted = (newInsertedTemplates ?? []).map((inst) => ({
          ...inst,
          docKey: newDocKey,
          pageId: nextPageIds[inst.pageNumber - 1],
          updatedAt: Date.now(),
        }));
        const reboundTemplates = [...survivingExisting, ...boundInserted];
        setDocTemplateInstances(reboundTemplates);
        void Promise.all(reboundTemplates.map((inst) => saveTemplateInstance(inst)));
      }

      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId) return t;
          return {
            ...t,
            bytes: newBytes,
            numPages: newNumPages,
            pageIds: nextPageIds,
            currentPage: Math.min(t.currentPage, newNumPages),
            bookmarks: nextBookmarks,
            bookmarkItems: nextBookmarkItems,
            annotations: nextAnnotations,
            pageReflowShifts: nextPageReflowShifts,
            undoStack: clearAnnotations ? [] : t.undoStack,
            redoStack: clearAnnotations ? [] : t.redoStack,
            isDirty: true,
            version: t.version + 1,
          };
        })
      );

      if (curTab.activeCopyId && structuralOp) {
        void saveWorkingCopyPatch(curTab.activeCopyId, {
          mutatedPdfBytes: newBytes.slice(),
          pageIds: nextPageIds,
          annotations: nextAnnotations,
          pageReflowShifts: nextPageReflowShifts ?? {},
        });
      }

      logHistory(toastTitle, prevName, prevName, prevSize, newBytes.byteLength);
      notify(
        'success',
        toastTitle,
        `${newNumPages} ${newNumPages === 1 ? 'page' : 'pages'} · ${formatBytes(
          newBytes.byteLength
        )}`,
        toastOpts
      );
    },
    [activeTabId, docTemplateInstances, logHistory, notify, stylusHistory.strokes]
  );

  // Append or insert 1–20 pages of any paper style / study template into the active PDF
  const handleAppendTemplatePages = useCallback(
    async (options: {
      templateId: NotebookPdfTemplateId;
      pageSize?: NotebookPageSize;
      orientation: NotebookOrientation;
      count: number;
      insertPosition: 'after-current' | 'end';
      paperTheme?: NotebookPaperThemeId;
      lineSpacing?: NotebookLineSpacing;
    }) => {
      const cur = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
      if (!cur) return;
      if (cur.copyViewMode === 'original') {
        notify('info', 'Viewing read-only Original', 'Switch to "My copy" to add pages.');
        return;
      }
      const res = await appendTemplatePageToPdf(cur.bytes, {
        templateId: options.templateId,
        pageSize: options.pageSize,
        orientation: options.orientation,
        paperTheme: options.paperTheme,
        lineSpacing: options.lineSpacing,
        count: options.count,
        afterPageNumber:
          options.insertPosition === 'after-current' ? cur.currentPage : undefined,
      });
      const newDocKey = docPositionKey(cur.name, res.bytes.byteLength);
      const pageDef = getWritableTemplateDefinition(
        options.templateId,
        customTemplates
      );
      const addedTemplates: TemplatePageInstance[] = [];
      for (let i = 0; i < options.count; i++) {
        const pNum = res.insertedAtPage + i;
        const inst = createTemplateInstanceFromDef(pageDef, newDocKey, pNum, 'page');
        if (options.paperTheme) inst.paperTheme = options.paperTheme;
        if (options.lineSpacing) inst.lineSpacing = options.lineSpacing;
        addedTemplates.push(inst);
      }
      const insertAfter =
        options.insertPosition === 'after-current' ? cur.currentPage : cur.numPages;
      replaceActiveTabBytes(
        res.bytes,
        res.pageCount,
        `Added ${options.count} ${options.templateId} page${options.count === 1 ? '' : 's'}`,
        false,
        {kind: 'insert', afterPage: insertAfter, count: options.count},
        undefined,
        addedTemplates
      );
      updateActiveTab({currentPage: res.insertedAtPage});
      if (cur.activeCopyId) {
        const now = Date.now();
        if (cur.contentHash) {
          lastModifiedMapRef.current[cur.contentHash] = now;
        }
        void saveWorkingCopyPatch(cur.activeCopyId, {
          mutatedPdfBytes: res.bytes.slice(),
        });
      }
    },
    [
      customTemplates,
      notify,
      replaceActiveTabBytes,
      updateActiveTab,
    ]
  );

  // Annotation mutations with full undo/redo stack (blocked in read-only Original view)
  // Using tabsRef prevents handler identity churn across zoom/page/annotation updates so React.memo holds.
  const handleAddAnnotation = useCallback(
    (ann: PdfAnnotation) => {
      if (!activeTabId) return;
      const cur = tabsRef.current.find((t) => t.id === activeTabId);
      if (cur?.copyViewMode === 'original') {
        notify('info', 'Viewing read-only Original', 'Switch to "My copy" to save edits.');
        return;
      }
      lastEditSourceRef.current = 'canvas';
      if (ann.tool === 'text') {
        lastAddedTextAnnIdRef.current = ann.id;
      }
      if (ann.tool === 'note') {
        setActiveTool('select');
      }
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId) return t;
          const pageIds = ensureDocumentPageIds(t.pageIds, t.numPages);
          const stampedAnn: PdfAnnotation = {
            ...ann,
            pageId: ann.pageId || pageIds[ann.pageNumber - 1],
          };
          return {
            ...t,
            pageIds,
            undoStack: [...t.undoStack.slice(-24), t.annotations],
            redoStack: [],
            annotations: [...t.annotations, stampedAnn],
            isDirty: true,
          };
        })
      );
    },
    [activeTabId, notify]
  );

  const handleUpdateAnnotation = useCallback(
    (id: string, patch: Partial<PdfAnnotation>) => {
      if (!activeTabId) return;
      const cur = tabsRef.current.find((t) => t.id === activeTabId);
      if (cur?.copyViewMode === 'original') return;
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId) return t;
          const prevAnn = t.annotations.find((a) => a.id === id);
          let shouldPushUndo = false;
          if (patch.tableData && prevAnn?.tableData && patch.tableData !== prevAnn.tableData) {
            const pT = prevAnn.tableData;
            const nT = patch.tableData;
            // Record discrete table edits (cells, formats, rows/cols, numbering, sort/filter)
            // while skipping live column-width-only pointer drags.
            shouldPushUndo =
              pT.rows !== nT.rows ||
              pT.hasHeaderRow !== nT.hasHeaderRow ||
              pT.bandedRows !== nT.bandedRows ||
              pT.tableStyleId !== nT.tableStyleId ||
              pT.borderColor !== nT.borderColor ||
              pT.borderStyle !== nT.borderStyle ||
              pT.headerBgColor !== nT.headerBgColor ||
              pT.headerTextColor !== nT.headerTextColor ||
              pT.cellPaddingPx !== nT.cellPaddingPx ||
              pT.freezeHeaderRow !== nT.freezeHeaderRow ||
              pT.showFormulas !== nT.showFormulas ||
              pT.filterCol !== nT.filterCol ||
              pT.filterQuery !== nT.filterQuery;
          }
          if (shouldPushUndo) {
            lastEditSourceRef.current = 'canvas';
          }
          return {
            ...t,
            annotations: t.annotations.map((a) =>
              a.id === id ? {...a, ...patch} : a
            ),
            undoStack: shouldPushUndo
              ? [...t.undoStack.slice(-59), t.annotations]
              : t.undoStack,
            redoStack: shouldPushUndo ? [] : t.redoStack,
            isDirty: true,
          };
        })
      );
    },
    [activeTabId]
  );

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      if (!activeTabId) return;
      const cur = tabsRef.current.find((t) => t.id === activeTabId);
      if (cur?.copyViewMode === 'original') return;
      lastEditSourceRef.current = 'canvas';
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId) return t;
          const target = t.annotations.find((a) => a.id === id);
          const nextAnns = t.annotations.filter((a) => a.id !== id);
          let nextShifts = t.pageReflowShifts;
          if (target && nextShifts && nextShifts[target.pageNumber]) {
            const pageAnns = nextAnns.filter(
              (a) => a.pageNumber === target.pageNumber
            );
            const recomputed = recomputeShiftsFromCurrentEdits(
              pageAnns,
              nextShifts[target.pageNumber]
            );
            const copy = {...nextShifts};
            if (recomputed.length === 0) delete copy[target.pageNumber];
            else copy[target.pageNumber] = recomputed;
            nextShifts = Object.keys(copy).length > 0 ? copy : undefined;
          }
          return {
            ...t,
            undoStack: [...t.undoStack.slice(-24), t.annotations],
            redoStack: [],
            annotations: nextAnns,
            pageReflowShifts: nextShifts,
            isDirty: true,
          };
        })
      );
    },
    [activeTabId]
  );

  const handleDeleteAnnotations = useCallback(
    (ids: string[]) => {
      if (!activeTabId || ids.length === 0) return;
      const cur = tabsRef.current.find((t) => t.id === activeTabId);
      if (cur?.copyViewMode === 'original') return;
      if (cur) {
        const bulkPlan = planBulkDeleteTextItems(cur.annotations, ids);
        if (bulkPlan.shouldCreateSafetyCheckpoint) {
          void captureSafetyVaultRef.current?.('before-clear-annotations');
        }
      }
      const idSet = new Set(ids);
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId) return t;
          const affectedPages = new Set<number>();
          const nextAnns = t.annotations.flatMap((a) => {
            if (!idSet.has(a.id)) return [a];
            affectedPages.add(a.pageNumber);
            // Original PDF text blocks stay in state as seamless background masks until Reset
            if (a.tool === 'textEdit') {
              return [{...a, deleted: true, text: ''}];
            }
            // Newly added custom text boxes and all other overlays are removed completely
            return [];
          });
          let nextShifts = t.pageReflowShifts;
          if (nextShifts && affectedPages.size > 0) {
            const copy = {...nextShifts};
            for (const pNum of affectedPages) {
              if (!copy[pNum]) continue;
              const pageAnns = nextAnns.filter((a) => a.pageNumber === pNum);
              const recomputed = recomputeShiftsFromCurrentEdits(
                pageAnns,
                copy[pNum]
              );
              if (recomputed.length === 0) delete copy[pNum];
              else copy[pNum] = recomputed;
            }
            nextShifts = Object.keys(copy).length > 0 ? copy : undefined;
          }
          return {
            ...t,
            undoStack: [...t.undoStack.slice(-24), t.annotations],
            redoStack: [],
            annotations: nextAnns,
            pageReflowShifts: nextShifts,
            isDirty: true,
          };
        })
      );
    },
    [activeTabId]
  );

  const handleRepairPageLayout = useCallback(
    async (pageNumber: number | null) => {
      if (!activeTabId) return;
      const cur = tabsRef.current.find((t) => t.id === activeTabId);
      if (!cur || cur.copyViewMode === 'original') return;
      await captureSafetyVaultRef.current?.(
        'before-repair-layout',
        pageNumber ? `Before repairing Page ${pageNumber} layout` : 'Before repairing document layout'
      );
      const pageIds = ensureDocumentPageIds(cur.pageIds, cur.numPages);
      const repaired = repairPageLayout(
        pageNumber,
        pageIds,
        cur.annotations,
        cur.pageReflowShifts,
        docTemplateInstances,
        Boolean(cur.isNotebookPdf)
      );
      if (repaired.removedTemplates > 0) {
        const keptIds = new Set(repaired.templateInstances.map((t) => t.id));
        const removedObjs = docTemplateInstances.filter((t) => !keptIds.has(t.id));
        await Promise.all(
          removedObjs.map((t) => deleteTemplateInstance(t.id))
        );
        setDocTemplateInstances(repaired.templateInstances);
      }
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTabId
            ? {
                ...t,
                pageIds,
                undoStack: [...t.undoStack.slice(-24), t.annotations],
                redoStack: [],
                annotations: repaired.annotations,
                pageReflowShifts:
                  Object.keys(repaired.pageReflowShifts).length > 0
                    ? repaired.pageReflowShifts
                    : undefined,
                isDirty: true,
              }
            : t
        )
      );
      if (cur.activeCopyId) {
        void saveWorkingCopyPatch(cur.activeCopyId, {
          pageIds,
          annotations: repaired.annotations,
          pageReflowShifts: repaired.pageReflowShifts,
        });
      }
      const removedTplCount = repaired.removedTemplates;
      notify(
        'success',
        pageNumber ? `Repaired Page ${pageNumber} layout` : 'Repaired document layout',
        removedTplCount > 0 || repaired.removedOrphans > 0 || repaired.repairedShifts > 0
          ? `Removed ${removedTplCount} stray template layer(s), cleaned ${repaired.removedOrphans} orphan edit(s), and rebuilt ${repaired.repairedShifts} shift band(s).`
          : 'All cover patches, template bindings, and shifts are cleanly aligned.'
      );
    },
    [activeTabId, docTemplateInstances, notify]
  );

  const restoreFullPayloadToActiveTabRef = useRef<
    ((payload: WorkingCopySnapshotPayload, toastMsg?: string) => Promise<void>) | null
  >(null);

  const handleUndo = useCallback(() => {
    if (!activeTab) return;
    // If the most recent action was a Snapshot/Safety Vault restore, Ctrl+Z undoes the ENTIRE restore
    if (
      preRestoreUndoRef.current &&
      preRestoreUndoRef.current.copyId === activeTab.activeCopyId &&
      activeTab.undoStack.length > 0
    ) {
      const savedPre = preRestoreUndoRef.current;
      preRestoreUndoRef.current = null;
      void restoreFullPayloadToActiveTabRef.current?.(
        savedPre.payload,
        'Undid restore — previous state recovered'
      );
      return;
    }
    if (
      templateHistoryState.canUndo &&
      (lastEditSourceRef.current === 'template' || activeTab.undoStack.length === 0)
    ) {
      const evt = new CustomEvent('ff-template-undo', {
        cancelable: true,
        detail: {instanceId: templateHistoryState.instanceId},
      });
      if (!window.dispatchEvent(evt)) {
        return;
      }
    }
    if (activeTab.undoStack.length === 0) return;
    const prevAnns = activeTab.undoStack[activeTab.undoStack.length - 1];
    updateActiveTab({
      annotations: prevAnns,
      undoStack: activeTab.undoStack.slice(0, -1),
      redoStack: [...activeTab.redoStack, activeTab.annotations],
    });
  }, [activeTab, updateActiveTab, templateHistoryState]);

  const handleRedo = useCallback(() => {
    if (!activeTab) return;
    if (
      templateHistoryState.canRedo &&
      (lastEditSourceRef.current === 'template' || activeTab.redoStack.length === 0)
    ) {
      const evt = new CustomEvent('ff-template-redo', {
        cancelable: true,
        detail: {instanceId: templateHistoryState.instanceId},
      });
      if (!window.dispatchEvent(evt)) {
        return;
      }
    }
    if (activeTab.redoStack.length === 0) return;
    const nextAnns = activeTab.redoStack[activeTab.redoStack.length - 1];
    updateActiveTab({
      annotations: nextAnns,
      redoStack: activeTab.redoStack.slice(0, -1),
      undoStack: [...activeTab.undoStack, activeTab.annotations],
    });
  }, [activeTab, updateActiveTab, templateHistoryState]);

  // Unified Undo/Redo bridge for EditableTableBlock toolbar buttons
  useEffect(() => {
    const onReqUndo = (e: Event) => {
      e.preventDefault();
      handleUndo();
    };
    const onReqRedo = (e: Event) => {
      e.preventDefault();
      handleRedo();
    };
    window.addEventListener('ff-request-undo', onReqUndo);
    window.addEventListener('ff-request-redo', onReqRedo);
    return () => {
      window.removeEventListener('ff-request-undo', onReqUndo);
      window.removeEventListener('ff-request-redo', onReqRedo);
    };
  }, [handleUndo, handleRedo]);

  const handlePageReflowShiftsChange = useCallback(
    (pageNumber: number, shifts: OriginalPageReflowShift[]) => {
      if (!activeTabId) return;
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId || t.copyViewMode === 'original') return t;
          const existing = t.pageReflowShifts?.[pageNumber];
          if (arePageShiftsEqual(existing, shifts)) return t;
          const nextMap: Record<number, OriginalPageReflowShift[]> = {
            ...(t.pageReflowShifts ?? {}),
          };
          if (shifts.length === 0) {
            delete nextMap[pageNumber];
          } else {
            nextMap[pageNumber] = shifts;
          }
          return {
            ...t,
            pageReflowShifts:
              Object.keys(nextMap).length > 0 ? nextMap : undefined,
          };
        })
      );
    },
    [activeTabId]
  );

  const bakePendingAnnotations = useCallback(
    async (tab: DocumentTab): Promise<Uint8Array> => {
      const pdfStrokes = stylusHistory.strokes.filter(
        (s) => s.surface === 'pdf' && s.points.length > 0
      );
      if (
        tab.annotations.length === 0 &&
        pdfStrokes.length === 0 &&
        (!tab.pageReflowShifts || Object.keys(tab.pageReflowShifts).length === 0)
      ) {
        return tab.bytes;
      }
      return bakeAnnotationsToPdf(tab.bytes, tab.annotations, {
        stylusStrokes: pdfStrokes,
        pageReflowShifts: tab.pageReflowShifts,
      });
    },
    [stylusHistory.strokes]
  );

  const migrateStylusAfterPdfBake = useCallback(
    (tabName: string, oldDocKey: string, newBytes: Uint8Array) => {
      const newDocKey = docPositionKey(tabName, newBytes.byteLength);
      const remainingNotebookStrokes = stylusHistory.strokes.filter(
        (s) => s.surface !== 'pdf'
      );
      if (oldDocKey) {
        saveDocumentStylusStrokes(oldDocKey, remainingNotebookStrokes);
      }
      saveDocumentStylusStrokes(newDocKey, remainingNotebookStrokes);
      setStylusHistory({
        strokes: remainingNotebookStrokes,
        undoStack: [],
        redoStack: [],
      });
    },
    [stylusHistory.strokes]
  );

  const handleApplyAnnotationsToPdf = useCallback(async () => {
    const pdfStrokeCount = stylusHistory.strokes.filter(
      (s) => s.surface === 'pdf'
    ).length;
    if (
      !activeTab ||
      (activeTab.annotations.length === 0 && pdfStrokeCount === 0)
    ) {
      return;
    }
    try {
      const oldDocKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
      const baked = await bakePendingAnnotations(activeTab);
      const totalItems = activeTab.annotations.length + pdfStrokeCount;
      if (pdfStrokeCount > 0) {
        migrateStylusAfterPdfBake(activeTab.name, oldDocKey, baked);
      }
      replaceActiveTabBytes(
        baked,
        activeTab.numPages,
        `Applied ${totalItems} item${totalItems === 1 ? '' : 's'} into PDF`,
        true
      );
      setActiveTool('select');
    } catch (err) {
      notify(
        'error',
        'Could not apply annotations',
        err instanceof Error ? err.message : String(err)
      );
    }
  }, [
    activeTab,
    stylusHistory.strokes,
    bakePendingAnnotations,
    migrateStylusAfterPdfBake,
    replaceActiveTabBytes,
    notify,
  ]);

  const handleFlattenPdf = useCallback(async () => {
    if (!activeTab) return;
    try {
      const oldDocKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
      const withAnns = await bakePendingAnnotations(activeTab);
      const flattened = await fillPdfFormFields(withAnns, {}, true);
      migrateStylusAfterPdfBake(activeTab.name, oldDocKey, flattened);
      replaceActiveTabBytes(
        flattened,
        activeTab.numPages,
        'Flattened annotations and form fields',
        true
      );
      setActiveTool('select');
    } catch (err) {
      notify(
        'error',
        'Flatten failed',
        err instanceof Error ? err.message : String(err)
      );
    }
  }, [
    activeTab,
    bakePendingAnnotations,
    migrateStylusAfterPdfBake,
    replaceActiveTabBytes,
    notify,
  ]);

  const handleDownloadActivePdf = useCallback(async () => {
    if (!activeTab) return;
    try {
      const oldDocKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
      const pdfStrokeCount = stylusHistory.strokes.filter(
        (s) => s.surface === 'pdf'
      ).length;
      const finalBytes = await bakePendingAnnotations(activeTab);
      const totalBaked = activeTab.annotations.length + pdfStrokeCount;
      if (totalBaked > 0) {
        if (pdfStrokeCount > 0) {
          migrateStylusAfterPdfBake(activeTab.name, oldDocKey, finalBytes);
        }
        replaceActiveTabBytes(
          finalBytes,
          activeTab.numPages,
          `Saved ${activeTab.name} (included ${totalBaked} markup${totalBaked === 1 ? '' : 's'})`,
          true
        );
      } else {
        notify(
          'success',
          `Saved ${activeTab.name}`,
          formatBytes(finalBytes.byteLength)
        );
      }
      const downloadBytes = preferences.includeExportAttribution
        ? await stampOptionalAttributionFooter(finalBytes)
        : finalBytes;
      downloadPdfBytes(downloadBytes, activeTab.name);
      updateActiveTab({isDirty: false});
    } catch (err) {
      notify(
        'error',
        'Save failed',
        err instanceof Error ? err.message : String(err)
      );
    }
  }, [
    activeTab,
    preferences.includeExportAttribution,
    stylusHistory.strokes,
    bakePendingAnnotations,
    migrateStylusAfterPdfBake,
    replaceActiveTabBytes,
    updateActiveTab,
    notify,
  ]);

  const handleSaveActiveToVault = useCallback(async () => {
    if (!activeTab) return;
    try {
      const oldDocKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
      const pdfStrokeCount = stylusHistory.strokes.filter(
        (s) => s.surface === 'pdf'
      ).length;
      const finalBytes = await bakePendingAnnotations(activeTab);
      // Use registerPdfInVault so saving NEVER resets an existing folderId back to "All Files"
      const saved = await registerPdfInVault({
        vaultFileId: activeTab.vaultFileId,
        contentHash: activeTab.contentHash,
        name: activeTab.name,
        source: activeTab.isDirty || pdfStrokeCount > 0 ? 'edited' : 'imported',
        bytes: finalBytes,
      });
      if (activeTab.annotations.length > 0 || pdfStrokeCount > 0) {
        if (pdfStrokeCount > 0) {
          migrateStylusAfterPdfBake(activeTab.name, oldDocKey, finalBytes);
        }
        replaceActiveTabBytes(
          finalBytes,
          activeTab.numPages,
          `Saved ${activeTab.name} to Local Library`,
          true
        );
      } else {
        notify(
          'success',
          `Saved "${saved.name}" to Local Library`,
          formatBytes(saved.size)
        );
      }
      updateActiveTab({vaultFileId: saved.id, isDirty: false});
      void refreshVaultLibrary();
    } catch (err) {
      notify(
        'error',
        'Could not save to Local Library',
        err instanceof Error ? err.message : String(err)
      );
    }
  }, [
    activeTab,
    stylusHistory.strokes,
    bakePendingAnnotations,
    migrateStylusAfterPdfBake,
    replaceActiveTabBytes,
    updateActiveTab,
    refreshVaultLibrary,
    notify,
  ]);

  const handleOpenPdfFiles = useCallback(
    async (fileList: FileList | File[] | null) => {
      const files = fileList ? Array.from(fileList) : [];
      if (files.length === 0) return;
      for (const file of files) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          await openPdfBytesInTab(file.name, bytes, false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          notify('error', `Could not import "${file.name}"`, msg);
        }
      }
      if (ribbonTab === 'images') {
        setRibbonTab('home');
      }
    },
    [openPdfBytesInTab, ribbonTab, notify]
  );

  const handleCreateBlankPdf = useCallback(
    async (size: Exclude<PageSizeKey, 'Fit'>, pageCount: number) => {
      const fileName = `Blank-${size}.pdf`;
      const bytes = await createBlankPdf(size, pageCount);
      const newDocKey = docPositionKey(fileName, bytes.byteLength);
      const initialPageIds = ensureDocumentPageIds(undefined, pageCount);
      const blankDef = getWritableTemplateDefinition('blank', customTemplates);
      const createdInstances: TemplatePageInstance[] = [];
      for (let p = 1; p <= pageCount; p++) {
        const inst = createTemplateInstanceFromDef(blankDef, newDocKey, p, 'page');
        inst.pageId = initialPageIds[p - 1];
        await saveTemplateInstance(inst);
        createdInstances.push(inst);
      }
      await openPdfBytesInTab(fileName, bytes, true, undefined, {
        isNotebookPdf: true,
        initialPage: 1,
        initialScrollTop: 0,
        initialScrollOffsetRatio: 0,
        initialPageIds,
      });
      setDocTemplateInstances(createdInstances);
      setRibbonTab('home');
      logHistory('Create Blank PDF', `${size} (${pageCount}p)`, fileName, 0, bytes.byteLength);
      notify('success', `Created blank ${size} sheet`, `${pageCount} writable page(s) — click anywhere to type`);
    },
    [customTemplates, openPdfBytesInTab, logHistory, notify]
  );

  const handleOpenSamplePdf = useCallback(async () => {
    const bytes = await createSamplePdf();
    await openPdfBytesInTab('FolioForge-Guide.pdf', bytes, false);
    setRibbonTab('home');
  }, [openPdfBytesInTab]);

  const handleOpenSampleFormPdf = useCallback(async () => {
    const bytes = await createSampleFormPdf();
    await openPdfBytesInTab('Sample-Fillable-Form.pdf', bytes, false);
    setRibbonTab('fillsign');
    notify('success', 'Opened Sample Fillable Form', 'Use Fill Forms to populate and flatten fields.');
  }, [openPdfBytesInTab, notify]);

  const handlePrintActivePdf = useCallback(async () => {
    if (!activeTab) return;
    const bytes = await bakePendingAnnotations(activeTab);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/pdf',
    });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        notify('info', 'Use Save to download and print from your system viewer.');
      }
      setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
        URL.revokeObjectURL(url);
      }, 60000);
    };
  }, [activeTab, bakePendingAnnotations, notify]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {
        notify('info', 'Fullscreen was blocked by the browser.');
      });
    } else {
      void document.exitFullscreen();
    }
  }, [notify]);

  const finalizeCloseTab = useCallback(
    (id: string) => {
      const target = tabsRef.current.find((t) => t.id === id);
      if (target) {
        setRecentlyClosedTabs((prev) =>
          pushRecentlyClosedTab(prev, {
            id: target.id,
            name: target.name,
            currentPage: target.currentPage,
            zoom: target.zoom,
            closedAt: Date.now(),
            byteLength: target.bytes.byteLength,
            contentHash: target.contentHash,
            vaultFileId: target.vaultFileId,
            bytes: target.bytes,
          })
        );
      }
      delete tabScrollMapRef.current[id];
      void pdfTabDocumentManager.releaseTab(id);
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === id);
        const next = prev.filter((t) => t.id !== id);
        if (activeTabId === id) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabId(fallback ? fallback.id : null);
        }
        return next;
      });
      setSelectedPages([]);
    },
    [activeTabId]
  );

  const closeTab = useCallback(
    (id: string) => {
      const target = tabsRef.current.find((t) => t.id === id);
      if (!target) return;
      const hasUnsaved = Boolean(target.isDirty);
      if (preferencesRef.current.confirmBeforeCloseUnsaved && hasUnsaved) {
        setPendingCloseFailTabId(id);
        return;
      }
      void (async () => {
        const decision = await decideTabCloseAction(hasUnsaved, async () => {
          if (id === activeTabId) {
            await captureSafetyVaultRef.current?.('before-tab-close');
          }
          flushSessionState(true);
          return true;
        });
        if (decision === 'prompt-save-or-discard') {
          setPendingCloseFailTabId(id);
          return;
        }
        finalizeCloseTab(id);
      })();
    },
    [activeTabId, finalizeCloseTab, flushSessionState]
  );

  const reopenClosedTab = useCallback(
    async (explicitEntry?: RecentlyClosedTabEntry) => {
      let chosen: RecentlyClosedTabEntry | null = explicitEntry ?? null;
      if (explicitEntry) {
        setRecentlyClosedTabs((prev) =>
          prev.filter(
            (e) =>
              !(
                e.name === explicitEntry.name &&
                e.closedAt === explicitEntry.closedAt
              )
          )
        );
      } else {
        const popped = popRecentlyClosedTab(recentlyClosedTabs);
        chosen = popped.entry;
        setRecentlyClosedTabs(popped.remaining);
      }
      if (!chosen) {
        notify('info', 'No recently closed PDF tabs to reopen');
        return;
      }
      setRecentlyClosedMenuOpen(false);
      if (chosen.bytes && chosen.bytes.byteLength > 0) {
        await openPdfBytesInTab(
          chosen.name,
          chosen.bytes,
          false,
          chosen.vaultFileId
        );
        updateActiveTab({
          currentPage: chosen.currentPage,
          zoom: chosen.zoom,
        });
        setShowStartScreen(false);
        notify('success', `Reopened ${chosen.name} (p.${chosen.currentPage})`);
      } else {
        notify('info', `Reopen "${chosen.name}" from Files → Recent`);
      }
    },
    [notify, openPdfBytesInTab, recentlyClosedTabs, updateActiveTab]
  );

  // Close + New Tab dropdown on outside click / Escape
  useEffect(() => {
    if (!newTabMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        newTabMenuRef.current &&
        !newTabMenuRef.current.contains(e.target as Node)
      ) {
        setNewTabMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewTabMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [newTabMenuOpen]);

  // Close Recently Closed Tabs dropdown on outside click / Escape
  useEffect(() => {
    if (!recentlyClosedMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('[data-recently-closed-menu="true"]')) {
        setRecentlyClosedMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRecentlyClosedMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [recentlyClosedMenuOpen]);

  // Close Insert & Sign/Forms dropdowns on outside pointerdown or Escape
  useEffect(() => {
    if (!insertMenuOpen) {
      setInsertSearch('');
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (
        insertMenuRef.current &&
        !insertMenuRef.current.contains(e.target as Node)
      ) {
        setInsertMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInsertMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [insertMenuOpen]);

  useEffect(() => {
    if (!signFormsMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        signFormsMenuRef.current &&
        !signFormsMenuRef.current.contains(e.target as Node)
      ) {
        setSignFormsMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSignFormsMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [signFormsMenuOpen]);

  useEffect(() => {
    if (!flattenConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFlattenConfirmOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flattenConfirmOpen]);

  useEffect(() => {
    if (!pendingDeletePages || pendingDeletePages.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPendingDeletePages(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingDeletePages]);

  useEffect(() => {
    if (!pendingCloseFailTabId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPendingCloseFailTabId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingCloseFailTabId]);

  // Close toolbar "More" overflow menu on outside click or Escape
  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreMenuOpen]);

  // Re-clamp Font & Text Style popover and toolbar dropdowns live on rotate, resize, or soft keyboard
  const recomputeFontPickerPos = useCallback((anchorRect?: PopoverAnchorRect | null) => {
    const resolvedAnchor =
      anchorRect !== undefined
        ? anchorRect
        : (document
            .querySelector('[data-toolbar-font-button="true"]')
            ?.getBoundingClientRect() ?? fontPickerAnchorRef.current);
    fontPickerAnchorRef.current = resolvedAnchor
      ? {
          left: resolvedAnchor.left,
          top: resolvedAnchor.top,
          right: resolvedAnchor.right,
          bottom: resolvedAnchor.bottom,
        }
      : null;
    setFontPickerPos(
      clampPopoverPosition({
        anchorRect: fontPickerAnchorRef.current,
        popoverWidth: 560,
        estimatedHeight: 560,
        margin: 8,
        gap: 6,
        bottomReserve: 8,
        centerBelowWidth: 960,
        fallbackTop: 72,
        maxHeightCap: 680,
      })
    );
  }, []);

  useViewportChange(fontPickerOpen, () => {
    recomputeFontPickerPos();
  });

  useViewportChange(insertMenuOpen, () => {
    const rect = insertMenuRef.current?.getBoundingClientRect();
    if (!rect) return;
    const p = clampPopoverPosition({
      anchorRect: rect,
      popoverWidth: 288,
      estimatedHeight: 420,
      margin: 8,
      gap: 6,
      bottomReserve: 12,
      maxHeightCap: 520,
    });
    setInsertMenuPos({top: p.top, left: p.left, maxHeight: p.maxHeight});
  });

  useViewportChange(signFormsMenuOpen, () => {
    const rect = signFormsMenuRef.current?.getBoundingClientRect();
    if (!rect) return;
    const p = clampPopoverPosition({
      anchorRect: rect,
      popoverWidth: 240,
      estimatedHeight: 360,
      margin: 8,
      gap: 6,
      bottomReserve: 12,
      maxHeightCap: 460,
    });
    setSignFormsMenuPos({top: p.top, left: p.left, maxHeight: p.maxHeight});
  });

  useViewportChange(moreMenuOpen, () => {
    const rect = moreMenuRef.current?.getBoundingClientRect();
    if (!rect) return;
    const p = clampPopoverPosition({
      anchorRect: rect,
      popoverWidth: 288,
      estimatedHeight: 420,
      margin: 8,
      gap: 6,
      bottomReserve: 12,
      align: 'end',
      maxHeightCap: 520,
    });
    setMoreMenuPos({top: p.top, right: p.right, maxHeight: p.maxHeight});
  });

  // Measure desktop toolbar container width so overflow items move cleanly into "More" with zero clipping
  useEffect(() => {
    const applyWidth = (raw: number) => {
      const next = Math.round(raw);
      if (next <= 0) return;
      setToolbarWidth((prev) => (Math.abs(prev - next) < 2 ? prev : next));
    };
    const syncWidth = () => {
      const el = desktopToolbarRef.current;
      const measured = el ? el.getBoundingClientRect().width : 0;
      applyWidth(measured > 0 ? measured : window.innerWidth);
    };
    syncWidth();
    window.addEventListener('resize', syncWidth);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && desktopToolbarRef.current) {
      observer = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width ?? 0;
        if (w > 0) applyWidth(w);
      });
      observer.observe(desktopToolbarRef.current);
    }
    return () => {
      window.removeEventListener('resize', syncWidth);
      observer?.disconnect();
    };
  }, [focusMode]);

  // Keyboard shortcuts (fully customizable via Settings -> Keyboard Shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Do not trigger global shortcuts while the Shortcuts modal itself is recording a binding
      if (
        document.querySelector('[data-shortcuts-modal="true"]') &&
        e.key !== 'Escape'
      ) {
        return;
      }

      const inInput =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable);

      const customShortcuts = preferencesRef.current.customShortcuts;
      const disabledShortcuts = preferencesRef.current.disabledShortcuts;
      const hit = (id: string) =>
        matchesShortcutAction(e, id, customShortcuts, disabledShortcuts, inInput);
      const inReaderView =
        Boolean(activeTab) &&
        !showStartScreen &&
        ['home', 'comment', 'edit', 'fillsign'].includes(ribbonTab);

      if (hit('tool-finder')) {
        e.preventDefault();
        setToolFinderOpen((v) => !v);
        return;
      }

      if (hit('open-settings')) {
        e.preventDefault();
        setDrawerSectionRequest({nonce: Date.now(), section: 'settings'});
        setFilesDrawerOpen(true);
        return;
      }

      // Close ONLY the current PDF tab: custom binding, Alt+W, Ctrl+Alt+W, or (when Keyboard Lock is active) Ctrl+W
      if (
        activeTab &&
        !showStartScreen &&
        (hit('close-tab') ||
          (!disabledShortcuts?.includes('close-tab') &&
            isTabCloseShortcut(e, ctrlWLockGranted && ctrlWCapability.ctrlWInterceptable) &&
            !customShortcuts?.['close-tab']))
      ) {
        e.preventDefault();
        closeTab(activeTab.id);
        return;
      }

      // Reopen most recently closed PDF tab
      if (
        hit('reopen-tab') ||
        (!disabledShortcuts?.includes('reopen-tab') &&
          !customShortcuts?.['reopen-tab'] &&
          isReopenClosedTabShortcut(e))
      ) {
        e.preventDefault();
        void reopenClosedTab();
        return;
      }

      if (hit('find-text')) {
        if (ribbonTab !== 'page' && ribbonTab !== 'images' && activeTab && !showStartScreen) {
          e.preventDefault();
          setSearchOpen(true);
        }
      } else if (hit('save-pdf')) {
        if (activeTab) {
          e.preventDefault();
          void handleDownloadActivePdf();
        }
      } else if (hit('redo-alt')) {
        e.preventDefault();
        if (stylusActive) {
          setStylusHistory((prev) => {
            const next = redoStylusHistory(prev);
            if (activeTab) {
              saveDocumentStylusStrokes(
                docPositionKey(activeTab.name, activeTab.bytes.byteLength),
                next.strokes
              );
            }
            return next;
          });
        } else {
          handleRedo();
        }
      } else if (hit('redo')) {
        e.preventDefault();
        if (stylusActive) {
          setStylusHistory((prev) => {
            const next = redoStylusHistory(prev);
            if (activeTab) {
              saveDocumentStylusStrokes(
                docPositionKey(activeTab.name, activeTab.bytes.byteLength),
                next.strokes
              );
            }
            return next;
          });
        } else {
          handleRedo();
        }
      } else if (hit('undo')) {
        e.preventDefault();
        if (hwUndoChipRef.current) {
          const chip = hwUndoChipRef.current;
          setHwUndoChip(null);
          if (chip.annotationId) {
            handleDeleteAnnotation(chip.annotationId);
          }
          setStylusHistory((prev) => {
            const restored = prev.strokes.map((s) =>
              s.hiddenByConversionId === chip.conversionId
                ? {...s, hiddenByConversionId: undefined}
                : s
            );
            if (activeTab) {
              saveDocumentStylusStrokes(
                docPositionKey(activeTab.name, activeTab.bytes.byteLength),
                restored
              );
            }
            return {...prev, strokes: restored};
          });
          setHwStatusNote('Conversion undone — ink restored.');
          return;
        }
        if (stylusActive) {
          setStylusHistory((prev) => {
            const next = undoStylusHistory(prev);
            if (activeTab) {
              saveDocumentStylusStrokes(
                docPositionKey(activeTab.name, activeTab.bytes.byteLength),
                next.strokes
              );
            }
            return next;
          });
        } else {
          handleUndo();
        }
      } else if (hit('font-picker')) {
        e.preventDefault();
        setInsertMenuOpen(false);
        setMoreMenuOpen(false);
        setSignFormsMenuOpen(false);
        recomputeFontPickerPos(null);
        setFontPickerOpen((v) => !v);
      } else if (hit('focus-mode')) {
        if (activeTab && !showStartScreen) {
          e.preventDefault();
          setFocusMode((v) => !v);
        }
      } else if (hit('toggle-notebook-view') && activeTab && !showStartScreen) {
        e.preventDefault();
        setPreferences((p) => ({...p, notebookMode: !p.notebookMode}));
      } else if (hit('zoom-in') && activeTab && !showStartScreen) {
        e.preventDefault();
        const curZ = activeTab.zoom ?? 1;
        const step = curZ < 2.5 ? 0.15 : curZ < 6 ? 0.5 : 1.0;
        updateActiveTab({
          fitMode: 'custom',
          zoom: Math.min(MAX_DOC_ZOOM, Math.round((curZ + step) * 100) / 100),
        });
      } else if (hit('zoom-out') && activeTab && !showStartScreen) {
        e.preventDefault();
        const curZ = activeTab.zoom ?? 1;
        const step = curZ <= 2.5 ? 0.15 : curZ <= 6 ? 0.5 : 1.0;
        updateActiveTab({
          fitMode: 'custom',
          zoom: Math.max(MIN_DOC_ZOOM, Math.round((curZ - step) * 100) / 100),
        });
      } else if (hit('zoom-reset') && activeTab && !showStartScreen) {
        e.preventDefault();
        updateActiveTab({fitMode: 'width', zoom: 1.0});
      } else if (hit('tool-select') && inReaderView) {
        e.preventDefault();
        setStylusActive(false);
        setLaserActive(false);
        setActiveTool('select');
      } else if (hit('tool-highlight') && inReaderView) {
        e.preventDefault();
        setStylusActive(false);
        setLaserActive(false);
        setActiveTool('highlight');
      } else if (hit('tool-text') && inReaderView) {
        e.preventDefault();
        setStylusActive(false);
        setLaserActive(false);
        setActiveTool('text');
      } else if (hit('tool-stylus') && inReaderView) {
        e.preventDefault();
        setLaserActive(false);
        setStylusActive((v) => !v);
      } else if (hit('insert-picture') && inReaderView) {
        e.preventDefault();
        setInsertImageModalOpen(true);
      } else if (hit('insert-table') && inReaderView) {
        e.preventDefault();
        setTableGridOpen(true);
      } else if (hit('laser-pointer') && inReaderView) {
        e.preventDefault();
        setLaserActive((prev) => {
          const next = !prev;
          if (next) {
            setStylusActive(false);
            setActiveTool('select');
          }
          return next;
        });
      } else if (hit('dictionary-lookup')) {
        e.preventDefault();
        handleToolbarOpenDictionary();
      } else if (hit('quick-capture') && activeTab && !showStartScreen) {
        e.preventDefault();
        setQuickCaptureOpen(true);
      } else if (hit('park-doubt') && inReaderView) {
        e.preventDefault();
        setDoubtPopoverOpen((v) => !v);
      } else if (hit('open-shortcuts')) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setToolFinderOpen(false);
        setHighlighterPaletteOpen(false);
        setInsertMenuOpen(false);
        setFilesDrawerOpen(false);
        setOrganizerModal('none');
        setEditModal('none');
        setTemplateModalOpen(false);
        setExamModalTab('none');
        setQuickCaptureOpen(false);
        setRegisterDesignerOpen(false);
        setRevisionSlidesNotebook(null);
        setOrganiseModalOpen(false);
        setShortcutsOpen(false);
        setUserGuideOpen(false);
        setPendingDeletePages(null);
        setActiveTool('select');
        setStylusActive(false);
        setLaserActive(false);
        setSnipModeActive(false);
        setDoubtPopoverOpen(false);
        if (focusMode) setFocusMode(false);
      } else if (
        ribbonTab !== 'page' &&
        ribbonTab !== 'images' &&
        activeTab &&
        !showStartScreen &&
        activeTab.viewMode !== 'continuous' &&
        !inInput
      ) {
        if (hit('next-page')) {
          if (activeTab.viewMode === 'double') {
            const pairStart =
              activeTab.currentPage % 2 === 1
                ? activeTab.currentPage
                : Math.max(1, activeTab.currentPage - 1);
            if (pairStart + 1 < activeTab.numPages) {
              updateActiveTab({
                currentPage: Math.min(activeTab.numPages, pairStart + 2),
              });
            }
          } else {
            updateActiveTab({
              currentPage: Math.min(activeTab.numPages, activeTab.currentPage + 1),
            });
          }
        } else if (hit('prev-page')) {
          if (activeTab.viewMode === 'double') {
            const pairStart =
              activeTab.currentPage % 2 === 1
                ? activeTab.currentPage
                : Math.max(1, activeTab.currentPage - 1);
            if (pairStart > 1) {
              updateActiveTab({currentPage: Math.max(1, pairStart - 2)});
            }
          } else {
            updateActiveTab({
              currentPage: Math.max(1, activeTab.currentPage - 1),
            });
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    ribbonTab,
    activeTab,
    showStartScreen,
    focusMode,
    stylusActive,
    handleDownloadActivePdf,
    handleUndo,
    handleRedo,
    updateActiveTab,
    closeTab,
    reopenClosedTab,
    ctrlWLockGranted,
    ctrlWCapability.ctrlWInterceptable,
  ]);

  // Helper to select a tool with smart default color
  const pickTool = (tool: AnnotationTool, defaultColor?: string) => {
    if (tool === 'ink') {
      if (stylusActive && stylusSettings.tool === 'lasso') {
        handlePatchStylusSettings({tool: 'pen'});
        setLaserActive(false);
        setOcclusionMode('off');
        setSnipModeActive(false);
        setActiveTool('select');
        setShowStartScreen(false);
        setInsertMenuOpen(false);
        return;
      }
      setStylusActive((prev) => {
        const next = !prev;
        if (next) {
          setLaserActive(false);
          setOcclusionMode('off');
          setSnipModeActive(false);
          if (stylusSettings.tool === 'lasso') {
            handlePatchStylusSettings({tool: 'pen'});
          }
        }
        return next;
      });
      setActiveTool('select');
      setShowStartScreen(false);
      setInsertMenuOpen(false);
      if (
        ribbonTab !== 'home' &&
        ribbonTab !== 'comment' &&
        ribbonTab !== 'edit' &&
        ribbonTab !== 'fillsign'
      ) {
        setRibbonTab('home');
      }
      return;
    }
    setStylusActive(false);
    setLaserActive(false);
    setSnipModeActive(false);
    setActiveTool(tool);
    if (defaultColor) setActiveColor(defaultColor);
    setShowStartScreen(false);
    setInsertMenuOpen(false);
    setMoreMenuOpen(false);
    setHighlighterPaletteOpen(false);
    if (
      ribbonTab !== 'home' &&
      ribbonTab !== 'comment' &&
      ribbonTab !== 'edit' &&
      ribbonTab !== 'fillsign'
    ) {
      setRibbonTab('home');
    }
  };

  const handleInsertImageFile = async (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadHtmlImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(img.naturalWidth, 1600);
      canvas.height = Math.round(
        (canvas.width / Math.max(1, img.naturalWidth)) * img.naturalHeight
      );
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setPendingImageDataUrl(canvas.toDataURL('image/png'));
      setPendingImageAspect(canvas.width / Math.max(1, canvas.height));
      setActiveTool('image');
      notify('info', 'Click anywhere on a PDF page to place the image.');
    } catch (err) {
      notify(
        'error',
        'Image import failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  // Page Organizer Actions
  const getTargetPages = (): number[] => {
    if (!activeTab) return [];
    if (selectedPages.length > 0) return selectedPages;
    return [activeTab.currentPage];
  };

  const handleRotate = async (delta: 90 | -90, scope: 'current' | 'selected') => {
    if (!activeTab) return;
    const targets = scope === 'current' ? [activeTab.currentPage] : getTargetPages();
    try {
      const nextBytes = await rotatePages(activeTab.bytes, targets, delta);
      replaceActiveTabBytes(
        nextBytes,
        activeTab.numPages,
        `Rotated ${targets.length} page${targets.length === 1 ? '' : 's'} ${
          delta > 0 ? '90° right' : '90° left'
        }`
      );
    } catch (err) {
      notify('error', 'Rotate failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleExtractSelected = async () => {
    if (!activeTab) return;
    const targets = getTargetPages();
    try {
      const extracted = await extractPages(activeTab.bytes, targets);
      const base = activeTab.name.replace(/\.pdf$/i, '');
      await openPdfBytesInTab(`${base}_extracted.pdf`, extracted, true);
      logHistory('Extract Pages', activeTab.name, `${base}_extracted.pdf`, activeTab.bytes.byteLength, extracted.byteLength);
      notify(
        'success',
        `Extracted ${targets.length} page${targets.length === 1 ? '' : 's'}`,
        'Opened extracted PDF in a new tab.'
      );
    } catch (err) {
      notify('error', 'Extract failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteSelected = () => {
    if (!activeTab) return;
    const targets = getTargetPages();
    if (targets.length === 0) return;
    if (targets.length >= activeTab.numPages) {
      notify(
        'error',
        'Cannot delete all pages',
        'Keep at least 1 page in the document.'
      );
      return;
    }
    setPendingDeletePages(targets);
  };

  const executeConfirmedDeletePages = async () => {
    if (!activeTab || !pendingDeletePages || pendingDeletePages.length === 0) {
      setPendingDeletePages(null);
      return;
    }
    const targets = pendingDeletePages;
    setPendingDeletePages(null);
    const prevBytesSnapshot = activeTab.bytes.slice();
    const prevPayloadSnapshot = buildLiveWorkingCopyPayload();
    const copyIdSnapshot = activeTab.activeCopyId;
    try {
      await captureSafetyVaultRef.current?.('before-delete-pages');
      const nextBytes = await deletePages(activeTab.bytes, targets);
      setSelectedPages([]);
      replaceActiveTabBytes(
        nextBytes,
        activeTab.numPages - targets.length,
        `Deleted ${targets.length} page${targets.length === 1 ? '' : 's'} (Safety Vault checkpoint saved)`,
        false,
        {kind: 'delete', pages: targets},
        copyIdSnapshot && prevPayloadSnapshot
          ? {
              actionLabel: 'Undo',
              durationMs: 15_000,
              onAction: () => {
                void (async () => {
                  const restored = await saveWorkingCopyPatch(copyIdSnapshot, {
                    ...prevPayloadSnapshot,
                    mutatedPdfBytes: prevBytesSnapshot,
                  });
                  if (restored) {
                    await applyWorkingCopyToActiveTab(
                      restored,
                      'Restored deleted page(s)',
                      {skipCrashRecovery: true}
                    );
                  }
                })();
              },
            }
          : undefined
      );
    } catch (err) {
      notify('error', 'Delete failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleInsertBlank = async () => {
    if (!activeTab) return;
    const afterPage =
      selectedPages.length > 0
        ? Math.max(...selectedPages)
        : activeTab.currentPage;
    try {
      const nextBytes = await insertBlankPage(
        activeTab.bytes,
        afterPage,
        preferences.defaultPageSize
      );
      replaceActiveTabBytes(
        nextBytes,
        activeTab.numPages + 1,
        `Inserted blank ${preferences.defaultPageSize} page after page ${afterPage}`,
        false,
        {kind: 'insert', afterPage, count: 1}
      );
    } catch (err) {
      notify('error', 'Insert failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleInsertExternalPdf = async (file: File | undefined) => {
    if (!activeTab || !file) return;
    const afterPage =
      selectedPages.length > 0
        ? Math.max(...selectedPages)
        : activeTab.currentPage;
    try {
      const insBytes = new Uint8Array(await file.arrayBuffer());
      const addedCount = await getPdfPageCount(insBytes);
      const nextBytes = await insertExternalPdf(activeTab.bytes, insBytes, afterPage);
      replaceActiveTabBytes(
        nextBytes,
        activeTab.numPages + addedCount,
        `Inserted ${addedCount} page${addedCount === 1 ? '' : 's'} from ${file.name}`,
        false,
        {kind: 'insert', afterPage, count: addedCount}
      );
    } catch (err) {
      notify('error', 'Insert PDF failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleResizeSelected = async (targetSize: Exclude<PageSizeKey, 'Fit'>) => {
    if (!activeTab) return;
    const targets =
      selectedPages.length > 0
        ? selectedPages
        : Array.from({length: activeTab.numPages}, (_, i) => i + 1);
    try {
      const nextBytes = await resizePages(activeTab.bytes, targets, targetSize);
      replaceActiveTabBytes(
        nextBytes,
        activeTab.numPages,
        `Resized ${targets.length} page${targets.length === 1 ? '' : 's'} to ${targetSize}`
      );
    } catch (err) {
      notify('error', 'Resize failed', err instanceof Error ? err.message : String(err));
    }
  };

  const applyRangeSelection = () => {
    if (!activeTab) return;
    if (!rangeInput.trim()) {
      setSelectedPages([]);
      return;
    }
    const parsed = parsePageRange(rangeInput, activeTab.numPages);
    if (parsed.error) {
      notify('error', 'Invalid page range', parsed.error);
      return;
    }
    setSelectedPages(parsed.pages);
  };

  const toggleBookmark = (pageNumber: number) => {
    if (!activeTab) return;
    const currentItems = reconcileBookmarkItems(
      activeTab.bookmarks,
      activeTab.bookmarkItems
    );
    const exists = activeTab.bookmarks.includes(pageNumber);
    const nextItems = exists
      ? removeNotebookBookmark(currentItems, pageNumber)
      : upsertNotebookBookmark(currentItems, {pageNumber});
    updateActiveTab({
      bookmarks: extractBookmarkPageNumbers(nextItems),
      bookmarkItems: nextItems,
    });
  };

  const handleUpsertBookmark = (input: {
    pageNumber: number;
    title: string;
    color: string;
    category: BookmarkCategory;
    note?: string;
    starred?: boolean;
  }) => {
    if (!activeTab) return;
    const currentItems = reconcileBookmarkItems(
      activeTab.bookmarks,
      activeTab.bookmarkItems
    );
    const nextItems = upsertNotebookBookmark(currentItems, input);
    updateActiveTab({
      bookmarks: extractBookmarkPageNumbers(nextItems),
      bookmarkItems: nextItems,
    });
  };

  const handleRemoveBookmark = (pageNumber: number) => {
    if (!activeTab) return;
    const currentItems = reconcileBookmarkItems(
      activeTab.bookmarks,
      activeTab.bookmarkItems
    );
    const nextItems = removeNotebookBookmark(currentItems, pageNumber);
    updateActiveTab({
      bookmarks: extractBookmarkPageNumbers(nextItems),
      bookmarkItems: nextItems,
    });
  };

  const toggleThemeQuick = () => {
    setPreferences((p) => ({
      ...p,
      theme: p.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  // Resolve active Study Notebook & Notebook Custom Theme for current document
  const activeDocKey = activeTab
    ? docPositionKey(activeTab.name, activeTab.bytes.byteLength)
    : '';

  // Load autosaved Stylus Doodle ink from IndexedDB whenever active document changes
  useEffect(() => {
    if (!activeDocKey) {
      setStylusHistory(EMPTY_STYLUS_HISTORY);
      return;
    }
    let cancelled = false;
    const docKey = activeDocKey;
    const legacyNb = loadNotebookDocState(docKey).inkStrokes;
    // Show any already-cached / unmigrated legacy strokes immediately while IDB hydrates
    const syncPreview = loadDocumentStylusStrokes(docKey, legacyNb);
    setStylusHistory({
      strokes: syncPreview,
      undoStack: [],
      redoStack: [],
    });

    void loadDocumentStylusStrokesAsync(docKey, legacyNb).then((loaded) => {
      if (cancelled) return;
      setStylusHistory((prev) => {
        // Preserve any strokes the user already drew before IndexedDB finished hydrating
        if (prev.undoStack.length === 0 && prev.redoStack.length === 0) {
          return {
            strokes: loaded,
            undoStack: [],
            redoStack: [],
          };
        }
        const seen = new Set(prev.strokes.map((s) => s.id));
        const merged = prev.strokes.slice();
        let added = false;
        for (const s of loaded) {
          if (seen.has(s.id)) continue;
          seen.add(s.id);
          merged.push(s);
          added = true;
        }
        if (!added) return prev;
        return {...prev, strokes: merged};
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeDocKey]);

  // Step 8 & 11: Quietly record pages read today & chapter progress when navigating pages
  useEffect(() => {
    if (!activeDocKey || !activeTab?.currentPage) return;
    const p = activeTab.currentPage;
    setFocusToolsSettings((prev) =>
      saveFocusToolsSettings(recordPageReadToday(prev, p))
    );
    setReadingAidsStore((prev) =>
      saveReadingAidsStore(recordVisitedPageForDoc(prev, activeDocKey, p))
    );
  }, [activeDocKey, activeTab?.currentPage]);

  // Step 11: Quietly record study minutes once per minute while a document is actively visible
  useEffect(() => {
    if (!activeTab) return;
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setReadingAidsStore((prev) =>
          saveReadingAidsStore(recordStudyMinutesToday(prev, 1))
        );
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [activeTab?.id]);

  // Load autosaved Study Mode, Templates & Scanned Snips whenever active document changes
  useEffect(() => {
    if (!activeDocKey) {
      setStudyState(sanitizeStudyModeState(DEFAULT_STUDY_MODE_STATE));
      setDocSnips([]);
      setDocTemplateInstances([]);
      setSnipModeActive(false);
      return;
    }
    setStudyState(loadDocumentStudyMode(activeDocKey));
    setDocSnips(loadDocumentSnips(activeDocKey));
    setUnlockedGatekeepers(new Set());
    setPendingGatekeeper(null);
    setOcclusionMode('off');
    setSnipModeActive(false);
    let cancelled = false;
    void listTemplateInstancesForDoc(activeDocKey)
      .then(async (list) => {
        if (cancelled) return;
        if (list.length > 0) {
          setDocTemplateInstances(list);
          return;
        }
        const fallback = activeWorkingCopyRef.current?.studyProgress?.extra
          ?.templateInstances as TemplatePageInstance[] | undefined;
        if (Array.isArray(fallback) && fallback.length > 0) {
          const rebound = fallback.map((inst) => ({
            ...inst,
            docKey: activeDocKey,
          }));
          for (const inst of rebound) {
            await saveTemplateInstance(inst);
          }
          if (!cancelled) setDocTemplateInstances(rebound);
          return;
        }
        setDocTemplateInstances([]);
      })
      .catch(() => {
        if (!cancelled) setDocTemplateInstances([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDocKey]);

  const patchStudyState = useCallback(
    (updater: (prev: DocumentStudyModeState) => DocumentStudyModeState) => {
      setStudyState((prev) => {
        const next = sanitizeStudyModeState(updater(prev));
        if (activeDocKey) saveDocumentStudyMode(activeDocKey, next);
        return next;
      });
    },
    [activeDocKey]
  );

  // Sprint 1-second timer tick (focus -> break -> record personal bests)
  useEffect(() => {
    if (!sprintState.active || sprintState.paused) return;
    const timer = setInterval(() => {
      setSprintState((prev) => {
        if (!prev.active || prev.paused) return prev;
        if (prev.remainingSeconds > 1) {
          return {...prev, remainingSeconds: prev.remainingSeconds - 1};
        }
        if (prev.phase === 'focus') {
          const completedFocusMins = Math.max(
            1,
            Math.round(prev.totalSeconds / 60)
          );
          const {nextState, beatAccuracyBest, beatSprintBest} =
            recordStudySessionStats(studyStateRef.current, {
              focusMinutes: completedFocusMins,
              cardsReviewed: prev.sessionCardsReviewed,
              cardsKnew: prev.sessionCardsKnew,
              doubtsCaptured: prev.sessionDoubtsCaptured,
            });
          setStudyState(nextState);
          if (activeDocKey) saveDocumentStudyMode(activeDocKey, nextState);
          if (beatAccuracyBest || beatSprintBest) {
            notify(
              'success',
              'New personal best recorded',
              beatSprintBest
                ? `Longest focus sprint: ${completedFocusMins} min.`
                : `Accuracy record: ${nextState.pastBest.bestAccuracyPct}%.`
            );
          }
          setBreakCueIndex((idx) => idx + 1);
          const breakSecs = Math.max(
            60,
            studyStateRef.current.breakMinutes * 60
          );
          return {
            ...prev,
            phase: 'break',
            paused: false,
            totalSeconds: breakSecs,
            remainingSeconds: breakSecs,
          };
        }
        // Break finished -> rest calmly at 00:00
        return {...prev, remainingSeconds: 0, paused: true};
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sprintState.active, sprintState.paused, activeDocKey, notify]);

  const handleStartSprint = useCallback(() => {
    const focusSecs = Math.max(60, studyState.focusMinutes * 60);
    setSprintState({
      active: true,
      phase: 'focus',
      paused: false,
      totalSeconds: focusSecs,
      remainingSeconds: focusSecs,
      sessionCardsReviewed: 0,
      sessionCardsKnew: 0,
      sessionDoubtsCaptured: 0,
    });
    setStudyModeOpen(false);
    setNotesOpen(false);
    setFocusMode(true);
    notify(
      'info',
      `Sprint started (${studyState.focusMinutes}m)`,
      'Page-only focus active. Press D anytime to park a doubt.'
    );
  }, [studyState.focusMinutes, notify]);

  const handleSkipToBreak = useCallback(() => {
    const elapsedMins = Math.max(
      1,
      Math.round(
        (sprintState.totalSeconds - sprintState.remainingSeconds) / 60
      )
    );
    const {nextState} = recordStudySessionStats(studyStateRef.current, {
      focusMinutes: elapsedMins,
      cardsReviewed: sprintState.sessionCardsReviewed,
      cardsKnew: sprintState.sessionCardsKnew,
      doubtsCaptured: sprintState.sessionDoubtsCaptured,
    });
    setStudyState(nextState);
    if (activeDocKey) saveDocumentStudyMode(activeDocKey, nextState);
    setBreakCueIndex((idx) => idx + 1);
    const breakSecs = Math.max(60, studyState.breakMinutes * 60);
    setSprintState((prev) => ({
      ...prev,
      phase: 'break',
      paused: false,
      totalSeconds: breakSecs,
      remainingSeconds: breakSecs,
    }));
  }, [
    sprintState.totalSeconds,
    sprintState.remainingSeconds,
    sprintState.sessionCardsReviewed,
    sprintState.sessionCardsKnew,
    sprintState.sessionDoubtsCaptured,
    studyState.breakMinutes,
    activeDocKey,
  ]);

  const handleStopSprint = useCallback(() => {
    setSprintState((prev) => ({...prev, active: false, paused: false}));
    setFocusMode(false);
  }, []);

  const handleParkDoubt = useCallback(
    (text: string) => {
      if (!activeTab) return;
      patchStudyState((prev) => ({
        ...prev,
        doubts: [
          {
            id: `dbt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            pageNumber: activeTab.currentPage,
            text,
            createdAt: Date.now(),
            resolved: false,
          },
          ...prev.doubts,
        ],
      }));
      if (sprintState.active) {
        setSprintState((prev) => ({
          ...prev,
          sessionDoubtsCaptured: prev.sessionDoubtsCaptured + 1,
        }));
      }
      notify('info', `Doubt parked on Page ${activeTab.currentPage}`);
    },
    [activeTab, patchStudyState, sprintState.active, notify]
  );

  const handleGradeStudyCard = useCallback(
    (id: string, kind: 'highlight' | 'occlusion', result: 'knew' | 'missed') => {
      patchStudyState((prev) => ({
        ...prev,
        reviews: {
          ...prev.reviews,
          [id]: gradeStudyCard(prev.reviews[id], id, kind, result),
        },
      }));
      if (sprintState.active) {
        setSprintState((prev) => ({
          ...prev,
          sessionCardsReviewed: prev.sessionCardsReviewed + 1,
          sessionCardsKnew: prev.sessionCardsKnew + (result === 'knew' ? 1 : 0),
        }));
      }
      if (result === 'missed') {
        notify('info', 'Scheduled for tomorrow', 'Missed card will return in 24 hours.');
      }
    },
    [patchStudyState, sprintState.active, notify]
  );

  const handleAddOcclusionMask = useCallback(
    (mask: Omit<ImageOcclusionMask, 'id' | 'createdAt'>) => {
      patchStudyState((prev) => ({
        ...prev,
        occlusionMasks: [
          ...prev.occlusionMasks,
          {
            ...mask,
            id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: Date.now(),
          },
        ],
      }));
    },
    [patchStudyState]
  );

  const handleUpdateOcclusionMask = useCallback(
    (id: string, patch: Partial<ImageOcclusionMask>) => {
      patchStudyState((prev) => ({
        ...prev,
        occlusionMasks: prev.occlusionMasks.map((m) =>
          m.id === id ? {...m, ...patch} : m
        ),
      }));
    },
    [patchStudyState]
  );

  const handleDeleteOcclusionMask = useCallback(
    (id: string) => {
      patchStudyState((prev) => {
        const nextReviews = {...prev.reviews};
        delete nextReviews[id];
        return {
          ...prev,
          occlusionMasks: prev.occlusionMasks.filter((m) => m.id !== id),
          reviews: nextReviews,
        };
      });
    },
    [patchStudyState]
  );

  const handleToggleLaser = useCallback(() => {
    setLaserActive((prev) => {
      const next = !prev;
      if (next) {
        setActiveTool('select');
        setOcclusionMode('off');
        setSnipModeActive(false);
        setStylusSettings((s) => {
          const updated: StylusSettings = {...s, tool: 'laser'};
          saveStylusSettings(updated);
          return updated;
        });
      } else {
        setStylusSettings((s) => {
          if (s.tool !== 'laser') return s;
          const updated: StylusSettings = {...s, tool: 'pen'};
          saveStylusSettings(updated);
          return updated;
        });
      }
      return next;
    });
  }, []);

  const handlePatchLaserSettings = useCallback(
    (patch: Partial<LaserPointerSettings>) => {
      setLaserSettings((prev) => {
        const next = {...prev, ...patch};
        saveLaserSettings(next);
        return next;
      });
    },
    []
  );

  const handleResetLaserSettings = useCallback(() => {
    saveLaserSettings(DEFAULT_LASER_SETTINGS);
    setLaserSettings(DEFAULT_LASER_SETTINGS);
  }, []);

  const handleToggleStudyMode = useCallback(() => {
    setStudyModeOpen((prev) => {
      const next = !prev;
      if (next) {
        setNotesOpen(false);
        setStickersDrawerOpen(false);
      }
      return next;
    });
  }, []);

  const breakCornellCues = useMemo(
    () =>
      collectBreakCornellCues(
        studyNotebooks,
        notebookDocStateRef.current ??
          (activeDocKey ? loadNotebookDocState(activeDocKey) : null),
        activeDocKey || undefined
      ),
    [studyNotebooks, activeDocKey, notebookStateRev, sprintState.phase]
  );

  const activeBreakCue = useMemo(
    () => pickBreakCornellCue(breakCornellCues, breakCueIndex),
    [breakCornellCues, breakCueIndex]
  );

  const handlePatchStylusSettings = useCallback(
    (patch: Partial<StylusSettings>) => {
      if (typeof patch.fingerDraws === 'boolean') {
        userChoseFingerDrawsRef.current = patch.fingerDraws;
      }
      if (patch.tool === 'laser') {
        setLaserActive(true);
        setActiveTool('select');
      } else if (patch.tool) {
        setLaserActive(false);
      }
      setStylusSettings((prev) => {
        const next = {...prev, ...patch};
        saveStylusSettings(next);
        return next;
      });
    },
    []
  );

  const handlePenDetected = useCallback(() => {
    if (userChoseFingerDrawsRef.current) return;
    setStylusSettings((prev) => {
      if (prev.palmRejection && !prev.fingerDraws) return prev;
      const next = {...prev, palmRejection: true, fingerDraws: false};
      saveStylusSettings(next);
      return next;
    });
  }, []);

  const handleActivateTextTool = useCallback(() => {
    setLaserActive(false);
    setStylusActive(false);
    setOcclusionMode('off');
    setSnipModeActive(false);
    setActiveTool('text');
  }, []);

  const handleToggleLasso = useCallback(() => {
    if (stylusActive && stylusSettings.tool === 'lasso') {
      setStylusActive(false);
      return;
    }
    setLaserActive(false);
    setOcclusionMode('off');
    setSnipModeActive(false);
    setActiveTool('select');
    setShowStartScreen(false);
    setInsertMenuOpen(false);
    setMoreMenuOpen(false);
    setStylusActive(true);
    handlePatchStylusSettings({tool: 'lasso'});
  }, [stylusActive, stylusSettings.tool, handlePatchStylusSettings]);

  const handleToggleAutoPen = useCallback(() => {
    handlePatchStylusSettings({
      autoActivateOnPen: !stylusSettings.autoActivateOnPen,
    });
  }, [stylusSettings.autoActivateOnPen, handlePatchStylusSettings]);

  const pendingInkSaveRef = useRef<{docKey: string; strokes: StylusStroke[]} | null>(null);
  const pendingInkSaveTimerRef = useRef<number | null>(null);
  const inkCommitPendingDocKeyRef = useRef<string | null>(null);

  const flushPendingInkSave = useCallback(() => {
    if (pendingInkSaveTimerRef.current !== null) {
      window.clearTimeout(pendingInkSaveTimerRef.current);
      pendingInkSaveTimerRef.current = null;
    }
    const pending = pendingInkSaveRef.current;
    pendingInkSaveRef.current = null;
    if (pending) {
      saveDocumentStylusStrokes(pending.docKey, pending.strokes);
    }
  }, []);

  const cancelPendingInkSave = useCallback((docKey?: string | null) => {
    if (!docKey || pendingInkSaveRef.current?.docKey === docKey) {
      if (pendingInkSaveTimerRef.current !== null) {
        window.clearTimeout(pendingInkSaveTimerRef.current);
        pendingInkSaveTimerRef.current = null;
      }
      pendingInkSaveRef.current = null;
    }
    if (!docKey || inkCommitPendingDocKeyRef.current === docKey) {
      inkCommitPendingDocKeyRef.current = null;
    }
  }, []);

  const schedulePendingInkSave = useCallback(
    (docKey: string, strokes: StylusStroke[]) => {
      if (pendingInkSaveRef.current && pendingInkSaveRef.current.docKey !== docKey) {
        flushPendingInkSave();
      }
      pendingInkSaveRef.current = {docKey, strokes};
      if (pendingInkSaveTimerRef.current !== null) {
        window.clearTimeout(pendingInkSaveTimerRef.current);
      }
      pendingInkSaveTimerRef.current = window.setTimeout(() => {
        pendingInkSaveTimerRef.current = null;
        const pending = pendingInkSaveRef.current;
        pendingInkSaveRef.current = null;
        if (pending) {
          saveDocumentStylusStrokes(pending.docKey, pending.strokes);
        }
      }, 350);
    },
    [flushPendingInkSave]
  );

  useEffect(() => {
    if (
      activeDocKey &&
      inkCommitPendingDocKeyRef.current === activeDocKey
    ) {
      inkCommitPendingDocKeyRef.current = null;
      schedulePendingInkSave(activeDocKey, stylusHistory.strokes);
    }
  }, [activeDocKey, stylusHistory.strokes, schedulePendingInkSave]);

  useEffect(() => {
    if (pendingInkSaveRef.current && pendingInkSaveRef.current.docKey !== activeDocKey) {
      flushPendingInkSave();
    }
  }, [activeDocKey, flushPendingInkSave]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) flushPendingInkSave();
    };
    const onPageHide = () => flushPendingInkSave();
    const onBeforeUnload = () => flushPendingInkSave();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      flushPendingInkSave();
    };
  }, [flushPendingInkSave]);

  const handleCommitStylusStrokes = useCallback(
    (
      surface: StylusSurface,
      pageNumber: number,
      nextPageStrokes: StylusStroke[]
    ) => {
      if (activeDocKey) {
        inkCommitPendingDocKeyRef.current = activeDocKey;
      }
      setStylusHistory((prev) => {
        const others = prev.strokes.filter(
          (s) => !(s.surface === surface && s.pageNumber === pageNumber)
        );
        const merged = [...others, ...nextPageStrokes];
        return commitStylusChange(prev, merged);
      });
      if (
        surface === 'pdf' &&
        activeTabId &&
        !tabsRef.current.find((t) => t.id === activeTabId)?.isDirty
      ) {
        updateActiveTab({isDirty: true});
      }
      if (notePowerStore.feel.penSound) {
        playSubtleTactileSound('pen-tick');
      }
    },
    [activeDocKey, activeTabId, updateActiveTab, notePowerStore.feel.penSound]
  );

  const handleQuietMarkerAction = useCallback(
    (
      action: 'retry' | 'neaten' | 'dismiss' | 'accept' | 'set-language',
      marker: import('./types/document').QuietInkMarker,
      language?: import('./types/document').HandwritingLanguage
    ) => {
      if (action === 'dismiss') {
        setQuietInkMarkers((prev) => prev.filter((m) => m.id !== marker.id));
        return;
      }
      if (action === 'neaten') {
        handleUpdateHandwritingSettings({displayMode: 'neat'});
        setQuietInkMarkers((prev) => prev.filter((m) => m.id !== marker.id));
        setHwStatusNote('Neatened ink (raw points preserved — toggle Raw | Neat).');
        return;
      }
      if (action === 'accept' && marker.candidateText && marker.bbox) {
        const chosenFont = (preferences.defaultWritingFont ?? 'kalam') as import('./types/document').TextEditFontFamily;
        const conversionId = `hw-conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        handleAddAnnotation({
          id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          pageNumber: marker.pageNumber,
          tool: 'text',
          x: marker.bbox.x,
          y: marker.bbox.y,
          w: Math.max(0.16, Math.min(0.92, marker.bbox.w)),
          h: Math.max(0.045, Math.min(0.5, marker.bbox.h)),
          text: marker.candidateText,
          fontFamily: chosenFont,
          fontSize: Math.max(11, Math.min(36, marker.suggestedFontSizePx ?? 18)),
          color: '#141B29',
          coverBgColor: '#FFFFFF',
          strokeWidth: 1,
          createdAt: Date.now(),
        });
        const idSet = new Set(marker.strokeIds);
        const pageStrokes = stylusHistory.strokes.filter(
          (s) => s.surface === marker.surface && s.pageNumber === marker.pageNumber
        );
        handleCommitStylusStrokes(
          marker.surface,
          marker.pageNumber,
          pageStrokes.map((s) =>
            idSet.has(s.id) ? {...s, hiddenByConversionId: conversionId} : s
          )
        );
        setQuietInkMarkers((prev) => prev.filter((m) => m.id !== marker.id));
        setHwStatusNote(null);
        return;
      }
      const nextLang = action === 'set-language' && language ? language : undefined;
      if (nextLang) {
        handleUpdateHandwritingSettings({enabled: true, language: nextLang});
      }
      const idSet = new Set(marker.strokeIds);
      const targetStrokes = stylusHistory.strokes.filter(
        (s) =>
          s.surface === marker.surface &&
          s.pageNumber === marker.pageNumber &&
          idSet.has(s.id)
      );
      if (targetStrokes.length === 0) {
        setQuietInkMarkers((prev) => prev.filter((m) => m.id !== marker.id));
        return;
      }
      void handleConvertStrokesToText({
        pageNumber: marker.pageNumber,
        surface: marker.surface,
        strokes: targetStrokes,
        source: 'manual',
        surfaceWidth: 794,
        surfaceHeight: 1123,
        languageOverride: nextLang,
        onAddTextBox: (text, normRect, fontSizePx) => {
          const chosenFont = (preferences.defaultWritingFont ?? 'kalam') as import('./types/document').TextEditFontFamily;
          handleAddAnnotation({
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            pageNumber: marker.pageNumber,
            tool: 'text',
            x: normRect.x,
            y: normRect.y,
            w: Math.max(0.16, Math.min(0.92, normRect.w)),
            h: Math.max(0.045, Math.min(0.5, normRect.h)),
            text,
            fontFamily: chosenFont,
            fontSize: Math.max(11, Math.min(36, fontSizePx)),
            color: '#141B29',
            coverBgColor: '#FFFFFF',
            strokeWidth: 1,
            createdAt: Date.now(),
          });
        },
        onMarkConverted: (conversionId, strokeIds) => {
          const convSet = new Set(strokeIds);
          const pageStrokes = stylusHistory.strokes.filter(
            (s) => s.surface === marker.surface && s.pageNumber === marker.pageNumber
          );
          handleCommitStylusStrokes(
            marker.surface,
            marker.pageNumber,
            pageStrokes.map((s) =>
              convSet.has(s.id) ? {...s, hiddenByConversionId: conversionId} : s
            )
          );
        },
      });
    },
    [
      handleAddAnnotation,
      handleCommitStylusStrokes,
      handleConvertStrokesToText,
      handleUpdateHandwritingSettings,
      preferences.defaultWritingFont,
      stylusHistory.strokes,
    ]
  );

  const handlePreviewStylusStrokes = useCallback(
    (
      surface: StylusSurface,
      pageNumber: number,
      nextPageStrokes: StylusStroke[]
    ) => {
      setStylusHistory((prev) => {
        const others = prev.strokes.filter(
          (s) => !(s.surface === surface && s.pageNumber === pageNumber)
        );
        return {
          ...prev,
          strokes: [...others, ...nextPageStrokes],
        };
      });
    },
    []
  );

  const handleUndoStylus = useCallback(() => {
    cancelPendingInkSave(activeDocKey);
    setStylusHistory((prev) => {
      const next = undoStylusHistory(prev);
      if (activeDocKey) saveDocumentStylusStrokes(activeDocKey, next.strokes);
      return next;
    });
  }, [activeDocKey, cancelPendingInkSave]);

  const handleRedoStylus = useCallback(() => {
    cancelPendingInkSave(activeDocKey);
    setStylusHistory((prev) => {
      const next = redoStylusHistory(prev);
      if (activeDocKey) saveDocumentStylusStrokes(activeDocKey, next.strokes);
      return next;
    });
  }, [activeDocKey, cancelPendingInkSave]);

  const handleInsertBlankPageAfterCurrent = useCallback(async () => {
    if (!activeTab) return;
    const afterPage = activeTab.currentPage;
    try {
      const nextBytes = await insertBlankPage(
        activeTab.bytes,
        afterPage,
        preferences.defaultPageSize
      );
      const nextDocKey = docPositionKey(activeTab.name, nextBytes.byteLength);
      const shiftedStrokes = stylusHistory.strokes.map((s) =>
        s.pageNumber > afterPage ? {...s, pageNumber: s.pageNumber + 1} : s
      );
      cancelPendingInkSave(activeDocKey);
      saveDocumentStylusStrokes(nextDocKey, shiftedStrokes);
      setStylusHistory({
        strokes: shiftedStrokes,
        undoStack: [],
        redoStack: [],
      });
      replaceActiveTabBytes(
        nextBytes,
        activeTab.numPages + 1,
        `Inserted blank page after page ${afterPage}`
      );
      updateActiveTab({currentPage: afterPage + 1});
      setStylusActive(true);
    } catch (err) {
      notify(
        'error',
        'Could not insert blank page',
        err instanceof Error ? err.message : String(err)
      );
    }
  }, [
    activeTab,
    preferences.defaultPageSize,
    stylusHistory.strokes,
    replaceActiveTabBytes,
    updateActiveTab,
    notify,
  ]);

  const hasFileNotebookOverride = Boolean(
    activeDocKey && fileNotebookOverrides[activeDocKey]
  );

  // Sync scope indicator when switching between documents
  useEffect(() => {
    if (!activeDocKey) return;
    setNotebookApplyScope(
      fileNotebookOverrides[activeDocKey] ? 'file' : 'all'
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDocKey]);

  const activeNotebookTheme: NotebookCustomTheme = useMemo(() => {
    if (activeDocKey && fileNotebookOverrides[activeDocKey]) {
      return fileNotebookOverrides[activeDocKey];
    }
    return globalNotebookTheme;
  }, [activeDocKey, fileNotebookOverrides, globalNotebookTheme]);

  const handlePatchNotebookTheme = useCallback(
    (patch: Partial<NotebookCustomTheme>) => {
      if (notebookApplyScope === 'file' && activeDocKey) {
        setFileNotebookOverrides((prev) => {
          const base = prev[activeDocKey] ?? globalNotebookTheme;
          const nextTheme = sanitizeNotebookTheme({...base, ...patch});
          saveFileNotebookTheme(activeDocKey, nextTheme);
          return {...prev, [activeDocKey]: nextTheme};
        });
      } else {
        setGlobalNotebookTheme((prev) => {
          const nextTheme = sanitizeNotebookTheme({...prev, ...patch});
          saveGlobalNotebookTheme(nextTheme);
          return nextTheme;
        });
        if (activeDocKey && fileNotebookOverrides[activeDocKey]) {
          // When applying to all files, clear this file's override so all files match
          setFileNotebookOverrides((prev) => {
            const copy = {...prev};
            delete copy[activeDocKey];
            clearFileNotebookTheme(activeDocKey);
            return copy;
          });
        }
      }
      if (patch.paperStyle || typeof patch.lineHeight === 'number') {
        setPreferences((p) => ({
          ...p,
          notebookPaper: patch.paperStyle ?? p.notebookPaper,
          notebookLineHeight:
            typeof patch.lineHeight === 'number'
              ? Math.max(20, Math.min(32, Math.round(patch.lineHeight)))
              : p.notebookLineHeight,
        }));
      }
      if (patch.fontFamily) {
        setTextEditFormat((prev) =>
          prev.fontFamily === patch.fontFamily
            ? prev
            : {...prev, fontFamily: patch.fontFamily!}
        );
      }
      const nextHlColor =
        patch.studio?.highlighter?.color ?? patch.highlighterColor;
      if (nextHlColor && /^#[0-9a-f]{6}$/i.test(nextHlColor)) {
        lastHighlightColorRef.current = nextHlColor;
        setHighlighterSettings((prev) =>
          selectHighlighterColorIntoToolbar(prev, nextHlColor)
        );
        if (activeTool === 'highlight') {
          setActiveColor(nextHlColor);
        }
      }
    },
    [
      notebookApplyScope,
      activeDocKey,
      globalNotebookTheme,
      fileNotebookOverrides,
      activeTool,
    ]
  );

  const handleChangeNotebookScope = useCallback(
    (scope: 'file' | 'all') => {
      setNotebookApplyScope(scope);
      if (scope === 'file' && activeDocKey) {
        setFileNotebookOverrides((prev) => {
          if (prev[activeDocKey]) return prev;
          const snap = sanitizeNotebookTheme(globalNotebookTheme);
          saveFileNotebookTheme(activeDocKey, snap);
          return {...prev, [activeDocKey]: snap};
        });
      } else if (scope === 'all' && activeDocKey) {
        // Promote current file's look (or keep global) and clear file override
        const current = fileNotebookOverrides[activeDocKey];
        if (current) {
          saveGlobalNotebookTheme(current);
          setGlobalNotebookTheme(current);
          setFileNotebookOverrides((prev) => {
            const copy = {...prev};
            delete copy[activeDocKey];
            clearFileNotebookTheme(activeDocKey);
            return copy;
          });
        }
      }
    },
    [activeDocKey, globalNotebookTheme, fileNotebookOverrides]
  );

  const handleSaveNotebookPreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const next = saveNotebookPreset(trimmed, activeNotebookTheme);
      setNotebookPresets(next);
      notify('success', `Saved preset "${trimmed}"`);
    },
    [activeNotebookTheme, notify]
  );

  const handleApplyNotebookPreset = useCallback(
    (preset: NotebookPreset) => {
      handlePatchNotebookTheme(preset.theme);
      notify('info', `Applied preset "${preset.name}"`);
    },
    [handlePatchNotebookTheme, notify]
  );

  const handleDeleteNotebookPreset = useCallback((id: string) => {
    setNotebookPresets(deleteNotebookPreset(id));
  }, []);

  const handleResetNotebookTheme = useCallback(() => {
    const def = sanitizeNotebookTheme({
      ...DEFAULT_NOTEBOOK_THEME,
      fontFamily: preferencesRef.current.defaultWritingFont ?? 'kalam',
    });
    if (notebookApplyScope === 'file' && activeDocKey) {
      setFileNotebookOverrides((prev) => {
        const copy = {...prev};
        delete copy[activeDocKey];
        clearFileNotebookTheme(activeDocKey);
        return copy;
      });
      setNotebookApplyScope('all');
    } else {
      setGlobalNotebookTheme(def);
      saveGlobalNotebookTheme(def);
    }
    setPreferences((p) => ({
      ...p,
      notebookPaper: def.paperStyle,
      notebookLineHeight: def.lineHeight,
    }));
    notify('info', 'Notebook reset to default register style');
  }, [notebookApplyScope, activeDocKey, notify]);

  // Notebook theme toggles (view-only — never mutates PDF bytes)
  const handleToggleNotebookMode = useCallback(() => {
    setPreferences((p) => ({
      ...p,
      notebookMode: !p.notebookMode,
    }));
  }, []);

  const handleChangeNotebookPaper = useCallback(
    (style: NotebookPaperStyle) => {
      handlePatchNotebookTheme({paperStyle: style});
    },
    [handlePatchNotebookTheme]
  );

  const handleChangeNotebookLineHeight = useCallback(
    (px: number) => {
      const clamped = Math.max(20, Math.min(32, Math.round(px)));
      handlePatchNotebookTheme({lineHeight: clamped});
    },
    [handlePatchNotebookTheme]
  );

  const activeNotebook: StudyNotebook | null = (() => {
    if (activeNotebookId) {
      const exact = studyNotebooks.find((n) => n.id === activeNotebookId);
      if (exact) return exact;
    }
    if (activeDocKey) {
      const forDoc = studyNotebooks.find((n) => n.docKey === activeDocKey);
      if (forDoc) return forDoc;
    }
    return studyNotebooks[0] ?? null;
  })();

  const handleCreateNotebook = useCallback(
    (template: StudyNoteTemplate = 'cornell') => {
      const docName = activeTab?.name ?? 'General Study';
      const docKey = activeTab
        ? docPositionKey(activeTab.name, activeTab.bytes.byteLength)
        : 'standalone';
      const created = createEmptyNotebook({
        docKey,
        docName,
        template,
        font: preferences.notesFont,
        initialPage: activeTab?.currentPage ?? 1,
      });
      setStudyNotebooks((prev) => {
        const next = [created, ...prev];
        void persistStudyNotebook(created, next, saveStudyNoteToDb);
        return next;
      });
      setActiveNotebookId(created.id);
      setNotesSaveStatus('saved');
      return created;
    },
    [activeTab, preferences.notesFont]
  );

  const handleCreateNotebookWithBlocks = useCallback(
    (title: string, blocks: NoteBlock[]) => {
      const docName = activeTab?.name ?? 'General Study';
      const docKey = activeTab
        ? docPositionKey(activeTab.name, activeTab.bytes.byteLength)
        : 'standalone';
      const created: StudyNotebook = {
        ...createEmptyNotebook({
          docKey,
          docName,
          title,
          template: 'blocks',
          font: preferences.notesFont,
          initialPage: activeTab?.currentPage ?? 1,
        }),
        blocks,
      };
      setStudyNotebooks((prev) => {
        const next = [created, ...prev];
        void persistStudyNotebook(created, next, saveStudyNoteToDb);
        return next;
      });
      setActiveNotebookId(created.id);
      setNotesSaveStatus('saved');
      return created;
    },
    [activeTab, preferences.notesFont]
  );

  const handleUpdateNotebook = useCallback((updated: StudyNotebook) => {
    setNotesSaveStatus('saving');
    setPreferences((prev) =>
      prev.notesFont === updated.font ? prev : {...prev, notesFont: updated.font}
    );
    setStudyNotebooks((prev) => {
      const exists = prev.some((n) => n.id === updated.id);
      const next = exists
        ? prev.map((n) => (n.id === updated.id ? updated : n))
        : [updated, ...prev];
      // Immediate localStorage mirror so even an instant offline reload preserves every edit
      saveStudyNotebooksLocal(next);
      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current);
      notesSaveTimerRef.current = setTimeout(() => {
        void persistStudyNotebook(updated, next, saveStudyNoteToDb).finally(() => {
          setNotesSaveStatus('saved');
        });
      }, 220);
      return next;
    });
  }, []);

  const handleCreateInfiniteCanvas = useCallback(
    async (config: {
      title: string;
      folderId?: string | null;
      paperTheme: NotebookPaperThemeId;
      background: CanvasBackgroundStyle;
      bindingStyle?: 'spiral-left' | 'spiral-top' | 'stitched' | 'none';
      paperGrain?: boolean;
      inkBlendMode?: boolean;
      highlighterColor?: string;
    }) => {
      const docName = activeTab?.name ?? 'Infinite Canvas';
      const docKey = activeTab
        ? docPositionKey(activeTab.name, activeTab.bytes.byteLength)
        : 'standalone';
      const created: StudyNotebook = {
        ...createEmptyNotebook({
          docKey,
          docName,
          title: config.title.trim() || 'Infinite Canvas',
          template: 'canvas',
          font: preferences.notesFont,
          initialPage: activeTab?.currentPage ?? 1,
        }),
        folderId: config.folderId ?? null,
        canvasState: {
          ...createEmptyInfiniteCanvas({
            background: config.background,
            paperTheme: config.paperTheme,
          }),
          bindingStyle: config.bindingStyle,
          paperGrain: config.paperGrain,
          inkBlendMode: config.inkBlendMode,
          highlighterColor: config.highlighterColor,
        },
      };
      setStudyNotebooks((prev) => {
        const next = [created, ...prev];
        void persistStudyNotebook(created, next, saveStudyNoteToDb);
        return next;
      });
      setActiveNotebookId(created.id);
      setStandaloneCanvasNotebookId(created.id);
      setNotesSaveStatus('saved');
      const targetFolderName = config.folderId
        ? vaultLibraryFolders.find((f) => f.id === config.folderId)?.name
        : null;
      notify(
        'success',
        `Created Infinite Canvas "${created.title}"`,
        `Saved offline${targetFolderName ? ` to "${targetFolderName}"` : ' to your workspace'}.`
      );
    },
    [activeTab, notify, preferences.notesFont, vaultLibraryFolders]
  );

  const handleDeleteNotebook = useCallback(
    (id: string) => {
      setStudyNotebooks((prev) => {
        const next = prev.filter((n) => n.id !== id);
        void removeStudyNotebook(id, next, deleteStudyNoteFromDb);
        if (activeNotebookId === id) {
          setActiveNotebookId(next[0]?.id ?? null);
        }
        return next;
      });
      notify('info', 'Notebook deleted');
    },
    [activeNotebookId, notify]
  );

  const handleRestoreNotesBackup = useCallback(
    async (restored: StudyNotebook[]) => {
      setStudyNotebooks((prev) => {
        const merged = mergeNotebookLists(prev, restored);
        saveStudyNotebooksLocal(merged);
        void bulkPutStudyNotesToDb(merged).catch(() => {
          // localStorage mirror remains authoritative if IndexedDB unavailable
        });
        if (restored[0]) {
          setActiveNotebookId(restored[0].id);
        }
        return merged;
      });
      setNotesSaveStatus('saved');
    },
    []
  );

  const handleImportNotebooks = useCallback(
    async (imported: StudyNotebook[], mode: 'merge' | 'copy') => {
      setStudyNotebooks((prev) => {
        const next =
          mode === 'copy'
            ? [...imported, ...prev]
            : mergeNotebookLists(prev, imported);
        saveStudyNotebooksLocal(next);
        void bulkPutStudyNotesToDb(next).catch(() => {
          // localStorage mirror remains authoritative if IndexedDB unavailable
        });
        if (imported[0]) {
          setActiveNotebookId(imported[0].id);
        }
        return next;
      });
      setNotesSaveStatus('saved');
    },
    []
  );

  const handleToggleNotes = useCallback(() => {
    setNotesOpen((prev) => {
      const next = !prev;
      if (next) {
        setStudyModeOpen(false);
        setStickersDrawerOpen(false);
      }
      if (next && !activeNotebook) {
        const docName = activeTab?.name ?? 'General Study';
        const docKey = activeTab
          ? docPositionKey(activeTab.name, activeTab.bytes.byteLength)
          : 'standalone';
        const created = createEmptyNotebook({
          docKey,
          docName,
          template: 'cornell',
          font: preferences.notesFont,
          initialPage: activeTab?.currentPage ?? 1,
        });
        setStudyNotebooks((list) => {
          const updated = [created, ...list];
          void persistStudyNotebook(created, updated, saveStudyNoteToDb);
          return updated;
        });
        setActiveNotebookId(created.id);
      }
      return next;
    });
  }, [activeNotebook, activeTab, preferences.notesFont]);

  const isAssetsHubOpen =
    stickersDrawerOpen || studyVaultOpen || diagramModalState.open;

  const activeAssetsHubTab: AssetsHubTabId = stickersDrawerOpen
    ? 'stickers'
    : studyVaultOpen
      ? 'study-vault'
      : diagramModalState.open
        ? 'diagrams'
        : assetsHubTab;

  const handleSwitchAssetsHubTab = useCallback((tab: AssetsHubTabId) => {
    setAssetsHubTab(tab);
    setInsertMenuOpen(false);
    setMoreMenuOpen(false);
    if (tab === 'stickers') {
      setStudyVaultOpen(false);
      setDiagramModalState({open: false});
      setNotesOpen(false);
      setStudyModeOpen(false);
      setStickersDrawerOpen(true);
    } else if (tab === 'study-vault') {
      setStickersDrawerOpen(false);
      setDiagramModalState({open: false});
      setStudyVaultOpen(true);
    } else {
      setStickersDrawerOpen(false);
      setStudyVaultOpen(false);
      setDiagramModalState({open: true, initialDiagram: null});
    }
  }, []);

  const handleOpenAssetsHub = useCallback(
    (tab?: AssetsHubTabId) => {
      if (!tab && isAssetsHubOpen) {
        setStickersDrawerOpen(false);
        setStudyVaultOpen(false);
        setDiagramModalState({open: false});
        return;
      }
      handleSwitchAssetsHubTab(tab ?? assetsHubTab);
    },
    [assetsHubTab, handleSwitchAssetsHubTab, isAssetsHubOpen]
  );

  const handleToggleStickersDrawer = useCallback(() => {
    if (stickersDrawerOpen) {
      setStickersDrawerOpen(false);
    } else {
      handleSwitchAssetsHubTab('stickers');
    }
  }, [handleSwitchAssetsHubTab, stickersDrawerOpen]);

  const appendSelectionEntryToNotes = useCallback(
    (
      selectedText: string,
      pageNumber: number,
      asQuestion: boolean,
      opts?: {
        calloutKind?: CalloutKind;
        includePageCitation?: boolean;
        openSplitNotes?: boolean;
        imageDataUrl?: string;
        imageCaption?: string;
      }
    ) => {
      const clean = selectedText.replace(/\s+/g, ' ').trim();
      if (!clean && !opts?.imageDataUrl) return;
      const includeCitation = opts?.includePageCitation ?? true;
      const citationTag = includeCitation && pageNumber >= 1 ? ` [[p.${pageNumber}]]` : '';
      const hasCitationAlready = /\[\[p\.\d+\]\]/i.test(clean);
      const citedText =
        clean && citationTag && !hasCitationAlready ? `${clean}${citationTag}` : clean;
      const cue = asQuestion ? makeQuestionFromSelection(clean) : '';

      setStudyNotebooks((prev) => {
        let target =
          (activeNotebookId && prev.find((n) => n.id === activeNotebookId)) ||
          (activeDocKey && prev.find((n) => n.docKey === activeDocKey)) ||
          prev[0] ||
          null;

        let baseList = prev;
        if (!target) {
          target = createEmptyNotebook({
            docKey: activeDocKey || 'standalone',
            docName: activeTab?.name ?? 'General Study',
            template: 'blocks',
            font: preferences.notesFont,
            initialPage: pageNumber,
          });
          baseList = [target, ...prev];
        }

        const isBlocksNote =
          target.template === 'blocks' ||
          (Array.isArray(target.blocks) && target.blocks.length > 0);

        let updatedTarget: StudyNotebook;
        if (isBlocksNote) {
          const existingBlocks = target.blocks ?? [];
          const hasOnlyBlankStarter =
            existingBlocks.length === 1 &&
            !existingBlocks[0].text.trim() &&
            !existingBlocks[0].imageDataUrl;
          const newBlocks: NoteBlock[] = [];
          if (opts?.imageDataUrl) {
            newBlocks.push(
              createNoteBlock('image', {
                imageDataUrl: opts.imageDataUrl,
                caption: opts.imageCaption || citedText || `Snip [[p.${pageNumber}]]`,
                pageNumber,
              })
            );
          }
          if (citedText) {
            if (opts?.calloutKind) {
              newBlocks.push(
                createNoteBlock('callout', {
                  text: citedText,
                  calloutKind: opts.calloutKind,
                  pageNumber,
                })
              );
            } else if (asQuestion) {
              newBlocks.push(
                createNoteBlock('toggle', {
                  toggleTitle: cue || `Question (p.${pageNumber})`,
                  text: citedText,
                  pageNumber,
                })
              );
            } else {
              newBlocks.push(
                createNoteBlock('paragraph', {
                  text: citedText,
                  pageNumber,
                })
              );
            }
          }
          updatedTarget = {
            ...target,
            blocks: hasOnlyBlankStarter
              ? newBlocks
              : [...existingBlocks, ...newBlocks],
            updatedAt: Date.now(),
          };
        } else {
          const newEntry = createNoteEntry({
            pageNumber,
            cue,
            note: citedText || opts?.imageCaption || '',
            sourceQuote: clean,
          });
          const hasOnlyBlankStarter =
            target.entries.length === 1 &&
            !target.entries[0].cue.trim() &&
            !target.entries[0].note.trim();
          updatedTarget = {
            ...target,
            entries: hasOnlyBlankStarter
              ? [newEntry]
              : [...target.entries, newEntry],
            updatedAt: Date.now(),
          };
        }

        const nextList = baseList.map((n) =>
          n.id === updatedTarget.id ? updatedTarget : n
        );
        void persistStudyNotebook(updatedTarget, nextList, saveStudyNoteToDb);
        setActiveNotebookId(updatedTarget.id);
        return nextList;
      });

      if (opts?.openSplitNotes ?? true) {
        setNotesOpen(true);
        setStudyModeOpen(false);
      }
      setNotesSaveStatus('saved');
      notify(
        'success',
        asQuestion
          ? `Added question linked to [[p.${pageNumber}]]`
          : `Sent to Study Note with [[p.${pageNumber}]]`
      );
    },
    [activeDocKey, activeNotebookId, activeTab, notify, preferences.notesFont]
  );

  const handleAddSelectionToNotes = useCallback(
    (selectedText: string, pageNumber: number) => {
      appendSelectionEntryToNotes(selectedText, pageNumber, false);
    },
    [appendSelectionEntryToNotes]
  );

  const handleMakeSelectionQuestion = useCallback(
    (selectedText: string, pageNumber: number) => {
      appendSelectionEntryToNotes(selectedText, pageNumber, true);
    },
    [appendSelectionEntryToNotes]
  );

  // Run 6A: Global Alt+N Quick Capture handler
  const handleQuickCapture = useCallback(
    (payload: {
      text: string;
      kind: QuickCaptureKind;
      includePageCitation: boolean;
      openSplitNotes: boolean;
    }) => {
      const pageNum = activeTab?.currentPage ?? 1;
      if (payload.kind === 'doubt') {
        handleParkDoubt(payload.text);
        setQuickCaptureOpen(false);
        return;
      }
      const calloutKind: CalloutKind | undefined =
        payload.kind === 'definition' ||
        payload.kind === 'formula' ||
        payload.kind === 'exam' ||
        payload.kind === 'mistake'
          ? payload.kind
          : undefined;
      appendSelectionEntryToNotes(payload.text, pageNum, false, {
        calloutKind,
        includePageCitation: payload.includePageCitation,
        openSplitNotes: payload.openSplitNotes,
      });
      setQuickCaptureOpen(false);
    },
    [activeTab?.currentPage, appendSelectionEntryToNotes, handleParkDoubt]
  );

  // Run 6B: Cross-link jump handlers ([[Note Title]] & [[PDF Name#p.N]])
  const handleOpenNoteLink = useCallback(
    (noteTitle: string) => {
      const existing = findNotebookByTitle(studyNotebooks, noteTitle);
      if (existing) {
        setActiveNotebookId(existing.id);
        setNotesOpen(true);
        setStudyModeOpen(false);
        notify('info', `Opened note "${existing.title}"`);
        return;
      }
      const created = createEmptyNotebook({
        docKey: activeDocKey || 'standalone',
        docName: activeTab?.name ?? noteTitle,
        template: 'blocks',
        font: preferences.notesFont,
        initialPage: activeTab?.currentPage ?? 1,
      });
      created.title = noteTitle.trim() || created.title;
      setStudyNotebooks((prev) => {
        const next = [created, ...prev];
        void persistStudyNotebook(created, next, saveStudyNoteToDb);
        return next;
      });
      setActiveNotebookId(created.id);
      setNotesOpen(true);
      setStudyModeOpen(false);
      notify('success', `Created & opened linked note "${created.title}"`);
    },
    [
      activeDocKey,
      activeTab?.currentPage,
      activeTab?.name,
      notify,
      preferences.notesFont,
      studyNotebooks,
    ]
  );

  const handleOpenPdfLink = useCallback(
    (pdfName: string, pageNumber: number) => {
      const targetNorm = normalizeLinkTitle(pdfName);
      const matched =
        tabs.find((t) => normalizeLinkTitle(t.name) === targetNorm) ??
        tabs.find((t) => normalizeLinkTitle(t.name).includes(targetNorm)) ??
        null;
      if (matched) {
        setActiveTabId(matched.id);
        setShowStartScreen(false);
        setRibbonTab('home');
        setTabs((prev) =>
          prev.map((t) =>
            t.id === matched.id
              ? {
                  ...t,
                  currentPage: Math.max(1, Math.min(t.numPages, pageNumber)),
                }
              : t
          )
        );
        notify('info', `Jumped to ${matched.name} · Page ${pageNumber}`);
      } else {
        notify(
          'info',
          `Open "${pdfName}" to jump to Page ${pageNumber}`,
          'PDF is not currently open in a tab.'
        );
      }
    },
    [notify, tabs]
  );

  const pdfBacklinkSources = useMemo(
    () =>
      tabs.map((t) => ({
        docKey: docPositionKey(t.name, t.bytes.byteLength),
        docName: t.name,
        annotations: t.annotations,
      })),
    [tabs]
  );

  // Run 6D: Place a Custom Register Stamp directly on the active PDF page
  const handlePlaceCustomStamp = useCallback(
    (stamp: CustomStampPreset) => {
      if (!activeTab) return;
      handleAddAnnotation({
        id: `ann-stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: activeTab.currentPage,
        tool: 'stamp',
        x: 0.64,
        y: 0.08,
        w: 0.24,
        h: 0.06,
        color: stamp.color,
        strokeWidth: 2,
        stampKind: 'APPROVED',
        customStampText: stamp.label,
        customStampBorder: stamp.borderStyle,
        createdAt: Date.now(),
      });
      setRegisterDesignerOpen(false);
      notify(
        'success',
        `Placed "${stamp.label}" stamp on Page ${activeTab.currentPage}`,
        'Drag it anywhere; it bakes cleanly into exported PDFs.'
      );
    },
    [activeTab, handleAddAnnotation, notify]
  );

  const isReaderRibbon =
    ribbonTab === 'home' ||
    ribbonTab === 'comment' ||
    ribbonTab === 'edit' ||
    ribbonTab === 'fillsign';

  const selectStudio = (tab: RibbonTab) => {
    setShowStartScreen(false);
    setInsertMenuOpen(false);
    setMoreMenuOpen(false);
    setRibbonTab(tab);
  };

  // --- Working Copies & Persistence (IndexedDB) ---
  const activeWorkingCopy = useMemo(
    () =>
      workingCopies.find((c) => c.id === activeTab?.activeCopyId) ??
      workingCopies[0] ??
      null,
    [workingCopies, activeTab?.activeCopyId]
  );

  const isViewingOriginal = activeTab?.copyViewMode === 'original';
  const isCopyLocked = Boolean(activeTab?.lockedCopy);
  const isReadOnlyCanvas = isViewingOriginal || isCopyLocked;

  const handlePlaceStickerAsset = useCallback(
    (req: StickerPlacementRequest) => {
      if (!activeTab) {
        notify('info', 'Open a PDF or notebook page first to place stickers or notes.');
        return;
      }
      if (isReadOnlyCanvas) {
        notify('info', 'Switch to your working copy to add stickers or notes.');
        return;
      }
      const pageNumber = activeTab.currentPage;
      const newId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `stk-${crypto.randomUUID()}`
          : `stk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const offsetCount = activeTab.annotations.filter(
        (a) => a.pageNumber === pageNumber && (a.isSticker || a.tool === 'note')
      ).length;
      const stagger = (offsetCount % 6) * 0.025;
      if (
        req.kind === 'sticky-note' ||
        req.kind === 'arrow-flag' ||
        req.kind === 'index-tab'
      ) {
        const side: 'left' | 'right' = req.edgeSide ?? 'right';
        const fallbackW =
          req.kind === 'sticky-note'
            ? 0.16
            : req.kind === 'arrow-flag'
              ? 0.145
              : 0.095;
        const ratio = Math.max(0.25, Math.min(6, req.aspectRatio || 1));
        const wNorm = Math.max(0.05, Math.min(0.6, req.defaultW || fallbackW));
        const hNorm = Math.max(0.03, Math.min(0.45, (wNorm * 0.77) / ratio));
        handleAddAnnotation({
          id: newId,
          pageNumber,
          tool: 'note',
          x:
            req.kind === 'index-tab'
              ? side === 'left'
                ? 0
                : Math.max(0.5, 1 - wNorm)
              : Math.min(0.92 - wNorm, (req.x ?? 0.34) + stagger),
          y: Math.min(0.9 - hNorm, (req.y ?? 0.24) + stagger),
          w: wNorm,
          h: hNorm,
          title: req.kind === 'sticky-note' ? '' : req.label,
          text:
            req.kind === 'arrow-flag'
              ? req.label.replace(/\s*[→←]\s*/g, '').trim()
              : req.kind === 'index-tab'
                ? 'Tab'
                : '',
          color: req.color ?? '#FEF08A',
          stickyVariant: req.kind === 'sticky-note' ? 'note' : req.kind,
          edgeSide: side,
          collapsed: false,
          strokeWidth: 1,
          zOrder: 4,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      } else if (req.dataUrl) {
        const wNorm = Math.max(0.03, Math.min(0.65, req.defaultW || 0.14));
        const ratio = Math.max(0.1, req.aspectRatio || 1);
        const hNorm = Math.max(0.018, Math.min(0.55, (wNorm * 0.77) / ratio));
        const defX = req.kind === 'washi' ? 0.38 : 0.56;
        const defY = req.kind === 'washi' ? 0.12 : 0.44;
        handleAddAnnotation({
          id: newId,
          pageNumber,
          tool: 'image',
          x: Math.min(0.94 - wNorm, (req.x ?? defX) + stagger),
          y: Math.min(0.94 - hNorm, (req.y ?? defY) + stagger),
          w: wNorm,
          h: hNorm,
          color: '#000000',
          strokeWidth: 1,
          imageDataUrl: req.dataUrl,
          isSticker: true,
          stickerLabel: req.label,
          zOrder: req.kind === 'washi' ? 3 : 6,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        setSelectedImageId(newId);
      }
      setActiveTool('select');
      setStylusActive(false);
    },
    [activeTab, isReadOnlyCanvas, handleAddAnnotation, notify]
  );

  // Global Ctrl+V clipboard image paste onto active page (transparent PNG diagrams, screenshots, etc.)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!activeTab || isReadOnlyCanvas) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgItem = Array.from(items).find((it) =>
        it.type.startsWith('image/')
      );
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (!file || file.size > 12 * 1024 * 1024) return;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl.startsWith('data:image/')) return;
        const img = new Image();
        img.onload = () => {
          const natW = img.naturalWidth || 400;
          const natH = img.naturalHeight || 300;
          const aspect = Math.max(0.15, natW / natH);
          const wNorm = Math.min(0.55, Math.max(0.18, natW / 1200));
          const hNorm = Math.min(0.65, Math.max(0.08, (wNorm * 0.77) / aspect));
          const newId =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? `img-${crypto.randomUUID()}`
              : `img-${Date.now()}`;
          handleAddAnnotation({
            id: newId,
            pageNumber: activeTab.currentPage,
            tool: 'image',
            x: 0.22,
            y: 0.2,
            w: wNorm,
            h: hNorm,
            color: '#000000',
            strokeWidth: 1,
            imageDataUrl: dataUrl,
            stickerLabel: 'Pasted diagram',
            zOrder: 2,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
          setActiveTool('select');
          setSelectedImageId(newId);
          notify(
            'success',
            'Image pasted onto page',
            'Drag to position or tap Lock in its toolbar to draw over it.'
          );
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [activeTab, isReadOnlyCanvas, handleAddAnnotation, notify]);

  const readerDisplayTab = useMemo(() => {
    if (!activeTab) return null;
    if (activeTab.copyViewMode !== 'original') return activeTab;
    return {
      ...activeTab,
      bytes: activeTab.originalBytes ?? activeTab.bytes,
      annotations: [],
      pageReflowShifts: undefined,
      hideAnnotations: true,
    };
  }, [activeTab]);

  const refreshWorkingCopyMeta = useCallback(
    async (contentHash?: string, copyId?: string) => {
      try {
        if (contentHash) {
          const [copies, checkpoints] = await Promise.all([
            listWorkingCopiesForHash(contentHash),
            listSafetyVaultCheckpoints(contentHash),
          ]);
          setWorkingCopies(copies);
          setSafetyCheckpoints(checkpoints);
        }
        if (copyId) {
          const snaps = await listSnapshotsForCopy(copyId);
          setWorkingSnapshots(snaps);
        }
        const [status, svStats] = await Promise.all([
          getWorkingCopyStorageStatus(),
          getSafetyVaultStats(),
        ]);
        setStorageQuotaStatus(status);
        setShowBackupReminder(
          needsBackupReminder(loadAutoMirrorSettings(), svStats)
        );
      } catch {
        // Ignore storage query issues
      }
    },
    []
  );

  const activeWorkingCopyRef = useRef<WorkingCopyRecord | null>(activeWorkingCopy);
  activeWorkingCopyRef.current = activeWorkingCopy;
  const activePageForAutosaveRef = useRef<number>(activeTab?.currentPage ?? 1);
  activePageForAutosaveRef.current = activeTab?.currentPage ?? 1;
  const activeBookmarksForAutosaveRef = useRef<number[]>(activeTab?.bookmarks ?? []);
  activeBookmarksForAutosaveRef.current = activeTab?.bookmarks ?? [];
  const [notebookEditSaveTick, setNotebookEditSaveTick] = useState(0);

  // Refresh working copies, snapshots, and storage status ONLY when switching documents/copies or opening manager
  useEffect(() => {
    if (!activeTab?.contentHash) return;
    void refreshWorkingCopyMeta(activeTab.contentHash, activeTab.activeCopyId);
  }, [
    activeTab?.contentHash,
    activeTab?.activeCopyId,
    workingCopyModal,
    refreshWorkingCopyMeta,
  ]);

  // 1. Quiet reading-position autosave (scroll-only): writes lastPage/pagesVisited to IndexedDB
  //    during browser idle time with ZERO React state mutations so scrolling never drops frames.
  useEffect(() => {
    if (!activeTab?.activeCopyId || activeTab.copyViewMode === 'original') return;
    const copyId = activeTab.activeCopyId;
    const pageNow = activeTab.currentPage;
    let idleHandle: number | null = null;
    const delayMs = preferences.performanceMode ? 2400 : 1600;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: {timeout?: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const runSave = () => {
      idleHandle = null;
      const prevCopy = activeWorkingCopyRef.current;
      const visited = Array.from(
        new Set([...(prevCopy?.studyProgress?.pagesVisited ?? [1]), pageNow])
      );
      void saveWorkingCopyPatch(copyId, {
        studyProgress: {
          lastPage: pageNow,
          bookmarks: activeBookmarksForAutosaveRef.current,
          pagesVisited: visited,
          totalStudySeconds: prevCopy?.studyProgress?.totalStudySeconds ?? 0,
          extra: prevCopy?.studyProgress?.extra ?? {},
        },
      })
        .then((saved) => {
          if (saved) {
            activeWorkingCopyRef.current = saved;
          }
        })
        .catch(() => {
          // Ignore transient storage errors
        });
    };

    const timer = window.setTimeout(() => {
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(runSave, {timeout: 2000});
      } else {
        runSave();
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleHandle);
      }
    };
  }, [
    activeTab?.activeCopyId,
    activeTab?.copyViewMode,
    activeTab?.currentPage,
    preferences.performanceMode,
  ]);

  // 2. Debounced, idle-scheduled autosave of editable working copy data
  //    NEVER depends on activeWorkingCopy.* fields and NEVER interrupts scrolling/drawing frames.
  useEffect(() => {
    if (!activeTab?.activeCopyId || activeTab.copyViewMode === 'original') return;
    if (skipNextCopyAutosaveRef.current) {
      skipNextCopyAutosaveRef.current = false;
      return;
    }
    const copyId = activeTab.activeCopyId;
    const docKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
    let idleHandle: number | null = null;
    const delayMs = preferences.performanceMode ? 1050 : 850;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: {timeout?: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    // Write fast rolling crash-recovery buffer synchronously in idle time
    const nbNow = notebookDocStateRef.current ?? loadNotebookDocState(docKey);
    writeCrashRecoverySnapshot({
      copyId,
      docKey,
      savedAt: workingCopySavedAt ?? 0,
      dirtyAt: Date.now(),
      annotationsJson: JSON.stringify(activeTab.annotations),
      stylusStrokesJson: JSON.stringify(stylusHistory.strokes),
      notebookDocStateJson: JSON.stringify(nbNow),
    });

    const runSave = () => {
      idleHandle = null;
      setAutosaveStatus('saving');
      const nbState =
        notebookDocStateRef.current ?? loadNotebookDocState(docKey);
      const docNotes = studyNotebooks.filter((n) => n.docKey === docKey);
      const prevCopy = activeWorkingCopyRef.current;
      const pageNow = activePageForAutosaveRef.current;
      void saveWorkingCopyPatch(copyId, {
        annotations: activeTab.annotations,
        stylusStrokes: stylusHistory.strokes,
        notebookDocState: nbState,
        notebookTheme: activeNotebookTheme,
        studyNotebooks: docNotes,
        studyProgress: {
          lastPage: pageNow,
          bookmarks: activeTab.bookmarks,
          bookmarkItems: reconcileBookmarkItems(
            activeTab.bookmarks,
            activeTab.bookmarkItems
          ),
          pagesVisited: Array.from(
            new Set([...(prevCopy?.studyProgress?.pagesVisited ?? [1]), pageNow])
          ),
          totalStudySeconds: prevCopy?.studyProgress?.totalStudySeconds ?? 0,
          extra: {
            ...(prevCopy?.studyProgress?.extra ?? {}),
            studyMode: studyState,
            snips: docSnips,
            templateInstances: docTemplateInstances,
          },
        },
        textEditHistory,
        pageReflowShifts: activeTab.pageReflowShifts,
        pageIds: activeTab.pageIds,
      })
        .then(async (saved) => {
          if (!saved) return;
          activeWorkingCopyRef.current = saved;
          setWorkingCopySavedAt(saved.updatedAt);
          setAutosaveStatus('saved');
          clearCrashRecoverySnapshot(copyId);
          if (!persistRequestedRef.current) {
            persistRequestedRef.current = true;
            await requestPersistentStorage();
          }
        })
        .catch(() => {
          setAutosaveStatus('error');
        });
    };

    flushAutosaveRef.current = runSave;

    const timer = window.setTimeout(() => {
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(runSave, {timeout: 1500});
      } else {
        runSave();
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleHandle);
      }
    };
  }, [
    activeTab?.activeCopyId,
    activeTab?.copyViewMode,
    activeTab?.name,
    activeTab?.bytes.byteLength,
    activeTab?.annotations,
    activeTab?.pageReflowShifts,
    activeTab?.bookmarks,
    stylusHistory.strokes,
    studyNotebooks,
    studyState,
    docSnips,
    docTemplateInstances,
    activeNotebookTheme,
    textEditHistory,
    notebookEditSaveTick,
    preferences.performanceMode,
  ]);


  // Flush autosave + Safety Vault checkpoint on tab close, blur, visibility hidden, and low battery
  useEffect(() => {
    const flushNow = () => {
      flushAutosaveRef.current?.();
      void captureSafetyVaultRef.current?.('pagehide');
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('beforeunload', flushNow);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('blur', flushNow);
    document.addEventListener('visibilitychange', onVisibility);

    let batteryRef: {
      level: number;
      charging: boolean;
      addEventListener: (ev: string, fn: () => void) => void;
      removeEventListener: (ev: string, fn: () => void) => void;
    } | null = null;
    const onBatteryChange = () => {
      if (batteryRef && !batteryRef.charging && batteryRef.level <= 0.15) {
        flushNow();
      }
    };
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<typeof batteryRef>;
    };
    if (typeof nav.getBattery === 'function') {
      void nav
        .getBattery()
        .then((bat) => {
          if (!bat) return;
          batteryRef = bat;
          bat.addEventListener('levelchange', onBatteryChange);
          bat.addEventListener('dischargingtimechange', onBatteryChange);
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('blur', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
      if (batteryRef) {
        batteryRef.removeEventListener('levelchange', onBatteryChange);
        batteryRef.removeEventListener('dischargingtimechange', onBatteryChange);
      }
    };
  }, []);

  // Cross-Device Sync helpers (₹0, offline-first, E2E encrypted)
  const updateSyncSettings = useCallback((patch: Partial<SyncSettingsState>) => {
    setSyncSettings((prev) => {
      const next = {...prev, ...patch};
      saveSyncSettings(next);
      return next;
    });
  }, []);

  const buildLocalSyncPayload = useCallback(async (): Promise<SyncPayload> => {
    const [copies, folderSnap] = await Promise.all([
      listAllWorkingCopies(),
      exportVaultFoldersSnapshot(),
    ]);
    const now = Date.now();
    const thisDevice = {
      deviceId: syncSettings.deviceId,
      deviceName: syncSettings.deviceName,
      lastSeenAt: now,
      platform: navigator.platform || 'web',
    };
    const devices = [
      thisDevice,
      ...syncSettings.devices.filter((d) => d.deviceId !== syncSettings.deviceId),
    ];
    return {
      schemaVersion: 1,
      updatedAt: now,
      devices,
      workingCopies: copies.map((c) =>
        workingCopyToSyncBundle(c, syncSettings.includePdfs)
      ),
      customTemplates: customTemplates as unknown as SyncPayload['customTemplates'],
      preferences,
      highlighterSettings,
      vaultFolders: folderSnap.vaultFolders,
      fileFolderMap: folderSnap.fileFolderMap,
    };
  }, [
    customTemplates,
    highlighterSettings,
    preferences,
    syncSettings.deviceId,
    syncSettings.deviceName,
    syncSettings.devices,
    syncSettings.includePdfs,
  ]);

  const applyMergedSyncPayload = useCallback(
    async (merged: SyncPayload) => {
      for (const bundle of merged.workingCopies) {
        await saveWorkingCopyPatch(bundle.id, {
          annotations: bundle.annotations,
          stylusStrokes: bundle.stylusStrokes,
          studyNotebooks: bundle.studyNotebooks,
        });
      }
      if (merged.highlighterSettings) {
        const savedHl = saveHighlighterSettings(merged.highlighterSettings);
        setHighlighterSettings(savedHl);
      }
      if (merged.vaultFolders || merged.fileFolderMap) {
        await importVaultFoldersSnapshot(
          merged.vaultFolders,
          merged.fileFolderMap
        );
        await refreshVaultLibrary();
      }
      if (activeTab?.activeCopyId) {
        const activeBundle = merged.workingCopies.find(
          (b) => b.id === activeTab.activeCopyId
        );
        if (activeBundle) {
          updateActiveTab({
            annotations: activeBundle.annotations,
            bookmarks: activeBundle.bookmarks,
          });
        }
      }
      recordSyncVersionHistory(merged);
    },
    [activeTab?.activeCopyId, refreshVaultLibrary, updateActiveTab]
  );

  const handleSyncNow = useCallback(async () => {
    if (syncSettings.paused) {
      setSyncStatus('paused');
      return;
    }
    if (!syncPassphrase || syncPassphrase.length < 4) {
      setSyncError('Enter your E2E encryption passphrase first.');
      setSyncStatus('error');
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const localPayload = await buildLocalSyncPayload();
      const fileHandle = await loadSyncFileHandle();
      if (!fileHandle) {
        throw new Error(
          'No .folio sync file linked yet. Pick one or use Export/Import.'
        );
      }
      const remoteEnvelope = await readEnvelopeFromHandle(fileHandle);

      let finalPayload = localPayload;
      let conflictsFound: SyncConflictItem[] = [];
      if (remoteEnvelope) {
        const remotePayload = await decryptSyncPayload(
          remoteEnvelope,
          syncPassphrase
        );
        const res = mergeSyncPayloads(
          localPayload,
          remotePayload,
          syncSettings.lastSyncedAt
        );
        finalPayload = res.merged;
        conflictsFound = res.conflicts;
      }

      await applyMergedSyncPayload(finalPayload);
      const outEnvelope = await encryptSyncPayload(
        finalPayload,
        syncPassphrase,
        syncSettings.deviceId
      );

      await writeEnvelopeToHandle(fileHandle, outEnvelope);

      const now = Date.now();
      updateSyncSettings({
        lastSyncedAt: now,
        devices: finalPayload.devices,
        limitHitReason: undefined,
      });
      if (conflictsFound.length > 0) {
        const nextConflicts = [...syncConflicts, ...conflictsFound];
        setSyncConflicts(nextConflicts);
        saveSyncConflicts(nextConflicts);
        setSyncStatus('conflict');
      } else {
        setSyncStatus('idle');
      }
      notify('success', 'Sync complete', 'Encrypted & merged per item.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      setSyncStatus('error');
      setSyncError(msg);
    }
  }, [
    applyMergedSyncPayload,
    buildLocalSyncPayload,
    isOnline,
    notify,
    syncConflicts,
    syncPassphrase,
    syncSettings,
    updateSyncSettings,
  ]);

  const handlePickSyncFile = useCallback(async () => {
    try {
      await pickSyncFileViaPicker();
      updateSyncSettings({backend: 'file', enabled: true});
      notify('success', 'Linked .folio sync file');
    } catch {
      // User cancelled picker
    }
  }, [notify, updateSyncSettings]);

  const handleExportSyncFile = useCallback(async () => {
    if (!syncPassphrase || syncPassphrase.length < 4) {
      setSyncError('Enter a passphrase (min 4 chars) to encrypt .folio file.');
      return;
    }
    try {
      const payload = await buildLocalSyncPayload();
      const env = await encryptSyncPayload(
        payload,
        syncPassphrase,
        syncSettings.deviceId
      );
      const bytes = new TextEncoder().encode(JSON.stringify(env));
      downloadBytes(bytes, 'folioforge-sync.folio', 'application/json');
      updateSyncSettings({lastSyncedAt: Date.now()});
      notify('success', 'Exported encrypted .folio sync file');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Export failed');
    }
  }, [
    buildLocalSyncPayload,
    notify,
    syncPassphrase,
    syncSettings.deviceId,
    updateSyncSettings,
  ]);

  const handleImportSyncFile = useCallback(
    async (file: File) => {
      if (!syncPassphrase || syncPassphrase.length < 4) {
        setSyncError('Enter your passphrase to decrypt the .folio file.');
        return;
      }
      try {
        const text = await file.text();
        const env = JSON.parse(text);
        const remote = await decryptSyncPayload(env, syncPassphrase);
        const local = await buildLocalSyncPayload();
        const {merged, conflicts} = mergeSyncPayloads(
          local,
          remote,
          syncSettings.lastSyncedAt
        );
        await applyMergedSyncPayload(merged);
        if (conflicts.length > 0) {
          const nextConflicts = [...syncConflicts, ...conflicts];
          setSyncConflicts(nextConflicts);
          saveSyncConflicts(nextConflicts);
        }
        updateSyncSettings({lastSyncedAt: Date.now(), devices: merged.devices});
        notify('success', 'Imported & merged .folio sync file');
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Import failed');
      }
    },
    [
      applyMergedSyncPayload,
      buildLocalSyncPayload,
      notify,
      syncConflicts,
      syncPassphrase,
      syncSettings.lastSyncedAt,
      updateSyncSettings,
    ]
  );

  const handleResolveConflict = useCallback(
    (conflictId: string, _choice: 'local' | 'remote' | 'both') => {
      const next = syncConflicts.filter((c) => c.id !== conflictId);
      setSyncConflicts(next);
      saveSyncConflicts(next);
      if (next.length === 0) setSyncStatus('idle');
    },
    [syncConflicts]
  );

  const handleForgetDevice = useCallback(() => {
    forgetThisDevice();
    setSyncSettings(loadSyncSettings());
    setSyncConflicts([]);
    setSyncPassphrase('');
    notify('info', 'Forgot this device from sync');
  }, [notify]);

  const buildLiveWorkingCopyPayload = useCallback((): WorkingCopySnapshotPayload | null => {
    if (!activeTab) return null;
    const docKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
    const nbState = notebookDocStateRef.current ?? loadNotebookDocState(docKey);
    const docNotes = studyNotebooks.filter((n) => n.docKey === docKey);
    const prevCopy = activeWorkingCopyRef.current;
    const pageNow = activePageForAutosaveRef.current;
    return extractSnapshotPayload({
      annotations: activeTab.annotations,
      stylusStrokes: stylusHistory.strokes,
      notebookDocState: nbState,
      notebookTheme: activeNotebookTheme,
      studyNotebooks: docNotes,
      studyProgress: {
        lastPage: pageNow,
        bookmarks: activeTab.bookmarks,
        bookmarkItems: reconcileBookmarkItems(
          activeTab.bookmarks,
          activeTab.bookmarkItems
        ),
        pagesVisited: Array.from(
          new Set([...(prevCopy?.studyProgress?.pagesVisited ?? [1]), pageNow])
        ),
        totalStudySeconds: prevCopy?.studyProgress?.totalStudySeconds ?? 0,
        extra: {
          ...(prevCopy?.studyProgress?.extra ?? {}),
          studyMode: studyState,
          snips: docSnips,
        },
      },
      textEditHistory,
      pageReflowShifts: activeTab.pageReflowShifts,
      pageIds: activeTab.pageIds,
    });
  }, [
    activeTab,
    stylusHistory.strokes,
    activeNotebookTheme,
    studyNotebooks,
    studyState,
    docSnips,
    textEditHistory,
  ]);

  const currentLiveCounts = useMemo(() => {
    const payload = buildLiveWorkingCopyPayload();
    return computePayloadItemCounts(payload);
    // notebookStateRev ensures live notebook edits/notes refresh counts immediately
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildLiveWorkingCopyPayload, notebookStateRev]);

  const captureSafetyCheckpoint = useCallback(
    async (
      reason: SafetyVaultReason,
      label?: string
    ): Promise<SafetyVaultCheckpoint | null> => {
      if (!activeTab?.contentHash || !activeTab.activeCopyId) return null;
      const livePayload = buildLiveWorkingCopyPayload();
      if (!livePayload) return null;
      const cp = await recordSafetyVaultCheckpoint({
        contentHash: activeTab.contentHash,
        copyId: activeTab.activeCopyId,
        fileName: activeTab.name,
        copyName: activeWorkingCopyRef.current?.name ?? 'My Copy',
        reason,
        label,
        payload: livePayload,
      });
      if (cp) {
        const list = await listSafetyVaultCheckpoints(activeTab.contentHash);
        setSafetyCheckpoints(list);
        // Mirror to local folder in background if enabled by user
        void writeRollingMirrorBackup(cp);
      }
      return cp;
    },
    [activeTab, buildLiveWorkingCopyPayload]
  );

  captureSafetyVaultRef.current = captureSafetyCheckpoint;

  // Periodic Safety Vault checkpoint every 90s when real edits exist
  useEffect(() => {
    if (!activeTab?.contentHash || !activeTab.activeCopyId) return;
    const interval = window.setInterval(() => {
      void captureSafetyVaultRef.current?.('periodic');
    }, 90_000);
    return () => window.clearInterval(interval);
  }, [activeTab?.contentHash, activeTab?.activeCopyId]);

  const applyWorkingCopyToActiveTab = useCallback(
    async (
      copy: WorkingCopyRecord,
      toastTitle?: string,
      opts?: {
        skipCrashRecovery?: boolean;
        preserveUndoPayload?: WorkingCopySnapshotPayload | null;
        toastOpts?: {actionLabel?: string; onAction?: () => void; durationMs?: number};
      }
    ) => {
      if (!activeTab) return;
      if (opts?.skipCrashRecovery) {
        clearCrashRecoverySnapshot(copy.id);
      } else {
        const recovery = readCrashRecoverySnapshot(copy.id, copy.updatedAt);
        if (recovery) {
          try {
            const recAnns = JSON.parse(recovery.annotationsJson);
            if (Array.isArray(recAnns)) {
              copy = {...copy, annotations: recAnns};
              clearCrashRecoverySnapshot(copy.id);
            }
          } catch {
            // ignore malformed recovery
          }
        }
      }
      const workingBytes = copy.mutatedPdfBytes
        ? copy.mutatedPdfBytes.slice()
        : (activeTab.originalBytes ?? activeTab.bytes).slice();
      const numPages = await getPdfPageCount(workingBytes);
      const posKey = docPositionKey(activeTab.name, workingBytes.byteLength);

      saveNotebookDocState(posKey, copy.notebookDocState);
      notebookDocStateRef.current = copy.notebookDocState;
      saveDocumentStylusStrokes(posKey, copy.stylusStrokes);
      const restoredStudy = copy.studyProgress?.extra?.studyMode as
        | Partial<DocumentStudyModeState>
        | undefined;
      if (restoredStudy) {
        const cleanStudy = sanitizeStudyModeState(restoredStudy);
        saveDocumentStudyMode(posKey, cleanStudy);
        setStudyState(cleanStudy);
      }
      const restoredSnips = copy.studyProgress?.extra?.snips as
        | ScannedSnipRecord[]
        | undefined;
      if (Array.isArray(restoredSnips)) {
        saveDocumentSnips(posKey, restoredSnips);
        setDocSnips(restoredSnips);
      }
      const restoredTemplates = copy.studyProgress?.extra?.templateInstances as
        | TemplatePageInstance[]
        | undefined;
      if (Array.isArray(restoredTemplates)) {
        const reboundTemplates = restoredTemplates.map((inst) => ({
          ...inst,
          docKey: posKey,
        }));
        for (const inst of reboundTemplates) {
          await saveTemplateInstance(inst);
        }
        setDocTemplateInstances(reboundTemplates);
      }
      setStylusHistory({
        strokes: copy.stylusStrokes,
        undoStack: opts?.preserveUndoPayload
          ? [opts.preserveUndoPayload.stylusStrokes]
          : [],
        redoStack: [],
      });
      setTextEditHistory(copy.textEditHistory ?? []);
      setNotebookStateRev((r) => r + 1);
      setWorkingCopySavedAt(copy.updatedAt);

      if (copy.studyNotebooks && copy.studyNotebooks.length > 0) {
        setStudyNotebooks((prev) => {
          const merged = mergeNotebookLists(prev, copy.studyNotebooks);
          saveStudyNotebooksLocal(merged);
          return merged;
        });
      }

      const nextUndoStack = opts?.preserveUndoPayload
        ? [...activeTab.undoStack.slice(-24), opts.preserveUndoPayload.annotations]
        : [];
      if (opts?.preserveUndoPayload) {
        preRestoreUndoRef.current = {
          copyId: copy.id,
          payload: opts.preserveUndoPayload,
        };
      } else {
        preRestoreUndoRef.current = null;
      }

      const restoredPageIds = ensureDocumentPageIds(copy.pageIds, numPages);
      const stampedRestored = stampMissingPageIds(
        restoredPageIds,
        copy.annotations ?? [],
        copy.pageReflowShifts
      );
      skipNextCopyAutosaveRef.current = true;
      updateActiveTab({
        activeCopyId: copy.id,
        copyViewMode: 'copy',
        bytes: workingBytes,
        numPages,
        pageIds: restoredPageIds,
        currentPage: Math.max(
          1,
          Math.min(numPages, copy.studyProgress?.lastPage ?? activeTab.currentPage)
        ),
        bookmarks: copy.studyProgress?.bookmarks ?? [],
        bookmarkItems: reconcileBookmarkItems(
          copy.studyProgress?.bookmarks ?? [],
          copy.studyProgress?.bookmarkItems
        ),
        annotations: stampedRestored.annotations,
        pageReflowShifts:
          Object.keys(stampedRestored.pageReflowShifts).length > 0
            ? stampedRestored.pageReflowShifts
            : undefined,
        undoStack: nextUndoStack,
        redoStack: [],
        version: activeTab.version + 1,
      });
      await refreshWorkingCopyMeta(copy.contentHash, copy.id);
      if (toastTitle) {
        notify('success', toastTitle, undefined, opts?.toastOpts);
      }
    },
    [activeTab, notify, refreshWorkingCopyMeta, updateActiveTab]
  );

  restoreFullPayloadToActiveTabRef.current = async (
    payload: WorkingCopySnapshotPayload,
    toastMsg?: string
  ) => {
    if (!activeTab?.activeCopyId) return;
    const saved = await saveWorkingCopyPatch(activeTab.activeCopyId, payload);
    if (!saved) return;
    await applyWorkingCopyToActiveTab(saved, toastMsg, {
      skipCrashRecovery: true,
    });
  };

  // Step 6: 17 Templates Studio handlers
  const handleSaveTemplateInstance = useCallback(
    async (inst: TemplatePageInstance) => {
      // Optimistically update React state synchronously so textareas never lag
      // behind async IndexedDB writes or wipe out native/custom undo history.
      setDocTemplateInstances((prev) => {
        const idx = prev.findIndex((i) => i.id === inst.id);
        if (idx >= 0) {
          const next = prev.slice();
          next[idx] = inst;
          return next;
        }
        return [inst, ...prev];
      });
      const saved = await saveTemplateInstance(inst);
      setDocTemplateInstances((prev) => {
        const idx = prev.findIndex((i) => i.id === saved.id);
        if (idx >= 0) {
          // Guard against out-of-order IndexedDB responses overwriting newer keystrokes
          if ((prev[idx].updatedAt ?? 0) > (saved.updatedAt ?? 0)) {
            return prev;
          }
          const next = prev.slice();
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
    },
    []
  );

  const handleDeleteTemplateInstance = useCallback(async (id: string) => {
    await deleteTemplateInstance(id);
    setDocTemplateInstances((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const handleDismissTemplateOverlay = useCallback(
    async (inst: TemplatePageInstance) => {
      await handleSaveTemplateInstance({
        ...inst,
        placement: 'studio',
        updatedAt: Date.now(),
      });
      notify(
        'info',
        'Template overlay hidden',
        'Saved safely in Templates Studio (My Sheets) if you want to turn it back on.'
      );
    },
    [handleSaveTemplateInstance, notify]
  );

  const handleRemoveTemplateFromPage = useCallback(
    async (inst: TemplatePageInstance) => {
      await captureSafetyVaultRef.current?.(
        'before-remove-template',
        `Before removing "${inst.title}" from Page ${inst.pageNumber}`
      );
      await deleteTemplateInstance(inst.id);
      setDocTemplateInstances((prev) => prev.filter((i) => i.id !== inst.id));
      notify(
        'info',
        `Removed template from Page ${inst.pageNumber}`,
        'The underlying PDF page remains intact.'
      );
    },
    [notify]
  );

  const handleSaveCustomTemplate = useCallback(async (def: TemplateDefinition) => {
    const saved = await saveCustomTemplate(def);
    setCustomTemplates((prev) => {
      const idx = prev.findIndex((t) => t.id === saved.id);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
  }, []);

  const handleDeleteCustomTemplate = useCallback(async (id: string) => {
    await deleteCustomTemplate(id);
    setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleInsertTemplateIntoPdf = useCallback(
    async (inst: TemplatePageInstance, def: TemplateDefinition) => {
      if (!activeTab) return;
      if (isViewingOriginal) {
        notify('info', 'Viewing read-only Original', 'Switch to "My copy" to insert pages.');
        return;
      }
      // Paint clean template paper/frame onto the inserted PDF page, then bind the live writable instance
      // so the user can type, draw ink, add images, or drag Mind Map nodes right on the page!
      const blankFrameInst: TemplatePageInstance = {
        ...inst,
        zoneValues: {},
        zoneImages: {},
        stylusStrokes: [],
      };
      const nextBytes = await insertTemplatePageIntoPdf(
        activeTab.bytes,
        activeTab.currentPage,
        blankFrameInst,
        def,
        activeNotebookTheme
      );
      const nextNumPages = activeTab.numPages + 1;
      const insertedPage = Math.min(nextNumPages, activeTab.currentPage + 1);
      const newDocKey = docPositionKey(activeTab.name, nextBytes.byteLength);
      const bound: TemplatePageInstance = {
        ...inst,
        docKey: newDocKey,
        pageNumber: insertedPage,
        placement: 'page',
        updatedAt: Date.now(),
      };
      replaceActiveTabBytes(
        nextBytes,
        nextNumPages,
        `Inserted writable "${inst.title}" after Page ${activeTab.currentPage}`,
        false,
        {kind: 'insert', afterPage: activeTab.currentPage, count: 1},
        undefined,
        [bound]
      );
      updateActiveTab({currentPage: insertedPage});
      if (activeTab.activeCopyId) {
        void saveWorkingCopyPatch(activeTab.activeCopyId, {
          mutatedPdfBytes: nextBytes.slice(),
        });
      }
      setTemplateModalOpen(false);
    },
    [
      activeTab,
      isViewingOriginal,
      activeNotebookTheme,
      replaceActiveTabBytes,
      updateActiveTab,
      notify,
    ]
  );

  // Step 7: Exam & Multi-Doc Power Tools handlers (Split-Screen, Global Search, Region Snips)
  const handleToggleSplitScreen = useCallback(() => {
    setSplitScreenOpen((prev) => {
      const next = !prev;
      if (next) {
        void listVaultFiles()
          .then(setVaultFilesForSplit)
          .catch(() => setVaultFilesForSplit([]));
        if (!splitSource) {
          const otherTab = tabs.find((t) => t.id !== activeTabId) ?? activeTab;
          if (otherTab) {
            setSplitSource({
              id: otherTab.id,
              name: otherTab.name,
              bytes: otherTab.bytes,
            });
          }
        }
      }
      return next;
    });
  }, [splitSource, tabs, activeTabId, activeTab]);

  const handleUpdateDocSnips = useCallback(
    (next: ScannedSnipRecord[]) => {
      setDocSnips(next);
      if (activeDocKey) saveDocumentSnips(activeDocKey, next);
    },
    [activeDocKey]
  );

  const handleStartRegionSnip = useCallback(() => {
    if (!activeTab) return;
    if (isViewingOriginal) {
      notify('info', 'Viewing read-only Original', 'Switch to "My copy" to save snips.');
      return;
    }
    setExamModalTab('none');
    setStylusActive(false);
    setLaserActive(false);
    setOcclusionMode('off');
    setActiveTool('select');
    if (preferences.notebookMode) {
      handleToggleNotebookMode();
    }
    setSnipModeActive(true);
    notify(
      'info',
      'Drag on any PDF page to snip a diagram',
      'Press Esc anytime to cancel snipping.'
    );
  }, [activeTab, isViewingOriginal, preferences.notebookMode, handleToggleNotebookMode, notify]);

  const handleSendSnipToNotes = useCallback(
    (snip: ScannedSnipRecord) => {
      const pinSummary =
        snip.pins.length > 0
          ? ' · Labels: ' + snip.pins.map((p, i) => `${i + 1}) ${p.label}`).join('; ')
          : '';
      appendSelectionEntryToNotes(
        `${snip.title}${pinSummary}`,
        snip.pageNumber,
        false,
        {
          imageDataUrl: snip.dataUrl,
          imageCaption: `${snip.title} [[p.${snip.pageNumber}]]`,
          includePageCitation: true,
          openSplitNotes: true,
        }
      );
      setExamModalTab('none');
    },
    [appendSelectionEntryToNotes]
  );

  const handleCaptureSnip = useCallback(
    (payload: {
      pageNumber: number;
      dataUrl: string;
      width: number;
      height: number;
      sourceRect: {x: number; y: number; w: number; h: number};
    }) => {
      const snip: ScannedSnipRecord = {
        id: `snip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docKey: activeDocKey,
        pageNumber: payload.pageNumber,
        title: `Diagram p.${payload.pageNumber}`,
        dataUrl: payload.dataUrl,
        width: payload.width,
        height: payload.height,
        sourceRect: payload.sourceRect,
        pins: [],
        createdAt: Date.now(),
      };
      setDocSnips((prev) => {
        const next = [snip, ...prev];
        if (activeDocKey) saveDocumentSnips(activeDocKey, next);
        return next;
      });
      setSnipModeActive(false);
      setExamModalTab('snips');
      notify(
        'success',
        `Captured snip from Page ${payload.pageNumber}`,
        'Send directly to Study Notes with [[p.' + payload.pageNumber + ']] or place label pins.',
        {
          actionLabel: 'Send to Note',
          onAction: () => handleSendSnipToNotes(snip),
          durationMs: 6500,
        }
      );
    },
    [activeDocKey, handleSendSnipToNotes, notify]
  );

  const handleJumpToGlobalResult = useCallback(
    async (res: GlobalSearchResult) => {
      const targetTab =
        (res.tabId ? tabs.find((t) => t.id === res.tabId) : null) ??
        tabs.find((t) => t.name === res.fileName) ??
        null;

      if (targetTab) {
        setActiveTabId(targetTab.id);
        setShowStartScreen(false);
        setRibbonTab('home');
        if (res.pageNumber) {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === targetTab.id
                ? {
                    ...t,
                    currentPage: Math.max(1, Math.min(t.numPages, res.pageNumber!)),
                  }
                : t
            )
          );
        }
        setExamModalTab('none');
        return;
      }

      if (res.contentHash) {
        const orig = await getOriginalPdfByHash(res.contentHash);
        if (orig) {
          await openPdfBytesInTab(orig.originalName, orig.bytes, false);
          if (res.pageNumber) {
            setTimeout(() => {
              updateActiveTab({currentPage: res.pageNumber!});
            }, 60);
          }
          setExamModalTab('none');
          return;
        }
      }

      if (res.sourceType === 'note') {
        setNotesOpen(true);
        setExamModalTab('none');
      } else if (res.sourceType === 'template') {
        setTemplateModalOpen(true);
        setExamModalTab('none');
      } else {
        notify('info', `Match in "${res.fileName}"`, res.snippet);
      }
    },
    [tabs, openPdfBytesInTab, updateActiveTab, notify]
  );

  const handleChangeCopyViewMode = useCallback(
    (mode: WorkingCopyViewMode) => {
      if (!activeTab) return;
      if (mode === 'original') {
        setStylusActive(false);
        setActiveTool('select');
        setSelectedTextAnnId(null);
        setFormatPainterStyle(null);
        setOcclusionMode((prev) => (prev === 'draw' ? 'off' : prev));
      }
      updateActiveTab({copyViewMode: mode});
    },
    [activeTab, updateActiveTab]
  );

  // --- Step 2: Upgraded Text Edit Studio handlers ---
  const recordTextEditHistory = useCallback(
    (entry: {
      action:
        | 'edit'
        | 'add'
        | 'reset-line'
        | 'reset-page'
        | 'find-replace'
        | 'notebook-edit';
      pageNumber: number;
      annotationId?: string;
      beforeText?: string;
      afterText?: string;
    }) => {
      const full: TextEditHistoryEntry = {
        id: `teh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        surface:
          entry.action === 'notebook-edit' || preferences.notebookMode
            ? 'notebook'
            : 'original',
        ...entry,
      };
      setTextEditHistory((prev) => [full, ...prev].slice(0, 80));
    },
    [preferences.notebookMode]
  );

  const selectedTextAnnotation = useMemo(
    () =>
      activeTab?.annotations.find(
        (a) =>
          a.id === selectedTextAnnId &&
          (a.tool === 'text' || a.tool === 'textEdit')
      ) ?? null,
    [activeTab?.annotations, selectedTextAnnId]
  );

  // Sync toolbar formatting preview whenever user selects a text / textEdit box
  useEffect(() => {
    if (selectedTextAnnotation) {
      setTextEditFormat(extractFormatFromAnnotation(selectedTextAnnotation));
    }
  }, [selectedTextAnnotation]);

  const handleGroupedLinesReady = useCallback(
    (pageNumber: number, lines: GroupedPdfTextLine[]) => {
      pageGroupedLinesRef.current.set(pageNumber, lines);
    },
    []
  );

  const handlePatchTextEditFormat = useCallback(
    (patch: Partial<TextEditFormatStyle>) => {
      setTextEditFormat((prev) => {
        const next = {...prev, ...patch};
        if (selectedTextAnnId) {
          handleUpdateAnnotation(
            selectedTextAnnId,
            applyFormatToAnnotationPatch(next)
          );
        }
        return next;
      });
      if (patch.fontSize) setFontSize(patch.fontSize);
      if (patch.color) setActiveColor(patch.color);
    },
    [selectedTextAnnId, handleUpdateAnnotation]
  );

  const handleToggleFormatPainter = useCallback(() => {
    if (formatPainterStyle) {
      setFormatPainterStyle(null);
      return;
    }
    if (selectedTextAnnotation) {
      setFormatPainterStyle(extractFormatFromAnnotation(selectedTextAnnotation));
      notify(
        'info',
        'Format painter active',
        'Click any text box or edited line to apply this style.'
      );
    }
  }, [formatPainterStyle, selectedTextAnnotation, notify]);

  const handleApplyFormatPainter = useCallback(
    (targetId: string) => {
      if (!formatPainterStyle) return;
      handleUpdateAnnotation(
        targetId,
        applyFormatToAnnotationPatch(formatPainterStyle)
      );
      setFormatPainterStyle(null);
      notify('success', 'Applied copied text style');
    },
    [formatPainterStyle, handleUpdateAnnotation, notify]
  );

  // Run 3: Selected Image Annotation + Home/Insert Studio handlers
  const selectedImageAnnotation = useMemo(
    () =>
      activeTab?.annotations.find(
        (a) => a.id === selectedImageId && a.tool === 'image'
      ) ?? null,
    [activeTab?.annotations, selectedImageId]
  );

  const handleChangeSelectedTextCase = useCallback(
    (mode: TextCaseMode) => {
      if (!selectedTextAnnotation || isReadOnlyCanvas) return;
      const next = transformTextCase(selectedTextAnnotation.text ?? '', mode);
      handleUpdateAnnotation(selectedTextAnnotation.id, {text: next});
    },
    [selectedTextAnnotation, isReadOnlyCanvas, handleUpdateAnnotation]
  );

  const handleToggleSelectedBullets = useCallback(() => {
    if (!selectedTextAnnotation || isReadOnlyCanvas) return;
    const next = toggleBulletList(selectedTextAnnotation.text ?? '');
    handleUpdateAnnotation(selectedTextAnnotation.id, {text: next});
  }, [selectedTextAnnotation, isReadOnlyCanvas, handleUpdateAnnotation]);

  const handleToggleSelectedNumbering = useCallback(() => {
    if (!selectedTextAnnotation || isReadOnlyCanvas) return;
    const next = toggleNumberedList(selectedTextAnnotation.text ?? '');
    handleUpdateAnnotation(selectedTextAnnotation.id, {text: next});
  }, [selectedTextAnnotation, isReadOnlyCanvas, handleUpdateAnnotation]);

  const handleDropOrPasteImage = useCallback(
    (dataUrl: string, aspect: number, pageNumber: number) => {
      if (!activeTab || isReadOnlyCanvas) {
        notify('info', 'Copy is read-only', 'Unlock or switch to My copy to insert images.');
        return;
      }
      const safeAspect = Math.max(0.2, Math.min(8, aspect || 1.5));
      if (preferences.notebookMode && activeDocKey) {
        const prev =
          notebookDocStateRef.current ?? loadNotebookDocState(activeDocKey);
        const pageImgs = prev.notebookPageImages?.[pageNumber] ?? [];
        const nextState: NotebookDocState = {
          ...prev,
          notebookPageImages: {
            ...(prev.notebookPageImages ?? {}),
            [pageNumber]: [
              ...pageImgs,
              {
                id: `nbimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                dataUrl,
                widthPct: 68,
              },
            ],
          },
        };
        notebookDocStateRef.current = nextState;
        saveNotebookDocState(activeDocKey, nextState);
        setNotebookStateRev((r) => r + 1);
        setNotebookEditSaveTick((t) => t + 1);
        notify('success', 'Picture inserted in Notebook view');
        return;
      }
      const w = 0.38;
      const h = Math.max(0.08, Math.min(0.5, (w / safeAspect) * 0.72));
      const newId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      handleAddAnnotation({
        id: newId,
        pageNumber,
        tool: 'image',
        x: 0.14,
        y: 0.14,
        w,
        h,
        color: '#141B29',
        strokeWidth: 1,
        coverBgColor: '#FFFFFF',
        imageDataUrl: dataUrl,
        originalImageDataUrl: dataUrl,
        zOrder: 0,
        createdAt: Date.now(),
      });
      setActiveTool('select');
      setSelectedImageId(newId);
      notify('success', 'Picture inserted', 'Use Picture Format to crop, frame, or adjust.');
    },
    [activeTab, isReadOnlyCanvas, preferences.notebookMode, activeDocKey, handleAddAnnotation, notify]
  );

  const handleInsertGridTable = useCallback(
    (rows: number, cols: number) => {
      if (!activeTab || isReadOnlyCanvas) return;
      const tbl = createEmptyTable(rows, cols);
      const pageNumber = activeTab.currentPage;
      if (preferences.notebookMode && activeDocKey) {
        const prev =
          notebookDocStateRef.current ?? loadNotebookDocState(activeDocKey);
        const existing = prev.notebookPageTables?.[pageNumber] ?? [];
        const nextState: NotebookDocState = {
          ...prev,
          notebookPageTables: {
            ...(prev.notebookPageTables ?? {}),
            [pageNumber]: [...existing, tbl],
          },
        };
        notebookDocStateRef.current = nextState;
        saveNotebookDocState(activeDocKey, nextState);
        setNotebookStateRev((r) => r + 1);
        setNotebookEditSaveTick((t) => t + 1);
        notify('success', `Inserted ${rows}×${cols} table`);
        return;
      }
      handleAddAnnotation({
        id: `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber,
        tool: 'table',
        x: 0.08,
        y: 0.18,
        w: 0.84,
        h: Math.min(0.45, Math.max(0.12, rows * 0.042 + 0.03)),
        color: '#141B29',
        coverBgColor: '#FFFFFF',
        strokeWidth: 1,
        fontSize: 11,
        tableData: tbl,
        createdAt: Date.now(),
      });
      setActiveTool('select');
      notify('success', `Inserted ${rows}×${cols} table`, 'Supports formulas (=SUM, =AVERAGE, =IF...) and AutoSum.');
    },
    [activeTab, isReadOnlyCanvas, preferences.notebookMode, activeDocKey, handleAddAnnotation, notify]
  );

  const handleSaveChart = useCallback(
    (chart: ChartData) => {
      if (!activeTab || isReadOnlyCanvas) return;
      if (chartModalState.editingAnnotationId) {
        handleUpdateAnnotation(chartModalState.editingAnnotationId, {
          chartData: chart,
        });
        notify('success', 'Chart updated');
        return;
      }
      if (
        chartModalState.editingNotebookPage !== undefined &&
        activeDocKey
      ) {
        const pNum = chartModalState.editingNotebookPage;
        const prev =
          notebookDocStateRef.current ?? loadNotebookDocState(activeDocKey);
        const list = prev.notebookPageCharts?.[pNum] ?? [];
        const nextList = list.some((c) => c.id === chart.id)
          ? list.map((c) => (c.id === chart.id ? chart : c))
          : [...list, chart];
        const nextState: NotebookDocState = {
          ...prev,
          notebookPageCharts: {
            ...(prev.notebookPageCharts ?? {}),
            [pNum]: nextList,
          },
        };
        notebookDocStateRef.current = nextState;
        saveNotebookDocState(activeDocKey, nextState);
        setNotebookStateRev((r) => r + 1);
        setNotebookEditSaveTick((t) => t + 1);
        notify('success', 'Chart saved to Notebook');
        return;
      }
      if (preferences.notebookMode && activeDocKey) {
        const pNum = activeTab.currentPage;
        const prev =
          notebookDocStateRef.current ?? loadNotebookDocState(activeDocKey);
        const existing = prev.notebookPageCharts?.[pNum] ?? [];
        const nextState: NotebookDocState = {
          ...prev,
          notebookPageCharts: {
            ...(prev.notebookPageCharts ?? {}),
            [pNum]: [...existing, chart],
          },
        };
        notebookDocStateRef.current = nextState;
        saveNotebookDocState(activeDocKey, nextState);
        setNotebookStateRev((r) => r + 1);
        setNotebookEditSaveTick((t) => t + 1);
        notify('success', 'Chart inserted in Notebook view');
        return;
      }
      handleAddAnnotation({
        id: `chart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: activeTab.currentPage,
        tool: 'chart',
        x: 0.1,
        y: 0.16,
        w: 0.62,
        h: 0.34,
        color: '#2563EB',
        strokeWidth: 1,
        chartData: chart,
        createdAt: Date.now(),
      });
      setActiveTool('select');
      notify('success', 'Chart inserted', 'Drag to move, resize, or export crisp vector PDF.');
    },
    [
      activeTab,
      isReadOnlyCanvas,
      chartModalState,
      preferences.notebookMode,
      activeDocKey,
      handleUpdateAnnotation,
      handleAddAnnotation,
      notify,
    ]
  );

  const getLivePageAspectRatio = useCallback((pageNumber: number): number => {
    const el = document.querySelector(`[data-page-number="${pageNumber}"]`);
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        return rect.width / rect.height;
      }
    }
    return 595 / 842; // A4 portrait fallback
  }, []);

  const fitNormalizedBox = useCallback(
    (
      natW: number,
      natH: number,
      pageAspect: number,
      preferredW: number,
      maxW: number,
      maxH: number,
      minH: number
    ): {w: number; h: number} => {
      const safeNatW = Math.max(1, natW);
      const safeNatH = Math.max(1, natH);
      const safePageAspect =
        Number.isFinite(pageAspect) && pageAspect > 0.2 ? pageAspect : 595 / 842;
      const hPerW = (safeNatH / safeNatW) * safePageAspect;
      let w = Math.min(maxW, Math.max(0.08, preferredW));
      let h = w * hPerW;
      if (h > maxH) {
        h = maxH;
        w = h / hPerW;
      }
      if (h < minH) {
        h = minH;
        w = Math.min(maxW, h / hPerW);
        h = w * hPerW;
      }
      return {w, h};
    },
    []
  );

  const handleInsertVaultAsset = useCallback(
    async (placed: PlacedVaultAsset) => {
      if (!activeTab || isReadOnlyCanvas) return;
      try {
        const isSvg = Boolean(placed.isInlineSvg || placed.artSrc.trim().startsWith('<svg'));
        const viewBoxMatch = isSvg
          ? placed.artSrc.match(
              /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i
            )
          : null;
        const vbW = viewBoxMatch ? Number(viewBoxMatch[1]) : 0;
        const vbH = viewBoxMatch ? Number(viewBoxMatch[2]) : 0;
        const src = isSvg
          ? URL.createObjectURL(
              new Blob([placed.artSrc], {type: 'image/svg+xml;charset=utf-8'})
            )
          : getVaultArtDataUrl(placed.artSrc, false);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to load diagram image'));
          img.src = src;
        });
        const natW = placed.width || (vbW > 0 ? vbW : 0) || img.naturalWidth || 600;
        const natH = placed.height || (vbH > 0 ? vbH : 0) || img.naturalHeight || 400;
        const maxDim = Math.max(natW, natH);
        const rasterScale = Math.max(1, Math.min(4, 2048 / Math.max(1, maxDim)));
        const w = Math.max(1, Math.min(2048, Math.round(natW * rasterScale)));
        const h = Math.max(1, Math.min(2048, Math.round(natH * rasterScale)));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        if (isSvg) URL.revokeObjectURL(src);

        // Bake Layer 2 callout pins & pastel pills onto the PNG when labels are visible
        if (placed.showLabels !== false && Array.isArray(placed.labelMap) && placed.labelMap.length > 0) {
          const fs = Math.max(11, Math.min(36, Math.round(w * 0.024)));
          ctx.font = `600 ${fs}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const pin of placed.labelMap) {
            const ax = pin.x * w;
            const ay = pin.y * h;
            const lx = pin.lx * w;
            const ly = pin.ly * h;
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = Math.max(1.2, w * 0.0022);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(lx, ly);
            ctx.stroke();

            ctx.fillStyle = pin.color || '#FEF08A';
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = Math.max(1, w * 0.0018);
            ctx.beginPath();
            ctx.arc(ax, ay, Math.max(4, w * 0.008), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            const label = String(pin.label || '').slice(0, 32);
            if (!label) continue;
            const tw = ctx.measureText(label).width;
            const padX = Math.max(14, Math.round(fs * 0.9));
            const pw = tw + padX;
            const ph = fs + Math.max(10, Math.round(fs * 0.6));
            const rx = Math.max(4, Math.min(w - pw - 4, lx - pw / 2));
            const ry = Math.max(4, Math.min(h - ph - 4, ly - ph / 2));
            ctx.fillStyle = pin.color || '#FEF08A';
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = Math.max(1, w * 0.0012);
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(rx, ry, pw, ph, Math.max(6, Math.round(fs * 0.4)));
            } else {
              ctx.rect(rx, ry, pw, ph);
            }
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#0F172A';
            ctx.fillText(label, rx + pw / 2, ry + ph / 2 + 0.5);
          }
        }

        const dataUrl = canvas.toDataURL('image/png');
        const pageAspect = getLivePageAspectRatio(activeTab.currentPage);
        const {w: boxW, h: boxH} = fitNormalizedBox(
          natW,
          natH,
          pageAspect,
          0.48,
          0.78,
          0.62,
          0.1
        );
        const startX = Math.max(0.06, Math.min(0.94 - boxW, (1 - boxW) / 2));
        const startY = Math.max(0.06, Math.min(0.86 - boxH, 0.14));
        handleAddAnnotation({
          id: `vault-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber: activeTab.currentPage,
          tool: 'image',
          x: startX,
          y: startY,
          w: boxW,
          h: boxH,
          color: '#0F766E',
          strokeWidth: 1,
          imageDataUrl: dataUrl,
          imageFormat: {...DEFAULT_IMAGE_FORMAT},
          createdAt: Date.now(),
        });
        setStudyVaultOpen(false);
        setActiveTool('select');
        notify('success', `Inserted: ${placed.title}`);
      } catch (err) {
        notify('error', 'Could not insert diagram', String(err));
      }
    },
    [
      activeTab,
      isReadOnlyCanvas,
      getLivePageAspectRatio,
      fitNormalizedBox,
      handleAddAnnotation,
      notify,
    ],
  );

  const handleSaveDiagram = useCallback(
    (diagram: DiagramData) => {
      if (!activeTab || isReadOnlyCanvas) return;
      if (diagramModalState.editingAnnotationId) {
        handleUpdateAnnotation(diagramModalState.editingAnnotationId, {
          diagramData: diagram,
        });
        setDiagramModalState({open: false});
        notify('success', 'Diagram updated');
        return;
      }
      if (
        diagramModalState.editingNotebookPage !== undefined &&
        activeDocKey
      ) {
        const pNum = diagramModalState.editingNotebookPage;
        const prev =
          notebookDocStateRef.current ?? loadNotebookDocState(activeDocKey);
        const list = prev.notebookPageDiagrams?.[pNum] ?? [];
        const nextList = list.some((d) => d.id === diagram.id)
          ? list.map((d) => (d.id === diagram.id ? diagram : d))
          : [...list, diagram];
        const nextState: NotebookDocState = {
          ...prev,
          notebookPageDiagrams: {
            ...(prev.notebookPageDiagrams ?? {}),
            [pNum]: nextList,
          },
        };
        notebookDocStateRef.current = nextState;
        saveNotebookDocState(activeDocKey, nextState);
        setNotebookStateRev((r) => r + 1);
        setNotebookEditSaveTick((t) => t + 1);
        setDiagramModalState({open: false});
        notify('success', 'Diagram saved to Notebook');
        return;
      }
      if (preferences.notebookMode && activeDocKey) {
        const pNum = activeTab.currentPage;
        const prev =
          notebookDocStateRef.current ?? loadNotebookDocState(activeDocKey);
        const existing = prev.notebookPageDiagrams?.[pNum] ?? [];
        const nextState: NotebookDocState = {
          ...prev,
          notebookPageDiagrams: {
            ...(prev.notebookPageDiagrams ?? {}),
            [pNum]: [...existing, diagram],
          },
        };
        notebookDocStateRef.current = nextState;
        saveNotebookDocState(activeDocKey, nextState);
        setNotebookStateRev((r) => r + 1);
        setNotebookEditSaveTick((t) => t + 1);
        setDiagramModalState({open: false});
        notify('success', 'Diagram inserted in Notebook view');
        return;
      }
      const pageAspect = getLivePageAspectRatio(activeTab.currentPage);
      const {w: diagBoxW, h: diagBoxH} = fitNormalizedBox(
        diagram.width || 680,
        diagram.height || 400,
        pageAspect,
        0.66,
        0.82,
        0.56,
        0.14
      );
      handleAddAnnotation({
        id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: activeTab.currentPage,
        tool: 'diagram',
        x: Math.max(0.06, Math.min(0.94 - diagBoxW, (1 - diagBoxW) / 2)),
        y: 0.14,
        w: diagBoxW,
        h: diagBoxH,
        color: '#D93025',
        strokeWidth: 1,
        diagramData: diagram,
        createdAt: Date.now(),
      });
      setDiagramModalState({open: false});
      setActiveTool('select');
      notify('success', 'Diagram inserted', 'Drag to move, resize, or export crisp vector PDF.');
    },
    [
      activeTab,
      isReadOnlyCanvas,
      diagramModalState,
      preferences.notebookMode,
      activeDocKey,
      getLivePageAspectRatio,
      fitNormalizedBox,
      handleUpdateAnnotation,
      handleAddAnnotation,
      notify,
    ]
  );

  const handleInsertEquation = useCallback(
    (displayText: string, latex: string) => {
      if (!activeTab || isReadOnlyCanvas) return;
      handleAddAnnotation({
        id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: activeTab.currentPage,
        tool: 'equation',
        x: 0.16,
        y: 0.22,
        w: 0.36,
        h: 0.055,
        color: '#141B29',
        strokeWidth: 1,
        fontSize: 16,
        text: displayText,
        equationLatex: latex,
        createdAt: Date.now(),
      });
      setActiveTool('select');
      notify('success', 'Equation inserted');
    },
    [activeTab, isReadOnlyCanvas, handleAddAnnotation, notify]
  );

  const handleInsertSymbol = useCallback(
    (symbol: string) => {
      if (!activeTab || isReadOnlyCanvas) return;
      if (selectedTextAnnotation) {
        handleUpdateAnnotation(selectedTextAnnotation.id, {
          text: `${selectedTextAnnotation.text ?? ''}${symbol}`,
        });
        notify('success', `Inserted symbol ${symbol}`);
        return;
      }
      const newId = `sym-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      handleAddAnnotation({
        id: newId,
        pageNumber: activeTab.currentPage,
        tool: 'text',
        x: 0.18,
        y: 0.2,
        w: 0.16,
        h: 0.045,
        color: textEditFormat.color,
        strokeWidth: 1,
        fontSize: Math.max(14, textEditFormat.fontSize),
        fontFamily: 'serif',
        text: symbol,
        createdAt: Date.now(),
      });
      setSelectedTextAnnId(newId);
      setActiveTool('select');
      notify('success', `Inserted symbol ${symbol}`);
    },
    [
      activeTab,
      isReadOnlyCanvas,
      selectedTextAnnotation,
      handleUpdateAnnotation,
      handleAddAnnotation,
      textEditFormat,
      notify,
    ]
  );

  const handleInsertHyperlink = useCallback(
    (payload: {label: string; url?: string; pageNumber?: number}) => {
      if (!activeTab || isReadOnlyCanvas) return;
      const safeUrl =
        payload.url !== undefined
          ? sanitizeSafeUrl(payload.url, {autoHttps: true})
          : undefined;
      if (payload.url !== undefined && !safeUrl) {
        notify('error', 'Blocked unsafe link address');
        return;
      }
      handleAddAnnotation({
        id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: activeTab.currentPage,
        tool: 'hyperlink',
        x: 0.14,
        y: 0.2,
        w: 0.3,
        h: 0.04,
        color: '#1D4ED8',
        strokeWidth: 1,
        fontSize: 12,
        text: payload.label,
        linkUrl: safeUrl ?? undefined,
        linkPageNumber: payload.pageNumber,
        createdAt: Date.now(),
      });
      setActiveTool('select');
      notify(
        'success',
        payload.pageNumber
          ? `Page jump link to p.${payload.pageNumber} inserted`
          : 'Hyperlink inserted'
      );
    },
    [activeTab, isReadOnlyCanvas, handleAddAnnotation, notify]
  );

  const handleCreateChartFromTable = useCallback(
    (chart: ChartData, pageNumber: number) => {
      setChartModalState({
        open: true,
        editingNotebookPage: preferences.notebookMode ? pageNumber : undefined,
        initialChart: chart,
      });
    },
    [preferences.notebookMode]
  );

  const handleCreateDiagramFromTable = useCallback(
    (diagram: DiagramData, pageNumber: number) => {
      setDiagramModalState({
        open: true,
        editingNotebookPage: preferences.notebookMode ? pageNumber : undefined,
        initialDiagram: diagram,
      });
    },
    [preferences.notebookMode]
  );

  const handleAddTextAnywhere = useCallback(() => {
    if (!activeTab || isViewingOriginal) return;
    const newId = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    handleAddAnnotation({
      id: newId,
      pageNumber: activeTab.currentPage,
      tool: 'text',
      x: 0.14,
      y: 0.16,
      w: 0.36,
      h: 0.06,
      color: textEditFormat.color,
      strokeWidth: 1,
      fontSize: textEditFormat.fontSize,
      fontFamily: textEditFormat.fontFamily,
      isBold: textEditFormat.isBold,
      isItalic: textEditFormat.isItalic,
      isUnderline: textEditFormat.isUnderline,
      highlightBgColor:
        textEditFormat.highlightBgColor === 'transparent'
          ? undefined
          : textEditFormat.highlightBgColor,
      textAlign: textEditFormat.textAlign,
      lineHeight: textEditFormat.lineHeight,
      letterSpacing: textEditFormat.letterSpacing,
      rotation: 0,
      text: 'Double-click to edit text',
      createdAt: Date.now(),
    });
    setSelectedTextAnnId(newId);
    recordTextEditHistory({
      action: 'add',
      pageNumber: activeTab.currentPage,
      annotationId: newId,
      afterText: 'Double-click to edit text',
    });
  }, [
    activeTab,
    isViewingOriginal,
    handleAddAnnotation,
    textEditFormat,
    recordTextEditHistory,
  ]);

  const handleFindAndReplaceText = useCallback(
    (query: string, replacement: string, caseSensitive: boolean) => {
      if (!activeTab || !query || isViewingOriginal) return;
      const pageNum = activeTab.currentPage;

      if (preferences.notebookMode) {
        const reflow = getReflowPageDataRef.current?.(pageNum);
        const docKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
        const curState =
          notebookDocStateRef.current ?? loadNotebookDocState(docKey);
        const nextEdits = {...(curState.notebookTextEdits ?? {})};
        const flags = caseSensitive ? 'g' : 'gi';
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(escaped, flags);
        let replacedCount = 0;

        for (const block of reflow?.blocks ?? []) {
          if (block.kind !== 'heading' && block.kind !== 'paragraph') continue;
          const key = `${pageNum}::${block.id}`;
          const curText = nextEdits[key] ?? block.text;
          const matches = curText.match(re);
          if (matches && matches.length > 0) {
            replacedCount += matches.length;
            nextEdits[key] = curText.replace(re, replacement);
          }
        }
        if (replacedCount === 0) {
          notify('info', `No matches for "${query}" on page ${pageNum}`);
          return;
        }
        const nextState: NotebookDocState = {
          ...curState,
          notebookTextEdits: nextEdits,
        };
        saveNotebookDocState(docKey, nextState);
        notebookDocStateRef.current = nextState;
        setNotebookStateRev((r) => r + 1);
        recordTextEditHistory({
          action: 'find-replace',
          pageNumber: pageNum,
          beforeText: query,
          afterText: `${replacement} (${replacedCount}× in Notebook)`,
        });
        notify(
          'success',
          `Replaced ${replacedCount} match${replacedCount === 1 ? '' : 'es'} in Notebook`
        );
        return;
      }

      const pageLines = pageGroupedLinesRef.current.get(pageNum) ?? [];
      const result = findAndReplaceTextEdits({
        annotations: activeTab.annotations,
        pageLines,
        query,
        replacement,
        caseSensitive,
        pageFilter: pageNum,
      });
      if (result.replacedCount === 0) {
        notify('info', `No matches for "${query}" on page ${pageNum}`);
        return;
      }
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTab.id
            ? {
                ...t,
                undoStack: [...t.undoStack.slice(-24), t.annotations],
                redoStack: [],
                annotations: result.nextAnnotations,
                isDirty: true,
              }
            : t
        )
      );
      recordTextEditHistory({
        action: 'find-replace',
        pageNumber: pageNum,
        beforeText: query,
        afterText: `${replacement} (${result.replacedCount}×)`,
      });
      notify(
        'success',
        `Replaced ${result.replacedCount} occurrence${result.replacedCount === 1 ? '' : 's'} on Page ${pageNum}`
      );
    },
    [
      activeTab,
      isViewingOriginal,
      preferences.notebookMode,
      notify,
      recordTextEditHistory,
    ]
  );

  const handleResetSelectedTextLine = useCallback(() => {
    if (!selectedTextAnnotation || !activeTab) return;
    recordTextEditHistory({
      action: 'reset-line',
      pageNumber: selectedTextAnnotation.pageNumber,
      annotationId: selectedTextAnnotation.id,
      beforeText: selectedTextAnnotation.text,
      afterText:
        selectedTextAnnotation.originalText ??
        selectedTextAnnotation.selectedText,
    });
    handleDeleteAnnotation(selectedTextAnnotation.id);
    setSelectedTextAnnId(null);
    notify('info', 'Reset line back to original PDF text');
  }, [selectedTextAnnotation, activeTab, recordTextEditHistory, handleDeleteAnnotation, notify]);

  const handleResetCurrentPageTextEdits = useCallback(() => {
    if (!activeTab || isViewingOriginal) return;
    const pageNum = activeTab.currentPage;

    if (preferences.notebookMode) {
      const docKey = docPositionKey(activeTab.name, activeTab.bytes.byteLength);
      const curState =
        notebookDocStateRef.current ?? loadNotebookDocState(docKey);
      const prefix = `${pageNum}::`;
      const existingKeys = Object.keys(curState.notebookTextEdits ?? {}).filter(
        (k) => k.startsWith(prefix)
      );
      if (existingKeys.length === 0) {
        notify('info', `No Notebook text edits on Page ${pageNum}`);
        return;
      }
      void captureSafetyCheckpoint('before-reset-page', `Before Reset Page ${pageNum}`);
      const nextEdits = {...(curState.notebookTextEdits ?? {})};
      for (const k of existingKeys) delete nextEdits[k];
      const nextState: NotebookDocState = {
        ...curState,
        notebookTextEdits: nextEdits,
      };
      saveNotebookDocState(docKey, nextState);
      notebookDocStateRef.current = nextState;
      setNotebookStateRev((r) => r + 1);
      recordTextEditHistory({
        action: 'reset-page',
        pageNumber: pageNum,
        afterText: `Reset ${existingKeys.length} Notebook edit(s)`,
      });
      notify('info', `Reset Page ${pageNum} Notebook text edits`);
      return;
    }

    const pageTextAnns = activeTab.annotations.filter(
      (a) =>
        a.pageNumber === pageNum && (a.tool === 'text' || a.tool === 'textEdit')
    );
    if (pageTextAnns.length === 0) {
      notify('info', `No text edits on Page ${pageNum}`);
      return;
    }
    void captureSafetyCheckpoint('before-reset-page', `Before Reset Page ${pageNum}`);
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTab.id
          ? {
              ...t,
              undoStack: [...t.undoStack.slice(-24), t.annotations],
              redoStack: [],
              annotations: t.annotations.filter(
                (a) =>
                  !(
                    a.pageNumber === pageNum &&
                    (a.tool === 'text' || a.tool === 'textEdit')
                  )
              ),
              isDirty: true,
            }
          : t
      )
    );
    setSelectedTextAnnId(null);
    recordTextEditHistory({
      action: 'reset-page',
      pageNumber: pageNum,
      afterText: `Reset ${pageTextAnns.length} text edit(s)`,
    });
    notify('info', `Reset all text edits on Page ${pageNum}`);
  }, [
    activeTab,
    isViewingOriginal,
    preferences.notebookMode,
    notify,
    recordTextEditHistory,
  ]);

  const handleSwitchWorkingCopy = useCallback(
    async (copyId: string) => {
      const target = workingCopies.find((c) => c.id === copyId);
      if (!target) return;
      await applyWorkingCopyToActiveTab(target, `Switched to "${target.name}"`);
    },
    [workingCopies, applyWorkingCopyToActiveTab]
  );

  const handleCreateCleanCopy = useCallback(
    async (name: string) => {
      if (!activeTab?.contentHash) return;
      const created = await createWorkingCopy({
        contentHash: activeTab.contentHash,
        fileName: activeTab.name,
        name: name || undefined,
      });
      await applyWorkingCopyToActiveTab(created, `Created "${created.name}"`);
    },
    [activeTab, applyWorkingCopyToActiveTab]
  );

  const handleDuplicateWorkingCopy = useCallback(
    async (copyId: string) => {
      const dup = await duplicateWorkingCopy(copyId);
      if (!dup) return;
      await applyWorkingCopyToActiveTab(dup, `Duplicated as "${dup.name}"`);
    },
    [applyWorkingCopyToActiveTab]
  );

  const handleRenameWorkingCopy = useCallback(
    async (copyId: string, newName: string) => {
      const renamed = await renameWorkingCopy(copyId, newName);
      if (!renamed) return;
      await refreshWorkingCopyMeta(renamed.contentHash, activeTab?.activeCopyId);
      notify('success', `Renamed copy to "${renamed.name}"`);
    },
    [activeTab?.activeCopyId, notify, refreshWorkingCopyMeta]
  );

  const handleDeleteWorkingCopy = useCallback(
    async (copyId: string) => {
      if (!activeTab?.contentHash || workingCopies.length <= 1) return;
      // Record Safety Vault checkpoint BEFORE deleting working copy
      await captureSafetyCheckpoint('before-delete-copy');
      await deleteWorkingCopy(copyId);
      const remaining = await listWorkingCopiesForHash(activeTab.contentHash);
      setWorkingCopies(remaining);
      if (activeTab.activeCopyId === copyId && remaining[0]) {
        await applyWorkingCopyToActiveTab(
          remaining[0],
          `Deleted copy · opened "${remaining[0].name}"`
        );
      } else {
        await refreshWorkingCopyMeta(activeTab.contentHash, activeTab.activeCopyId);
        notify('info', 'Working copy deleted');
      }
    },
    [
      activeTab,
      workingCopies.length,
      captureSafetyCheckpoint,
      applyWorkingCopyToActiveTab,
      refreshWorkingCopyMeta,
      notify,
    ]
  );

  const handleCreateSnapshot = useCallback(
    async (label = '') => {
      if (!activeTab?.activeCopyId) return;
      const livePayload = buildLiveWorkingCopyPayload();
      if (livePayload) {
        await saveWorkingCopyPatch(activeTab.activeCopyId, livePayload);
      }
      const snap = await createWorkingCopySnapshot(
        activeTab.activeCopyId,
        label || undefined
      );
      if (!snap) return;
      await refreshWorkingCopyMeta(activeTab.contentHash, activeTab.activeCopyId);
      notify('success', 'Snapshot saved', snap.label);
    },
    [
      activeTab,
      buildLiveWorkingCopyPayload,
      refreshWorkingCopyMeta,
      notify,
    ]
  );

  const handleRestoreSnapshot = useCallback(
    async (snapshotId: string) => {
      if (!activeTab?.activeCopyId) return;
      // 1. Capture live state BEFORE restoring
      const preRestorePayload = buildLiveWorkingCopyPayload();
      // 2. Flush live state to IndexedDB + record isolated Safety Vault checkpoint BEFORE restore
      if (preRestorePayload) {
        await saveWorkingCopyPatch(activeTab.activeCopyId, preRestorePayload);
      }
      await captureSafetyCheckpoint('before-restore');
      // 3. Restore snapshot (creates accurate auto-backup first)
      const restored = await restoreWorkingCopySnapshot(
        snapshotId,
        preRestorePayload ?? undefined
      );
      if (!restored) return;
      // 4. Apply restored state while pushing pre-restore state onto undoStack + 15s Undo toast
      await applyWorkingCopyToActiveTab(
        restored,
        'Snapshot restored (auto-backup & Safety Vault saved)',
        {
          skipCrashRecovery: true,
          preserveUndoPayload: preRestorePayload,
          toastOpts: preRestorePayload
            ? {
                actionLabel: 'Undo Restore',
                durationMs: 15_000,
                onAction: () => {
                  preRestoreUndoRef.current = null;
                  void restoreFullPayloadToActiveTabRef.current?.(
                    preRestorePayload,
                    'Restored previous live state'
                  );
                },
              }
            : undefined,
        }
      );
    },
    [
      activeTab,
      buildLiveWorkingCopyPayload,
      captureSafetyCheckpoint,
      applyWorkingCopyToActiveTab,
    ]
  );

  const handleRecoverSafetyCheckpoint = useCallback(
    async (checkpointId: string) => {
      if (!activeTab?.activeCopyId) return;
      const cp = await getSafetyVaultCheckpointById(checkpointId);
      if (!cp) return;
      const preRecoverPayload = buildLiveWorkingCopyPayload();
      if (preRecoverPayload) {
        await saveWorkingCopyPatch(activeTab.activeCopyId, preRecoverPayload);
      }
      await captureSafetyCheckpoint('before-restore', 'Before Vault Recovery');
      const saved = await saveWorkingCopyPatch(
        activeTab.activeCopyId,
        extractSnapshotPayload(cp.payload)
      );
      if (!saved) return;
      await applyWorkingCopyToActiveTab(
        saved,
        'Recovered from Safety Vault',
        {
          skipCrashRecovery: true,
          preserveUndoPayload: preRecoverPayload,
          toastOpts: preRecoverPayload
            ? {
                actionLabel: 'Undo Recovery',
                durationMs: 15_000,
                onAction: () => {
                  preRestoreUndoRef.current = null;
                  void restoreFullPayloadToActiveTabRef.current?.(
                    preRecoverPayload,
                    'Undid Safety Vault recovery'
                  );
                },
              }
            : undefined,
        }
      );
    },
    [
      activeTab,
      buildLiveWorkingCopyPayload,
      captureSafetyCheckpoint,
      applyWorkingCopyToActiveTab,
    ]
  );

  const handleBackupSafetyVaultNow = useCallback(async () => {
    try {
      const cp = activeTab
        ? await captureSafetyCheckpoint('manual', 'Manual Backup')
        : null;
      if (cp) {
        const mirrored = await writeRollingMirrorBackup(cp);
        if (mirrored) {
          saveAutoMirrorSettings({lastBackupReminderAt: Date.now()});
          setShowBackupReminder(false);
          notify(
            'success',
            'Backed up to local folder',
            `Saved ${mirrored.writtenFileName}`
          );
          return;
        }
        const json = buildSafetyBackupFolioJson(cp);
        const blob = new Blob([json], {type: 'application/json'});
        const slug = (activeTab?.name ?? 'document').replace(/\.pdf$/i, '');
        downloadBlob(blob, `${slug}-safety-backup.folio`);
        saveAutoMirrorSettings({lastBackupReminderAt: Date.now()});
        setShowBackupReminder(false);
        notify('success', 'Downloaded .folio safety backup');
        return;
      }
      // Fallback: backup all working copies JSON if no edits on active tab
      const json = await exportWorkingCopiesBackupJson();
      const blob = new Blob([json], {type: 'application/json'});
      downloadBlob(
        blob,
        `folioforge-backup-${new Date().toISOString().slice(0, 10)}.folio`
      );
      saveAutoMirrorSettings({lastBackupReminderAt: Date.now()});
      setShowBackupReminder(false);
      notify('success', 'Downloaded .folio safety backup');
    } catch (err) {
      notify(
        'error',
        'Backup failed',
        err instanceof Error ? err.message : undefined
      );
    }
  }, [activeTab, captureSafetyCheckpoint, notify]);

  const handleDeleteSnapshot = useCallback(
    async (snapshotId: string) => {
      await deleteWorkingCopySnapshot(snapshotId);
      await refreshWorkingCopyMeta(activeTab?.contentHash, activeTab?.activeCopyId);
      notify('info', 'Snapshot deleted');
    },
    [activeTab?.contentHash, activeTab?.activeCopyId, notify, refreshWorkingCopyMeta]
  );

  const handleExportEditedPdf = useCallback(async () => {
    if (!activeTab) return;
    try {
      const pdfStrokes = stylusHistory.strokes.filter(
        (s) => s.surface === 'pdf' && s.points.length > 0
      );
      const bakedAnnotations =
        activeTab.annotations.length > 0 ||
        pdfStrokes.length > 0 ||
        (activeTab.pageReflowShifts &&
          Object.keys(activeTab.pageReflowShifts).length > 0)
          ? await bakeAnnotationsToPdf(activeTab.bytes, activeTab.annotations, {
              stylusStrokes: pdfStrokes,
              pageReflowShifts: activeTab.pageReflowShifts,
            })
          : activeTab.bytes;
      let bakedRaw = bakedAnnotations;
      if (docTemplateInstances.length > 0) {
        const docWithTemplates = await PDFDocument.load(bakedAnnotations, {
          ignoreEncryption: true,
        });
        const pages = docWithTemplates.getPages();
        for (const inst of docTemplateInstances) {
          if (
            !shouldRenderTemplateOnPdfPage(
              inst,
              Boolean(activeTab.isNotebookPdf),
              activeTab.pageIds?.[inst.pageNumber - 1]
            )
          ) {
            continue;
          }
          const targetPage = pages[inst.pageNumber - 1];
          if (!targetPage) continue;
          const hasText = Object.values(inst.zoneValues).some(
            (v) => typeof v === 'string' && v.trim().length > 0
          );
          const hasImages =
            inst.zoneImages && Object.keys(inst.zoneImages).length > 0;
          const hasInk = inst.stylusStrokes.length > 0;
          const hasCustomZones =
            Array.isArray(inst.customZones) && inst.customZones.length > 0;
          if (!hasText && !hasImages && !hasInk && !hasCustomZones) continue;
          const def = getWritableTemplateDefinition(
            inst.templateId,
            customTemplates
          );
          await stampTemplateInstanceOnPdfPage(
            docWithTemplates,
            targetPage,
            inst,
            def,
            activeNotebookTheme,
            {paintPaper: false, skipEmptyText: true}
          );
        }
        bakedRaw = await docWithTemplates.save();
      }
      const baked = preferences.includeExportAttribution
        ? await stampOptionalAttributionFooter(bakedRaw)
        : bakedRaw;
      const base = activeTab.name.replace(/\.pdf$/i, '') || 'document';
      const copySlug = (activeWorkingCopy?.name ?? 'edited')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      downloadPdfBytes(baked, `${base}-${copySlug || 'edited'}.pdf`);
      notify('success', 'Exported Edited PDF', 'Original PDF remains untouched.');
    } catch (err) {
      notify(
        'error',
        'Could not export Edited PDF',
        err instanceof Error ? err.message : undefined
      );
    }
  }, [
    activeNotebookTheme,
    activeTab,
    activeWorkingCopy?.name,
    customTemplates,
    docTemplateInstances,
    notify,
    preferences.includeExportAttribution,
    stylusHistory.strokes,
  ]);

  const handleExportOriginalPdf = useCallback(() => {
    if (!activeTab) return;
    const origBytes = activeTab.originalBytes ?? activeTab.bytes;
    const base = activeTab.name.replace(/\.pdf$/i, '') || 'document';
    downloadPdfBytes(origBytes, `${base}-original.pdf`);
    notify('success', 'Exported Original PDF', 'Exact immutable uploaded bytes.');
  }, [activeTab, notify]);

  const handleExportNotebookStyledPdf = useCallback(() => {
    if (exportNotebookPdfRef.current) {
      void exportNotebookPdfRef.current();
    } else {
      notify('info', 'Open the document in Reader to export Notebook PDF');
    }
  }, [notify]);

  const handleExportJsonBackup = useCallback(
    async (allDocs = false) => {
      try {
        const json = await exportWorkingCopiesBackupJson(
          allDocs ? undefined : activeTab?.contentHash
        );
        const blob = new Blob([json], {type: 'application/json'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const base = allDocs
          ? 'folioforge-all-copies-backup'
          : `${(activeTab?.name ?? 'document').replace(/\.pdf$/i, '')}-backup`;
        a.href = url;
        a.download = `${base}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        notify('success', 'Exported JSON backup');
      } catch (err) {
        notify(
          'error',
          'Backup export failed',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [activeTab?.contentHash, activeTab?.name, notify]
  );

  const handleImportJsonBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const res = await importWorkingCopiesBackupJson(text);
        await refreshWorkingCopyMeta(activeTab?.contentHash, activeTab?.activeCopyId);
        notify(
          'success',
          'Backup restored',
          `Imported ${res.importedCopies} cop${res.importedCopies === 1 ? 'y' : 'ies'} and ${res.importedSnapshots} snapshot${res.importedSnapshots === 1 ? '' : 's'}.`
        );
      } catch (err) {
        notify(
          'error',
          'Backup restore failed',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [activeTab?.activeCopyId, activeTab?.contentHash, notify, refreshWorkingCopyMeta]
  );

  // ============================================================================
  // STEP 8: OFFLINE .FOLIO STUDY PACK EXPORT / IMPORT & OPTIONAL ATTRIBUTION
  // ============================================================================
  const handleToggleExportAttribution = useCallback((enabled: boolean) => {
    setPreferences((prev) => ({
      ...prev,
      includeExportAttribution: enabled,
    }));
  }, []);

  const activeStudyPackCounts = useMemo(() => {
    const nbDocState =
      notebookDocStateRef.current ??
      (activeDocKey ? loadNotebookDocState(activeDocKey) : {...EMPTY_NOTEBOOK_DOC_STATE});
    const normalized = normalizeStudyPackPayload({
      annotations: activeTab?.annotations ?? [],
      stylusStrokes: stylusHistory.strokes,
      notebookDocState: nbDocState,
      notebookTheme: activeNotebookTheme,
      studyNotebooks,
      studyModeState: studyState,
      snips: docSnips,
      templateInstances: docTemplateInstances,
      customTemplates,
    });
    return computeStudyPackCounts(normalized);
  }, [
    activeDocKey,
    activeNotebookTheme,
    activeTab?.annotations,
    customTemplates,
    docSnips,
    docTemplateInstances,
    studyNotebooks,
    studyState,
    stylusHistory.strokes,
  ]);

  const handleExportStudyPack = useCallback(
    async (opts: {
      packTitle: string;
      author: string;
      description: string;
      includePdf: boolean;
      includeAttribution: boolean;
    }) => {
      if (!activeTab) return;
      try {
        const nbDocState =
          notebookDocStateRef.current ??
          (activeDocKey ? loadNotebookDocState(activeDocKey) : {...EMPTY_NOTEBOOK_DOC_STATE});
        const sourceBytes = activeTab.originalBytes ?? activeTab.bytes;
        const result = await exportStudyPackFolio({
          packTitle: opts.packTitle,
          author: opts.author,
          description: opts.description,
          docName: activeTab.name,
          contentHash: activeTab.contentHash,
          numPages: activeTab.numPages,
          includePdf: opts.includePdf,
          pdfBytes: opts.includePdf ? sourceBytes : undefined,
          includeAttribution: opts.includeAttribution,
          payload: {
            annotations: activeTab.annotations,
            stylusStrokes: stylusHistory.strokes,
            notebookDocState: nbDocState,
            notebookTheme: activeNotebookTheme,
            studyNotebooks,
            studyProgress: {
              ...(activeWorkingCopy?.studyProgress ?? createEmptyStudyProgress()),
              lastPage: activeTab.currentPage,
              bookmarks: activeTab.bookmarks,
              extra: {
                ...(activeWorkingCopy?.studyProgress?.extra ?? {}),
                studyMode: studyState,
                snips: docSnips,
              },
            },
            textEditHistory,
            studyModeState: studyState,
            snips: docSnips,
            templateInstances: docTemplateInstances,
            customTemplates,
          },
        });

        const blob = new Blob([result.bytes.slice().buffer], {
          type: 'application/octet-stream',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = result.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        logHistory(
          'Export .folio Study Pack',
          activeTab.name,
          result.fileName,
          sourceBytes.byteLength,
          result.bytes.byteLength
        );
        notify(
          'success',
          `Exported ${result.fileName}`,
          `${formatBytes(result.bytes.byteLength)} · ${
            result.manifest.includesPdf ? 'Includes PDF + study workspace' : 'Lightweight notes-only pack'
          }`
        );
      } catch (err) {
        notify(
          'error',
          'Could not export Study Pack',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [
      activeDocKey,
      activeNotebookTheme,
      activeTab,
      activeWorkingCopy?.studyProgress,
      customTemplates,
      docSnips,
      docTemplateInstances,
      logHistory,
      notify,
      studyNotebooks,
      studyState,
      stylusHistory.strokes,
      textEditHistory,
    ]
  );

  const handleImportStudyPack = useCallback(
    async (
      parsed: Extract<InspectStudyPackResult, {valid: true}>,
      applyMode: 'auto' | 'active-doc'
    ) => {
      try {
        const {manifest, payload, pdfBytes} = parsed;

        // Import any custom template definitions included in the pack
        if (payload.customTemplates.length > 0) {
          for (const ct of payload.customTemplates) {
            await saveCustomTemplate(ct);
          }
          setCustomTemplates(await listCustomTemplates());
        }

        // Merge study notebooks without wiping existing user notebooks
        if (payload.studyNotebooks.length > 0) {
          const mergedNotebooks = mergeNotebookLists(
            studyNotebooks,
            payload.studyNotebooks
          );
          setStudyNotebooks(mergedNotebooks);
          saveStudyNotebooksLocal(mergedNotebooks);
          void bulkPutStudyNotesToDb(mergedNotebooks).catch(() => {});
        }

        const hydrateDocExtras = async (
          targetDocKey: string,
          targetCopyId?: string
        ) => {
          saveNotebookDocState(targetDocKey, payload.notebookDocState);
          saveDocumentStylusStrokes(targetDocKey, payload.stylusStrokes);
          saveDocumentStudyMode(targetDocKey, payload.studyModeState);
          saveDocumentSnips(targetDocKey, payload.snips);
          if (payload.notebookTheme) {
            saveFileNotebookTheme(targetDocKey, payload.notebookTheme);
            setFileNotebookOverrides((prev) => ({
              ...prev,
              [targetDocKey]: payload.notebookTheme!,
            }));
          }
          if (payload.templateInstances.length > 0) {
            for (const inst of payload.templateInstances) {
              await saveTemplateInstance({
                ...inst,
                docKey: targetDocKey,
                updatedAt: Date.now(),
              });
            }
          }
          if (targetCopyId) {
            await saveWorkingCopyPatch(targetCopyId, {
              annotations: payload.annotations,
              stylusStrokes: payload.stylusStrokes,
              notebookDocState: payload.notebookDocState,
              notebookTheme: payload.notebookTheme,
              studyNotebooks: payload.studyNotebooks,
              textEditHistory: payload.textEditHistory,
              studyProgress: {
                ...payload.studyProgress,
                extra: {
                  ...(payload.studyProgress.extra ?? {}),
                  studyMode: payload.studyModeState,
                  snips: payload.snips,
                },
              },
            });
          }
          setNotebookStateRev((r) => r + 1);
        };

        // Case 1: Self-contained .folio pack includes PDF bytes -> open as new Working Copy tab
        if (pdfBytes && pdfBytes.byteLength > 0) {
          const check = validatePdfBytes(pdfBytes);
          if (!check.valid) {
            notify('error', 'Embedded PDF is invalid', check.error);
            return;
          }
          const immutableBytes = pdfBytes.slice();
          const {record: orig} = await ensureImmutableOriginalPdf(
            immutableBytes,
            manifest.docName
          );
          const importedCopy = await createWorkingCopy({
            contentHash: orig.contentHash,
            fileName: manifest.docName,
            name: manifest.packTitle || `${manifest.docName} (Pack)`,
            initialPayload: {
              annotations: payload.annotations,
              stylusStrokes: payload.stylusStrokes,
              notebookDocState: payload.notebookDocState,
              notebookTheme: payload.notebookTheme,
              studyNotebooks: payload.studyNotebooks,
              textEditHistory: payload.textEditHistory,
              studyProgress: {
                ...payload.studyProgress,
                extra: {
                  ...(payload.studyProgress.extra ?? {}),
                  studyMode: payload.studyModeState,
                  snips: payload.snips,
                },
              },
            },
          });

          const numPages = await getPdfPageCount(immutableBytes);
          const targetDocKey = docPositionKey(
            manifest.docName,
            immutableBytes.byteLength
          );
          await hydrateDocExtras(targetDocKey);
          const allCopies = await listWorkingCopiesForHash(orig.contentHash);

          const startPage = Math.max(
            1,
            Math.min(numPages, payload.studyProgress.lastPage || 1)
          );
          const newTab: DocumentTab = {
            id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: manifest.docName,
            bytes: immutableBytes,
            originalBytes: orig.bytes,
            contentHash: orig.contentHash,
            activeCopyId: importedCopy.id,
            copyViewMode: 'copy',
            numPages,
            currentPage: startPage,
            zoom: 1.0,
            fitMode: 'width',
            viewMode: 'continuous',
            readingFilter: 'normal',
            bookmarks: payload.studyProgress.bookmarks ?? [],
            annotations: payload.annotations,
            undoStack: [],
            redoStack: [],
            hideAnnotations: false,
            isDirty: false,
            version: 1,
          };

          skipNextCopyAutosaveRef.current = true;
          setTabs((prev) => [...prev, newTab]);
          setActiveTabId(newTab.id);
          setWorkingCopies(allCopies);
          setWorkingCopySavedAt(importedCopy.updatedAt);
          setTextEditHistory(payload.textEditHistory);
          setStudyState(payload.studyModeState);
          setDocSnips(payload.snips);
          setDocTemplateInstances(await listTemplateInstancesForDoc(targetDocKey));
          setShowStartScreen(false);
          setRibbonTab('home');

          notify(
            'success',
            `Opened "${manifest.packTitle}"`,
            `${manifest.counts.annotations} annotations · ${manifest.counts.notes} notes · ${manifest.counts.occlusionMasks} occlusions loaded offline.`
          );
          return;
        }

        // Case 2: Lightweight notes-only pack (no embedded PDF)
        const matchingOpenTab =
          applyMode === 'active-doc'
            ? activeTab
            : tabs.find(
                (t) =>
                  Boolean(manifest.contentHash) &&
                  t.contentHash === manifest.contentHash
              ) ?? null;

        if (matchingOpenTab) {
          const targetKey = docPositionKey(
            matchingOpenTab.name,
            matchingOpenTab.bytes.byteLength
          );
          await hydrateDocExtras(targetKey, matchingOpenTab.activeCopyId);
          setTabs((prev) =>
            prev.map((t) =>
              t.id === matchingOpenTab.id
                ? {
                    ...t,
                    annotations: payload.annotations,
                    bookmarks: Array.from(
                      new Set([
                        ...t.bookmarks,
                        ...(payload.studyProgress.bookmarks ?? []),
                      ])
                    ).sort((a, b) => a - b),
                  }
                : t
            )
          );
          setActiveTabId(matchingOpenTab.id);
          setStudyState(payload.studyModeState);
          setDocSnips(payload.snips);
          setTextEditHistory(payload.textEditHistory);
          setDocTemplateInstances(await listTemplateInstancesForDoc(targetKey));
          setStylusHistory({
            strokes: payload.stylusStrokes,
            undoStack: [],
            redoStack: [],
          });
          await refreshWorkingCopyMeta(
            matchingOpenTab.contentHash,
            matchingOpenTab.activeCopyId
          );
          setShowStartScreen(false);
          notify(
            'success',
            `Applied "${manifest.packTitle}"`,
            `Loaded ${manifest.counts.annotations} annotations and ${manifest.counts.notes} notes onto ${matchingOpenTab.name}.`
          );
          return;
        }

        // Check if original PDF is already saved in IndexedDB by SHA-256
        if (manifest.contentHash) {
          const savedOrig = await getOriginalPdfByHash(manifest.contentHash);
          if (savedOrig) {
            const importedCopy = await createWorkingCopy({
              contentHash: savedOrig.contentHash,
              fileName: savedOrig.originalName,
              name: manifest.packTitle || `${savedOrig.originalName} (Pack)`,
              initialPayload: {
                annotations: payload.annotations,
                stylusStrokes: payload.stylusStrokes,
                notebookDocState: payload.notebookDocState,
                notebookTheme: payload.notebookTheme,
                studyNotebooks: payload.studyNotebooks,
                textEditHistory: payload.textEditHistory,
                studyProgress: {
                  ...payload.studyProgress,
                  extra: {
                    ...(payload.studyProgress.extra ?? {}),
                    studyMode: payload.studyModeState,
                    snips: payload.snips,
                  },
                },
              },
            });
            const targetKey = docPositionKey(
              savedOrig.originalName,
              savedOrig.bytes.byteLength
            );
            await hydrateDocExtras(targetKey);
            await openPdfBytesInTab(savedOrig.originalName, savedOrig.bytes, false);
            await refreshWorkingCopyMeta(savedOrig.contentHash, importedCopy.id);
            notify(
              'success',
              `Matched "${manifest.packTitle}" by SHA-256`,
              'Opened saved PDF with imported study pack.'
            );
            return;
          }

          // Store working copy indexed by SHA-256 so it auto-attaches when user opens the matching PDF later!
          await createWorkingCopy({
            contentHash: manifest.contentHash,
            fileName: manifest.docName,
            name: manifest.packTitle || 'Imported Study Pack',
            initialPayload: {
              annotations: payload.annotations,
              stylusStrokes: payload.stylusStrokes,
              notebookDocState: payload.notebookDocState,
              notebookTheme: payload.notebookTheme,
              studyNotebooks: payload.studyNotebooks,
              textEditHistory: payload.textEditHistory,
              studyProgress: {
                ...payload.studyProgress,
                extra: {
                  ...(payload.studyProgress.extra ?? {}),
                  studyMode: payload.studyModeState,
                  snips: payload.snips,
                },
              },
            },
          });
          notify(
            'info',
            `Saved "${manifest.packTitle}" locally`,
            `Open "${manifest.docName}" anytime and FolioForge will auto-attach this pack via SHA-256.`
          );
          return;
        }

        notify(
          'error',
          'No matching PDF found',
          'Open a PDF first, then import this notes-only study pack onto it.'
        );
      } catch (err) {
        notify(
          'error',
          'Study Pack import failed',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [
      activeTab,
      notify,
      openPdfBytesInTab,
      refreshWorkingCopyMeta,
      studyNotebooks,
      stylusHistory,
      tabs,
    ]
  );

  const handleRequestPersistentStorage = useCallback(async () => {
    const granted = await requestPersistentStorage();
    await refreshWorkingCopyMeta(activeTab?.contentHash, activeTab?.activeCopyId);
    notify(
      granted ? 'success' : 'info',
      granted
        ? 'Persistent offline storage granted'
        : 'Browser kept standard storage policy',
      granted
        ? 'Your working copies are protected from automatic cache eviction.'
        : 'Use JSON Backup anytime for extra safety.'
    );
  }, [activeTab?.activeCopyId, activeTab?.contentHash, notify, refreshWorkingCopyMeta]);

  const toolbarLayoutMode: ToolbarLayoutMode =
    showStartScreen || (!activeTab && isReaderRibbon)
      ? 'start'
      : isReaderRibbon
        ? 'reader'
        : ribbonTab === 'page'
          ? 'page'
          : ribbonTab === 'convert'
            ? 'convert'
            : ribbonTab === 'images'
              ? 'images'
              : ribbonTab === 'ocr'
                ? 'ocr'
                : ribbonTab === 'scan'
                  ? 'scan'
                  : ribbonTab === 'protect'
                    ? 'protect'
                    : 'tools';

  const pendingPdfStylusCount = stylusHistory.strokes.filter(
    (s) => s.surface === 'pdf' && s.points.length > 0
  ).length;
  const hasPendingPdfStylusStrokes = pendingPdfStylusCount > 0;
  const totalPendingPdfAnnotations =
    (activeTab?.annotations.length ?? 0) + pendingPdfStylusCount;

  const extraToolbarOverheadPx = useMemo(() => {
    let extra = 28; // buffer for variable "Aa <Font>" label width
    if (!fileBarHiddenSet.has('notebooks')) extra += 116;
    if (!fileBarHiddenSet.has('import')) extra += 38;
    if (!fileBarHiddenSet.has('customize')) extra += 38;
    return extra;
  }, [fileBarHiddenSet]);

  const toolbarLayout = useMemo(
    () =>
      computeDesktopToolbarLayout(toolbarWidth, {
        mode: toolbarLayoutMode,
        activeStudio: isReaderRibbon ? 'home' : ribbonTab,
        highlightActive: activeTool === 'highlight',
        hasPendingAnnotations: Boolean(
          activeTab &&
            (activeTab.annotations.length > 0 || hasPendingPdfStylusStrokes)
        ),
        hasActiveTab: Boolean(activeTab),
        extraOverheadPx: extraToolbarOverheadPx,
      }),
    [
      toolbarWidth,
      toolbarLayoutMode,
      isReaderRibbon,
      ribbonTab,
      activeTool,
      activeTab,
      hasPendingPdfStylusStrokes,
      extraToolbarOverheadPx,
    ]
  );

  const isToolbarItemVisible = (id: ToolbarItemId) =>
    toolbarLayout.visibleIds.has(id);

  // Highlight "More" button if any currently active tool, panel, or studio lives in overflow
  const hasActiveOverflowItem = useMemo(() => {
    if (!toolbarLayout.showMoreButton) return false;
    return toolbarLayout.overflowIds.some((id) => {
      switch (id) {
        case 'leftPanel':
          return leftPanel !== 'none';
        case 'underline':
          return activeTool === 'underline';
        case 'strikethrough':
          return activeTool === 'strikethrough';
        case 'note':
          return activeTool === 'note';
        case 'text':
          return activeTool === 'text';
        case 'ink':
          return (stylusActive && stylusSettings.tool !== 'lasso' && stylusSettings.tool !== 'laser') || activeTool === 'ink';
        case 'lasso':
          return stylusActive && stylusSettings.tool === 'lasso';
        case 'autoPen':
          return Boolean(stylusSettings.autoActivateOnPen);
        case 'laser':
          return laserActive;
        case 'insert':
          return [
            'area',
            'line',
            'rect',
            'oval',
            'stamp',
            'image',
            'signature',
            'check',
            'cross',
            'dot',
          ].includes(activeTool);
        case 'search':
          return searchOpen;
        case 'comments':
          return leftPanel === 'comments';
        case 'bookmark':
          return Boolean(
            activeTab && activeTab.bookmarks.includes(activeTab.currentPage)
          );
        case 'hideAnnotations':
          return Boolean(activeTab?.hideAnnotations);
        case 'notes':
          return notesOpen;
        case 'study':
          return studyModeOpen || sprintState.active;
        case 'dictionary':
          return dictOpen;
        case 'assets':
          return isAssetsHubOpen;
        case 'templates':
          return templateModalOpen;
        case 'examTools':
          return examModalTab !== 'none' || splitScreenOpen || snipModeActive;
        case 'studio:home':
          return !showStartScreen && isReaderRibbon;
        case 'studio:page':
          return !showStartScreen && ribbonTab === 'page';
        case 'studio:convert':
          return !showStartScreen && ribbonTab === 'convert';
        case 'studio:images':
          return !showStartScreen && ribbonTab === 'images';
        case 'studio:ocr':
          return !showStartScreen && ribbonTab === 'ocr';
        case 'studio:scan':
          return !showStartScreen && ribbonTab === 'scan';
        case 'studio:protect':
          return !showStartScreen && ribbonTab === 'protect';
        case 'studio:tools':
          return !showStartScreen && ribbonTab === 'tools';
        default:
          return false;
      }
    });
  }, [
    toolbarLayout,
    leftPanel,
    activeTool,
    stylusActive,
    laserActive,
    searchOpen,
    activeTab,
    notesOpen,
    studyModeOpen,
    sprintState.active,
    templateModalOpen,
    examModalTab,
    splitScreenOpen,
    snipModeActive,
    showStartScreen,
    isReaderRibbon,
    ribbonTab,
  ]);

  const showDrawingOptionsStrip =
    !focusMode &&
    !showStartScreen &&
    isReaderRibbon &&
    Boolean(activeTab) &&
    activeTool !== 'select' &&
    activeTool !== 'highlight';

  return (
    <div
      className="ff-app-shell fixed inset-0 h-[100dvh] w-full max-w-[100vw] min-w-0 flex flex-col overflow-hidden bg-[#ECEEF2] dark:bg-[#0D1119] text-[#141B29] dark:text-[#F1F5F9]"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragHover(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragHover(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragHover(false);
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
          const allFiles = Array.from(files);
          const folioFile = allFiles.find((f) =>
            f.name.toLowerCase().endsWith('.folio')
          );
          if (folioFile) {
            setPendingFolioFile(folioFile);
            setStudyPackModalTab('import');
            return;
          }
          const pdfs = allFiles.filter(
            (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
          );
          if (pdfs.length > 0) {
            const dt = new DataTransfer();
            pdfs.forEach((f) => dt.items.add(f));
            void handleOpenPdfFiles(dt.files);
          } else {
            notify('info', 'Drop a .pdf document or .folio Study Pack here.');
          }
        }
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={openFileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (picked.length > 0) void handleOpenPdfFiles(picked);
        }}
      />
      <input
        ref={insertPdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (picked[0]) void handleInsertExternalPdf(picked[0]);
        }}
      />
      <input
        ref={insertImgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (picked[0]) void handleInsertImageFile(picked[0]);
        }}
      />

      {/* TOP DOCUMENT TAB STRIP (Desktop/Tablet, hidden in Focus Mode) */}
      {!focusMode && (
        <header data-locked-top-bar="true" className="relative z-50 ff-desktop-flex w-full max-w-full min-w-0 overflow-x-auto no-scrollbar h-9 bg-[#141C2B] dark:bg-[#0A0E16] text-white items-center justify-between gap-2 px-2.5 shrink-0 select-none">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 h-full">
            <button
              type="button"
              onClick={() => setShowStartScreen((v) => !v)}
              className="flex items-center gap-2 pr-1 shrink-0 rounded hover:opacity-90 ff-btn-press ff-focus-ring cursor-pointer"
              title={showStartScreen ? 'Return to document' : 'Start Screen'}
            >
              <img src="./icon.svg" alt="FolioForge" className="w-4 h-4 rounded-xs shrink-0" />
              <span
                className="text-[13px] font-bold tracking-tight text-white whitespace-nowrap"
                style={{fontFamily: 'var(--font-display)'}}
              >
                FolioForge
              </span>
            </button>

            {(tabScrollArrows.left || tabScrollArrows.right) && (
              <button
                type="button"
                disabled={!tabScrollArrows.left}
                onClick={() => {
                  tabStripRef.current?.scrollBy({left: -160, behavior: 'smooth'});
                }}
                className="h-6 w-5 flex items-center justify-center rounded text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30 shrink-0 ff-btn-press ff-focus-ring cursor-pointer"
                title="Scroll tabs left"
                aria-label="Scroll tabs left"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}

            <div
              ref={tabStripRef}
              onScroll={updateTabScrollArrows}
              className="flex items-end gap-1 h-full pt-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1"
            >
              <button
                type="button"
                onClick={() => setShowStartScreen(true)}
                className={`h-full px-2 rounded-t-md flex items-center gap-1 text-[11px] ff-nav-item ff-focus-ring shrink-0 cursor-pointer ${
                  showStartScreen || !activeTab
                    ? 'bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 font-medium'
                    : 'text-slate-400 hover:bg-white/10 hover:text-white'
                }`}
                title="Start Screen"
                aria-label="Start Screen"
              >
                <Home className="w-3.5 h-3.5" />
              </button>

              {tabs.map((tab) => {
                const isActive = tab.id === activeTabId && !showStartScreen;
                const shortTitle = formatShortFileName(tab.name);
                return (
                  <div
                    key={tab.id}
                    onClick={() => {
                      setActiveTabId(tab.id);
                      setShowStartScreen(false);
                      setSelectedPages([]);
                    }}
                    onMouseDown={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                      }
                    }}
                    onAuxClick={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        e.stopPropagation();
                        closeTab(tab.id);
                      }
                    }}
                    title={`${tab.name} · Middle-click or Alt+W to close tab`}
                    className={`group h-full max-w-44 px-2.5 rounded-t-md flex items-center gap-1.5 text-[11px] cursor-pointer transition-colors duration-[var(--ff-dur-fast)] shrink-0 ${
                      isActive
                        ? 'bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 font-medium shadow-[inset_0_2px_0_var(--ff-accent,#2997FF)]'
                        : 'bg-white/[0.08] text-slate-300 hover:bg-white/[0.14]'
                    }`}
                  >
                    <span className="truncate">{shortTitle}</span>
                    {isActive && autosaveStatus === 'error' && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#D93025] shrink-0"
                        title="Save error — click Copy or retry"
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                      className={`p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 ff-btn-press ff-focus-ring cursor-pointer ${
                        isActive ? 'text-[#5A6578] dark:text-slate-400' : 'text-slate-400'
                      }`}
                      title={`Close ${tab.name} (Alt+W)`}
                      aria-label={`Close ${tab.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}

              {recentlyClosedTabs.length > 0 && (
                <div data-recently-closed-menu="true" className="relative shrink-0 mb-0.5">
                  <button
                    type="button"
                    onClick={() => setRecentlyClosedMenuOpen((v) => !v)}
                    className="h-6 px-1.5 flex items-center gap-1 rounded text-[10px] text-slate-300 hover:bg-white/15 hover:text-white ff-btn-press ff-focus-ring shrink-0 cursor-pointer"
                    title="Recently closed tabs (Alt+Shift+T to reopen last)"
                    aria-label="Recently closed tabs"
                    aria-expanded={recentlyClosedMenuOpen}
                  >
                    <span>Closed ({recentlyClosedTabs.length})</span>
                  </button>
                  {recentlyClosedMenuOpen && (
                    <div className="fixed z-50 mt-1 w-60 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter">
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-slate-400 flex items-center justify-between">
                        <span>Recently closed</span>
                        <span className="font-mono">Alt+Shift+T</span>
                      </div>
                      {recentlyClosedTabs.slice(0, 8).map((entry) => (
                        <button
                          key={`${entry.id}-${entry.closedAt}`}
                          type="button"
                          onClick={() => void reopenClosedTab(entry)}
                          className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] text-left cursor-pointer"
                          title={entry.name}
                        >
                          <span className="truncate font-medium">
                            {formatShortFileName(entry.name)}
                          </span>
                          <span className="text-[10px] font-mono text-[#5A6578] dark:text-slate-400 shrink-0">
                            p.{entry.currentPage}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div ref={newTabMenuRef} className="relative shrink-0 mb-0.5">
                <button
                  type="button"
                  onClick={() => setNewTabMenuOpen((v) => !v)}
                  className="h-6 w-6 flex items-center justify-center rounded text-slate-300 hover:bg-white/15 hover:text-white transition-colors shrink-0 cursor-pointer"
                  title="Open PDF or Create New Notebook PDF"
                  aria-label="Open PDF or Create New Notebook PDF"
                  aria-expanded={newTabMenuOpen}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                {newTabMenuOpen && (
                  <div className="fixed z-50 mt-1 w-48 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter">
                    <button
                      type="button"
                      onClick={() => {
                        setNewTabMenuOpen(false);
                        setNotebookModalMode('create');
                      }}
                      className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] text-left font-semibold text-[#D93025] cursor-pointer"
                    >
                      <BookPlus className="w-3.5 h-3.5 shrink-0" />
                      <span>New Notebook PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewTabMenuOpen(false);
                        openFileInputRef.current?.click();
                      }}
                      className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] text-left cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#475569] dark:text-slate-300 shrink-0" />
                      <span>Open Local PDF</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {(tabScrollArrows.left || tabScrollArrows.right) && (
              <button
                type="button"
                disabled={!tabScrollArrows.right}
                onClick={() => {
                  tabStripRef.current?.scrollBy({left: 160, behavior: 'smooth'});
                }}
                className="h-6 w-5 flex items-center justify-center rounded text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30 shrink-0 cursor-pointer"
                title="Scroll tabs right"
                aria-label="Scroll tabs right"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!showStartScreen && activeTab && (
              <WorkingCopyBar
                variant="inline"
                viewMode={activeTab.copyViewMode ?? 'copy'}
                activeCopy={activeWorkingCopy}
                copiesCount={workingCopies.length}
                lastSavedAt={workingCopySavedAt}
                storageStatus={storageQuotaStatus}
                onChangeViewMode={handleChangeCopyViewMode}
                onOpenManager={(t = 'copies') => setWorkingCopyModal(t)}
                onQuickSnapshot={() => void handleCreateSnapshot('')}
                onExportEditedPdf={() => void handleExportEditedPdf()}
                onExportOriginalPdf={handleExportOriginalPdf}
                onExportNotebookPdf={handleExportNotebookStyledPdf}
                onFlattenPdf={() => setFlattenConfirmOpen(true)}
                onExportJsonBackup={() => void handleExportJsonBackup(false)}
                onOpenStudyPack={(t = 'export') => setStudyPackModalTab(t)}
                autosaveStatus={autosaveStatus}
                onRetryAutosave={() => flushAutosaveRef.current?.()}
                syncStatusLabel={
                  !isOnline
                    ? 'Offline'
                    : syncStatus === 'syncing'
                      ? 'Syncing…'
                      : syncSettings.lastSyncedAt
                        ? 'Synced'
                        : 'Local'
                }
                syncConflictCount={syncConflicts.length}
                onOpenSyncSettings={() => setSyncModalOpen(true)}
                order={topBarPrefs.copyBarOrder}
                hiddenIds={copyBarHiddenSet}
              />
            )}
            {!isOnline && (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 whitespace-nowrap"
                title="Offline mode active"
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Offline</span>
              </span>
            )}
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setToolFinderOpen(true)}
              data-tool-finder-trigger="true"
              className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              title="Find a tool (Ctrl+K)"
              aria-label="Find a tool (Ctrl+K)"
            >
              <Command className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">Find</span>
            </button>
            <button
              type="button"
              onClick={() => setStudyPackModalTab(activeTab ? 'export' : 'import')}
              className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              title="Export or Import .folio Offline Study Packs & PWA status"
              aria-label="Study Packs (.folio)"
            >
              <Package className="w-3.5 h-3.5" />
            </button>
            {activeTab && !showStartScreen && isReaderRibbon && (
              <button
                type="button"
                onClick={() => setFocusMode(true)}
                className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                title="Focus Mode (Shift+F)"
                aria-label="Enter Focus Mode"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleThemeQuick}
              className="p-1.5 rounded text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              title={
                preferences.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'
              }
              aria-label="Toggle Theme"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </header>
      )}

      {/* ONE SLIM, GROUPED TOP TOOLBAR (Hidden in Focus Mode) */}
      {!focusMode && (
        <div className="relative z-40 w-full max-w-full min-w-0 bg-white dark:bg-[#151C28] border-b border-[#E2E8F0] dark:border-[#243044] shrink-0 select-none">
          {/* Mobile Compact Header (< 768px) — calm, readable title, >=40px touch targets */}
          <div
            data-mobile-header="true"
            className="ff-mobile-flex w-full max-w-full min-w-0 overflow-x-auto no-scrollbar shrink-0 min-h-[48px] px-2 pt-[env(safe-area-inset-top)] items-center justify-between gap-1.5"
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setShowStartScreen((v) => !v)}
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Start Screen"
              >
                <img src="./icon.svg" alt="FolioForge" className="w-5 h-5 rounded-xs" />
              </button>
              <span className="text-[13px] font-semibold truncate text-[#141B29] dark:text-slate-100">
                {activeTab && !showStartScreen ? activeTab.name : 'FolioForge'}
              </span>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {!isOnline && (
                <span className="p-1.5 text-amber-600 dark:text-amber-300" title="Offline">
                  <WifiOff className="w-4 h-4" />
                </span>
              )}
              {activeTab && (activeTab.undoStack.length > 0 || templateHistoryState.canUndo) && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Undo"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
              )}
              {activeTab && totalPendingPdfAnnotations > 0 && (
                <button
                  type="button"
                  onClick={() => void handleApplyAnnotationsToPdf()}
                  className="h-9 px-2.5 rounded-lg bg-[#D93025] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  title="Changes autosave in My copy · Tap to save edits & ink permanently into the PDF file"
                >
                  Save into PDF ({totalPendingPdfAnnotations})
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenNotebooksDrawer}
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-[#0F766E] dark:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Notebooks and Bundles"
                title="Notebooks & Workbook Bundles"
              >
                <BookOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setToolFinderOpen(true)}
                data-tool-finder-trigger="true"
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Find a tool"
                title="Find any tool"
              >
                <Search className="w-4 h-4" />
              </button>
              {activeTab && !showStartScreen && isReaderRibbon && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleNotes}
                    className={`w-10 h-10 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      notesOpen
                        ? 'bg-[#D93025]/10 text-[#D93025]'
                        : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    aria-label="Study Notes"
                    title="Study Notes"
                  >
                    <BookOpen className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={toggleThemeQuick}
                className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Toggle Theme"
              >
                {preferences.theme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Desktop Single Slim Grouped Toolbar (>= 768px) — zero clipping, overflow moves into "More" */}
          <div
            ref={desktopToolbarRef}
            data-desktop-toolbar="true"
            data-locked-top-bar="true"
            className="ff-desktop-flex w-full max-w-full min-w-0 shrink-0 h-11 px-2 lg:px-2.5 items-center justify-between gap-1.5 lg:gap-2 overflow-x-auto no-scrollbar"
          >
            {/* Group 1: User-customizable File CTA, Import, History & Customize Shortcut */}
            <div className="flex items-center gap-1 shrink-0">
              {topBarPrefs.fileBarOrder.map((itemId) => {
                if (fileBarHiddenSet.has(itemId)) return null;
                switch (itemId) {
                  case 'files':
                    return (
                      <button
                        key="files"
                        type="button"
                        onClick={() => setFilesDrawerOpen(true)}
                        className="h-8 inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white bg-[#D93025] hover:bg-[#B9261C] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Menu className="w-3.5 h-3.5" />
                        <span>Files</span>
                      </button>
                    );
                  case 'notebooks':
                    return (
                      <button
                        key="notebooks"
                        type="button"
                        data-topbar-notebooks-btn="true"
                        onClick={handleOpenNotebooksDrawer}
                        className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E]/30 dark:border-teal-500/35 bg-[#F0FDFA] dark:bg-[#0D1E1D] hover:border-[#0F766E] px-2.5 text-xs font-semibold text-[#0F766E] dark:text-teal-300 transition-colors cursor-pointer whitespace-nowrap"
                        title="Open Notebooks & Workbook Bundles"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Notebooks</span>
                      </button>
                    );
                  case 'import':
                    return (
                      <ToolbarIconBtn
                        key="import"
                        icon={Upload}
                        title="Import PDF from device"
                        onClick={() => openFileInputRef.current?.click()}
                      />
                    );
                  case 'download':
                    return isToolbarItemVisible('download') ? (
                      <ToolbarIconBtn
                        key="download"
                        icon={Download}
                        title="Download PDF (Ctrl+S)"
                        disabled={!activeTab}
                        onClick={() => void handleDownloadActivePdf()}
                      />
                    ) : null;
                  case 'saveVault':
                    return isToolbarItemVisible('saveVault') ? (
                      <ToolbarIconBtn
                        key="saveVault"
                        icon={Save}
                        title="Save to Local Library"
                        disabled={!activeTab}
                        onClick={() => void handleSaveActiveToVault()}
                      />
                    ) : null;
                  case 'print':
                    return isToolbarItemVisible('print') ? (
                      <ToolbarIconBtn
                        key="print"
                        icon={Printer}
                        title="Print PDF (Ctrl+P)"
                        disabled={!activeTab}
                        onClick={() => void handlePrintActivePdf()}
                      />
                    ) : null;
                  case 'undo':
                    return isToolbarItemVisible('undo') ? (
                      <ToolbarIconBtn
                        key="undo"
                        icon={Undo2}
                        title="Undo (Ctrl+Z)"
                        disabled={
                          !activeTab ||
                          (activeTab.undoStack.length === 0 && !templateHistoryState.canUndo)
                        }
                        onClick={handleUndo}
                      />
                    ) : null;
                  case 'redo':
                    return isToolbarItemVisible('redo') ? (
                      <ToolbarIconBtn
                        key="redo"
                        icon={Redo2}
                        title="Redo (Ctrl+Shift+Z)"
                        disabled={
                          !activeTab ||
                          (activeTab.redoStack.length === 0 && !templateHistoryState.canRedo)
                        }
                        onClick={handleRedo}
                      />
                    ) : null;
                  case 'customize':
                    return (
                      <ToolbarIconBtn
                        key="customize"
                        icon={SlidersHorizontal}
                        title="Customize Top Toolbars"
                        active={toolbarCustomizerOpen}
                        onClick={() => setToolbarCustomizerOpen(true)}
                      />
                    );
                  default:
                    return null;
                }
              })}
            </div>

            {/* Group 2: Contextual Tools for Active Workspace (Select · Mark up · Add · View · Study) */}
            <div className="flex items-center gap-1 min-w-0 flex-1 justify-start xl:justify-center overflow-x-auto no-scrollbar">
              {showStartScreen || !activeTab ? (
                isReaderRibbon && (
                  <span className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                    Offline PDF workspace — open a local file or pick a studio
                  </span>
                )
              ) : isReaderRibbon ? (
                <div className="flex items-center gap-0.5 shrink-0">
                  {isToolbarItemVisible('leftPanel') && (
                    <>
                      <ToolbarIconBtn
                        icon={PanelLeft}
                        title={
                          leftPanel === 'none'
                            ? 'Show Side Panel'
                            : 'Hide Side Panel'
                        }
                        active={leftPanel !== 'none'}
                        onClick={() =>
                          setLeftPanel(
                            leftPanel === 'none' ? 'thumbnails' : 'none'
                          )
                        }
                      />
                      <ToolbarDivider />
                    </>
                  )}

                  {/* Group: Select */}
                  <ToolbarIconBtn
                    icon={MousePointer2}
                    title="Select Text (Esc)"
                    active={activeTool === 'select'}
                    onClick={() => setActiveTool('select')}
                  />
                  <ToolbarDivider />

                  {/* Group: Mark up */}
                  <ToolbarIconBtn
                    icon={Highlighter}
                    title="Highlight Words (H)"
                    active={activeTool === 'highlight'}
                    onClick={() =>
                      activeTool === 'highlight'
                        ? setActiveTool('select')
                        : pickTool('highlight', lastHighlightColorRef.current)
                    }
                  />

                  {/* Dynamic Highlighter Color Dots */}
                  {activeTool === 'highlight' && (
                    <div className="relative flex items-center gap-1 px-1.5 py-1 mx-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#0F141E] border border-[#E2E8F0] dark:border-[#243044] shrink-0">
                      <HighlighterDotBar
                        activeColor={activeColor}
                        settings={highlighterSettings}
                        size="sm"
                        onSelectColor={(hex, next) => {
                          lastHighlightColorRef.current = hex;
                          setActiveColor(hex);
                          setHighlighterSettings(next);
                          handlePatchNotebookTheme({
                            highlighterColor: hex,
                            ...(activeNotebookTheme.studio
                              ? {
                                  studio: {
                                    ...activeNotebookTheme.studio,
                                    highlighter: {
                                      ...activeNotebookTheme.studio.highlighter,
                                      color: hex,
                                    },
                                  },
                                }
                              : {}),
                          });
                        }}
                        onUpdateSettings={setHighlighterSettings}
                      />
                      <button
                        ref={highlighterPaletteBtnRef}
                        type="button"
                        onClick={() => {
                          if (!highlighterPaletteOpen && highlighterPaletteBtnRef.current) {
                            const r = highlighterPaletteBtnRef.current.getBoundingClientRect();
                            setHighlighterPaletteAnchor({
                              left: r.left,
                              top: r.top,
                              right: r.right,
                              bottom: r.bottom,
                            });
                          }
                          setHighlighterPaletteOpen((v) => !v);
                        }}
                        data-more-highlighter-colors="true"
                        className={`w-4 h-4 rounded-full border text-[10px] font-bold inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                          highlighterPaletteOpen
                            ? 'border-[#D93025] bg-[#D93025] text-white'
                            : 'border-slate-400 dark:border-slate-500 text-slate-600 dark:text-slate-300 hover:border-[#D93025]'
                        }`}
                        title="More highlighter colours (12 presets, custom colour, dot count & intensity)"
                        aria-label="More highlighter colours"
                      >
                        +
                      </button>
                    </div>
                  )}

                  {isToolbarItemVisible('underline') && (
                    <ToolbarIconBtn
                      icon={Underline}
                      title="Underline (U)"
                      active={activeTool === 'underline'}
                      onClick={() => pickTool('underline', '#16A34A')}
                    />
                  )}
                  {isToolbarItemVisible('strikethrough') && (
                    <ToolbarIconBtn
                      icon={Strikethrough}
                      title="Strikethrough"
                      active={activeTool === 'strikethrough'}
                      onClick={() => pickTool('strikethrough', '#D93025')}
                    />
                  )}
                  {isToolbarItemVisible('ink') && (
                    <ToolbarIconBtn
                      icon={PenLine}
                      title="Stylus Doodle (Pen, Pencil, Highlighter, Eraser, Lasso)"
                      active={(stylusActive && stylusSettings.tool !== 'lasso' && stylusSettings.tool !== 'laser') || activeTool === 'ink'}
                      onClick={() => pickTool('ink', '#141B29')}
                    />
                  )}
                  {isToolbarItemVisible('lasso') && (
                    <ToolbarIconBtn
                      icon={Lasso}
                      title="Lasso Select & Delete (circle multiple strokes, notes, stickers or highlights to delete)"
                      active={stylusActive && stylusSettings.tool === 'lasso'}
                      onClick={handleToggleLasso}
                    />
                  )}
                  {isToolbarItemVisible('autoPen') && (
                    <ToolbarIconBtn
                      icon={PenTool}
                      title={
                        stylusSettings.autoActivateOnPen
                          ? 'Auto pen: ON — touching page with pen starts drawing (click to let pen read like your hand)'
                          : 'Auto pen: OFF (default) — pen reads & scrolls like your hand without opening drawing'
                      }
                      active={Boolean(stylusSettings.autoActivateOnPen)}
                      onClick={handleToggleAutoPen}
                    />
                  )}

                  {(isToolbarItemVisible('note') ||
                    isToolbarItemVisible('text') ||
                    isToolbarItemVisible('insert') ||
                    isToolbarItemVisible('signForms')) && <ToolbarDivider />}

                  {/* Group: Add */}
                  {isToolbarItemVisible('note') && (
                    <ToolbarIconBtn
                      icon={MessageSquarePlus}
                      title="Sticky Note (Alt+N)"
                      active={activeTool === 'note'}
                      onClick={() => pickTool('note', '#F59E0B')}
                    />
                  )}
                  {isToolbarItemVisible('text') && (
                    <ToolbarIconBtn
                      icon={Type}
                      title="Add Text (T)"
                      active={activeTool === 'text'}
                      onClick={() => pickTool('text', '#141B29')}
                    />
                  )}

                  {/* Visible Aa Font Picker Button */}
                  <button
                    type="button"
                    data-toolbar-font-button="true"
                    onClick={(e) => {
                      if (!fontPickerOpen) {
                        recomputeFontPickerPos(e.currentTarget.getBoundingClientRect());
                      }
                      setInsertMenuOpen(false);
                      setMoreMenuOpen(false);
                      setSignFormsMenuOpen(false);
                      setFontPickerOpen((v) => !v);
                    }}
                    className={`min-h-[44px] xl:min-h-8 h-8 px-2 rounded-lg border inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      fontPickerOpen
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : 'border-[#DDE2EA] dark:border-[#283347] text-[#334155] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                    }`}
                    title="Font & Text Style (Alt+Shift+F)"
                    aria-label="Open Font & Text Style picker"
                    aria-expanded={fontPickerOpen}
                  >
                    <span className="font-bold text-[#D93025]">Aa</span>
                    <span
                      className="hidden lg:inline max-w-[74px] truncate"
                      style={{
                        fontFamily: resolveFontSpec(
                          textEditFormat.fontFamily ??
                            preferences.defaultWritingFont ??
                            'kalam'
                        ).cssFamily,
                      }}
                    >
                      {
                        resolveFontSpec(
                          textEditFormat.fontFamily ??
                            preferences.defaultWritingFont ??
                            'kalam'
                        ).shortLabel
                      }
                    </span>
                  </button>

                  {/* Searchable Compact Insert Menu (5 categories, zero counts/signatures/flatten) */}
                  {isToolbarItemVisible('insert') && (
                    <div ref={insertMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          if (!insertMenuOpen) {
                            const p = clampPopoverPosition({
                              anchorRect: e.currentTarget.getBoundingClientRect(),
                              popoverWidth: 320,
                              estimatedHeight: 420,
                              margin: 8,
                              gap: 6,
                              bottomReserve: 12,
                              maxHeightCap: 520,
                            });
                            setInsertMenuPos({
                              top: p.top,
                              left: p.left,
                              maxHeight: p.maxHeight,
                            });
                          }
                          setMoreMenuOpen(false);
                          setSignFormsMenuOpen(false);
                          setInsertMenuOpen((v) => !v);
                        }}
                        className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs font-medium ff-btn-press ff-focus-ring cursor-pointer whitespace-nowrap ${
                          insertMenuOpen ||
                          [
                            'area',
                            'line',
                            'arrow',
                            'rect',
                            'oval',
                            'triangle',
                            'diamond',
                            'callout',
                            'stamp',
                            'image',
                            'chart',
                            'hyperlink',
                            'equation',
                          ].includes(activeTool)
                            ? 'bg-[#D93025]/10 text-[#D93025]'
                            : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                        }`}
                        title="Insert Media, Tables & charts, Shapes & stickers, Text & maths, and Page chrome"
                        aria-expanded={insertMenuOpen}
                      >
                        <span>Insert</span>
                        <ChevronDown className="w-3.5 h-3.5 ff-chevron-rotate" />
                      </button>

                      {renderInsertMenu && (
                        <div
                          data-insert-menu="true"
                          style={{
                            top: `${insertMenuPos.top}px`,
                            left: `${insertMenuPos.left}px`,
                            maxHeight: `${insertMenuPos.maxHeight}px`,
                            maxWidth: 'calc(100vw - 16px)',
                          }}
                          className={`fixed z-50 w-80 overflow-y-auto overflow-x-hidden rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-2 text-xs space-y-1.5 ${
                            insertMenuExiting ? 'ff-popover-exit pointer-events-none' : 'ff-popover-enter'
                          }`}
                        >
                          <div className="sticky top-0 z-10 bg-white dark:bg-[#161E2E] pb-1">
                            <input
                              type="search"
                              autoFocus
                              value={insertSearch}
                              onChange={(e) => setInsertSearch(e.target.value)}
                              placeholder="Search insert items…"
                              aria-label="Search insert items"
                              className="w-full h-7 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                            />
                          </div>

                          {(() => {
                            const q = insertSearch.trim().toLowerCase();
                            const match = (label: string) =>
                              !q || label.toLowerCase().includes(q);
                            const cats = [
                              {
                                title: 'Media',
                                items: [
                                  {
                                    label: 'Picture',
                                    icon: ImagePlus,
                                    active: activeTool === 'image',
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setInsertImageModalOpen(true);
                                    },
                                  },
                                  {
                                    label: 'Region Snip',
                                    icon: Scissors,
                                    active: snipModeActive,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setSnipModeActive((v) => !v);
                                    },
                                  },
                                ],
                              },
                              {
                                title: 'Tables & charts',
                                items: [
                                  {
                                    label: 'Table',
                                    icon: Table2,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setTableGridOpen(true);
                                    },
                                  },
                                  {
                                    label: 'Chart Studio',
                                    icon: BarChart3,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setChartModalState({open: true, initialChart: null});
                                    },
                                  },
                                ],
                              },
                              {
                                title: 'Shapes & stickers',
                                items: [
                                  {
                                    label: 'Area Box',
                                    icon: Square,
                                    active: activeTool === 'area',
                                    onClick: () => pickTool('area', '#F59E0B'),
                                  },
                                  {
                                    label: 'Line',
                                    icon: Minus,
                                    active: activeTool === 'line',
                                    onClick: () => pickTool('line', '#D93025'),
                                  },
                                  {
                                    label: 'Arrow',
                                    icon: ArrowRight,
                                    active: activeTool === 'arrow',
                                    onClick: () => pickTool('arrow', '#D93025'),
                                  },
                                  {
                                    label: 'Rectangle',
                                    icon: Square,
                                    active: activeTool === 'rect',
                                    onClick: () => pickTool('rect', '#D93025'),
                                  },
                                  {
                                    label: 'Oval',
                                    icon: Circle,
                                    active: activeTool === 'oval',
                                    onClick: () => pickTool('oval', '#2563EB'),
                                  },
                                  {
                                    label: 'Triangle',
                                    icon: Triangle,
                                    active: activeTool === 'triangle',
                                    onClick: () => pickTool('triangle', '#2563EB'),
                                  },
                                  {
                                    label: 'Diamond',
                                    icon: Diamond,
                                    active: activeTool === 'diamond',
                                    onClick: () => pickTool('diamond', '#7C3AED'),
                                  },
                                  {
                                    label: 'Callout',
                                    icon: MessageCircle,
                                    active: activeTool === 'callout',
                                    onClick: () => pickTool('callout', '#0F766E'),
                                  },
                                  {
                                    label: 'Quick Icons',
                                    icon: Smile,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setInsertExtrasTab('icons');
                                    },
                                  },
                                ],
                              },
                              {
                                title: 'Text & maths',
                                items: [
                                  {
                                    label: 'Equation',
                                    icon: Sigma,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setInsertExtrasTab('equation');
                                    },
                                  },
                                  {
                                    label: 'Symbols',
                                    icon: Hash,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setInsertExtrasTab('symbols');
                                    },
                                  },
                                  {
                                    label: 'Hyperlink',
                                    icon: Link2,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setInsertExtrasTab('hyperlink');
                                    },
                                  },
                                  {
                                    label: 'Stamp',
                                    icon: Stamp,
                                    active: activeTool === 'stamp',
                                    onClick: () => pickTool('stamp', '#D93025'),
                                  },
                                ],
                              },
                              {
                                title: 'Page',
                                items: [
                                  {
                                    label: 'Watermark',
                                    icon: Layers,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setEditModal('watermark');
                                    },
                                  },
                                  {
                                    label: 'Page Numbers',
                                    icon: Hash,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setEditModal('pagenumbers');
                                    },
                                  },
                                  {
                                    label: 'Header / Footer',
                                    icon: PanelTop,
                                    onClick: () => {
                                      setInsertMenuOpen(false);
                                      setEditModal('headerfooter');
                                    },
                                  },
                                  ...(() => {
                                    if (!activeTab || isReadOnlyCanvas) return [];
                                    const activePageTpl = docTemplateInstances.find(
                                      (t) => t.pageNumber === activeTab.currentPage
                                    );
                                    if (!activePageTpl) return [];
                                    return [
                                      {
                                        label:
                                          activePageTpl.templateId === 'blank'
                                            ? 'Remove Sheet'
                                            : 'Remove Template',
                                        icon: Trash2,
                                        onClick: () => {
                                          setInsertMenuOpen(false);
                                          void handleRemoveTemplateFromPage(
                                            activePageTpl
                                          );
                                        },
                                      },
                                    ];
                                  })(),
                                ],
                              },
                            ]
                              .map((cat) => ({
                                ...cat,
                                items: cat.items.filter((it) => match(it.label)),
                              }))
                              .filter((cat) => cat.items.length > 0);

                            if (cats.length === 0) {
                              return (
                                <div className="py-4 text-center text-[11px] text-[#64748B] dark:text-slate-400">
                                  No matching insert items
                                </div>
                              );
                            }

                            return cats.map((cat, ci) => (
                              <div key={cat.title}>
                                {ci > 0 && (
                                  <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
                                )}
                                <div className="px-2 pt-0.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                                  {cat.title}
                                </div>
                                <div className="grid grid-cols-2 gap-0.5">
                                  {cat.items.map((it) => (
                                    <DropdownItem
                                      key={it.label}
                                      icon={it.icon}
                                      label={it.label}
                                      active={it.active}
                                      onClick={it.onClick}
                                    />
                                  ))}
                                </div>
                              </div>
                            ));
                          })()}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Dedicated Sign & Forms Menu */}
                  {isToolbarItemVisible('signForms') && (
                    <div ref={signFormsMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          if (!signFormsMenuOpen) {
                            const p = clampPopoverPosition({
                              anchorRect: e.currentTarget.getBoundingClientRect(),
                              popoverWidth: 240,
                              estimatedHeight: 360,
                              margin: 8,
                              gap: 6,
                              bottomReserve: 12,
                              maxHeightCap: 460,
                            });
                            setSignFormsMenuPos({
                              top: p.top,
                              left: p.left,
                              maxHeight: p.maxHeight,
                            });
                          }
                          setInsertMenuOpen(false);
                          setMoreMenuOpen(false);
                          setSignFormsMenuOpen((v) => !v);
                        }}
                        className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          signFormsMenuOpen ||
                          ['signature', 'check', 'cross', 'dot'].includes(activeTool) ||
                          leftPanel === 'signatures'
                            ? 'bg-[#D93025]/10 text-[#D93025]'
                            : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                        }`}
                        title="Signatures, Form Filling & Check/Cross Marks"
                        aria-expanded={signFormsMenuOpen}
                      >
                        <PenTool className="w-3.5 h-3.5 shrink-0" />
                        <span>Sign &amp; Forms</span>
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      </button>

                      {renderSignFormsMenu && (
                        <div
                          data-sign-forms-menu="true"
                          style={{
                            top: `${signFormsMenuPos.top}px`,
                            left: `${signFormsMenuPos.left}px`,
                            maxHeight: `${signFormsMenuPos.maxHeight}px`,
                            maxWidth: 'calc(100vw - 16px)',
                          }}
                          className={`fixed z-50 w-60 overflow-y-auto rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1.5 text-xs space-y-0.5 ${
                            signFormsMenuExiting
                              ? 'ff-popover-exit pointer-events-none'
                              : 'ff-popover-enter'
                          }`}
                        >
                          <div className="px-2 pt-0.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Signatures &amp; Forms
                          </div>
                          <DropdownItem
                            icon={PenTool}
                            label="New Signature"
                            onClick={() => {
                              setSignFormsMenuOpen(false);
                              setEditModal('signature');
                            }}
                          />
                          <DropdownItem
                            icon={Bookmark}
                            label="My Signatures"
                            active={leftPanel === 'signatures'}
                            onClick={() => {
                              setSignFormsMenuOpen(false);
                              setLeftPanel(
                                leftPanel === 'signatures' ? 'none' : 'signatures'
                              );
                            }}
                          />
                          <DropdownItem
                            icon={FileCheck2}
                            label="Fill Forms"
                            onClick={() => {
                              setSignFormsMenuOpen(false);
                              setEditModal('forms');
                            }}
                          />
                          <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
                          <div className="px-2 pt-0.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Quick Form Marks
                          </div>
                          <DropdownItem
                            icon={Check}
                            label="Checkmark"
                            active={activeTool === 'check'}
                            onClick={() => {
                              setSignFormsMenuOpen(false);
                              pickTool('check', '#141B29');
                            }}
                          />
                          <DropdownItem
                            icon={X}
                            label="Cross Mark"
                            active={activeTool === 'cross'}
                            onClick={() => {
                              setSignFormsMenuOpen(false);
                              pickTool('cross', '#141B29');
                            }}
                          />
                          <DropdownItem
                            icon={CircleDot}
                            label="Dot Mark"
                            active={activeTool === 'dot'}
                            onClick={() => {
                              setSignFormsMenuOpen(false);
                              pickTool('dot', '#141B29');
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {(isToolbarItemVisible('laser') ||
                    isToolbarItemVisible('bookmark') ||
                    isToolbarItemVisible('search') ||
                    isToolbarItemVisible('comments') ||
                    isToolbarItemVisible('hideAnnotations')) && (
                    <ToolbarDivider />
                  )}

                  {/* Group: View */}
                  {isToolbarItemVisible('laser') && (
                    <ToolbarIconBtn
                      icon={CircleDot}
                      title="Laser Pointer (L)"
                      active={laserActive}
                      onClick={handleToggleLaser}
                    />
                  )}
                  {isToolbarItemVisible('bookmark') && (
                    <ToolbarIconBtn
                      icon={Bookmark}
                      title={
                        activeTab.bookmarks.includes(activeTab.currentPage)
                          ? 'Remove Bookmark (Ctrl+B)'
                          : 'Bookmark Page (Ctrl+B)'
                      }
                      active={activeTab.bookmarks.includes(activeTab.currentPage)}
                      onClick={() => toggleBookmark(activeTab.currentPage)}
                    />
                  )}
                  {isToolbarItemVisible('search') && (
                    <ToolbarIconBtn
                      icon={Search}
                      title="Find Text (Ctrl+F)"
                      active={searchOpen}
                      onClick={() => setSearchOpen((v) => !v)}
                    />
                  )}
                  {isToolbarItemVisible('comments') && (
                    <ToolbarIconBtn
                      icon={MessageSquare}
                      title="Comments & Marks Sidebar"
                      active={leftPanel === 'comments'}
                      onClick={() =>
                        setLeftPanel(
                          leftPanel === 'comments' ? 'none' : 'comments'
                        )
                      }
                    />
                  )}
                  {isToolbarItemVisible('hideAnnotations') && (
                    <ToolbarIconBtn
                      icon={activeTab.hideAnnotations ? Eye : EyeOff}
                      title={
                        activeTab.hideAnnotations
                          ? 'Show Annotations'
                          : 'Hide Annotations'
                      }
                      active={activeTab.hideAnnotations}
                      onClick={() =>
                        updateActiveTab({
                          hideAnnotations: !activeTab.hideAnnotations,
                        })
                      }
                    />
                  )}

                  {(isToolbarItemVisible('notes') ||
                    isToolbarItemVisible('assets') ||
                    isToolbarItemVisible('study') ||
                    isToolbarItemVisible('dictionary') ||
                    isToolbarItemVisible('templates') ||
                    isToolbarItemVisible('examTools')) && <ToolbarDivider />}
                  {/* Group: Study & Assets */}
                  {isToolbarItemVisible('notes') && (
                    <ToolbarPillBtn
                      icon={NotebookPen}
                      label="Notes"
                      title="Study Notes Panel (Alt+N)"
                      active={notesOpen}
                      onClick={handleToggleNotes}
                    />
                  )}
                  {isToolbarItemVisible('assets') && (
                    <ToolbarPillBtn
                      icon={Package}
                      label="Assets"
                      title="Assets Hub — Stickers, Study Vault & Diagrams"
                      active={isAssetsHubOpen}
                      onClick={() => handleOpenAssetsHub()}
                    />
                  )}
                  {isToolbarItemVisible('study') && (
                    <ToolbarPillBtn
                      icon={BookOpenCheck}
                      label="Study"
                      title="Study Mode (Sprint, Battle, Occlusion)"
                      active={studyModeOpen || sprintState.active}
                      onClick={handleToggleStudyMode}
                    />
                  )}
                  {isToolbarItemVisible('dictionary') && (
                    <ToolbarPillBtn
                      icon={BookA}
                      label="Meaning"
                      title="Dictionary & Hindi/Punjabi Translate (Alt+D)"
                      active={dictOpen}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleToolbarOpenDictionary}
                    />
                  )}
                  {isToolbarItemVisible('templates') && (
                    <ToolbarIconBtn
                      icon={LayoutTemplate}
                      title="Study Templates Studio (Ctrl+Shift+T)"
                      active={templateModalOpen}
                      onClick={() => setTemplateModalOpen(true)}
                    />
                  )}
                  {isToolbarItemVisible('examTools') && (
                    <ToolbarIconBtn
                      icon={GraduationCap}
                      title="Exam Power Tools — Cheat Sheet, Global Search, Split-Screen & Diagram Snips"
                      active={examModalTab !== 'none' || splitScreenOpen || snipModeActive}
                      onClick={() => setExamModalTab('cheatsheet')}
                    />
                  )}
                </div>
              ) : ribbonTab === 'page' ? (
                <div className="flex items-center gap-1 shrink-0">
                  {isToolbarItemVisible('page:merge') && (
                    <ToolbarPillBtn
                      icon={Layers}
                      label="Merge"
                      onClick={() => setOrganizerModal('merge')}
                    />
                  )}
                  {isToolbarItemVisible('page:split') && (
                    <ToolbarPillBtn
                      icon={Scissors}
                      label="Split"
                      disabled={!activeTab}
                      onClick={() => setOrganizerModal('split')}
                    />
                  )}
                  {(isToolbarItemVisible('page:merge') ||
                    isToolbarItemVisible('page:split')) &&
                    (isToolbarItemVisible('page:extract') ||
                      isToolbarItemVisible('page:delete') ||
                      isToolbarItemVisible('page:blank') ||
                      isToolbarItemVisible('page:insertPdf') ||
                      isToolbarItemVisible('page:resize') ||
                      isToolbarItemVisible('page:rotL') ||
                      isToolbarItemVisible('page:rotR')) && <ToolbarDivider />}

                  {isToolbarItemVisible('page:extract') && (
                    <ToolbarIconBtn
                      icon={FileOutput}
                      title="Extract Selected Pages"
                      onClick={() => void handleExtractSelected()}
                    />
                  )}
                  {isToolbarItemVisible('page:delete') && (
                    <ToolbarIconBtn
                      icon={Trash2}
                      title="Delete Selected Pages"
                      disabled={activeTab.numPages <= 1}
                      onClick={() => void handleDeleteSelected()}
                    />
                  )}
                  {isToolbarItemVisible('page:blank') && (
                    <ToolbarIconBtn
                      icon={FilePlus}
                      title="Insert Blank Page"
                      onClick={() => void handleInsertBlank()}
                    />
                  )}
                  {isToolbarItemVisible('page:insertPdf') && (
                    <ToolbarIconBtn
                      icon={FilePlus2}
                      title="Insert External PDF"
                      onClick={() => insertPdfInputRef.current?.click()}
                    />
                  )}
                  {isToolbarItemVisible('page:resize') && (
                    <ToolbarIconBtn
                      icon={Scaling}
                      title="Resize Pages"
                      onClick={() => setOrganizerModal('resize')}
                    />
                  )}
                  {isToolbarItemVisible('page:rotL') && (
                    <ToolbarIconBtn
                      icon={RotateCcw}
                      title="Rotate Selected Left"
                      onClick={() => void handleRotate(-90, 'selected')}
                    />
                  )}
                  {isToolbarItemVisible('page:rotR') && (
                    <ToolbarIconBtn
                      icon={RotateCw}
                      title="Rotate Selected Right"
                      onClick={() => void handleRotate(90, 'selected')}
                    />
                  )}

                  {isToolbarItemVisible('page:range') && (
                    <>
                      <ToolbarDivider />
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          applyRangeSelection();
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={rangeInput}
                          onChange={(e) => setRangeInput(e.target.value)}
                          placeholder={`1-${activeTab.numPages}`}
                          className="w-24 h-7 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 text-xs font-mono text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                          aria-label="Select page range"
                        />
                        <button
                          type="submit"
                          className="h-7 px-2 rounded-md border border-[#E2E8F0] dark:border-[#243044] text-[11px] font-medium hover:border-[#D93025] cursor-pointer"
                        >
                          Select
                        </button>
                      </form>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedPages.length === activeTab.numPages) {
                            setSelectedPages([]);
                            setRangeInput('');
                          } else {
                            setSelectedPages(
                              Array.from(
                                {length: activeTab.numPages},
                                (_, i) => i + 1
                              )
                            );
                            setRangeInput(`1-${activeTab.numPages}`);
                          }
                        }}
                        className="h-7 px-2 rounded-md border border-[#E2E8F0] dark:border-[#243044] text-[11px] font-medium hover:border-[#D93025] cursor-pointer"
                      >
                        {selectedPages.length === activeTab.numPages
                          ? 'Clear'
                          : 'All'}
                      </button>
                    </>
                  )}
                </div>
              ) : null}

              {/* Studio Sub-Mode Controls (work even when no PDF tab is open) */}
              {!showStartScreen && ribbonTab === 'images' && (
                <div className="flex items-center gap-1 shrink-0">
                  <ToolbarPillBtn
                    icon={FileImage}
                    label="Image Converter"
                    active={imagesSubMode === 'convert'}
                    onClick={() => setImagesSubMode('convert')}
                  />
                  <ToolbarPillBtn
                    icon={ImagePlus}
                    label="Images → PDF"
                    active={imagesSubMode === 'img2pdf'}
                    onClick={() => setImagesSubMode('img2pdf')}
                  />
                  <ToolbarPillBtn
                    icon={FileOutput}
                    label="PDF → Images"
                    active={imagesSubMode === 'pdf2img'}
                    onClick={() => setImagesSubMode('pdf2img')}
                  />
                </div>
              )}

              {!showStartScreen && ribbonTab === 'convert' && (
                <div className="flex items-center gap-1 shrink-0">
                  <ToolbarPillBtn
                    icon={FileOutput}
                    label="PDF → Office & Text"
                    active={convertSubMode === 'pdf-to-office'}
                    onClick={() => setConvertSubMode('pdf-to-office')}
                  />
                  <ToolbarPillBtn
                    icon={ArrowRightLeft}
                    label="Office & Docs → PDF"
                    active={convertSubMode === 'office-to-pdf'}
                    onClick={() => setConvertSubMode('office-to-pdf')}
                  />
                </div>
              )}

              {!showStartScreen && ribbonTab === 'protect' && (
                <div className="flex items-center gap-1 shrink-0">
                  <ToolbarPillBtn
                    icon={Lock}
                    label="Encrypt"
                    active={protectSubMode === 'encrypt'}
                    onClick={() => setProtectSubMode('encrypt')}
                  />
                  <ToolbarPillBtn
                    icon={Unlock}
                    label="Unlock"
                    active={protectSubMode === 'unlock'}
                    onClick={() => setProtectSubMode('unlock')}
                  />
                  <ToolbarPillBtn
                    icon={Eraser}
                    label="Permanent Redact"
                    active={protectSubMode === 'redact'}
                    onClick={() => setProtectSubMode('redact')}
                  />
                </div>
              )}

              {!showStartScreen && ribbonTab === 'tools' && (
                <div className="flex items-center gap-1 shrink-0">
                  <ToolbarPillBtn
                    icon={Minimize2}
                    label="Compress"
                    active={toolsSubMode === 'compress'}
                    onClick={() => setToolsSubMode('compress')}
                  />
                  <ToolbarPillBtn
                    icon={Contrast}
                    label="Grayscale"
                    active={toolsSubMode === 'grayscale'}
                    onClick={() => setToolsSubMode('grayscale')}
                  />
                  <ToolbarPillBtn
                    icon={FileDiff}
                    label="Compare"
                    active={toolsSubMode === 'compare'}
                    onClick={() => setToolsSubMode('compare')}
                  />
                  <ToolbarPillBtn
                    icon={Wrench}
                    label="Repair"
                    active={toolsSubMode === 'repair'}
                    onClick={() => setToolsSubMode('repair')}
                  />
                  <ToolbarPillBtn
                    icon={FileImage}
                    label="Extract Images"
                    active={toolsSubMode === 'images'}
                    onClick={() => setToolsSubMode('images')}
                  />
                </div>
              )}

              {!showStartScreen && ribbonTab === 'ocr' && (
                <div className="flex items-center gap-2 text-xs shrink-0">
                  <button
                    type="button"
                    data-back-to-reader="true"
                    onClick={() => selectStudio('home')}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] inline-flex items-center gap-1 text-xs font-semibold text-[#141B29] dark:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Reader</span>
                  </button>
                  <span className="text-[#475569] dark:text-slate-300 font-medium whitespace-nowrap" data-ocr-header-lang="true">
                    OCR · {ocrHeaderLangLabel}
                  </span>
                </div>
              )}

              {!showStartScreen && ribbonTab === 'scan' && (
                <div className="flex items-center gap-2 text-xs shrink-0">
                  <button
                    type="button"
                    data-back-to-reader="true"
                    onClick={() => selectStudio('home')}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] inline-flex items-center gap-1 text-xs font-semibold text-[#141B29] dark:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Reader</span>
                  </button>
                  <span className="text-[#475569] dark:text-slate-300 font-medium whitespace-nowrap">
                    Offline Scanner
                  </span>
                  <ToolbarPillBtn
                    icon={ScanText}
                    label="Open OCR"
                    onClick={() => selectStudio('ocr')}
                  />
                </div>
              )}

              {!showStartScreen &&
                !isReaderRibbon &&
                ribbonTab !== 'ocr' &&
                ribbonTab !== 'scan' && (
                  <button
                    type="button"
                    data-back-to-reader="true"
                    onClick={() => selectStudio('home')}
                    className="ml-1 min-h-[34px] px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] inline-flex items-center gap-1 text-xs font-semibold text-[#141B29] dark:text-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Reader</span>
                  </button>
                )}
            </div>

            {/* Group 3: Visible Studio Tabs + Responsive "More" Overflow Menu */}
            <div className="flex items-center gap-1 shrink-0 min-w-0">
              {STUDIO_ITEMS.some((s) => isToolbarItemVisible(s.id)) && (
                <nav
                  aria-label="Workspaces"
                  className="flex items-center gap-0.5 shrink-0 pl-2 border-l border-[#E2E8F0] dark:border-[#243044] overflow-x-auto no-scrollbar max-w-[46vw]"
                >
                  {STUDIO_ITEMS.filter((s) => isToolbarItemVisible(s.id)).map(
                    (studio) => {
                      const active =
                        !showStartScreen &&
                        (studio.tab === 'home'
                          ? isReaderRibbon
                          : ribbonTab === studio.tab);
                      const studioProKey = getStudioProFeature(studio.tab);
                      const studioLocked = studioProKey ? isFeatureLocked(studioProKey) : false;
                      return (
                        <button
                          key={studio.id}
                          type="button"
                          onClick={() => selectStudio(studio.tab)}
                          className={`h-8 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                            active
                              ? 'text-[#D93025] bg-[#D93025]/8'
                              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#141B29] dark:hover:text-white'
                          }`}
                          style={{fontFamily: 'var(--font-display)'}}
                        >
                          <span>{studio.label}</span>
                          {studioLocked && <ProBadge compact />}
                        </button>
                      );
                    }
                  )}
                </nav>
              )}

              {activeTab && !showStartScreen && isReaderRibbon && totalPendingPdfAnnotations > 0 && (
                <button
                  type="button"
                  data-save-into-pdf-button="true"
                  onClick={() => void handleApplyAnnotationsToPdf()}
                  className="h-8 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Changes already autosave in My copy · Click to save edits & ink permanently into the PDF file"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Save into PDF ({totalPendingPdfAnnotations})</span>
                </button>
              )}

              {toolbarLayout.showMoreButton && (
                <div ref={moreMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    data-toolbar-more-button="true"
                    onClick={(e) => {
                      if (!moreMenuOpen) {
                        const p = clampPopoverPosition({
                          anchorRect: e.currentTarget.getBoundingClientRect(),
                          popoverWidth: 320,
                          estimatedHeight: 420,
                          margin: 8,
                          gap: 6,
                          bottomReserve: 12,
                          align: 'end',
                          maxHeightCap: 520,
                        });
                        setMoreMenuPos({
                          top: p.top,
                          right: p.right,
                          maxHeight: p.maxHeight,
                        });
                      }
                      setInsertMenuOpen(false);
                      setMoreMenuOpen((v) => !v);
                    }}
                    className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs font-semibold ff-btn-press ff-focus-ring cursor-pointer whitespace-nowrap border ${
                      moreMenuOpen || hasActiveOverflowItem
                        ? 'bg-[#D93025]/10 text-[#D93025] border-[#D93025]/25'
                        : 'text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-[#243044] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                    }`}
                    title="More tools & workspaces"
                    aria-label="More tools and workspaces"
                    aria-expanded={moreMenuOpen}
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                    <span>More</span>
                    <ChevronDown className="w-3 h-3 opacity-75 ff-chevron-rotate" />
                  </button>

                  {renderMoreMenu && (
                    <div
                      data-toolbar-more-menu="true"
                      style={{
                        top: `${moreMenuPos.top}px`,
                        right: `${moreMenuPos.right}px`,
                        maxWidth: 'calc(100vw - 16px)',
                        maxHeight: `${moreMenuPos.maxHeight}px`,
                      }}
                      className={`fixed z-50 w-80 overflow-y-auto overflow-x-hidden rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-2 text-xs space-y-2 ${
                        moreMenuExiting ? 'ff-popover-exit pointer-events-none' : 'ff-popover-enter'
                      }`}
                    >
                      {/* Overflowed Reader & Page Tools */}
                      {toolbarLayout.overflowIds.some(
                        (id) =>
                          !id.startsWith('studio:') &&
                          !['download', 'saveVault', 'print', 'undo', 'redo'].includes(
                            id
                          )
                      ) && (
                        <div>
                          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Tools
                          </div>
                          <div className="grid grid-cols-2 gap-0.5">
                            {toolbarLayout.overflowIds.includes('leftPanel') && (
                              <DropdownItem
                                icon={PanelLeft}
                                label={
                                  leftPanel === 'none'
                                    ? 'Show Side Panel'
                                    : 'Hide Side Panel'
                                }
                                active={leftPanel !== 'none'}
                                onClick={() => {
                                  setLeftPanel(
                                    leftPanel === 'none' ? 'thumbnails' : 'none'
                                  );
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('underline') && (
                              <DropdownItem
                                icon={Underline}
                                label="Underline"
                                active={activeTool === 'underline'}
                                onClick={() => {
                                  pickTool('underline', '#16A34A');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes(
                              'strikethrough'
                            ) && (
                              <DropdownItem
                                icon={Strikethrough}
                                label="Strikethrough"
                                active={activeTool === 'strikethrough'}
                                onClick={() => {
                                  pickTool('strikethrough', '#D93025');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('note') && (
                              <DropdownItem
                                icon={MessageSquarePlus}
                                label="Sticky Note"
                                active={activeTool === 'note'}
                                onClick={() => {
                                  pickTool('note', '#F59E0B');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('text') && (
                              <DropdownItem
                                icon={Type}
                                label="Add Text"
                                active={activeTool === 'text'}
                                onClick={() => {
                                  pickTool('text', '#141B29');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('ink') && (
                              <DropdownItem
                                icon={PenLine}
                                label="Stylus Doodle"
                                active={(stylusActive && stylusSettings.tool !== 'lasso' && stylusSettings.tool !== 'laser') || activeTool === 'ink'}
                                onClick={() => {
                                  pickTool('ink', '#141B29');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('lasso') && (
                              <DropdownItem
                                icon={Lasso}
                                label="Lasso Select"
                                active={stylusActive && stylusSettings.tool === 'lasso'}
                                onClick={() => {
                                  handleToggleLasso();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('autoPen') && (
                              <DropdownItem
                                icon={PenTool}
                                label={
                                  stylusSettings.autoActivateOnPen
                                    ? 'Auto Pen (On)'
                                    : 'Auto Pen (Off)'
                                }
                                active={Boolean(stylusSettings.autoActivateOnPen)}
                                onClick={() => {
                                  handleToggleAutoPen();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('laser') && (
                              <DropdownItem
                                icon={CircleDot}
                                label="Laser Pointer"
                                active={laserActive}
                                onClick={() => {
                                  handleToggleLaser();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('notes') && (
                              <DropdownItem
                                icon={NotebookPen}
                                label="Study Notes"
                                active={notesOpen}
                                onClick={() => {
                                  handleToggleNotes();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('study') && (
                              <DropdownItem
                                icon={BookOpenCheck}
                                label="Study Mode"
                                active={studyModeOpen || sprintState.active}
                                onClick={() => {
                                  handleToggleStudyMode();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('dictionary') && (
                              <DropdownItem
                                icon={BookA}
                                label="Meaning"
                                active={dictOpen}
                                onClick={() => {
                                  handleToolbarOpenDictionary();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('templates') && (
                              <DropdownItem
                                icon={LayoutTemplate}
                                label="Templates"
                                active={templateModalOpen}
                                onClick={() => {
                                  setTemplateModalOpen(true);
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('examTools') && (
                              <DropdownItem
                                icon={GraduationCap}
                                label="Exam Power Tools"
                                badge={isFeatureLocked('exam-os') ? <ProBadge compact /> : undefined}
                                active={examModalTab !== 'none' || splitScreenOpen || snipModeActive}
                                onClick={() => {
                                  setExamModalTab('cheatsheet');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('signForms') && (
                              <>
                                <DropdownItem
                                  icon={PenTool}
                                  label="New Signature"
                                  onClick={() => {
                                    setMoreMenuOpen(false);
                                    setEditModal('signature');
                                  }}
                                />
                                <DropdownItem
                                  icon={FileCheck2}
                                  label="Fill Forms"
                                  onClick={() => {
                                    setMoreMenuOpen(false);
                                    setEditModal('forms');
                                  }}
                                />
                              </>
                            )}
                            {toolbarLayout.overflowIds.includes('search') && (
                              <DropdownItem
                                icon={Search}
                                label="Find Text (Ctrl+F)"
                                active={searchOpen}
                                onClick={() => {
                                  setSearchOpen((v) => !v);
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('comments') && (
                              <DropdownItem
                                icon={MessageSquare}
                                label="Comments"
                                active={leftPanel === 'comments'}
                                onClick={() => {
                                  setLeftPanel(
                                    leftPanel === 'comments' ? 'none' : 'comments'
                                  );
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('bookmark') &&
                              activeTab && (
                                <DropdownItem
                                  icon={Bookmark}
                                  label={
                                    activeTab.bookmarks.includes(
                                      activeTab.currentPage
                                    )
                                      ? 'Remove Bookmark'
                                      : 'Bookmark Page'
                                  }
                                  active={activeTab.bookmarks.includes(
                                    activeTab.currentPage
                                  )}
                                  onClick={() => {
                                    toggleBookmark(activeTab.currentPage);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                              )}
                            {toolbarLayout.overflowIds.includes(
                              'hideAnnotations'
                            ) &&
                              activeTab && (
                                <DropdownItem
                                  icon={activeTab.hideAnnotations ? Eye : EyeOff}
                                  label={
                                    activeTab.hideAnnotations
                                      ? 'Show Marks'
                                      : 'Hide Marks'
                                  }
                                  active={activeTab.hideAnnotations}
                                  onClick={() => {
                                    updateActiveTab({
                                      hideAnnotations: !activeTab.hideAnnotations,
                                    });
                                    setMoreMenuOpen(false);
                                  }}
                                />
                              )}
                            {activeTab && (
                              <DropdownItem
                                icon={Volume2}
                                label={readAloudOpen ? 'Close Read Aloud' : 'Read Aloud'}
                                active={readAloudOpen}
                                onClick={() => {
                                  setReadAloudOpen((v) => !v);
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {activeTab && (
                              <>
                                <DropdownItem
                                  icon={Focus}
                                  label="Focus Tools"
                                  active={focusToolsOpen}
                                  onClick={() => {
                                    setFocusToolsOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={BrainCircuit}
                                  label="Revision"
                                  active={revisionMemoryOpen}
                                  onClick={() => {
                                    setRevisionMemoryOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Feather}
                                  label="Note Feel"
                                  active={notePowerOpen}
                                  onClick={() => {
                                    setNotePowerOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={BookA}
                                  label="Reading Aids"
                                  active={readingAidsOpen}
                                  onClick={() => {
                                    setReadingAidsOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={CalendarClock}
                                  label="Due Today"
                                  badge={isFeatureLocked('exam-os') ? <ProBadge compact /> : undefined}
                                  active={dueTodayOpen}
                                  onClick={() => {
                                    setDueTodayOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Zap}
                                  label="Quick Capture"
                                  active={quickCaptureOpen}
                                  onClick={() => {
                                    setQuickCaptureOpen(true);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                {toolbarLayout.overflowIds.includes('assets') && (
                                  <DropdownItem
                                    icon={Package}
                                    label="Assets"
                                    badge={isFeatureLocked('asset-vault') ? <ProBadge compact /> : undefined}
                                    active={isAssetsHubOpen}
                                    onClick={() => {
                                      handleOpenAssetsHub();
                                      setMoreMenuOpen(false);
                                    }}
                                  />
                                )}
                                <DropdownItem
                                  icon={Stamp}
                                  label="Register & Stamps"
                                  badge={isFeatureLocked('notebook-studio') ? <ProBadge compact /> : undefined}
                                  active={registerDesignerOpen}
                                  onClick={() => {
                                    setRegisterDesignerOpen(true);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Presentation}
                                  label="Revision Slides"
                                  badge={isFeatureLocked('exam-os') ? <ProBadge compact /> : undefined}
                                  active={Boolean(revisionSlidesNotebook)}
                                  onClick={() => {
                                    const nb =
                                      activeNotebook ?? studyNotebooks[0] ?? null;
                                    if (nb) {
                                      setRevisionSlidesNotebook(nb);
                                    } else {
                                      setNotesOpen(true);
                                      notify(
                                        'info',
                                        'Create a Study Note first to launch Revision Slides.'
                                      );
                                    }
                                    setMoreMenuOpen(false);
                                  }}
                                />
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Grouped Section: Workspaces */}
                      <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                        <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                          Workspaces
                        </div>
                        <div className="grid grid-cols-2 gap-0.5">
                          {(STUDIO_ITEMS.some((s) => toolbarLayout.overflowIds.includes(s.id))
                            ? STUDIO_ITEMS.filter((s) =>
                                toolbarLayout.overflowIds.includes(s.id)
                              )
                            : STUDIO_ITEMS
                          ).map((studio) => {
                            const active =
                              !showStartScreen &&
                              (studio.tab === 'home'
                                ? isReaderRibbon
                                : ribbonTab === studio.tab);
                            const studioProKey = getStudioProFeature(studio.tab);
                            const studioLocked = studioProKey ? isFeatureLocked(studioProKey) : false;
                            return (
                              <button
                                key={studio.id}
                                type="button"
                                onClick={() => {
                                  selectStudio(studio.tab);
                                  setMoreMenuOpen(false);
                                }}
                                className={`w-full px-2 py-1.5 rounded-lg text-left text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-between gap-1 ${
                                  active
                                    ? 'bg-[#D93025]/10 text-[#D93025]'
                                    : 'text-[#141B29] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                                }`}
                                style={{fontFamily: 'var(--font-display)'}}
                              >
                                <span className="truncate">{studio.label}</span>
                                {studioLocked && <ProBadge compact />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* FolioForge Pro & Local Privacy quick links */}
                      <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044] flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            openUpgradeModal();
                            setMoreMenuOpen(false);
                          }}
                          className="flex-1 px-2 py-1.5 rounded-lg text-left text-[11px] font-semibold text-[#2997FF] hover:bg-[#2997FF]/10 transition-colors cursor-pointer"
                        >
                          {isPro ? 'FolioForge Pro ✓' : 'Unlock Pro'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            openPrivacyModal();
                            setMoreMenuOpen(false);
                          }}
                          className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-[#64748B] dark:text-slate-400 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                        >
                          Privacy &amp; Terms
                        </button>
                      </div>

                      {/* Grouped Section: View (includes Rotate Left & Rotate Right out of Undo/Redo cluster) */}
                      {activeTab && (
                        <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            View
                          </div>
                          <div className="grid grid-cols-2 gap-0.5">
                            <DropdownItem
                              icon={RotateCcw}
                              label="Rotate Left"
                              onClick={() => {
                                void handleRotate(-90, 'current');
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={RotateCw}
                              label="Rotate Right"
                              onClick={() => {
                                void handleRotate(90, 'current');
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={activeTab.hideInk ? PenLine : PenOff}
                              label={activeTab.hideInk ? 'Show Ink' : 'Hide Ink'}
                              active={Boolean(activeTab.hideInk)}
                              onClick={() => {
                                updateActiveTab({hideInk: !activeTab.hideInk});
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={Ruler}
                              label="Ruler"
                              active={Boolean(preferences.showRuler)}
                              onClick={() => {
                                setPreferences((p) => ({
                                  ...p,
                                  showRuler: !p.showRuler,
                                }));
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={Grid3x3}
                              label="Gridlines"
                              active={Boolean(preferences.showGridlines)}
                              onClick={() => {
                                setPreferences((p) => ({
                                  ...p,
                                  showGridlines: !p.showGridlines,
                                }));
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={Columns2}
                              label="Split View"
                              active={splitScreenOpen}
                              onClick={() => {
                                setSplitScreenOpen((v) => !v);
                                setMoreMenuOpen(false);
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Grouped Section: Document */}
                      <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                        <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                          Document
                        </div>
                        <div className="grid grid-cols-2 gap-0.5">
                          {activeTab && (
                            <>
                              <DropdownItem
                                icon={FileText}
                                label="Word Count"
                                onClick={() => {
                                  setDocStatsOpen(true);
                                  setMoreMenuOpen(false);
                                }}
                              />
                              <DropdownItem
                                icon={activeTab.lockedCopy ? Unlock : Lock}
                                label={
                                  activeTab.lockedCopy ? 'Unlock Copy' : 'Lock Copy'
                                }
                                active={Boolean(activeTab.lockedCopy)}
                                onClick={() => {
                                  updateActiveTab({
                                    lockedCopy: !activeTab.lockedCopy,
                                  });
                                  setMoreMenuOpen(false);
                                }}
                              />
                              <DropdownItem
                                icon={Layers}
                                label="Organise Pages"
                                active={organiseModalOpen}
                                onClick={() => {
                                  setOrganiseModalOpen(true);
                                  setMoreMenuOpen(false);
                                }}
                              />
                              <DropdownItem
                                icon={FilePlus2}
                                label="+ Add Page"
                                onClick={() => {
                                  setNotebookModalMode('append');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            </>
                          )}
                          <DropdownItem
                            icon={Library}
                            label="Notebooks & Bundles"
                            onClick={() => {
                              handleOpenNotebooksDrawer();
                              setMoreMenuOpen(false);
                            }}
                          />
                          <DropdownItem
                            icon={BookPlus}
                            label="New Notebook PDF"
                            onClick={() => {
                              setNotebookModalMode('create');
                              setMoreMenuOpen(false);
                            }}
                          />
                          <DropdownItem
                            icon={SlidersHorizontal}
                            label="Customize Toolbars"
                            active={toolbarCustomizerOpen}
                            onClick={() => {
                              setToolbarCustomizerOpen(true);
                              setMoreMenuOpen(false);
                            }}
                          />
                          <DropdownItem
                            icon={BookOpen}
                            label="User Guide"
                            active={userGuideOpen}
                            onClick={() => {
                              setUserGuideOpen(true);
                              setMoreMenuOpen(false);
                            }}
                          />
                          <DropdownItem
                            icon={Keyboard}
                            label="Shortcuts"
                            active={shortcutsOpen}
                            onClick={() => {
                              setShortcutsOpen(true);
                              setMoreMenuOpen(false);
                            }}
                          />
                          {toolbarLayout.overflowIds.includes('download') && (
                            <DropdownItem
                              icon={Download}
                              label="Download PDF"
                              disabled={!activeTab}
                              onClick={() => {
                                setMoreMenuOpen(false);
                                void handleDownloadActivePdf();
                              }}
                            />
                          )}
                          {toolbarLayout.overflowIds.includes('saveVault') && (
                            <DropdownItem
                              icon={Save}
                              label="Save to Library"
                              disabled={!activeTab}
                              onClick={() => {
                                setMoreMenuOpen(false);
                                void handleSaveActiveToVault();
                              }}
                            />
                          )}
                          {toolbarLayout.overflowIds.includes('print') && (
                            <DropdownItem
                              icon={Printer}
                              label="Print PDF"
                              disabled={!activeTab}
                              onClick={() => {
                                setMoreMenuOpen(false);
                                void handlePrintActivePdf();
                              }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Microsoft Word-style Quick Format & Markup Ribbon (desktop + split-screen, always 1-click access) */}
          {activeTab && !showStartScreen && isReaderRibbon && (
            <div
              data-desktop-format-ribbon="true"
              className="ff-desktop-flex w-full max-w-full min-w-0 flex-wrap items-center gap-1.5 px-2.5 py-1 bg-[#F8FAFC] dark:bg-[#111723] border-t border-[#E2E8F0] dark:border-[#243044] text-xs"
            >
              {/* Cursor / Select */}
              <button
                type="button"
                onClick={() => setActiveTool('select')}
                className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium ff-btn-press ff-focus-ring cursor-pointer shrink-0 ${
                  activeTool === 'select' && !stylusActive
                    ? 'bg-[#D93025]/12 text-[#D93025] border border-[#D93025]/35'
                    : 'text-[#334155] dark:text-slate-200 border border-transparent hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
                title="Cursor / Select & Scroll (Esc)"
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>Cursor</span>
              </button>

              <span className="h-4 w-px bg-[#CBD5E1] dark:bg-[#2A364B] shrink-0" />

              {/* Font Family Selector */}
              <select
                aria-label="Font family"
                value={
                  textEditFormat.fontFamily ??
                  preferences.defaultWritingFont ??
                  'kalam'
                }
                onChange={(e) => {
                  const nextFont = e.target.value;
                  handlePatchTextEditFormat({
                    fontFamily: nextFont as typeof textEditFormat.fontFamily,
                  });
                  handlePatchNotebookTheme({
                    fontFamily: nextFont as typeof activeNotebookTheme.fontFamily,
                  });
                }}
                style={{
                  fontFamily: resolveFontSpec(
                    textEditFormat.fontFamily ??
                      preferences.defaultWritingFont ??
                      'kalam'
                  ).cssFamily,
                }}
                className="h-7 max-w-[146px] min-w-[108px] rounded-md border border-[#CBD5E1] dark:border-[#2A364B] bg-white dark:bg-[#0F141E] px-1.5 text-[11.5px] text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025] cursor-pointer shrink-0"
              >
                {allFormatFonts.map((f) => (
                  <option
                    key={f.id}
                    value={f.id}
                    style={{fontFamily: f.cssFamily}}
                  >
                    {f.label}
                  </option>
                ))}
              </select>

              {/* Font Size Stepper */}
              <div className="inline-flex items-center rounded-md border border-[#CBD5E1] dark:border-[#2A364B] bg-white dark:bg-[#0F141E] h-7 overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const nextSize = Math.max(
                      8,
                      (textEditFormat.fontSize ?? preferences.defaultFontSizePx ?? 14) - 1
                    );
                    handlePatchTextEditFormat({fontSize: nextSize});
                    const lh = activeNotebookTheme.lineHeight || 24;
                    handlePatchNotebookTheme({
                      fontSizeRatio: Math.max(0.45, Math.min(1.2, nextSize / lh)),
                    });
                  }}
                  className="w-6 h-full inline-flex items-center justify-center text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Decrease font size"
                  aria-label="Decrease font size"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="px-1.5 text-[11px] font-mono tabular-nums text-[#141B29] dark:text-slate-100 border-x border-[#E2E8F0] dark:border-[#243044]">
                  {textEditFormat.fontSize ?? preferences.defaultFontSizePx ?? 14}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextSize = Math.min(
                      48,
                      (textEditFormat.fontSize ?? preferences.defaultFontSizePx ?? 14) + 1
                    );
                    handlePatchTextEditFormat({fontSize: nextSize});
                    const lh = activeNotebookTheme.lineHeight || 24;
                    handlePatchNotebookTheme({
                      fontSizeRatio: Math.max(0.45, Math.min(1.2, nextSize / lh)),
                    });
                  }}
                  className="w-6 h-full inline-flex items-center justify-center text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Increase font size"
                  aria-label="Increase font size"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              {/* Bold / Italic / Underline / Text Color */}
              <div className="inline-flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handlePatchTextEditFormat({isBold: !textEditFormat.isBold})
                  }
                  aria-pressed={Boolean(textEditFormat.isBold)}
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer ff-btn-press ${
                    textEditFormat.isBold
                      ? 'bg-[#D93025]/15 text-[#D93025] border border-[#D93025]/35'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Bold"
                  aria-label="Bold"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handlePatchTextEditFormat({isItalic: !textEditFormat.isItalic})
                  }
                  aria-pressed={Boolean(textEditFormat.isItalic)}
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer ff-btn-press ${
                    textEditFormat.isItalic
                      ? 'bg-[#D93025]/15 text-[#D93025] border border-[#D93025]/35'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Italic"
                  aria-label="Italic"
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    activeTool === 'underline'
                      ? setActiveTool('select')
                      : pickTool('underline', '#16A34A')
                  }
                  aria-pressed={activeTool === 'underline'}
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer ff-btn-press ${
                    activeTool === 'underline'
                      ? 'bg-[#D93025]/15 text-[#D93025] border border-[#D93025]/35'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Underline (U)"
                  aria-label="Underline"
                >
                  <Underline className="w-3.5 h-3.5" />
                </button>
                <label
                  className="w-7 h-7 rounded-md inline-flex flex-col items-center justify-center hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer relative shrink-0"
                  title="Text color"
                >
                  <span className="text-[11px] font-bold leading-none text-[#141B29] dark:text-slate-100">
                    A
                  </span>
                  <span
                    className="w-4 h-1 rounded-xs mt-0.5 border border-black/15"
                    style={{backgroundColor: textEditFormat.color || '#141B29'}}
                  />
                  <input
                    type="color"
                    aria-label="Text color"
                    value={textEditFormat.color || '#141B29'}
                    onChange={(e) => {
                      const hex = e.target.value;
                      handlePatchTextEditFormat({color: hex});
                      handlePatchNotebookTheme({
                        inkStyleId: 'custom',
                        inkColor: hex,
                      });
                    }}
                    className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                  />
                </label>
              </div>

              <span className="h-4 w-px bg-[#CBD5E1] dark:bg-[#2A364B] shrink-0" />

              {/* Always-visible Highlighter + Color Dots (never buried in mobile sheet) */}
              <div className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 bg-white dark:bg-[#0F141E] border border-[#CBD5E1] dark:border-[#2A364B] shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    activeTool === 'highlight'
                      ? setActiveTool('select')
                      : pickTool('highlight', lastHighlightColorRef.current)
                  }
                  aria-pressed={activeTool === 'highlight'}
                  className={`h-6 px-1.5 rounded inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ff-btn-press ${
                    activeTool === 'highlight'
                      ? 'bg-[#D93025]/15 text-[#D93025]'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Highlighter (H)"
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Highlight</span>
                </button>
                <HighlighterDotBar
                  activeColor={activeColor}
                  settings={highlighterSettings}
                  size="sm"
                  onSelectColor={(hex, next) => {
                    lastHighlightColorRef.current = hex;
                    setActiveColor(hex);
                    setActiveTool('highlight');
                    setHighlighterSettings(next);
                    handlePatchNotebookTheme({
                      highlighterColor: hex,
                      ...(activeNotebookTheme.studio
                        ? {
                            studio: {
                              ...activeNotebookTheme.studio,
                              highlighter: {
                                ...activeNotebookTheme.studio.highlighter,
                                color: hex,
                              },
                            },
                          }
                        : {}),
                    });
                  }}
                  onUpdateSettings={setHighlighterSettings}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    if (!highlighterPaletteOpen) {
                      const r = e.currentTarget.getBoundingClientRect();
                      setHighlighterPaletteAnchor({
                        left: r.left,
                        top: r.top,
                        right: r.right,
                        bottom: r.bottom,
                      });
                    }
                    setHighlighterPaletteOpen((v) => !v);
                  }}
                  className={`w-4 h-4 rounded-full border text-[10px] font-bold inline-flex items-center justify-center cursor-pointer shrink-0 ${
                    highlighterPaletteOpen
                      ? 'border-[#D93025] bg-[#D93025] text-white'
                      : 'border-slate-400 dark:border-slate-500 text-slate-600 dark:text-slate-300 hover:border-[#D93025]'
                  }`}
                  title="More highlighter colours"
                  aria-label="More highlighter colours"
                >
                  +
                </button>
              </div>

              {/* Quick Pen / Text / Note / Full Font Studio */}
              <div className="inline-flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => pickTool('ink', '#141B29')}
                  aria-pressed={(stylusActive && stylusSettings.tool !== 'lasso' && stylusSettings.tool !== 'laser') || activeTool === 'ink'}
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer ff-btn-press ${
                    (stylusActive && stylusSettings.tool !== 'lasso' && stylusSettings.tool !== 'laser') || activeTool === 'ink'
                      ? 'bg-[#D93025]/15 text-[#D93025] border border-[#D93025]/35'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Pen & Stylus Doodle"
                  aria-label="Pen and Stylus Doodle"
                >
                  <PenLine className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => pickTool('text', '#141B29')}
                  aria-pressed={activeTool === 'text'}
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer ff-btn-press ${
                    activeTool === 'text'
                      ? 'bg-[#D93025]/15 text-[#D93025] border border-[#D93025]/35'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Add Text Box (T)"
                  aria-label="Add Text Box"
                >
                  <Type className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => pickTool('note', '#F59E0B')}
                  aria-pressed={activeTool === 'note'}
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer ff-btn-press ${
                    activeTool === 'note'
                      ? 'bg-[#D93025]/15 text-[#D93025] border border-[#D93025]/35'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Sticky Note (Alt+N)"
                  aria-label="Sticky Note"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    if (!fontPickerOpen) {
                      recomputeFontPickerPos(e.currentTarget.getBoundingClientRect());
                    }
                    setInsertMenuOpen(false);
                    setMoreMenuOpen(false);
                    setSignFormsMenuOpen(false);
                    setFontPickerOpen((v) => !v);
                  }}
                  className={`h-7 px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ff-btn-press ${
                    fontPickerOpen
                      ? 'bg-[#D93025]/15 text-[#D93025]'
                      : 'text-[#334155] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Full Font & Text Style Studio (Alt+Shift+F)"
                >
                  <span className="text-[#D93025] font-bold">Aa</span>
                  <span className="hidden xl:inline">Style</span>
                </button>
              </div>
            </div>
          )}

          {/* Shared Highlighter Palette Popover (triggered from either toolbar row) */}
          {highlighterPaletteOpen && (
            <HighlighterPalettePopover
              activeColor={activeColor}
              settings={highlighterSettings}
              anchorRect={highlighterPaletteAnchor}
              onSelectColor={(hex) => {
                lastHighlightColorRef.current = hex;
                setActiveColor(hex);
                setActiveTool('highlight');
                setHighlighterSettings((prev) =>
                  selectHighlighterColorIntoToolbar(prev, hex)
                );
                handlePatchNotebookTheme({
                  highlighterColor: hex,
                  ...(activeNotebookTheme.studio
                    ? {
                        studio: {
                          ...activeNotebookTheme.studio,
                          highlighter: {
                            ...activeNotebookTheme.studio.highlighter,
                            color: hex,
                          },
                        },
                      }
                    : {}),
                });
              }}
              onUpdateSettings={setHighlighterSettings}
              onClose={() => setHighlighterPaletteOpen(false)}
            />
          )}

          {/* Slim Contextual Options Bar (ONLY for drawing/shape/text/stamp/placement tools) */}
          {showDrawingOptionsStrip && activeTab && (
            <div className="h-8 px-3 bg-[#F8FAFC] dark:bg-[#111723] border-t border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3 text-xs overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-semibold capitalize text-[#141B29] dark:text-slate-200">
                  {activeTool}
                </span>

                {activeTool !== 'image' && activeTool !== 'signature' && (
                  <div className="flex items-center gap-1.5">
                    {SWATCH_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setActiveColor(hex)}
                        style={{backgroundColor: hex}}
                        className={`w-3.5 h-3.5 rounded-full cursor-pointer transition-transform ${
                          activeColor === hex
                            ? 'ring-2 ring-offset-1 ring-[#D93025] scale-110'
                            : ''
                        }`}
                        aria-label={`Select color ${hex}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={activeColor}
                      onChange={(e) => setActiveColor(e.target.value)}
                      className="w-4 h-4 rounded border border-[#E2E8F0] cursor-pointer ml-0.5"
                      aria-label="Custom color"
                    />
                  </div>
                )}

                {[
                  'line',
                  'arrow',
                  'rect',
                  'oval',
                  'triangle',
                  'diamond',
                  'callout',
                  'ink',
                  'underline',
                  'strikethrough',
                ].includes(activeTool) && (
                  <div className="flex items-center gap-1">
                    <span className="text-[#64748B] dark:text-slate-400">Width</span>
                    {[1.5, 2.5, 4].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setStrokeWidth(w)}
                        className={`px-1.5 py-0.5 rounded font-mono text-[11px] cursor-pointer ${
                          strokeWidth === w
                            ? 'bg-[#D93025] text-white'
                            : 'border border-[#E2E8F0] dark:border-[#243044]'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                )}

                {activeTool === 'text' && (
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-[#64748B] dark:text-slate-400">Size</span>
                    <select
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#0F141E] px-1.5 py-0.5 font-mono text-[11px]"
                    >
                      {[10, 12, 13, 16, 20, 26].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}pt
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {activeTool === 'stamp' && (
                  <div className="flex items-center gap-1">
                    {(
                      ['APPROVED', 'DRAFT', 'CONFIDENTIAL', 'REVIEWED'] as StampKind[]
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setActiveStamp(st)}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                          activeStamp === st
                            ? 'bg-[#D93025] text-white'
                            : 'border border-[#E2E8F0] dark:border-[#243044] text-[#475569] dark:text-slate-300'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                )}

                {(activeTool === 'image' || activeTool === 'signature') && (
                  <span className="text-[#64748B] dark:text-slate-400">
                    Click anywhere on a page to place
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTool('select');
                  setPendingImageDataUrl(null);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] px-2 py-0.5 text-[11px] font-medium hover:border-[#D93025] cursor-pointer whitespace-nowrap shrink-0"
              >
                <X className="w-3 h-3" />
                <span>Done</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* MAIN WORKSPACE CONTENT */}
      <main className="flex-1 min-h-0 min-w-0 w-full max-w-full flex flex-col relative overflow-hidden">
        {showStartScreen ? (
          <StartScreen
            hasOpenDocument={Boolean(activeTab)}
            activeDocumentName={activeTab?.name}
            recentDocs={recentDocs}
            vaultFiles={vaultLibraryFiles}
            vaultFolders={vaultLibraryFolders}
            onReopenRecent={(entry) => void handleReopenRecentDoc(entry)}
            onDeleteRecent={(hash) => void handleDeleteRecentDoc(hash)}
            onOpenVaultFile={(file) => {
              void openPdfBytesInTab(file.name, file.bytes, false, file.id);
              setRibbonTab('home');
            }}
            onCreateFolder={async (name, color, parentId) => {
              const created = await createFolder(name, color, parentId);
              await refreshVaultLibrary();
              notify('success', `Created folder "${created.name}"`);
              return created;
            }}
            onRenameFolder={async (id, name, color) => {
              await renameFolder(id, name, color);
              await refreshVaultLibrary();
              notify('success', `Renamed folder to "${name}"`);
            }}
            onDeleteFolder={async (id, name) => {
              await deleteFolder(id);
              await refreshVaultLibrary();
              notify(
                'info',
                `Deleted folder "${name}"`,
                'All PDFs moved safely to Not in a folder.'
              );
            }}
            onReorderFolders={async (orderedIds) => {
              await reorderFolders(orderedIds);
              await refreshVaultLibrary();
            }}
            onMoveVaultFiles={async (ids, folderId) => {
              const idSet = new Set(ids);
              setVaultLibraryFiles((prev) =>
                prev.map((f) => (idSet.has(f.id) ? {...f, folderId} : f))
              );
              const moved = await moveVaultFiles(ids, folderId);
              await refreshVaultLibrary();
              if (moved > 0) {
                const dest = folderId
                  ? vaultLibraryFolders.find((f) => f.id === folderId)?.name ?? 'folder'
                  : 'Not in a folder';
                notify('success', `Moved ${moved} file${moved === 1 ? '' : 's'} to ${dest}`);
              }
            }}
            onResumeDocument={() => setShowStartScreen(false)}
            onOpenFiles={() => openFileInputRef.current?.click()}
            onOpenNewNotebook={() => setNotebookModalMode('create')}
            onCreateBlank={() =>
              void handleCreateBlankPdf(preferences.defaultPageSize, 1)
            }
            onOpenSample={() => void handleOpenSamplePdf()}
            onOpenSampleForm={() => void handleOpenSampleFormPdf()}
            onOpenLibrary={() => setFilesDrawerOpen(true)}
            onOpenUserGuide={() => setUserGuideOpen(true)}
            onGoStudio={(studio) => selectStudio(studio)}
            notebooks={studyNotebooks}
            activeNotebookId={activeNotebookId}
            onOpenNotebook={(id) => {
              setActiveNotebookId(id);
              setNotesOpen(true);
            }}
            onCreateNotebook={(tpl) => {
              const created = handleCreateNotebook(tpl);
              setActiveNotebookId(created.id);
              setNotesOpen(true);
            }}
            onWorkbookFolderChanged={async () => {
              await refreshVaultLibrary();
              setRecentDocs(await listRecentDocuments());
            }}
            onDeleteNotebook={handleDeleteNotebook}
            onImportNotebooks={handleImportNotebooks}
            onNotify={notify}
          />
        ) : ribbonTab === 'images' ? (
          <ImagesPdfStudio
            subMode={imagesSubMode}
            activeTab={activeTab}
            defaultPageSize={preferences.defaultPageSize}
            defaultImageQuality={preferences.defaultImageQuality}
            onOpenNewPdfTab={async (name, bytes) => {
              await openPdfBytesInTab(name, bytes, true);
              logHistory('Images to PDF', 'Images', name, 0, bytes.byteLength);
              setRibbonTab('home');
            }}
            onNotify={notify}
          />
        ) : ribbonTab === 'ocr' ? (
          <OcrStudio
            activeTab={activeTab}
            queuedFromScanner={ocrQueuedImages}
            onClearScannerQueue={() => setOcrQueuedImages([])}
            selectedLanguageLabel={ocrHeaderLangLabel}
            onLanguageSelectionChange={setOcrHeaderLangLabel}
            onOpenPdfInNewTab={async (name, bytes) => {
              await openPdfBytesInTab(name, bytes, true);
              logHistory('Offline OCR → Searchable PDF', activeTab?.name ?? 'Images', name, activeTab?.bytes.byteLength ?? 0, bytes.byteLength);
              setRibbonTab('home');
            }}
            onExportNotebookPage={async (title, blocks) => {
              try {
                const {exportNoteBlocksStandalonePdf} = await import('./engines/noteBlocksPdfEngine');
                const pdfBytes = await exportNoteBlocksStandalonePdf({
                  title: `${title} (OCR Notes)`,
                  date: new Date().toLocaleDateString(),
                  blocks,
                  includeToc: blocks.filter((b) => b.type === 'h1' || b.type === 'h2').length >= 3,
                });
                await openPdfBytesInTab(`${title}-ocr-notes.pdf`, pdfBytes, true);
                setRibbonTab('home');
                notify('success', 'Created Notebook PDF from OCR', `${blocks.length} structured block(s).`);
              } catch (err) {
                notify('error', 'Notebook export failed', err instanceof Error ? err.message : String(err));
              }
            }}
            onSaveToWorkingCopy={async (text, blocks) => {
              if (!activeTab) {
                notify('info', 'No active PDF working copy', `Extracted ${blocks.length} block(s); open a PDF to attach to its working copy.`);
                return;
              }
              updateActiveTab({isDirty: true});
              const target = studyNotebooks[0];
              if (target) {
                const updated = {
                  ...target,
                  blocks: [...(target.blocks ?? []), ...blocks],
                  updatedAt: Date.now(),
                };
                const nextList = studyNotebooks.map((n) => (n.id === updated.id ? updated : n));
                void persistStudyNotebook(updated, nextList, saveStudyNoteToDb);
              } else {
                const {createNoteBlock} = await import('./engines/noteBlocksEngine');
                const {exportNoteBlocksStandalonePdf} = await import('./engines/noteBlocksPdfEngine');
                void createNoteBlock;
                void exportNoteBlocksStandalonePdf;
              }
              notify(
                'success',
                'Saved OCR results to working copy',
                `${blocks.length} block(s) · ${text.length} characters saved locally.`
              );
            }}
            onSaveToVault={async (name, bytes, source, operation, sourceName, sourceSize) => {
              await saveVaultFile({
                name,
                mimeType: 'application/pdf',
                extension: 'pdf',
                size: bytes.byteLength,
                folderId: null,
                isFavorite: false,
                bytes,
                source,
              });
              logHistory(operation, sourceName, name, sourceSize, bytes.byteLength);
              notify('success', 'Saved to File Library', name);
            }}
            onNotify={notify}
          />
        ) : ribbonTab === 'scan' ? (
          <DocumentScanner
            defaultPageSize={preferences.defaultPageSize}
            onOpenPdfInNewTab={async (name, bytes) => {
              await openPdfBytesInTab(name, bytes, true);
              logHistory('Document Scan → PDF', 'Scanned Pages', name, 0, bytes.byteLength);
              setRibbonTab('home');
            }}
            onSaveToVault={async (name, bytes, source, operation, sourceName, sourceSize) => {
              await saveVaultFile({
                name,
                mimeType: 'application/pdf',
                extension: 'pdf',
                size: bytes.byteLength,
                folderId: null,
                isFavorite: false,
                bytes,
                source,
              });
              logHistory(operation, sourceName, name, sourceSize, bytes.byteLength);
              notify('success', 'Saved scan to File Library', name);
            }}
            onSendToOcr={(images) => {
              setOcrQueuedImages(images);
              setRibbonTab('ocr');
              notify('info', `Sent ${images.length} scanned page(s) to Offline OCR`);
            }}
            onNotify={notify}
          />
        ) : ribbonTab === 'protect' ? (
          <ProtectStudio
            subMode={protectSubMode}
            activeTab={activeTab}
            onOpenPdfInNewTab={async (name, bytes) => {
              await openPdfBytesInTab(name, bytes, true);
              logHistory(`Protect (${protectSubMode})`, activeTab?.name ?? 'PDF', name, activeTab?.bytes.byteLength ?? 0, bytes.byteLength);
              setRibbonTab('home');
            }}
            onSaveToVault={async (name, bytes, source, operation, sourceName, sourceSize) => {
              await saveVaultFile({
                name,
                mimeType: 'application/pdf',
                extension: 'pdf',
                size: bytes.byteLength,
                folderId: null,
                isFavorite: false,
                bytes,
                source,
              });
              logHistory(operation, sourceName, name, sourceSize, bytes.byteLength);
              notify('success', 'Saved to File Library', name);
            }}
            onNotify={notify}
          />
        ) : ribbonTab === 'tools' ? (
          <ToolsStudio
            subMode={toolsSubMode}
            activeTab={activeTab}
            allTabs={tabs}
            onOpenPdfInNewTab={async (name, bytes) => {
              await openPdfBytesInTab(name, bytes, true);
              logHistory(`Tools (${toolsSubMode})`, activeTab?.name ?? 'PDF', name, activeTab?.bytes.byteLength ?? 0, bytes.byteLength);
              setRibbonTab('home');
            }}
            onSaveToVault={async (name, bytes, source, operation, sourceName, sourceSize) => {
              await saveVaultFile({
                name,
                mimeType: 'application/pdf',
                extension: 'pdf',
                size: bytes.byteLength,
                folderId: null,
                isFavorite: false,
                bytes,
                source,
              });
              logHistory(operation, sourceName, name, sourceSize, bytes.byteLength);
              notify('success', 'Saved to File Library', name);
            }}
            onNotify={notify}
          />
        ) : ribbonTab === 'convert' ? (
          <ConvertStudio
            subMode={convertSubMode}
            activeTab={activeTab}
            defaultPageSize={preferences.defaultPageSize}
            onOpenPdfInNewTab={async (name, bytes) => {
              await openPdfBytesInTab(name, bytes, true);
              logHistory('Office/Doc → PDF', 'Document', name, 0, bytes.byteLength);
              setRibbonTab('home');
            }}
            onSaveToVault={async (name, bytes, source, operation, sourceName, sourceSize) => {
              await saveVaultFile({
                name,
                mimeType: 'application/pdf',
                extension: 'pdf',
                size: bytes.byteLength,
                folderId: null,
                isFavorite: false,
                bytes,
                source,
              });
              logHistory(operation, sourceName, name, sourceSize, bytes.byteLength);
              notify('success', 'Saved converted PDF to File Library', name);
            }}
            onNotify={notify}
          />
        ) : !activeTab ? (
          <StartScreen
            hasOpenDocument={false}
            recentDocs={recentDocs}
            vaultFiles={vaultLibraryFiles}
            vaultFolders={vaultLibraryFolders}
            onReopenRecent={(entry) => void handleReopenRecentDoc(entry)}
            onDeleteRecent={(hash) => void handleDeleteRecentDoc(hash)}
            onOpenVaultFile={(file) => {
              void openPdfBytesInTab(file.name, file.bytes, false, file.id);
              setRibbonTab('home');
            }}
            onCreateFolder={async (name, color, parentId) => {
              const created = await createFolder(name, color, parentId);
              await refreshVaultLibrary();
              notify('success', `Created folder "${created.name}"`);
              return created;
            }}
            onRenameFolder={async (id, name, color) => {
              await renameFolder(id, name, color);
              await refreshVaultLibrary();
              notify('success', `Renamed folder to "${name}"`);
            }}
            onDeleteFolder={async (id, name) => {
              await deleteFolder(id);
              await refreshVaultLibrary();
              notify(
                'info',
                `Deleted folder "${name}"`,
                'All PDFs moved safely to Not in a folder.'
              );
            }}
            onReorderFolders={async (orderedIds) => {
              await reorderFolders(orderedIds);
              await refreshVaultLibrary();
            }}
            onMoveVaultFiles={async (ids, folderId) => {
              const idSet = new Set(ids);
              setVaultLibraryFiles((prev) =>
                prev.map((f) => (idSet.has(f.id) ? {...f, folderId} : f))
              );
              const moved = await moveVaultFiles(ids, folderId);
              await refreshVaultLibrary();
              if (moved > 0) {
                const dest = folderId
                  ? vaultLibraryFolders.find((f) => f.id === folderId)?.name ?? 'folder'
                  : 'Not in a folder';
                notify('success', `Moved ${moved} file${moved === 1 ? '' : 's'} to ${dest}`);
              }
            }}
            onResumeDocument={() => setShowStartScreen(false)}
            onOpenFiles={() => openFileInputRef.current?.click()}
            onOpenNewNotebook={() => setNotebookModalMode('create')}
            onCreateBlank={() =>
              void handleCreateBlankPdf(preferences.defaultPageSize, 1)
            }
            onOpenSample={() => void handleOpenSamplePdf()}
            onOpenSampleForm={() => void handleOpenSampleFormPdf()}
            onOpenLibrary={() => setFilesDrawerOpen(true)}
            onGoStudio={(studio) => selectStudio(studio)}
            notebooks={studyNotebooks}
            activeNotebookId={activeNotebookId}
            onOpenNotebook={(id) => {
              setActiveNotebookId(id);
              setNotesOpen(true);
            }}
            onCreateNotebook={(tpl) => {
              const created = handleCreateNotebook(tpl);
              setActiveNotebookId(created.id);
              setNotesOpen(true);
            }}
            onDeleteNotebook={handleDeleteNotebook}
            onImportNotebooks={handleImportNotebooks}
            onNotify={notify}
          />
        ) : isReaderRibbon && readerDisplayTab ? (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden relative">
            {snipModeActive && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-xl bg-[#141C2B]/95 text-white px-3.5 py-2 text-xs shadow-xl flex items-center gap-3">
                <span>Drag a box on any PDF page to snip a diagram</span>
                <button
                  type="button"
                  onClick={() => setSnipModeActive(false)}
                  className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[11px] font-medium cursor-pointer"
                >
                  Cancel (Esc)
                </button>
              </div>
            )}
            {isCopyLocked && !isViewingOriginal && (
              <div className="h-8 px-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200 shrink-0">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Copy is locked (read-only)</span>
                </span>
                <button
                  type="button"
                  onClick={() => updateActiveTab({lockedCopy: false})}
                  className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Unlock
                </button>
              </div>
            )}
            <PdfReader
              tab={readerDisplayTab}
            leftPanel={leftPanel}
            onChangeLeftPanel={setLeftPanel}
            searchOpen={searchOpen}
            onCloseSearch={() => setSearchOpen(false)}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            focusMode={focusMode}
            onExitFocusMode={() => setFocusMode(false)}
            onUpdateTab={updateActiveTab}
            onToggleBookmark={toggleBookmark}
            activeTool={isReadOnlyCanvas ? 'select' : activeTool}
            activeColor={activeColor}
            strokeWidth={strokeWidth}
            fontSize={fontSize}
            activeStamp={activeStamp}
            pendingImageDataUrl={isReadOnlyCanvas ? null : pendingImageDataUrl}
            pendingImageAspect={pendingImageAspect}
            onAddAnnotation={handleAddAnnotation}
            onUpdateAnnotation={handleUpdateAnnotation}
            onDeleteAnnotation={handleDeleteAnnotation}
            onDeleteAnnotations={handleDeleteAnnotations}
            onConsumePendingPlacement={() => {
              setPendingImageDataUrl(null);
              setActiveTool('select');
            }}
            savedSignatures={savedSignatures}
            onOpenSignatureModal={() => setEditModal('signature')}
            onPickSignatureToPlace={(sig) => {
              setPendingImageDataUrl(sig.dataUrl);
              setPendingImageAspect(3.0);
              setActiveTool('signature');
              notify('info', `Click on a page to place "${sig.label}"`);
            }}
            onDeleteSavedSignature={async (id) => {
              await deleteSignature(id);
              setSavedSignatures((prev) => prev.filter((s) => s.id !== id));
            }}
            onGoToOcr={() => {
              setActiveTool('select');
              selectStudio('ocr');
            }}
            onSelectTool={(tool) => setActiveTool(tool)}
            notebookMode={preferences.notebookMode}
            notebookPaper={activeNotebookTheme.paperStyle}
            notebookLineHeight={activeNotebookTheme.lineHeight}
            docKey={activeDocKey}
            notebookTheme={activeNotebookTheme}
            notebookApplyScope={notebookApplyScope}
            hasFileNotebookOverride={hasFileNotebookOverride}
            notebookPresets={notebookPresets}
            onChangeNotebookScope={handleChangeNotebookScope}
            onPatchNotebookTheme={handlePatchNotebookTheme}
            onSaveNotebookPreset={handleSaveNotebookPreset}
            onApplyNotebookPreset={handleApplyNotebookPreset}
            onDeleteNotebookPreset={handleDeleteNotebookPreset}
            onResetNotebookTheme={handleResetNotebookTheme}
            onToggleNotebookMode={handleToggleNotebookMode}
            onChangeNotebookPaper={handleChangeNotebookPaper}
            onChangeNotebookLineHeight={handleChangeNotebookLineHeight}
            onAddSelectionToNotes={handleAddSelectionToNotes}
            onMakeSelectionQuestion={handleMakeSelectionQuestion}
            onLassoOcrToNote={handleAddSelectionToNotes}
            onOpenRegisterDesigner={() => setRegisterDesignerOpen(true)}
            stylusActive={isViewingOriginal ? false : stylusActive}
            stylusSettings={stylusSettings}
            stylusStrokes={
              isViewingOriginal ? EMPTY_STYLUS_STROKES : stylusHistory.strokes
            }
            canUndoStylus={stylusHistory.undoStack.length > 0}
            canRedoStylus={stylusHistory.redoStack.length > 0}
            onSetStylusActive={(next) => {
              if (isViewingOriginal && next) {
                notify('info', 'Viewing read-only Original', 'Switch to "My copy" to draw.');
                return;
              }
              if (next) {
                setLaserActive(false);
                setOcclusionMode('off');
              }
              setStylusActive(next);
            }}
            onPatchStylusSettings={handlePatchStylusSettings}
            onPenDetected={handlePenDetected}
            onActivateTextTool={handleActivateTextTool}
            handwritingSettings={handwritingSettings}
            onUpdateHandwritingSettings={handleUpdateHandwritingSettings}
            onOpenWriteBox={() => setWriteBoxOpen(true)}
            onOpenHandwritingSettings={handleOpenHandwritingSettings}
            activeHwEngineLabel={activeHwEngineLabel}
            hasStrongHwEngine={hasStrongHwEngine}
            hwStatusNote={hwStatusNote}
            hwWriteTooLarge={hwWriteTooLarge}
            hwRecognizing={hwRecognizing}
            quietInkMarkers={quietInkMarkers}
            onQuietMarkerAction={handleQuietMarkerAction}
            onInkSizeHint={(tooLarge) => setHwWriteTooLarge(tooLarge)}
            onConvertStrokesToText={(p) => void handleConvertStrokesToText(p)}
            onCommitStylusStrokes={handleCommitStylusStrokes}
            onPreviewStylusStrokes={handlePreviewStylusStrokes}
            onUndoStylus={handleUndoStylus}
            onRedoStylus={handleRedoStylus}
            onInsertBlankPageAfterCurrent={() => setNotebookModalMode('append')}
            onScrollPositionChange={handleReaderScrollPositionChange}
            getLiveScrollPositionRef={getLiveScrollPositionRef}
            notebookStateRevision={notebookStateRev}
            onNotebookDocStateChange={(next) => {
              notebookDocStateRef.current = next;
              setNotebookEditSaveTick((t) => t + 1);
            }}
            exportNotebookPdfRef={exportNotebookPdfRef}
            getReflowPageDataRef={getReflowPageDataRef}
            getPagePlainTextRef={getPagePlainTextRef}
            occlusionMode={isViewingOriginal && occlusionMode === 'draw' ? 'off' : occlusionMode}
            occlusionColor={occlusionColor}
            occlusionMasks={studyState.occlusionMasks}
            studyReviews={studyState.reviews}
            onAddOcclusionMask={handleAddOcclusionMask}
            onUpdateOcclusionMask={handleUpdateOcclusionMask}
            onDeleteOcclusionMask={handleDeleteOcclusionMask}
            onGradeOcclusionMask={(id, result) =>
              handleGradeStudyCard(id, 'occlusion', result)
            }
            laserActive={laserActive}
            laserSettings={laserSettings}
            onPatchLaserSettings={handlePatchLaserSettings}
            onResetLaserSettings={handleResetLaserSettings}
            onCloseLaser={() => {
              setLaserActive(false);
              setStylusSettings((s) => {
                if (s.tool !== 'laser') return s;
                const updated: StylusSettings = {...s, tool: 'pen'};
                saveStylusSettings(updated);
                return updated;
              });
            }}
            onToggleLaser={handleToggleLaser}
            snipModeActive={isReadOnlyCanvas ? false : snipModeActive}
            onCaptureSnip={handleCaptureSnip}
            readOnlyOriginal={isReadOnlyCanvas}
            showRuler={Boolean(preferences.showRuler)}
            showGridlines={Boolean(preferences.showGridlines)}
            selectedImageId={selectedImageId}
            onSelectImageAnnotation={setSelectedImageId}
            onEditChartAnnotation={(ann) =>
              setChartModalState({
                open: true,
                editingAnnotationId: ann.id,
                initialChart: ann.chartData ?? null,
              })
            }
            onEditDiagramAnnotation={(ann) =>
              setDiagramModalState({
                open: true,
                editingAnnotationId: ann.id,
                initialDiagram: ann.diagramData ?? null,
              })
            }
            onCreateChartFromTable={handleCreateChartFromTable}
            onCreateDiagramFromTable={handleCreateDiagramFromTable}
            onEditNotebookChart={(pNum, chart) =>
              setChartModalState({
                open: true,
                editingNotebookPage: pNum,
                initialChart: chart,
              })
            }
            onEditNotebookDiagram={(pNum, diagram) =>
              setDiagramModalState({
                open: true,
                editingNotebookPage: pNum,
                initialDiagram: diagram,
              })
            }
            onDropOrPasteImage={handleDropOrPasteImage}
            onPrimaryScrollRatio={
              splitScreenOpen && syncSplitScroll
                ? (ratio) => setPrimaryScrollRatio(ratio)
                : undefined
            }
            externalSyncScrollRatio={
              splitScreenOpen && syncSplitScroll ? externalSyncScrollRatio : null
            }
            templateInstances={isViewingOriginal ? EMPTY_TEMPLATE_INSTANCES : docTemplateInstances}
            defaultWritingFont={preferences.defaultWritingFont}
            onSetDefaultFont={(fontFamily, fontSizePx) => {
              setPreferences((prev) => ({
                ...prev,
                defaultWritingFont: fontFamily,
                defaultFontSizePx: fontSizePx,
              }));
              handlePatchTextEditFormat({fontFamily, fontSize: fontSizePx});
              notify('success', `Default font set to ${resolveFontSpec(fontFamily).shortLabel} (${fontSizePx}px)`);
            }}
            customTemplates={customTemplates}
            templateSpellcheck={Boolean(preferences.templateSpellcheck)}
            onSaveTemplateInstance={handleSaveTemplateInstance}
            onDismissTemplateOverlay={handleDismissTemplateOverlay}
            onRemoveTemplateFromPage={
              isViewingOriginal ? undefined : handleRemoveTemplateFromPage
            }
            performanceMode={Boolean(preferences.performanceMode)}
            selectionMode={preferences.selectionMode ?? 'auto'}
            stickyStartCollapsed={preferences.stickyStartCollapsed ?? true}
            stickyShowConnectors={preferences.stickyShowConnectors ?? true}
            stickyAllowShadowTilt={preferences.stickyAllowShadowTilt ?? true}
            highlightOpacity={intensityToOpacity(highlighterSettings.intensity)}
            experimentalOriginalPushDown={Boolean(
              preferences.experimentalOriginalPushDown
            )}
            pageReflowShifts={
              isViewingOriginal ? undefined : activeTab.pageReflowShifts
            }
            onPageReflowShiftsChange={
              isViewingOriginal ? undefined : handlePageReflowShiftsChange
            }
            onRepairPageLayout={
              isViewingOriginal ? undefined : handleRepairPageLayout
            }
            rerenderAllPagesRef={rerenderAllPagesRef}
            reloadDocumentRef={reloadDocumentRef}
            onUpsertBookmark={handleUpsertBookmark}
            onRemoveBookmark={handleRemoveBookmark}
            readAloudOpen={readAloudOpen}
            onOpenReadAloud={() => setReadAloudOpen(true)}
            onCloseReadAloud={() => setReadAloudOpen(false)}
            focusToolsOpen={focusToolsOpen}
            onCloseFocusTools={() => setFocusToolsOpen(false)}
            focusToolsSettings={focusToolsSettings}
            onUpdateFocusToolsSettings={setFocusToolsSettings}
            sprintActive={sprintState.active}
            revisionMemoryOpen={revisionMemoryOpen}
            onCloseRevisionMemory={() => setRevisionMemoryOpen(false)}
            revisionStore={revisionStore}
            onUpdateRevisionStore={setRevisionStore}
            notePowerOpen={notePowerOpen}
            onCloseNotePower={() => setNotePowerOpen(false)}
            notePowerStore={notePowerStore}
            onUpdateNotePowerStore={setNotePowerStore}
            readingAidsOpen={readingAidsOpen}
            onCloseReadingAids={() => setReadingAidsOpen(false)}
            readingAidsStore={readingAidsStore}
            onUpdateReadingAidsStore={setReadingAidsStore}
            dictInitialQuery={dictQuery}
            openDocNames={tabs.map((t) => t.name)}
            onDefineWordText={(selectedText, avoidRect) =>
              openDictionaryPopup(selectedText, avoidRect, 'lookup')
            }
            onOpenDictionary={(q, tab) =>
              openDictionaryPopup(q ?? '', undefined, tab ?? 'lookup')
            }
            openDictionaryOnDoubleClick={Boolean(
              preferences.openDictionaryOnDoubleClick
            )}
            showMeaningInSelectionPopup={
              preferences.showMeaningInSelectionPopup !== false
            }
            historyEntries={sessionHistoryEntries}
            textEditHistory={textEditHistory}
            canUndo={activeTab.undoStack.length > 0}
            onUndo={handleUndo}
            onDeleteStylusStroke={(strokeId) => {
              setStylusHistory((prev) => {
                const nextStrokes = prev.strokes.filter((s) => s.id !== strokeId);
                if (activeTab) {
                  saveDocumentStylusStrokes(
                    docPositionKey(activeTab.name, activeTab.bytes.byteLength),
                    nextStrokes
                  );
                }
                return {
                  strokes: nextStrokes,
                  undoStack: [...prev.undoStack.slice(-24), prev.strokes],
                  redoStack: [],
                };
              });
            }}
            selectedTextAnnotationId={selectedTextAnnId}
            onSelectTextAnnotation={setSelectedTextAnnId}
            textEditFormat={textEditFormat}
            formatPainterStyle={formatPainterStyle}
            onApplyFormatPainter={handleApplyFormatPainter}
            onGroupedLinesReady={handleGroupedLinesReady}
            onRecordTextEditHistory={recordTextEditHistory}
            floatingTextBar={
              !focusMode &&
              !isReadOnlyCanvas &&
              !stylusActive &&
              !laserActive &&
              (activeTool === 'text' || selectedTextAnnotation !== null) ? (
                <TextEditStudioBar
                  notebookMode={preferences.notebookMode}
                  format={textEditFormat}
                  hasSelectedBox={selectedTextAnnotation !== null}
                  canResetLine={selectedTextAnnotation?.tool === 'textEdit'}
                  canUndo={activeTab.undoStack.length > 0}
                  canRedo={activeTab.redoStack.length > 0}
                  formatPainterActive={formatPainterStyle !== null}
                  editHistory={textEditHistory}
                  notebookTheme={activeNotebookTheme}
                  activeTemplateId={
                    docTemplateInstances.find((t) => {
                      const curId = activeTab.pageIds?.[activeTab.currentPage - 1];
                      return (
                        (curId && t.pageId
                          ? t.pageId === curId
                          : t.pageNumber === activeTab.currentPage) &&
                        t.placement !== 'studio'
                      );
                    })?.templateId ??
                    (activeNotebookTheme.paperStyle === 'cornell'
                      ? 'cornell'
                      : 'notebook')
                  }
                  defaultWritingFont={preferences.defaultWritingFont}
                  onPatchNotebookTheme={handlePatchNotebookTheme}
                  onPatchFormat={handlePatchTextEditFormat}
                  onChangeCase={handleChangeSelectedTextCase}
                  onToggleBullets={handleToggleSelectedBullets}
                  onToggleNumbering={handleToggleSelectedNumbering}
                  onToggleFormatPainter={handleToggleFormatPainter}
                  onAddTextAnywhere={handleAddTextAnywhere}
                  onFindAndReplace={handleFindAndReplaceText}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onResetSelectedLine={handleResetSelectedTextLine}
                  onResetCurrentPage={handleResetCurrentPageTextEdits}
                  onClose={() => {
                    setActiveTool('select');
                    setSelectedTextAnnId(null);
                    setFormatPainterStyle(null);
                  }}
                />
              ) : null
            }
            readingWidth={preferences.readingWidth}
            pinchZoomTarget={preferences.pinchZoomTarget}
            autosaveStatus={autosaveStatus}
            onRetryAutosave={() => flushAutosaveRef.current?.()}
            rightPanel={
              !focusMode && notesOpen ? (
                <StudyNotesPanel
                  open={notesOpen}
                  onClose={() => setNotesOpen(false)}
                  notebooks={studyNotebooks}
                  activeNotebook={activeNotebook}
                  vaultFolders={vaultLibraryFolders}
                  onFoldersChanged={refreshVaultLibrary}
                  currentPage={activeTab.currentPage}
                  numPages={activeTab.numPages}
                  notebookMode={preferences.notebookMode}
                  notebookPaper={activeNotebookTheme.paperStyle}
                  notebookLineHeight={activeNotebookTheme.lineHeight}
                  saveStatus={notesSaveStatus}
                  onSelectNotebook={setActiveNotebookId}
                  onCreateNotebook={handleCreateNotebook}
                  onUpdateNotebook={handleUpdateNotebook}
                  onDeleteNotebook={handleDeleteNotebook}
                  onRestoreBackup={handleRestoreNotesBackup}
                  onImportNotebooks={handleImportNotebooks}
                  onJumpToPage={(pageNumber) => {
                    updateActiveTab({
                      currentPage: Math.max(
                        1,
                        Math.min(activeTab.numPages, pageNumber)
                      ),
                    });
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      setNotesOpen(false);
                    }
                  }}
                  onOpenExportedPdfTab={async (bytes, fileName) => {
                    await openPdfBytesInTab(fileName, bytes, false, undefined, {
                      isNotebookPdf: true,
                      initialPage: 1,
                    });
                    setRibbonTab('home');
                  }}
                  pdfAnnotations={activeTab.annotations}
                  pdfBacklinkSources={pdfBacklinkSources}
                  onOpenNoteLink={handleOpenNoteLink}
                  onOpenPdfLink={handleOpenPdfLink}
                  onOpenRevisionSlides={(nb) => setRevisionSlidesNotebook(nb)}
                  onCreateNotebookWithBlocks={handleCreateNotebookWithBlocks}
                  onDefineWordText={(selectedText, avoidRect) =>
                    openDictionaryPopup(selectedText, avoidRect, 'lookup')
                  }
                  openDictionaryOnDoubleClick={Boolean(
                    preferences.openDictionaryOnDoubleClick
                  )}
                  onNotify={notify}
                />
              ) : !focusMode && studyModeOpen ? (
                <StudyModePanel
                  open={studyModeOpen}
                  onClose={() => setStudyModeOpen(false)}
                  currentPage={activeTab.currentPage}
                  numPages={activeTab.numPages}
                  notebookLineHeight={activeNotebookTheme.lineHeight}
                  studyState={studyState}
                  sprint={sprintState}
                  annotations={activeTab.annotations}
                  occlusionMode={occlusionMode}
                  occlusionColor={occlusionColor}
                  unlockedGatekeepers={unlockedGatekeepers}
                  readOnlyOriginal={isViewingOriginal}
                  onPatchStudyState={patchStudyState}
                  onStartSprint={handleStartSprint}
                  onTogglePauseSprint={() =>
                    setSprintState((prev) => ({...prev, paused: !prev.paused}))
                  }
                  onStopSprint={handleStopSprint}
                  onGradeCard={handleGradeStudyCard}
                  onChangeOcclusionMode={(nextMode) => {
                    if (nextMode !== 'off') {
                      setStylusActive(false);
                      setLaserActive(false);
                      if (preferences.notebookMode) {
                        handleToggleNotebookMode();
                        notify(
                          'info',
                          'Switched to Original PDF view',
                          'Image occlusion masks sit directly over original PDF diagrams.'
                        );
                      }
                    }
                    setOcclusionMode(nextMode);
                  }}
                  onChangeOcclusionColor={setOcclusionColor}
                  onDeleteOcclusionMask={handleDeleteOcclusionMask}
                  onJumpToPage={(pageNumber) => {
                    updateActiveTab({
                      currentPage: Math.max(
                        1,
                        Math.min(activeTab.numPages, pageNumber)
                      ),
                    });
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      setStudyModeOpen(false);
                    }
                  }}
                  onLoadCurrentPageText={async (pNum) => {
                    if (getPagePlainTextRef.current) {
                      return getPagePlainTextRef.current(pNum);
                    }
                    return '';
                  }}
                />
              ) : (
                <StickersDrawer
                  open={!focusMode && stickersDrawerOpen}
                  onClose={() => setStickersDrawerOpen(false)}
                  onPlaceAsset={handlePlaceStickerAsset}
                  onNotify={notify}
                  hubTabBar={
                    <AssetsHubTabs
                      activeTab={activeAssetsHubTab}
                      onSelectTab={handleSwitchAssetsHubTab}
                      vaultCount={BUILTIN_VAULT_ASSETS.length}
                    />
                  }
                />
              )
            }
            includeExportAttribution={Boolean(preferences.includeExportAttribution)}
            onNotify={notify}
          />
            {!focusMode && splitScreenOpen && (
              <SplitScreenPane
                source={splitSource}
                openTabs={tabs}
                vaultFiles={vaultFilesForSplit}
                syncScroll={syncSplitScroll}
                onToggleSyncScroll={() => setSyncSplitScroll((v) => !v)}
                primaryPageNumber={activeTab.currentPage}
                primaryScrollRatio={primaryScrollRatio}
                onSecondaryScrollRatio={(ratio, pNum) => {
                  setExternalSyncScrollRatio(ratio);
                  if (pNum !== activeTab.currentPage && pNum >= 1 && pNum <= activeTab.numPages) {
                    updateActiveTab({currentPage: pNum});
                  }
                }}
                onSelectSource={setSplitSource}
                onClose={() => setSplitScreenOpen(false)}
                pinchZoomTarget={preferences.pinchZoomTarget}
              />
            )}
          </div>
        ) : (
          <PageOrganizer
            tab={activeTab}
            allTabs={tabs}
            selectedPages={selectedPages}
            onChangeSelectedPages={setSelectedPages}
            onReplaceTabBytes={(b, n, title, structuralOp) =>
              replaceActiveTabBytes(b, n, title, false, structuralOp)
            }
            onOpenNewTab={(name, bytes) => openPdfBytesInTab(name, bytes, true)}
            onJumpToReaderPage={(p) => {
              updateActiveTab({currentPage: p});
              selectStudio('home');
            }}
            onNotify={notify}
            activeModal={organizerModal}
            onCloseModal={() => setOrganizerModal('none')}
            onResizeSelected={handleResizeSelected}
          />
        )}

        {/* Drag-and-Drop PDF Overlay */}
        {dragHover && (
          <div className="absolute inset-0 z-40 bg-[#141C2B]/75 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
            <div className="rounded-xl border-2 border-dashed border-white/75 bg-[#141C2B] px-10 py-8 text-center text-white shadow-2xl">
              <FolderOpen className="w-9 h-9 mx-auto mb-2 text-[#EF4444]" />
              <p
                className="text-base font-semibold"
                style={{fontFamily: 'var(--font-display)'}}
              >
                Drop PDF files to open locally
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Processed strictly in your browser — nothing is uploaded
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Thumb-Zone Bottom Toolbar (< 768px, hidden in Focus Mode) */}
      {!focusMode && (
        <MobileBottomBar
          activeTab={activeTab}
          ribbonTab={ribbonTab}
          activeTool={activeTool}
          activeColor={activeColor}
          notebookMode={preferences.notebookMode}
          notebookPaper={activeNotebookTheme.paperStyle}
          notebookLineHeight={activeNotebookTheme.lineHeight}
          notesOpen={notesOpen}
          onToggleNotebookMode={handleToggleNotebookMode}
          onChangeNotebookPaper={handleChangeNotebookPaper}
          onChangeNotebookLineHeight={handleChangeNotebookLineHeight}
          onToggleNotes={handleToggleNotes}
          onOpenFilesDrawer={() => setFilesDrawerOpen(true)}
          onSelectTool={pickTool}
          onChangeColor={setActiveColor}
          onSelectStudio={selectStudio}
          onOpenLeftPanel={setLeftPanel}
          onUpdateTab={updateActiveTab}
          onOpenFind={() => setSearchOpen(true)}
          onOpenDictionary={handleToolbarOpenDictionary}
          onToggleFocusMode={() => setFocusMode((v) => !v)}
          onDownloadPdf={() => void handleDownloadActivePdf()}
          onApplyAnnotations={() => void handleApplyAnnotationsToPdf()}
          onOpenEditModal={(modal) => setEditModal(modal)}
          stylusActive={stylusActive}
          lassoActive={stylusActive && stylusSettings.tool === 'lasso'}
          pendingStylusCount={pendingPdfStylusCount}
          studyModeActive={studyModeOpen || sprintState.active}
          laserActive={laserActive}
          templateModalOpen={templateModalOpen}
          isDark={preferences.theme === 'dark'}
          canUndo={Boolean(activeTab && activeTab.undoStack.length > 0)}
          onUndo={handleUndo}
          onOpenFontPicker={() => {
            recomputeFontPickerPos(null);
            setFontPickerOpen(true);
          }}
          onOpenStylus={() => {
            setLaserActive(false);
            setActiveTool('select');
            setStylusActive(true);
          }}
          onToggleLasso={handleToggleLasso}
          onOpenInkToText={() => {
            setLaserActive(false);
            setActiveTool('select');
            setStylusActive(true);
            handleUpdateHandwritingSettings({enabled: true});
          }}
          onOpenWriteBox={() => setWriteBoxOpen(true)}
          onOpenTemplates={() => setTemplateModalOpen(true)}
          onOpenStudyMode={handleToggleStudyMode}
          onToggleLaser={handleToggleLaser}
          onOpenExamTools={() => setExamModalTab('cheatsheet')}
          onOpenToolFinder={() => setToolFinderOpen(true)}
          onOpenStudyPacks={() =>
            setStudyPackModalTab(activeTab ? 'export' : 'import')
          }
          onToggleTheme={toggleThemeQuick}
        />
      )}

      {/* Edit & Fill/Sign Modals */}
      {activeTab && editModal === 'watermark' && (
        <WatermarkModal
          tab={activeTab}
          onClose={() => setEditModal('none')}
          onApplyBytes={(bytes, summary) =>
            replaceActiveTabBytes(bytes, activeTab.numPages, summary)
          }
          onNotify={notify}
        />
      )}
      {activeTab && editModal === 'pagenumbers' && (
        <PageNumbersModal
          tab={activeTab}
          onClose={() => setEditModal('none')}
          onApplyBytes={(bytes, summary) =>
            replaceActiveTabBytes(bytes, activeTab.numPages, summary)
          }
          onNotify={notify}
        />
      )}
      {activeTab && editModal === 'headerfooter' && (
        <HeaderFooterModal
          tab={activeTab}
          onClose={() => setEditModal('none')}
          onApplyBytes={(bytes, summary) =>
            replaceActiveTabBytes(bytes, activeTab.numPages, summary)
          }
          onNotify={notify}
        />
      )}
      {editModal === 'signature' && (
        <SignatureModal
          onClose={() => setEditModal('none')}
          onSaveAndUse={async (label, dataUrl, aspect) => {
            const saved = await saveSignature(label, dataUrl);
            setSavedSignatures((prev) => [saved, ...prev]);
            setPendingImageDataUrl(dataUrl);
            setPendingImageAspect(aspect);
            setActiveTool('signature');
            notify('info', 'Signature saved locally. Click anywhere on the page to place.');
          }}
        />
      )}
      {activeTab && editModal === 'forms' && (
        <FormFillerModal
          tab={activeTab}
          onClose={() => setEditModal('none')}
          onApplyBytes={(bytes, summary) =>
            replaceActiveTabBytes(bytes, activeTab.numPages, summary)
          }
          onOpenNewTab={(name, bytes) => openPdfBytesInTab(name, bytes, false)}
          onNotify={notify}
        />
      )}

      {/* Step 3: Study Mode Sprint Ink Bar, Doubt Parking Popover (D), & Gatekeeper Modal */}
      {activeTab && sprintState.active && (
        <SprintInkBar
          sprint={sprintState}
          breakCue={activeBreakCue}
          totalCues={breakCornellCues.length}
          doubts={studyState.doubts}
          onTogglePause={() =>
            setSprintState((prev) => ({...prev, paused: !prev.paused}))
          }
          onStopSprint={handleStopSprint}
          onSkipToBreak={handleSkipToBreak}
          onStartNextSprint={handleStartSprint}
          onNextCue={() => setBreakCueIndex((i) => i + 1)}
          onOpenDoubtPopover={() => setDoubtPopoverOpen(true)}
          onJumpToPage={(pageNumber) =>
            updateActiveTab({
              currentPage: Math.max(1, Math.min(activeTab.numPages, pageNumber)),
            })
          }
          onToggleResolveDoubt={(id) =>
            patchStudyState((prev) => ({
              ...prev,
              doubts: prev.doubts.map((d) =>
                d.id === id ? {...d, resolved: !d.resolved} : d
              ),
            }))
          }
          onDeleteDoubt={(id) =>
            patchStudyState((prev) => ({
              ...prev,
              doubts: prev.doubts.filter((d) => d.id !== id),
            }))
          }
        />
      )}

      {activeTab && doubtPopoverOpen && (
        <DoubtParkingPopover
          open={doubtPopoverOpen}
          currentPage={activeTab.currentPage}
          openDoubtCount={studyState.doubts.filter((d) => !d.resolved).length}
          onSaveDoubt={handleParkDoubt}
          onClose={() => setDoubtPopoverOpen(false)}
        />
      )}

      {activeTab && pendingGatekeeper && (
        <GatekeeperModal
          rule={pendingGatekeeper.rule}
          targetPage={pendingGatekeeper.targetPage}
          pageHighlights={activeTab.annotations.filter(
            (a) =>
              a.pageNumber === pendingGatekeeper.rule.pageNumber &&
              a.tool === 'highlight' &&
              Boolean(a.selectedText?.trim())
          )}
          onUnlock={() => {
            const {rule, targetPage} = pendingGatekeeper;
            const nextUnlocked = new Set(unlockedGatekeepersRef.current);
            nextUnlocked.add(rule.pageNumber);
            unlockedGatekeepersRef.current = nextUnlocked;
            setUnlockedGatekeepers(nextUnlocked);
            pendingGatekeeperRef.current = null;
            setPendingGatekeeper(null);
            updateActiveTab({currentPage: targetPage});
          }}
          onSkip={() => {
            const {rule, targetPage} = pendingGatekeeper;
            const nextUnlocked = new Set(unlockedGatekeepersRef.current);
            nextUnlocked.add(rule.pageNumber);
            unlockedGatekeepersRef.current = nextUnlocked;
            setUnlockedGatekeepers(nextUnlocked);
            pendingGatekeeperRef.current = null;
            setPendingGatekeeper(null);
            updateActiveTab({currentPage: targetPage});
          }}
          onStay={() => {
            pendingGatekeeperRef.current = null;
            setPendingGatekeeper(null);
          }}
        />
      )}

      {/* Step 6: 17 Templates & Custom Templates Studio Modal */}
      {activeTab && (
        <TemplateStudioModal
          open={templateModalOpen}
          onClose={() => setTemplateModalOpen(false)}
          docKey={activeDocKey}
          docName={activeTab.name}
          currentPage={activeTab.currentPage}
          theme={activeNotebookTheme}
          stylusSettings={stylusSettings}
          customTemplates={customTemplates}
          instances={docTemplateInstances}
          readOnlyOriginal={isViewingOriginal}
          spellCheck={Boolean(preferences.templateSpellcheck)}
          defaultWritingFont={preferences.defaultWritingFont}
          onPatchTheme={handlePatchNotebookTheme}
          onSetDefaultFont={(fontFamily, fontSizePx) => {
            setPreferences((prev) => ({
              ...prev,
              defaultWritingFont: fontFamily,
              defaultFontSizePx: fontSizePx,
            }));
            handlePatchTextEditFormat({fontFamily, fontSize: fontSizePx});
            notify('success', `Default font set to ${resolveFontSpec(fontFamily).shortLabel} (${fontSizePx}px)`);
          }}
          onSaveInstance={handleSaveTemplateInstance}
          onDeleteInstance={handleDeleteTemplateInstance}
          onSaveCustomTemplate={handleSaveCustomTemplate}
          onDeleteCustomTemplate={handleDeleteCustomTemplate}
          onInsertIntoPdf={handleInsertTemplateIntoPdf}
          onOpenSampleForm={() => void handleOpenSampleFormPdf()}
          onNotify={notify}
        />
      )}

      {/* Global Reusable Font Picker Popover (top toolbar Aa button & Alt+Shift+F) */}
      {fontPickerOpen && (
        <div
          data-toolbar-font-popover="true"
          className="fixed inset-0 z-[95]"
          onClick={() => setFontPickerOpen(false)}
        >
          <div
            data-toolbar-font-popover-panel="true"
            className="fixed flex flex-col ff-popover-enter"
            style={{
              top: `${fontPickerPos.top}px`,
              left: `${fontPickerPos.left}px`,
              maxHeight: `${fontPickerPos.maxHeight}px`,
              maxWidth: `${fontPickerPos.maxWidth}px`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <FontPicker
              mode="popover"
              className="min-h-0 max-h-full"
              title="Font & Text Style"
              contextLabel="Alt+Shift+F · Bundled & imported fonts"
              value={{
                fontFamily:
                  textEditFormat.fontFamily ??
                  preferences.defaultWritingFont ??
                  'kalam',
                fontSizePx:
                  textEditFormat.fontSize ??
                  preferences.defaultFontSizePx ??
                  14,
                bold: textEditFormat.isBold,
                italic: textEditFormat.isItalic,
                color: textEditFormat.color,
              }}
              availableScopes={['selection', 'box', 'page', 'document', 'notebook']}
              activeScope="page"
              showStyleControls={true}
              showSizeControl={true}
              showColorControl={true}
              onChange={(patch, scope) => {
                const fmtPatch: Partial<typeof textEditFormat> = {};
                if (patch.fontFamily) fmtPatch.fontFamily = patch.fontFamily;
                if (patch.fontSizePx !== undefined) {
                  fmtPatch.fontSize = patch.fontSizePx;
                }
                if (patch.bold !== undefined) fmtPatch.isBold = patch.bold;
                if (patch.italic !== undefined) fmtPatch.isItalic = patch.italic;
                if (patch.color !== undefined) fmtPatch.color = patch.color;
                if (Object.keys(fmtPatch).length > 0) {
                  handlePatchTextEditFormat(fmtPatch);
                }
                if (
                  (scope === 'page' ||
                    scope === 'document' ||
                    scope === 'notebook') &&
                  patch.fontFamily
                ) {
                  const lh = activeNotebookTheme.lineHeight || 24;
                  const nbPatch: Record<string, unknown> = {
                    fontFamily: patch.fontFamily,
                  };
                  if (patch.fontSizePx !== undefined) {
                    nbPatch.fontSizeRatio = Math.max(
                      0.45,
                      Math.min(1.2, patch.fontSizePx / lh)
                    );
                  }
                  if (patch.color) {
                    nbPatch.inkStyleId = 'custom';
                    nbPatch.inkColor = patch.color;
                  }
                  handlePatchNotebookTheme(nbPatch);
                }
              }}
              onSetDefault={(val) => {
                setPreferences((prev) => ({
                  ...prev,
                  defaultWritingFont: val.fontFamily,
                  defaultFontSizePx: val.fontSizePx,
                }));
                handlePatchTextEditFormat({
                  fontFamily: val.fontFamily,
                  fontSize: val.fontSizePx,
                  ...(val.bold !== undefined ? {isBold: val.bold} : {}),
                  ...(val.italic !== undefined ? {isItalic: val.italic} : {}),
                  ...(val.color ? {color: val.color} : {}),
                });
                handlePatchNotebookTheme({
                  fontFamily: val.fontFamily,
                  ...(val.color ? {inkStyleId: 'custom', inkColor: val.color} : {}),
                });
                notify(
                  'success',
                  `Default font set to ${resolveFontSpec(val.fontFamily).shortLabel} (${val.fontSizePx}px)`
                );
              }}
              onClose={() => setFontPickerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Step 7: Exam & Multi-Doc Power Tools Modal (Cheat Sheet, Global Search, Snips & Split-Screen) */}
      {activeTab && (
        <ExamPowerToolsModal
          open={examModalTab !== 'none'}
          initialTab={examModalTab === 'none' ? 'cheatsheet' : examModalTab}
          onClose={() => setExamModalTab('none')}
          activeTab={activeTab}
          docKey={activeDocKey}
          openTabs={tabs}
          studyNotebooks={studyNotebooks}
          notebookDocState={
            notebookDocStateRef.current ??
            (activeDocKey ? loadNotebookDocState(activeDocKey) : null)
          }
          studyModeState={studyState}
          templateInstances={docTemplateInstances}
          notebookTheme={activeNotebookTheme}
          snips={docSnips}
          splitScreenActive={splitScreenOpen}
          readOnlyOriginal={isViewingOriginal}
          includeExportAttribution={Boolean(preferences.includeExportAttribution)}
          onToggleExportAttribution={handleToggleExportAttribution}
          onToggleSplitScreen={handleToggleSplitScreen}
          onStartRegionSnip={handleStartRegionSnip}
          onUpdateSnips={handleUpdateDocSnips}
          onJumpToPage={(pageNumber) => {
            updateActiveTab({
              currentPage: Math.max(1, Math.min(activeTab.numPages, pageNumber)),
            });
            setExamModalTab('none');
          }}
          onJumpToGlobalResult={handleJumpToGlobalResult}
          onSendSnipToNotes={handleSendSnipToNotes}
          onNotify={notify}
        />
      )}

      {/* Run 6A: Global Quick Capture (Alt+N) */}
      {activeTab && (
        <QuickCaptureModal
          open={quickCaptureOpen}
          docName={activeTab.name}
          currentPage={activeTab.currentPage}
          activeNoteTitle={activeNotebook?.title ?? 'Study Note'}
          onCapture={handleQuickCapture}
          onClose={() => setQuickCaptureOpen(false)}
        />
      )}

      {/* Run 6E: One-Click Revision Slides with Laser Pointer */}
      {revisionSlidesNotebook && (
        <RevisionSlidesModal
          open={Boolean(revisionSlidesNotebook)}
          notebook={revisionSlidesNotebook}
          onJumpToPage={(pageNumber) => {
            if (activeTab) {
              updateActiveTab({
                currentPage: Math.max(1, Math.min(activeTab.numPages, pageNumber)),
              });
            }
            setRevisionSlidesNotebook(null);
          }}
          onClose={() => setRevisionSlidesNotebook(null)}
        />
      )}

      {/* Run 6F: Unified "Due Today" Queue */}
      {activeTab && dueTodayOpen && (
        <DueTodayPanel
          open={dueTodayOpen}
          revisionStore={revisionStore}
          studyState={studyState}
          annotations={activeTab.annotations}
          activeDocKey={activeDocKey}
          activeDocName={activeTab.name}
          onReviewReminder={(reminderId, remembered) =>
            setRevisionStore((prev) =>
              reviewSpacedReminder(prev, reminderId, remembered)
            )
          }
          onRateFlashcard={(cardId, outcome) =>
            setRevisionStore((prev) => rateFlashcard(prev, cardId, outcome))
          }
          onGradeStudyReview={(reviewId, kind, result) =>
            handleGradeStudyCard(reviewId, kind, result)
          }
          onResolveDoubt={(doubtId) =>
            patchStudyState((prev) => ({
              ...prev,
              doubts: prev.doubts.map((d) =>
                d.id === doubtId ? {...d, resolved: true} : d
              ),
            }))
          }
          onResolveMistake={(mistakeId) =>
            setRevisionStore((prev) => toggleMistakeResolved(prev, mistakeId))
          }
          onJumpToPage={(pageNumber) =>
            updateActiveTab({
              currentPage: Math.max(1, Math.min(activeTab.numPages, pageNumber)),
            })
          }
          onClose={() => setDueTodayOpen(false)}
        />
      )}

      {/* Run 6D: Custom Paper & Indian Register Designer + Custom Stamps */}
      <RegisterDesignerModal
        open={registerDesignerOpen}
          currentTheme={activeNotebookTheme}
          defaultSubject={
            activeTab?.name?.replace(/\.pdf$/i, '') || 'Study Register'
          }
          onApplyToNotebookTheme={(patch) => {
            handlePatchNotebookTheme(patch);
            setRegisterDesignerOpen(false);
            notify(
              'success',
              'Applied register layout to Notebook View',
              patch.lineSpacingMm
                ? `${patch.lineSpacingMm} mm spacing${patch.indianDoubleMargin ? ' · Indian double margin' : ''}`
                : undefined
            );
          }}
          onPlaceStampOnPdf={activeTab ? handlePlaceCustomStamp : undefined}
          onCreateRegisterPdf={async (bytes, fileName) => {
            await openPdfBytesInTab(fileName, bytes, false, undefined, {
              isNotebookPdf: true,
              initialPage: 1,
            });
            setRibbonTab('home');
            setRegisterDesignerOpen(false);
            notify('success', `Created custom register "${fileName}"`);
          }}
          onClose={() => setRegisterDesignerOpen(false)}
        />

      {/* Run 7A: Organise Pages Modal (drag-reorder, rotate, Safety Vault delete, insert, split, extract, merge) */}
      {activeTab && (
        <OrganisePagesModal
          open={organiseModalOpen}
          tab={activeTab}
          allTabs={tabs}
          defaultPageSize={preferences.defaultPageSize}
          onReplaceTabBytes={(newBytes, newNumPages, toastTitle, structuralOp) => {
            setSelectedPages([]);
            replaceActiveTabBytes(newBytes, newNumPages, toastTitle, false, structuralOp);
          }}
          onOpenNewTab={async (name, bytes) => {
            await openPdfBytesInTab(name, bytes, true);
          }}
          onJumpToPage={(pageNumber) => {
            updateActiveTab({currentPage: pageNumber});
          }}
          onSaveSafetyCheckpoint={async (reason) =>
            captureSafetyCheckpoint(reason)
          }
          onNotify={notify}
          onClose={() => setOrganiseModalOpen(false)}
        />
      )}

      {/* Run 7A: Safety Vault Delete Pages Confirmation (for Pages ribbon Delete action) */}
      {activeTab && pendingDeletePages && pendingDeletePages.length > 0 && (
        <div
          data-app-delete-pages-confirm="true"
          className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 ff-modal-backdrop-enter"
          onClick={() => setPendingDeletePages(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete pages"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl p-4 space-y-3 ff-modal-enter"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-red-500/10 text-[#DC2626] flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#141B29] dark:text-slate-100">
                  Delete {pendingDeletePages.length} page
                  {pendingDeletePages.length === 1 ? '' : 's'}?
                </h3>
                <p className="text-xs text-[#5A6578] dark:text-slate-400 mt-0.5">
                  Page{pendingDeletePages.length === 1 ? '' : 's'}:{' '}
                  <strong>{pendingDeletePages.join(', ')}</strong>. A Safety
                  Vault checkpoint will be saved automatically before removal.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 rounded-lg px-2.5 py-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Safety Vault backup runs automatically before deletion</span>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeletePages(null)}
                className="h-8 px-3 rounded-lg text-xs font-medium border border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedDeletePages()}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer"
              >
                Save Checkpoint &amp; Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customizable Keyboard Shortcuts & Keybindings Dialog (?) */}
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        customShortcuts={preferences.customShortcuts}
        disabledShortcuts={preferences.disabledShortcuts}
        shortcutPreset={preferences.shortcutPreset ?? 'default'}
        onChangeShortcuts={(next) => {
          setPreferences((prev) => ({
            ...prev,
            customShortcuts: next.customShortcuts,
            disabledShortcuts: next.disabledShortcuts,
            shortcutPreset: next.shortcutPreset ?? prev.shortcutPreset ?? 'default',
          }));
        }}
        onNotify={notify}
        onOpenUserGuide={() => setUserGuideOpen(true)}
      />

      {/* Offline In-App User Guide */}
      <UserGuideModal
        open={userGuideOpen}
        onClose={() => setUserGuideOpen(false)}
        customShortcuts={preferences.customShortcuts}
        disabledShortcuts={preferences.disabledShortcuts}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenToolFinder={() => setToolFinderOpen(true)}
      />

      {/* Working Copies, Version History & Safety Vault Modal */}
      {activeTab && workingCopyModal !== 'none' && (
        <WorkingCopyModal
          initialTab={workingCopyModal}
          fileName={activeTab.name}
          contentHash={activeTab.contentHash ?? ''}
          activeCopyId={activeTab.activeCopyId ?? null}
          copies={workingCopies}
          snapshots={workingSnapshots}
          currentCounts={currentLiveCounts}
          safetyCheckpoints={safetyCheckpoints}
          showBackupReminder={showBackupReminder}
          storageStatus={storageQuotaStatus}
          onClose={() => setWorkingCopyModal('none')}
          onSwitchCopy={(id) => void handleSwitchWorkingCopy(id)}
          onCreateCleanCopy={(name) => void handleCreateCleanCopy(name)}
          onDuplicateCopy={(id) => void handleDuplicateWorkingCopy(id)}
          onRenameCopy={(id, name) => void handleRenameWorkingCopy(id, name)}
          onDeleteCopy={(id) => void handleDeleteWorkingCopy(id)}
          onCreateSnapshot={(label) => void handleCreateSnapshot(label)}
          onRestoreSnapshot={(id) => void handleRestoreSnapshot(id)}
          onDeleteSnapshot={(id) => void handleDeleteSnapshot(id)}
          onRecoverSafetyCheckpoint={(id) => void handleRecoverSafetyCheckpoint(id)}
          onManualSafetyCheckpoint={() => {
            void captureSafetyCheckpoint('manual', 'Manual Vault Backup').then(
              (cp) => {
                if (cp) {
                  notify('success', 'Saved Safety Vault checkpoint');
                } else {
                  notify(
                    'info',
                    'Nothing new to checkpoint',
                    'Make an edit first or latest state is already in the Safety Vault.'
                  );
                }
              }
            );
          }}
          onBackupNow={() => void handleBackupSafetyVaultNow()}
          onExportEditedPdf={() => void handleExportEditedPdf()}
          onExportOriginalPdf={handleExportOriginalPdf}
          onExportNotebookPdf={handleExportNotebookStyledPdf}
          onFlattenPdf={() => {
            setWorkingCopyModal('none');
            setFlattenConfirmOpen(true);
          }}
          onExportJsonBackup={(all) => void handleExportJsonBackup(all)}
          onImportJsonBackup={(file) => void handleImportJsonBackup(file)}
          onRequestPersist={() => void handleRequestPersistentStorage()}
        />
      )}

      {/* Flatten PDF Warning & Confirmation Dialog */}
      {activeTab && flattenConfirmOpen && (
        <div
          data-flatten-confirm-dialog="true"
          className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 ff-modal-backdrop-enter"
          onClick={() => setFlattenConfirmOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Flatten PDF"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl p-4 space-y-3 ff-modal-enter"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#141B29] dark:text-slate-100">
                  Flatten PDF permanently?
                </h3>
                <p className="text-xs text-[#5A6578] dark:text-slate-400 mt-0.5 leading-relaxed">
                  Flattening permanently merges annotations, ink strokes, signatures, and filled form fields into the PDF pages so they can no longer be edited or moved separately.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFlattenConfirmOpen(false)}
                className="h-8 px-3 rounded-lg text-xs font-medium border border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlattenConfirmOpen(false);
                  void handleFlattenPdf();
                }}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold bg-[#D93025] text-white hover:bg-[#B9261C] cursor-pointer"
              >
                Flatten PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 8: Offline .folio Study Packs & PWA Modal */}
      <StudyPackModal
        open={studyPackModalTab !== 'none'}
        initialTab={studyPackModalTab === 'none' ? 'export' : studyPackModalTab}
          hasActiveDoc={Boolean(activeTab)}
          activeDocName={activeTab?.name ?? 'document.pdf'}
          activeDocPages={activeTab?.numPages ?? 0}
          activeDocSizeBytes={activeTab?.bytes.byteLength ?? 0}
          activeDocHash={activeTab?.contentHash ?? ''}
          activeCounts={activeStudyPackCounts}
          includeExportAttribution={Boolean(preferences.includeExportAttribution)}
          storageStatus={storageQuotaStatus}
          pendingImportFile={pendingFolioFile}
          onConsumePendingImportFile={() => setPendingFolioFile(null)}
          onToggleExportAttribution={handleToggleExportAttribution}
          onExportStudyPack={handleExportStudyPack}
          onImportStudyPack={handleImportStudyPack}
          onRequestPersistentStorage={handleRequestPersistentStorage}
          onClose={() => setStudyPackModalTab('none')}
        />

      {/* Drag-and-Drop Top Toolbar & Copy Bar Customizer */}
      <ToolbarCustomizerModal
        open={toolbarCustomizerOpen}
        prefs={topBarPrefs}
        onChange={handleUpdateTopBarPrefs}
        onClose={() => setToolbarCustomizerOpen(false)}
      />

      {/* Standalone Study Notes / Notebook Overlay when opened from StartScreen without an open PDF */}
      {(showStartScreen || !activeTab) &&
        !standaloneCanvasNotebookId &&
        notesOpen &&
        activeNotebook && (
          <div className="fixed inset-0 z-[75] flex flex-col bg-[#FDFCF8] dark:bg-[#0D111A] ff-view-fade">
            <StudyNotesPanel
              standalone
              open={true}
              onClose={() => setNotesOpen(false)}
              notebooks={studyNotebooks}
              activeNotebook={activeNotebook}
              vaultFolders={vaultLibraryFolders}
              onFoldersChanged={refreshVaultLibrary}
              currentPage={1}
              numPages={1}
              notebookMode={preferences.notebookMode}
              notebookPaper={activeNotebookTheme.paperStyle}
              notebookLineHeight={activeNotebookTheme.lineHeight}
              saveStatus={notesSaveStatus}
              onSelectNotebook={setActiveNotebookId}
              onCreateNotebook={handleCreateNotebook}
              onUpdateNotebook={handleUpdateNotebook}
              onDeleteNotebook={handleDeleteNotebook}
              onRestoreBackup={handleRestoreNotesBackup}
              onImportNotebooks={handleImportNotebooks}
              onJumpToPage={() => {
                setNotesOpen(false);
              }}
              onOpenExportedPdfTab={async (bytes, fileName) => {
                await openPdfBytesInTab(fileName, bytes, false, undefined, {
                  isNotebookPdf: true,
                  initialPage: 1,
                });
                setNotesOpen(false);
                setRibbonTab('home');
              }}
              pdfAnnotations={[]}
              pdfBacklinkSources={[]}
              onOpenNoteLink={handleOpenNoteLink}
              onOpenPdfLink={handleOpenPdfLink}
              onOpenRevisionSlides={(nb) => setRevisionSlidesNotebook(nb)}
              onCreateNotebookWithBlocks={handleCreateNotebookWithBlocks}
              onDefineWordText={(selectedText, avoidRect) =>
                openDictionaryPopup(selectedText, avoidRect, 'lookup')
              }
              openDictionaryOnDoubleClick={Boolean(
                preferences.openDictionaryOnDoubleClick
              )}
              onNotify={notify}
            />
          </div>
        )}

      {/* Backstage Files Library / History / Settings Drawer */}
      <FilesDrawer
        open={filesDrawerOpen}
        onClose={() => {
          setFilesDrawerOpen(false);
          setDrawerSectionRequest(null);
        }}
        activeTab={activeTab}
        preferences={preferences}
        onUpdatePreferences={(patch) => {
          setPreferences((prev) => ({...prev, ...patch}));
          if (
            patch.defaultWritingFont !== undefined ||
            patch.defaultFontSizePx !== undefined
          ) {
            setTextEditFormat((prev) => ({
              ...prev,
              ...(patch.defaultWritingFont
                ? {fontFamily: patch.defaultWritingFont}
                : {}),
              ...(patch.defaultFontSizePx !== undefined
                ? {fontSize: patch.defaultFontSizePx}
                : {}),
            }));
            setGlobalNotebookTheme((prev) => {
              const lh = prev.lineHeight || 24;
              const nextTheme = sanitizeNotebookTheme({
                ...prev,
                ...(patch.defaultWritingFont
                  ? {fontFamily: patch.defaultWritingFont}
                  : {}),
                ...(patch.defaultFontSizePx !== undefined
                  ? {
                      fontSizeRatio: Math.max(
                        0.45,
                        Math.min(1.2, patch.defaultFontSizePx / lh)
                      ),
                    }
                  : {}),
              });
              saveGlobalNotebookTheme(nextTheme);
              return nextTheme;
            });
          }
        }}
        onResetPreferences={() => {
          setPreferences(clearPreferences());
          notify('info', 'Preferences reset to defaults');
        }}
        onOpenPdfFiles={handleOpenPdfFiles}
        onOpenVaultPdf={async (name, bytes, vaultFileId) => {
          await openPdfBytesInTab(name, bytes, false, vaultFileId);
          setRibbonTab('home');
        }}
        onSaveActiveToVault={handleSaveActiveToVault}
        onCreateBlankPdf={handleCreateBlankPdf}
        onOpenSamplePdf={handleOpenSamplePdf}
        onOpenSampleFormPdf={handleOpenSampleFormPdf}
        onDownloadActivePdf={() => void handleDownloadActivePdf()}
        recentDocs={reconcileRecentDocumentsList(recentDocs, vaultLibraryFiles)}
        onReopenRecentDoc={handleReopenRecentDoc}
        onDeleteRecentDoc={handleDeleteRecentDoc}
        onOpenNewNotebookModal={() => setNotebookModalMode('create')}
        onVaultChanged={() => void refreshVaultLibrary()}
        onVaultFilesDeleted={async (deletedFiles) => {
          const deletedIds = new Set(deletedFiles.map((f) => f.id));
          const remaining = vaultLibraryFiles.filter((f) => !deletedIds.has(f.id));
          const orphanHashes = findOrphanedRecentHashesAfterVaultDelete(
            deletedFiles,
            remaining,
            recentDocs
          );
          for (const h of orphanHashes) {
            await deleteRecentDocument(h);
          }
          if (orphanHashes.length > 0) {
            setRecentDocs(await listRecentDocuments());
          }
        }}
        onBackupSafetyVaultNow={handleBackupSafetyVaultNow}
        onSafetyVaultDeleted={() => {
          setSafetyCheckpoints([]);
          setShowBackupReminder(false);
        }}
        onRerenderAllPages={() => rerenderAllPagesRef.current?.()}
        onReloadActiveDocument={async () => {
          await reloadDocumentRef.current?.();
        }}
        ctrlWCapabilityNotice={ctrlWCapability.notice}
        onOpenDictionarySources={() => {
          setFilesDrawerOpen(false);
          openDictionaryPopup('', undefined, 'sources');
        }}
        onOpenWriteBox={() => {
          setFilesDrawerOpen(false);
          setWriteBoxOpen(true);
        }}
        onOpenShortcuts={() => {
          setShortcutsOpen(true);
        }}
        onOpenUserGuide={() => {
          setUserGuideOpen(true);
        }}
        notebooks={studyNotebooks}
        activeNotebookId={activeNotebookId}
        onSelectNotebook={(id) => {
          setActiveNotebookId(id);
          setNotesOpen(true);
        }}
        onCreateNotebook={(tpl) => {
          const created = handleCreateNotebook(tpl);
          setActiveNotebookId(created.id);
          setNotesOpen(true);
        }}
        onDeleteNotebook={handleDeleteNotebook}
        onImportNotebooks={handleImportNotebooks}
        initialSectionRequest={drawerSectionRequest}
        onNotify={notify}
      />

      {/* Floating offline Handwriting Write Box pad */}
      <HandwritingWriteBox
        open={writeBoxOpen}
        language={handwritingSettings.language}
        autoPauseMs={handwritingSettings.autoPauseMs}
        activeEngineLabel={activeHwEngineLabel}
        targetFieldLabel={lastFocusedFieldLabel}
        onChangeLanguage={(lang) =>
          handleUpdateHandwritingSettings({language: lang})
        }
        onInsertText={handleInsertFromWriteBox}
        onAddTextToPage={(text) => {
          if (!activeTab) return false;
          const chosenFont = (preferences.defaultWritingFont ?? 'kalam') as import('./types/document').TextEditFontFamily;
          handleAddAnnotation({
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            pageNumber: activeTab.currentPage,
            tool: 'text',
            x: 0.12,
            y: 0.2,
            w: 0.45,
            h: 0.08,
            text,
            fontFamily: chosenFont,
            fontSize: 18,
            color: '#141B29',
            coverBgColor: '#FFFFFF',
            strokeWidth: 1,
            createdAt: Date.now(),
          });
          return true;
        }}
        onClose={() => setWriteBoxOpen(false)}
      />

      {/* Word alternatives pop-up after Ink-to-text conversion */}
      {hwAltPopup && (
        <HandwritingAlternativesPopup
          result={hwAltPopup.result}
          anchorRect={hwAltPopup.anchorRect}
          originalInkVisible={handwritingSettings.keepOriginalInkVisible}
          onReplaceWord={(wordId, nextText) => {
            setHwAltPopup((prev) => {
              if (!prev) return null;
              const nextWords = prev.result.words.map((w) =>
                w.id === wordId ? {...w, text: nextText, lowConfidence: false} : w
              );
              const joined = nextWords.map((w) => w.text).join(' ');
              if (prev.annotationId) {
                handleUpdateAnnotation(prev.annotationId, {text: joined});
              }
              return {
                ...prev,
                result: {
                  ...prev.result,
                  words: nextWords,
                  text: joined,
                },
              };
            });
          }}
          onApplyAllText={(finalText) => {
            if (hwAltPopup.annotationId && finalText.trim()) {
              handleUpdateAnnotation(hwAltPopup.annotationId, {
                text: finalText.trim(),
              });
            }
            setHwAltPopup(null);
          }}
          onToggleOriginalInk={() =>
            handleUpdateHandwritingSettings({
              keepOriginalInkVisible:
                !handwritingSettings.keepOriginalInkVisible,
            })
          }
          onUndoConversion={() => {
            if (hwAltPopup.annotationId) {
              handleDeleteAnnotation(hwAltPopup.annotationId);
            }
            setStylusHistory((prev) => {
              const restored = prev.strokes.map((s) =>
                s.hiddenByConversionId === hwAltPopup.conversionId
                  ? {...s, hiddenByConversionId: undefined}
                  : s
              );
              if (activeDocKey) saveDocumentStylusStrokes(activeDocKey, restored);
              return {...prev, strokes: restored};
            });
            setHwStatusNote('Conversion undone — original ink restored.');
            setHwAltPopup(null);
          }}
          onClose={() => setHwAltPopup(null)}
        />
      )}

      {/* Quiet Undo chip shown briefly after converting ink to text */}
      {hwUndoChip && (
        <div
          data-hw-undo-chip="true"
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[95] flex items-center gap-2.5 rounded-full bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] px-3.5 py-2 shadow-xl text-xs font-medium ff-toast-enter"
        >
          <span className="truncate max-w-[200px]">Converted to text</span>
          <button
            type="button"
            onClick={() => {
              const chip = hwUndoChip;
              setHwUndoChip(null);
              if (chip.annotationId) {
                handleDeleteAnnotation(chip.annotationId);
              }
              setStylusHistory((prev) => {
                const restored = prev.strokes.map((s) =>
                  s.hiddenByConversionId === chip.conversionId
                    ? {...s, hiddenByConversionId: undefined}
                    : s
                );
                if (activeDocKey) saveDocumentStylusStrokes(activeDocKey, restored);
                return {...prev, strokes: restored};
              });
              setHwStatusNote('Conversion undone — ink restored.');
            }}
            className="px-2 py-0.5 rounded-full bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold cursor-pointer"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={() => setHwUndoChip(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer text-[11px] leading-none"
            aria-label="Dismiss undo chip"
          >
            ×
          </button>
        </div>
      )}

      {/* Unobtrusive automatic update banner — never interrupts active writing or ink */}
      <UpdateReadyBanner
        visible={appUpdateState.status === 'update-ready' && !updateBannerDismissed}
        allSaved={autosaveStatus !== 'saving' && autosaveStatus !== 'error'}
        isBusyWritingOrInking={hwRecognizing}
        onReloadWithSafety={handleReloadForUpdate}
        onDismiss={() => setUpdateBannerDismissed(true)}
      />

      {/* Opt-in on-screen pen input debugger (?pendebug=1 only) */}
      <PenDebugPanel />

      {/* Protective double-back exit confirmation toast */}
      {showExitPrompt && (
        <div
          data-testid="back-exit-toast"
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[150] px-4 py-2 rounded-full bg-[#141B29]/95 dark:bg-slate-100/95 text-white dark:text-[#141B29] text-[12.5px] font-medium shadow-xl border border-white/15 dark:border-slate-300 pointer-events-none select-none whitespace-nowrap"
        >
          Press Back again to exit
        </div>
      )}

      {/* Fallback Save / Don't Save prompt shown ONLY if autosave flush fails on tab close */}
      {pendingCloseFailTabId && (
        <div
          className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4 ff-modal-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-label="Save changes before closing tab"
        >
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl p-4 space-y-3 text-xs ff-modal-enter">
            <div className="text-sm font-semibold text-[#141B29] dark:text-slate-100">
              Autosave could not finish
            </div>
            <p className="text-[#5A6578] dark:text-slate-300">
              Your changes could not be flushed automatically. Download a copy before closing this tab?
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingCloseFailTabId(null)}
                className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = pendingCloseFailTabId;
                  setPendingCloseFailTabId(null);
                  finalizeCloseTab(id);
                }}
                className="px-2.5 py-1.5 rounded-md border border-rose-500 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium cursor-pointer"
              >
                Don&apos;t save
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingCloseFailTabId;
                  setPendingCloseFailTabId(null);
                  await handleDownloadActivePdf();
                  finalizeCloseTab(id);
                }}
                className="px-3 py-1.5 rounded-md bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-semibold cursor-pointer"
              >
                Save &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* v1.0 Create New Notebook PDF / + Add Template Page Modal */}
      <NewNotebookPdfModal
        open={notebookModalMode !== 'none'}
        mode={notebookModalMode === 'append' ? 'append' : 'create'}
        defaultPageSize={preferences.defaultPageSize}
        currentPage={activeTab?.currentPage}
        totalPages={activeTab?.numPages}
        folders={vaultLibraryFolders}
        onClose={() => setNotebookModalMode('none')}
        onCreateNotebookPdf={handleCreateNotebookPdf}
        onCreateInfiniteCanvas={handleCreateInfiniteCanvas}
        onAppendPages={handleAppendTemplatePages}
      />

      {/* Full-Screen Standalone Infinite Canvas Workspace */}
      {(() => {
        const activeCanvasNb = standaloneCanvasNotebookId
          ? studyNotebooks.find((n) => n.id === standaloneCanvasNotebookId) ?? null
          : null;
        if (!activeCanvasNb) return null;
        const folderName = activeCanvasNb.folderId
          ? vaultLibraryFolders.find((f) => f.id === activeCanvasNb.folderId)?.name
          : null;
        return (
          <div
            className="fixed inset-0 z-[110] flex flex-col bg-white dark:bg-[#0F1520] ff-view-fade"
            data-standalone-infinite-canvas="true"
          >
            <div className="shrink-0 flex items-center justify-between gap-3 px-3 sm:px-4 py-2 border-b border-[#E2E8F0] dark:border-[#242F42] bg-[#F8FAFC] dark:bg-[#141B29]">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <input
                  type="text"
                  value={activeCanvasNb.title}
                  onChange={(e) =>
                    handleUpdateNotebook({
                      ...activeCanvasNb,
                      title: e.target.value,
                      updatedAt: Date.now(),
                    })
                  }
                  aria-label="Infinite Canvas Title"
                  className="min-w-0 max-w-sm flex-1 rounded-md border border-transparent hover:border-[#CBD5E1] focus:border-emerald-500 bg-transparent px-2 py-1 text-sm font-bold text-[#141B29] dark:text-slate-100 focus:outline-none"
                />
                {folderName && (
                  <span className="hidden sm:inline-flex items-center rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {folderName}
                  </span>
                )}
                <span className="hidden md:inline text-[11px] text-slate-500 dark:text-slate-400">
                  {notesSaveStatus === 'saving' ? 'Saving…' : 'Saved offline'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveNotebookId(activeCanvasNb.id);
                    setStandaloneCanvasNotebookId(null);
                    setNotesOpen(true);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] text-[11px] font-medium text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Open in Side Panel
                </button>
                <button
                  type="button"
                  onClick={() => setStandaloneCanvasNotebookId(null)}
                  className="h-8 px-3 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
            <InfiniteCanvasView
              title={activeCanvasNb.title}
              state={activeCanvasNb.canvasState}
              currentPdfPage={activeTab?.currentPage ?? 1}
              darkMode={
                typeof document !== 'undefined' &&
                document.documentElement.classList.contains('dark')
              }
              fullPageMode
              onChange={(nextCanvas) =>
                handleUpdateNotebook({
                  ...activeCanvasNb,
                  canvasState: nextCanvas,
                  updatedAt: Date.now(),
                })
              }
              onJumpToPage={
                activeTab
                  ? (pageNumber) => {
                      updateActiveTab({
                        currentPage: Math.max(1, Math.min(activeTab.numPages, pageNumber)),
                      });
                      setStandaloneCanvasNotebookId(null);
                    }
                  : undefined
              }
              onNotify={(msg) => notify('info', msg)}
            />
          </div>
        );
      })()}

      {/* Run 3A: Contextual Picture Format Studio Floating Panel */}
      {selectedImageAnnotation && !isReadOnlyCanvas && (
        <PictureFormatPanel
          annotation={selectedImageAnnotation}
          onUpdate={(patch) =>
            handleUpdateAnnotation(selectedImageAnnotation.id, patch)
          }
          onBringForward={() => {
            const pageSiblings = (activeTab?.annotations ?? []).filter(
              (a) =>
                a.pageNumber === selectedImageAnnotation.pageNumber &&
                a.id !== selectedImageAnnotation.id
            );
            const maxZ = pageSiblings.reduce(
              (m, a) => Math.max(m, a.zOrder ?? 0),
              selectedImageAnnotation.zOrder ?? 0
            );
            handleUpdateAnnotation(selectedImageAnnotation.id, {
              zOrder: maxZ + 1,
            });
            notify('info', 'Moved picture forward');
          }}
          onSendBackward={() => {
            const pageSiblings = (activeTab?.annotations ?? []).filter(
              (a) =>
                a.pageNumber === selectedImageAnnotation.pageNumber &&
                a.id !== selectedImageAnnotation.id
            );
            const minZ = pageSiblings.reduce(
              (m, a) => Math.min(m, a.zOrder ?? 0),
              selectedImageAnnotation.zOrder ?? 0
            );
            handleUpdateAnnotation(selectedImageAnnotation.id, {
              zOrder: Math.max(-10, minZ - 1),
            });
            notify('info', 'Sent picture backward');
          }}
          onDelete={() => {
            handleDeleteAnnotation(selectedImageAnnotation.id);
            setSelectedImageId(null);
          }}
          onNotify={notify}
          onClose={() => setSelectedImageId(null)}
        />
      )}

      {/* Run 3B: 10×10 Interactive Table Grid Picker */}
      <TableGridPickerModal
        open={tableGridOpen}
        onSelect={handleInsertGridTable}
        onClose={() => setTableGridOpen(false)}
      />

      {/* Run 3C: Offline Chart Studio Modal */}
      <ChartStudioModal
        open={chartModalState.open}
        initialChart={chartModalState.initialChart}
        onSave={handleSaveChart}
        onClose={() => setChartModalState({open: false})}
      />

      {/* Run 5A: Offline Vector Diagram Studio Modal */}
      <DiagramStudioModal
        open={diagramModalState.open}
        initialDiagram={diagramModalState.initialDiagram}
        darkMode={
          typeof document !== 'undefined' &&
          document.documentElement.classList.contains('dark')
        }
        onInsert={handleSaveDiagram}
        onClose={() => setDiagramModalState({open: false})}
        hubTabBar={
          !diagramModalState.editingAnnotationId ? (
            <AssetsHubTabs
              activeTab={activeAssetsHubTab}
              onSelectTab={handleSwitchAssetsHubTab}
              vaultCount={BUILTIN_VAULT_ASSETS.length}
            />
          ) : undefined
        }
      />
      <StudyAssetVaultModal
        open={studyVaultOpen}
        darkMode={
          typeof document !== 'undefined' &&
          document.documentElement.classList.contains('dark')
        }
        defaultInkBlend
        onClose={() => setStudyVaultOpen(false)}
        onInsert={(placed) => {
          void handleInsertVaultAsset(placed);
        }}
        hubTabBar={
          <AssetsHubTabs
            activeTab={activeAssetsHubTab}
            onSelectTab={handleSwitchAssetsHubTab}
            vaultCount={BUILTIN_VAULT_ASSETS.length}
          />
        }
      />

      {/* Insert Picture dialog with legend/caption, 3x3 positioning, wrap & frame options */}
      <InsertImageModal
        open={insertImageModalOpen}
        onClose={() => setInsertImageModalOpen(false)}
        onInsertDirect={(payload: InsertImagePayload) => {
          if (!activeTab || isReadOnlyCanvas) {
            notify(
              'info',
              'Copy is read-only',
              'Unlock or switch to My copy to insert images.'
            );
            return;
          }
          const pageNumber = activeTab.currentPage;
          if (preferences.notebookMode && activeDocKey) {
            const prev =
              notebookDocStateRef.current ?? loadNotebookDocState(activeDocKey);
            const pageImgs = prev.notebookPageImages?.[pageNumber] ?? [];
            const centerX = payload.x + payload.w / 2;
            const align: 'left' | 'center' | 'right' =
              centerX < 0.36 ? 'left' : centerX > 0.64 ? 'right' : 'center';
            const nextState: NotebookDocState = {
              ...prev,
              notebookPageImages: {
                ...(prev.notebookPageImages ?? {}),
                [pageNumber]: [
                  ...pageImgs,
                  {
                    id: `nbimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    dataUrl: payload.dataUrl,
                    widthPct: Math.round(Math.max(15, Math.min(100, payload.w * 100))),
                    align,
                    format: payload.imageFormat,
                  },
                ],
              },
            };
            notebookDocStateRef.current = nextState;
            saveNotebookDocState(activeDocKey, nextState);
            setNotebookStateRev((r) => r + 1);
            setNotebookEditSaveTick((t) => t + 1);
            notify(
              'success',
              'Image inserted in Notebook view',
              payload.imageFormat.caption?.trim()
                ? `Legend: ${payload.imageFormat.caption.trim()}`
                : 'Positioned with your selected options.'
            );
            return;
          }
          const newId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          handleAddAnnotation({
            id: newId,
            pageNumber,
            tool: 'image',
            x: payload.x,
            y: payload.y,
            w: payload.w,
            h: payload.h,
            color: '#141B29',
            strokeWidth: 0,
            coverBgColor: '#FFFFFF',
            imageDataUrl: payload.dataUrl,
            originalImageDataUrl: payload.dataUrl,
            rotation: payload.imageFormat.rotation || 0,
            imageFormat: payload.imageFormat,
            zOrder: payload.imageFormat.wrapMode === 'behind' ? -10 : 10,
            createdAt: Date.now(),
          });
          setActiveTool('select');
          setSelectedImageId(newId);
          notify(
            'success',
            'Image inserted',
            payload.imageFormat.caption?.trim()
              ? `Legend: ${payload.imageFormat.caption.trim()}`
              : 'Click the image anytime to move, resize, or format.'
          );
        }}
        onPlaceManually={(dataUrl: string, aspect: number) => {
          setPendingImageDataUrl(dataUrl);
          setPendingImageAspect(aspect);
          setActiveTool('image');
          notify('info', 'Click anywhere on a page to place the image.');
        }}
      />

      {/* Run 3C: Insert Extras (24 Local Icons, Equations, Symbols, Hyperlinks) */}
      <InsertExtrasModal
        open={insertExtrasTab !== null}
        initialTab={insertExtrasTab ?? 'icons'}
        numPages={activeTab?.numPages ?? 1}
        onInsertIconPng={(dataUrl: string) => {
          if (activeTab) {
            handleDropOrPasteImage(dataUrl, 1, activeTab.currentPage);
          }
        }}
        onInsertEquation={handleInsertEquation}
        onInsertSymbol={handleInsertSymbol}
        onInsertHyperlink={handleInsertHyperlink}
        onClose={() => setInsertExtrasTab(null)}
      />

      {/* Run 3D: Word Count & Document Statistics Modal */}
      {activeTab && (
        <DocumentStatsModal
          open={docStatsOpen}
          docName={activeTab.name}
          numPages={activeTab.numPages}
          annotations={activeTab.annotations}
          stylusStrokes={
            activeDocKey ? stylusHistory.strokes : EMPTY_STYLUS_STROKES
          }
          notebookDocState={notebookDocStateRef.current ?? undefined}
          getPagePlainText={async (pNum: number) =>
            getPagePlainTextRef.current
              ? getPagePlainTextRef.current(pNum)
              : ''
          }
          onClose={() => setDocStatsOpen(false)}
        />
      )}

      {/* Find a tool (Ctrl+K) — offline fuzzy search across all FolioForge features */}
      <ToolFinderModal
        open={toolFinderOpen}
        hasActivePdf={Boolean(activeTab)}
        onClose={() => setToolFinderOpen(false)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenUserGuide={() => setUserGuideOpen(true)}
        onRunTool={(toolId) => {
          const ensureReader = () => {
            setShowStartScreen(false);
            if (!['home', 'comment', 'edit', 'fillsign'].includes(ribbonTab)) {
              setRibbonTab('home');
            }
          };
          switch (toolId) {
            case 'tool-highlight':
              ensureReader();
              setStylusActive(false);
              setLaserActive(false);
              setActiveTool('highlight');
              break;
            case 'tool-underline':
              ensureReader();
              setStylusActive(false);
              setLaserActive(false);
              setActiveTool('underline');
              break;
            case 'tool-strikethrough':
              ensureReader();
              setStylusActive(false);
              setLaserActive(false);
              setActiveTool('strikethrough');
              break;
            case 'tool-stylus':
              ensureReader();
              setLaserActive(false);
              setActiveTool('select');
              setStylusActive(true);
              break;
            case 'tool-ink-to-text':
              ensureReader();
              setLaserActive(false);
              setStylusActive(true);
              handleUpdateHandwritingSettings({enabled: true});
              break;
            case 'tool-write-box':
              setWriteBoxOpen(true);
              break;
            case 'tool-handwriting-test':
              setFilesDrawerOpen(true);
              break;
            case 'tool-sticky-note':
              ensureReader();
              setStylusActive(false);
              setLaserActive(false);
              setActiveTool('note');
              break;
            case 'tool-shapes':
              ensureReader();
              setStylusActive(false);
              setLaserActive(false);
              setActiveTool('rect');
              break;
            case 'tool-signature':
              ensureReader();
              setLeftPanel('signatures');
              break;
            case 'tool-edit-text':
              ensureReader();
              setStylusActive(false);
              setLaserActive(false);
              setActiveTool('text');
              break;
            case 'tool-add-text':
              ensureReader();
              setStylusActive(false);
              setLaserActive(false);
              setActiveTool('text');
              break;
            case 'tool-font-picker':
            case 'tool-text-style':
              recomputeFontPickerPos(null);
              setFontPickerOpen(true);
              break;
            case 'tool-changes-panel':
              ensureReader();
              setLeftPanel('changes');
              break;
            case 'tool-notes-panel':
              ensureReader();
              setLeftPanel('comments');
              break;
            case 'tool-undo':
              handleUndo();
              break;
            case 'studio-pages':
              setShowStartScreen(false);
              selectStudio('page');
              break;
            case 'tool-bookmark':
              if (activeTab) {
                ensureReader();
                toggleBookmark(activeTab.currentPage);
                setLeftPanel('bookmarks');
              }
              break;
            case 'tool-thumbnails':
              ensureReader();
              setLeftPanel('thumbnails');
              break;
            case 'close-current-tab':
              if (activeTab) {
                closeTab(activeTab.id);
              }
              break;
            case 'reopen-closed-tab':
              void reopenClosedTab();
              break;
            case 'studio-convert':
              setShowStartScreen(false);
              selectStudio('convert');
              break;
            case 'studio-images':
              setShowStartScreen(false);
              selectStudio('images');
              break;
            case 'studio-ocr':
              setShowStartScreen(false);
              selectStudio('ocr');
              break;
            case 'tool-study-pack':
              setStudyPackModalTab(activeTab ? 'export' : 'import');
              break;
            case 'tool-study-notes':
              ensureReader();
              setNotesOpen(true);
              break;
            case 'tool-study-mode':
              ensureReader();
              setStudyModeOpen(true);
              break;
            case 'tool-templates':
              setTemplateModalOpen(true);
              break;
            case 'tool-exam-power':
              setExamModalTab('cheatsheet');
              break;
            case 'tool-laser':
              ensureReader();
              setStylusActive(false);
              setActiveTool('select');
              setLaserActive((v) => !v);
              break;
            case 'tool-notebook-view':
              ensureReader();
              handleToggleNotebookMode();
              break;
            case 'tool-dark-mode':
              toggleThemeQuick();
              if (activeTab) {
                updateActiveTab({
                  readingFilter:
                    activeTab.readingFilter === 'dark' ? 'normal' : 'dark',
                });
              }
              break;
            case 'tool-sepia-mode':
              if (activeTab) {
                ensureReader();
                updateActiveTab({
                  readingFilter:
                    activeTab.readingFilter === 'sepia' ? 'normal' : 'sepia',
                });
              }
              break;
            case 'tool-zoom-in':
              if (activeTab) {
                ensureReader();
                const step =
                  activeTab.zoom < 2.5 ? 0.15 : activeTab.zoom < 6 ? 0.5 : 1.0;
                updateActiveTab({
                  fitMode: 'custom',
                  zoom: Math.min(
                    MAX_DOC_ZOOM,
                    Math.round((activeTab.zoom + step) * 100) / 100
                  ),
                });
              }
              break;
            case 'tool-zoom-out':
              if (activeTab) {
                ensureReader();
                const step =
                  activeTab.zoom <= 2.5 ? 0.15 : activeTab.zoom <= 6 ? 0.5 : 1.0;
                updateActiveTab({
                  fitMode: 'custom',
                  zoom: Math.max(
                    MIN_DOC_ZOOM,
                    Math.round((activeTab.zoom - step) * 100) / 100
                  ),
                });
              }
              break;
            case 'tool-focus-mode':
              if (activeTab) {
                ensureReader();
                setFocusMode((v) => !v);
              }
              break;
            case 'tool-read-aloud':
              if (activeTab) {
                ensureReader();
                setReadAloudOpen((v) => !v);
              }
              break;
            case 'tool-focus-tools':
              if (activeTab) {
                ensureReader();
                setFocusToolsOpen((v) => !v);
              }
              break;
            case 'tool-revision-memory':
              if (activeTab) {
                ensureReader();
                setRevisionMemoryOpen((v) => !v);
              }
              break;
            case 'tool-note-power':
              if (activeTab) {
                ensureReader();
                setNotePowerOpen((v) => !v);
              }
              break;
            case 'tool-reading-aids':
              if (activeTab) {
                ensureReader();
                setReadingAidsOpen((v) => !v);
              }
              break;
            case 'tool-dictionary-translator':
              handleToolbarOpenDictionary();
              break;
            case 'tool-split-screen':
              if (activeTab) {
                ensureReader();
                setSplitScreenOpen(true);
              }
              break;
            case 'settings-sync':
              setSyncModalOpen(true);
              break;
            case 'settings-working-copies':
              if (activeTab) {
                setWorkingCopyModal('copies');
              }
              break;
            case 'settings-files-drawer':
              setFilesDrawerOpen(true);
              break;
            case 'settings-reset-panels':
              resetAllFloatingPanelPositions();
              notify('success', 'All floating panels reset to default positions');
              break;
            case 'tool-open-pdf':
              openFileInputRef.current?.click();
              break;
            case 'tool-new-notebook-pdf':
              setNotebookModalMode('create');
              break;
            case 'tool-add-template-page':
              if (activeTab) {
                setNotebookModalMode('append');
              }
              break;
            // Run 1–7 central registry handlers
            case 'tool-safety-vault':
              if (activeTab) {
                setWorkingCopyModal('safety');
              }
              break;
            case 'tool-folders':
              setFilesDrawerOpen(true);
              break;
            case 'tool-pdf-to-pptx':
              setShowStartScreen(false);
              selectStudio('convert');
              setConvertSubMode('pdf-to-office');
              break;
            case 'tool-insert-image':
              if (activeTab) {
                ensureReader();
                setStylusActive(false);
                setLaserActive(false);
                setInsertImageModalOpen(true);
              }
              break;
            case 'tool-insert-table':
              if (activeTab) {
                ensureReader();
                setTableGridOpen(true);
              }
              break;
            case 'tool-insert-chart':
              if (activeTab) {
                ensureReader();
                setChartModalState({open: true, initialChart: null});
              }
              break;
            case 'tool-insert-extras':
              if (activeTab) {
                ensureReader();
                setInsertExtrasTab('equation');
              }
              break;
            case 'tool-doc-stats':
              if (activeTab) {
                setDocStatsOpen(true);
              }
              break;
            case 'tool-hide-ink':
              if (activeTab) {
                ensureReader();
                updateActiveTab({hideInk: !activeTab.hideInk});
              }
              break;
            case 'tool-lock-copy':
              if (activeTab) {
                ensureReader();
                updateActiveTab({lockedCopy: !activeTab.lockedCopy});
              }
              break;
            case 'tool-ruler-gridlines':
              if (activeTab) {
                ensureReader();
                setPreferences((p) => {
                  const next = !(p.showRuler || p.showGridlines);
                  return {...p, showRuler: next, showGridlines: next};
                });
              }
              break;
            case 'tool-note-blocks':
              ensureReader();
              setNotesOpen(true);
              setStudyModeOpen(false);
              break;
            case 'tool-diagram-studio':
              if (activeTab) {
                ensureReader();
                setDiagramModalState({open: true, initialDiagram: null});
              }
              break;
            case 'tool-infinite-canvas':
              ensureReader();
              setNotesOpen(true);
              setStudyModeOpen(false);
              break;
            case 'tool-highlights-to-note':
              if (activeTab) {
                ensureReader();
                setNotesOpen(true);
                setStudyModeOpen(false);
              }
              break;
            case 'tool-quick-capture':
              if (activeTab) {
                ensureReader();
                setQuickCaptureOpen(true);
              }
              break;
            case 'tool-split-pdf-note':
              if (activeTab) {
                ensureReader();
                setNotesOpen(true);
                setStudyModeOpen(false);
              }
              break;
            case 'tool-lasso-ocr':
              if (activeTab) {
                ensureReader();
                setLaserActive(false);
                setActiveTool('select');
                setStylusActive(true);
                handlePatchStylusSettings({tool: 'lasso'});
              }
              break;
            case 'tool-register-designer':
              setRegisterDesignerOpen(true);
              break;
            case 'tool-revision-slides': {
              const nb = activeNotebook ?? studyNotebooks[0] ?? null;
              if (nb) {
                setRevisionSlidesNotebook(nb);
              } else {
                ensureReader();
                setNotesOpen(true);
                notify(
                  'info',
                  'Create a Study Note first to launch Revision Slides.'
                );
              }
              break;
            }
            case 'tool-due-today':
              ensureReader();
              setDueTodayOpen(true);
              break;
            case 'tool-organise-modal':
              if (activeTab) {
                setOrganiseModalOpen(true);
              }
              break;
            case 'tool-export-note-formats':
              ensureReader();
              setNotesOpen(true);
              setStudyModeOpen(false);
              break;
            case 'tool-keyboard-shortcuts':
              setShortcutsOpen(true);
              break;
            default:
              break;
          }
        }}
      />

      {/* Run C: Movable Offline Dictionary & Word Translator (EN / हिन्दी / ਪੰਜਾਬੀ) */}
      <DictionaryPopup
        open={dictOpen}
        initialQuery={dictQuery}
        initialTab={dictTab}
        avoidRect={dictAvoidRect}
        docName={activeTab?.name}
        pageNumber={activeTab?.currentPage}
        onClose={() => setDictOpen(false)}
        onAddToNotes={(formattedText) => {
          const targetPage = activeTab?.currentPage ?? 1;
          appendSelectionEntryToNotes(formattedText, targetPage, false);
          if (activeTab) {
            setNotesOpen(true);
          }
        }}
        onAddToFlashcards={({front, back, pageNumber}) => {
          const targetKey = activeTab
            ? docPositionKey(activeTab.name, activeTab.bytes.byteLength)
            : 'dictionary-global';
          const targetPage = pageNumber ?? activeTab?.currentPage ?? 1;
          setRevisionStore((prev) =>
            addManualFlashcard(prev, {
              docKey: targetKey,
              pageNumber: targetPage,
              kind: 'definition',
              front,
              back,
            })
          );
        }}
        onOpenSettingsPacks={() => {
          setDictOpen(false);
          setFilesDrawerOpen(true);
        }}
        onNotify={notify}
      />

      {/* Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-16 md:bottom-12 right-4 z-50 flex flex-col gap-2 max-w-sm"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-lg px-3.5 py-2.5 flex items-start gap-2.5 text-xs ff-toast-enter"
            >
              {t.kind === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              )}
              {t.kind === 'error' && (
                <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              )}
              {t.kind === 'info' && (
                <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[#141B29] dark:text-slate-100">
                  {t.title}
                </div>
                {t.detail && (
                  <div className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                    {t.detail}
                  </div>
                )}
                {t.actionLabel && t.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      t.onAction?.();
                      setToasts((prev) => prev.filter((item) => item.id !== t.id));
                    }}
                    className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t.actionLabel}</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="p-0.5 text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const ToolbarIconBtn: React.FC<{
  icon: React.ComponentType<{className?: string}>;
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({icon: Icon, title, active = false, disabled = false, onClick}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    title={title}
    aria-label={title}
    className={`h-8 w-8 rounded-lg inline-flex items-center justify-center ff-btn-press ff-focus-ring shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
      active
        ? 'bg-[#D93025]/10 text-[#D93025]'
        : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#141B29] dark:hover:text-white'
    }`}
  >
    <Icon className="w-4 h-4" />
  </button>
);

const ToolbarPillBtn: React.FC<{
  icon: React.ComponentType<{className?: string}>;
  label: string;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  onMouseDown?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onClick: () => void;
}> = ({
  icon: Icon,
  label,
  title,
  active = false,
  disabled = false,
  onMouseDown,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onMouseDown={onMouseDown}
    onClick={onClick}
    title={title || label}
    aria-label={title || label}
    className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium ff-btn-press ff-focus-ring whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
      active
        ? 'bg-[#D93025]/10 text-[#D93025]'
        : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#141B29] dark:hover:text-white'
    }`}
  >
    <Icon className="w-3.5 h-3.5" />
    <span>{label}</span>
  </button>
);

const DropdownItem: React.FC<{
  icon: React.ComponentType<{className?: string}>;
  label: string;
  badge?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({icon: Icon, label, badge, active = false, disabled = false, onClick}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left text-xs font-medium ff-nav-item ff-focus-ring cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-[#D93025]/10 text-[#D93025]'
        : 'text-[#141B29] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
    }`}
  >
    <Icon className="w-3.5 h-3.5 shrink-0" />
    <span className="leading-snug whitespace-normal break-words flex-1 min-w-0">{label}</span>
    {badge}
  </button>
);

const ToolbarDivider: React.FC = () => (
  <div className="h-4 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-1 shrink-0" />
);

const StartScreen: React.FC<{
  hasOpenDocument: boolean;
  activeDocumentName?: string;
  recentDocs: RecentDocumentRecord[];
  vaultFiles: VaultFile[];
  vaultFolders: VaultFolder[];
  onReopenRecent: (entry: RecentDocumentRecord) => void;
  onDeleteRecent: (contentHash: string) => void;
  onOpenVaultFile: (file: VaultFile) => void;
  onCreateFolder: (
    name: string,
    color?: string,
    parentId?: string | null
  ) => Promise<VaultFolder | void>;
  onRenameFolder: (id: string, name: string, color?: string) => Promise<void>;
  onDeleteFolder: (id: string, name: string) => Promise<void>;
  onReorderFolders: (orderedIds: string[]) => Promise<void>;
  onMoveVaultFiles: (ids: string[], folderId: string | null) => Promise<void>;
  onResumeDocument: () => void;
  onOpenFiles: () => void;
  onOpenNewNotebook: () => void;
  onCreateBlank: () => void;
  onOpenSample: () => void;
  onOpenSampleForm: () => void;
  onOpenLibrary: () => void;
  onOpenUserGuide?: () => void;
  onGoStudio: (studio: RibbonTab) => void;
  notebooks?: StudyNotebook[];
  activeNotebookId?: string | null;
  onOpenNotebook?: (id: string) => void;
  onCreateNotebook?: (template?: StudyNoteTemplate) => void;
  onDeleteNotebook?: (id: string) => void;
  onImportNotebooks?: (
    notebooks: StudyNotebook[],
    mode: 'merge' | 'copy'
  ) => Promise<void> | void;
  onWorkbookFolderChanged?: (folder: VaultFolder) => Promise<void> | void;
  onNotify?: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}> = ({
  hasOpenDocument,
  activeDocumentName,
  recentDocs,
  vaultFiles,
  vaultFolders,
  onReopenRecent,
  onDeleteRecent,
  onOpenVaultFile,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onReorderFolders,
  onMoveVaultFiles,
  onResumeDocument,
  onOpenFiles,
  onOpenNewNotebook,
  onCreateBlank,
  onOpenSample,
  onOpenSampleForm,
  onOpenLibrary,
  onOpenUserGuide,
  onGoStudio,
  notebooks = [],
  activeNotebookId,
  onOpenNotebook,
  onCreateNotebook,
  onDeleteNotebook,
  onImportNotebooks,
  onWorkbookFolderChanged,
  onNotify,
}) => {
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [confirmDeleteFolder, setConfirmDeleteFolder] =
    useState<ConfirmDeleteFolderState | null>(null);

  const pdfVaultFiles = useMemo(
    () => vaultFiles.filter((f) => f.extension === 'pdf'),
    [vaultFiles]
  );

  const explorerItems = useMemo(
    () =>
      pdfVaultFiles.map((f) => ({
        ...f,
        sizeBytes: f.size,
      })),
    [pdfVaultFiles]
  );

  const reconciledRecents = useMemo(
    () => reconcileRecentDocumentsList(recentDocs, pdfVaultFiles),
    [recentDocs, pdfVaultFiles]
  );

  const recentItemIds = useMemo(() => {
    const hashSet = new Set(reconciledRecents.map((r) => r.contentHash));
    const idSet = new Set(
      reconciledRecents
        .map((r) => r.vaultFileId)
        .filter((id): id is string => Boolean(id))
    );
    return pdfVaultFiles
      .filter((f) => idSet.has(f.id) || (f.contentHash && hashSet.has(f.contentHash)))
      .map((f) => f.id);
  }, [reconciledRecents, pdfVaultFiles]);

  const folderNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const fl of vaultFolders) m.set(fl.id, fl.name);
    return m;
  }, [vaultFolders]);

  const recentFolderByDoc = useMemo(() => {
    const byId = new Map(pdfVaultFiles.map((f) => [f.id, f]));
    const byHash = new Map<string, (typeof pdfVaultFiles)[number]>();
    for (const f of pdfVaultFiles) {
      if (f.contentHash && !byHash.has(f.contentHash)) byHash.set(f.contentHash, f);
    }
    return (doc: RecentDocumentRecord): string => {
      const match =
        (doc.vaultFileId ? byId.get(doc.vaultFileId) : undefined) ??
        byHash.get(doc.contentHash);
      if (!match?.folderId) return 'Not in a folder';
      return folderNameById.get(match.folderId) ?? 'Not in a folder';
    };
  }, [pdfVaultFiles, folderNameById]);

  const duplicateRecentNameCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of reconciledRecents) {
      const k = formatShortFileName(doc.name).toLowerCase();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return counts;
  }, [reconciledRecents]);

  return (
    <div className="flex-1 overflow-auto flex items-start justify-center px-3 sm:px-5 py-5 sm:py-8">
      <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] p-4 sm:p-9 space-y-6">
        {/* Editorial Brand Header */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img src="./icon.svg" alt="FolioForge" className="w-7 h-7 rounded-md" />
              <span
                className="text-lg font-bold tracking-tight text-[#141B29] dark:text-white"
                style={{fontFamily: 'var(--font-display)'}}
              >
                FolioForge
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenUserGuide && (
                <button
                  type="button"
                  data-testid="start-screen-user-guide-btn"
                  onClick={onOpenUserGuide}
                  className="px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] hover:border-[#D93025] text-[11px] font-semibold text-[#334155] dark:text-slate-200 hover:text-[#D93025] inline-flex items-center gap-1.5 ff-btn-press ff-focus-ring cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>User Guide</span>
                </button>
              )}
              <span
                data-testid="start-screen-version-badge"
                className="px-2 py-0.5 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] font-mono text-[11px] font-semibold text-[#475569] dark:text-slate-300"
              >
                FolioForge v1.0
              </span>
            </div>
          </div>
          <h1
            className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#141B29] dark:text-white leading-snug"
            style={{fontFamily: 'var(--font-display)'}}
          >
            Read, highlight, and write notebooks locally.
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Drop any PDF into this window or start a fresh Notebook PDF. Files stay on your device and work 100% offline.
          </p>
        </div>

        {/* Primary Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenFiles}
            className="h-10 px-4.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs hover:shadow-sm ff-btn-press ff-focus-ring cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open Local PDF</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewNotebook}
            className="h-10 px-4 rounded-lg border border-[#D93025]/50 bg-[#D93025]/[0.06] hover:bg-[#D93025]/[0.12] text-sm font-semibold text-[#D93025] inline-flex items-center gap-2 ff-btn-press ff-focus-ring cursor-pointer"
          >
            <BookPlus className="w-4 h-4" />
            <span>New Notebook PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setNewFolderOpen((v) => !v)}
            className="h-10 px-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:border-[#D93025] text-sm font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-2 ff-btn-press ff-focus-ring cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-[#D93025]" />
            <span>+ New Folder</span>
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            className="h-10 px-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:border-[#94A3B8] dark:hover:border-slate-500 text-sm font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-2 ff-btn-press ff-focus-ring cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
            <span>File Library</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const el = document.querySelector('[data-notebooks-shelf="true"]');
              if (el) {
                el.scrollIntoView({behavior: 'smooth', block: 'start'});
              }
            }}
            className="h-10 px-3.5 rounded-lg border border-[#0F766E]/35 dark:border-teal-500/35 bg-[#F0FDFA] dark:bg-[#0D1E1D] hover:border-[#0F766E] text-sm font-semibold text-[#0F766E] dark:text-teal-300 inline-flex items-center gap-2 ff-btn-press ff-focus-ring cursor-pointer"
          >
            <Package className="w-4 h-4" />
            <span>Notebooks &amp; Bundles ({notebooks.length})</span>
          </button>

          {hasOpenDocument && activeDocumentName && (
            <button
              type="button"
              onClick={onResumeDocument}
              className="h-10 px-3.5 rounded-lg text-sm font-medium text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] inline-flex items-center gap-1.5 ff-btn-press ff-focus-ring cursor-pointer max-w-full"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[180px]">Resume {activeDocumentName}</span>
            </button>
          )}
        </div>

        {/* Visual Notebooks Shelf + Workbook Import/Export */}
        {onOpenNotebook &&
          onCreateNotebook &&
          onDeleteNotebook &&
          onImportNotebooks &&
          onNotify && (
            <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#243044]">
              <NotebooksShelf
                notebooks={notebooks}
                activeNotebookId={activeNotebookId}
                folders={vaultFolders}
                onSelectNotebook={onOpenNotebook}
                onCreateNotebook={onCreateNotebook}
                onDeleteNotebook={onDeleteNotebook}
                onImportNotebooks={onImportNotebooks}
                onWorkbookFolderChanged={async (folder) => {
                  await onWorkbookFolderChanged?.(folder);
                  setActiveFolderId(folder.id);
                }}
                onNotify={onNotify}
              />
            </div>
          )}

        {/* Folders-First Library Organizer on Start Screen */}
        {(vaultFolders.length > 0 || pdfVaultFiles.length > 0 || newFolderOpen) && (
          <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#243044] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Folders &amp; Local Library · Not in a folder ({pdfVaultFiles.length})
              </div>
              <button
                type="button"
                onClick={() => setNewFolderOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D93025] hover:underline cursor-pointer"
              >
                <FolderPlus className="w-3 h-3" />
                <span>+ New Folder</span>
              </button>
            </div>

            <FoldersFirstExplorer
              items={explorerItems}
              folders={vaultFolders}
              recentItemIds={recentItemIds}
              activeFolderId={activeFolderId}
              onActiveFolderChange={setActiveFolderId}
              selectedIds={selectedFileIds}
              onSelectedIdsChange={setSelectedFileIds}
              newFolderOpen={newFolderOpen}
              onNewFolderOpenChange={setNewFolderOpen}
              confirmDeleteFolder={confirmDeleteFolder}
              onConfirmDeleteFolderChange={setConfirmDeleteFolder}
              showFilterChips={true}
              showFavorites={true}
              showConvertedFilter={true}
              showSort={true}
              showSize={true}
              searchPlaceholder="Search PDFs across all folders..."
              emptyLabel="No PDFs in this folder yet. Drag files onto a folder card or use Move."
              onOpenItem={(item) => onOpenVaultFile(item)}
              onMoveItems={async (ids, folderId) => {
                await onMoveVaultFiles(ids, folderId);
              }}
              onCreateFolder={async (name, color, parentId) => {
                const created = await onCreateFolder(name, color, parentId);
                return created;
              }}
              onRenameFolder={onRenameFolder}
              onDeleteFolder={onDeleteFolder}
              onReorderFolders={onReorderFolders}
            />
          </div>
        )}

        {/* Recent Documents (Microsoft Word-style) */}
        {reconciledRecents.length > 0 && (
          <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Recent Documents ({reconciledRecents.length})
              </div>
              <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                Saved locally · resumes exact page &amp; scroll spot
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044]">
              {reconciledRecents.slice(0, 12).map((doc) => (
                <div
                  key={doc.contentHash}
                  className="px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-[#F8FAFC] dark:hover:bg-[#1A2232] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onReopenRecent(doc)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-md bg-[#D93025]/10 text-[#D93025] flex items-center justify-center shrink-0">
                      {doc.isNotebookPdf ? (
                        <BookOpen className="w-3.5 h-3.5" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="text-xs font-semibold truncate text-[#141B29] dark:text-slate-100"
                          title={doc.name}
                        >
                          {formatShortFileName(doc.name)}
                        </span>
                        {doc.isNotebookPdf && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-semibold shrink-0">
                            Notebook
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono tabular-nums font-medium text-[#334155] dark:text-slate-300">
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
                            <span className="px-1.5 py-0.2 rounded border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] text-[10px] text-[#141B29] dark:text-slate-200">
                              {recentFolderByDoc(doc)}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>Edited {formatRelativeDateTime(doc.lastModifiedAt)}</span>
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecent(doc.contentHash)}
                    className="p-1.5 rounded-md text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                    title={`Remove "${doc.name}" from Recent Documents`}
                    aria-label={`Delete ${doc.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Clean Hairline Divider + Quiet Secondary Quick Actions */}
        <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#243044] space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
            Quick start &amp; tools
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(
              [
                {label: 'Blank PDF', icon: FilePlus, action: onCreateBlank},
                {label: 'Sample Guide', icon: FileText, action: onOpenSample},
                {label: 'Sample Form', icon: FileCheck2, action: onOpenSampleForm},
                {label: 'Images & PDF', icon: FileImage, action: () => onGoStudio('images')},
                {label: 'Offline OCR', icon: ScanText, action: () => onGoStudio('ocr')},
                {label: 'Scan Paper', icon: ScanLine, action: () => onGoStudio('scan')},
              ] as {
                label: string;
                icon: React.ComponentType<{className?: string}>;
                action: () => void;
              }[]
            ).map(({label, icon: Icon, action}) => (
              <button
                key={label}
                type="button"
                onClick={action}
                className="h-10 px-3 rounded-lg flex items-center gap-2 text-xs font-medium text-[#334155] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors cursor-pointer text-left"
              >
                <Icon className="w-4 h-4 text-[#64748B] dark:text-slate-400 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Calm Start Screen Footer */}
        <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#243044] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
          <span>FolioForge v1.0 · 100% local, offline-first &amp; open-source</span>
          <span>Zero cloud · Zero accounts</span>
        </div>
      </div>
    </div>
  );
};
