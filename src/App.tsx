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
  BrainCircuit,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDot,
  Columns2,
  Contrast,
  Diamond,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileCheck2,
  FileDiff,
  FileImage,
  FileOutput,
  FilePlus,
  FilePlus2,
  FileText,
  Focus,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Grid3x3,
  Hash,
  Highlighter,
  Home,
  ImagePlus,
  Info,
  Keyboard,
  Layers,
  LayoutTemplate,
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
  Package,
  PanelLeft,
  PanelTop,
  Pencil,
  PenLine,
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
  Sparkles,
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
import {FilesDrawer} from './components/FilesDrawer';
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
import {StudyNotesPanel} from './components/StudyNotesPanel';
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
import {SyncSettingsModal} from './components/SyncSettingsModal';
import {NewNotebookPdfModal} from './components/NewNotebookPdfModal';
import {PictureFormatPanel} from './components/PictureFormatPanel';
import {TableGridPickerModal} from './components/TableGridPicker';
import {ChartStudioModal} from './components/ChartStudioModal';
import {DiagramStudioModal} from './components/DiagramStudioModal';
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
import {resetAllFloatingPanelPositions} from './components/FloatingPanel';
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
  ChartData,
  CustomStampPreset,
  DiagramData,
  NoteBlock,
  TextCaseMode,
} from './types/document';
import {
  appendTemplatePageToPdf,
  createNotebookPdf,
  type NotebookOrientation,
  type NotebookPageSize,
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
  FOLDER_COLOR_PRESETS,
  importVaultFoldersSnapshot,
  listFolders,
  listSignatures,
  listStudyNotesFromDb,
  listVaultFiles,
  moveVaultFiles,
  registerPdfInVault,
  renameFolder,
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
  loadPreferences,
  savePreferences,
} from './utils/storage';
import {
  EMPTY_STYLUS_HISTORY,
  commitStylusChange,
  loadDocumentStylusStrokes,
  loadStylusSettings,
  redoStylusHistory,
  saveDocumentStylusStrokes,
  saveStylusSettings,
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

export default function App() {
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
  const [leftPanel, setLeftPanel] = useState<LeftPanelMode>('thumbnails');
  const [filesDrawerOpen, setFilesDrawerOpen] = useState(false);
  const [toolFinderOpen, setToolFinderOpen] = useState(false);
  const [sessionHistoryEntries, setSessionHistoryEntries] = useState<HistoryEntry[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [showStartScreen, setShowStartScreen] = useState(false);
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const [insertMenuPos, setInsertMenuPos] = useState<{
    top: number;
    left: number;
  }>({top: 84, left: 240});
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [moreMenuPos, setMoreMenuPos] = useState<{
    top: number;
    right: number;
  }>({top: 84, right: 12});
  const [toolbarWidth, setToolbarWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [dragHover, setDragHover] = useState(false);

  // v1.0 Persistent Session Restore, Recent Documents & New Notebook PDF Creator
  const [recentDocs, setRecentDocs] = useState<RecentDocumentRecord[]>([]);
  const [notebookModalMode, setNotebookModalMode] = useState<'none' | 'create' | 'append'>('none');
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
  const [protectSubMode, setProtectSubMode] = useState<ProtectSubMode>('encrypt');
  const [toolsSubMode, setToolsSubMode] = useState<ToolsSubMode>('compress');
  const [convertSubMode, setConvertSubMode] = useState<ConvertSubMode>('pdf-to-office');

  // Study Notes (Cornell & multi-template) offline state
  const [studyNotebooks, setStudyNotebooks] = useState<StudyNotebook[]>([]);
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);

  // Stylus Doodle (tablet Pointer Events ink) offline state
  const [stylusActive, setStylusActive] = useState(false);
  const [stylusSettings, setStylusSettings] = useState<StylusSettings>(() =>
    loadStylusSettings()
  );
  const [stylusHistory, setStylusHistory] =
    useState<StylusHistoryState>(EMPTY_STYLUS_HISTORY);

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
  const [textEditFormat, setTextEditFormat] = useState<TextEditFormatStyle>(
    DEFAULT_TEXT_EDIT_FORMAT
  );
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
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const desktopToolbarRef = useRef<HTMLDivElement | null>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;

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
      }, opts?.durationMs ?? 4200);
    },
    []
  );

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
    return () => {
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
        const startZoom = restoreOpts?.initialZoom ?? recentMatch?.zoom ?? 1.0;
        const startFitMode =
          restoreOpts?.initialFitMode ?? recentMatch?.fitMode ?? 'width';
        const startViewMode =
          restoreOpts?.initialViewMode ?? recentMatch?.viewMode ?? 'continuous';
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
        const resolvedPageIds = ensureDocumentPageIds(targetCopy.pageIds, numPages);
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

        // Register immediately in vaultDb so Start screen & Files → Library always show this PDF
        let registeredVaultId = vaultFileId;
        try {
          const registered = await registerPdfInVault({
            name,
            bytes: workingBytes,
            contentHash: resolved.contentHash,
            source: isNotebookPdf ? 'created' : markDirty ? 'created' : 'imported',
            vaultFileId,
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

  const flushSessionState = useCallback(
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
            setShowStartScreen(false);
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
      const createdInstances: TemplatePageInstance[] = [];
      for (let p = 1; p <= created.pageCount; p++) {
        const isCover = Boolean(config.includeCoverPage) && p === 1;
        const pageDef = getWritableTemplateDefinition(
          isCover ? 'blank' : config.templateId,
          customTemplates
        );
        const inst = createTemplateInstanceFromDef(pageDef, newDocKey, p, 'page');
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
      notify(
        'success',
        `Created "${created.fileName}"`,
        `${created.pageCount} writable page${created.pageCount === 1 ? '' : 's'} · saved locally to your workspace.`
      );
    },
    [customTemplates, logHistory, notify, openPdfBytesInTab]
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
      toastOpts?: {actionLabel?: string; onAction?: () => void; durationMs?: number}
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
        const reboundTemplates = reconciled.templateInstances.map((inst) => ({
          ...inst,
          docKey: newDocKey,
          updatedAt: Date.now(),
        }));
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
        count: options.count,
        afterPageNumber:
          options.insertPosition === 'after-current' ? cur.currentPage : undefined,
      });
      const newDocKey = docPositionKey(cur.name, res.bytes.byteLength);
      const migrated: TemplatePageInstance[] = [];
      for (const existing of docTemplateInstances) {
        const shiftedPage =
          options.insertPosition === 'after-current' &&
          existing.pageNumber > cur.currentPage
            ? existing.pageNumber + options.count
            : existing.pageNumber;
        const updated = {
          ...existing,
          docKey: newDocKey,
          pageNumber: shiftedPage,
          updatedAt: Date.now(),
        };
        await saveTemplateInstance(updated);
        migrated.push(updated);
      }
      const pageDef = getWritableTemplateDefinition(
        options.templateId,
        customTemplates
      );
      for (let i = 0; i < options.count; i++) {
        const pNum = res.insertedAtPage + i;
        const inst = createTemplateInstanceFromDef(pageDef, newDocKey, pNum, 'page');
        await saveTemplateInstance(inst);
        migrated.push(inst);
      }
      setDocTemplateInstances(migrated);
      const insertAfter =
        options.insertPosition === 'after-current' ? cur.currentPage : cur.numPages;
      replaceActiveTabBytes(
        res.bytes,
        res.pageCount,
        `Added ${options.count} ${options.templateId} page${options.count === 1 ? '' : 's'}`,
        false,
        {kind: 'insert', afterPage: insertAfter, count: options.count}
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
      docTemplateInstances,
      notify,
      replaceActiveTabBytes,
      updateActiveTab,
    ]
  );

  // Annotation mutations with full undo/redo stack (blocked in read-only Original view)
  const handleAddAnnotation = useCallback(
    (ann: PdfAnnotation) => {
      if (!activeTabId) return;
      const cur = tabs.find((t) => t.id === activeTabId);
      if (cur?.copyViewMode === 'original') {
        notify('info', 'Viewing read-only Original', 'Switch to "My copy" to save edits.');
        return;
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
    [activeTabId, notify, tabs]
  );

  const handleUpdateAnnotation = useCallback(
    (id: string, patch: Partial<PdfAnnotation>) => {
      if (!activeTabId) return;
      const cur = tabs.find((t) => t.id === activeTabId);
      if (cur?.copyViewMode === 'original') return;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTabId
            ? {
                ...t,
                annotations: t.annotations.map((a) =>
                  a.id === id ? {...a, ...patch} : a
                ),
                isDirty: true,
              }
            : t
        )
      );
    },
    [activeTabId, tabs]
  );

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      if (!activeTabId) return;
      const cur = tabs.find((t) => t.id === activeTabId);
      if (cur?.copyViewMode === 'original') return;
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
    [activeTabId, tabs]
  );

  const handleDeleteAnnotations = useCallback(
    (ids: string[]) => {
      if (!activeTabId || ids.length === 0) return;
      const cur = tabs.find((t) => t.id === activeTabId);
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
    [activeTabId, tabs]
  );

  const handleRepairPageLayout = useCallback(
    (pageNumber: number | null) => {
      if (!activeTabId) return;
      const cur = tabsRef.current.find((t) => t.id === activeTabId);
      if (!cur || cur.copyViewMode === 'original') return;
      const pageIds = ensureDocumentPageIds(cur.pageIds, cur.numPages);
      const repaired = repairPageLayout(
        pageNumber,
        pageIds,
        cur.annotations,
        cur.pageReflowShifts
      );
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
      notify(
        'success',
        pageNumber ? `Repaired Page ${pageNumber} layout` : 'Repaired document layout',
        repaired.removedOrphans > 0 || repaired.repairedShifts > 0
          ? `Cleaned ${repaired.removedOrphans} orphan edit(s) and rebuilt ${repaired.repairedShifts} shift band(s).`
          : 'All cover patches and shifts are cleanly aligned.'
      );
    },
    [activeTabId, notify]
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
    if (activeTab.undoStack.length === 0) return;
    const prevAnns = activeTab.undoStack[activeTab.undoStack.length - 1];
    updateActiveTab({
      annotations: prevAnns,
      undoStack: activeTab.undoStack.slice(0, -1),
      redoStack: [...activeTab.redoStack, activeTab.annotations],
    });
  }, [activeTab, updateActiveTab]);

  const handleRedo = useCallback(() => {
    if (!activeTab || activeTab.redoStack.length === 0) return;
    const nextAnns = activeTab.redoStack[activeTab.redoStack.length - 1];
    updateActiveTab({
      annotations: nextAnns,
      redoStack: activeTab.redoStack.slice(0, -1),
      undoStack: [...activeTab.undoStack, activeTab.annotations],
    });
  }, [activeTab, updateActiveTab]);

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
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      for (const file of Array.from(fileList)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await openPdfBytesInTab(file.name, bytes, false);
      }
      if (ribbonTab === 'images') {
        setRibbonTab('home');
      }
    },
    [openPdfBytesInTab, ribbonTab]
  );

  const handleCreateBlankPdf = useCallback(
    async (size: Exclude<PageSizeKey, 'Fit'>, pageCount: number) => {
      const bytes = await createBlankPdf(size, pageCount);
      await openPdfBytesInTab(`Blank-${size}.pdf`, bytes, true);
      setRibbonTab('home');
      logHistory('Create Blank PDF', `${size} (${pageCount}p)`, `Blank-${size}.pdf`, 0, bytes.byteLength);
      notify('success', `Created blank ${size} PDF`, `${pageCount} page(s)`);
    },
    [openPdfBytesInTab, logHistory, notify]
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

  // Close Insert & Edit dropdown on outside pointerdown
  useEffect(() => {
    if (!insertMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        insertMenuRef.current &&
        !insertMenuRef.current.contains(e.target as Node)
      ) {
        setInsertMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [insertMenuOpen]);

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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const inInput =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setToolFinderOpen((v) => !v);
        return;
      }

      // Close ONLY the current PDF tab: Alt+W, Ctrl+Alt+W, or (when Keyboard Lock is active) Ctrl+W
      if (
        activeTab &&
        !showStartScreen &&
        isTabCloseShortcut(e, ctrlWLockGranted && ctrlWCapability.ctrlWInterceptable)
      ) {
        e.preventDefault();
        closeTab(activeTab.id);
        return;
      }

      // Reopen most recently closed PDF tab: Alt+Shift+T
      if (isReopenClosedTabShortcut(e)) {
        e.preventDefault();
        void reopenClosedTab();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (ribbonTab !== 'page' && ribbonTab !== 'images' && activeTab && !showStartScreen) {
          e.preventDefault();
          setSearchOpen(true);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (activeTab) {
          e.preventDefault();
          void handleDownloadActivePdf();
        }
      } else if ((e.ctrlKey || e.metaKey) && !inInput && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (stylusActive) {
          if (e.shiftKey) {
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
          }
        } else if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !inInput && e.key.toLowerCase() === 'f') {
        if (activeTab && !showStartScreen) {
          e.preventDefault();
          setFocusMode((v) => !v);
        }
      } else if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !inInput &&
        activeTab &&
        !showStartScreen &&
        ['home', 'comment', 'edit', 'fillsign'].includes(ribbonTab) &&
        e.key.toLowerCase() === 'l'
      ) {
        e.preventDefault();
        setLaserActive((prev) => {
          const next = !prev;
          if (next) {
            setStylusActive(false);
            setActiveTool('select');
          }
          return next;
        });
      } else if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        activeTab &&
        !showStartScreen &&
        e.key.toLowerCase() === 'n'
      ) {
        e.preventDefault();
        setQuickCaptureOpen(true);
      } else if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !inInput &&
        activeTab &&
        !showStartScreen &&
        ['home', 'comment', 'edit', 'fillsign'].includes(ribbonTab) &&
        e.key.toLowerCase() === 'd'
      ) {
        e.preventDefault();
        setDoubtPopoverOpen((v) => !v);
      } else if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !inInput &&
        e.key === '?'
      ) {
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
        if (e.key === 'ArrowRight') {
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
        } else if (e.key === 'ArrowLeft') {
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
      setStylusActive((prev) => {
        const next = !prev;
        if (next) {
          setLaserActive(false);
          setOcclusionMode('off');
          setSnipModeActive(false);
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

  // Load autosaved Stylus Doodle ink whenever active document changes
  useEffect(() => {
    if (!activeDocKey) {
      setStylusHistory(EMPTY_STYLUS_HISTORY);
      return;
    }
    const legacyNb = loadNotebookDocState(activeDocKey).inkStrokes;
    const loaded = loadDocumentStylusStrokes(activeDocKey, legacyNb);
    setStylusHistory({
      strokes: loaded,
      undoStack: [],
      redoStack: [],
    });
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
        setStylusActive(false);
        setActiveTool('select');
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
      if (next) setNotesOpen(false);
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
      setStylusSettings((prev) => {
        const next = {...prev, ...patch};
        saveStylusSettings(next);
        return next;
      });
    },
    []
  );

  const handleCommitStylusStrokes = useCallback(
    (
      surface: StylusSurface,
      pageNumber: number,
      nextPageStrokes: StylusStroke[]
    ) => {
      setStylusHistory((prev) => {
        const others = prev.strokes.filter(
          (s) => !(s.surface === surface && s.pageNumber === pageNumber)
        );
        const merged = [...others, ...nextPageStrokes];
        if (activeDocKey) {
          saveDocumentStylusStrokes(activeDocKey, merged);
        }
        return commitStylusChange(prev, merged);
      });
      if (surface === 'pdf') {
        updateActiveTab({isDirty: true});
      }
      if (notePowerStore.feel.penSound) {
        playSubtleTactileSound('pen-tick');
      }
    },
    [activeDocKey, updateActiveTab, notePowerStore.feel.penSound]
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
    setStylusHistory((prev) => {
      const next = undoStylusHistory(prev);
      if (activeDocKey) saveDocumentStylusStrokes(activeDocKey, next.strokes);
      return next;
    });
  }, [activeDocKey]);

  const handleRedoStylus = useCallback(() => {
    setStylusHistory((prev) => {
      const next = redoStylusHistory(prev);
      if (activeDocKey) saveDocumentStylusStrokes(activeDocKey, next.strokes);
      return next;
    });
  }, [activeDocKey]);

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
    },
    [
      notebookApplyScope,
      activeDocKey,
      globalNotebookTheme,
      fileNotebookOverrides,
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
    const def = sanitizeNotebookTheme(DEFAULT_NOTEBOOK_THEME);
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

  const handleToggleNotes = useCallback(() => {
    setNotesOpen((prev) => {
      const next = !prev;
      if (next) setStudyModeOpen(false);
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
      const saved = await saveTemplateInstance(inst);
      setDocTemplateInstances((prev) => {
        const idx = prev.findIndex((i) => i.id === saved.id);
        if (idx >= 0) {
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
      const nextList: TemplatePageInstance[] = [];
      let matched = false;
      for (const existing of docTemplateInstances) {
        if (existing.id === inst.id) {
          matched = true;
          const bound: TemplatePageInstance = {
            ...inst,
            docKey: newDocKey,
            pageNumber: insertedPage,
            placement: 'page',
            updatedAt: Date.now(),
          };
          await saveTemplateInstance(bound);
          nextList.push(bound);
        } else {
          const shifted: TemplatePageInstance = {
            ...existing,
            docKey: newDocKey,
            pageNumber:
              existing.pageNumber > activeTab.currentPage
                ? existing.pageNumber + 1
                : existing.pageNumber,
            updatedAt: Date.now(),
          };
          await saveTemplateInstance(shifted);
          nextList.push(shifted);
        }
      }
      if (!matched) {
        const bound: TemplatePageInstance = {
          ...inst,
          docKey: newDocKey,
          pageNumber: insertedPage,
          placement: 'page',
          updatedAt: Date.now(),
        };
        await saveTemplateInstance(bound);
        nextList.push(bound);
      }
      setDocTemplateInstances(nextList);
      replaceActiveTabBytes(
        nextBytes,
        nextNumPages,
        `Inserted writable "${inst.title}" after Page ${activeTab.currentPage}`,
        false,
        {kind: 'insert', afterPage: activeTab.currentPage, count: 1}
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
      docTemplateInstances,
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
      handleAddAnnotation({
        id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: activeTab.currentPage,
        tool: 'diagram',
        x: 0.09,
        y: 0.14,
        w: 0.68,
        h: 0.36,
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
        linkUrl: payload.url,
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
          if (!shouldRenderTemplateOnPdfPage(inst, Boolean(activeTab.isNotebookPdf))) continue;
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
      }),
    [
      toolbarWidth,
      toolbarLayoutMode,
      isReaderRibbon,
      ribbonTab,
      activeTool,
      activeTab,
      hasPendingPdfStylusStrokes,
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
          return stylusActive || activeTool === 'ink';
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
      className="h-screen w-full max-w-full min-w-0 flex flex-col overflow-hidden bg-[#ECEEF2] dark:bg-[#0D1119] text-[#141B29] dark:text-[#F1F5F9]"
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
          void handleOpenPdfFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={insertPdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          void handleInsertExternalPdf(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={insertImgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="hidden"
        onChange={(e) => {
          void handleInsertImageFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* TOP DOCUMENT TAB STRIP (Desktop/Tablet, hidden in Focus Mode) */}
      {!focusMode && (
        <header data-locked-top-bar="true" className="relative z-50 hidden md:flex w-full max-w-full min-w-0 overflow-hidden h-9 bg-[#141C2B] dark:bg-[#0A0E16] text-white items-center justify-between gap-3 px-2.5 shrink-0 select-none">
          <div className="flex items-center gap-2 min-w-0 flex-1 h-full">
            <button
              type="button"
              onClick={() => setShowStartScreen((v) => !v)}
              className="flex items-center gap-2 pr-1.5 shrink-0 rounded hover:opacity-90 transition-opacity cursor-pointer"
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

            <div className="flex items-end gap-1 h-full pt-1.5 overflow-x-auto no-scrollbar min-w-0">
              <button
                type="button"
                onClick={() => setShowStartScreen(true)}
                className={`h-full px-2 rounded-t-md flex items-center gap-1 text-[11px] transition-colors shrink-0 cursor-pointer ${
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
                    className={`group h-full max-w-48 px-2.5 rounded-t-md flex items-center gap-1.5 text-[11px] cursor-pointer transition-colors shrink-0 ${
                      isActive
                        ? 'bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 font-medium'
                        : 'bg-white/[0.08] text-slate-300 hover:bg-white/[0.14]'
                    }`}
                  >
                    <span className="truncate">{tab.name}</span>
                    {(tab.isDirty ||
                      tab.annotations.length > 0 ||
                      (isActive && hasPendingPdfStylusStrokes)) && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#D93025] shrink-0"
                        title="Unsaved changes"
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                      className={`p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer ${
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
                <div className="relative shrink-0 mb-0.5">
                  <button
                    type="button"
                    onClick={() => setRecentlyClosedMenuOpen((v) => !v)}
                    className="h-6 px-1.5 flex items-center gap-1 rounded text-[10px] text-slate-300 hover:bg-white/15 hover:text-white transition-colors shrink-0 cursor-pointer"
                    title="Recently closed tabs (Alt+Shift+T to reopen last)"
                    aria-label="Recently closed tabs"
                  >
                    <span>Closed ({recentlyClosedTabs.length})</span>
                  </button>
                  {recentlyClosedMenuOpen && (
                    <div className="fixed z-50 mt-1 w-60 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1 text-xs text-[#141B29] dark:text-slate-100">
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
                        >
                          <span className="truncate font-medium">{entry.name}</span>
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
                  <div className="fixed z-50 mt-1 w-48 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1 text-xs text-[#141B29] dark:text-slate-100">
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
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 whitespace-nowrap mr-1">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline</span>
              </span>
            )}
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setToolFinderOpen(true)}
              data-tool-finder-trigger="true"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              title="Find a tool (Ctrl+K)"
              aria-label="Find a tool (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Find a tool</span>
              <kbd className="hidden xl:inline text-[9px] font-mono px-1 py-0.5 rounded bg-white/10 text-slate-300">
                Ctrl+K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setStudyPackModalTab(activeTab ? 'export' : 'import')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              title="Export or Import .folio Offline Study Packs & PWA status"
              aria-label="Study Packs (.folio)"
            >
              <Package className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Study Pack</span>
            </button>
            {activeTab && !showStartScreen && isReaderRibbon && (
              <button
                type="button"
                onClick={() => setFocusMode(true)}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                title="Focus Mode (Shift+F)"
                aria-label="Enter Focus Mode"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Focus</span>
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
        <div className="relative z-40 bg-white dark:bg-[#151C28] border-b border-[#E2E8F0] dark:border-[#243044] shrink-0 select-none">
          {/* Mobile Compact Header (< 768px) */}
          <div className="flex md:hidden h-11 px-2.5 items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setShowStartScreen((v) => !v)}
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Start Screen"
              >
                <img src="./icon.svg" alt="FolioForge" className="w-5 h-5 rounded-xs" />
              </button>
              <span className="text-xs font-semibold truncate text-[#141B29] dark:text-slate-100">
                {activeTab && !showStartScreen ? activeTab.name : 'FolioForge'}
              </span>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {!isOnline && (
                <span className="p-1.5 text-amber-600 dark:text-amber-300" title="Offline">
                  <WifiOff className="w-4 h-4" />
                </span>
              )}
              {activeTab && activeTab.undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 cursor-pointer"
                  aria-label="Undo"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
              )}
              {activeTab && totalPendingPdfAnnotations > 0 && (
                <button
                  type="button"
                  onClick={() => void handleApplyAnnotationsToPdf()}
                  className="h-7 px-2.5 rounded-lg bg-[#D93025] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Save ({totalPendingPdfAnnotations})
                </button>
              )}
              {activeTab && !showStartScreen && isReaderRibbon && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleNotes}
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      notesOpen
                        ? 'bg-[#D93025]/10 text-[#D93025]'
                        : 'text-[#5A6578] dark:text-slate-300'
                    }`}
                    aria-label="Study Notes"
                    title="Study Notes"
                  >
                    <BookOpen className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleStudyMode}
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      studyModeOpen || sprintState.active
                        ? 'bg-[#D93025]/10 text-[#D93025]'
                        : 'text-[#5A6578] dark:text-slate-300'
                    }`}
                    aria-label="Study Mode"
                    title="Study Mode (Sprint, Battle, Occlusion)"
                  >
                    <BookOpenCheck className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleLaser}
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      laserActive
                        ? 'bg-[#D93025]/10 text-[#D93025]'
                        : 'text-[#5A6578] dark:text-slate-300'
                    }`}
                    aria-label="Laser Pointer"
                    title="Laser Pointer (L)"
                  >
                    <CircleDot className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplateModalOpen(true)}
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      templateModalOpen
                        ? 'bg-[#D93025]/10 text-[#D93025]'
                        : 'text-[#5A6578] dark:text-slate-300'
                    }`}
                    aria-label="Templates Studio"
                    title="17 Study Templates"
                  >
                    <LayoutTemplate className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExamModalTab('cheatsheet')}
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      examModalTab !== 'none' || splitScreenOpen || snipModeActive
                        ? 'bg-[#D93025]/10 text-[#D93025]'
                        : 'text-[#5A6578] dark:text-slate-300'
                    }`}
                    aria-label="Exam Power Tools"
                    title="Cheat Sheet, Global Search, Split-Screen & Snips"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusMode(true)}
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 cursor-pointer"
                    aria-label="Focus Mode"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setToolFinderOpen(true)}
                data-tool-finder-trigger="true"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 cursor-pointer"
                aria-label="Find a tool"
                title="Find a tool (Ctrl+K)"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setStudyPackModalTab(activeTab ? 'export' : 'import')}
                className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                  studyPackModalTab !== 'none'
                    ? 'bg-[#D93025]/10 text-[#D93025]'
                    : 'text-[#5A6578] dark:text-slate-300'
                }`}
                aria-label="Study Packs (.folio)"
                title="Study Packs (.folio) & Offline PWA"
              >
                <Package className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleThemeQuick}
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 cursor-pointer"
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
            className="hidden md:flex w-full max-w-full min-w-0 h-11 px-2.5 items-center justify-between gap-2 overflow-hidden"
          >
            {/* Group 1: File CTA + Visible File & History Actions */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setFilesDrawerOpen(true)}
                className="h-8 inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white bg-[#D93025] hover:bg-[#B9261C] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Menu className="w-3.5 h-3.5" />
                <span>Files</span>
              </button>

              {(isToolbarItemVisible('download') ||
                isToolbarItemVisible('saveVault') ||
                isToolbarItemVisible('print') ||
                isToolbarItemVisible('undo') ||
                isToolbarItemVisible('redo')) && <ToolbarDivider />}

              {isToolbarItemVisible('download') && (
                <ToolbarIconBtn
                  icon={Download}
                  title="Download PDF (Ctrl+S)"
                  disabled={!activeTab}
                  onClick={() => void handleDownloadActivePdf()}
                />
              )}
              {isToolbarItemVisible('saveVault') && (
                <ToolbarIconBtn
                  icon={Save}
                  title="Save to Local Library"
                  disabled={!activeTab}
                  onClick={() => void handleSaveActiveToVault()}
                />
              )}
              {isToolbarItemVisible('print') && (
                <ToolbarIconBtn
                  icon={Printer}
                  title="Print PDF"
                  disabled={!activeTab}
                  onClick={() => void handlePrintActivePdf()}
                />
              )}

              {(isToolbarItemVisible('download') ||
                isToolbarItemVisible('saveVault') ||
                isToolbarItemVisible('print')) &&
                (isToolbarItemVisible('undo') || isToolbarItemVisible('redo')) && (
                  <ToolbarDivider />
                )}

              {isToolbarItemVisible('undo') && (
                <ToolbarIconBtn
                  icon={Undo2}
                  title="Undo (Ctrl+Z)"
                  disabled={!activeTab || activeTab.undoStack.length === 0}
                  onClick={handleUndo}
                />
              )}
              {isToolbarItemVisible('redo') && (
                <ToolbarIconBtn
                  icon={Redo2}
                  title="Redo (Ctrl+Shift+Z)"
                  disabled={!activeTab || activeTab.redoStack.length === 0}
                  onClick={handleRedo}
                />
              )}
            </div>

            {/* Group 2: Contextual Tools for Active Workspace (NO horizontal clipping; Highlight ALWAYS visible) */}
            <div className="flex items-center gap-1 min-w-0 flex-1 justify-center">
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

                  {/* Pinned: Select & Highlight are ALWAYS visible */}
                  <ToolbarIconBtn
                    icon={MousePointer2}
                    title="Select Text"
                    active={activeTool === 'select'}
                    onClick={() => setActiveTool('select')}
                  />
                  <ToolbarIconBtn
                    icon={Highlighter}
                    title="Highlight Words (line-by-line marker)"
                    active={activeTool === 'highlight'}
                    onClick={() =>
                      activeTool === 'highlight'
                        ? setActiveTool('select')
                        : pickTool('highlight', lastHighlightColorRef.current)
                    }
                  />

                  {/* Dynamic Highlighter Color Dots (4 / 5 / 6 LRU + pin + drag-reorder + expandable palette) */}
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
                          }}
                          onUpdateSettings={setHighlighterSettings}
                          onClose={() => setHighlighterPaletteOpen(false)}
                        />
                      )}
                    </div>
                  )}

                  {isToolbarItemVisible('underline') && (
                    <ToolbarIconBtn
                      icon={Underline}
                      title="Underline"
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
                  {isToolbarItemVisible('note') && (
                    <ToolbarIconBtn
                      icon={MessageSquarePlus}
                      title="Sticky Note"
                      active={activeTool === 'note'}
                      onClick={() => pickTool('note', '#F59E0B')}
                    />
                  )}
                  {isToolbarItemVisible('text') && (
                    <ToolbarIconBtn
                      icon={Type}
                      title="Add Text"
                      active={activeTool === 'text'}
                      onClick={() => pickTool('text', '#141B29')}
                    />
                  )}
                  {isToolbarItemVisible('ink') && (
                    <ToolbarIconBtn
                      icon={PenLine}
                      title="Stylus Doodle (Pen, Pencil, Highlighter, Eraser, Lasso)"
                      active={stylusActive || activeTool === 'ink'}
                      onClick={() => pickTool('ink', '#141B29')}
                    />
                  )}
                  {isToolbarItemVisible('laser') && (
                    <ToolbarIconBtn
                      icon={CircleDot}
                      title="Laser Pointer (L) — Dot, Fading Trail & Reading-Line Bar"
                      active={laserActive}
                      onClick={handleToggleLaser}
                    />
                  )}

                  {/* Consolidated Insert, Shapes, Stamps, Forms & Signatures Menu */}
                  {isToolbarItemVisible('insert') && (
                    <div ref={insertMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          if (!insertMenuOpen) {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const menuWidth = 256;
                            const clampedLeft = Math.max(
                              8,
                              Math.min(
                                rect.left,
                                window.innerWidth - menuWidth - 8
                              )
                            );
                            setInsertMenuPos({
                              top: rect.bottom + 6,
                              left: clampedLeft,
                            });
                          }
                          setMoreMenuOpen(false);
                          setInsertMenuOpen((v) => !v);
                        }}
                        className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
                            'signature',
                            'chart',
                            'hyperlink',
                            'equation',
                            'check',
                            'cross',
                            'dot',
                          ].includes(activeTool)
                            ? 'bg-[#D93025]/10 text-[#D93025]'
                            : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                        }`}
                        title="Insert Pictures, Tables, Charts, Shapes, Icons, Equations, Links & Sign"
                        aria-expanded={insertMenuOpen}
                      >
                        <span>Insert</span>
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>

                      {insertMenuOpen && (
                        <div
                          style={{
                            top: `${insertMenuPos.top}px`,
                            left: `${insertMenuPos.left}px`,
                            maxHeight: `calc(100vh - ${insertMenuPos.top + 48}px)`,
                          }}
                          className="fixed z-50 w-72 overflow-y-auto rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1.5 text-xs ff-popup-enter"
                        >
                          <div className="px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Pictures, Tables &amp; Charts
                          </div>
                          <div className="grid grid-cols-2 gap-0.5 mb-1.5">
                            <DropdownItem
                              icon={ImagePlus}
                              label="Picture (File)"
                              active={activeTool === 'image'}
                              onClick={() => {
                                setInsertMenuOpen(false);
                                insertImgInputRef.current?.click();
                              }}
                            />
                            <DropdownItem
                              icon={Scissors}
                              label="Region Snip"
                              active={snipModeActive}
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setSnipModeActive((v) => !v);
                              }}
                            />
                            <DropdownItem
                              icon={Table2}
                              label="Table (10×10)"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setTableGridOpen(true);
                              }}
                            />
                            <DropdownItem
                              icon={BarChart3}
                              label="Chart Studio"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setChartModalState({open: true, initialChart: null});
                              }}
                            />
                            <DropdownItem
                              icon={GitBranch}
                              label="Diagram Studio"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setDiagramModalState({open: true, initialDiagram: null});
                              }}
                            />
                          </div>

                          <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
                          <div className="px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Shapes &amp; Local Icons
                          </div>
                          <div className="grid grid-cols-2 gap-0.5 mb-1.5">
                            <DropdownItem
                              icon={Square}
                              label="Area Box"
                              active={activeTool === 'area'}
                              onClick={() => pickTool('area', '#F59E0B')}
                            />
                            <DropdownItem
                              icon={Minus}
                              label="Line"
                              active={activeTool === 'line'}
                              onClick={() => pickTool('line', '#D93025')}
                            />
                            <DropdownItem
                              icon={ArrowRight}
                              label="Arrow"
                              active={activeTool === 'arrow'}
                              onClick={() => pickTool('arrow', '#D93025')}
                            />
                            <DropdownItem
                              icon={Square}
                              label="Rectangle"
                              active={activeTool === 'rect'}
                              onClick={() => pickTool('rect', '#D93025')}
                            />
                            <DropdownItem
                              icon={Circle}
                              label="Oval"
                              active={activeTool === 'oval'}
                              onClick={() => pickTool('oval', '#2563EB')}
                            />
                            <DropdownItem
                              icon={Triangle}
                              label="Triangle"
                              active={activeTool === 'triangle'}
                              onClick={() => pickTool('triangle', '#2563EB')}
                            />
                            <DropdownItem
                              icon={Diamond}
                              label="Diamond"
                              active={activeTool === 'diamond'}
                              onClick={() => pickTool('diamond', '#7C3AED')}
                            />
                            <DropdownItem
                              icon={MessageCircle}
                              label="Callout"
                              active={activeTool === 'callout'}
                              onClick={() => pickTool('callout', '#0F766E')}
                            />
                            <DropdownItem
                              icon={Sparkles}
                              label="Icons (24)"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setInsertExtrasTab('icons');
                              }}
                            />
                          </div>

                          <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
                          <div className="px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Equations, Symbols &amp; Links
                          </div>
                          <div className="grid grid-cols-2 gap-0.5 mb-1.5">
                            <DropdownItem
                              icon={Sigma}
                              label="Equation"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setInsertExtrasTab('equation');
                              }}
                            />
                            <DropdownItem
                              icon={Hash}
                              label="Symbols"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setInsertExtrasTab('symbols');
                              }}
                            />
                            <DropdownItem
                              icon={Link2}
                              label="Hyperlink"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setInsertExtrasTab('hyperlink');
                              }}
                            />
                            <DropdownItem
                              icon={Stamp}
                              label="Stamp"
                              active={activeTool === 'stamp'}
                              onClick={() => pickTool('stamp', '#D93025')}
                            />
                          </div>

                          <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
                          <div className="px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Page Chrome &amp; Fill/Sign
                          </div>
                          <div className="grid grid-cols-2 gap-0.5">
                            <DropdownItem
                              icon={Layers}
                              label="Watermark"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setEditModal('watermark');
                              }}
                            />
                            <DropdownItem
                              icon={Hash}
                              label="Page Numbers"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setEditModal('pagenumbers');
                              }}
                            />
                            <DropdownItem
                              icon={PanelTop}
                              label="Header / Footer"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setEditModal('headerfooter');
                              }}
                            />
                            <DropdownItem
                              icon={PenTool}
                              label="New Signature"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setEditModal('signature');
                              }}
                            />
                            <DropdownItem
                              icon={Bookmark}
                              label="My Signatures"
                              active={leftPanel === 'signatures'}
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setLeftPanel(
                                  leftPanel === 'signatures'
                                    ? 'none'
                                    : 'signatures'
                                );
                              }}
                            />
                            <DropdownItem
                              icon={FileCheck2}
                              label="Fill Forms"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                setEditModal('forms');
                              }}
                            />
                            <DropdownItem
                              icon={FilePlus}
                              label="Sample Form"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                void handleOpenSampleFormPdf();
                              }}
                            />
                            <DropdownItem
                              icon={Check}
                              label="Checkmark"
                              active={activeTool === 'check'}
                              onClick={() => pickTool('check', '#141B29')}
                            />
                            <DropdownItem
                              icon={X}
                              label="Cross Mark"
                              active={activeTool === 'cross'}
                              onClick={() => pickTool('cross', '#141B29')}
                            />
                            <DropdownItem
                              icon={CircleDot}
                              label="Dot Mark"
                              active={activeTool === 'dot'}
                              onClick={() => pickTool('dot', '#141B29')}
                            />
                            <DropdownItem
                              icon={Layers}
                              label="Flatten PDF"
                              onClick={() => {
                                setInsertMenuOpen(false);
                                void handleFlattenPdf();
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(isToolbarItemVisible('rotateLeft') ||
                    isToolbarItemVisible('rotateRight') ||
                    isToolbarItemVisible('bookmark') ||
                    isToolbarItemVisible('search') ||
                    isToolbarItemVisible('comments') ||
                    isToolbarItemVisible('hideAnnotations')) && (
                    <ToolbarDivider />
                  )}

                  {isToolbarItemVisible('rotateLeft') && (
                    <ToolbarIconBtn
                      icon={RotateCcw}
                      title="Rotate Page Left"
                      onClick={() => void handleRotate(-90, 'current')}
                    />
                  )}
                  {isToolbarItemVisible('rotateRight') && (
                    <ToolbarIconBtn
                      icon={RotateCw}
                      title="Rotate Page Right"
                      onClick={() => void handleRotate(90, 'current')}
                    />
                  )}
                  {isToolbarItemVisible('bookmark') && (
                    <ToolbarIconBtn
                      icon={Bookmark}
                      title={
                        activeTab.bookmarks.includes(activeTab.currentPage)
                          ? 'Remove Bookmark'
                          : 'Bookmark Page'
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
                    isToolbarItemVisible('study') ||
                    isToolbarItemVisible('templates') ||
                    isToolbarItemVisible('examTools')) && <ToolbarDivider />}
                  {isToolbarItemVisible('notes') && (
                    <ToolbarPillBtn
                      icon={BookOpen}
                      label="Notes"
                      active={notesOpen}
                      onClick={handleToggleNotes}
                    />
                  )}
                  {isToolbarItemVisible('study') && (
                    <ToolbarPillBtn
                      icon={BookOpenCheck}
                      label="Study"
                      active={studyModeOpen || sprintState.active}
                      onClick={handleToggleStudyMode}
                    />
                  )}
                  {isToolbarItemVisible('templates') && (
                    <ToolbarIconBtn
                      icon={LayoutTemplate}
                      title="Study Templates Studio (17 original templates + custom)"
                      active={templateModalOpen}
                      onClick={() => setTemplateModalOpen(true)}
                    />
                  )}
                  {isToolbarItemVisible('examTools') && (
                    <ToolbarIconBtn
                      icon={Sparkles}
                      title="Exam Power Tools — 1-Click Cheat Sheet, Global Search, Split-Screen & Diagram Snips"
                      active={examModalTab !== 'none' || splitScreenOpen || snipModeActive}
                      onClick={() => setExamModalTab('cheatsheet')}
                    />
                  )}

                  {totalPendingPdfAnnotations > 0 && (
                    <>
                      <ToolbarDivider />
                      <button
                        type="button"
                        onClick={() => void handleApplyAnnotationsToPdf()}
                        className="h-8 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        title="Bake pending annotations & ink into PDF"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Apply ({totalPendingPdfAnnotations})</span>
                      </button>
                    </>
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
                  <span className="text-[#475569] dark:text-slate-300 font-medium whitespace-nowrap">
                    Offline OCR · English + Hindi
                  </span>
                  <ToolbarPillBtn
                    icon={ScanLine}
                    label="Scan Paper First"
                    onClick={() => selectStudio('scan')}
                  />
                </div>
              )}

              {!showStartScreen && ribbonTab === 'scan' && (
                <div className="flex items-center gap-2 text-xs shrink-0">
                  <span className="text-[#475569] dark:text-slate-300 font-medium whitespace-nowrap">
                    Offline Document Scanner
                  </span>
                  <ToolbarPillBtn
                    icon={ScanText}
                    label="Open OCR"
                    onClick={() => selectStudio('ocr')}
                  />
                </div>
              )}
            </div>

            {/* Group 3: Visible Studio Tabs + Responsive "More" Overflow Menu */}
            <div className="flex items-center gap-1 shrink-0">
              {STUDIO_ITEMS.some((s) => isToolbarItemVisible(s.id)) && (
                <nav
                  aria-label="Workspaces"
                  className="flex items-center gap-0.5 shrink-0 pl-2 border-l border-[#E2E8F0] dark:border-[#243044]"
                >
                  {STUDIO_ITEMS.filter((s) => isToolbarItemVisible(s.id)).map(
                    (studio) => {
                      const active =
                        !showStartScreen &&
                        (studio.tab === 'home'
                          ? isReaderRibbon
                          : ribbonTab === studio.tab);
                      return (
                        <button
                          key={studio.id}
                          type="button"
                          onClick={() => selectStudio(studio.tab)}
                          className={`h-8 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'text-[#D93025] bg-[#D93025]/8'
                              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#141B29] dark:hover:text-white'
                          }`}
                          style={{fontFamily: 'var(--font-display)'}}
                        >
                          {studio.label}
                        </button>
                      );
                    }
                  )}
                </nav>
              )}

              {toolbarLayout.showMoreButton && (
                <div ref={moreMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    data-toolbar-more-button="true"
                    onClick={(e) => {
                      if (!moreMenuOpen) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const menuW = Math.min(288, window.innerWidth - 16);
                        const idealRight = Math.max(8, window.innerWidth - rect.right);
                        const clampedRight = Math.min(
                          idealRight,
                          Math.max(8, window.innerWidth - menuW - 8)
                        );
                        setMoreMenuPos({
                          top: Math.min(rect.bottom + 6, Math.max(48, window.innerHeight - 160)),
                          right: clampedRight,
                        });
                      }
                      setInsertMenuOpen(false);
                      setMoreMenuOpen((v) => !v);
                    }}
                    className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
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
                    <ChevronDown className="w-3 h-3 opacity-75" />
                  </button>

                  {moreMenuOpen && (
                    <div
                      data-toolbar-more-menu="true"
                      style={{
                        top: `${moreMenuPos.top}px`,
                        right: `${moreMenuPos.right}px`,
                        maxWidth: 'calc(100vw - 16px)',
                        maxHeight: `calc(100vh - ${moreMenuPos.top + 48}px)`,
                      }}
                      className="fixed z-50 w-72 overflow-y-auto rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-2 text-xs ff-popup-enter space-y-2"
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
                                active={stylusActive || activeTool === 'ink'}
                                onClick={() => {
                                  pickTool('ink', '#141B29');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('laser') && (
                              <DropdownItem
                                icon={CircleDot}
                                label="Laser Pointer (L)"
                                active={laserActive}
                                onClick={() => {
                                  handleToggleLaser();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('notes') && (
                              <DropdownItem
                                icon={BookOpen}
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
                            {toolbarLayout.overflowIds.includes('templates') && (
                              <DropdownItem
                                icon={LayoutTemplate}
                                label="Templates (17)"
                                active={templateModalOpen}
                                onClick={() => {
                                  setTemplateModalOpen(true);
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('examTools') && (
                              <DropdownItem
                                icon={Sparkles}
                                label="Exam Power Tools"
                                active={examModalTab !== 'none' || splitScreenOpen || snipModeActive}
                                onClick={() => {
                                  setExamModalTab('cheatsheet');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('search') && (
                              <DropdownItem
                                icon={Search}
                                label="Find Text"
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
                            {toolbarLayout.overflowIds.includes('rotateLeft') && (
                              <DropdownItem
                                icon={RotateCcw}
                                label="Rotate Left"
                                onClick={() => {
                                  void handleRotate(-90, 'current');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('rotateRight') && (
                              <DropdownItem
                                icon={RotateCw}
                                label="Rotate Right"
                                onClick={() => {
                                  void handleRotate(90, 'current');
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
                                icon={FilePlus2}
                                label="+ Add Page (Template)"
                                onClick={() => {
                                  setNotebookModalMode('append');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            <DropdownItem
                              icon={BookPlus}
                              label="New Notebook PDF"
                              onClick={() => {
                                setNotebookModalMode('create');
                                setMoreMenuOpen(false);
                              }}
                            />
                            {activeTab && (
                              <DropdownItem
                                icon={Volume2}
                                label={readAloudOpen ? 'Close Read Aloud' : 'Read Aloud (Offline)'}
                                active={readAloudOpen}
                                onClick={() => {
                                  setReadAloudOpen((v) => !v);
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {activeTab && (
                              <>
                                <div className="my-1 border-t border-[#E2E8F0] dark:border-[#243044]" />
                                <DropdownItem
                                  icon={Focus}
                                  label="Focus Tools & Ambient"
                                  active={focusToolsOpen}
                                  onClick={() => {
                                    setFocusToolsOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={BrainCircuit}
                                  label="Revision & Memory"
                                  active={revisionMemoryOpen}
                                  onClick={() => {
                                    setRevisionMemoryOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Sparkles}
                                  label="Note Power & Feel"
                                  active={notePowerOpen}
                                  onClick={() => {
                                    setNotePowerOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={BookA}
                                  label="Reading Aids & Summary"
                                  active={readingAidsOpen}
                                  onClick={() => {
                                    setReadingAidsOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <div className="col-span-2 my-1 border-t border-[#E2E8F0] dark:border-[#243044]" />
                                <DropdownItem
                                  icon={CalendarClock}
                                  label="Due Today Queue"
                                  active={dueTodayOpen}
                                  onClick={() => {
                                    setDueTodayOpen((v) => !v);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Zap}
                                  label="Quick Capture (Alt+N)"
                                  active={quickCaptureOpen}
                                  onClick={() => {
                                    setQuickCaptureOpen(true);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Columns2}
                                  label="Split PDF + Note"
                                  active={notesOpen}
                                  onClick={() => {
                                    setNotesOpen(true);
                                    setStudyModeOpen(false);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Ruler}
                                  label="Register & Stamps"
                                  active={registerDesignerOpen}
                                  onClick={() => {
                                    setRegisterDesignerOpen(true);
                                    setMoreMenuOpen(false);
                                  }}
                                />
                                <DropdownItem
                                  icon={Presentation}
                                  label="Revision Slides"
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

                            {/* Page Organizer overflow actions */}
                            {toolbarLayout.overflowIds.includes('page:merge') && (
                              <DropdownItem
                                icon={Layers}
                                label="Merge PDFs"
                                onClick={() => {
                                  setOrganizerModal('merge');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('page:split') && (
                              <DropdownItem
                                icon={Scissors}
                                label="Split PDF"
                                disabled={!activeTab}
                                onClick={() => {
                                  setOrganizerModal('split');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('page:extract') && (
                              <DropdownItem
                                icon={FileOutput}
                                label="Extract Pages"
                                onClick={() => {
                                  void handleExtractSelected();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('page:delete') &&
                              activeTab && (
                                <DropdownItem
                                  icon={Trash2}
                                  label="Delete Pages"
                                  disabled={activeTab.numPages <= 1}
                                  onClick={() => {
                                    void handleDeleteSelected();
                                    setMoreMenuOpen(false);
                                  }}
                                />
                              )}
                            {toolbarLayout.overflowIds.includes('page:blank') && (
                              <DropdownItem
                                icon={FilePlus}
                                label="Insert Blank"
                                onClick={() => {
                                  void handleInsertBlank();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes(
                              'page:insertPdf'
                            ) && (
                              <DropdownItem
                                icon={FilePlus2}
                                label="Insert PDF"
                                onClick={() => {
                                  setMoreMenuOpen(false);
                                  insertPdfInputRef.current?.click();
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('page:resize') && (
                              <DropdownItem
                                icon={Scaling}
                                label="Resize Pages"
                                onClick={() => {
                                  setOrganizerModal('resize');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('page:rotL') && (
                              <DropdownItem
                                icon={RotateCcw}
                                label="Rotate Selected L"
                                onClick={() => {
                                  void handleRotate(-90, 'selected');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('page:rotR') && (
                              <DropdownItem
                                icon={RotateCw}
                                label="Rotate Selected R"
                                onClick={() => {
                                  void handleRotate(90, 'selected');
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                          </div>

                          {/* Overflowed Page Range picker */}
                          {toolbarLayout.overflowIds.includes('page:range') &&
                            activeTab && (
                              <div className="mt-1.5 pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044] px-1 flex items-center gap-1">
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    applyRangeSelection();
                                    setMoreMenuOpen(false);
                                  }}
                                  className="flex items-center gap-1 flex-1"
                                >
                                  <input
                                    type="text"
                                    value={rangeInput}
                                    onChange={(e) =>
                                      setRangeInput(e.target.value)
                                    }
                                    placeholder={`1-${activeTab.numPages}`}
                                    className="flex-1 min-w-0 h-7 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 text-xs font-mono text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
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
                                    if (
                                      selectedPages.length === activeTab.numPages
                                    ) {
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
                              </div>
                            )}
                        </div>
                      )}

                      {/* Expanded Insert actions when the Insert button itself is in overflow */}
                      {toolbarLayout.overflowIds.includes('insert') && (
                        <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Insert, Shapes &amp; Sign
                          </div>
                          <div className="grid grid-cols-2 gap-0.5">
                            <DropdownItem
                              icon={Square}
                              label="Area Box"
                              active={activeTool === 'area'}
                              onClick={() => {
                                pickTool('area', '#F59E0B');
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={Minus}
                              label="Line"
                              active={activeTool === 'line'}
                              onClick={() => {
                                pickTool('line', '#D93025');
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={Square}
                              label="Rectangle"
                              active={activeTool === 'rect'}
                              onClick={() => {
                                pickTool('rect', '#D93025');
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={Circle}
                              label="Oval"
                              active={activeTool === 'oval'}
                              onClick={() => {
                                pickTool('oval', '#2563EB');
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={Stamp}
                              label="Stamp"
                              active={activeTool === 'stamp'}
                              onClick={() => {
                                pickTool('stamp', '#D93025');
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={ImagePlus}
                              label="Add Image"
                              active={activeTool === 'image'}
                              onClick={() => {
                                setMoreMenuOpen(false);
                                insertImgInputRef.current?.click();
                              }}
                            />
                            <DropdownItem
                              icon={Layers}
                              label="Watermark"
                              onClick={() => {
                                setMoreMenuOpen(false);
                                setEditModal('watermark');
                              }}
                            />
                            <DropdownItem
                              icon={Hash}
                              label="Page Numbers"
                              onClick={() => {
                                setMoreMenuOpen(false);
                                setEditModal('pagenumbers');
                              }}
                            />
                            <DropdownItem
                              icon={PanelTop}
                              label="Header / Footer"
                              onClick={() => {
                                setMoreMenuOpen(false);
                                setEditModal('headerfooter');
                              }}
                            />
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
                            <DropdownItem
                              icon={Layers}
                              label="Flatten PDF"
                              onClick={() => {
                                setMoreMenuOpen(false);
                                void handleFlattenPdf();
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Overflowed File & History Actions */}
                      {toolbarLayout.overflowIds.some((id) =>
                        ['download', 'saveVault', 'print', 'undo', 'redo'].includes(
                          id
                        )
                      ) && (
                        <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            File &amp; History
                          </div>
                          <div className="grid grid-cols-2 gap-0.5">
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
                            {toolbarLayout.overflowIds.includes('undo') && (
                              <DropdownItem
                                icon={Undo2}
                                label="Undo"
                                disabled={
                                  !activeTab || activeTab.undoStack.length === 0
                                }
                                onClick={() => {
                                  handleUndo();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                            {toolbarLayout.overflowIds.includes('redo') && (
                              <DropdownItem
                                icon={Redo2}
                                label="Redo"
                                disabled={
                                  !activeTab || activeTab.redoStack.length === 0
                                }
                                onClick={() => {
                                  handleRedo();
                                  setMoreMenuOpen(false);
                                }}
                              />
                            )}
                          </div>
                        </div>
                      )}

                      {/* Overflowed Workspaces */}
                      {STUDIO_ITEMS.some((s) =>
                        toolbarLayout.overflowIds.includes(s.id)
                      ) && (
                        <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Workspaces
                          </div>
                          <div className="grid grid-cols-2 gap-0.5">
                            {STUDIO_ITEMS.filter((s) =>
                              toolbarLayout.overflowIds.includes(s.id)
                            ).map((studio) => {
                              const active =
                                !showStartScreen &&
                                (studio.tab === 'home'
                                  ? isReaderRibbon
                                  : ribbonTab === studio.tab);
                              return (
                                <button
                                  key={studio.id}
                                  type="button"
                                  onClick={() => selectStudio(studio.tab)}
                                  className={`w-full px-2 py-1.5 rounded-lg text-left text-xs font-semibold transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#D93025]/10 text-[#D93025]'
                                      : 'text-[#141B29] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                                  }`}
                                  style={{fontFamily: 'var(--font-display)'}}
                                >
                                  {studio.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Run 3D: View & Document Studio Controls (zero top-bar overflow) */}
                      {activeTab && (
                        <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            View &amp; Document
                          </div>
                          <div className="grid grid-cols-2 gap-0.5">
                            <DropdownItem
                              icon={FileText}
                              label="Word Count"
                              onClick={() => {
                                setDocStatsOpen(true);
                                setMoreMenuOpen(false);
                              }}
                            />
                            <DropdownItem
                              icon={activeTab.hideInk ? Eye : EyeOff}
                              label={activeTab.hideInk ? 'Show Ink' : 'Hide Ink'}
                              active={Boolean(activeTab.hideInk)}
                              onClick={() => {
                                updateActiveTab({hideInk: !activeTab.hideInk});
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
                              icon={ArrowRightLeft}
                              label="Split View"
                              active={splitScreenOpen}
                              onClick={() => {
                                setSplitScreenOpen((v) => !v);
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
                              icon={Keyboard}
                              label="Shortcuts (?)"
                              active={shortcutsOpen}
                              onClick={() => {
                                setShortcutsOpen(true);
                                setMoreMenuOpen(false);
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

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
            onCreateFolder={async (name, color) => {
              const created = await createFolder(name, color);
              await refreshVaultLibrary();
              notify('success', `Created folder "${created.name}"`);
            }}
            onRenameFolder={async (id, name, color) => {
              await renameFolder(id, name, color);
              await refreshVaultLibrary();
              notify('success', `Renamed folder to "${name}"`);
            }}
            onDeleteFolder={async (id, name) => {
              await deleteFolder(id);
              await refreshVaultLibrary();
              notify('info', `Deleted folder "${name}"`, 'All PDFs moved safely back to All Files.');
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
                  : 'All Files';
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
            onOpenPdfInNewTab={async (name, bytes) => {
              await openPdfBytesInTab(name, bytes, true);
              logHistory('Offline OCR → Searchable PDF', activeTab?.name ?? 'Images', name, activeTab?.bytes.byteLength ?? 0, bytes.byteLength);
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
            onCreateFolder={async (name, color) => {
              const created = await createFolder(name, color);
              await refreshVaultLibrary();
              notify('success', `Created folder "${created.name}"`);
            }}
            onRenameFolder={async (id, name, color) => {
              await renameFolder(id, name, color);
              await refreshVaultLibrary();
              notify('success', `Renamed folder to "${name}"`);
            }}
            onDeleteFolder={async (id, name) => {
              await deleteFolder(id);
              await refreshVaultLibrary();
              notify('info', `Deleted folder "${name}"`, 'All PDFs moved safely back to All Files.');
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
                  : 'All Files';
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
            onCloseLaser={() => setLaserActive(false)}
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
            customTemplates={customTemplates}
            onSaveTemplateInstance={handleSaveTemplateInstance}
            onDismissTemplateOverlay={handleDismissTemplateOverlay}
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
            onDefineWordText={(selectedText) => {
              const cleaned = selectedText
                .trim()
                .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
                .split(/\s+/)
                .slice(0, 2)
                .join(' ');
              setDictQuery(cleaned);
              setReadingAidsOpen(true);
            }}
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
            topStrip={
              <WorkingCopyBar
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
                        : 'Sync'
                }
                syncConflictCount={syncConflicts.length}
                onOpenSyncSettings={() => setSyncModalOpen(true)}
              />
            }
            rightPanel={
              !focusMode && notesOpen ? (
                <StudyNotesPanel
                  open={notesOpen}
                  onClose={() => setNotesOpen(false)}
                  notebooks={studyNotebooks}
                  activeNotebook={activeNotebook}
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
              ) : null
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
          onToggleFocusMode={() => setFocusMode((v) => !v)}
          onDownloadPdf={() => void handleDownloadActivePdf()}
          onApplyAnnotations={() => void handleApplyAnnotationsToPdf()}
          onOpenEditModal={(modal) => setEditModal(modal)}
          stylusActive={stylusActive}
          pendingStylusCount={pendingPdfStylusCount}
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
      {activeTab && templateModalOpen && (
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
          onSaveInstance={handleSaveTemplateInstance}
          onDeleteInstance={handleDeleteTemplateInstance}
          onSaveCustomTemplate={handleSaveCustomTemplate}
          onDeleteCustomTemplate={handleDeleteCustomTemplate}
          onInsertIntoPdf={handleInsertTemplateIntoPdf}
          onNotify={notify}
        />
      )}

      {/* Step 7: Exam & Multi-Doc Power Tools Modal (Cheat Sheet, Global Search, Snips & Split-Screen) */}
      {activeTab && examModalTab !== 'none' && (
        <ExamPowerToolsModal
          open={true}
          initialTab={examModalTab}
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
      {activeTab && quickCaptureOpen && (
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
      {registerDesignerOpen && (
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
      )}

      {/* Run 7A: Organise Pages Modal (drag-reorder, rotate, Safety Vault delete, insert, split, extract, merge) */}
      {activeTab && organiseModalOpen && (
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
          className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingDeletePages(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete pages"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl p-4 space-y-3"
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

      {/* Run 7C: Keyboard Shortcuts Sheet (?) */}
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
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
          onExportJsonBackup={(all) => void handleExportJsonBackup(all)}
          onImportJsonBackup={(file) => void handleImportJsonBackup(file)}
          onRequestPersist={() => void handleRequestPersistentStorage()}
        />
      )}

      {/* Step 8: Offline .folio Study Packs & PWA Modal */}
      {studyPackModalTab !== 'none' && (
        <StudyPackModal
          open={true}
          initialTab={studyPackModalTab}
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
      )}

      {/* Backstage Files Library / History / Settings Drawer */}
      <FilesDrawer
        open={filesDrawerOpen}
        onClose={() => setFilesDrawerOpen(false)}
        activeTab={activeTab}
        preferences={preferences}
        onUpdatePreferences={(patch) =>
          setPreferences((prev) => ({...prev, ...patch}))
        }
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
        recentDocs={recentDocs}
        onReopenRecentDoc={handleReopenRecentDoc}
        onDeleteRecentDoc={handleDeleteRecentDoc}
        onOpenNewNotebookModal={() => setNotebookModalMode('create')}
        onVaultChanged={() => void refreshVaultLibrary()}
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
        onNotify={notify}
      />

      {/* Fallback Save / Don't Save prompt shown ONLY if autosave flush fails on tab close */}
      {pendingCloseFailTabId && (
        <div
          className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Save changes before closing tab"
        >
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl p-4 space-y-3 text-xs">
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
        onClose={() => setNotebookModalMode('none')}
        onCreateNotebookPdf={handleCreateNotebookPdf}
        onAppendPages={handleAppendTemplatePages}
      />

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
            activeDocKey ? loadDocumentStylusStrokes(activeDocKey) : EMPTY_STYLUS_STROKES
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
                updateActiveTab({
                  fitMode: 'custom',
                  zoom: Math.min(3.5, Math.round((activeTab.zoom + 0.15) * 100) / 100),
                });
              }
              break;
            case 'tool-zoom-out':
              if (activeTab) {
                ensureReader();
                updateActiveTab({
                  fitMode: 'custom',
                  zoom: Math.max(0.4, Math.round((activeTab.zoom - 0.15) * 100) / 100),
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
                setActiveTool('image');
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

      {/* Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-16 md:bottom-12 right-4 z-50 flex flex-col gap-2 max-w-sm"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-lg px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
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
    className={`h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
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
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({icon: Icon, label, active = false, disabled = false, onClick}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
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
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({icon: Icon, label, active = false, disabled = false, onClick}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left text-xs font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-[#D93025]/10 text-[#D93025]'
        : 'text-[#141B29] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
    }`}
  >
    <Icon className="w-3.5 h-3.5 shrink-0" />
    <span className="truncate">{label}</span>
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
  onCreateFolder: (name: string, color?: string) => Promise<void>;
  onRenameFolder: (id: string, name: string, color?: string) => Promise<void>;
  onDeleteFolder: (id: string, name: string) => Promise<void>;
  onMoveVaultFiles: (ids: string[], folderId: string | null) => Promise<void>;
  onResumeDocument: () => void;
  onOpenFiles: () => void;
  onOpenNewNotebook: () => void;
  onCreateBlank: () => void;
  onOpenSample: () => void;
  onOpenSampleForm: () => void;
  onOpenLibrary: () => void;
  onGoStudio: (studio: RibbonTab) => void;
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
  onMoveVaultFiles,
  onResumeDocument,
  onOpenFiles,
  onOpenNewNotebook,
  onCreateBlank,
  onOpenSample,
  onOpenSampleForm,
  onOpenLibrary,
  onGoStudio,
}) => {
  const [activeFolderId, setActiveFolderId] = useState<'all' | string>('all');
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
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<{
    id: string;
    name: string;
    count: number;
  } | null>(null);

  const pdfVaultFiles = useMemo(
    () => vaultFiles.filter((f) => f.extension === 'pdf'),
    [vaultFiles]
  );

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of pdfVaultFiles) {
      if (f.folderId) map.set(f.folderId, (map.get(f.folderId) ?? 0) + 1);
    }
    return map;
  }, [pdfVaultFiles]);

  const visibleFolderFiles = useMemo(() => {
    if (activeFolderId === 'all') return pdfVaultFiles;
    return pdfVaultFiles.filter((f) => f.folderId === activeFolderId);
  }, [pdfVaultFiles, activeFolderId]);

  const toggleSelectFile = (id: string) => {
    setSelectedFileIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex-1 overflow-auto flex items-start justify-center px-4 sm:px-5 py-6 sm:py-8">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] p-6 sm:p-9 space-y-6">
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
            <span
              data-testid="start-screen-version-badge"
              className="px-2 py-0.5 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] font-mono text-[11px] font-semibold text-[#475569] dark:text-slate-300"
            >
              FolioForge v1.0
            </span>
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
            className="h-10 px-4.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open Local PDF</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewNotebook}
            className="h-10 px-4 rounded-lg border border-[#D93025]/50 bg-[#D93025]/[0.06] hover:bg-[#D93025]/[0.12] text-sm font-semibold text-[#D93025] inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <BookPlus className="w-4 h-4" />
            <span>New Notebook PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setNewFolderOpen((v) => !v)}
            className="h-10 px-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:border-[#D93025] text-sm font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-[#D93025]" />
            <span>+ New Folder</span>
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            className="h-10 px-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#243044] hover:border-[#94A3B8] dark:hover:border-slate-500 text-sm font-medium text-[#141B29] dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
            <span>File Library</span>
          </button>

          {hasOpenDocument && activeDocumentName && (
            <button
              type="button"
              onClick={onResumeDocument}
              className="h-10 px-3.5 rounded-lg text-sm font-medium text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] inline-flex items-center gap-1.5 transition-colors cursor-pointer max-w-full"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[180px]">Resume {activeDocumentName}</span>
            </button>
          )}
        </div>

        {/* Inline + New Folder Form on Start Screen */}
        {newFolderOpen && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newFolderName.trim()) return;
              await onCreateFolder(newFolderName.trim(), newFolderColor);
              setNewFolderName('');
              setNewFolderOpen(false);
            }}
            className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-3 flex flex-wrap items-center gap-2.5"
          >
            <input
              autoFocus
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name (e.g. Physics, Sem 4, Exam Prep)…"
              className="flex-1 min-w-[160px] rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#D93025]"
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

        {/* Folders & Library Organizer on Start Screen */}
        {(vaultFolders.length > 0 || pdfVaultFiles.length > 0) && (
          <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Folders &amp; Local Library ({pdfVaultFiles.length})
              </div>
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D93025] hover:underline cursor-pointer"
              >
                <FolderPlus className="w-3 h-3" />
                <span>+ New Folder</span>
              </button>
            </div>

            {/* Folder Chips (with colour, file count badges, rename, delete & drag-drop) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveFolderId('all')}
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
                  if (ids.length > 0) await onMoveVaultFiles(ids, null);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  dragOverFolderId === 'all'
                    ? 'ring-2 ring-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                    : activeFolderId === 'all'
                      ? 'bg-[#162032] dark:bg-slate-700 text-white'
                      : 'border border-[#E2E8F0] dark:border-[#243044] text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-[#1A2232]'
                }`}
              >
                <span>All Files</span>
                <span className="font-mono text-[10px] opacity-80">
                  ({pdfVaultFiles.length})
                </span>
              </button>

              {vaultFolders.map((fld) => {
                const count = folderCounts.get(fld.id) ?? 0;
                const isEditing = renamingFolderId === fld.id;
                const isDropTarget = dragOverFolderId === fld.id;

                if (isEditing) {
                  return (
                    <form
                      key={fld.id}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (renameFolderDraft.trim()) {
                          await onRenameFolder(
                            fld.id,
                            renameFolderDraft.trim(),
                            renameFolderColor
                          );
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
                      if (ids.length > 0) await onMoveVaultFiles(ids, fld.id);
                    }}
                    className={`inline-flex items-center rounded-md border transition-colors ${
                      isDropTarget
                        ? 'border-[#D93025] ring-2 ring-[#D93025]/40 bg-[#D93025]/10'
                        : activeFolderId === fld.id
                          ? 'border-[#D93025] bg-[#D93025] text-white'
                          : 'border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] text-[#141B29] dark:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(fld.id)}
                      className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium cursor-pointer"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            activeFolderId === fld.id
                              ? '#FFFFFF'
                              : fld.color || '#D93025',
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
                        setRenameFolderColor(
                          fld.color || FOLDER_COLOR_PRESETS[0].hex
                        );
                      }}
                      className={`p-1 cursor-pointer ${
                        activeFolderId === fld.id
                          ? 'text-white/80 hover:text-white'
                          : 'text-[#64748B] hover:text-[#141B29] dark:hover:text-white'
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
                        activeFolderId === fld.id
                          ? 'text-white/80 hover:text-white'
                          : 'text-[#64748B] hover:text-[#DC2626]'
                      }`}
                      title={`Delete folder ${fld.name} (PDFs stay in All Files)`}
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
                    className="px-2.5 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-200 font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const target = confirmDeleteFolder;
                      setConfirmDeleteFolder(null);
                      await onDeleteFolder(target.id, target.name);
                      if (activeFolderId === target.id) setActiveFolderId('all');
                    }}
                    className="px-2.5 py-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold cursor-pointer"
                  >
                    Delete folder
                  </button>
                </div>
              </div>
            )}

            {/* Bulk Move Bar when files selected on Start Screen */}
            {selectedFileIds.length > 0 && (
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[11px] font-semibold">
                  {selectedFileIds.length} selected
                </span>
                <div className="flex items-center gap-2">
                  <select
                    defaultValue=""
                    onChange={async (e) => {
                      const val = e.target.value;
                      if (!val) return;
                      await onMoveVaultFiles(
                        selectedFileIds,
                        val === '__all__' ? null : val
                      );
                      setSelectedFileIds([]);
                      e.target.value = '';
                    }}
                    aria-label="Bulk move selected files to folder"
                    className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] px-2 py-1 text-[11px] cursor-pointer"
                  >
                    <option value="" disabled>
                      Move selected to…
                    </option>
                    <option value="__all__">All Files</option>
                    {vaultFolders.map((fld) => (
                      <option key={fld.id} value={fld.id}>
                        {fld.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setSelectedFileIds([])}
                    className="text-[11px] text-[#64748B] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Filtered Folder Files */}
            {visibleFolderFiles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] dark:border-[#243044] py-4 text-center text-xs text-[#64748B] dark:text-slate-400">
                No PDFs in this folder yet. Drag any PDF card onto a folder chip or use its Move menu.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044]">
                {visibleFolderFiles.slice(0, 12).map((file) => {
                  const isChecked = selectedFileIds.includes(file.id);
                  return (
                    <div
                      key={file.id}
                      draggable
                      onDragStart={(e) => {
                        const dragIds = isChecked ? selectedFileIds : [file.id];
                        e.dataTransfer.setData(
                          'text/folioforge-file-ids',
                          dragIds.join(',')
                        );
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      className="px-3 py-2 flex items-center gap-2 hover:bg-[#F8FAFC] dark:hover:bg-[#1A2232] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSelectFile(file.id)}
                        className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 cursor-pointer ${
                          isChecked
                            ? 'bg-[#D93025] border-[#D93025] text-white'
                            : 'border-[#94A3B8]'
                        }`}
                        aria-label={`Select ${file.name}`}
                      >
                        {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenVaultFile(file)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                        <span className="text-xs font-medium truncate text-[#141B29] dark:text-slate-100">
                          {file.name}
                        </span>
                        <span className="text-[10.5px] font-mono text-[#64748B] dark:text-slate-400 shrink-0">
                          {formatBytes(file.size)}
                        </span>
                      </button>
                      <select
                        value={file.folderId ?? ''}
                        onChange={(e) =>
                          void onMoveVaultFiles([file.id], e.target.value || null)
                        }
                        aria-label={`Move ${file.name} to folder`}
                        title="Move to folder"
                        className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-1.5 py-0.5 text-[10.5px] max-w-[110px] cursor-pointer shrink-0"
                      >
                        <option value="">All Files</option>
                        {vaultFolders.map((fld) => (
                          <option key={fld.id} value={fld.id}>
                            {fld.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Recent Documents (Microsoft Word-style) */}
        {recentDocs.length > 0 && (
          <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Recent Documents ({recentDocs.length})
              </div>
              <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                Saved locally · resumes exact page &amp; scroll spot
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044]">
              {recentDocs.slice(0, 12).map((doc) => (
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
                        <span className="text-xs font-semibold truncate text-[#141B29] dark:text-slate-100">
                          {doc.name}
                        </span>
                        {doc.isNotebookPdf && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-semibold shrink-0">
                            Notebook
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                        <span className="font-mono tabular-nums font-medium text-[#334155] dark:text-slate-300">
                          Page {Math.max(1, doc.lastPage)} of {Math.max(1, doc.numPages)}
                        </span>
                        <span>·</span>
                        <span>Opened {formatRelativeDateTime(doc.lastOpenedAt)}</span>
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
