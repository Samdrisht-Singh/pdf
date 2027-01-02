import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  Columns2,
  Eraser,
  FileDown,
  FileText,
  GripVertical,
  History,
  ListTree,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Palette,
  PenLine,
  PenTool,
  Plus,
  Rows3,
  Search,
  SlidersHorizontal,
  Square,
  StickyNote,
  SunMoon,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {exportNotebookViewToPdf} from '../engines/notebookExportEngine';
import {destroyPdfDocument, loadPdfDocument} from '../engines/pdfjsLoader';
import {
  computeNotebookPageMetrics,
  detectDocumentRepeatedChrome,
  extractPdfPageReflow,
  type ReflowPageData,
} from '../engines/pdfReflowEngine';
import type {GroupedPdfTextLine} from '../engines/pdfTextEditEngine';
import {
  DEFAULT_A4_SIZE,
  PdfRenderQueue,
  ScrollSyncGuard,
  captureScrollAnchor,
  computeContinuousLayout,
  computeScrollCompensationDelta,
  computeVisibleWindow,
  findCurrentPageAtScroll,
  restoreScrollTopFromAnchor,
  type PageBaseSize,
  type ScrollAnchor,
  type VisibleWindowRange,
} from '../engines/pdfViewportLayout';
import {getTotalPageExpansionNorm} from '../engines/pageReflowShiftEngine';
import {
  MAX_DOC_ZOOM,
  captureContentPointAnchorFromDom,
  clampDocZoom,
  computeAccumulatedWheelPinchScale,
  computeAnchoredScrollFromPageRect,
  computeCursorAnchoredScroll,
  getReadingWidthCapPx,
  shouldHandleWheelAsPagePinch,
  type ContentPointAnchor,
} from '../engines/pinchZoomEngine';
import {MARKER_PRESETS} from '../engines/textSelectionGeometry';
import {NotesCommentsPanel} from './NotesCommentsPanel';
import {BookmarksPanel} from './BookmarksPanel';
import {ChangesPanel} from './ChangesPanel';
import {ReadAloudBar} from './ReadAloudBar';
import {FocusReadingOverlay} from './FocusReadingOverlay';
import {FocusToolsPanel} from './FocusToolsPanel';
import {RevisionMemoryPanel} from './RevisionMemoryPanel';
import {NotePowerPanel} from './NotePowerPanel';
import {ReadingAidsPanel} from './ReadingAidsPanel';
import {
  getTodayPagesReadCount,
  type FocusToolsSettings,
} from '../engines/focusToolsEngine';
import {
  shouldRenderTemplateOnPdfPage,
  type TemplateDefinition,
  type TemplatePageInstance,
} from '../engines/templatesEngine';
import type {RevisionMemoryStore} from '../engines/revisionMemoryEngine';
import {
  playSubtleTactileSound,
  type NotePowerStore,
  type PageStickerPlacement,
} from '../engines/notePowerEngine';
import {
  computeActiveWarmTintOpacity,
  type ReadingAidsStore,
} from '../engines/readingAidsEngine';
import {
  collectWorkingCopyChanges,
  type ChangeItem,
} from '../engines/changesEngine';
import {reconcileBookmarkItems} from '../engines/notebookBookmarksEngine';
import {collectNotesAndComments} from '../engines/stickyNotesEngine';
import type {
  ImageOcclusionMask,
  StudyReviewMeta,
} from '../engines/studyModeEngine';
import type {
  AnnotationTool,
  BookmarkCategory,
  ChartData,
  DiagramData,
  DocumentTab,
  HistoryEntry,
  LaserPointerSettings,
  LeftPanelMode,
  NotebookBookmark,
  NotebookCustomTheme,
  NotebookDocState,
  NotebookFontFamily,
  NotebookPaperStyle,
  NotebookPreset,
  NotebookStickyNote,
  NotebookStudioConfig,
  NotebookTocEntry,
  OriginalPageReflowShift,
  PdfAnnotation,
  PinchZoomTarget,
  ReadingFilter,
  ReadingWidthMode,
  SavedSignature,
  SearchMatch,
  SelectionMode,
  StampKind,
  StudioDecorationItem,
  StylusSettings,
  StylusStroke,
  TextEditFormatStyle,
  TextEditHistoryEntry,
  ViewMode,
} from '../types/document';
import {downloadPdfBytes, formatBytes} from '../utils/download';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
  STICKY_NOTE_COLORS,
  isHexDark,
  loadNotebookDocState,
  saveNotebookDocState,
} from '../utils/notebookTheme';
import type {
  HandwritingLanguage,
  HandwritingSettings,
  QuietInkMarker,
} from '../types/document';
import type {OcclusionLayerMode} from './ImageOcclusionLayer';
import {LaserPointerOverlay} from './LaserPointerOverlay';
import {LaserToolbar} from './LaserToolbar';
import {
  NotebookContentsPopover,
  NotebookCustomisePanel,
} from './NotebookCustomisePanel';
import {
  NotebookReflowPage,
  type NotebookDrawMode,
} from './NotebookReflowPage';
import {NotebookStudioSidebar} from './NotebookStudioSidebar';
import {
  DEFAULT_STUDIO_CONFIG,
  clearUserDefaultStudio,
  cloneStudioConfig,
  loadDocDecorations,
  loadUserDefaultStudio,
  resolveStudioConfig,
  saveDocDecorations,
  saveUserDefaultStudio,
} from '../engines/notebookStudioEngine';
import {PdfPageCanvas} from './PdfPageCanvas';
import {StylusToolbar} from './StylusToolbar';
import {
  pdfTabDocumentManager,
  renderDiagnostics,
} from '../engines/pdfTabDocumentManager';

interface PdfReaderProps {
  tab: DocumentTab;
  leftPanel: LeftPanelMode;
  onChangeLeftPanel: (panel: LeftPanelMode) => void;
  searchOpen: boolean;
  onCloseSearch: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  focusMode: boolean;
  onExitFocusMode: () => void;
  onUpdateTab: (patch: Partial<DocumentTab>) => void;
  onToggleBookmark: (pageNumber: number) => void;
  activeTool: AnnotationTool;
  activeColor: string;
  strokeWidth: number;
  fontSize: number;
  activeStamp: StampKind;
  pendingImageDataUrl: string | null;
  pendingImageAspect: number;
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onDeleteAnnotations?: (ids: string[]) => void;
  onConsumePendingPlacement: () => void;
  savedSignatures: SavedSignature[];
  onOpenSignatureModal: () => void;
  onPickSignatureToPlace: (sig: SavedSignature) => void;
  onDeleteSavedSignature: (id: string) => void;
  onGoToOcr: () => void;
  onSelectTool: (tool: AnnotationTool) => void;
  notebookMode: boolean;
  notebookPaper: NotebookPaperStyle;
  notebookLineHeight: number;
  docKey?: string;
  notebookTheme?: NotebookCustomTheme;
  notebookApplyScope?: 'file' | 'all';
  hasFileNotebookOverride?: boolean;
  notebookPresets?: NotebookPreset[];
  onChangeNotebookScope?: (scope: 'file' | 'all') => void;
  onPatchNotebookTheme?: (patch: Partial<NotebookCustomTheme>) => void;
  onSaveNotebookPreset?: (name: string) => void;
  onApplyNotebookPreset?: (preset: NotebookPreset) => void;
  onDeleteNotebookPreset?: (id: string) => void;
  onResetNotebookTheme?: () => void;
  onToggleNotebookMode: () => void;
  onChangeNotebookPaper: (style: NotebookPaperStyle) => void;
  onChangeNotebookLineHeight: (px: number) => void;
  onAddSelectionToNotes: (selectedText: string, pageNumber: number) => void;
  onMakeSelectionQuestion: (selectedText: string, pageNumber: number) => void;
  onLassoOcrToNote?: (text: string, pageNumber: number) => void;
  onOpenRegisterDesigner?: () => void;
  stylusActive?: boolean;
  stylusSettings?: StylusSettings;
  stylusStrokes?: StylusStroke[];
  canUndoStylus?: boolean;
  canRedoStylus?: boolean;
  onSetStylusActive?: (active: boolean) => void;
  onPatchStylusSettings?: (patch: Partial<StylusSettings>) => void;
  onCommitStylusStrokes?: (
    surface: 'pdf' | 'notebook',
    pageNumber: number,
    nextPageStrokes: StylusStroke[]
  ) => void;
  onPreviewStylusStrokes?: (
    surface: 'pdf' | 'notebook',
    pageNumber: number,
    nextPageStrokes: StylusStroke[]
  ) => void;
  onUndoStylus?: () => void;
  onRedoStylus?: () => void;
  onInsertBlankPageAfterCurrent?: () => void;
  onPenDetected?: () => void;
  onActivateTextTool?: () => void;
  handwritingSettings?: HandwritingSettings;
  onUpdateHandwritingSettings?: (patch: Partial<HandwritingSettings>) => void;
  onOpenWriteBox?: () => void;
  onOpenHandwritingSettings?: () => void;
  activeHwEngineLabel?: string;
  hasStrongHwEngine?: boolean;
  hwStatusNote?: string | null;
  hwWriteTooLarge?: boolean;
  hwRecognizing?: boolean;
  quietInkMarkers?: QuietInkMarker[];
  onQuietMarkerAction?: (
    action: 'retry' | 'neaten' | 'dismiss' | 'accept' | 'set-language',
    marker: QuietInkMarker,
    language?: HandwritingLanguage
  ) => void;
  onInkSizeHint?: (tooLarge: boolean) => void;
  onConvertStrokesToText?: (payload: {
    pageNumber: number;
    surface: 'pdf' | 'notebook';
    strokes: StylusStroke[];
    source: 'manual' | 'auto';
    surfaceWidth: number;
    surfaceHeight: number;
    onAddTextBox: (
      text: string,
      normRect: {x: number; y: number; w: number; h: number},
      fontSizePx: number,
      meta?: {
        handwritingWords?: import('../types/document').HandwritingWordResult[];
        sourceConversionId?: string;
        baselineY?: number;
      }
    ) => void;
    onMarkConverted: (conversionId: string, strokeIds: string[]) => void;
  }) => void;
  /** Optional contextual strip above the reading desk (e.g. Working Copy bar) */
  topStrip?: React.ReactNode;
  /** Bumped when switching working copies or restoring a snapshot */
  notebookStateRevision?: number;
  /** Notifies parent when NotebookDocState changes for Working Copy autosave */
  onNotebookDocStateChange?: (next: NotebookDocState) => void;
  /** Exposes handleExportNotebookPdf so Working Copy bar/modal can trigger Notebook PDF export */
  exportNotebookPdfRef?: React.MutableRefObject<(() => Promise<void>) | null>;
  /** True when user toggles "Original" read-only mode */
  readOnlyOriginal?: boolean;
  /** Step 2: Upgraded Text Edit state & callbacks */
  selectedTextAnnotationId?: string | null;
  onSelectTextAnnotation?: (id: string | null) => void;
  textEditFormat?: TextEditFormatStyle;
  formatPainterStyle?: TextEditFormatStyle | null;
  onApplyFormatPainter?: (id: string) => void;
  onGroupedLinesReady?: (pageNumber: number, lines: GroupedPdfTextLine[]) => void;
  onRecordTextEditHistory?: (entry: {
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
  }) => void;
  getReflowPageDataRef?: React.MutableRefObject<
    ((pageNumber: number) => ReflowPageData | undefined) | null
  >;
  getPagePlainTextRef?: React.MutableRefObject<
    ((pageNumber: number) => Promise<string>) | null
  >;
  /** Step 3: Image Occlusion props */
  occlusionMode?: OcclusionLayerMode;
  occlusionColor?: string;
  occlusionMasks?: ImageOcclusionMask[];
  studyReviews?: Record<string, StudyReviewMeta>;
  onAddOcclusionMask?: (
    mask: Omit<ImageOcclusionMask, 'id' | 'createdAt'>
  ) => void;
  onUpdateOcclusionMask?: (
    id: string,
    patch: Partial<ImageOcclusionMask>
  ) => void;
  onDeleteOcclusionMask?: (id: string) => void;
  onGradeOcclusionMask?: (id: string, result: 'knew' | 'missed') => void;
  /** Step 5: Ephemeral Laser Pointer props (never saved into PDF) */
  laserActive?: boolean;
  laserSettings?: LaserPointerSettings;
  onPatchLaserSettings?: (patch: Partial<LaserPointerSettings>) => void;
  onResetLaserSettings?: () => void;
  onCloseLaser?: () => void;
  onToggleLaser?: () => void;
  /** Step 7: Scanned-Page Region Snipping props */
  snipModeActive?: boolean;
  onCaptureSnip?: (payload: {
    pageNumber: number;
    dataUrl: string;
    width: number;
    height: number;
    sourceRect: {x: number; y: number; w: number; h: number};
  }) => void;
  floatingTextBar?: React.ReactNode;
  rightPanel?: React.ReactNode;
  /** Optional user-toggleable attribution footer on Notebook PDF exports (default off) */
  includeExportAttribution?: boolean;
  /** Lowers render resolution caps and visual effects for maximum FPS on older devices */
  performanceMode?: boolean;
  /** Selection popup & native OS menu handling mode */
  selectionMode?: SelectionMode;
  stickyStartCollapsed?: boolean;
  stickyShowConnectors?: boolean;
  stickyAllowShadowTilt?: boolean;
  highlightOpacity?: number;
  /** Run 2B: Opt-in experimental push-down reflow in Original View (OFF by default) */
  experimentalOriginalPushDown?: boolean;
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>;
  onPageReflowShiftsChange?: (
    pageNumber: number,
    shifts: OriginalPageReflowShift[]
  ) => void;
  onUpsertBookmark?: (input: {
    pageNumber: number;
    title: string;
    color: string;
    category: BookmarkCategory;
    note?: string;
    starred?: boolean;
  }) => void;
  onRemoveBookmark?: (pageNumber: number) => void;
  readAloudOpen?: boolean;
  onOpenReadAloud?: () => void;
  onCloseReadAloud?: () => void;
  focusToolsOpen?: boolean;
  onCloseFocusTools?: () => void;
  focusToolsSettings?: FocusToolsSettings;
  onUpdateFocusToolsSettings?: (next: FocusToolsSettings) => void;
  sprintActive?: boolean;
  revisionMemoryOpen?: boolean;
  onCloseRevisionMemory?: () => void;
  revisionStore?: RevisionMemoryStore;
  onUpdateRevisionStore?: (next: RevisionMemoryStore) => void;
  notePowerOpen?: boolean;
  onCloseNotePower?: () => void;
  notePowerStore?: NotePowerStore;
  onUpdateNotePowerStore?: (next: NotePowerStore) => void;
  readingAidsOpen?: boolean;
  onCloseReadingAids?: () => void;
  readingAidsStore?: ReadingAidsStore;
  onUpdateReadingAidsStore?: (next: ReadingAidsStore) => void;
  dictInitialQuery?: string;
  openDocNames?: string[];
  onDefineWordText?: (
    text: string,
    avoidRect?: {left: number; top: number; right: number; bottom: number}
  ) => void;
  onOpenDictionary?: (
    query?: string,
    tab?: 'lookup' | 'wordlist' | 'sources'
  ) => void;
  openDictionaryOnDoubleClick?: boolean;
  showMeaningInSelectionPopup?: boolean;
  historyEntries?: HistoryEntry[];
  textEditHistory?: TextEditHistoryEntry[];
  canUndo?: boolean;
  onUndo?: () => void;
  onDeleteStylusStroke?: (id: string) => void;
  /** Debounced (~450ms) scroll + page position reporting for exact session restore */
  onScrollPositionChange?: (info: {
    tabId: string;
    pageNumber: number;
    scrollTop: number;
    scrollOffsetRatio: number;
  }) => void;
  /** Synchronous getter for exact live scroll position (used on pagehide/beforeunload/visibilitychange) */
  getLiveScrollPositionRef?: React.MutableRefObject<
    | (() => {
        tabId: string;
        pageNumber: number;
        scrollTop: number;
        scrollOffsetRatio: number;
      } | null)
    | null
  >;
  showRuler?: boolean;
  showGridlines?: boolean;
  selectedImageId?: string | null;
  onSelectImageAnnotation?: (id: string | null) => void;
  onEditChartAnnotation?: (ann: PdfAnnotation) => void;
  onEditDiagramAnnotation?: (ann: PdfAnnotation) => void;
  onCreateChartFromTable?: (chart: ChartData, pageNumber: number) => void;
  onCreateDiagramFromTable?: (diagram: DiagramData, pageNumber: number) => void;
  onEditNotebookChart?: (pageNumber: number, chart: ChartData) => void;
  onEditNotebookDiagram?: (pageNumber: number, diagram: DiagramData) => void;
  onDropOrPasteImage?: (dataUrl: string, aspect: number, pageNumber: number) => void;
  onPrimaryScrollRatio?: (ratio: number, pageNumber: number) => void;
  externalSyncScrollRatio?: number | null;
  templateInstances?: TemplatePageInstance[];
  customTemplates?: TemplateDefinition[];
  templateSpellcheck?: boolean;
  defaultWritingFont?: NotebookFontFamily;
  onSetDefaultFont?: (fontFamily: NotebookFontFamily, fontSizePx: number) => void;
  onSaveTemplateInstance?: (inst: TemplatePageInstance) => Promise<void> | void;
  onDismissTemplateOverlay?: (inst: TemplatePageInstance) => Promise<void> | void;
  onRemoveTemplateFromPage?: (inst: TemplatePageInstance) => Promise<void> | void;
  onRepairPageLayout?: (pageNumber: number | null) => void;
  /** Exposes manual "Re-render all pages" & "Reload document" actions for Settings -> Diagnostics */
  rerenderAllPagesRef?: React.MutableRefObject<(() => void) | null>;
  reloadDocumentRef?: React.MutableRefObject<(() => Promise<void>) | null>;
  readingWidth?: ReadingWidthMode;
  pinchZoomTarget?: PinchZoomTarget;
  autosaveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  onRetryAutosave?: () => void;
  onNotify: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 10];
const EMPTY_ANNOTATIONS: PdfAnnotation[] = [];
const EMPTY_STROKES: StylusStroke[] = [];
const EMPTY_OCCLUSION_MASKS: ImageOcclusionMask[] = [];
const CONTINUOUS_GAP_PX = 28;
const CONTINUOUS_OVERSCAN_PAGES = 1;

export const PdfReader: React.FC<PdfReaderProps> = ({
  tab,
  leftPanel,
  onChangeLeftPanel,
  searchOpen,
  onCloseSearch,
  isFullscreen,
  onToggleFullscreen,
  focusMode,
  onExitFocusMode,
  onUpdateTab,
  onToggleBookmark,
  activeTool,
  activeColor,
  strokeWidth,
  fontSize,
  activeStamp,
  pendingImageDataUrl,
  pendingImageAspect,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDeleteAnnotations,
  onConsumePendingPlacement,
  savedSignatures,
  onOpenSignatureModal,
  onPickSignatureToPlace,
  onDeleteSavedSignature,
  onGoToOcr,
  onSelectTool,
  notebookMode,
  notebookPaper,
  notebookLineHeight,
  docKey = '',
  notebookTheme,
  notebookApplyScope = 'all',
  hasFileNotebookOverride = false,
  notebookPresets = [],
  onChangeNotebookScope,
  onPatchNotebookTheme,
  onSaveNotebookPreset,
  onApplyNotebookPreset,
  onDeleteNotebookPreset,
  onResetNotebookTheme,
  onToggleNotebookMode,
  onChangeNotebookPaper,
  onChangeNotebookLineHeight,
  onAddSelectionToNotes,
  onMakeSelectionQuestion,
  onLassoOcrToNote,
  onOpenRegisterDesigner,
  stylusActive = false,
  stylusSettings,
  stylusStrokes = [],
  canUndoStylus = false,
  canRedoStylus = false,
  onSetStylusActive,
  onPatchStylusSettings,
  onCommitStylusStrokes,
  onPreviewStylusStrokes,
  onUndoStylus,
  onRedoStylus,
  onInsertBlankPageAfterCurrent,
  onPenDetected,
  onActivateTextTool,
  handwritingSettings,
  onUpdateHandwritingSettings,
  onOpenWriteBox,
  onOpenHandwritingSettings,
  activeHwEngineLabel,
  hasStrongHwEngine = false,
  hwStatusNote = null,
  hwWriteTooLarge = false,
  hwRecognizing = false,
  quietInkMarkers = [],
  onQuietMarkerAction,
  onInkSizeHint,
  onConvertStrokesToText,
  topStrip,
  notebookStateRevision = 0,
  onNotebookDocStateChange,
  exportNotebookPdfRef,
  readOnlyOriginal = false,
  selectedTextAnnotationId = null,
  onSelectTextAnnotation,
  textEditFormat,
  formatPainterStyle = null,
  onApplyFormatPainter,
  onGroupedLinesReady,
  onRecordTextEditHistory,
  getReflowPageDataRef,
  getPagePlainTextRef,
  occlusionMode = 'off',
  occlusionColor = '#1e293b',
  occlusionMasks = [],
  studyReviews = {},
  onAddOcclusionMask,
  onUpdateOcclusionMask,
  onDeleteOcclusionMask,
  onGradeOcclusionMask,
  laserActive = false,
  laserSettings,
  onPatchLaserSettings,
  onResetLaserSettings,
  onCloseLaser,
  onToggleLaser,
  snipModeActive = false,
  onCaptureSnip,
  floatingTextBar,
  rightPanel,
  includeExportAttribution = false,
  performanceMode = false,
  selectionMode = 'auto',
  stickyStartCollapsed = true,
  stickyShowConnectors = true,
  stickyAllowShadowTilt = true,
  highlightOpacity,
  experimentalOriginalPushDown = false,
  pageReflowShifts,
  onPageReflowShiftsChange,
  readingWidth = 'comfortable',
  pinchZoomTarget = 'page',
  onUpsertBookmark,
  onRemoveBookmark,
  readAloudOpen = false,
  onOpenReadAloud,
  onCloseReadAloud,
  focusToolsOpen = false,
  onCloseFocusTools,
  focusToolsSettings,
  onUpdateFocusToolsSettings,
  sprintActive = false,
  revisionMemoryOpen = false,
  onCloseRevisionMemory,
  revisionStore,
  onUpdateRevisionStore,
  notePowerOpen = false,
  onCloseNotePower,
  notePowerStore,
  onUpdateNotePowerStore,
  readingAidsOpen = false,
  onCloseReadingAids,
  readingAidsStore,
  onUpdateReadingAidsStore,
  dictInitialQuery = '',
  openDocNames = [],
  onDefineWordText,
  onOpenDictionary,
  openDictionaryOnDoubleClick = false,
  showMeaningInSelectionPopup = true,
  historyEntries = [],
  textEditHistory = [],
  canUndo = false,
  onUndo,
  onDeleteStylusStroke,
  onScrollPositionChange,
  getLiveScrollPositionRef,
  showRuler = false,
  showGridlines = false,
  selectedImageId = null,
  onSelectImageAnnotation,
  onEditChartAnnotation,
  onEditDiagramAnnotation,
  onCreateChartFromTable,
  onCreateDiagramFromTable,
  onEditNotebookChart,
  onEditNotebookDiagram,
  onDropOrPasteImage,
  onPrimaryScrollRatio,
  externalSyncScrollRatio = null,
  templateInstances = [],
  customTemplates = [],
  templateSpellcheck = false,
  defaultWritingFont,
  onSetDefaultFont,
  onSaveTemplateInstance,
  onDismissTemplateOverlay,
  onRemoveTemplateFromPage,
  onRepairPageLayout,
  rerenderAllPagesRef,
  reloadDocumentRef,
  autosaveStatus = 'idle',
  onRetryAutosave,
  onNotify,
}) => {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [highlightedChangeId, setHighlightedChangeId] = useState<string | null>(
    null
  );
  const [readAloudSelectionQueue, setReadAloudSelectionQueue] = useState<{
    text: string;
    nonce: number;
  } | null>(null);
  const highlightFlashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightFlashTimerRef.current !== null) {
        window.clearTimeout(highlightFlashTimerRef.current);
      }
    };
  }, []);

  // Run 3A: Global Ctrl+V clipboard image paste directly onto active page
  const onDropOrPasteImageRef = useRef(onDropOrPasteImage);
  onDropOrPasteImageRef.current = onDropOrPasteImage;
  const currentPageRefForPaste = useRef(tab.currentPage);
  currentPageRefForPaste.current = tab.currentPage;

  useEffect(() => {
    if (readOnlyOriginal) return;
    const handlePaste = (e: ClipboardEvent) => {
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
      if (!items || !onDropOrPasteImageRef.current) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = String(reader.result || '');
            if (!dataUrl) return;
            const img = new Image();
            img.onload = () => {
              const aspect =
                img.naturalHeight > 0
                  ? img.naturalWidth / img.naturalHeight
                  : 1.5;
              onDropOrPasteImageRef.current?.(
                dataUrl,
                aspect,
                currentPageRefForPaste.current
              );
            };
            img.onerror = () => {
              onDropOrPasteImageRef.current?.(
                dataUrl,
                1.5,
                currentPageRefForPaste.current
              );
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(blob);
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [readOnlyOriginal]);

  // Run 3D: Synchronous scroll bridge for Split-Screen Pane (only active when handler provided)
  const suppressExternalSyncRef = useRef(false);
  useEffect(() => {
    if (externalSyncScrollRatio === null || externalSyncScrollRatio === undefined) {
      return;
    }
    const el = viewportRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 0) return;
    suppressExternalSyncRef.current = true;
    el.scrollTop = Math.round(externalSyncScrollRatio * maxScroll);
    const t = window.setTimeout(() => {
      suppressExternalSyncRef.current = false;
    }, 60);
    return () => window.clearTimeout(t);
  }, [externalSyncScrollRatio]);

  useEffect(() => {
    if (!onPrimaryScrollRatio) return;
    const el = viewportRef.current;
    if (!el) return;
    const onScroll = () => {
      if (suppressExternalSyncRef.current) return;
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      const ratio = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
      onPrimaryScrollRatio(ratio, currentPageRefForPaste.current);
    };
    el.addEventListener('scroll', onScroll, {passive: true});
    return () => el.removeEventListener('scroll', onScroll);
  }, [onPrimaryScrollRatio]);

  const [pageInput, setPageInput] = useState(String(tab.currentPage));
  const [basePageSize, setBasePageSize] = useState<PageBaseSize>(DEFAULT_A4_SIZE);
  const [pageSizesMap, setPageSizesMap] = useState<Map<number, PageBaseSize>>(
    () => new Map()
  );
  const [nbMeasuredHeights, setNbMeasuredHeights] = useState<Map<number, number>>(
    () => new Map()
  );
  // Keep raw scrollTop in a ref (NEVER React state) so intra-page scrolling causes 0 re-renders!
  const scrollTopRef = useRef(0);

  // Per-tab owned render queue (provided by pdfTabDocumentManager; fallback before doc loads)
  const fallbackQueue = useMemo(() => new PdfRenderQueue(2), []);
  const [tabRenderQueue, setTabRenderQueue] = useState<PdfRenderQueue>(fallbackQueue);
  const renderQueue = tabRenderQueue;
  const [renderEpoch, setRenderEpoch] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const forceReloadNextRef = useRef(false);
  const scrollGuardRef = useRef(new ScrollSyncGuard());
  const scrollAnchorRef = useRef<ScrollAnchor>({
    pageNumber: Math.max(1, tab.currentPage),
    offsetRatio:
      typeof tab.initialScrollOffsetRatio === 'number' &&
      Number.isFinite(tab.initialScrollOffsetRatio)
        ? Math.max(0, Math.min(0.99, tab.initialScrollOffsetRatio))
        : 0,
  });
  const pendingInitialScrollTopRef = useRef<{
    tabId: string;
    scrollTop: number;
    offsetRatio: number;
  } | null>(
    typeof tab.initialScrollTop === 'number' && tab.initialScrollTop > 0
      ? {
          tabId: tab.id,
          scrollTop: tab.initialScrollTop,
          offsetRatio:
            typeof tab.initialScrollOffsetRatio === 'number'
              ? Math.max(0, Math.min(0.99, tab.initialScrollOffsetRatio))
              : 0,
        }
      : null
  );
  const lastScrollReportedPageRef = useRef<number>(tab.currentPage);
  const currentPageRef = useRef<number>(tab.currentPage);
  currentPageRef.current = tab.currentPage;
  const tabIdRef = useRef<string>(tab.id);
  tabIdRef.current = tab.id;
  const onUpdateTabRef = useRef(onUpdateTab);
  onUpdateTabRef.current = onUpdateTab;
  const onScrollPositionChangeRef = useRef(onScrollPositionChange);
  onScrollPositionChangeRef.current = onScrollPositionChange;
  const scrollPageDebounceRef = useRef<number | null>(null);
  const scrollSessionDebounceRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const loadedTabIdRef = useRef<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [searching, setSearching] = useState(false);

  // Notebook Customisation, Contents (TOC), Note-Making & Chrome Detection State
  const effectiveDocKey = docKey || `${tab.name}::${tab.bytes.byteLength}`;
  const activeNbTheme: NotebookCustomTheme = useMemo(
    () =>
      notebookTheme ?? {
        ...DEFAULT_NOTEBOOK_THEME,
        paperStyle: notebookPaper,
        lineHeight: notebookLineHeight,
      },
    [notebookTheme, notebookPaper, notebookLineHeight]
  );
  const [notebookDocState, setNotebookDocState] = useState<NotebookDocState>(
    () =>
      effectiveDocKey
        ? loadNotebookDocState(effectiveDocKey)
        : EMPTY_NOTEBOOK_DOC_STATE
  );
  const [customiseOpen, setCustomiseOpen] = useState(false);

  // Advanced Notebook Customization Studio state (decorations, undo/redo, before/after compare)
  const [studioDecorations, setStudioDecorations] = useState<StudioDecorationItem[]>(() =>
    loadDocDecorations(effectiveDocKey)
  );
  useEffect(() => {
    setStudioDecorations(loadDocDecorations(effectiveDocKey));
  }, [effectiveDocKey]);
  const studioUndoRef = useRef<NotebookStudioConfig[]>([]);
  const studioRedoRef = useRef<NotebookStudioConfig[]>([]);
  const studioSessionOriginRef = useRef<NotebookCustomTheme | null>(null);
  const [studioHistTick, setStudioHistTick] = useState(0);
  const [studioComparing, setStudioComparing] = useState(false);

  useEffect(() => {
    if (leftPanel === 'studio') {
      if (!studioSessionOriginRef.current) {
        studioSessionOriginRef.current = {
          ...activeNbTheme,
          studio: cloneStudioConfig(activeNbTheme.studio),
        };
      }
    } else {
      studioSessionOriginRef.current = null;
      setStudioComparing(false);
    }
    // Intentionally capture origin on panel open/close only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftPanel]);

  const handleAddStudioDecoration = useCallback(
    (item: Omit<StudioDecorationItem, 'id' | 'createdAt'>) => {
      const created: StudioDecorationItem = {
        ...item,
        id: `sdec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      setStudioDecorations((prev) => {
        const next = [...prev, created];
        saveDocDecorations(effectiveDocKey, next);
        return next;
      });
    },
    [effectiveDocKey]
  );

  const handleUpdateStudioDecoration = useCallback(
    (id: string, patch: Partial<StudioDecorationItem>) => {
      setStudioDecorations((prev) => {
        const next = prev.map((d) => (d.id === id ? {...d, ...patch} : d));
        saveDocDecorations(effectiveDocKey, next);
        return next;
      });
    },
    [effectiveDocKey]
  );

  const handleDeleteStudioDecoration = useCallback(
    (id: string) => {
      setStudioDecorations((prev) => {
        const next = prev.filter((d) => d.id !== id);
        saveDocDecorations(effectiveDocKey, next);
        return next;
      });
    },
    [effectiveDocKey]
  );

  const handleUpdateStudioConfig = useCallback(
    (next: NotebookStudioConfig, recordUndo = true) => {
      if (recordUndo) {
        studioUndoRef.current = [
          ...studioUndoRef.current.slice(-24),
          resolveStudioConfig(activeNbTheme),
        ];
        studioRedoRef.current = [];
        setStudioHistTick((t) => t + 1);
      }
      setStudioComparing(false);
      onPatchNotebookTheme?.({studio: cloneStudioConfig(next)});
    },
    [activeNbTheme, onPatchNotebookTheme]
  );

  const handleStudioUndo = useCallback(() => {
    const prev = studioUndoRef.current.pop();
    if (!prev) return;
    studioRedoRef.current.push(resolveStudioConfig(activeNbTheme));
    setStudioHistTick((t) => t + 1);
    setStudioComparing(false);
    onPatchNotebookTheme?.({studio: prev});
  }, [activeNbTheme, onPatchNotebookTheme]);

  const handleStudioRedo = useCallback(() => {
    const next = studioRedoRef.current.pop();
    if (!next) return;
    studioUndoRef.current.push(resolveStudioConfig(activeNbTheme));
    setStudioHistTick((t) => t + 1);
    setStudioComparing(false);
    onPatchNotebookTheme?.({studio: next});
  }, [activeNbTheme, onPatchNotebookTheme]);

  const [hasStudioUserDefault, setHasStudioUserDefault] = useState<boolean>(() =>
    Boolean(loadUserDefaultStudio())
  );

  const handlePatchStudioRibbon = useCallback(
    (patch: Partial<NotebookStudioConfig['ribbon']>) => {
      const current = resolveStudioConfig(activeNbTheme);
      const next: NotebookStudioConfig = {
        ...current,
        ribbon: {...current.ribbon, ...patch},
      };
      setStudioComparing(false);
      onPatchNotebookTheme?.({studio: next});
    },
    [activeNbTheme, onPatchNotebookTheme]
  );

  const handleSetStudioAsDefault = useCallback(() => {
    const current = resolveStudioConfig(activeNbTheme);
    saveUserDefaultStudio(activeNbTheme, current);
    setHasStudioUserDefault(true);
    onNotify?.(
      'success',
      'Saved as default',
      'New resets will restore your preferred Notebook Studio style.'
    );
  }, [activeNbTheme, onNotify]);

  const handleFactoryResetStudio = useCallback(() => {
    clearUserDefaultStudio();
    setHasStudioUserDefault(false);
    studioUndoRef.current.push(resolveStudioConfig(activeNbTheme));
    studioRedoRef.current = [];
    setStudioHistTick((t) => t + 1);
    setStudioComparing(false);
    onPatchNotebookTheme?.({studio: cloneStudioConfig(DEFAULT_STUDIO_CONFIG)});
    onNotify?.('info', 'Factory default restored', 'Cleared custom default and restored built-in settings.');
  }, [activeNbTheme, onPatchNotebookTheme, onNotify]);

  const handleStudioResetAll = useCallback(() => {
    studioUndoRef.current.push(resolveStudioConfig(activeNbTheme));
    studioRedoRef.current = [];
    setStudioHistTick((t) => t + 1);
    setStudioComparing(false);
    const saved = loadUserDefaultStudio();
    if (saved) {
      onPatchNotebookTheme?.({
        ...saved.themePatch,
        studio: cloneStudioConfig(saved.studio),
      });
      onNotify?.('info', 'Restored your default', 'Applied your saved Notebook Studio default.');
    } else {
      onPatchNotebookTheme?.({studio: cloneStudioConfig(DEFAULT_STUDIO_CONFIG)});
      onNotify?.('info', 'Studio reset', 'Restored built-in Notebook Studio defaults.');
    }
  }, [activeNbTheme, onPatchNotebookTheme, onNotify]);

  const handleStudioCancel = useCallback(() => {
    if (studioSessionOriginRef.current) {
      onPatchNotebookTheme?.(studioSessionOriginRef.current);
    }
    studioUndoRef.current = [];
    studioRedoRef.current = [];
    studioSessionOriginRef.current = null;
    setStudioComparing(false);
    onChangeLeftPanel('none');
  }, [onPatchNotebookTheme, onChangeLeftPanel]);

  const handleStudioSave = useCallback(() => {
    studioSessionOriginRef.current = {
      ...activeNbTheme,
      studio: cloneStudioConfig(activeNbTheme.studio),
    };
    setStudioComparing(false);
    onNotify?.('success', 'Notebook Studio saved', 'Your custom notebook style is saved locally.');
  }, [activeNbTheme, onNotify]);

  void studioHistTick;
  const displayNbTheme: NotebookCustomTheme =
    studioComparing && studioSessionOriginRef.current
      ? studioSessionOriginRef.current
      : activeNbTheme;
  const effectiveHighlightOpacity = displayNbTheme.studio
    ? displayNbTheme.studio.highlighter.opacity
    : highlightOpacity;
  const [laserPanelOpen, setLaserPanelOpen] = useState(true);
  useEffect(() => { if (laserActive) setLaserPanelOpen(true); }, [laserActive]);
  const [tocOpen, setTocOpen] = useState(false);
  const [notebookDrawMode, setNotebookDrawMode] =
    useState<NotebookDrawMode>('none');
  const [notebookPenColor, setNotebookPenColor] = useState('#1d4ed8');
  const [repeatedChromeSignatures, setRepeatedChromeSignatures] = useState<
    Set<string>
  >(() => new Set());
  const reflowCacheRef = useRef<Map<number, ReflowPageData>>(new Map());
  const [tocEntries, setTocEntries] = useState<NotebookTocEntry[]>([]);
  const [scanningToc, setScanningToc] = useState(false);
  const [exportingNotebookPdf, setExportingNotebookPdf] = useState(false);

  // Movable, collapsible floating Notebook toolbar state (persisted locally)
  const nbDeskRef = useRef<HTMLDivElement | null>(null);
  const nbToolbarRef = useRef<HTMLDivElement | null>(null);
  const [nbToolbarPos, setNbToolbarPos] = useState<{top: number; right: number}>(() => {
    try {
      const raw = localStorage.getItem('ff_nb_toolbar_pos_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as {top?: number; right?: number};
        if (
          typeof parsed.top === 'number' &&
          Number.isFinite(parsed.top) &&
          typeof parsed.right === 'number' &&
          Number.isFinite(parsed.right)
        ) {
          return {
            top: Math.max(8, parsed.top),
            right: Math.max(8, parsed.right),
          };
        }
      }
    } catch {
      // ignore storage errors
    }
    return {top: 32, right: 16};
  });
  const [nbToolbarFloating, setNbToolbarFloating] = useState<boolean>(false);
  const [nbToolbarCollapsed, setNbToolbarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ff_nb_toolbar_collapsed_v1') === '1';
    } catch {
      return false;
    }
  });
  // NoteIn-style tablet Zoom Lock (prevents accidental palm pinch-zoom while writing)
  const [zoomLocked, setZoomLocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ff_zoom_locked_v1') === '1';
    } catch {
      return false;
    }
  });
  const [zoomPopoverOpen, setZoomPopoverOpen] = useState(false);
  useEffect(() => {
    if (!zoomPopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest('[data-floating-zoom-pill="true"]')) {
        setZoomPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setZoomPopoverOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [zoomPopoverOpen]);
  const zoomLockedRef = useRef<boolean>(zoomLocked);
  zoomLockedRef.current = zoomLocked;
  const toggleZoomLock = useCallback(() => {
    setZoomLocked((prev) => {
      const next = !prev;
      zoomLockedRef.current = next;
      try {
        localStorage.setItem('ff_zoom_locked_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('ff_nb_toolbar_pos_v1', JSON.stringify(nbToolbarPos));
    } catch {
      // ignore
    }
  }, [nbToolbarPos]);
  useEffect(() => {
    const clampToDesk = () => {
      const deskRect = nbDeskRef.current?.getBoundingClientRect();
      const barRect = nbToolbarRef.current?.getBoundingClientRect();
      if (!deskRect || deskRect.width <= 0 || deskRect.height <= 0) return;
      const barW = barRect?.width || 48;
      const barH = barRect?.height || 160;
      const minTop = showRuler ? 28 : 8;
      const maxRight = Math.max(8, Math.floor(deskRect.width - barW - 8));
      const maxTop = Math.max(minTop, Math.floor(deskRect.height - barH - 8));
      setNbToolbarPos((prev) => {
        const nextTop = Math.max(minTop, Math.min(maxTop, prev.top));
        const nextRight = Math.max(8, Math.min(maxRight, prev.right));
        if (nextTop === prev.top && nextRight === prev.right) return prev;
        return {top: nextTop, right: nextRight};
      });
    };
    clampToDesk();
    window.addEventListener('resize', clampToDesk, {passive: true});
    window.addEventListener('orientationchange', clampToDesk, {passive: true});
    window.visualViewport?.addEventListener('resize', clampToDesk, {
      passive: true,
    });
    return () => {
      window.removeEventListener('resize', clampToDesk);
      window.removeEventListener('orientationchange', clampToDesk);
      window.visualViewport?.removeEventListener('resize', clampToDesk);
    };
  }, [showRuler]);
  useEffect(() => {
    try {
      localStorage.setItem(
        'ff_nb_toolbar_collapsed_v1',
        nbToolbarCollapsed ? '1' : '0'
      );
    } catch {
      // ignore
    }
  }, [nbToolbarCollapsed]);

  const handleNbToolbarDragStart = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const minTop = showRuler ? 28 : 8;
      const deskRect = nbDeskRef.current?.getBoundingClientRect();
      const barRect = nbToolbarRef.current?.getBoundingClientRect();
      const startTop = nbToolbarFloating
        ? nbToolbarPos.top
        : Math.max(minTop, Math.round((barRect?.top ?? 0) - (deskRect?.top ?? 0)));
      const startRight = nbToolbarFloating
        ? nbToolbarPos.right
        : Math.max(8, Math.round((deskRect?.right ?? 0) - (barRect?.right ?? 0)));
      const maxTop = deskRect && barRect
        ? Math.max(minTop, deskRect.height - barRect.height - 12)
        : 600;
      const maxRight = deskRect && barRect
        ? Math.max(12, deskRect.width - barRect.width - 12)
        : 800;

      let detached = nbToolbarFloating;
      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!detached && Math.hypot(dx, dy) < 4) return;
        if (!detached) {
          detached = true;
          setNbToolbarFloating(true);
        }
        const nextTop = Math.round(Math.max(minTop, Math.min(maxTop, startTop + dy)));
        const nextRight = Math.round(
          Math.max(8, Math.min(maxRight, startRight - dx))
        );
        setNbToolbarPos({top: nextTop, right: nextRight});
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [nbToolbarFloating, nbToolbarPos, showRuler]
  );

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pagesStageRef = useRef<HTMLDivElement | null>(null);
  const pinchZoomHudRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [containerSize, setContainerSize] = useState<{w: number; h: number}>(
    () => ({
      w:
        typeof window !== 'undefined'
          ? Math.max(320, Math.round(window.innerWidth))
          : 900,
      h:
        typeof window !== 'undefined'
          ? Math.max(400, Math.round(window.innerHeight - 110))
          : 700,
    })
  );

  // Reload per-document notebook note-making state when switching files or working copies
  useEffect(() => {
    setNotebookDocState(loadNotebookDocState(effectiveDocKey));
    reflowCacheRef.current = new Map();
    setTocEntries([]);
    setNotebookDrawMode('none');
  }, [effectiveDocKey, tab.version, notebookStateRevision]);

  // Detect repeated running headers/footers across pages once when Notebook mode opens
  useEffect(() => {
    if (!pdfDoc || !notebookMode) return;
    let cancelled = false;
    void detectDocumentRepeatedChrome(pdfDoc)
      .then((sigs) => {
        if (cancelled) return;
        setRepeatedChromeSignatures((prev) => {
          if (
            prev.size === sigs.size &&
            Array.from(prev).every((s) => sigs.has(s))
          ) {
            return prev;
          }
          return sigs;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setRepeatedChromeSignatures((prev) =>
            prev.size === 0 ? prev : new Set()
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, notebookMode]);

  const notebookDocStateRef = useRef(notebookDocState);
  notebookDocStateRef.current = notebookDocState;

  const patchNotebookDocState = useCallback(
    (updater: (prev: NotebookDocState) => NotebookDocState) => {
      if (readOnlyOriginal) return;
      const next = updater(notebookDocStateRef.current);
      notebookDocStateRef.current = next;
      setNotebookDocState(next);
      saveNotebookDocState(effectiveDocKey, next);
      onNotebookDocStateChange?.(next);
    },
    [effectiveDocKey, onNotebookDocStateChange, readOnlyOriginal]
  );

  const rebuildTocFromCache = useCallback(() => {
    const entries: NotebookTocEntry[] = [];
    const pages = Array.from(reflowCacheRef.current.values()).sort(
      (a, b) => a.pageNumber - b.pageNumber
    );
    for (const p of pages) {
      for (const b of p.blocks) {
        if (b.kind === 'heading') {
          entries.push({
            id: b.id,
            pageNumber: p.pageNumber,
            level: b.level,
            text: b.text,
          });
        }
      }
    }
    setTocEntries((prev) => {
      if (
        prev.length === entries.length &&
        prev.every(
          (e, idx) =>
            e.id === entries[idx].id &&
            e.pageNumber === entries[idx].pageNumber &&
            e.level === entries[idx].level &&
            e.text === entries[idx].text
        )
      ) {
        return prev;
      }
      return entries;
    });
  }, []);

  const handleReflowDataReady = useCallback(
    (pageNum: number, data: ReflowPageData) => {
      reflowCacheRef.current.set(pageNum, data);
      rebuildTocFromCache();
    },
    [rebuildTocFromCache]
  );

  // When opening Contents drawer, scan uncached pages (up to 40) offline so full chapter TOC appears
  useEffect(() => {
    if (!tocOpen || !pdfDoc) return;
    let cancelled = false;
    const totalToScan = Math.min(pdfDoc.numPages, 40);
    const missing: number[] = [];
    for (let p = 1; p <= totalToScan; p++) {
      if (!reflowCacheRef.current.has(p)) missing.push(p);
    }
    if (missing.length === 0) {
      rebuildTocFromCache();
      return;
    }
    setScanningToc(true);
    async function scanPages() {
      try {
        for (const p of missing) {
          if (cancelled) return;
          const page = await pdfDoc!.getPage(p);
          const data = await extractPdfPageReflow(page, p, {
            renderImages: false,
            repeatedChromeSignatures,
          });
          if (cancelled) return;
          if (!reflowCacheRef.current.has(p)) {
            reflowCacheRef.current.set(p, data);
          }
        }
        if (!cancelled) rebuildTocFromCache();
      } finally {
        if (!cancelled) setScanningToc(false);
      }
    }
    void scanPages();
    return () => {
      cancelled = true;
    };
  }, [tocOpen, pdfDoc, repeatedChromeSignatures, rebuildTocFromCache]);

  const handleAddStickyNote = useCallback(() => {
    const existingOnPage = notebookDocState.stickyNotes.filter(
      (s) => s.pageNumber === tab.currentPage
    ).length;
    const offset = (existingOnPage % 5) * 0.05;
    const sticky: NotebookStickyNote = {
      id: `sticky-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageNumber: tab.currentPage,
      x: Math.min(0.72, 0.58 + offset * 0.5),
      y: Math.min(0.75, 0.14 + offset),
      color: STICKY_NOTE_COLORS[0].bg,
      text: '',
      createdAt: Date.now(),
    };
    patchNotebookDocState((prev) => ({
      ...prev,
      stickyNotes: [...prev.stickyNotes, sticky],
    }));
    setNotebookDrawMode('none');
  }, [notebookDocState.stickyNotes, patchNotebookDocState, tab.currentPage]);

  const handleExportNotebookPdf = useCallback(async () => {
    if (!pdfDoc || exportingNotebookPdf) return;
    setExportingNotebookPdf(true);
    try {
      const pages: ReflowPageData[] = [];
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const cached = reflowCacheRef.current.get(p);
        if (cached && (cached.imageCount === 0 || cached.blocks.some((b) => b.kind === 'figure' && b.dataUrl))) {
          pages.push(cached);
        } else {
          const page = await pdfDoc.getPage(p);
          const extracted = await extractPdfPageReflow(page, p, {
            renderImages: true,
            repeatedChromeSignatures,
          });
          reflowCacheRef.current.set(p, extracted);
          pages.push(extracted);
        }
      }
      const pdfBytes = await exportNotebookViewToPdf({
        docName: tab.name,
        pages,
        theme: activeNbTheme,
        docState: notebookDocState,
        stylusStrokes,
        includeAttribution: includeExportAttribution,
      });
      const base = tab.name.replace(/\.pdf$/i, '') || 'notebook';
      downloadPdfBytes(pdfBytes, `${base}-notebook.pdf`);
      onNotify(
        'success',
        'Exported Notebook View as PDF',
        `${pages.length} page${pages.length === 1 ? '' : 's'} saved offline.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not export Notebook PDF',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setExportingNotebookPdf(false);
    }
  }, [
    pdfDoc,
    exportingNotebookPdf,
    repeatedChromeSignatures,
    tab.name,
    activeNbTheme,
    notebookDocState,
    stylusStrokes,
    includeExportAttribution,
    onNotify,
  ]);

  useEffect(() => {
    if (exportNotebookPdfRef) {
      exportNotebookPdfRef.current = handleExportNotebookPdf;
      return () => {
        exportNotebookPdfRef.current = null;
      };
    }
    return undefined;
  }, [exportNotebookPdfRef, handleExportNotebookPdf]);

  useEffect(() => {
    if (getReflowPageDataRef) {
      getReflowPageDataRef.current = (pNum: number) =>
        reflowCacheRef.current.get(pNum);
      return () => {
        getReflowPageDataRef.current = null;
      };
    }
    return undefined;
  }, [getReflowPageDataRef]);

  useEffect(() => {
    if (!getPagePlainTextRef) return undefined;
    getPagePlainTextRef.current = async (pNum: number) => {
      if (!pdfDoc) return '';
      try {
        const clamped = Math.max(1, Math.min(pdfDoc.numPages, pNum));
        const page = await pdfDoc.getPage(clamped);
        const content = await page.getTextContent();
        return content.items
          .map((it) => (it as {str?: string}).str ?? '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      } catch {
        return '';
      }
    };
    return () => {
      getPagePlainTextRef.current = null;
    };
  }, [getPagePlainTextRef, pdfDoc]);

  useEffect(() => {
    let active = true;
    let probeTimer: number | null = null;
    const forceReload = forceReloadNextRef.current;
    forceReloadNextRef.current = false;

    const isSameTabReload = loadedTabIdRef.current === tab.id;
    loadedTabIdRef.current = tab.id;

    if (!isSameTabReload) {
      const initRatio =
        typeof tab.initialScrollOffsetRatio === 'number' &&
        Number.isFinite(tab.initialScrollOffsetRatio)
          ? Math.max(0, Math.min(0.99, tab.initialScrollOffsetRatio))
          : 0;
      scrollAnchorRef.current = {
        pageNumber: Math.max(1, tab.currentPage),
        offsetRatio: initRatio,
      };
      pendingInitialScrollTopRef.current =
        typeof tab.initialScrollTop === 'number' && tab.initialScrollTop > 0
          ? {
              tabId: tab.id,
              scrollTop: tab.initialScrollTop,
              offsetRatio: initRatio,
            }
          : null;
      lastScrollReportedPageRef.current = tab.currentPage;
    }

    async function init() {
      const cached = !forceReload ? pdfTabDocumentManager.getTabEntry(tab.id) : undefined;
      if (!isSameTabReload && !cached) {
        setLoadingDoc(true);
      }
      setLoadError(null);
      try {
        // Per-tab owned PDFDocumentProxy & PdfRenderQueue: switching tabs never destroys other tabs!
        const resource = await pdfTabDocumentManager.acquireTab(
          tab.id,
          tab.bytes,
          tab.name,
          {forceReload}
        );
        if (!active) return;
        const doc = resource.pdfDoc;
        setTabRenderQueue(resource.renderQueue);

        // Read Page 1 base dimensions BEFORE first render so page heights & Fit-Width are exact immediately
        let firstSize: PageBaseSize = DEFAULT_A4_SIZE;
        if (doc.numPages >= 1) {
          try {
            const p1 = await doc.getPage(1);
            if (!active) return;
            const vp1 = p1.getViewport({scale: 1});
            if (vp1.width > 0 && vp1.height > 0) {
              firstSize = {width: vp1.width, height: vp1.height};
            }
          } catch {
            // Fall back to default A4
          }
        }

        const initialSizes = new Map<number, PageBaseSize>();
        initialSizes.set(1, firstSize);

        setBasePageSize(firstSize);
        setPageSizesMap(initialSizes);
        setNbMeasuredHeights(new Map());
        setPdfDoc(doc);
        setLoadingDoc(false);
        setRenderEpoch((e) => e + 1);

        if (doc.numPages !== tab.numPages) {
          onUpdateTabRef.current({
            numPages: doc.numPages,
            currentPage: Math.min(currentPageRef.current, doc.numPages),
          });
        }

        // Probe pages 2..N in non-blocking batches, committing setPageSizesMap AT MOST ONCE
        if (doc.numPages > 1) {
          const BATCH_SIZE = 32;
          let nextPage = 2;
          let totalDiffs = 0;
          const discovered = new Map<number, PageBaseSize>(initialSizes);

          const probeBatch = async () => {
            if (!active) return;
            const end = Math.min(doc.numPages, nextPage + BATCH_SIZE - 1);
            for (let p = nextPage; p <= end; p++) {
              if (!active) return;
              try {
                const pg = await doc.getPage(p);
                const vp = pg.getViewport({scale: 1});
                if (vp.width > 0 && vp.height > 0) {
                  if (
                    Math.abs(vp.width - firstSize.width) >= 2 ||
                    Math.abs(vp.height - firstSize.height) >= 2
                  ) {
                    discovered.set(p, {width: vp.width, height: vp.height});
                    totalDiffs++;
                  }
                }
              } catch {
                // Skip unreadable page metadata
              }
            }
            if (!active) return;
            nextPage = end + 1;
            if (nextPage <= doc.numPages) {
              const scheduleIdle =
                typeof window !== 'undefined' && 'requestIdleCallback' in window
                  ? (cb: () => void) =>
                      (window as Window & {
                        requestIdleCallback: (fn: () => void, opts?: {timeout: number}) => number;
                      }).requestIdleCallback(cb, {timeout: 120})
                  : (cb: () => void) => window.setTimeout(cb, 32);
              probeTimer = scheduleIdle(() => void probeBatch()) as unknown as number;
            } else if (totalDiffs > 0) {
              setPageSizesMap(new Map(discovered));
            }
          };

          probeTimer = window.setTimeout(() => void probeBatch(), 60);
        }
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : 'Failed to parse PDF document.';
        renderDiagnostics.log({
          tabId: tab.id,
          tabName: tab.name,
          pageNumber: tab.currentPage,
          reason: `Document load failed: ${message}`,
          attempt: 1,
        });
        setLoadError(message);
        setPdfDoc(null);
        setLoadingDoc(false);
      }
    }

    void init();

    return () => {
      active = false;
      if (probeTimer !== null) {
        window.clearTimeout(probeTimer);
      }
      // Do NOT destroy loadedDoc on tab switch! pdfTabDocumentManager retains it and calls cleanup() when hidden.
    };
  }, [tab.id, tab.version, tab.bytes, tab.name, reloadNonce]);

  // Self-healing render triggers: re-render any unready visible pages on focus, visibilitychange, zoom, resize
  useEffect(() => {
    const bump = () => setRenderEpoch((e) => e + 1);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        bump();
      }
    };
    window.addEventListener('focus', bump);
    window.addEventListener('resize', bump);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', bump);
      window.removeEventListener('resize', bump);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    setRenderEpoch((e) => e + 1);
  }, [containerSize.w, containerSize.h]);

  useEffect(() => {
    if (rerenderAllPagesRef) {
      rerenderAllPagesRef.current = () => {
        renderQueue.clear();
        setRenderEpoch((e) => e + 1);
      };
    }
    if (reloadDocumentRef) {
      reloadDocumentRef.current = async () => {
        renderQueue.clear();
        forceReloadNextRef.current = true;
        setReloadNonce((n) => n + 1);
      };
    }
    return () => {
      if (rerenderAllPagesRef) rerenderAllPagesRef.current = null;
      if (reloadDocumentRef) reloadDocumentRef.current = null;
    };
  }, [rerenderAllPagesRef, reloadDocumentRef, renderQueue]);

  useEffect(() => {
    setPageInput(String(tab.currentPage));
  }, [tab.currentPage]);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    // Synchronous initial measurement before first paint avoids 900px -> realWidth scale flash
    const initRect = el.getBoundingClientRect();
    const initW = Math.round(initRect.width);
    const initH = Math.round(initRect.height);
    if (initW > 40 && initH > 40) {
      setContainerSize((prev) =>
        Math.abs(prev.w - initW) < 4 && Math.abs(prev.h - initH) < 4
          ? prev
          : {w: initW, h: initH}
      );
    }

    let resizeTimer: number | null = null;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      if (w < 40 || h < 40) return;
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        setContainerSize((prev) => {
          // Ignore scrollbar-gutter toggle (~15px) or minor mobile address-bar height jitter
          // so loading a tall document never cancels & restarts canvas renders mid-load.
          const widthDiff = Math.abs(prev.w - w);
          const heightDiff = Math.abs(prev.h - h);
          if (widthDiff < 6 && heightDiff < 24) return prev;
          const vpEl = viewportRef.current;
          const stEl = pagesStageRef.current;
          if (stEl && stEl.style.transform && !gpuPinchStateRef.current.active) {
            stEl.style.transform = '';
            stEl.style.willChange = 'auto';
          }
          if (vpEl && stEl && !pendingGpuCommitAnchorRef.current) {
            pendingGpuCommitAnchorRef.current = {
              expectedScale: effectiveScaleRef.current,
              ...captureContentPointAnchorFromDom({
                viewportEl: vpEl,
                stageEl: stEl,
                oldScale: effectiveScaleRef.current,
              }),
            };
          }
          return {w, h};
        });
      }, 100);
    });
    observer.observe(el);
    return () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  // Clear pending scroll timers/rAF on unmount
  useEffect(() => {
    return () => {
      if (scrollPageDebounceRef.current !== null) {
        window.clearTimeout(scrollPageDebounceRef.current);
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      renderQueue.clear();
    };
  }, [renderQueue]);

  const nbZoomFactor = tab.fitMode === 'custom' ? tab.zoom : 1.0;
  const nbZoomFactorRef = useRef(nbZoomFactor);
  nbZoomFactorRef.current = nbZoomFactor;
  const emptyNbHeightsRef = useRef<Map<number, number>>(new Map());
  const nbLayoutKey = [
    notebookMode ? 1 : 0,
    nbZoomFactor,
    readingWidth,
    activeNbTheme.paperStyle,
    activeNbTheme.lineHeight,
    activeNbTheme.fontFamily,
    activeNbTheme.fontSizeRatio,
    activeNbTheme.pageWidth,
    activeNbTheme.sideMarginUnits,
    activeNbTheme.textAlign,
    activeNbTheme.showMarginLine ? 1 : 0,
    activeNbTheme.marginLineUnits,
    containerSize.w,
  ].join('|');
  const lastNbLayoutKeyRef = useRef<string>(nbLayoutKey);
  const effectiveNbMeasuredHeights =
    lastNbLayoutKeyRef.current === nbLayoutKey
      ? nbMeasuredHeights
      : emptyNbHeightsRef.current;

  // Reset measured Notebook page heights whenever layout-affecting parameters change
  // (including zoomFactor and readingWidth) so stale heights from a previous zoom/orientation
  // never cause overlap or massive gaps. Sync invalidation above prevents useLayoutEffect races.
  useEffect(() => {
    lastNbLayoutKeyRef.current = nbLayoutKey;
    setNbMeasuredHeights((prev) => (prev.size === 0 ? prev : new Map()));
  }, [nbLayoutKey]);

  // Stable callback (NO tab.currentPage dependency!) — prevents re-rendering pages on scroll
  const handlePageDimensions = useCallback(
    (pageNum: number, w: number, h: number) => {
      if (w <= 0 || h <= 0) return;
      setPageSizesMap((prev) => {
        const existing = prev.get(pageNum);
        if (
          existing &&
          Math.abs(existing.width - w) < 1 &&
          Math.abs(existing.height - h) < 1
        ) {
          return prev;
        }
        const next = new Map(prev);
        next.set(pageNum, {width: w, height: h});
        return next;
      });
    },
    []
  );

  const handleMeasuredNotebookHeight = useCallback(
    (pageNum: number, heightPx: number) => {
      if (heightPx < 120) return;
      setNbMeasuredHeights((prev) => {
        const existing = prev.get(pageNum);
        if (existing !== undefined && Math.abs(existing - heightPx) < 2) {
          return prev;
        }
        const next = new Map(prev);
        next.set(pageNum, Math.round(heightPx));
        return next;
      });
    },
    []
  );

  const effectiveScale = useMemo(() => {
    const isPhone = containerSize.w < 640;
    const padX = isPhone ? 24 : 96;
    const padY = isPhone ? 32 : 64;
    const availW = Math.max(240, containerSize.w - padX);
    const availH = Math.max(240, containerSize.h - padY);
    let raw = tab.zoom;
    if (tab.fitMode === 'width') {
      // Keep single/continuous pages near a calm reading width (Narrow 760 / Comfortable 900 / Wide 1000)
      const fitWidthCap =
        readingWidth === 'narrow'
          ? Math.min(availW, 760)
          : readingWidth === 'wide'
            ? Math.min(availW, 1000)
            : Math.min(availW, 900);
      const targetW =
        tab.viewMode === 'double'
          ? Math.min(availW, 1320) / 2 - 14
          : fitWidthCap;
      raw = Math.max(0.25, Math.min(MAX_DOC_ZOOM, targetW / basePageSize.width));
    } else if (tab.fitMode === 'page') {
      const targetW = tab.viewMode === 'double' ? availW / 2 - 14 : availW;
      const scaleW = targetW / basePageSize.width;
      const scaleH = availH / basePageSize.height;
      raw = Math.max(0.25, Math.min(MAX_DOC_ZOOM, Math.min(scaleW, scaleH)));
    }
    return Math.round(raw * 1000) / 1000;
  }, [
    containerSize.w,
    containerSize.h,
    tab.fitMode,
    tab.viewMode,
    tab.zoom,
    basePageSize.width,
    basePageSize.height,
    readingWidth,
  ]);

  // Exact cumulative layout for every page 1..N (reserves heights before pages render!)
  const continuousLayout = useMemo(() => {
    const isPhone = containerSize.w < 640;
    const padY = isPhone ? 20 : 32;
    const numPages = pdfDoc?.numPages ?? tab.numPages;

    if (notebookMode) {
      const nbWidthCap = Math.min(
        activeNbTheme.pageWidth,
        getReadingWidthCapPx(readingWidth)
      );
      const nbMetrics = computeNotebookPageMetrics(
        activeNbTheme.lineHeight,
        nbZoomFactor,
        containerSize.w,
        {
          pageWidthPx: nbWidthCap,
          sideMarginUnits: activeNbTheme.sideMarginUnits,
          showMarginLine: activeNbTheme.showMarginLine,
          marginLineUnits: activeNbTheme.marginLineUnits,
        }
      );
      const defaultNbSize: PageBaseSize = {
        width: nbMetrics.pageWidthPx,
        height: Math.max(
          nbMetrics.unitPx * 28,
          Math.round(nbMetrics.pageWidthPx * 1.25)
        ),
      };
      return computeContinuousLayout({
        numPages,
        scale: 1,
        defaultSize: defaultNbSize,
        measuredHeights: effectiveNbMeasuredHeights,
        gapPx: CONTINUOUS_GAP_PX,
        paddingTopPx: padY,
        paddingBottomPx: padY,
      });
    }

    let effectivePageSizes = pageSizesMap;
    if (pageReflowShifts && Object.keys(pageReflowShifts).length > 0) {
      let anyExpanded = false;
      const expanded = new Map<number, PageBaseSize>(pageSizesMap);
      for (const [k, shifts] of Object.entries(pageReflowShifts)) {
        const pNum = Number(k);
        if (!Number.isFinite(pNum) || !Array.isArray(shifts) || shifts.length === 0) {
          continue;
        }
        const extraNorm = getTotalPageExpansionNorm(shifts);
        if (extraNorm > 0.001) {
          const baseSz = pageSizesMap.get(pNum) ?? basePageSize;
          expanded.set(pNum, {
            width: baseSz.width,
            height: baseSz.height * (1 + extraNorm),
          });
          anyExpanded = true;
        }
      }
      if (anyExpanded) {
        effectivePageSizes = expanded;
      }
    }

    return computeContinuousLayout({
      numPages,
      scale: effectiveScale,
      pageSizes: effectivePageSizes,
      defaultSize: basePageSize,
      gapPx: CONTINUOUS_GAP_PX,
      paddingTopPx: padY,
      paddingBottomPx: padY,
    });
  }, [
    containerSize.w,
    pdfDoc?.numPages,
    tab.numPages,
    notebookMode,
    activeNbTheme.pageWidth,
    activeNbTheme.lineHeight,
    activeNbTheme.sideMarginUnits,
    activeNbTheme.showMarginLine,
    activeNbTheme.marginLineUnits,
    nbZoomFactor,
    effectiveNbMeasuredHeights,
    effectiveScale,
    pageSizesMap,
    basePageSize,
    pageReflowShifts,
    readingWidth,
  ]);

  const continuousLayoutRef = useRef(continuousLayout);
  continuousLayoutRef.current = continuousLayout;
  const containerSizeRef = useRef(containerSize);
  containerSizeRef.current = containerSize;
  const effectiveOverscan = performanceMode ? 0 : CONTINUOUS_OVERSCAN_PAGES;
  const effectiveOverscanRef = useRef(effectiveOverscan);
  effectiveOverscanRef.current = effectiveOverscan;

  // Virtualisation window in Continuous mode: only commits React state when the mounted
  // page range or spacer geometry actually changes (0 re-renders per intra-page scroll frame!)
  const [windowRange, setWindowRange] = useState<VisibleWindowRange>(() =>
    computeVisibleWindow(
      continuousLayout,
      scrollTopRef.current,
      Math.max(containerSize.h, 400),
      effectiveOverscan
    )
  );

  const syncWindowRange = useCallback(
    (
      nextScrollTop: number,
      layout = continuousLayoutRef.current,
      viewportH = Math.max(containerSizeRef.current.h, 400),
      overscan = effectiveOverscanRef.current
    ) => {
      scrollTopRef.current = nextScrollTop;
      const nextWin = computeVisibleWindow(layout, nextScrollTop, viewportH, overscan);
      setWindowRange((prev) =>
        prev.startPage === nextWin.startPage &&
        prev.endPage === nextWin.endPage &&
        prev.firstVisiblePage === nextWin.firstVisiblePage &&
        prev.lastVisiblePage === nextWin.lastVisiblePage &&
        Math.abs(prev.topSpacerPx - nextWin.topSpacerPx) < 0.5 &&
        Math.abs(prev.bottomSpacerPx - nextWin.bottomSpacerPx) < 0.5
          ? prev
          : nextWin
      );
    },
    []
  );

  // Derive virtualisation spacers synchronously from `continuousLayout` + mounted page range
  // so scrollHeight and page bounding rects are EXACT on render 1 of every zoom/resize change.
  const {derivedTopSpacerPx, derivedBottomSpacerPx} = useMemo(() => {
    if (tab.viewMode !== 'continuous' || continuousLayout.slots.length === 0) {
      return {derivedTopSpacerPx: 0, derivedBottomSpacerPx: 0};
    }
    const maxIdx = continuousLayout.slots.length - 1;
    const startIdx = Math.max(0, Math.min(maxIdx, windowRange.startPage - 1));
    const endIdx = Math.max(startIdx, Math.min(maxIdx, windowRange.endPage - 1));
    const topPx =
      startIdx > 0
        ? Math.max(
            0,
            continuousLayout.slots[startIdx].top -
              continuousLayout.paddingTopPx -
              continuousLayout.gapPx
          )
        : 0;
    const bottomPx =
      endIdx < maxIdx
        ? Math.max(
            0,
            continuousLayout.totalHeight -
              continuousLayout.paddingBottomPx -
              continuousLayout.slots[endIdx].bottom -
              continuousLayout.gapPx
          )
        : 0;
    return {derivedTopSpacerPx: topPx, derivedBottomSpacerPx: bottomPx};
  }, [tab.viewMode, continuousLayout, windowRange.startPage, windowRange.endPage]);

  // Preserve scroll anchor across zoom, resize, view-mode switch, Notebook toggle, and doc load
  const prevAnchorKeyRef = useRef<{
    scale: number;
    zoom: number;
    fitMode: DocumentTab['fitMode'];
    width: number;
    viewMode: ViewMode;
    notebookMode: boolean;
    pdfDoc: PDFDocumentProxy | null;
  }>({
    scale: effectiveScale,
    zoom: tab.zoom,
    fitMode: tab.fitMode,
    width: containerSize.w,
    viewMode: tab.viewMode,
    notebookMode,
    pdfDoc,
  });
  const prevLayoutRef = useRef(continuousLayout);
  const pendingCommittedScaleRef = useRef<number | null>(null);
  const pendingPinchAnchorRef = useRef<{
    oldScale: number;
    cursorViewportX: number;
    cursorViewportY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const pendingGpuCommitAnchorRef = useRef<
    (ContentPointAnchor & {expectedScale: number | null}) | null
  >(null);
  const pendingNotebookReanchorRef = useRef<{
    anchor: ContentPointAnchor;
    expiresAt: number;
  } | null>(null);

  useLayoutEffect(() => {
    const prevKey = prevAnchorKeyRef.current;
    const scaleChanged = Math.abs(prevKey.scale - effectiveScale) > 0.0005;
    const zoomChanged =
      scaleChanged ||
      Math.abs(prevKey.zoom - tab.zoom) > 0.0005 ||
      prevKey.fitMode !== tab.fitMode;
    const widthChanged = Math.abs(prevKey.width - containerSize.w) >= 2;
    const anchorTriggerChanged =
      zoomChanged ||
      widthChanged ||
      prevKey.viewMode !== tab.viewMode ||
      prevKey.notebookMode !== notebookMode ||
      prevKey.pdfDoc !== pdfDoc;

    const switchingIntoContinuous =
      prevKey.viewMode !== 'continuous' && tab.viewMode === 'continuous';

    prevAnchorKeyRef.current = {
      scale: effectiveScale,
      zoom: tab.zoom,
      fitMode: tab.fitMode,
      width: containerSize.w,
      viewMode: tab.viewMode,
      notebookMode,
      pdfDoc,
    };

    if (
      pendingCommittedScaleRef.current !== null &&
      Math.abs(effectiveScale - pendingCommittedScaleRef.current) < 0.005
    ) {
      pendingCommittedScaleRef.current = null;
    }

    // Always clear any temporary GPU pinch compositor transform synchronously before paint
    const stageEl = pagesStageRef.current;
    if (stageEl && stageEl.style.transform) {
      stageEl.style.transform = '';
      stageEl.style.willChange = 'auto';
    }
    if (pinchZoomHudRef.current) {
      pinchZoomHudRef.current.style.opacity = '0';
    }

    const reportAnchoredPage = (anchoredPage: number) => {
      if (anchoredPage < 1) return;
      lastScrollReportedPageRef.current = anchoredPage;
      if (anchoredPage !== currentPageRef.current) {
        onUpdateTabRef.current({currentPage: anchoredPage});
      }
    };

    const el = viewportRef.current;
    let resolvedScrollTop = el ? el.scrollTop : scrollTopRef.current;

    if (el && pendingGpuCommitAnchorRef.current && anchorTriggerChanged) {
      const gpuAnchor = pendingGpuCommitAnchorRef.current;
      pendingGpuCommitAnchorRef.current = null;
      if (notebookMode && gpuAnchor.pageNumber !== null) {
        pendingNotebookReanchorRef.current = {
          anchor: gpuAnchor,
          expiresAt: Date.now() + 900,
        };
      } else {
        pendingNotebookReanchorRef.current = null;
      }

      let anchoredDone = false;
      const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);

      if (stageEl && gpuAnchor.pageNumber !== null) {
        const directTarget = Array.from(stageEl.children).find(
          (c): c is HTMLElement =>
            c instanceof HTMLElement &&
            Number(c.dataset.pageNumber) === gpuAnchor.pageNumber
        );
        const targetPageEl =
          directTarget ??
          stageEl.querySelector<HTMLElement>(
            `[data-page-number="${gpuAnchor.pageNumber}"]`
          );

        if (targetPageEl) {
          const newRect = targetPageEl.getBoundingClientRect();
          if (newRect.width > 10 && newRect.height > 10) {
            const nextPos = computeAnchoredScrollFromPageRect({
              pageRect: newRect,
              anchor: gpuAnchor,
              currentScrollLeft: el.scrollLeft,
              currentScrollTop: el.scrollTop,
              maxScrollLeft,
              maxScrollTop,
            });
            el.scrollLeft = nextPos.scrollLeft;
            el.scrollTop = nextPos.scrollTop;
            resolvedScrollTop = nextPos.scrollTop;
            if (tab.viewMode === 'continuous' && pdfDoc) {
              const anchoredPage = findCurrentPageAtScroll(
                continuousLayout,
                nextPos.scrollTop,
                Math.max(containerSize.h, 400)
              );
              scrollGuardRef.current.lockForProgrammaticScroll(anchoredPage, 160);
              scrollAnchorRef.current = captureScrollAnchor(
                continuousLayout,
                nextPos.scrollTop,
                Math.max(containerSize.h, 400)
              );
              reportAnchoredPage(anchoredPage);
            }
            anchoredDone = true;
          }
        }

        // Virtualised/unmounted page fallback: compute exact slot position from continuousLayout
        if (!anchoredDone && tab.viewMode === 'continuous') {
          const slot = continuousLayout.slots[gpuAnchor.pageNumber - 1];
          if (slot && slot.height > 0) {
            const vpRect = el.getBoundingClientRect();
            const desiredVpY = gpuAnchor.targetClientY - vpRect.top;
            const slotMaxTop = Math.max(
              0,
              continuousLayout.totalHeight - Math.max(containerSize.h, 400)
            );
            const nextTop = Math.max(
              0,
              Math.min(slotMaxTop, slot.top + gpuAnchor.relY * slot.height - desiredVpY)
            );
            const contentW = Math.max(el.clientWidth, slot.width);
            const slotLeft = Math.max(0, (contentW - slot.width) / 2);
            const desiredVpX = gpuAnchor.targetClientX - vpRect.left;
            const nextLeft = Math.max(
              0,
              Math.min(maxScrollLeft, slotLeft + gpuAnchor.relX * slot.width - desiredVpX)
            );
            el.scrollLeft = nextLeft;
            el.scrollTop = Math.max(0, Math.min(maxScrollTop, nextTop));
            resolvedScrollTop = el.scrollTop;
            if (pdfDoc) {
              const anchoredPage = findCurrentPageAtScroll(
                continuousLayout,
                resolvedScrollTop,
                Math.max(containerSize.h, 400)
              );
              scrollGuardRef.current.lockForProgrammaticScroll(anchoredPage, 160);
              scrollAnchorRef.current = captureScrollAnchor(
                continuousLayout,
                resolvedScrollTop,
                Math.max(containerSize.h, 400)
              );
              reportAnchoredPage(anchoredPage);
            }
            anchoredDone = true;
          }
        }
      }

      if (!anchoredDone) {
        const isPhone = containerSize.w < 640;
        const targetScale = notebookMode ? nbZoomFactorRef.current : effectiveScale;
        const nextPos = computeCursorAnchoredScroll({
          oldScale: gpuAnchor.fallbackOldScale,
          newScale: targetScale,
          cursorViewportX: gpuAnchor.fallbackCursorVpX,
          cursorViewportY: gpuAnchor.fallbackCursorVpY,
          scrollLeft: gpuAnchor.fallbackScrollLeft,
          scrollTop: gpuAnchor.fallbackScrollTop,
          contentOriginX: isPhone ? 12 : 40,
          contentOriginY: isPhone ? 20 : 32,
        });
        const clampedLeft = Math.max(0, Math.min(maxScrollLeft, nextPos.scrollLeft));
        const clampedTop = Math.max(0, Math.min(maxScrollTop, nextPos.scrollTop));
        el.scrollLeft = clampedLeft;
        el.scrollTop = clampedTop;
        resolvedScrollTop = clampedTop;
        if (tab.viewMode === 'continuous' && pdfDoc) {
          const anchoredPage = findCurrentPageAtScroll(
            continuousLayout,
            clampedTop,
            Math.max(containerSize.h, 400)
          );
          scrollGuardRef.current.lockForProgrammaticScroll(anchoredPage, 160);
          scrollAnchorRef.current = captureScrollAnchor(
            continuousLayout,
            clampedTop,
            Math.max(containerSize.h, 400)
          );
          reportAnchoredPage(anchoredPage);
        }
      }
    } else if (el && pendingPinchAnchorRef.current && scaleChanged) {
      const pinchAnchor = pendingPinchAnchorRef.current;
      pendingPinchAnchorRef.current = null;
      const isPhone = containerSize.w < 640;
      const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const targetScale = notebookMode ? nbZoomFactorRef.current : effectiveScale;
      const nextPos = computeCursorAnchoredScroll({
        oldScale: pinchAnchor.oldScale,
        newScale: targetScale,
        cursorViewportX: pinchAnchor.cursorViewportX,
        cursorViewportY: pinchAnchor.cursorViewportY,
        scrollLeft: pinchAnchor.scrollLeft,
        scrollTop: pinchAnchor.scrollTop,
        contentOriginX: isPhone ? 12 : 40,
        contentOriginY: isPhone ? 20 : 32,
      });
      const clampedLeft = Math.max(0, Math.min(maxScrollLeft, nextPos.scrollLeft));
      const clampedTop = Math.max(0, Math.min(maxScrollTop, nextPos.scrollTop));
      el.scrollLeft = clampedLeft;
      el.scrollTop = clampedTop;
      resolvedScrollTop = clampedTop;
      if (tab.viewMode === 'continuous' && pdfDoc) {
        const anchoredPage = findCurrentPageAtScroll(
          continuousLayout,
          nextPos.scrollTop,
          Math.max(containerSize.h, 400)
        );
        scrollGuardRef.current.lockForProgrammaticScroll(anchoredPage, 160);
        scrollAnchorRef.current = captureScrollAnchor(
          continuousLayout,
          nextPos.scrollTop,
          Math.max(containerSize.h, 400)
        );
        reportAnchoredPage(anchoredPage);
      }
    } else if (tab.viewMode === 'continuous' && el && pdfDoc) {
      if (anchorTriggerChanged) {
        const anchor: ScrollAnchor = switchingIntoContinuous
          ? {pageNumber: currentPageRef.current, offsetRatio: 0}
          : {
              pageNumber: Math.max(
                1,
                Math.min(
                  continuousLayout.slots.length || 1,
                  scrollAnchorRef.current.pageNumber
                )
              ),
              offsetRatio: scrollAnchorRef.current.offsetRatio,
            };
        scrollAnchorRef.current = anchor;
        let targetTop = restoreScrollTopFromAnchor(
          continuousLayout,
          anchor,
          Math.max(containerSize.h, 400)
        );
        // Honor exact saved scrollTop on first restore of a tab if ratio was 0 or within same page
        if (
          pendingInitialScrollTopRef.current &&
          pendingInitialScrollTopRef.current.tabId === tab.id
        ) {
          const pending = pendingInitialScrollTopRef.current;
          pendingInitialScrollTopRef.current = null;
          if (pending.offsetRatio <= 0.001 && pending.scrollTop > 0) {
            targetTop = Math.min(
              Math.max(0, continuousLayout.totalHeight - Math.max(containerSize.h, 400)),
              pending.scrollTop
            );
          }
        }
        scrollGuardRef.current.lockForProgrammaticScroll(anchor.pageNumber, 240);
        if (Math.abs(el.scrollTop - targetTop) >= 0.5) {
          el.scrollTop = targetTop;
        }
        if (el.scrollWidth <= el.clientWidth + 1 || (anchor.pageNumber === 1 && anchor.offsetRatio <= 0.001)) {
          el.scrollLeft = 0;
        }
        resolvedScrollTop = targetTop;
        const anchoredPage = findCurrentPageAtScroll(
          continuousLayout,
          targetTop,
          Math.max(containerSize.h, 400)
        );
        reportAnchoredPage(anchoredPage);
      } else if (prevLayoutRef.current !== continuousLayout) {
        // If we are inside the settling window after a Notebook zoom, re-anchor directly to the
        // live page DOM rect so both above-page expansions and current-page height reflow stay locked!
        const nbReanchor = pendingNotebookReanchorRef.current;
        if (notebookMode && nbReanchor && Date.now() < nbReanchor.expiresAt && stageEl && nbReanchor.anchor.pageNumber !== null) {
          const directTarget = Array.from(stageEl.children).find(
            (c): c is HTMLElement =>
              c instanceof HTMLElement &&
              Number(c.dataset.pageNumber) === nbReanchor.anchor.pageNumber
          );
          if (directTarget) {
            const newRect = directTarget.getBoundingClientRect();
            if (newRect.width > 10 && newRect.height > 10) {
              const nextPos = computeAnchoredScrollFromPageRect({
                pageRect: newRect,
                anchor: nbReanchor.anchor,
                currentScrollLeft: el.scrollLeft,
                currentScrollTop: el.scrollTop,
                maxScrollLeft: Math.max(0, el.scrollWidth - el.clientWidth),
                maxScrollTop: Math.max(0, el.scrollHeight - el.clientHeight),
              });
              scrollGuardRef.current.lockForProgrammaticScroll(
                nbReanchor.anchor.pageNumber,
                160
              );
              el.scrollLeft = nextPos.scrollLeft;
              el.scrollTop = nextPos.scrollTop;
              resolvedScrollTop = nextPos.scrollTop;
              scrollAnchorRef.current = captureScrollAnchor(
                continuousLayout,
                nextPos.scrollTop,
                Math.max(containerSize.h, 400)
              );
              const anchoredPage = findCurrentPageAtScroll(
                continuousLayout,
                nextPos.scrollTop,
                Math.max(containerSize.h, 400)
              );
              reportAnchoredPage(anchoredPage);
            }
          }
        } else {
          if (nbReanchor && Date.now() >= nbReanchor.expiresAt) {
            pendingNotebookReanchorRef.current = null;
          }
          // Dynamic height refinement (e.g. mixed-orientation page probed or Notebook reflow measured)
          // Compensate scrollTop so the current reading page does not shift by a single pixel!
          const delta = computeScrollCompensationDelta(
            prevLayoutRef.current,
            continuousLayout,
            scrollAnchorRef.current.pageNumber
          );
          if (Math.abs(delta) >= 0.5) {
            scrollGuardRef.current.lockForProgrammaticScroll(
              scrollAnchorRef.current.pageNumber,
              140
            );
            const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
            const nextTop = Math.max(0, Math.min(maxTop, el.scrollTop + delta));
            el.scrollTop = nextTop;
            resolvedScrollTop = nextTop;
            const anchoredPage = findCurrentPageAtScroll(
              continuousLayout,
              nextTop,
              Math.max(containerSize.h, 400)
            );
            reportAnchoredPage(anchoredPage);
          }
        }
      }
    }

    // Final safety clamp: never leave scroll offsets out of bounds after zoom/mode transitions
    if (el) {
      const safeMaxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
      const safeMaxTop = Math.max(0, el.scrollHeight - el.clientHeight);
      if (el.scrollWidth <= el.clientWidth + 1) {
        if (el.scrollLeft !== 0) el.scrollLeft = 0;
      } else if (el.scrollLeft < 0 || el.scrollLeft > safeMaxLeft) {
        el.scrollLeft = Math.max(0, Math.min(safeMaxLeft, el.scrollLeft));
      }
      if (el.scrollTop < 0 || el.scrollTop > safeMaxTop) {
        el.scrollTop = Math.max(0, Math.min(safeMaxTop, el.scrollTop));
        resolvedScrollTop = el.scrollTop;
      }
    }

    syncWindowRange(
      resolvedScrollTop,
      continuousLayout,
      Math.max(containerSize.h, 400),
      effectiveOverscan
    );
    prevLayoutRef.current = continuousLayout;
  }, [
    continuousLayout,
    effectiveScale,
    tab.zoom,
    tab.fitMode,
    containerSize.w,
    containerSize.h,
    tab.viewMode,
    notebookMode,
    pdfDoc,
    effectiveOverscan,
    syncWindowRange,
  ]);

  const goToPage = useCallback(
    (target: number) => {
      const maxPage = Math.max(1, pdfDoc?.numPages ?? tab.numPages);
      const clamped = Math.max(1, Math.min(maxPage, target));
      if (scrollPageDebounceRef.current !== null) {
        window.clearTimeout(scrollPageDebounceRef.current);
        scrollPageDebounceRef.current = null;
      }
      lastScrollReportedPageRef.current = clamped;
      scrollAnchorRef.current = {pageNumber: clamped, offsetRatio: 0};
      onUpdateTabRef.current({currentPage: clamped});

      if (tab.viewMode === 'continuous' && viewportRef.current) {
        const targetTop = restoreScrollTopFromAnchor(
          continuousLayoutRef.current,
          {pageNumber: clamped, offsetRatio: 0},
          Math.max(containerSizeRef.current.h, 400)
        );
        scrollGuardRef.current.lockForProgrammaticScroll(clamped, 300);
        viewportRef.current.scrollTop = targetTop;
        syncWindowRange(targetTop);
        onScrollPositionChangeRef.current?.({
          tabId: tabIdRef.current,
          pageNumber: clamped,
          scrollTop: targetTop,
          scrollOffsetRatio: 0,
        });
      } else {
        onScrollPositionChangeRef.current?.({
          tabId: tabIdRef.current,
          pageNumber: clamped,
          scrollTop: viewportRef.current?.scrollTop ?? 0,
          scrollOffsetRatio: 0,
        });
      }
    },
    [pdfDoc?.numPages, tab.numPages, tab.viewMode, syncWindowRange]
  );

  // Expose synchronous live scroll position reader for crash-/close-safe session saving
  useEffect(() => {
    if (!getLiveScrollPositionRef) return;
    getLiveScrollPositionRef.current = () => {
      const container = viewportRef.current;
      const st = container ? container.scrollTop : scrollTopRef.current;
      const anchor =
        tab.viewMode === 'continuous' && container
          ? captureScrollAnchor(
              continuousLayoutRef.current,
              st,
              Math.max(containerSizeRef.current.h, 400)
            )
          : {pageNumber: currentPageRef.current, offsetRatio: 0};
      return {
        tabId: tabIdRef.current,
        pageNumber: Math.max(1, anchor.pageNumber || currentPageRef.current),
        scrollTop: Math.max(0, Math.round(st)),
        scrollOffsetRatio: Math.max(0, Math.min(0.99, anchor.offsetRatio)),
      };
    };
    return () => {
      getLiveScrollPositionRef.current = null;
    };
  }, [getLiveScrollPositionRef, tab.viewMode]);

  // Sync scroll when an external component (MobileBottomBar, StudyNotes, Doubt Parking, Keyboard) jumps pages
  useEffect(() => {
    if (!pdfDoc || tab.viewMode !== 'continuous' || !viewportRef.current) return;
    if (tab.currentPage === lastScrollReportedPageRef.current) return;

    lastScrollReportedPageRef.current = tab.currentPage;
    scrollAnchorRef.current = {pageNumber: tab.currentPage, offsetRatio: 0};
    const targetTop = restoreScrollTopFromAnchor(
      continuousLayoutRef.current,
      {pageNumber: tab.currentPage, offsetRatio: 0},
      Math.max(containerSizeRef.current.h, 400)
    );
    scrollGuardRef.current.lockForProgrammaticScroll(tab.currentPage, 300);
    viewportRef.current.scrollTop = targetTop;
    syncWindowRange(targetTop);
  }, [tab.currentPage, tab.viewMode, pdfDoc, syncWindowRange]);

  // Single source of truth for Continuous scroll: native {passive: true} listener +
  // rAF ref-based virtual window sync (0 re-renders inside same page) + debounced current-page & session scroll save
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || tab.viewMode !== 'continuous') return;

    const onScrollPassive = () => {
      if (scrollRafRef.current === null) {
        scrollRafRef.current = window.requestAnimationFrame(() => {
          scrollRafRef.current = null;
          const container = viewportRef.current;
          if (!container) return;
          const nextSt = container.scrollTop;
          syncWindowRange(nextSt);
          if (!scrollGuardRef.current.isLocked()) {
            scrollAnchorRef.current = captureScrollAnchor(
              continuousLayoutRef.current,
              nextSt,
              Math.max(containerSizeRef.current.h, 400)
            );
          }
        });
      }

      if (scrollGuardRef.current.isLocked()) {
        return;
      }

      if (scrollPageDebounceRef.current !== null) {
        window.clearTimeout(scrollPageDebounceRef.current);
      }
      scrollPageDebounceRef.current = window.setTimeout(() => {
        scrollPageDebounceRef.current = null;
        if (scrollGuardRef.current.isLocked()) return;
        const container = viewportRef.current;
        if (!container) return;
        const detected = findCurrentPageAtScroll(
          continuousLayoutRef.current,
          container.scrollTop,
          Math.max(containerSizeRef.current.h, 400)
        );
        if (detected !== currentPageRef.current) {
          lastScrollReportedPageRef.current = detected;
          onUpdateTabRef.current({currentPage: detected});
        }
      }, 150);

      // Debounced (~450ms) exact reading position save for persistent session restore
      if (scrollSessionDebounceRef.current !== null) {
        window.clearTimeout(scrollSessionDebounceRef.current);
      }
      scrollSessionDebounceRef.current = window.setTimeout(() => {
        scrollSessionDebounceRef.current = null;
        const container = viewportRef.current;
        if (!container) return;
        const st = container.scrollTop;
        const anchor = captureScrollAnchor(
          continuousLayoutRef.current,
          st,
          Math.max(containerSizeRef.current.h, 400)
        );
        onScrollPositionChangeRef.current?.({
          tabId: tabIdRef.current,
          pageNumber: Math.max(1, anchor.pageNumber || currentPageRef.current),
          scrollTop: Math.max(0, Math.round(st)),
          scrollOffsetRatio: Math.max(0, Math.min(0.99, anchor.offsetRatio)),
        });
      }, 450);
    };

    el.addEventListener('scroll', onScrollPassive, {passive: true});
    return () => {
      el.removeEventListener('scroll', onScrollPassive);
      if (scrollSessionDebounceRef.current !== null) {
        window.clearTimeout(scrollSessionDebounceRef.current);
        scrollSessionDebounceRef.current = null;
      }
    };
  }, [tab.viewMode, syncWindowRange]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!pdfDoc || !q) {
      setSearchMatches((prev) => (prev.length === 0 ? prev : []));
      setActiveMatchIdx((prev) => (prev === 0 ? prev : 0));
      return;
    }

    let cancelled = false;
    setSearching(true);

    async function runSearch() {
      const qLower = q.toLowerCase();
      const found: SearchMatch[] = [];
      for (let p = 1; p <= pdfDoc!.numPages; p++) {
        if (cancelled) return;
        const page = await pdfDoc!.getPage(p);
        const content = await page.getTextContent();
        let matchIndexInPage = 0;
        for (const item of content.items) {
          const str = (item as {str?: string}).str ?? '';
          const lower = str.toLowerCase();
          let pos = lower.indexOf(qLower);
          while (pos !== -1) {
            found.push({
              pageNumber: p,
              matchIndexInPage,
              snippet: str.trim().slice(0, 80),
            });
            matchIndexInPage++;
            pos = lower.indexOf(qLower, pos + qLower.length);
          }
        }
      }
      if (!cancelled) {
        setSearchMatches(found);
        setActiveMatchIdx(0);
        setSearching(false);
        if (found.length > 0) {
          goToPage(found[0].pageNumber);
        }
      }
    }

    const timer = setTimeout(() => void runSearch(), 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, pdfDoc, goToPage]);

  const stepMatch = (delta: number) => {
    if (searchMatches.length === 0) return;
    const nextIdx =
      (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    goToPage(searchMatches[nextIdx].pageNumber);
  };

  const activeMatch = searchMatches[activeMatchIdx] ?? null;

  const visiblePages: number[] = useMemo(() => {
    const total = pdfDoc?.numPages ?? tab.numPages;
    if (total <= 0) return [];
    if (tab.viewMode === 'continuous') {
      const pages: number[] = [];
      for (let p = windowRange.startPage; p <= windowRange.endPage; p++) {
        if (p >= 1 && p <= total) pages.push(p);
      }
      if (pages.length === 0) {
        pages.push(Math.max(1, Math.min(total, tab.currentPage)));
      } else if (
        scrollTopRef.current < 10 &&
        tab.currentPage === 1 &&
        !pages.includes(1)
      ) {
        pages.unshift(1);
      }
      return pages;
    }
    if (tab.viewMode === 'double') {
      const clampedCurrent = Math.max(1, Math.min(total, tab.currentPage));
      const pairStart =
        clampedCurrent % 2 === 1 ? clampedCurrent : clampedCurrent - 1;
      const pages = [pairStart];
      if (pairStart + 1 <= total) pages.push(pairStart + 1);
      return pages;
    }
    return [Math.max(1, Math.min(total, tab.currentPage))];
  }, [
    pdfDoc?.numPages,
    tab.numPages,
    tab.viewMode,
    tab.currentPage,
    windowRange.startPage,
    windowRange.endPage,
  ]);

  // Cancel stale offscreen render tasks & prioritise visible pages first
  useEffect(() => {
    const keepKeys = new Set(visiblePages.map((p) => `pdf-page-${p}`));
    renderQueue.cancelAllExcept(keepKeys);
    const focusPage =
      tab.viewMode === 'continuous'
        ? windowRange.firstVisiblePage
        : tab.currentPage;
    renderQueue.updatePriorities((key) => {
      const m = /^pdf-page-(\d+)$/.exec(key);
      if (!m) return 100;
      return Math.abs(Number(m[1]) - focusPage);
    });
  }, [
    visiblePages,
    renderQueue,
    tab.viewMode,
    tab.currentPage,
    windowRange.firstVisiblePage,
  ]);

  // Memoised per-page prop slices so editing page N never re-renders pages M != N
  const annotationsByPage = useMemo(() => {
    const map = new Map<number, PdfAnnotation[]>();
    const pinnedNotes: PdfAnnotation[] = [];
    for (const ann of tab.annotations) {
      if (ann.tool === 'note' && ann.pinnedEveryPage) {
        pinnedNotes.push(ann);
      } else {
        let arr = map.get(ann.pageNumber);
        if (!arr) {
          arr = [];
          map.set(ann.pageNumber, arr);
        }
        arr.push(ann);
      }
    }
    if (pinnedNotes.length > 0) {
      for (let p = 1; p <= tab.numPages; p++) {
        const arr = map.get(p) ?? [];
        map.set(p, [...arr, ...pinnedNotes]);
      }
    }
    return map;
  }, [tab.annotations, tab.numPages]);

  const pdfStylusByPage = useMemo(() => {
    const map = new Map<number, StylusStroke[]>();
    for (const s of stylusStrokes) {
      if (s.surface !== 'pdf') continue;
      let arr = map.get(s.pageNumber);
      if (!arr) {
        arr = [];
        map.set(s.pageNumber, arr);
      }
      arr.push(s);
    }
    return map;
  }, [stylusStrokes]);

  const nbStylusByPage = useMemo(() => {
    const map = new Map<number, StylusStroke[]>();
    for (const s of stylusStrokes) {
      if (s.surface !== 'notebook') continue;
      let arr = map.get(s.pageNumber);
      if (!arr) {
        arr = [];
        map.set(s.pageNumber, arr);
      }
      arr.push(s);
    }
    return map;
  }, [stylusStrokes]);

  const occlusionMasksByPage = useMemo(() => {
    const map = new Map<number, ImageOcclusionMask[]>();
    for (const mask of occlusionMasks) {
      let arr = map.get(mask.pageNumber);
      if (!arr) {
        arr = [];
        map.set(mask.pageNumber, arr);
      }
      arr.push(mask);
    }
    return map;
  }, [occlusionMasks]);

  const handleCommitPdfStylus = useCallback(
    (pageNum: number, next: StylusStroke[]) => {
      onCommitStylusStrokes?.('pdf', pageNum, next);
    },
    [onCommitStylusStrokes]
  );

  const handlePreviewPdfStylus = useCallback(
    (pageNum: number, next: StylusStroke[]) => {
      onPreviewStylusStrokes?.('pdf', pageNum, next);
    },
    [onPreviewStylusStrokes]
  );

  const handleAutoActivateStylus = useCallback(() => {
    onSetStylusActive?.(true);
  }, [onSetStylusActive]);

  const doublePairStart =
    tab.currentPage % 2 === 1 ? tab.currentPage : Math.max(1, tab.currentPage - 1);
  const canGoPrevPage =
    tab.viewMode === 'double' ? doublePairStart > 1 : tab.currentPage > 1;
  const canGoNextPage =
    tab.viewMode === 'double'
      ? doublePairStart + 1 < tab.numPages
      : tab.currentPage < tab.numPages;

  const cycleFilter = () => {
    const order: ReadingFilter[] = ['normal', 'sepia', 'dark'];
    const next = order[(order.indexOf(tab.readingFilter) + 1) % order.length];
    onUpdateTab({readingFilter: next});
  };

  const effectiveScaleRef = useRef(effectiveScale);
  effectiveScaleRef.current = effectiveScale;

  const captureZoomAnchor = useCallback(
    (clientX?: number, clientY?: number, expectedScale: number | null = null) => {
      const vpEl = viewportRef.current;
      const stEl = pagesStageRef.current;
      if (!vpEl || !stEl) return;
      pendingGpuCommitAnchorRef.current = {
        expectedScale,
        ...captureContentPointAnchorFromDom({
          viewportEl: vpEl,
          stageEl: stEl,
          oldScale: notebookMode ? nbZoomFactorRef.current : effectiveScaleRef.current,
          clientX,
          clientY,
        }),
      };
    },
    [notebookMode]
  );

  const setZoomCustom = useCallback(
    (nextZoom: number, opts?: {skipAnchorCapture?: boolean; clientX?: number; clientY?: number}) => {
      const clamped = clampDocZoom(nextZoom);
      if (!opts?.skipAnchorCapture) {
        captureZoomAnchor(opts?.clientX, opts?.clientY, clamped);
      }
      pendingCommittedScaleRef.current = clamped;
      onUpdateTab({
        fitMode: 'custom',
        zoom: clamped,
      });
    },
    [captureZoomAnchor, onUpdateTab]
  );

  const setFitModeAnchored = useCallback(
    (nextFitMode: DocumentTab['fitMode']) => {
      captureZoomAnchor(undefined, undefined, null);
      pendingCommittedScaleRef.current = null;
      onUpdateTab({fitMode: nextFitMode});
    },
    [captureZoomAnchor, onUpdateTab]
  );

  const setViewModeAnchored = useCallback(
    (nextViewMode: ViewMode) => {
      captureZoomAnchor(undefined, undefined, null);
      onUpdateTab({viewMode: nextViewMode});
    },
    [captureZoomAnchor, onUpdateTab]
  );

  // Page-only pinch-zoom on the document viewport (zero-lag GPU compositor phase + single crisp commit):
  // 1) Trackpad pinch (wheel with ctrlKey && !physicalCtrlHeld) on Chrome/Edge/Firefox
  // 2) Safari Mac trackpad gesturestart / gesturechange / gestureend
  // 3) Touchscreen two-finger Pointer Events pinch (stylus pen ignored; cursor/midpoint anchored)
  // Physical Ctrl+wheel, Ctrl++, Ctrl+-, Ctrl+0 are never intercepted so whole-app browser zoom still works.
  const physicalCtrlHeldRef = useRef(false);
  const gpuPinchStateRef = useRef<{
    active: boolean;
    baseScale: number;
    baseStageLeft: number;
    baseStageTop: number;
    startFocalX: number;
    startFocalY: number;
    gestureStartScale: number;
    accumulatedDeltaY: number;
    targetScale: number;
    tx: number;
    ty: number;
    appliedRatio: number;
    prevFocalX: number;
    prevFocalY: number;
    nextFocalX: number;
    nextFocalY: number;
    allowPan: boolean;
  }>({
    active: false,
    baseScale: 1,
    baseStageLeft: 0,
    baseStageTop: 0,
    startFocalX: 0,
    startFocalY: 0,
    gestureStartScale: 1,
    accumulatedDeltaY: 0,
    targetScale: 1,
    tx: 0,
    ty: 0,
    appliedRatio: 1,
    prevFocalX: 0,
    prevFocalY: 0,
    nextFocalX: 0,
    nextFocalY: 0,
    allowPan: false,
  });
  const pinchRafRef = useRef<number | null>(null);
  const pinchCommitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') physicalCtrlHeldRef.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') physicalCtrlHeldRef.current = false;
    };
    const resetCtrl = () => {
      physicalCtrlHeldRef.current = false;
    };
    const onVisibility = () => {
      if (document.hidden) physicalCtrlHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', resetCtrl);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', resetCtrl);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const applyGpuPinchFrame = useCallback(() => {
    pinchRafRef.current = null;
    const state = gpuPinchStateRef.current;
    const stage = pagesStageRef.current;
    if (!state.active || !stage || state.baseScale <= 0) return;

    // Pure gesture-origin transform (zero incremental getBoundingClientRect feedback drift!)
    const ratio = state.targetScale / state.baseScale;
    const localX = state.startFocalX - state.baseStageLeft;
    const localY = state.startFocalY - state.baseStageTop;
    const panDx = state.allowPan ? state.nextFocalX - state.startFocalX : 0;
    const panDy = state.allowPan ? state.nextFocalY - state.startFocalY : 0;
    const tx = panDx + localX * (1 - ratio);
    const ty = panDy + localY * (1 - ratio);

    stage.style.willChange = 'transform';
    stage.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${ratio.toFixed(5)})`;

    state.tx = tx;
    state.ty = ty;
    state.appliedRatio = ratio;
    state.prevFocalX = state.nextFocalX;
    state.prevFocalY = state.nextFocalY;

    if (pinchZoomHudRef.current) {
      pinchZoomHudRef.current.textContent = `${Math.round(state.targetScale * 100)}%`;
      pinchZoomHudRef.current.style.opacity = '1';
    }
  }, []);

  const commitGpuPinch = useCallback(() => {
    if (pinchCommitTimerRef.current !== null) {
      window.clearTimeout(pinchCommitTimerRef.current);
      pinchCommitTimerRef.current = null;
    }
    if (pinchRafRef.current !== null) {
      window.cancelAnimationFrame(pinchRafRef.current);
      pinchRafRef.current = null;
      applyGpuPinchFrame();
    }

    const state = gpuPinchStateRef.current;
    if (!state.active) return;
    const finalScale = state.targetScale;
    const oldScale = effectiveScaleRef.current;
    const focalX = state.nextFocalX;
    const focalY = state.nextFocalY;
    state.active = false;
    state.tx = 0;
    state.ty = 0;
    state.appliedRatio = 1;

    const el = viewportRef.current;
    const stage = pagesStageRef.current;

    if (!el || !stage || Math.abs(finalScale - oldScale) < 0.004) {
      if (stage) {
        stage.style.transform = '';
        stage.style.willChange = 'auto';
      }
      if (pinchZoomHudRef.current) {
        pinchZoomHudRef.current.style.opacity = '0';
      }
      return;
    }

    // Snapshot exact visual anchor on the transformed stage BEFORE React commits finalScale
    pendingGpuCommitAnchorRef.current = {
      expectedScale: finalScale,
      ...captureContentPointAnchorFromDom({
        viewportEl: el,
        stageEl: stage,
        oldScale,
        clientX: focalX,
        clientY: focalY,
      }),
    };

    setZoomCustom(finalScale, {skipAnchorCapture: true});
  }, [applyGpuPinchFrame, setZoomCustom]);

  const scheduleGpuPinchZoom = useCallback(
    (
      nextScale: number,
      clientX: number,
      clientY: number,
      opts: {allowPan?: boolean; debounceCommitMs?: number} = {}
    ) => {
      const clamped = clampDocZoom(nextScale);
      const state = gpuPinchStateRef.current;

      if (!state.active) {
        // Clear any leftover transform BEFORE capturing clean gesture-start stage origin
        const stage = pagesStageRef.current;
        if (stage && stage.style.transform) {
          stage.style.transform = '';
          stage.style.willChange = 'auto';
        }
        const rect = stage?.getBoundingClientRect();
        state.active = true;
        state.baseScale = effectiveScaleRef.current;
        state.baseStageLeft = rect ? rect.left : 0;
        state.baseStageTop = rect ? rect.top : 0;
        state.startFocalX = clientX;
        state.startFocalY = clientY;
        state.tx = 0;
        state.ty = 0;
        state.appliedRatio = 1;
        state.prevFocalX = clientX;
        state.prevFocalY = clientY;
      }

      state.targetScale = clamped;
      state.nextFocalX = clientX;
      state.nextFocalY = clientY;
      state.allowPan = Boolean(opts.allowPan);

      if (pinchRafRef.current === null) {
        pinchRafRef.current = window.requestAnimationFrame(applyGpuPinchFrame);
      }

      if (opts.debounceCommitMs && opts.debounceCommitMs > 0) {
        if (pinchCommitTimerRef.current !== null) {
          window.clearTimeout(pinchCommitTimerRef.current);
        }
        pinchCommitTimerRef.current = window.setTimeout(() => {
          commitGpuPinch();
        }, opts.debounceCommitMs);
      }
    },
    [applyGpuPinchFrame, commitGpuPinch]
  );

  useEffect(() => {
    const deskEl = nbDeskRef.current ?? viewportRef.current;
    const vpEl = viewportRef.current;
    if (!deskEl || !vpEl) return;

    const shouldIgnorePinchTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest(
          '[data-floating-zoom-pill], [data-stylus-toolbar], [data-laser-panel], [data-lasso-ocr-bar], [data-ink-selection-menu]'
        )
      );
    };

    const onWheel = (e: WheelEvent) => {
      if (zoomLockedRef.current) return;
      if (
        !shouldHandleWheelAsPagePinch({
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          physicalCtrlHeld: physicalCtrlHeldRef.current,
          pinchZoomTarget,
        })
      ) {
        return;
      }
      e.preventDefault();
      const state = gpuPinchStateRef.current;
      const modeMultiplier = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1;
      const clampedDy = Math.max(-120, Math.min(120, e.deltaY * modeMultiplier));
      if (!state.active) {
        state.gestureStartScale =
          pendingCommittedScaleRef.current ?? effectiveScaleRef.current;
        state.accumulatedDeltaY = 0;
      }
      state.accumulatedDeltaY += clampedDy;
      const next = computeAccumulatedWheelPinchScale(
        state.gestureStartScale,
        state.accumulatedDeltaY
      );
      scheduleGpuPinchZoom(next, e.clientX, e.clientY, {
        allowPan: false,
        debounceCommitMs: 110,
      });
    };

    // Single authoritative 2-finger touch pinch handler (works with ANY tool selected, or none)
    let pinchActive = false;
    let pinchStartDist = 0;
    let pinchBaseScale = effectiveScaleRef.current;
    let awaitAllTouchesUp = false;

    const getTwoTouchMetrics = (touches: TouchList) => {
      const t0 = touches[0];
      const t1 = touches[1];
      const dx = t1.clientX - t0.clientX;
      const dy = t1.clientY - t0.clientY;
      return {
        dist: Math.hypot(dx, dy),
        midX: (t0.clientX + t1.clientX) * 0.5,
        midY: (t0.clientY + t1.clientY) * 0.5,
      };
    };

    const startPinch = (touches: TouchList) => {
      if (zoomLockedRef.current) {
        pinchActive = false;
        return;
      }
      const m = getTwoTouchMetrics(touches);
      if (m.dist <= 8) return;
      pinchActive = true;
      pinchStartDist = m.dist;
      pinchBaseScale = gpuPinchStateRef.current.active
        ? gpuPinchStateRef.current.targetScale
        : effectiveScaleRef.current;

      // Save the page point under the initial midpoint before applying any transform
      const stage = pagesStageRef.current;
      if (stage) {
        pendingGpuCommitAnchorRef.current = {
          expectedScale: pinchBaseScale,
          ...captureContentPointAnchorFromDom({
            viewportEl: vpEl,
            stageEl: stage,
            oldScale: pinchBaseScale,
            clientX: m.midX,
            clientY: m.midY,
          }),
        };
      }
    };

    const endPinchCleanly = (commit: boolean) => {
      pinchActive = false;
      pinchStartDist = 0;
      if (gpuPinchStateRef.current.active) {
        if (commit) {
          commitGpuPinch();
        } else {
          if (pinchRafRef.current !== null) {
            window.cancelAnimationFrame(pinchRafRef.current);
            pinchRafRef.current = null;
          }
          gpuPinchStateRef.current.active = false;
          const stage = pagesStageRef.current;
          if (stage) {
            stage.style.transform = '';
            stage.style.willChange = 'auto';
          }
          if (pinchZoomHudRef.current) {
            pinchZoomHudRef.current.style.opacity = '0';
          }
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (shouldIgnorePinchTarget(e.target)) return;
      if (e.touches.length >= 2) {
        e.preventDefault();
        if (!pinchActive && !awaitAllTouchesUp) {
          startPinch(e.touches);
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        if (shouldIgnorePinchTarget(e.target) && !pinchActive) return;
        e.preventDefault();
        if (zoomLockedRef.current || awaitAllTouchesUp) return;
        if (!pinchActive) {
          startPinch(e.touches);
          return;
        }
        const m = getTwoTouchMetrics(e.touches);
        if (pinchStartDist > 8 && m.dist > 8) {
          const nextScale = clampDocZoom(
            pinchBaseScale * (m.dist / pinchStartDist)
          );
          scheduleGpuPinchZoom(nextScale, m.midX, m.midY, {
            allowPan: true,
          });
        }
      }
    };

    const onTouchEndOrCancel = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        if (pinchActive) {
          // One finger lifted first: end pinch cleanly and ignore remaining finger until all lift
          awaitAllTouchesUp = e.touches.length > 0;
          endPinchCleanly(true);
        } else if (e.touches.length === 0) {
          awaitAllTouchesUp = false;
        }
      }
    };

    // Immediately abort any in-progress finger pinch when a hardware stylus touches down
    const onPenDownAbortPinch = () => {
      if (pinchActive || gpuPinchStateRef.current.active) {
        awaitAllTouchesUp = true;
        endPinchCleanly(false);
      }
    };

    const onVisibilityOrBlur = () => {
      awaitAllTouchesUp = false;
      endPinchCleanly(true);
    };

    vpEl.addEventListener('wheel', onWheel, {passive: false});
    deskEl.addEventListener('touchstart', onTouchStart, {passive: false});
    deskEl.addEventListener('touchmove', onTouchMove, {passive: false});
    deskEl.addEventListener('touchend', onTouchEndOrCancel, {passive: true});
    deskEl.addEventListener('touchcancel', onTouchEndOrCancel, {passive: true});
    window.addEventListener('ff-pen-down', onPenDownAbortPinch);
    window.addEventListener('blur', onVisibilityOrBlur);
    document.addEventListener('visibilitychange', onVisibilityOrBlur);

    return () => {
      if (pinchRafRef.current !== null) {
        window.cancelAnimationFrame(pinchRafRef.current);
        pinchRafRef.current = null;
      }
      if (pinchCommitTimerRef.current !== null) {
        window.clearTimeout(pinchCommitTimerRef.current);
        pinchCommitTimerRef.current = null;
      }
      gpuPinchStateRef.current.active = false;
      vpEl.removeEventListener('wheel', onWheel);
      deskEl.removeEventListener('touchstart', onTouchStart);
      deskEl.removeEventListener('touchmove', onTouchMove);
      deskEl.removeEventListener('touchend', onTouchEndOrCancel);
      deskEl.removeEventListener('touchcancel', onTouchEndOrCancel);
      window.removeEventListener('ff-pen-down', onPenDownAbortPinch);
      window.removeEventListener('blur', onVisibilityOrBlur);
      document.removeEventListener('visibilitychange', onVisibilityOrBlur);
    };
  }, [pinchZoomTarget, scheduleGpuPinchZoom, commitGpuPinch]);

  const resolvedBookmarkItems = useMemo(
    () => reconcileBookmarkItems(tab.bookmarks, tab.bookmarkItems),
    [tab.bookmarks, tab.bookmarkItems]
  );

  const bookmarkByPage = useMemo(() => {
    const map = new Map<number, NotebookBookmark>();
    for (const bm of resolvedBookmarkItems) {
      map.set(bm.pageNumber, bm);
    }
    return map;
  }, [resolvedBookmarkItems]);

  const extractPlainTextForReadAloud = useCallback(
    async (pageNum: number): Promise<string> => {
      if (!pdfDoc) return '';
      const clamped = Math.max(1, Math.min(pdfDoc.numPages, pageNum));
      const page = await pdfDoc.getPage(clamped);
      const viewport = page.getViewport({scale: 1});
      const pageH = viewport.height || 792;
      const tc = await page.getTextContent();

      type RawTextItem = {
        str?: string;
        hasEOL?: boolean;
        transform?: number[];
      };

      // Group PDF.js items into visual lines in top-to-bottom, left-to-right reading order
      const positioned = (tc.items as RawTextItem[])
        .filter((it) => typeof it.str === 'string' && it.str.length > 0)
        .map((it) => {
          const x = it.transform ? it.transform[4] : 0;
          const y = it.transform ? it.transform[5] : 0;
          return {str: it.str ?? '', x, y, hasEOL: Boolean(it.hasEOL)};
        });

      positioned.sort((a, b) => {
        if (Math.abs(a.y - b.y) > 3.5) return b.y - a.y;
        return a.x - b.x;
      });

      const lines: {y: number; text: string}[] = [];
      for (const item of positioned) {
        const last = lines[lines.length - 1];
        if (last && Math.abs(last.y - item.y) <= 3.5) {
          last.text += (last.text.endsWith(' ') || item.str.startsWith(' ') ? '' : ' ') + item.str;
        } else {
          lines.push({y: item.y, text: item.str});
        }
      }

      // Exclude tiny running page-number headers/footers in the very top/bottom 5% margin
      const filtered = lines
        .filter((ln) => {
          const t = ln.text.trim();
          if (!t) return false;
          const inMarginBand = ln.y > pageH * 0.94 || ln.y < pageH * 0.06;
          if (
            inMarginBand &&
            t.length <= 28 &&
            /(?:page\s*#?\s*\d+|\b\d+\s*(?:\/|of)\s*\d+\b|^\d{1,4}$)/i.test(t)
          ) {
            return false;
          }
          return true;
        })
        .map((ln) => ln.text.replace(/[ \t]+/g, ' ').trim());

      return filtered.join('\n').trim();
    },
    [pdfDoc]
  );

  const handleReadAloudSelection = useCallback(
    (selectedText: string) => {
      if (!selectedText.trim()) return;
      onOpenReadAloud?.();
      setReadAloudSelectionQueue({text: selectedText, nonce: Date.now()});
    },
    [onOpenReadAloud]
  );

  const totalChangesCount = useMemo(
    () =>
      collectWorkingCopyChanges({
        annotations: tab.annotations,
        notebookStickies: notebookDocState.stickyNotes,
        stylusStrokes,
        bookmarks: tab.bookmarks,
        bookmarkItems: resolvedBookmarkItems,
        historyEntries,
        textEditHistory,
      }).length,
    [
      tab.annotations,
      notebookDocState.stickyNotes,
      stylusStrokes,
      tab.bookmarks,
      resolvedBookmarkItems,
      historyEntries,
      textEditHistory,
    ]
  );

  const [seenChangesCount, setSeenChangesCount] = useState<number>(totalChangesCount);
  const prevChangesTabIdRef = useRef<string>(tab.id);
  useEffect(() => {
    if (prevChangesTabIdRef.current !== tab.id) {
      prevChangesTabIdRef.current = tab.id;
      setSeenChangesCount(totalChangesCount);
      return;
    }
    if (leftPanel === 'changes') {
      setSeenChangesCount(totalChangesCount);
    } else if (totalChangesCount < seenChangesCount) {
      setSeenChangesCount(totalChangesCount);
    }
  }, [tab.id, leftPanel, totalChangesCount, seenChangesCount]);
  const unreadChangesCount =
    leftPanel === 'changes' ? 0 : Math.max(0, totalChangesCount - seenChangesCount);

  const handleJumpToChange = useCallback(
    (item: ChangeItem) => {
      if (item.pageNumber >= 1 && item.pageNumber <= tab.numPages) {
        goToPage(item.pageNumber);
      }
      setHighlightedChangeId(item.sourceId);
      if (highlightFlashTimerRef.current !== null) {
        window.clearTimeout(highlightFlashTimerRef.current);
      }
      highlightFlashTimerRef.current = window.setTimeout(() => {
        setHighlightedChangeId(null);
      }, 2800);
    },
    [goToPage, tab.numPages]
  );

  // Step 10: Quiet optional page-turn animation & paper rustle feel
  const prevFeelPageRef = useRef<number>(tab.currentPage);
  const [pageTurnPulse, setPageTurnPulse] = useState(false);
  useEffect(() => {
    if (tab.currentPage === prevFeelPageRef.current) return;
    prevFeelPageRef.current = tab.currentPage;
    if (notePowerStore?.feel.paperRustleSound) {
      playSubtleTactileSound('paper-rustle');
    }
    if (notePowerStore?.feel.pageTurnAnimation) {
      setPageTurnPulse(true);
      const t = window.setTimeout(() => setPageTurnPulse(false), 180);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [
    tab.currentPage,
    notePowerStore?.feel.paperRustleSound,
    notePowerStore?.feel.pageTurnAnimation,
  ]);

  const handleClickBookmarkRibbon = useCallback(() => {
    onChangeLeftPanel('bookmarks');
  }, [onChangeLeftPanel]);

  const templateInstanceByPage = useMemo(() => {
    const map = new Map<number, TemplatePageInstance>();
    const total = pdfDoc?.numPages ?? tab.numPages;
    for (let pNum = 1; pNum <= total; pNum++) {
      const currentPageId = tab.pageIds?.[pNum - 1];
      const inst =
        templateInstances.find(
          (t) =>
            (currentPageId && t.pageId
              ? t.pageId === currentPageId
              : t.pageNumber === pNum) &&
            shouldRenderTemplateOnPdfPage(
              t,
              Boolean(tab.isNotebookPdf),
              currentPageId
            )
        ) ??
        (Boolean(tab.isNotebookPdf)
          ? templateInstances.find(
              (t) =>
                t.placement === 'page' &&
                t.pageNumber === pNum &&
                shouldRenderTemplateOnPdfPage(t, true, t.pageId)
            )
          : undefined);
      if (inst) map.set(pNum, inst);
    }
    return map;
  }, [pdfDoc?.numPages, tab.numPages, tab.pageIds, tab.isNotebookPdf, templateInstances]);

  // Step 10: Per-page pinned stickers, washi tapes & sticky flags
  const pagePlacementsByPage = useMemo(() => {
    const map = new Map<number, PageStickerPlacement[]>();
    const placements = notePowerStore?.byDoc[effectiveDocKey]?.placements ?? [];
    for (const pl of placements) {
      const list = map.get(pl.pageNumber) ?? [];
      list.push(pl);
      map.set(pl.pageNumber, list);
    }
    return map;
  }, [notePowerStore, effectiveDocKey]);

  // Step 9: Adapt Notebook Cornell cues into flashcard generator format
  const cornellCuesList = useMemo(() => {
    const out: {pageNumber: number; cue: string; answer: string}[] = [];
    for (const [k, cue] of Object.entries(notebookDocState.cornellCues || {})) {
      const trimmed = (cue || '').trim();
      if (!trimmed) continue;
      const m = /^(\d+)/.exec(k);
      const pageNumber = m ? Number(m[1]) : tab.currentPage;
      const summary = notebookDocState.cornellSummaries?.[pageNumber] || '';
      out.push({
        pageNumber,
        cue: trimmed,
        answer: summary || `Review page ${pageNumber} notes for "${trimmed}"`,
      });
    }
    return out;
  }, [notebookDocState.cornellCues, notebookDocState.cornellSummaries, tab.currentPage]);

  // Step 11: Warm tint opacity (supports scheduled evening/morning window)
  const [warmTintTick, setWarmTintTick] = useState(0);
  useEffect(() => {
    if (!readingAidsStore?.warmTint.scheduleEnabled) return;
    const id = window.setInterval(() => setWarmTintTick((v) => v + 1), 60_000);
    return () => window.clearInterval(id);
  }, [readingAidsStore?.warmTint.scheduleEnabled]);

  const activeWarmTintOpacity = useMemo(() => {
    void warmTintTick;
    if (!readingAidsStore) return 0;
    return computeActiveWarmTintOpacity(readingAidsStore.warmTint);
  }, [readingAidsStore, warmTintTick]);

  const panelTitle =
    leftPanel === 'thumbnails'
      ? 'Pages'
      : leftPanel === 'bookmarks'
        ? `Bookmarks (${resolvedBookmarkItems.length})`
        : leftPanel === 'comments'
          ? `Comments (${collectNotesAndComments(tab.annotations, notebookDocState.stickyNotes).length})`
          : leftPanel === 'changes'
            ? `Changes (${totalChangesCount})`
            : leftPanel === 'studio'
              ? 'Notebook Studio'
              : 'Signatures';

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 w-full max-w-full overflow-hidden">
      {!focusMode && topStrip}
      <div className="flex flex-1 min-h-0 min-w-0 w-full max-w-full relative overflow-hidden">
        {/* Far-left slim inspector icon rail (desktop, hidden in Focus mode) */}
        {!focusMode && (
          <aside className="ff-desktop-flex w-11 bg-white dark:bg-[#151C28] border-r border-[#E2E8F0] dark:border-[#243044] flex-col items-center py-2.5 gap-1.5 shrink-0">
            {(
              [
                {id: 'thumbnails', icon: FileText, label: 'Pages'},
                {id: 'bookmarks', icon: Bookmark, label: 'Bookmarks'},
                {id: 'comments', icon: MessageSquare, label: 'Comments & Notes'},
                {id: 'changes', icon: History, label: 'Changes'},
                {id: 'signatures', icon: PenTool, label: 'Signatures'},
                {id: 'studio', icon: Palette, label: 'Notebook Studio'},
              ] as {id: Exclude<LeftPanelMode, 'none'>; icon: typeof FileText; label: string}[]
            ).map(({id, icon: Icon, label}) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeLeftPanel(leftPanel === id ? 'none' : id)}
                className={`relative w-8 h-8 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  leftPanel === id
                    ? 'bg-[#D93025]/10 text-[#D93025]'
                    : 'text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#141B29] dark:hover:text-slate-100'
                }`}
                title={label}
                aria-label={label}
              >
                <Icon className="w-4 h-4" />
                {id === 'bookmarks' && resolvedBookmarkItems.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-amber-600 text-white text-[9px] font-mono tabular-nums flex items-center justify-center">
                    {resolvedBookmarkItems.length > 9 ? '9+' : resolvedBookmarkItems.length}
                  </span>
                )}
                {id === 'comments' && collectNotesAndComments(tab.annotations, notebookDocState.stickyNotes).length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#D93025] text-white text-[9px] font-mono tabular-nums flex items-center justify-center">
                    {collectNotesAndComments(tab.annotations, notebookDocState.stickyNotes).length > 9
                      ? '9+'
                      : collectNotesAndComments(tab.annotations, notebookDocState.stickyNotes).length}
                  </span>
                )}
                {id === 'changes' && unreadChangesCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#D93025] text-white text-[9px] font-mono tabular-nums flex items-center justify-center">
                    {unreadChangesCount > 99 ? '99+' : unreadChangesCount}
                  </span>
                )}
              </button>
            ))}
          </aside>
        )}

        {/* Collapsible Side Panel (overlay on phone, docked on desktop; hidden in Focus mode) */}
        {!focusMode && leftPanel !== 'none' && (
          <>
            <div
              onClick={() => onChangeLeftPanel('none')}
              className="md:hidden fixed inset-0 z-[49] bg-black/45 ff-modal-backdrop-enter"
            />
            <aside
              className={`fixed md:static inset-y-0 left-0 z-[50] md:z-auto w-[min(85vw,320px)] ${
                leftPanel === 'studio'
                  ? 'md:w-80'
                  : leftPanel === 'changes' ||
                      leftPanel === 'comments' ||
                      leftPanel === 'bookmarks'
                    ? 'md:w-72'
                    : 'md:w-56'
              } bg-[#F8FAFC] dark:bg-[#121824] border-r border-[#E2E8F0] dark:border-[#243044] flex flex-col shrink-0 min-h-0 shadow-2xl md:shadow-none ff-drawer-left-enter`}
            >
              <div className="h-12 md:h-10 px-3.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between shrink-0">
                <span className="text-[13px] md:text-xs font-semibold text-[#141B29] dark:text-slate-200">
                  {panelTitle}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeLeftPanel('none')}
                  className="w-10 h-10 md:w-8 md:h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:text-[#141B29] hover:bg-slate-200/60 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Collapse Side Panel"
                  title="Collapse Side Panel"
                >
                  <X className="w-4 h-4 md:w-3.5 md:h-3.5" />
                </button>
              </div>
              {/* Mobile/tablet quick panel switcher */}
              <div className="md:hidden px-2.5 py-2 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {(
                  [
                    {id: 'thumbnails', label: 'Pages'},
                    {id: 'bookmarks', label: 'Marks'},
                    {id: 'comments', label: 'Notes'},
                    {id: 'changes', label: `Changes (${totalChangesCount})`},
                    {id: 'signatures', label: 'Signs'},
                    {id: 'studio', label: 'Studio'},
                  ] as {id: Exclude<LeftPanelMode, 'none'>; label: string}[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeLeftPanel(item.id)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                      leftPanel === item.id
                        ? 'bg-[#D93025] text-white'
                        : 'text-[#5A6578] dark:text-slate-300 bg-white dark:bg-[#18202F] border border-[#E2E8F0] dark:border-[#243044]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

            {leftPanel === 'thumbnails' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {pdfDoc &&
                  Array.from({length: tab.numPages}, (_, i) => i + 1).map(
                    (pNum) => (
                      <SidebarThumbnail
                        key={`${tab.id}-thumb-${pNum}`}
                        pdfDoc={pdfDoc}
                        pageNumber={pNum}
                        active={tab.currentPage === pNum}
                        bookmarked={tab.bookmarks.includes(pNum)}
                        onSelectPage={goToPage}
                      />
                    )
                  )}
              </div>
            )}

            {leftPanel === 'bookmarks' && (
              <BookmarksPanel
                docName={tab.name}
                currentPage={tab.currentPage}
                bookmarkItems={resolvedBookmarkItems}
                onJumpToPage={goToPage}
                onUpsertBookmark={(input) => {
                  if (onUpsertBookmark) {
                    onUpsertBookmark(input);
                  } else if (!tab.bookmarks.includes(input.pageNumber)) {
                    onToggleBookmark(input.pageNumber);
                  }
                }}
                onRemoveBookmark={(pageNum) => {
                  if (onRemoveBookmark) {
                    onRemoveBookmark(pageNum);
                  } else {
                    onToggleBookmark(pageNum);
                  }
                }}
                onNotify={onNotify}
              />
            )}

            {leftPanel === 'comments' && (
              <NotesCommentsPanel
                docName={tab.name}
                currentPage={tab.currentPage}
                annotations={tab.annotations}
                notebookStickies={notebookDocState.stickyNotes}
                onJumpToPage={goToPage}
                onUpdateAnnotation={onUpdateAnnotation}
                onDeleteAnnotation={onDeleteAnnotation}
                onUpdateNotebookSticky={(id, patch) =>
                  patchNotebookDocState((prev) => ({
                    ...prev,
                    stickyNotes: prev.stickyNotes.map((s) =>
                      s.id === id ? {...s, ...patch} : s
                    ),
                  }))
                }
                onDeleteNotebookSticky={(id) =>
                  patchNotebookDocState((prev) => ({
                    ...prev,
                    stickyNotes: prev.stickyNotes.filter((s) => s.id !== id),
                  }))
                }
                onCreateStickyNote={() => {
                  if (notebookMode) {
                    handleAddStickyNote();
                  } else {
                    onAddAnnotation({
                      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      pageNumber: tab.currentPage,
                      tool: 'note',
                      x: 0.72,
                      y: 0.12,
                      w: 0.25,
                      h: 0.18,
                      title: 'New Note',
                      text: '',
                      color: '#FEF08A',
                      strokeWidth: 1,
                      collapsed: false,
                      pinnedOpen: true,
                      createdAt: Date.now(),
                      updatedAt: Date.now(),
                    });
                  }
                }}
                onNotify={onNotify}
              />
            )}

            {leftPanel === 'changes' && (
              <ChangesPanel
                docName={tab.name}
                currentPage={tab.currentPage}
                numPages={tab.numPages}
                annotations={tab.annotations}
                notebookStickies={notebookDocState.stickyNotes}
                stylusStrokes={stylusStrokes}
                bookmarks={tab.bookmarks}
                bookmarkItems={resolvedBookmarkItems}
                historyEntries={historyEntries}
                textEditHistory={textEditHistory}
                canUndo={canUndo}
                onUndo={onUndo}
                onJumpToChange={handleJumpToChange}
                onUpdateAnnotation={onUpdateAnnotation}
                onDeleteAnnotation={onDeleteAnnotation}
                onUpdateNotebookSticky={(id, patch) =>
                  patchNotebookDocState((prev) => ({
                    ...prev,
                    stickyNotes: prev.stickyNotes.map((s) =>
                      s.id === id ? {...s, ...patch} : s
                    ),
                  }))
                }
                onDeleteNotebookSticky={(id) =>
                  patchNotebookDocState((prev) => ({
                    ...prev,
                    stickyNotes: prev.stickyNotes.filter((s) => s.id !== id),
                  }))
                }
                onDeleteStylusStroke={onDeleteStylusStroke}
                onToggleBookmark={onToggleBookmark}
                pageIds={tab.pageIds}
                pageReflowShifts={pageReflowShifts}
                templateInstances={templateInstances}
                isNotebookPdf={Boolean(tab.isNotebookPdf)}
                onRepairPageLayout={onRepairPageLayout}
                onNotify={onNotify}
              />
            )}

            {leftPanel === 'studio' && (
              <NotebookStudioSidebar
                theme={displayNbTheme}
                currentPage={tab.currentPage}
                bookmarks={resolvedBookmarkItems}
                stylusSettings={stylusSettings}
                canUndo={studioUndoRef.current.length > 0}
                canRedo={studioRedoRef.current.length > 0}
                comparingOriginal={studioComparing}
                onUndo={handleStudioUndo}
                onRedo={handleStudioRedo}
                onToggleCompare={() => setStudioComparing((v) => !v)}
                onPatchTheme={(patch) => {
                  setStudioComparing(false);
                  onPatchNotebookTheme?.(patch);
                }}
                onUpdateStudio={handleUpdateStudioConfig}
                onPatchStylusSettings={onPatchStylusSettings}
                onAddDecoration={handleAddStudioDecoration}
                onJumpToPage={goToPage}
                onResetAll={handleStudioResetAll}
                onSetAsDefault={handleSetStudioAsDefault}
                onFactoryReset={handleFactoryResetStudio}
                hasUserDefault={hasStudioUserDefault}
                onCancel={handleStudioCancel}
                onSave={handleStudioSave}
                onNotify={onNotify}
              />
            )}

            {leftPanel === 'signatures' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                <button
                  type="button"
                  onClick={onOpenSignatureModal}
                  className="w-full flex items-center justify-center gap-1.5 rounded-md bg-[#D93025] hover:bg-[#B9261C] py-1.5 px-2.5 text-xs font-medium text-white cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>New Signature</span>
                </button>

                {savedSignatures.length === 0 ? (
                  <p className="text-xs text-[#5A6578] dark:text-slate-400 text-center py-6 px-2">
                    Draw, type, or upload a signature to store it locally for reuse.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {savedSignatures.map((sig) => (
                      <div
                        key={sig.id}
                        className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-2 space-y-1.5"
                      >
                        <div className="h-12 bg-white rounded-xs border border-[#ECEFF4] flex items-center justify-center p-1 overflow-hidden">
                          <img
                            src={sig.dataUrl}
                            alt={sig.label}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="truncate text-[#5A6578] dark:text-slate-300">
                            {sig.label}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPickSignatureToPlace(sig)}
                              className="px-2 py-0.5 rounded bg-[#D93025]/10 text-[#D93025] font-medium hover:bg-[#D93025] hover:text-white transition-colors cursor-pointer"
                            >
                              Place
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSavedSignature(sig.id)}
                              className="p-0.5 text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                              aria-label={`Delete ${sig.label}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            </aside>
          </>
        )}

        {/* Central PDF Desk Viewport */}
        <div
          ref={nbDeskRef}
          data-laser-active={
            laserActive || (stylusActive && stylusSettings?.tool === 'laser')
              ? 'true'
              : undefined
          }
          style={
            notebookMode &&
            activeNbTheme.deskColor.toLowerCase() !==
              DEFAULT_NOTEBOOK_THEME.deskColor.toLowerCase()
              ? {backgroundColor: activeNbTheme.deskColor}
              : undefined
          }
          className={`flex-1 min-w-0 min-h-0 max-w-full overflow-hidden relative flex flex-col ${
            notebookMode
              ? 'ff-notebook-desk'
              : 'bg-[#F1F3F6] dark:bg-[#0D1119]'
          }`}
        >
          {/* Subtle floating Exit Focus pill-free button */}
          {focusMode && (
            <button
              type="button"
              onClick={onExitFocusMode}
              className="absolute top-3 right-4 z-30 inline-flex items-center gap-1.5 rounded-xl bg-white/95 hover:bg-white dark:bg-[#161E2E]/95 dark:hover:bg-[#161E2E] border border-slate-300/80 dark:border-slate-600/80 px-3 py-1.5 text-xs font-medium text-[#141B29] dark:text-slate-100 shadow-sm transition-colors cursor-pointer"
              title="Exit Focus Mode (Esc or Shift+F)"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[#D93025]" />
              <span>Exit Focus</span>
            </button>
          )}

          {/* Docked (default) or Detached Floating Notebook Toolbar — never covers ruler or page by default */}
          {notebookMode && !focusMode && (
            <div
              className={
                nbToolbarFloating
                  ? 'contents'
                  : 'flex-none relative z-30 flex items-center justify-end px-3 py-1.5 bg-white/95 dark:bg-[#111827]/95 border-b border-[#E2E8F0] dark:border-[#243044]'
              }
            >
            <div
              ref={nbToolbarRef}
              style={
                nbToolbarFloating
                  ? {
                      top: `${Math.max(
                        showRuler ? 28 : 8,
                        searchOpen ? Math.max(56, nbToolbarPos.top) : nbToolbarPos.top
                      )}px`,
                      right: `${nbToolbarPos.right}px`,
                      maxWidth: 'calc(100% - 16px)',
                    }
                  : undefined
              }
              className={`${
                nbToolbarFloating
                  ? 'absolute z-30 shadow-md rounded-xl border border-[#E2E8F0] dark:border-[#2A364B] bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-sm'
                  : 'relative rounded-lg border border-[#E2E8F0]/80 dark:border-[#2A364B]/80 bg-white dark:bg-[#161E2E] shadow-xs max-w-full overflow-x-auto'
              } flex items-center gap-1 px-1.5 py-1`}
              role="toolbar"
              aria-label="Notebook tools"
            >
              <button
                type="button"
                data-drag-notebook-toolbar="true"
                onPointerDown={handleNbToolbarDragStart}
                className="h-7 w-5 rounded-md inline-flex items-center justify-center text-[#94A3B8] hover:text-[#141B29] dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-grab active:cursor-grabbing shrink-0"
                title="Drag to reposition Notebook toolbar"
                aria-label="Drag Notebook toolbar"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </button>

              {!nbToolbarCollapsed && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setTocOpen((v) => !v);
                      setCustomiseOpen(false);
                    }}
                    className={`h-7 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      tocOpen
                        ? 'bg-[#D93025] text-white'
                        : 'text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title="Auto Table of Contents"
                    aria-expanded={tocOpen}
                  >
                    <ListTree className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Contents</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddStickyNote}
                    className="h-7 px-1.5 sm:px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title="Add movable sticky note to this page"
                  >
                    <StickyNote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span className="hidden md:inline">Sticky</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onSetStylusActive && onPatchStylusSettings) {
                        if (stylusActive && stylusSettings?.tool !== 'eraser-stroke' && stylusSettings?.tool !== 'eraser-area') {
                          onSetStylusActive(false);
                        } else {
                          onPatchStylusSettings({tool: 'pen'});
                          onSetStylusActive(true);
                        }
                      } else {
                        setNotebookDrawMode((m) => (m === 'pen' ? 'none' : 'pen'));
                      }
                    }}
                    className={`h-7 px-1.5 sm:px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      (stylusActive &&
                        stylusSettings?.tool !== 'eraser-stroke' &&
                        stylusSettings?.tool !== 'eraser-area') ||
                      notebookDrawMode === 'pen'
                        ? 'bg-[#D93025] text-white'
                        : 'text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title="Stylus Doodle — pressure pen, pencil, highlighter, shape snap & lasso"
                    aria-pressed={
                      stylusActive || notebookDrawMode === 'pen'
                    }
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">Pen</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onSetStylusActive && onPatchStylusSettings) {
                        if (
                          stylusActive &&
                          (stylusSettings?.tool === 'eraser-stroke' ||
                            stylusSettings?.tool === 'eraser-area')
                        ) {
                          onSetStylusActive(false);
                        } else {
                          onPatchStylusSettings({tool: 'eraser-stroke'});
                          onSetStylusActive(true);
                        }
                      } else {
                        setNotebookDrawMode((m) =>
                          m === 'eraser' ? 'none' : 'eraser'
                        );
                      }
                    }}
                    className={`h-7 px-1.5 rounded-lg inline-flex items-center justify-center text-[11px] font-medium transition-colors cursor-pointer ${
                      (stylusActive &&
                        (stylusSettings?.tool === 'eraser-stroke' ||
                          stylusSettings?.tool === 'eraser-area')) ||
                      notebookDrawMode === 'eraser'
                        ? 'bg-[#D93025] text-white'
                        : 'text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title="Eraser (stroke or area mode)"
                    aria-pressed={
                      (stylusActive &&
                        (stylusSettings?.tool === 'eraser-stroke' ||
                          stylusSettings?.tool === 'eraser-area')) ||
                      notebookDrawMode === 'eraser'
                    }
                    aria-label="Notebook Eraser"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    data-notebook-export-pdf="true"
                    disabled={exportingNotebookPdf}
                    onClick={() => void handleExportNotebookPdf()}
                    className="h-7 px-1.5 sm:px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
                    title="Export Notebook view as offline PDF"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">
                      {exportingNotebookPdf ? 'Exporting…' : 'Export PDF'}
                    </span>
                  </button>

                  <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#2A364B] mx-0.5" />

                  <button
                    type="button"
                    onClick={() => {
                      setCustomiseOpen((v) => !v);
                      setTocOpen(false);
                    }}
                    className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      customiseOpen
                        ? 'bg-[#D93025] text-white'
                        : 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] hover:opacity-90'
                    }`}
                    title="Customise notebook paper, colours, font, layout & presets"
                    aria-expanded={customiseOpen}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Customise</span>
                  </button>
                </>
              )}

              {nbToolbarFloating && (
                <button
                  type="button"
                  onClick={() => setNbToolbarFloating(false)}
                  className="h-7 px-1.5 rounded-md text-[10.5px] font-medium text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  title="Dock Notebook toolbar above canvas"
                >
                  Dock
                </button>
              )}

              <button
                type="button"
                data-collapse-notebook-toolbar="true"
                onClick={() => setNbToolbarCollapsed((v) => !v)}
                className="h-7 w-6 rounded-md inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                title={nbToolbarCollapsed ? 'Expand Notebook tools' : 'Collapse Notebook tools'}
                aria-label={nbToolbarCollapsed ? 'Expand Notebook tools' : 'Collapse Notebook tools'}
              >
                {nbToolbarCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            </div>
          )}

          {/* Compact Live-Preview Customise Panel */}
          {notebookMode && !focusMode && customiseOpen && (
            <NotebookCustomisePanel
              onClose={() => setCustomiseOpen(false)}
              theme={activeNbTheme}
              applyScope={notebookApplyScope}
              hasFileOverride={hasFileNotebookOverride}
              presets={notebookPresets}
              activeTemplateId={
                templateInstances.find((t) => {
                  const curId = tab.pageIds?.[tab.currentPage - 1];
                  return (
                    (curId && t.pageId ? t.pageId === curId : t.pageNumber === tab.currentPage) &&
                    t.placement !== 'studio'
                  );
                })?.templateId ??
                (activeNbTheme.paperStyle === 'cornell' ? 'cornell' : 'notebook')
              }
              defaultWritingFont={defaultWritingFont}
              onSetDefaultFont={onSetDefaultFont}
              onChangeScope={(scope) => onChangeNotebookScope?.(scope)}
              onPatchTheme={(patch) => {
                onPatchNotebookTheme?.(patch);
                if (patch.paperStyle) onChangeNotebookPaper(patch.paperStyle);
                if (typeof patch.lineHeight === 'number') {
                  onChangeNotebookLineHeight(patch.lineHeight);
                }
              }}
              onSavePreset={(name) => onSaveNotebookPreset?.(name)}
              onApplyPreset={(preset) => onApplyNotebookPreset?.(preset)}
              onDeletePreset={(id) => onDeleteNotebookPreset?.(id)}
              onResetDefault={() => onResetNotebookTheme?.()}
              onOpenRegisterDesigner={onOpenRegisterDesigner}
            />
          )}

          {/* Auto Table of Contents Drawer */}
          {notebookMode && !focusMode && tocOpen && (
            <NotebookContentsPopover
              onClose={() => setTocOpen(false)}
              entries={tocEntries}
              loading={scanningToc}
              currentPage={tab.currentPage}
              onJumpToEntry={(entry) => {
                goToPage(entry.pageNumber);
                setTocOpen(false);
                // Retry briefly after virtualised page mounts to align the specific heading
                let attempts = 0;
                const alignHeading = () => {
                  const target = viewportRef.current?.querySelector(
                    `#nb-heading-${CSS.escape(entry.id)}`
                  );
                  if (target) {
                    scrollGuardRef.current.lockForProgrammaticScroll(
                      entry.pageNumber,
                      260
                    );
                    target.scrollIntoView({behavior: 'auto', block: 'center'});
                  } else if (attempts < 8) {
                    attempts++;
                    window.setTimeout(alignHeading, 75);
                  }
                };
                window.setTimeout(alignHeading, 80);
              }}
            />
          )}

          {/* Floating In-Document Search Bar */}
          {searchOpen && (
            <div className="absolute top-3 right-4 z-20 flex items-center gap-1.5 rounded-xl bg-white/98 dark:bg-[#161E2E]/98 border border-[#E2E8F0] dark:border-[#2A364B] shadow-sm px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-[#5A6578] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    stepMatch(e.shiftKey ? -1 : 1);
                  } else if (e.key === 'Escape') {
                    onCloseSearch();
                  }
                }}
                placeholder="Find in document..."
                className="w-44 sm:w-56 bg-transparent text-xs text-[#141B29] dark:text-slate-100 placeholder:text-[#5A6578] focus:outline-none"
              />
              <span className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400 px-1 whitespace-nowrap">
                {searching
                  ? '...'
                  : searchQuery.trim()
                    ? searchMatches.length > 0
                      ? `${activeMatchIdx + 1}/${searchMatches.length}`
                      : '0/0'
                    : ''}
              </span>
              <button
                type="button"
                onClick={() => stepMatch(-1)}
                disabled={searchMatches.length === 0}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                title="Previous Match"
                aria-label="Previous Match"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepMatch(1)}
                disabled={searchMatches.length === 0}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                title="Next Match"
                aria-label="Next Match"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  onCloseSearch();
                }}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close Find"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Canvas Stage Wrapper: keeps rulers, gridlines, and scrollable viewport properly layered with zero overlap */}
          <div className="relative flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col">
            {/* Run 3D: Optional Non-Blocking Ruler Overlay (sits in reserved 20px gutter outside viewport) */}
            {showRuler && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 w-5 h-5 z-20 bg-white/95 dark:bg-[#151C28]/95 border-b border-r border-slate-300/80 dark:border-slate-700/80"
                />
                <div
                  data-viewport-ruler="horizontal"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-5 right-0 h-5 z-20 bg-white/95 dark:bg-[#151C28]/95 border-b border-slate-300/80 dark:border-slate-700/80 flex items-end overflow-hidden text-[8px] font-mono text-slate-500 dark:text-slate-400 select-none"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(to right, rgba(100,116,139,0.45) 0 1px, transparent 1px 10px)',
                    backgroundSize: '100% 6px',
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'bottom left',
                  }}
                >
                  {Array.from({length: 48}, (_, i) => (
                    <span
                      key={i}
                      className="inline-block w-[50px] shrink-0 pl-1 pb-1 border-l border-slate-400/60"
                    >
                      {i * 50}
                    </span>
                  ))}
                </div>
                <div
                  data-viewport-ruler="vertical"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-5 left-0 bottom-0 w-5 z-20 bg-white/95 dark:bg-[#151C28]/95 border-r border-slate-300/80 dark:border-slate-700/80 flex flex-col overflow-hidden text-[8px] font-mono text-slate-500 dark:text-slate-400 select-none"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(to bottom, rgba(100,116,139,0.45) 0 1px, transparent 1px 10px)',
                    backgroundSize: '6px 100%',
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'top right',
                  }}
                >
                  {Array.from({length: 30}, (_, i) => (
                    <span
                      key={i}
                      className="h-[50px] shrink-0 pt-0.5 pl-0.5 border-t border-slate-400/60 leading-none"
                    >
                      {i}
                    </span>
                  ))}
                </div>
              </>
            )}

            {/* Run 3D: Optional Desk Gridlines Overlay (strictly behind page paper so it never covers text/dots/spiral) */}
            {showGridlines && (
              <div
                data-viewport-gridlines="true"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(37, 99, 235, 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(37, 99, 235, 0.12) 1px, transparent 1px)',
                  backgroundSize: '24px 24px',
                }}
              />
            )}

            {/* Scrollable Centred Paper Canvas — offset clear of rulers, horizontal padding lives inside stage */}
            <div
              ref={viewportRef}
              data-pdf-viewport="true"
              data-page-pinch-only={pinchZoomTarget === 'page' ? 'true' : 'false'}
              style={{
                touchAction: pinchZoomTarget === 'page' ? 'pan-x pan-y' : 'auto',
                WebkitOverflowScrolling: 'touch',
                overscrollBehavior: 'contain',
              }}
              onDragOver={(e) => {
                if (readOnlyOriginal || !onDropOrPasteImage) return;
                if (
                  Array.from(e.dataTransfer.items ?? []).some((it) =>
                    it.type.startsWith('image/')
                  )
                ) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                }
              }}
              onDrop={(e) => {
                if (readOnlyOriginal || !onDropOrPasteImage) return;
                const imgFile = Array.from(e.dataTransfer.files ?? []).find((f) =>
                  f.type.startsWith('image/')
                );
                if (!imgFile) return;
                e.preventDefault();
                e.stopPropagation();
                const reader = new FileReader();
                reader.onload = () => {
                  const dataUrl = String(reader.result || '');
                  if (!dataUrl) return;
                  const img = new Image();
                  img.onload = () => {
                    const aspect =
                      img.naturalHeight > 0
                        ? img.naturalWidth / img.naturalHeight
                        : 1.5;
                    onDropOrPasteImage(dataUrl, aspect, tab.currentPage);
                  };
                  img.onerror = () =>
                    onDropOrPasteImage(dataUrl, 1.5, tab.currentPage);
                  img.src = dataUrl;
                };
                reader.readAsDataURL(imgFile);
              }}
              className={`absolute z-10 overflow-auto ${
                showRuler ? 'top-5 left-5 right-0 bottom-0' : 'inset-0'
              }`}
            >
              {loadingDoc && (
                <div className="h-full flex items-center justify-center text-sm text-[#5A6578] dark:text-slate-400">
                  Rendering document locally...
                </div>
              )}

              {loadError && (
                <div className="max-w-md mx-auto mt-16 rounded-xl bg-white dark:bg-[#161E2E] border border-[#DC2626]/40 p-6 text-center">
                  <p className="text-sm font-semibold text-[#DC2626] mb-1">
                    Could not open PDF
                  </p>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    {loadError}
                  </p>
                </div>
              )}

              {!loadingDoc && !loadError && pdfDoc && (
                <div
                  ref={pagesStageRef}
                  data-pinch-stage="true"
                  style={{transformOrigin: '0 0'}}
                  className={`${
                    tab.viewMode === 'double'
                      ? 'flex flex-wrap items-start justify-center gap-6 min-h-full w-full'
                      : 'flex flex-col items-center gap-7 min-h-full w-fit min-w-full'
                  } px-2 pb-4 sm:px-8 sm:pb-6 ${
                    stylusActive || laserActive ? 'pt-16 sm:pt-[68px]' : 'pt-4 sm:pt-6'
                  } ${
                    notePowerStore?.feel.pageTurnAnimation
                      ? 'transition-opacity duration-200'
                      : ''
                  } ${pageTurnPulse ? 'opacity-80' : 'opacity-100'}`}
                >
                {tab.viewMode === 'continuous' && derivedTopSpacerPx > 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      height: `${derivedTopSpacerPx}px`,
                      width: 1,
                      flexShrink: 0,
                    }}
                  />
                )}
                {visiblePages.map((pNum) => {
                  const slot = continuousLayout.slots[pNum - 1];
                  const pageAnnotations =
                    annotationsByPage.get(pNum) ?? EMPTY_ANNOTATIONS;
                  const pagePdfStrokes =
                    pdfStylusByPage.get(pNum) ?? EMPTY_STROKES;
                  const pageNbStrokes =
                    nbStylusByPage.get(pNum) ?? EMPTY_STROKES;
                  const pageOcclusionMasks =
                    occlusionMasksByPage.get(pNum) ?? EMPTY_OCCLUSION_MASKS;
                  const priority = Math.abs(
                    pNum -
                      (tab.viewMode === 'continuous'
                        ? windowRange.firstVisiblePage
                        : tab.currentPage)
                  );
                  const expectedW =
                    slot?.width ?? Math.round(basePageSize.width * effectiveScale);
                  const expectedH =
                    slot?.height ?? Math.round(basePageSize.height * effectiveScale);

                  return notebookMode ? (
                    <NotebookReflowPage
                      key={`${tab.id}-nb-${pNum}`}
                      pdfDoc={pdfDoc}
                      pageNumber={pNum}
                      cachedReflowData={reflowCacheRef.current.get(pNum)}
                      expectedHeight={slot?.height}
                      onMeasuredHeight={handleMeasuredNotebookHeight}
                      notebookLineHeight={displayNbTheme.lineHeight}
                      notebookPaper={displayNbTheme.paperStyle}
                      notebookTheme={displayNbTheme}
                      docState={notebookDocState}
                      repeatedChromeSignatures={repeatedChromeSignatures}
                      notebookDrawMode={notebookDrawMode}
                      notebookPenColor={notebookPenColor}
                      onPatchDocState={patchNotebookDocState}
                      onReflowDataReady={handleReflowDataReady}
                      zoomFactor={tab.fitMode === 'custom' ? tab.zoom : 1.0}
                      readingWidthCapPx={getReadingWidthCapPx(readingWidth)}
                      pdfScale={effectiveScale}
                      containerWidth={containerSize.w}
                      readingFilter={tab.readingFilter}
                      searchQuery={searchOpen ? searchQuery : ''}
                      activeMatchOnPage={
                        activeMatch && activeMatch.pageNumber === pNum
                          ? activeMatch.matchIndexInPage
                          : null
                      }
                      onDimensions={handlePageDimensions}
                      annotations={pageAnnotations}
                      hideAnnotations={tab.hideAnnotations}
                      activeTool={activeTool}
                      activeColor={activeColor}
                      strokeWidth={strokeWidth}
                      fontSize={fontSize}
                      activeStamp={activeStamp}
                      pendingImageDataUrl={pendingImageDataUrl}
                      pendingImageAspect={pendingImageAspect}
                      onAddAnnotation={onAddAnnotation}
                      onUpdateAnnotation={onUpdateAnnotation}
                      onDeleteAnnotation={onDeleteAnnotation}
                      onConsumePendingPlacement={onConsumePendingPlacement}
                      onGoToOcr={onGoToOcr}
                      onSelectTool={onSelectTool}
                      onAddSelectionToNotes={onAddSelectionToNotes}
                      onMakeSelectionQuestion={onMakeSelectionQuestion}
                      stylusActive={stylusActive}
                      stylusSettings={stylusSettings}
                      stylusStrokes={pageNbStrokes}
                      pdfStylusStrokes={pagePdfStrokes}
                      onCommitStylusStrokes={onCommitStylusStrokes}
                      onPreviewStylusStrokes={onPreviewStylusStrokes}
                      onAutoActivateStylus={handleAutoActivateStylus}
                      handwritingSettings={handwritingSettings}
                      quietInkMarkers={quietInkMarkers.filter(
                        (m) => m.pageNumber === pNum && m.surface === 'notebook'
                      )}
                      onQuietMarkerAction={onQuietMarkerAction}
                      onInkSizeHint={onInkSizeHint}
                      onConvertStrokesToText={onConvertStrokesToText}
                      readOnlyOriginal={readOnlyOriginal}
                      onRecordTextEditHistory={onRecordTextEditHistory}
                      performanceMode={performanceMode}
                      selectionMode={selectionMode}
                      highlightedChangeId={highlightedChangeId}
                      pageBookmark={bookmarkByPage.get(pNum) ?? null}
                      onClickBookmarkRibbon={handleClickBookmarkRibbon}
                      onReadAloudText={handleReadAloudSelection}
                      onDefineWordText={onDefineWordText}
                      openDictionaryOnDoubleClick={openDictionaryOnDoubleClick}
                      showMeaningInSelectionPopup={showMeaningInSelectionPopup}
                      bionicReading={Boolean(readingAidsStore?.bionicReading)}
                      preReadMode={Boolean(focusToolsSettings?.preReadMode)}
                      doodleBorder={notePowerStore?.feel.doodleBorder ?? 'none'}
                      pagePlacements={pagePlacementsByPage.get(pNum)}
                      hideInk={Boolean(tab.hideInk)}
                      onCreateChartFromTable={onCreateChartFromTable}
                      onCreateDiagramFromTable={onCreateDiagramFromTable}
                      onEditNotebookChart={onEditNotebookChart}
                      onEditNotebookDiagram={onEditNotebookDiagram}
                      numPages={pdfDoc?.numPages ?? tab.numPages}
                      onJumpToPage={goToPage}
                      onNotify={onNotify}
                      pageTemplateInstance={(() => {
                        const inst = templateInstanceByPage.get(pNum) ?? null;
                        return inst && inst.placement !== 'overlay' ? inst : null;
                      })()}
                      customTemplates={customTemplates}
                      templateSpellcheck={templateSpellcheck}
                      defaultWritingFont={defaultWritingFont}
                      onSaveTemplateInstance={onSaveTemplateInstance}
                      onRemoveTemplateInstance={onRemoveTemplateFromPage}
                      studioDecorations={studioDecorations}
                      onUpdateStudioDecoration={handleUpdateStudioDecoration}
                      onDeleteStudioDecoration={handleDeleteStudioDecoration}
                      onPatchStudioRibbon={handlePatchStudioRibbon}
                    />
                  ) : (
                    <PdfPageCanvas
                      key={`${tab.id}-p-${pNum}`}
                      pdfDoc={pdfDoc}
                      pageNumber={pNum}
                      scale={effectiveScale}
                      expectedWidth={expectedW}
                      expectedHeight={expectedH}
                      renderQueue={renderQueue}
                      renderPriority={priority}
                      renderEpoch={renderEpoch}
                      tabId={tab.id}
                      tabName={tab.name}
                      isVisibleInViewport={
                        tab.viewMode !== 'continuous' ||
                        (pNum >= windowRange.firstVisiblePage &&
                          pNum <= windowRange.lastVisiblePage)
                      }
                      readingFilter={tab.readingFilter}
                      searchQuery={searchOpen ? searchQuery : ''}
                      activeMatchOnPage={
                        activeMatch && activeMatch.pageNumber === pNum
                          ? activeMatch.matchIndexInPage
                          : null
                      }
                      onDimensions={handlePageDimensions}
                      annotations={pageAnnotations}
                      hideAnnotations={tab.hideAnnotations}
                      activeTool={activeTool}
                      activeColor={activeColor}
                      strokeWidth={strokeWidth}
                      fontSize={fontSize}
                      activeStamp={activeStamp}
                      pendingImageDataUrl={pendingImageDataUrl}
                      pendingImageAspect={pendingImageAspect}
                      onAddAnnotation={onAddAnnotation}
                      onUpdateAnnotation={onUpdateAnnotation}
                      onDeleteAnnotation={onDeleteAnnotation}
                      onDeleteAnnotations={onDeleteAnnotations}
                      onConsumePendingPlacement={onConsumePendingPlacement}
                      onGoToOcr={onGoToOcr}
                      onSelectTool={onSelectTool}
                      notebookMode={false}
                      notebookPaper={notebookPaper}
                      onAddSelectionToNotes={onAddSelectionToNotes}
                      onMakeSelectionQuestion={onMakeSelectionQuestion}
                      onLassoOcrToNote={onLassoOcrToNote}
                      stylusActive={stylusActive}
                      stylusSettings={stylusSettings}
                      stylusStrokes={pagePdfStrokes}
                      onCommitStylusStrokes={
                        onCommitStylusStrokes ? handleCommitPdfStylus : undefined
                      }
                      onPreviewStylusStrokes={
                        onPreviewStylusStrokes ? handlePreviewPdfStylus : undefined
                      }
                      onAutoActivateStylus={handleAutoActivateStylus}
                      onPenDetected={onPenDetected}
                      handwritingSettings={handwritingSettings}
                      hasStrongHwEngine={hasStrongHwEngine}
                      ruledLineHeightPx={notebookLineHeight}
                      quietInkMarkers={quietInkMarkers.filter(
                        (m) => m.pageNumber === pNum && m.surface === 'pdf'
                      )}
                      onQuietMarkerAction={onQuietMarkerAction}
                      onInkSizeHint={onInkSizeHint}
                      onConvertStrokesToText={onConvertStrokesToText}
                      selectedTextAnnotationId={selectedTextAnnotationId}
                      onSelectTextAnnotation={onSelectTextAnnotation}
                      textEditFormat={textEditFormat}
                      formatPainterStyle={formatPainterStyle}
                      onApplyFormatPainter={onApplyFormatPainter}
                      onGroupedLinesReady={onGroupedLinesReady}
                      onJumpToPage={goToPage}
                      stickyStartCollapsed={stickyStartCollapsed}
                      stickyShowConnectors={stickyShowConnectors}
                      stickyAllowShadowTilt={stickyAllowShadowTilt}
                      highlightedChangeId={highlightedChangeId}
                      highlightOpacity={effectiveHighlightOpacity}
                      pageBookmark={bookmarkByPage.get(pNum) ?? null}
                      onClickBookmarkRibbon={handleClickBookmarkRibbon}
                      onReadAloudText={handleReadAloudSelection}
                      onDefineWordText={onDefineWordText}
                      openDictionaryOnDoubleClick={openDictionaryOnDoubleClick}
                      showMeaningInSelectionPopup={showMeaningInSelectionPopup}
                      pagePlacements={pagePlacementsByPage.get(pNum)}
                      onRecordTextEditHistory={onRecordTextEditHistory}
                      occlusionMode={occlusionMode}
                      occlusionColor={occlusionColor}
                      occlusionMasks={pageOcclusionMasks}
                      studyReviews={studyReviews}
                      onAddOcclusionMask={onAddOcclusionMask}
                      onUpdateOcclusionMask={onUpdateOcclusionMask}
                      onDeleteOcclusionMask={onDeleteOcclusionMask}
                      onGradeOcclusionMask={onGradeOcclusionMask}
                      snipModeActive={snipModeActive}
                      performanceMode={performanceMode}
                      selectionMode={selectionMode}
                      experimentalOriginalPushDown={experimentalOriginalPushDown}
                      pageReflowShifts={pageReflowShifts?.[pNum]}
                      onPageReflowShiftsChange={onPageReflowShiftsChange}
                      hideInk={Boolean(tab.hideInk)}
                      selectedImageId={selectedImageId}
                      onSelectImageAnnotation={onSelectImageAnnotation}
                      onEditChartAnnotation={onEditChartAnnotation}
                      onEditDiagramAnnotation={onEditDiagramAnnotation}
                      onCreateChartFromTable={onCreateChartFromTable}
                      onCreateDiagramFromTable={onCreateDiagramFromTable}
                      onCaptureSnip={onCaptureSnip}
                      onNotify={onNotify}
                      pageTemplateInstance={templateInstanceByPage.get(pNum) ?? null}
                      customTemplates={customTemplates}
                      notebookTheme={displayNbTheme}
                      readOnlyOriginal={readOnlyOriginal}
                      templateSpellcheck={templateSpellcheck}
                      defaultWritingFont={defaultWritingFont}
                      onSaveTemplateInstance={onSaveTemplateInstance}
                      onDismissTemplateOverlay={onDismissTemplateOverlay}
                      onRemoveTemplateInstance={onRemoveTemplateFromPage}
                      studioDecorations={studioDecorations}
                      onUpdateStudioDecoration={handleUpdateStudioDecoration}
                      onDeleteStudioDecoration={handleDeleteStudioDecoration}
                      onPatchStudioRibbon={handlePatchStudioRibbon}
                    />
                  );
                })}
                {tab.viewMode === 'continuous' && derivedBottomSpacerPx > 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      height: `${derivedBottomSpacerPx}px`,
                      width: 1,
                      flexShrink: 0,
                    }}
                  />
                )}
              </div>
            )}
          </div>

          {/* Step 8 & 11: Non-blocking Reading Ruler, Spotlight, Sprint Dimming, Warm Tint & Quiet Daily Goal Ink Bar */}
          {(focusToolsSettings || activeWarmTintOpacity > 0) && (
            <FocusReadingOverlay
              mode={focusToolsSettings?.overlayMode ?? 'off'}
              rulerTint={focusToolsSettings?.rulerTint ?? 'amber'}
              bandHeightPx={focusToolsSettings?.bandHeightPx ?? 64}
              dimOpacity={focusToolsSettings?.dimOpacity ?? 0.55}
              followLaserAndTouch={focusToolsSettings?.followLaserAndTouch ?? true}
              sprintDimActive={Boolean(
                sprintActive && focusToolsSettings?.sprintDimming
              )}
              warmTintOpacity={activeWarmTintOpacity}
              dailyPagesRead={
                focusToolsSettings
                  ? getTodayPagesReadCount(focusToolsSettings)
                  : 0
              }
              dailyPageGoal={focusToolsSettings?.dailyPageGoal ?? 10}
              showGoalBar={Boolean(
                focusToolsSettings && focusToolsSettings.dailyPageGoal > 0
              )}
            />
          )}
          </div>

          {/* Non-blocking live zoom % indicator controlled via DOM ref during GPU pinch */}
          <div
            ref={pinchZoomHudRef}
            aria-hidden="true"
            style={{opacity: 0}}
            className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-full bg-[#141B29]/90 text-white px-3 py-1 text-[12px] font-mono tabular-nums shadow-md transition-opacity duration-100"
          >
            100%
          </div>

          {/* NoteIn-style floating Zoom Pill + Palm-Safe Zoom Lock (works on tablets & laptops) */}
          {!loadingDoc && !loadError && pdfDoc && (
            <div
              data-floating-zoom-pill="true"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 right-3 z-[29] flex flex-col items-end gap-1.5 select-none"
            >
              {zoomPopoverOpen && (
                <div className="w-56 rounded-xl bg-white/95 dark:bg-[#1E2025]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-2xl p-3 space-y-2.5 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setFitModeAnchored('width')}
                      className={`flex-1 h-7 rounded-md text-[11px] font-medium cursor-pointer border ${
                        tab.fitMode === 'width'
                          ? 'bg-[#2563EB] text-white border-transparent'
                          : 'border-[#E2E8F0] dark:border-white/12 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      Fit Width
                    </button>
                    <button
                      type="button"
                      onClick={() => setFitModeAnchored('page')}
                      className={`flex-1 h-7 rounded-md text-[11px] font-medium cursor-pointer border ${
                        tab.fitMode === 'page'
                          ? 'bg-[#2563EB] text-white border-transparent'
                          : 'border-[#E2E8F0] dark:border-white/12 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      Fit Page
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const step = effectiveScale > 6 ? 1 : effectiveScale > 3 ? 0.5 : 0.25;
                        setZoomCustom(effectiveScale - step);
                      }}
                      className="w-7 h-7 rounded-md border border-[#E2E8F0] dark:border-white/12 inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Zoom out"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="range"
                      min={25}
                      max={1000}
                      step={5}
                      value={Math.round(effectiveScale * 100)}
                      onChange={(e) => setZoomCustom(Number(e.target.value) / 100)}
                      className="flex-1 accent-[#3B82F6] cursor-pointer"
                      aria-label="Floating zoom slider"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const step = effectiveScale >= 6 ? 1 : effectiveScale >= 3 ? 0.5 : 0.25;
                        setZoomCustom(effectiveScale + step);
                      }}
                      className="w-7 h-7 rounded-md border border-[#E2E8F0] dark:border-white/12 inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Zoom in"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[0.75, 1, 2, 4, 6, 8, 10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setZoomCustom(preset);
                          setZoomPopoverOpen(false);
                        }}
                        className={`h-7 rounded-md font-mono tabular-nums text-[10.5px] cursor-pointer border ${
                          Math.abs(effectiveScale - preset) < 0.02
                            ? 'bg-[#2563EB]/15 border-[#3B82F6] text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                            : 'border-[#E2E8F0] dark:border-white/12 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        {Math.round(preset * 100)}%
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex items-center rounded-full bg-white/92 dark:bg-[#1E2025]/92 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoomPopoverOpen((v) => !v)}
                  className="h-8 pl-3 pr-2 font-mono tabular-nums text-[11.5px] font-semibold text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  title="Adjust zoom (25%–1000%)"
                  aria-label="Open zoom presets"
                >
                  {Math.round(effectiveScale * 100)}%
                </button>
                <div className="w-px h-4 bg-[#E2E8F0] dark:bg-white/12" />
                <button
                  type="button"
                  onClick={toggleZoomLock}
                  aria-pressed={zoomLocked}
                  title={
                    zoomLocked
                      ? 'Zoom LOCKED (palm-safe while writing) — tap to unlock pinch-zoom'
                      : 'Lock zoom to prevent accidental palm pinch while writing'
                  }
                  aria-label={zoomLocked ? 'Unlock zoom' : 'Lock zoom'}
                  className={`h-8 w-8 inline-flex items-center justify-center transition-colors cursor-pointer ${
                    zoomLocked
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  {zoomLocked ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}


          {/* Ephemeral Standalone Neon Laser Pointer Canvas Overlay (topmost z-[38], outside any filter: invert() ancestor) */}
          {(laserActive || (stylusActive && stylusSettings?.tool === 'laser')) &&
            laserSettings && (
              <LaserPointerOverlay
                active={Boolean(
                  laserActive || (stylusActive && stylusSettings?.tool === 'laser')
                )}
                settings={laserSettings}
                containerRef={viewportRef}
                performanceMode={performanceMode}
                palmRejection={stylusSettings?.palmRejection ?? true}
                fingerDraws={stylusSettings?.fingerDraws ?? false}
                isDarkSurface={
                  tab.readingFilter === 'dark' ||
                  (notebookMode && isHexDark(activeNbTheme.paperColor))
                }
                onPenDetected={onPenDetected}
              />
            )}

          {/* Floating Text Editing Studio Bar */}
          {floatingTextBar}

          {/* NoteIn-style Horizontal Studio Toolbar (Text (T) | Pen | Highlighter | Eraser | Lasso | Laser) */}
          {(stylusActive || laserActive) && stylusSettings && onPatchStylusSettings && (
            <StylusToolbar
              settings={stylusSettings}
              canUndo={canUndoStylus}
              canRedo={canRedoStylus}
              strokeCountOnPage={
                stylusStrokes.filter(
                  (s) =>
                    s.pageNumber === tab.currentPage &&
                    s.surface === (notebookMode ? 'notebook' : 'pdf')
                ).length
              }
              onPatchSettings={onPatchStylusSettings}
              onUndo={() => onUndoStylus?.()}
              onRedo={() => onRedoStylus?.()}
              onInsertBlankPage={onInsertBlankPageAfterCurrent}
              onActivateTextTool={onActivateTextTool}
              textToolActive={activeTool === 'text' && !stylusActive && !laserActive}
              onToggleLaser={onToggleLaser}
              laserActive={Boolean(
                laserActive || (stylusActive && stylusSettings.tool === 'laser')
              )}
              laserSettings={laserSettings}
              onPatchLaserSettings={onPatchLaserSettings}
              onResetLaserSettings={onResetLaserSettings}
              handwritingSettings={handwritingSettings}
              onUpdateHandwritingSettings={onUpdateHandwritingSettings}
              onOpenWriteBox={onOpenWriteBox}
              onOpenHandwritingSettings={onOpenHandwritingSettings}
              activeHwEngineLabel={activeHwEngineLabel}
              hasStrongHwEngine={hasStrongHwEngine}
              hwStatusNote={hwStatusNote}
              hwWriteTooLarge={hwWriteTooLarge}
              hwRecognizing={hwRecognizing}
              onConvertPageInk={() => {
                window.dispatchEvent(
                  new CustomEvent('ff-convert-page-ink', {
                    detail: {
                      pageNumber: tab.currentPage,
                      surface: notebookMode ? 'notebook' : 'pdf',
                    },
                  })
                );
              }}
              onClose={() => {
                onSetStylusActive?.(false);
                onCloseLaser?.();
              }}
            />
          )}

          {/* Fallback standalone Laser Pointer Toolbar only when Stylus toolbar isn't active */}
          {laserActive &&
            !stylusSettings &&
            laserPanelOpen &&
            laserSettings &&
            onPatchLaserSettings &&
            onResetLaserSettings &&
            onCloseLaser && (
              <LaserToolbar
                settings={laserSettings}
                onPatchSettings={onPatchLaserSettings}
                onResetSettings={onResetLaserSettings}
                onClose={() => setLaserPanelOpen(false)}
                onTurnOffLaser={onCloseLaser}
              />
            )}

          {/* Step 7: Offline Read Aloud Floating Controller (Web Speech API, ₹0) */}
          {readAloudOpen && onCloseReadAloud && (
            <ReadAloudBar
              open={readAloudOpen}
              currentPage={tab.currentPage}
              numPages={tab.numPages}
              selectedTextQueue={readAloudSelectionQueue}
              onClearSelectedTextQueue={() => setReadAloudSelectionQueue(null)}
              getPagePlainText={extractPlainTextForReadAloud}
              onJumpToPage={goToPage}
              onClose={onCloseReadAloud}
              onNotify={onNotify}
            />
          )}

          {/* Step 8: Focus Tools Floating Panel */}
          {focusToolsOpen &&
            focusToolsSettings &&
            onUpdateFocusToolsSettings &&
            onCloseFocusTools && (
              <FocusToolsPanel
                open={focusToolsOpen}
                currentPage={tab.currentPage}
                settings={focusToolsSettings}
                onUpdateSettings={onUpdateFocusToolsSettings}
                getPagePlainText={extractPlainTextForReadAloud}
                onClose={onCloseFocusTools}
              />
            )}

          {/* Step 9: Revision & Memory Floating Panel */}
          {revisionMemoryOpen &&
            revisionStore &&
            onUpdateRevisionStore &&
            onCloseRevisionMemory && (
              <RevisionMemoryPanel
                open={revisionMemoryOpen}
                docKey={effectiveDocKey}
                docName={tab.name}
                currentPage={tab.currentPage}
                numPages={tab.numPages}
                annotations={tab.annotations}
                cornellCues={cornellCuesList}
                store={revisionStore}
                onUpdateStore={onUpdateRevisionStore}
                onJumpToPage={goToPage}
                onClose={onCloseRevisionMemory}
                onNotify={onNotify}
              />
            )}

          {/* Step 10: Note Power & Notebook Feel Floating Panel */}
          {notePowerOpen &&
            notePowerStore &&
            onUpdateNotePowerStore &&
            onCloseNotePower && (
              <NotePowerPanel
                open={notePowerOpen}
                docKey={effectiveDocKey}
                docName={tab.name}
                currentPage={tab.currentPage}
                numPages={tab.numPages}
                store={notePowerStore}
                onUpdateStore={onUpdateNotePowerStore}
                onJumpToPage={goToPage}
                onQuickFlagBookmark={onUpsertBookmark}
                getPagePlainText={extractPlainTextForReadAloud}
                onClose={onCloseNotePower}
                onNotify={onNotify}
              />
            )}

          {/* Step 11: Reading Aids, Comfort & Organising Floating Panel */}
          {readingAidsOpen &&
            readingAidsStore &&
            onUpdateReadingAidsStore &&
            onCloseReadingAids &&
            revisionStore && (
              <ReadingAidsPanel
                open={readingAidsOpen}
                initialQuery={dictInitialQuery}
                docKey={effectiveDocKey}
                docName={tab.name}
                openDocNames={openDocNames}
                numPages={tab.numPages}
                annotations={tab.annotations}
                bookmarks={resolvedBookmarkItems}
                revisionStore={revisionStore}
                pagesReadByDate={focusToolsSettings?.pagesReadByDate ?? {}}
                notebookTheme={activeNbTheme}
                onUpdateNotebookTheme={(patch) => {
                  onPatchNotebookTheme?.(patch);
                  if (typeof patch.lineHeight === 'number') {
                    onChangeNotebookLineHeight(patch.lineHeight);
                  }
                }}
                store={readingAidsStore}
                onUpdateStore={onUpdateReadingAidsStore}
                onJumpToPage={goToPage}
                onOpenFullDictionary={(q) => onOpenDictionary?.(q, 'lookup')}
                onClose={onCloseReadingAids}
                onNotify={onNotify}
              />
            )}
          {laserActive && !laserPanelOpen && (
            <button
              type="button"
              onClick={() => setLaserPanelOpen(true)}
              className="fixed bottom-14 left-4 z-35 px-2.5 py-1 rounded-full bg-white/90 dark:bg-[#151C28]/90 border border-[#DDE2EA] dark:border-[#283347] shadow text-[11px] font-medium text-[#D93025] cursor-pointer"
              title="Reopen Laser Pointer controls (laser stays active)"
            >
              Laser Active · Controls
            </button>
          )}
        </div>

        {/* Right-Side Study Notes Panel (docked beside PDF on desktop; full-screen sheet on phones) */}
        {rightPanel}
      </div>

      {/* Desktop Bottom Status, View & Zoom Bar (Hidden on mobile where bottom toolbar sits, and hidden in Focus mode) */}
      {!focusMode && (
        <footer data-locked-bottom-bar="true" className="ff-desktop-flex w-full max-w-full min-h-[36px] pb-[env(safe-area-inset-bottom)] bg-white dark:bg-[#151C28] border-t border-[#E2E8F0] dark:border-[#243044] px-2 lg:px-3 items-center justify-between gap-1.5 lg:gap-3 text-xs text-[#5A6578] dark:text-slate-400 shrink-0 select-none min-w-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
          <button
            type="button"
            onClick={() => goToPage(1)}
            disabled={!canGoPrevPage}
            className="hidden lg:inline-flex p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="First Page"
            aria-label="First Page"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              goToPage(
                tab.viewMode === 'double'
                  ? Math.max(1, doublePairStart - 2)
                  : tab.currentPage - 1
              )
            }
            disabled={!canGoPrevPage}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Previous Page"
            aria-label="Previous Page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInt(pageInput, 10);
              if (!Number.isNaN(parsed)) goToPage(parsed);
              else setPageInput(String(tab.currentPage));
            }}
            className="flex items-center gap-1 mx-0.5 whitespace-nowrap shrink-0"
          >
            {notebookMode && (
              <span className="hidden xl:inline text-[11px] font-medium text-[#475569] dark:text-slate-300 mr-0.5 whitespace-nowrap">
                Notebook page
              </span>
            )}
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const parsed = parseInt(pageInput, 10);
                if (!Number.isNaN(parsed) && parsed !== tab.currentPage) {
                  goToPage(parsed);
                } else {
                  setPageInput(String(tab.currentPage));
                }
              }}
              className="w-10 h-6 text-center rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 font-mono tabular-nums text-xs focus:outline-none focus:border-[#D93025]"
              aria-label={notebookMode ? 'Current Notebook Page' : 'Current Page'}
            />
            <span className="font-mono tabular-nums whitespace-nowrap">/ {tab.numPages}</span>
          </form>

          <button
            type="button"
            onClick={() =>
              goToPage(
                tab.viewMode === 'double'
                  ? Math.min(tab.numPages, doublePairStart + 2)
                  : tab.currentPage + 1
              )
            }
            disabled={!canGoNextPage}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Next Page"
            aria-label="Next Page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => goToPage(tab.numPages)}
            disabled={!canGoNextPage}
            className="hidden lg:inline-flex p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Last Page"
            aria-label="Last Page"
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>

          <span className="hidden xl:inline-block mx-1.5 text-[#DDE2EA] dark:text-[#283347]">
            |
          </span>
          <span className="hidden xl:inline-flex items-center gap-1 font-mono tabular-nums text-[11px] whitespace-nowrap shrink-0">
            <span>{formatBytes(tab.bytes.byteLength)}</span>
            {tab.annotations.length > 0 && (
              <span>
                · {tab.annotations.length} annotation{tab.annotations.length === 1 ? '' : 's'}
              </span>
            )}
            <span>·</span>
            {readOnlyOriginal ? (
              <span className="text-[#64748B] dark:text-slate-400">Read-only</span>
            ) : autosaveStatus === 'saving' ? (
              <span className="text-amber-600 dark:text-amber-400 font-medium">Saving…</span>
            ) : autosaveStatus === 'error' ? (
              <button
                type="button"
                onClick={onRetryAutosave}
                className="text-[#DC2626] font-semibold hover:underline cursor-pointer"
              >
                Not saved
              </button>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">Saved</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 xl:gap-2 shrink-0 whitespace-nowrap">
          {/* Original PDF <-> Notebook Reflow View Toggle + Paper & Line-Height (20–32px) */}
          <div className="hidden sm:flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <div
              className="flex items-center border border-[#DDE2EA] dark:border-[#283347] rounded overflow-hidden shrink-0 whitespace-nowrap"
              role="group"
              aria-label="Reading mode"
            >
              <button
                type="button"
                onClick={() => {
                  if (notebookMode) onToggleNotebookMode();
                }}
                className={`px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  !notebookMode
                    ? 'bg-[#162032] dark:bg-slate-700 text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Page view (original PDF layout)"
                aria-pressed={!notebookMode}
              >
                Page<span className="hidden xl:inline"> view</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!notebookMode) onToggleNotebookMode();
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  notebookMode
                    ? 'bg-[#D93025] text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Notebook view — ruled copy layout"
                aria-pressed={notebookMode}
              >
                <BookOpen className="w-3 h-3" />
                <span>Notebook<span className="hidden xl:inline"> view</span></span>
              </button>
            </div>
            {notebookMode && (
              <>
                <select
                  value={activeNbTheme.paperStyle}
                  onChange={(e) => {
                    const nextStyle = e.target.value as NotebookPaperStyle;
                    onChangeNotebookPaper(nextStyle);
                    onPatchNotebookTheme?.({paperStyle: nextStyle});
                  }}
                  className="h-6 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 text-[10.5px] px-1.5 focus:outline-none focus:border-[#D93025]"
                  title="Notebook paper layout"
                  aria-label="Notebook paper style"
                >
                  <option value="ruled">Ruled</option>
                  <option value="grid">Grid</option>
                  <option value="dotted">Dotted</option>
                  <option value="plain">Plain</option>
                  <option value="cornell">Cornell</option>
                  <option value="twocolumn">Two-column</option>
                </select>
                <select
                  value={activeNbTheme.lineHeight}
                  onChange={(e) => {
                    const lh = Number(e.target.value);
                    onChangeNotebookLineHeight(lh);
                    onPatchNotebookTheme?.({lineHeight: lh});
                  }}
                  className="h-6 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 font-mono tabular-nums text-[10.5px] px-1 focus:outline-none focus:border-[#D93025]"
                  title="Shared notebook & Cornell Notes line height (20–32px)"
                  aria-label="Notebook line height"
                >
                  {[20, 22, 24, 26, 28, 30, 32].map((lh) => (
                    <option key={lh} value={lh}>
                      {lh}px
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={cycleFilter}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-xs cursor-pointer whitespace-nowrap"
            title="Switch page reading contrast (Paper / Sepia / Dark)"
          >
            <SunMoon className="w-3.5 h-3.5" />
            <span className="hidden xl:inline capitalize">{tab.readingFilter}</span>
          </button>

          <div className="hidden sm:flex items-center border border-[#DDE2EA] dark:border-[#283347] rounded overflow-hidden">
            {(
              [
                {mode: 'single', icon: Square, label: 'Single Page'},
                {mode: 'double', icon: Columns2, label: 'Double Spread'},
                {mode: 'continuous', icon: Rows3, label: 'Continuous Scroll'},
              ] as {mode: ViewMode; icon: typeof Square; label: string}[]
            ).map(({mode, icon: Icon, label}) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewModeAnchored(mode)}
                className={`p-1 transition-colors cursor-pointer ${
                  tab.viewMode === mode
                    ? 'bg-[#D93025]/10 text-[#D93025]'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={label}
                aria-label={label}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>

          <select
            value={
              tab.fitMode === 'width'
                ? 'fit-width'
                : tab.fitMode === 'page'
                  ? 'fit-page'
                  : String(Math.round(effectiveScale * 100))
            }
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'fit-width') setFitModeAnchored('width');
              else if (val === 'fit-page') setFitModeAnchored('page');
              else setZoomCustom(Number(val) / 100);
            }}
            className="h-6 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 font-mono tabular-nums text-[11px] px-1.5 focus:outline-none focus:border-[#D93025]"
            aria-label="Zoom Level"
          >
            <option value="fit-width">Fit Width</option>
            <option value="fit-page">Fit Page</option>
            {ZOOM_PRESETS.map((z) => (
              <option key={z} value={String(Math.round(z * 100))}>
                {Math.round(z * 100)}%
              </option>
            ))}
            {tab.fitMode === 'custom' &&
              !ZOOM_PRESETS.some(
                (z) => Math.round(z * 100) === Math.round(effectiveScale * 100)
              ) && (
                <option value={String(Math.round(effectiveScale * 100))}>
                  {Math.round(effectiveScale * 100)}%
                </option>
              )}
          </select>

          <div className="flex items-center gap-0.5 lg:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setZoomCustom(effectiveScale - 0.15)}
              className="p-1.5 lg:p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <Minus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
            </button>
            <input
              type="range"
              min={25}
              max={400}
              step={5}
              value={Math.round(effectiveScale * 100)}
              onChange={(e) => setZoomCustom(Number(e.target.value) / 100)}
              className="hidden 2xl:block w-20 accent-[#D93025] cursor-pointer"
              aria-label="Zoom Slider"
            />
            <button
              type="button"
              onClick={() => setZoomCustom(effectiveScale + 0.15)}
              className="p-1.5 lg:p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <Plus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Reading'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Reading'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        </footer>
      )}
    </div>
  );
};

interface SidebarThumbnailProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  bookmarked: boolean;
  onSelectPage: (pageNumber: number) => void;
}

const SidebarThumbnail: React.FC<SidebarThumbnailProps> = React.memo(
  ({pdfDoc, pageNumber, active, bookmarked, onSelectPage}) => {
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [inView, setInView] = useState(false);

    // Lazy-render thumbnails only when scrolled near view; free offscreen GPU canvas memory
    useEffect(() => {
      const el = buttonRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') {
        setInView(true);
        return;
      }
      const obs = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          setInView(visible);
        },
        {rootMargin: '260px 0px'}
      );
      obs.observe(el);
      return () => obs.disconnect();
    }, []);

    useEffect(() => {
      if (!inView) {
        if (canvasRef.current) {
          canvasRef.current.width = 0;
          canvasRef.current.height = 0;
        }
        return;
      }

      let cancelled = false;
      let task: {cancel: () => void; promise: Promise<void>} | null = null;

      async function draw() {
        try {
          const page = await pdfDoc.getPage(pageNumber);
          if (cancelled || !canvasRef.current) return;
          const base = page.getViewport({scale: 1});
          const scale = 148 / Math.max(1, base.width);
          const viewport = page.getViewport({scale});
          const canvas = canvasRef.current;
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          task = page.render({canvas, canvasContext: ctx, viewport});
          await task.promise;
        } catch {
          // ignore cancelled
        }
      }

      void draw();
      return () => {
        cancelled = true;
        task?.cancel();
      };
    }, [pdfDoc, pageNumber, inView]);

    return (
      <button
        ref={buttonRef}
        type="button"
        onClick={() => onSelectPage(pageNumber)}
        className={`w-full flex flex-col items-center gap-1.5 p-2 rounded-md border transition-colors cursor-pointer ${
          active
            ? 'border-[#D93025] bg-white dark:bg-[#18202F]'
            : 'border-transparent hover:bg-white/70 dark:hover:bg-[#18202F]/60'
        }`}
      >
        <div
          style={{width: 148, minHeight: 186}}
          className="relative bg-white border border-[#DDE2EA] dark:border-[#283347] shadow-xs overflow-hidden flex items-center justify-center"
        >
          <canvas ref={canvasRef} className="block max-w-full h-auto" />
          {!inView && (
            <span className="text-[10px] font-mono text-slate-300 select-none">
              {pageNumber}
            </span>
          )}
          {bookmarked && (
            <span className="absolute top-1 right-1 bg-[#D93025] text-white p-0.5 rounded-xs">
              <Bookmark className="w-2.5 h-2.5 fill-current" />
            </span>
          )}
        </div>
        <span
          className={`text-[11px] font-mono tabular-nums ${
            active
              ? 'text-[#D93025] font-semibold'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          {pageNumber}
        </span>
      </button>
    );
  }
);
SidebarThumbnail.displayName = 'SidebarThumbnail';
