import {ScanText, Square} from 'lucide-react';
import type {PDFDocumentProxy, PageViewport} from 'pdfjs-dist';
import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useLicense} from '../context/LicenseContext';
import {
  NOTEBOOK_STICKERS,
  STICKY_FLAG_MEANINGS,
  WASHI_TAPES,
  type PageStickerPlacement,
} from '../engines/notePowerEngine';
import {pdfjsLib} from '../engines/pdfjsLoader';
import {
  extractGroupedLinesFromPdfPage,
  sampleCoverBackgroundColor,
  type GroupedPdfTextLine,
} from '../engines/pdfTextEditEngine';
import {
  buildImageCssFilter,
  getImageFrameStyles,
  normalizeImageFormat,
} from '../engines/imageFormatEngine';
import {
  getCumulativeShiftAtY,
  getTotalPageExpansionNorm,
  paintShiftedCanvasFromSnapshot,
} from '../engines/pageReflowShiftEngine';
import {
  computeSafeCanvasDimensions,
  type PdfRenderQueue,
} from '../engines/pdfViewportLayout';
import {recordPenDebugEvent} from '../utils/penDebugLog';
import {
  buildSoftQuadSvgPath,
  computeNormalizedBounds,
  DEFAULT_MARKER_HEX,
  hitTestProjectedQuads,
  mergeSelectionRectsByLine,
  viewportRectToPdfQuad,
  type PdfQuad,
  type ViewportRect,
} from '../engines/textSelectionGeometry';
import {
  HOLD_CANCEL_MOVE_PX,
  HOLD_TO_HIGHLIGHT_MS,
  buildCustomSelectionFromIndices,
  classifySelectionInput,
  computeCustomTextSelection,
  detectPlatform,
  extractWordBoxesFromContainer,
  findHitBoxIndex,
  findNearestBoxIndex,
  isCoarsePointerDevice,
  shouldUseTouchHoldHighlight,
  updateCustomSelectionHandle,
  type CustomSelectableBox,
  type CustomSelectionResult,
  type SelectionInputKind,
} from '../engines/touchSelectionEngine';
import type {
  AnnotationTool,
  ChartData,
  DiagramData,
  NotebookBookmark,
  NotebookFontFamily,
  NotebookPaperStyle,
  OriginalPageReflowShift,
  PdfAnnotation,
  ReadingFilter,
  SelectionMode,
  StampKind,
  StylusSettings,
  StylusStroke,
  HandwritingLanguage,
  HandwritingSettings,
  HandwritingWordResult,
  NormalizedRect,
  QuietInkMarker,
  TextEditFormatStyle,
} from '../types/document';
import type {
  ImageOcclusionMask,
  StudyReviewMeta,
} from '../engines/studyModeEngine';
import {
  AnnotationLayer,
  getProjectedQuadsForAnnotation,
} from './AnnotationLayer';
import {CustomSelectionOverlay} from './CustomSelectionOverlay';
import {
  ImageOcclusionLayer,
  type OcclusionLayerMode,
} from './ImageOcclusionLayer';
import {RegionSnipOverlay} from './RegionSnipOverlay';
import {StylusInkLayer} from './StylusInkLayer';
import {
  cropNormalizedRectFromCanvas,
  runLassoOfflineOcr,
} from '../engines/lassoOcrEngine';
import {matchPageTypography} from '../engines/handwritingRecognitionEngine';
import {
  TextSelectionPopup,
  type TextSelectionPopupAnchor,
} from './TextSelectionPopup';
import {
  getWritableTemplateDefinition,
  type TemplateDefinition,
  type TemplatePageInstance,
} from '../engines/templatesEngine';
import type {
  NotebookCustomTheme,
  NotebookStudioConfig,
  StudioDecorationItem,
} from '../types/document';
import {DEFAULT_NOTEBOOK_THEME} from '../utils/notebookTheme';
import {DEFAULT_STYLUS_SETTINGS} from '../utils/stylusStorage';
import {TemplatePage} from './TemplatePage';
import {NotebookBindingOverlay} from './NotebookBindingOverlay';
import {
  DraggablePageBookmarkTab,
  NotebookPaperDecorBackdrop,
  NotebookPaperDecorLayer,
  StudioLayoutLinesOverlay,
} from './NotebookPaperDecorLayer';
import {
  blendPaperWithWhite,
  buildPaperEdgeClipPath,
  computeStudioFrameMetrics,
  getPaperFilterCss,
} from '../engines/notebookStudioEngine';
import {
  WATCHDOG_INITIAL_DELAY_MS,
  WATCHDOG_MAX_RETRIES,
  computeWatchdogBackoffMs,
  getUniquePdfDocId,
  renderDiagnostics,
  shouldTriggerWatchdogRetry,
} from '../engines/pdfTabDocumentManager';
import {
  extractSelectionViewportAnchor,
  extractWordAtPoint,
} from '../engines/dictionaryEngine';

function hexToSelectionRgba(hex: string, alpha = 0.45): string {
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(253, 224, 71, ${alpha})`;
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  /** Exact precomputed CSS dimensions (prevents 595x842 -> real size layout jumps) */
  expectedWidth?: number;
  expectedHeight?: number;
  /** Shared prioritised render queue (visible pages render first, bounded concurrency) */
  renderQueue?: PdfRenderQueue;
  /** Lower number = higher priority in renderQueue (0 = currently visible) */
  renderPriority?: number;
  /** Bumped on tab activation, focus, visibility, resize, or manual Re-render All */
  renderEpoch?: number;
  /** Tab identifiers for Settings -> Diagnostics render error logs */
  tabId?: string;
  tabName?: string;
  /** True when page is inside the active viewport (enables 1.5s placeholder watchdog) */
  isVisibleInViewport?: boolean;
  readingFilter: ReadingFilter;
  searchQuery?: string;
  activeMatchOnPage?: number | null;
  onDimensions?: (pageNumber: number, width: number, height: number) => void;
  annotations: PdfAnnotation[];
  hideAnnotations: boolean;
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
  onConsumePendingPlacement?: () => void;
  onGoToOcr?: () => void;
  onSelectTool?: (tool: AnnotationTool) => void;
  onJumpToPage?: (pageNumber: number) => void;
  stickyStartCollapsed?: boolean;
  stickyShowConnectors?: boolean;
  stickyAllowShadowTilt?: boolean;
  highlightedChangeId?: string | null;
  highlightOpacity?: number;
  pageBookmark?: NotebookBookmark | null;
  onClickBookmarkRibbon?: () => void;
  onReadAloudText?: (text: string) => void;
  onDefineWordText?: (
    text: string,
    avoidRect?: {left: number; top: number; right: number; bottom: number}
  ) => void;
  pagePlacements?: PageStickerPlacement[];
  notebookMode?: boolean;
  notebookPaper?: NotebookPaperStyle;
  onAddSelectionToNotes?: (selectedText: string, pageNumber: number) => void;
  onMakeSelectionQuestion?: (selectedText: string, pageNumber: number) => void;
  onLassoOcrToNote?: (text: string, pageNumber: number) => void;
  stylusActive?: boolean;
  stylusSettings?: StylusSettings;
  stylusStrokes?: StylusStroke[];
  onCommitStylusStrokes?: (pageNumber: number, nextPageStrokes: StylusStroke[]) => void;
  onPreviewStylusStrokes?: (pageNumber: number, nextPageStrokes: StylusStroke[]) => void;
  onAutoActivateStylus?: () => void;
  onPenDetected?: () => void;
  handwritingSettings?: HandwritingSettings;
  hasStrongHwEngine?: boolean;
  ruledLineHeightPx?: number;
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
      normRect: NormalizedRect,
      fontSizePx: number,
      meta?: {
        handwritingWords?: HandwritingWordResult[];
        sourceConversionId?: string;
        baselineY?: number;
      }
    ) => void;
    onMarkConverted: (conversionId: string, strokeIds: string[]) => void;
  }) => void;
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
  snipModeActive?: boolean;
  performanceMode?: boolean;
  selectionMode?: SelectionMode;
  onCaptureSnip?: (payload: {
    pageNumber: number;
    dataUrl: string;
    width: number;
    height: number;
    sourceRect: {x: number; y: number; w: number; h: number};
  }) => void;
  onNotify?: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
  /** Run 2B: Experimental Original-view live push-down reflow (OFF by default) */
  experimentalOriginalPushDown?: boolean;
  /** Active/persisted vertical push-down shifts for this page */
  pageReflowShifts?: OriginalPageReflowShift[];
  onPageReflowShiftsChange?: (
    pageNumber: number,
    shifts: OriginalPageReflowShift[]
  ) => void;
  hideInk?: boolean;
  selectedImageId?: string | null;
  onSelectImageAnnotation?: (id: string | null) => void;
  onEditChartAnnotation?: (ann: PdfAnnotation) => void;
  onEditDiagramAnnotation?: (ann: PdfAnnotation) => void;
  onCreateChartFromTable?: (chart: ChartData, pageNumber: number) => void;
  onCreateDiagramFromTable?: (diagram: DiagramData, pageNumber: number) => void;
  pageTemplateInstance?: TemplatePageInstance | null;
  customTemplates?: TemplateDefinition[];
  notebookTheme?: NotebookCustomTheme;
  openDictionaryOnDoubleClick?: boolean;
  showMeaningInSelectionPopup?: boolean;
  readOnlyOriginal?: boolean;
  templateSpellcheck?: boolean;
  defaultWritingFont?: NotebookFontFamily;
  onSaveTemplateInstance?: (inst: TemplatePageInstance) => Promise<void> | void;
  onDismissTemplateOverlay?: (inst: TemplatePageInstance) => Promise<void> | void;
  onRemoveTemplateInstance?: (inst: TemplatePageInstance) => Promise<void> | void;
  studioDecorations?: StudioDecorationItem[];
  onUpdateStudioDecoration?: (id: string, patch: Partial<StudioDecorationItem>) => void;
  onDeleteStudioDecoration?: (id: string) => void;
  onPatchStudioRibbon?: (patch: Partial<NotebookStudioConfig['ribbon']>) => void;
}

interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName?: string;
}

interface PendingTextSelection {
  text: string;
  lineRects: ViewportRect[];
  pdfQuads: PdfQuad[];
  anchor: TextSelectionPopupAnchor;
  estimatedFontSizePt: number;
  inputKind: SelectionInputKind;
}

let sharedMeasureCtx: CanvasRenderingContext2D | null = null;
function getMeasureContext(): CanvasRenderingContext2D | null {
  if (sharedMeasureCtx) return sharedMeasureCtx;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  sharedMeasureCtx = c.getContext('2d');
  return sharedMeasureCtx;
}

const PdfPageCanvasInner: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  expectedWidth,
  expectedHeight,
  renderQueue,
  renderPriority = 0,
  renderEpoch = 0,
  tabId = 'active-tab',
  tabName = 'Document',
  isVisibleInViewport = true,
  readingFilter,
  searchQuery = '',
  activeMatchOnPage = null,
  onDimensions,
  annotations,
  hideAnnotations,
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
  onGoToOcr,
  onSelectTool,
  onJumpToPage,
  stickyStartCollapsed = true,
  stickyShowConnectors = true,
  stickyAllowShadowTilt = true,
  highlightedChangeId = null,
  highlightOpacity,
  pageBookmark = null,
  onClickBookmarkRibbon,
  onReadAloudText,
  onDefineWordText,
  pagePlacements = [],
  notebookMode = false,
  notebookPaper = 'ruled',
  onAddSelectionToNotes,
  onMakeSelectionQuestion,
  onLassoOcrToNote,
  stylusActive = false,
  stylusSettings,
  stylusStrokes = [],
  onCommitStylusStrokes,
  onPreviewStylusStrokes,
  onAutoActivateStylus,
  onPenDetected,
  handwritingSettings,
  hasStrongHwEngine = false,
  ruledLineHeightPx,
  quietInkMarkers = [],
  onQuietMarkerAction,
  onInkSizeHint,
  onConvertStrokesToText,
  selectedTextAnnotationId = null,
  onSelectTextAnnotation,
  textEditFormat,
  formatPainterStyle = null,
  onApplyFormatPainter,
  onGroupedLinesReady,
  onRecordTextEditHistory,
  occlusionMode = 'off',
  occlusionColor = '#1e293b',
  occlusionMasks = [],
  studyReviews = {},
  onAddOcclusionMask,
  onUpdateOcclusionMask,
  onDeleteOcclusionMask,
  onGradeOcclusionMask,
  snipModeActive = false,
  performanceMode = false,
  selectionMode = 'auto',
  onCaptureSnip,
  onNotify,
  experimentalOriginalPushDown = false,
  pageReflowShifts = [],
  onPageReflowShiftsChange,
  hideInk = false,
  selectedImageId = null,
  onSelectImageAnnotation,
  onEditChartAnnotation,
  onEditDiagramAnnotation,
  onCreateChartFromTable,
  onCreateDiagramFromTable,
  pageTemplateInstance = null,
  customTemplates = [],
  notebookTheme,
  openDictionaryOnDoubleClick = false,
  showMeaningInSelectionPopup = true,
  readOnlyOriginal = false,
  templateSpellcheck = false,
  defaultWritingFont,
  onSaveTemplateInstance,
  onDismissTemplateOverlay,
  onRemoveTemplateInstance,
  studioDecorations,
  onUpdateStudioDecoration,
  onDeleteStudioDecoration,
  onPatchStudioRibbon,
}) => {
  const {requirePro} = useLicense();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const stylusStrokesRef = useRef(stylusStrokes);
  stylusStrokesRef.current = stylusStrokes;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cleanCanvasSnapshotRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const lastPointerTypeRef = useRef<string | null>(null);
  const customBoxesRef = useRef<CustomSelectableBox[]>([]);
  const customDragRef = useRef<{
    startX: number;
    startY: number;
    pointerId: number;
    pointerType: string;
    selecting: boolean;
    longPressTimer: number | null;
  } | null>(null);
  const [customSelection, setCustomSelection] =
    useState<CustomSelectionResult | null>(null);
  const holdDragRef = useRef<{
    startX: number;
    startY: number;
    pointerId: number;
    lockedStartIdx: number;
    activated: boolean;
    hasDraggedAfterLock: boolean;
    timer: number | null;
  } | null>(null);
  const [holdHighlightPreview, setHoldHighlightPreview] =
    useState<CustomSelectionResult | null>(null);
  const holdHighlightPreviewRef = useRef<CustomSelectionResult | null>(null);
  const justHandledHoldHighlightAtRef = useRef<number>(0);
  const lastWordTapRef = useRef<{time: number; x: number; y: number} | null>(null);
  const lastRenderedKeyRef = useRef<string | null>(null);
  const activeRenderTaskRef = useRef<{
    cancel: () => void;
    promise: Promise<void>;
  } | null>(null);
  const onDimensionsRef = useRef(onDimensions);
  onDimensionsRef.current = onDimensions;
  const onGroupedLinesReadyRef = useRef(onGroupedLinesReady);
  onGroupedLinesReadyRef.current = onGroupedLinesReady;
  const renderPriorityRef = useRef(renderPriority);
  renderPriorityRef.current = renderPriority;

  // Wait 250ms after zoom changes before triggering a sharp PDF re-render;
  // existing canvas stays visible and smoothly CSS-scaled (zero white flash).
  const [debouncedScale, setDebouncedScale] = useState(scale);
  useEffect(() => {
    if (Math.abs(debouncedScale - scale) < 0.001) return;
    const timer = window.setTimeout(() => {
      setDebouncedScale(scale);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [scale, debouncedScale]);

  const handleCommitStylusPage = useCallback(
    (next: StylusStroke[]) => {
      onCommitStylusStrokes?.(pageNumber, next);
    },
    [onCommitStylusStrokes, pageNumber]
  );

  const handlePreviewStylusPage = useCallback(
    (next: StylusStroke[]) => {
      onPreviewStylusStrokes?.(pageNumber, next);
    },
    [onPreviewStylusStrokes, pageNumber]
  );

  const handleStylusHint = useCallback(
    (msg: string) => {
      onNotify?.('info', msg);
    },
    [onNotify]
  );

  const handleLassoOcrRequest = useCallback(
    async (payload: {
      pageNumber: number;
      rect: {x: number; y: number; w: number; h: number};
      target: 'textbox' | 'note';
    }) => {
      if (!requirePro('offline-ocr', 'Lasso → Offline OCR')) {
        return;
      }
      const {rect, target} = payload;
      const canvas = canvasRef.current;
      if (!canvas || canvas.width === 0 || canvas.height === 0) {
        onNotify?.('error', 'Page canvas is still rendering. Try lassoing again.');
        return;
      }
      onNotify?.(
        'info',
        'Running offline EN + हिन्दी OCR on lassoed region…',
        '100% local on-device recognition'
      );
      try {
        const cropped = await cropNormalizedRectFromCanvas(canvas, rect);
        const result = await runLassoOfflineOcr({
          imageBytes: cropped.imageBytes,
          width: cropped.width,
          height: cropped.height,
          pageNumber,
          rect,
          language: 'eng+hin',
        });
        const recognized = result.text.trim();
        if (!recognized) {
          onNotify?.(
            'info',
            'No readable text detected in the lassoed region.',
            'Try zooming in or lassoing a clearer area.'
          );
          return;
        }
        if (target === 'textbox') {
          const newId = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          onAddAnnotation({
            id: newId,
            pageNumber,
            tool: 'text',
            x: rect.x,
            y: rect.y,
            w: Math.max(0.18, Math.min(0.92, rect.w)),
            h: Math.max(0.05, Math.min(0.5, rect.h)),
            text: recognized,
            fontSize: Math.max(10, Math.min(18, fontSize || 12)),
            color: '#141B29',
            coverBgColor: '#FFFFFF',
            strokeWidth: 1,
            createdAt: Date.now(),
          });
          onSelectTextAnnotation?.(newId);
          onNotify?.(
            'success',
            `Lasso OCR added editable text box (${Math.round(result.confidence)}% conf.)`
          );
        } else {
          if (onLassoOcrToNote) {
            onLassoOcrToNote(recognized, pageNumber);
          } else {
            onAddSelectionToNotes?.(recognized, pageNumber);
          }
          onNotify?.(
            'success',
            `Lasso OCR sent to Study Notes [[p.${pageNumber}]] (${Math.round(result.confidence)}% conf.)`
          );
        }
      } catch (err) {
        onNotify?.(
          'error',
          'Offline OCR failed for the lassoed area.',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [
      fontSize,
      onAddAnnotation,
      onAddSelectionToNotes,
      onLassoOcrToNote,
      onNotify,
      onSelectTextAnnotation,
      pageNumber,
      requirePro,
    ]
  );

  // Cache PDF text content per (pdfDoc, pageNumber) so search/zoom never re-extracts
  const textContentCacheRef = useRef<{
    pdfDoc: PDFDocumentProxy;
    pageNumber: number;
    items: TextItemLike[];
  } | null>(null);
  const groupedLinesLoadedForRef = useRef<string | null>(null);

  const [fallbackSize, setFallbackSize] = useState<{w: number; h: number}>(() => ({
    w: expectedWidth && expectedWidth > 0 ? Math.floor(expectedWidth) : 595,
    h: expectedHeight && expectedHeight > 0 ? Math.floor(expectedHeight) : 842,
  }));
  const size = useMemo(
    () => ({
      w:
        expectedWidth && expectedWidth > 0
          ? Math.floor(expectedWidth)
          : fallbackSize.w,
      h:
        expectedHeight && expectedHeight > 0
          ? Math.floor(expectedHeight)
          : fallbackSize.h,
    }),
    [expectedWidth, expectedHeight, fallbackSize.w, fallbackSize.h]
  );
  const [canvasReady, setCanvasReady] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [localRetryNonce, setLocalRetryNonce] = useState(0);
  const [viewport, setViewport] = useState<PageViewport | null>(null);
  const [renderedTextScale, setRenderedTextScale] = useState<number | null>(null);
  const [hasTextLayer, setHasTextLayer] = useState<boolean | null>(null);
  const [groupedLines, setGroupedLines] = useState<GroupedPdfTextLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingSelection, setPendingSelection] =
    useState<PendingTextSelection | null>(null);
  const [selectedMarkupId, setSelectedMarkupId] = useState<string | null>(null);
  const [ocrHintPulse, setOcrHintPulse] = useState(false);

  const handleManualRetry = useCallback(() => {
    lastRenderedKeyRef.current = null;
    setError(null);
    setCanvasReady(false);
    setRetryCount(0);
    setLocalRetryNonce((n) => n + 1);
  }, []);

  // Derived `size` already reflects expectedWidth/expectedHeight synchronously on render 1,
  // eliminating the stale-rect extra render pass that caused zoom scroll jumps.

  // Free GPU canvas backing memory when unmounted (crucial for virtualised 100–300p PDFs)
  useEffect(() => {
    return () => {
      const c = canvasRef.current;
      if (c) {
        c.width = 0;
        c.height = 0;
      }
      const snap = cleanCanvasSnapshotRef.current;
      if (snap) {
        snap.width = 0;
        snap.height = 0;
        cleanCanvasSnapshotRef.current = null;
      }
    };
  }, []);

  const isTextMarkupTool =
    activeTool === 'highlight' ||
    activeTool === 'underline' ||
    activeTool === 'strikethrough';

  // Lazily extract baseline-grouped editable text lines ONLY when text editing is active
  const needsGroupedLines =
    activeTool === 'text' || selectedTextAnnotationId !== null;
  useEffect(() => {
    if (!needsGroupedLines) return;
    const cacheKey = `${pageNumber}-${pdfDoc.numPages}`;
    if (groupedLinesLoadedForRef.current === cacheKey && groupedLines.length > 0) {
      return;
    }
    let cancelled = false;
    async function loadLines() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const {lines} = await extractGroupedLinesFromPdfPage(page, pageNumber);
        if (cancelled) return;
        groupedLinesLoadedForRef.current = cacheKey;
        setGroupedLines(lines);
        onGroupedLinesReadyRef.current?.(pageNumber, lines);
      } catch {
        if (!cancelled) setGroupedLines([]);
      }
    }
    void loadLines();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, needsGroupedLines, groupedLines.length]);

  const sampleBackgroundColor = useCallback(
    (boxCssPx: {x: number; y: number; w: number; h: number}) =>
      sampleCoverBackgroundColor(canvasRef.current, boxCssPx, size.w, size.h),
    [size.w, size.h]
  );

  // Clear open selection popup whenever tool, scale, or page changes
  useEffect(() => {
    setPendingSelection(null);
  }, [activeTool, scale, pageNumber]);

  // Reset cached text content when switching PDF document or page
  useEffect(() => {
    if (
      textContentCacheRef.current &&
      (textContentCacheRef.current.pdfDoc !== pdfDoc ||
        textContentCacheRef.current.pageNumber !== pageNumber)
    ) {
      textContentCacheRef.current = null;
      groupedLinesLoadedForRef.current = null;
      lastRenderedKeyRef.current = null;
      setCanvasReady(false);
      setRetryCount(0);
      setError(null);
    }
  }, [pdfDoc, pageNumber]);

  // Reset retry state whenever parent triggers a fresh renderEpoch (tab activation, focus, zoom, resize)
  const prevRenderEpochRef = useRef(renderEpoch);
  useEffect(() => {
    if (prevRenderEpochRef.current !== renderEpoch) {
      prevRenderEpochRef.current = renderEpoch;
      if (!canvasReady || error) {
        lastRenderedKeyRef.current = null;
        setError(null);
        setRetryCount(0);
      }
    }
  }, [renderEpoch, canvasReady, error]);

  // Self-healing watchdog: any visible page still a placeholder after ~1.5s auto-requeues up to 3x with backoff
  useEffect(() => {
    if (!shouldTriggerWatchdogRetry(retryCount, isVisibleInViewport, canvasReady)) {
      return;
    }
    if (error) return;
    const delayMs = computeWatchdogBackoffMs(retryCount);
    const timer = window.setTimeout(() => {
      const nextAttempt = retryCount + 1;
      renderDiagnostics.log({
        tabId,
        tabName,
        pageNumber,
        reason: `Visible placeholder stayed unrendered after ${delayMs}ms (auto-retry ${nextAttempt}/${WATCHDOG_MAX_RETRIES})`,
        attempt: nextAttempt,
      });
      lastRenderedKeyRef.current = null;
      setRetryCount(nextAttempt);
      setLocalRetryNonce((n) => n + 1);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    retryCount,
    isVisibleInViewport,
    canvasReady,
    error,
    tabId,
    tabName,
    pageNumber,
    renderEpoch,
    localRetryNonce,
  ]);

  // 1. STATIC PDF CANVAS RENDER EFFECT:
  // Strictly isolated from annotations, stylus strokes, search queries, and callback identities.
  // Uses an offscreen backbuffer canvas and atomic blit so zoom/re-render NEVER flashes white.
  // Awaits cancellation of any previous render task before calling page.render().
  useEffect(() => {
    const docId = getUniquePdfDocId(pdfDoc);
    const renderKey = `${docId}-${pageNumber}-${debouncedScale}-${performanceMode ? 1 : 0}`;
    if (
      lastRenderedKeyRef.current === renderKey &&
      canvasRef.current &&
      canvasRef.current.width > 0 &&
      canvasReady
    ) {
      return;
    }

    let cancelled = false;
    let recoveryTimer: number | null = null;
    let renderTask: {cancel: () => void; promise: Promise<void>} | null = null;
    const taskKey = `pdf-page-${pageNumber}`;

    const scheduleCancelRecovery = () => {
      if (cancelled) return;
      if (recoveryTimer !== null) return;
      // External queue cancellation (e.g., transient windowRange shift) while page is still mounted & blank:
      // re-queue cleanly after a brief settle instead of staying blank forever.
      recoveryTimer = window.setTimeout(() => {
        recoveryTimer = null;
        if (!cancelled && lastRenderedKeyRef.current !== renderKey) {
          setLocalRetryNonce((n) => n + 1);
        }
      }, 180);
    };

    const runRender = async (signal: {cancelled: boolean}) => {
      let offscreen: HTMLCanvasElement | null = null;
      try {
        if (cancelled) return;
        if (signal.cancelled) {
          scheduleCancelRecovery();
          return;
        }
        setError(null);
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        if (signal.cancelled) {
          scheduleCancelRecovery();
          return;
        }

        const baseViewport = page.getViewport({scale: 1});
        onDimensionsRef.current?.(
          pageNumber,
          baseViewport.width,
          baseViewport.height
        );

        const nextViewport = page.getViewport({scale: debouncedScale});
        const cssW = Math.floor(nextViewport.width);
        const cssH = Math.floor(nextViewport.height);
        setFallbackSize((prev) =>
          Math.abs(prev.w - cssW) <= 1 && Math.abs(prev.h - cssH) <= 1
            ? prev
            : {w: cssW, h: cssH}
        );
        setViewport(nextViewport);

        const targetDpr = window.devicePixelRatio || 1;
        const {pixelW, pixelH, effectiveDpr: dpr} = computeSafeCanvasDimensions(
          nextViewport.width,
          nextViewport.height,
          targetDpr,
          performanceMode
        );

        // Render into offscreen backbuffer so visible canvas never blinks white mid-render
        offscreen = document.createElement('canvas');
        offscreen.width = pixelW;
        offscreen.height = pixelH;
        const offCtx = offscreen.getContext('2d');
        if (!offCtx) {
          renderDiagnostics.log({
            tabId,
            tabName,
            pageNumber,
            reason: 'Could not acquire 2D offscreen canvas context (memory limit)',
            attempt: retryCount + 1,
          });
          setError(`Canvas memory limit hit on page ${pageNumber}`);
          return;
        }

        offCtx.setTransform(1, 0, 0, 1, 0, 0);
        offCtx.imageSmoothingEnabled = true;
        offCtx.imageSmoothingQuality = 'high';
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, pixelW, pixelH);

        const renderTransform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;

        // Cancel any previous render task on this page and wait for it to finish cancelling
        if (activeRenderTaskRef.current) {
          const prevTask = activeRenderTaskRef.current;
          activeRenderTaskRef.current = null;
          try {
            prevTask.cancel();
          } catch {
            // ignore
          }
          try {
            await prevTask.promise;
          } catch {
            // Safely swallow RenderingCancelledException
          }
        }
        if (cancelled || signal.cancelled) {
          offscreen.width = 0;
          offscreen.height = 0;
          if (!cancelled && signal.cancelled) {
            scheduleCancelRecovery();
          }
          return;
        }

        renderTask = page.render({
          canvas: offscreen,
          canvasContext: offCtx,
          viewport: nextViewport,
          transform: renderTransform,
        });
        activeRenderTaskRef.current = renderTask;
        await renderTask.promise;
        if (activeRenderTaskRef.current === renderTask) {
          activeRenderTaskRef.current = null;
        }

        if (cancelled || signal.cancelled) {
          offscreen.width = 0;
          offscreen.height = 0;
          if (!cancelled && signal.cancelled) {
            scheduleCancelRecovery();
          }
          return;
        }

        // Atomic blit onto the visible canvas (and retain clean offscreen snapshot when push-down reflow is active)
        const canvas = canvasRef.current;
        if (canvas) {
          if (experimentalOriginalPushDown || pageReflowShifts.length > 0) {
            const snap =
              cleanCanvasSnapshotRef.current ?? document.createElement('canvas');
            snap.width = pixelW;
            snap.height = pixelH;
            const sCtx = snap.getContext('2d');
            if (sCtx) {
              sCtx.setTransform(1, 0, 0, 1, 0, 0);
              sCtx.drawImage(offscreen, 0, 0);
            }
            cleanCanvasSnapshotRef.current = snap;
            paintShiftedCanvasFromSnapshot(
              snap,
              canvas,
              pageReflowShifts,
              cssW,
              cssH
            );
          } else {
            if (canvas.width !== pixelW) canvas.width = pixelW;
            if (canvas.height !== pixelH) canvas.height = pixelH;
            const visCtx = canvas.getContext('2d');
            if (visCtx) {
              visCtx.setTransform(1, 0, 0, 1, 0, 0);
              visCtx.imageSmoothingEnabled = true;
              visCtx.imageSmoothingQuality = 'high';
              visCtx.drawImage(offscreen, 0, 0);
            }
          }
          lastRenderedKeyRef.current = renderKey;
          setCanvasReady(true);
          setRetryCount(0);
          setError(null);
        }

        // Immediately release temporary offscreen GPU buffer
        offscreen.width = 0;
        offscreen.height = 0;
      } catch (err) {
        if (renderTask && activeRenderTaskRef.current === renderTask) {
          activeRenderTaskRef.current = null;
        }
        if (cancelled) return;
        const errName = err instanceof Error ? err.name : '';
        const msg = err instanceof Error ? err.message : String(err);
        if (
          signal.cancelled ||
          errName === 'RenderingCancelledException' ||
          msg.includes('Rendering cancelled')
        ) {
          scheduleCancelRecovery();
          return;
        }
        renderDiagnostics.log({
          tabId,
          tabName,
          pageNumber,
          reason: msg,
          attempt: retryCount + 1,
        });
        setError(`Unable to render page ${pageNumber}: ${msg}`);
      } finally {
        if (offscreen) {
          offscreen.width = 0;
          offscreen.height = 0;
          offscreen = null;
        }
      }
    };

    let queueHandle: {cancel: () => void} | null = null;
    if (renderQueue) {
      queueHandle = renderQueue.enqueue(
        taskKey,
        renderPriorityRef.current,
        runRender,
        () => {
          if (renderTask) {
            try {
              renderTask.cancel();
            } catch {
              // ignore
            }
          }
        }
      );
    } else {
      void runRender({cancelled: false});
    }

    return () => {
      cancelled = true;
      if (recoveryTimer !== null) {
        window.clearTimeout(recoveryTimer);
      }
      queueHandle?.cancel();
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, debouncedScale, renderQueue, performanceMode, renderEpoch, localRetryNonce]);

  // Run 2B: Repaint shifted canvas slices live on every keystroke when pageReflowShifts changes
  const totalReflowExpansionNorm = getTotalPageExpansionNorm(pageReflowShifts);
  const displayPageHeight = Math.round(size.h * (1 + totalReflowExpansionNorm));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvasReady) return;
    if (
      !cleanCanvasSnapshotRef.current &&
      (experimentalOriginalPushDown || pageReflowShifts.length > 0) &&
      canvas.width > 0 &&
      canvas.height > 0
    ) {
      const snap = document.createElement('canvas');
      snap.width = canvas.width;
      snap.height = canvas.height;
      const sCtx = snap.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(canvas, 0, 0);
      }
      cleanCanvasSnapshotRef.current = snap;
    }
    if (cleanCanvasSnapshotRef.current) {
      paintShiftedCanvasFromSnapshot(
        cleanCanvasSnapshotRef.current,
        canvas,
        pageReflowShifts,
        size.w,
        size.h
      );
    }
  }, [
    pageReflowShifts,
    canvasReady,
    experimentalOriginalPushDown,
    size.w,
    size.h,
  ]);

  // 2. LIGHTWEIGHT TEXT LAYER & SEARCH HIGHLIGHT EFFECT:
  // Runs independently of PDF canvas rendering so typing in Search NEVER repaints the canvas.
  useEffect(() => {
    if (!viewport) return;
    let cancelled = false;

    async function buildTextLayer() {
      try {
        let items: TextItemLike[];
        if (
          textContentCacheRef.current &&
          textContentCacheRef.current.pdfDoc === pdfDoc &&
          textContentCacheRef.current.pageNumber === pageNumber
        ) {
          items = textContentCacheRef.current.items;
        } else {
          const page = await pdfDoc.getPage(pageNumber);
          if (cancelled) return;
          const textContent = await page.getTextContent();
          if (cancelled) return;
          items = textContent.items as TextItemLike[];
          textContentCacheRef.current = {pdfDoc, pageNumber, items};
        }

        const textContainer = textLayerRef.current;
        if (!textContainer || cancelled) return;

        const queryLower = searchQuery.trim().toLowerCase();
        const measureCtx = getMeasureContext();
        const frag = document.createDocumentFragment();
        let matchCounter = 0;
        let selectableCharCount = 0;
        const CHUNK_SIZE = 320;
        let processed = 0;

        for (const item of items) {
          if (cancelled) return;
          if (!item.str) continue;
          processed++;
          if (processed % CHUNK_SIZE === 0 && items.length > CHUNK_SIZE) {
            await new Promise<void>((resolve) =>
              window.requestAnimationFrame(() => resolve())
            );
            if (cancelled) return;
          }
          const trimmedLen = item.str.trim().length;
          selectableCharCount += trimmedLen;

          const tx = pdfjsLib.Util.transform(
            viewport!.transform,
            item.transform
          );
          const fontHeight = Math.hypot(tx[2], tx[3]);
          const fontWidth = Math.hypot(tx[0], tx[1]);
          const angle = Math.atan2(tx[1], tx[0]);
          if (fontHeight < 1) continue;

          const span = document.createElement('span');
          const origTopPx = tx[5] - fontHeight * 0.88;
          span.dataset.origTopPx = String(origTopPx);
          span.style.left = `${tx[4]}px`;
          const shiftPx =
            size.h > 10 && pageReflowShifts.length > 0
              ? getCumulativeShiftAtY(pageReflowShifts, origTopPx / size.h) *
                size.h
              : 0;
          span.style.top = `${origTopPx + shiftPx}px`;
          span.style.fontSize = `${fontHeight}px`;
          span.style.fontFamily = 'sans-serif';

          let scaleX = 1;
          const targetWidthPx = item.width > 0 ? item.width * scale : 0;
          if (targetWidthPx > 0 && measureCtx) {
            measureCtx.font = `${fontHeight}px sans-serif`;
            const measuredW = measureCtx.measureText(item.str).width;
            if (measuredW > 0.5) {
              scaleX = Math.max(0.25, Math.min(4.5, targetWidthPx / measuredW));
            }
          } else if (fontHeight > 0 && fontWidth > 0) {
            scaleX = fontWidth / fontHeight;
          }

          const transforms: string[] = [];
          if (Math.abs(angle) > 0.001) {
            transforms.push(`rotate(${angle}rad)`);
          }
          if (Math.abs(scaleX - 1) > 0.015) {
            transforms.push(`scaleX(${scaleX.toFixed(4)})`);
          }
          if (transforms.length > 0) {
            span.style.transform = transforms.join(' ');
          }

          if (queryLower) {
            const lower = item.str.toLowerCase();
            let cursor = 0;
            let foundIdx = lower.indexOf(queryLower, cursor);
            if (foundIdx === -1) {
              span.textContent = item.str;
            } else {
              while (foundIdx !== -1) {
                if (foundIdx > cursor) {
                  span.appendChild(
                    document.createTextNode(item.str.slice(cursor, foundIdx))
                  );
                }
                const mark = document.createElement('mark');
                mark.className =
                  activeMatchOnPage === matchCounter
                    ? 'ff-text-match-active'
                    : 'ff-text-match';
                mark.style.color = 'transparent';
                mark.textContent = item.str.slice(
                  foundIdx,
                  foundIdx + queryLower.length
                );
                span.appendChild(mark);
                matchCounter++;
                cursor = foundIdx + queryLower.length;
                foundIdx = lower.indexOf(queryLower, cursor);
              }
              if (cursor < item.str.length) {
                span.appendChild(
                  document.createTextNode(item.str.slice(cursor))
                );
              }
            }
          } else {
            span.textContent = item.str;
          }

          frag.appendChild(span);
        }

        if (cancelled) return;
        textContainer.style.transform = '';
        textContainer.innerHTML = '';
        textContainer.appendChild(frag);
        if (viewport) {
          setRenderedTextScale(viewport.scale);
        }
        setHasTextLayer(selectableCharCount > 0);
      } catch {
        // ignore transient text-layer cancellation
      }
    }

    void buildTextLayer();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, viewport, searchQuery, activeMatchOnPage]);

  // Keep selectable textLayer spans aligned with shifted PDF canvas bands
  // (e.g. when an image uses "In line with text" or "Top & bottom" wrap mode)
  useEffect(() => {
    const textContainer = textLayerRef.current;
    if (!textContainer || size.h <= 10) return;
    const spans = textContainer.children;
    for (let i = 0; i < spans.length; i++) {
      const el = spans[i] as HTMLElement;
      const origTop = Number(el.dataset.origTopPx);
      if (!Number.isFinite(origTop)) continue;
      const shiftPx =
        pageReflowShifts.length > 0
          ? getCumulativeShiftAtY(pageReflowShifts, origTop / size.h) * size.h
          : 0;
      el.style.top = `${origTop + shiftPx}px`;
    }
  }, [pageReflowShifts, size.h]);

  const makeId = () =>
    `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const createTextMarkupFromSelection = useCallback(
    (
      sel: PendingTextSelection,
      tool: 'highlight' | 'underline' | 'strikethrough',
      colorHex: string,
      comment?: string
    ) => {
      const bounds = computeNormalizedBounds(sel.lineRects, size.w, size.h);
      const normRects = sel.lineRects.map((r) => ({
        x: r.x / Math.max(1, size.w),
        y: r.y / Math.max(1, size.h),
        w: r.w / Math.max(1, size.w),
        h: r.h / Math.max(1, size.h),
      }));
      onAddAnnotation({
        id: makeId(),
        pageNumber,
        tool,
        x: bounds.x,
        y: bounds.y,
        w: bounds.w,
        h: bounds.h,
        rects: normRects,
        pdfQuads: sel.pdfQuads,
        selectedText: sel.text,
        comment: comment?.trim() || undefined,
        color: colorHex,
        opacity: tool === 'highlight' ? highlightOpacity : undefined,
        strokeWidth: tool === 'highlight' ? 1 : Math.max(1.8, strokeWidth),
        createdAt: Date.now(),
      });
    },
    [highlightOpacity, onAddAnnotation, pageNumber, size.h, size.w, strokeWidth]
  );

  const clearBrowserSelection = () => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
  };

  const extractCurrentSelection = useCallback((): PendingTextSelection | null => {
    const textLayer = textLayerRef.current;
    const wrapper = wrapperRef.current;
    if (!textLayer || !wrapper || !viewport) return null;

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

    const selectedText = sel.toString().replace(/\s+/g, ' ').trim();
    if (!selectedText) return null;

    const pageRect = wrapper.getBoundingClientRect();
    const rawRects: ViewportRect[] = [];

    for (let i = 0; i < sel.rangeCount; i++) {
      const range = sel.getRangeAt(i);
      // Ensure this range intersects our page's text layer
      const common = range.commonAncestorContainer;
      const insideThisPage =
        textLayer.contains(common) ||
        (common.nodeType === Node.ELEMENT_NODE &&
          (common as Element).contains(textLayer));
      if (!insideThisPage) continue;

      const clientRects = range.getClientRects();
      for (let j = 0; j < clientRects.length; j++) {
        const r = clientRects[j];
        if (r.width < 1 || r.height < 1) continue;
        // Only include rects actually overlapping this page's bounding box
        if (
          r.right < pageRect.left ||
          r.left > pageRect.right ||
          r.bottom < pageRect.top ||
          r.top > pageRect.bottom
        ) {
          continue;
        }
        rawRects.push({
          x: r.left - pageRect.left,
          y: r.top - pageRect.top,
          w: r.width,
          h: r.height,
        });
      }
    }

    if (rawRects.length === 0) return null;

    const lineRects = mergeSelectionRectsByLine(rawRects, size.w, size.h);
    if (lineRects.length === 0) return null;

    const pdfQuads = lineRects.map((r) => viewportRectToPdfQuad(r, viewport));
    const first = lineRects[0];
    const last = lineRects[lineRects.length - 1];
    const avgHeightPx =
      lineRects.reduce((acc, r) => acc + r.h, 0) / lineRects.length;
    const estimatedFontSizePt = Math.max(
      8,
      Math.min(36, Math.round((avgHeightPx / Math.max(0.25, scale)) * 0.85))
    );

    // Compute visible portion of this page inside its scroll viewport so the popup never leaves the screen
    const scrollParent = wrapper.closest('[data-pdf-viewport]') as HTMLElement | null;
    const vpRect = scrollParent
      ? scrollParent.getBoundingClientRect()
      : {
          left: 0,
          top: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
        };
    const visibleBounds = {
      left: Math.max(0, vpRect.left - pageRect.left),
      top: Math.max(0, vpRect.top - pageRect.top),
      right: Math.min(size.w, vpRect.right - pageRect.left),
      bottom: Math.min(size.h, vpRect.bottom - pageRect.top),
    };

    const inputKind = classifySelectionInput(
      lastPointerTypeRef.current,
      isCoarsePointerDevice()
    );

    return {
      text: selectedText,
      lineRects,
      pdfQuads,
      anchor: {
        x: first.x + first.w / 2,
        topY: first.y,
        bottomY: last.y + last.h,
        pageWidth: size.w,
        pageHeight: size.h,
        visibleBounds,
      },
      estimatedFontSizePt,
      inputKind,
    };
  }, [scale, size.h, size.w, viewport]);

  const computePageVisibleBounds = useCallback(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return undefined;
    const pageRect = wrapper.getBoundingClientRect();
    const scrollParent = wrapper.closest('[data-pdf-viewport]') as HTMLElement | null;
    const vpRect = scrollParent
      ? scrollParent.getBoundingClientRect()
      : {
          left: 0,
          top: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
        };
    return {
      left: Math.max(0, vpRect.left - pageRect.left),
      top: Math.max(0, vpRect.top - pageRect.top),
      right: Math.min(size.w, vpRect.right - pageRect.left),
      bottom: Math.min(size.h, vpRect.bottom - pageRect.top),
    };
  }, [size.h, size.w]);

  const collectPdfSelectableBoxes = useCallback((): CustomSelectableBox[] => {
    const layer = textLayerRef.current;
    const wrapper = wrapperRef.current;
    if (!layer || !wrapper) return [];
    const pageRect = wrapper.getBoundingClientRect();
    return extractWordBoxesFromContainer(layer, pageRect);
  }, []);

  const applyCustomSelection = useCallback(
    (sel: CustomSelectionResult | null, inputKind: SelectionInputKind, commitMarkup = false) => {
      if (!sel || !viewport) {
        setCustomSelection(null);
        setPendingSelection(null);
        return;
      }
      const lineRects: ViewportRect[] = sel.lineRects.map((r) => ({
        x: r.x * size.w,
        y: r.y * size.h,
        w: r.w * size.w,
        h: r.h * size.h,
      }));
      const pdfQuads = lineRects.map((r) => viewportRectToPdfQuad(r, viewport));
      const avgHeightPx =
        lineRects.reduce((acc, r) => acc + r.h, 0) / Math.max(1, lineRects.length);
      const estimatedFontSizePt = Math.max(
        8,
        Math.min(36, Math.round((avgHeightPx / Math.max(0.25, scale)) * 0.85))
      );
      const extracted: PendingTextSelection = {
        text: sel.text,
        lineRects,
        pdfQuads,
        anchor: {
          x: sel.anchor.x,
          topY: sel.anchor.topY,
          bottomY: sel.anchor.bottomY,
          pageWidth: size.w,
          pageHeight: size.h,
          visibleBounds: computePageVisibleBounds(),
        },
        estimatedFontSizePt,
        inputKind,
      };
      if (commitMarkup && isTextMarkupTool) {
        const color =
          activeTool === 'highlight'
            ? activeColor || DEFAULT_MARKER_HEX
            : activeColor;
        createTextMarkupFromSelection(extracted, activeTool, color);
        setCustomSelection(null);
        setPendingSelection(null);
        return;
      }
      setSelectedMarkupId(null);
      setCustomSelection(sel);
      setPendingSelection(extracted);
    },
    [
      activeColor,
      activeTool,
      computePageVisibleBounds,
      createTextMarkupFromSelection,
      isTextMarkupTool,
      scale,
      size.h,
      size.w,
      viewport,
    ]
  );

  // Clear custom selection when switching away from 'app' mode or non-select tool
  useEffect(() => {
    if (selectionMode !== 'app' || (activeTool !== 'select' && !isTextMarkupTool)) {
      setCustomSelection(null);
    }
    if (selectionMode === 'browser' && activeTool === 'select') {
      setPendingSelection(null);
    }
  }, [activeTool, isTextMarkupTool, selectionMode]);

  // Live handle-drag tracking via document `selectionchange` (Android Chrome / iOS Safari handles)
  useEffect(() => {
    if (selectionMode !== 'auto' || activeTool !== 'select' || stylusActive) {
      return;
    }
    let rafId = 0;
    const onSelectionChange = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const extracted = extractCurrentSelection();
        if (extracted) {
          setPendingSelection(extracted);
        } else {
          setPendingSelection((prev) => (prev ? null : prev));
        }
      });
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, [activeTool, extractCurrentSelection, selectionMode, stylusActive]);

  // Reposition active popup smoothly on scroll & resize (never overlaps or blindly dismisses)
  const handleRepositionPopup = useCallback(() => {
    if (selectionMode === 'app') {
      const visibleBounds = computePageVisibleBounds();
      setPendingSelection((prev) =>
        prev
          ? {
              ...prev,
              anchor: {
                ...prev.anchor,
                visibleBounds,
              },
            }
          : null
      );
      return;
    }
    const extracted = extractCurrentSelection();
    if (extracted) {
      setPendingSelection(extracted);
    } else {
      setPendingSelection(null);
    }
  }, [computePageVisibleBounds, extractCurrentSelection, selectionMode]);

  // Cancel any in-flight touch hold-to-highlight when switching tools or unmounting
  useEffect(() => {
    if (!isTextMarkupTool || stylusActive) {
      if (holdDragRef.current?.timer !== null && holdDragRef.current?.timer !== undefined) {
        window.clearTimeout(holdDragRef.current.timer);
      }
      holdDragRef.current = null;
      holdHighlightPreviewRef.current = null;
      setHoldHighlightPreview(null);
    }
    return () => {
      if (holdDragRef.current?.timer !== null && holdDragRef.current?.timer !== undefined) {
        window.clearTimeout(holdDragRef.current.timer);
      }
      holdDragRef.current = null;
    };
  }, [isTextMarkupTool, stylusActive]);

  // While a touch hold-to-highlight is locked & active, prevent browser scrolling from hijacking the drag.
  // Before the hold timer fires, touchmove is untouched so normal 1-finger scrolling stays smooth.
  useEffect(() => {
    const layer = textLayerRef.current;
    if (!layer || !isTextMarkupTool || stylusActive) return;
    const onTouchMove = (ev: TouchEvent) => {
      if (holdDragRef.current?.activated) {
        ev.preventDefault();
      }
    };
    layer.addEventListener('touchmove', onTouchMove, {passive: false});
    return () => {
      layer.removeEventListener('touchmove', onTouchMove);
    };
  }, [isTextMarkupTool, stylusActive]);

  const commitSilentMarkup = useCallback(
    (sel: CustomSelectionResult) => {
      if (!viewport || !isTextMarkupTool) return;
      const lineRects: ViewportRect[] = sel.lineRects.map((r) => ({
        x: r.x * size.w,
        y: r.y * size.h,
        w: r.w * size.w,
        h: r.h * size.h,
      }));
      const pdfQuads = lineRects.map((r) => viewportRectToPdfQuad(r, viewport));
      const avgHeightPx =
        lineRects.reduce((acc, r) => acc + r.h, 0) / Math.max(1, lineRects.length);
      const estimatedFontSizePt = Math.max(
        8,
        Math.min(36, Math.round((avgHeightPx / Math.max(0.25, scale)) * 0.85))
      );
      const color =
        activeTool === 'highlight'
          ? activeColor || DEFAULT_MARKER_HEX
          : activeColor;
      createTextMarkupFromSelection(
        {
          text: sel.text,
          lineRects,
          pdfQuads,
          anchor: {
            x: sel.anchor.x,
            topY: sel.anchor.topY,
            bottomY: sel.anchor.bottomY,
            pageWidth: size.w,
            pageHeight: size.h,
          },
          estimatedFontSizePt,
          inputKind: 'touch',
        },
        activeTool,
        color
      );
      clearBrowserSelection();
      setPendingSelection(null);
      setCustomSelection(null);
    },
    [
      activeColor,
      activeTool,
      createTextMarkupFromSelection,
      isTextMarkupTool,
      scale,
      size.h,
      size.w,
      viewport,
    ]
  );

  const handleCustomLayerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen') {
      const laserOn = Boolean(wrapperRef.current?.closest('[data-laser-active="true"]'));
      recordPenDebugEvent(
        'pointerdown',
        e,
        `CustomSelectionLayer(p${pageNumber})`,
        stylusActive ? {note: 'early-exit:stylusActive'} : laserOn ? {note: 'early-exit:laserActive'} : undefined
      );
    }
    if (stylusActive) return;
    if (wrapperRef.current?.closest('[data-laser-active="true"]')) return;

    // 1. Mobile & Tablet Hold-to-Highlight (ONLY when Highlighter / Underline / Strike is selected first!)
    // Holding a word for HOLD_TO_HIGHLIGHT_MS highlights ONLY that word (and drags word-by-word if you slide)
    // and commits silently on release with ZERO popups.
    if (
      shouldUseTouchHoldHighlight({
        activeTool,
        pointerType: e.pointerType,
        stylusActive,
      })
    ) {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const boxes = collectPdfSelectableBoxes();
      customBoxesRef.current = boxes;
      if (boxes.length === 0) return;

      const pageRect = wrapper.getBoundingClientRect();
      const startX = e.clientX - pageRect.left;
      const startY = e.clientY - pageRect.top;
      // Only engage hold-to-highlight when touching directly on/near a word (not blank margins)
      const hitIdx = findHitBoxIndex(boxes, startX, startY, 18);
      if (hitIdx < 0) return;

      if (holdDragRef.current?.timer !== null && holdDragRef.current?.timer !== undefined) {
        window.clearTimeout(holdDragRef.current.timer);
      }

      const pointerId = e.pointerId;
      const timer = window.setTimeout(() => {
        const activeHold = holdDragRef.current;
        if (!activeHold || activeHold.pointerId !== pointerId) return;
        activeHold.activated = true;
        activeHold.timer = null;
        try {
          textLayerRef.current?.setPointerCapture(pointerId);
        } catch {
          // ignore if pointer capture unavailable
        }
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(12);
          }
        } catch {
          // ignore
        }
        const initial = buildCustomSelectionFromIndices(
          customBoxesRef.current,
          activeHold.lockedStartIdx,
          activeHold.lockedStartIdx,
          size.w,
          size.h
        );
        if (initial) {
          holdHighlightPreviewRef.current = initial;
          setHoldHighlightPreview(initial);
          setPendingSelection(null);
          setSelectedMarkupId(null);
        }
      }, HOLD_TO_HIGHLIGHT_MS);

      holdDragRef.current = {
        startX,
        startY,
        pointerId,
        lockedStartIdx: hitIdx,
        activated: false,
        hasDraggedAfterLock: false,
        timer,
      };
      return;
    }

    // 1b. Stylus direct drag-to-highlight on coarse tablets when CSS suppresses native selection for markup tools
    if (
      e.pointerType === 'pen' &&
      isTextMarkupTool &&
      isCoarsePointerDevice() &&
      selectionMode !== 'app'
    ) {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const boxes = collectPdfSelectableBoxes();
      customBoxesRef.current = boxes;
      if (boxes.length === 0) return;
      const pageRect = wrapper.getBoundingClientRect();
      const startX = e.clientX - pageRect.left;
      const startY = e.clientY - pageRect.top;
      const hitIdx = findHitBoxIndex(boxes, startX, startY, 18);
      if (hitIdx < 0) return;
      holdDragRef.current = {
        startX,
        startY,
        pointerId: e.pointerId,
        lockedStartIdx: hitIdx,
        activated: true,
        hasDraggedAfterLock: false,
        timer: null,
      };
      const initial = buildCustomSelectionFromIndices(
        boxes,
        hitIdx,
        hitIdx,
        size.w,
        size.h
      );
      if (initial) {
        holdHighlightPreviewRef.current = initial;
        setHoldHighlightPreview(initial);
      }
      return;
    }

    if (selectionMode !== 'app') return;
    if (activeTool !== 'select' && !isTextMarkupTool) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const boxes = collectPdfSelectableBoxes();
    customBoxesRef.current = boxes;
    if (boxes.length === 0) return;

    const pageRect = wrapper.getBoundingClientRect();
    const startX = e.clientX - pageRect.left;
    const startY = e.clientY - pageRect.top;
    const isTouch = e.pointerType === 'touch';

    let longPressTimer: number | null = null;
    if (isTouch) {
      longPressTimer = window.setTimeout(() => {
        const drag = customDragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        drag.selecting = true;
        const initial = computeCustomTextSelection(
          customBoxesRef.current,
          drag.startX,
          drag.startY,
          drag.startX,
          drag.startY,
          size.w,
          size.h
        );
        if (initial) {
          applyCustomSelection(initial, 'touch', false);
        }
      }, 260);
    }

    customDragRef.current = {
      startX,
      startY,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      selecting: !isTouch,
      longPressTimer,
    };
  };

  const handleCustomLayerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const activeHold = holdDragRef.current;
    if (activeHold && activeHold.pointerId === e.pointerId) {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const pageRect = wrapper.getBoundingClientRect();
      const curX = e.clientX - pageRect.left;
      const curY = e.clientY - pageRect.top;
      const dist = Math.hypot(curX - activeHold.startX, curY - activeHold.startY);

      if (!activeHold.activated) {
        // Finger moved before hold completed -> user is scrolling; cancel hold cleanly
        if (dist > HOLD_CANCEL_MOVE_PX) {
          if (activeHold.timer !== null) window.clearTimeout(activeHold.timer);
          holdDragRef.current = null;
        }
        return;
      }

      e.preventDefault();
      // Keep single-word hold tightly locked until the finger intentionally drags across words
      if (!activeHold.hasDraggedAfterLock) {
        if (dist <= HOLD_CANCEL_MOVE_PX) {
          return;
        }
        activeHold.hasDraggedAfterLock = true;
      }
      const endIdx = findNearestBoxIndex(customBoxesRef.current, curX, curY);
      if (endIdx < 0) return;
      const sel = buildCustomSelectionFromIndices(
        customBoxesRef.current,
        activeHold.lockedStartIdx,
        endIdx,
        size.w,
        size.h
      );
      if (sel) {
        holdHighlightPreviewRef.current = sel;
        setHoldHighlightPreview(sel);
      }
      return;
    }

    const drag = customDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || selectionMode !== 'app') return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const pageRect = wrapper.getBoundingClientRect();
    const curX = e.clientX - pageRect.left;
    const curY = e.clientY - pageRect.top;
    const dx = curX - drag.startX;
    const dy = curY - drag.startY;
    const dist = Math.hypot(dx, dy);

    if (!drag.selecting) {
      // On touch: vertical scroll cancels long-press so normal scrolling stays effortless;
      // intentional horizontal drag starts custom selection.
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        if (drag.longPressTimer !== null) window.clearTimeout(drag.longPressTimer);
        customDragRef.current = null;
        return;
      }
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (drag.longPressTimer !== null) window.clearTimeout(drag.longPressTimer);
        drag.longPressTimer = null;
        drag.selecting = true;
      } else {
        return;
      }
    }

    if (dist < 4 && drag.pointerType !== 'touch') return;
    const sel = computeCustomTextSelection(
      customBoxesRef.current,
      drag.startX,
      drag.startY,
      curX,
      curY,
      size.w,
      size.h
    );
    if (sel) {
      const inputKind = classifySelectionInput(
        drag.pointerType,
        isCoarsePointerDevice()
      );
      applyCustomSelection(sel, inputKind, false);
    }
  };

  const handleCustomLayerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen') {
      recordPenDebugEvent(
        e.type === 'pointercancel' ? 'pointercancel' : 'pointerup',
        e,
        `CustomSelectionLayer(p${pageNumber})`
      );
    }
    const activeHold = holdDragRef.current;
    if (activeHold && activeHold.pointerId === e.pointerId) {
      if (activeHold.timer !== null) {
        window.clearTimeout(activeHold.timer);
      }
      const wasActivated = activeHold.activated;
      const latestPreview = holdHighlightPreviewRef.current;
      holdDragRef.current = null;
      holdHighlightPreviewRef.current = null;
      setHoldHighlightPreview(null);

      try {
        if (textLayerRef.current?.hasPointerCapture(e.pointerId)) {
          textLayerRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      if (wasActivated && e.type !== 'pointercancel') {
        const wrapper = wrapperRef.current;
        let finalSel = latestPreview;
        if (activeHold.hasDraggedAfterLock && wrapper) {
          const pageRect = wrapper.getBoundingClientRect();
          const endX = e.clientX - pageRect.left;
          const endY = e.clientY - pageRect.top;
          const endIdx = findNearestBoxIndex(customBoxesRef.current, endX, endY);
          if (endIdx >= 0) {
            finalSel =
              buildCustomSelectionFromIndices(
                customBoxesRef.current,
                activeHold.lockedStartIdx,
                endIdx,
                size.w,
                size.h
              ) ?? latestPreview;
          }
        }
        if (finalSel) {
          justHandledHoldHighlightAtRef.current = Date.now();
          commitSilentMarkup(finalSel);
        }
      }
      return;
    }

    const drag = customDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.longPressTimer !== null) {
      window.clearTimeout(drag.longPressTimer);
    }
    const wasSelecting = drag.selecting;
    const wrapper = wrapperRef.current;
    customDragRef.current = null;

    if (!wasSelecting || !wrapper) return;
    const pageRect = wrapper.getBoundingClientRect();
    const endX = e.clientX - pageRect.left;
    const endY = e.clientY - pageRect.top;
    const dist = Math.hypot(endX - drag.startX, endY - drag.startY);
    if (dist < 4 && drag.pointerType !== 'touch') {
      setCustomSelection(null);
      setPendingSelection(null);
      return;
    }
    const sel = computeCustomTextSelection(
      customBoxesRef.current,
      drag.startX,
      drag.startY,
      endX,
      endY,
      size.w,
      size.h
    );
    if (sel) {
      const inputKind = classifySelectionInput(
        drag.pointerType,
        isCoarsePointerDevice()
      );
      applyCustomSelection(sel, inputKind, isTextMarkupTool);
    }
  };

  const handleCustomHandleDrag = useCallback(
    (handle: 'start' | 'end', localX: number, localY: number) => {
      if (!customSelection) return;
      const boxes =
        customBoxesRef.current.length > 0
          ? customBoxesRef.current
          : collectPdfSelectableBoxes();
      customBoxesRef.current = boxes;
      const next = updateCustomSelectionHandle(
        boxes,
        customSelection.startIdx,
        customSelection.endIdx,
        handle,
        localX,
        localY,
        size.w,
        size.h
      );
      if (next) {
        const inputKind = classifySelectionInput(
          lastPointerTypeRef.current,
          isCoarsePointerDevice()
        );
        applyCustomSelection(next, inputKind, false);
      }
    },
    [applyCustomSelection, collectPdfSelectableBoxes, customSelection, size.h, size.w]
  );

  const handleInteractionEnd = (clientX: number, clientY: number) => {
    // Only handle text selection / markup hit-testing in Select or Text-Markup modes
    if (activeTool !== 'select' && !isTextMarkupTool) return;
    if (wrapperRef.current?.closest('[data-laser-active="true"]')) return;
    // Skip trailing touchEnd right after a hold-to-highlight commit (never show popups or double-hit)
    if (Date.now() - justHandledHoldHighlightAtRef.current < 260) return;

    // If page is a scanned image with no selectable text and user tried to highlight/underline/strike
    if (isTextMarkupTool && hasTextLayer === false) {
      setOcrHintPulse(true);
      setTimeout(() => setOcrHintPulse(false), 900);
      onNotify?.(
        'info',
        'OCR is needed on this scanned page',
        'No selectable text was found. Run Offline OCR first, or switch to Area Highlight.'
      );
      return;
    }

    // In 'app' mode, selection is managed by custom pointer handlers & handles (no native selection)
    if (selectionMode !== 'app') {
      const extracted = extractCurrentSelection();
      if (extracted) {
        setSelectedMarkupId(null);
        if (isTextMarkupTool) {
          // Immediate notebook-marker application when Highlight / Underline / Strike tool is active
          const color =
            activeTool === 'highlight'
              ? activeColor || DEFAULT_MARKER_HEX
              : activeColor;
          createTextMarkupFromSelection(extracted, activeTool, color);
          clearBrowserSelection();
          setPendingSelection(null);
        } else if (selectionMode !== 'browser') {
          // Select mode -> show floating action pop-up (skipped in 'browser' native-only mode)
          setPendingSelection(extracted);
        } else {
          setPendingSelection(null);
        }
        return;
      }
    }

    // No text selected (collapsed click) -> check if user clicked an existing highlight/underline/strike
    if (selectionMode !== 'app') {
      setPendingSelection(null);
    }
    const wrapper = wrapperRef.current;
    if (!wrapper || hideAnnotations) return;
    const pageRect = wrapper.getBoundingClientRect();
    const clickX = clientX - pageRect.left;
    const clickY = clientY - pageRect.top;

    const pageMarkups = annotations
      .filter(
        (a) =>
          a.pageNumber === pageNumber &&
          (a.tool === 'highlight' ||
            a.tool === 'underline' ||
            a.tool === 'strikethrough')
      )
      .reverse();

    for (const ann of pageMarkups) {
      const projected = getProjectedQuadsForAnnotation(
        ann,
        viewport,
        size.w,
        size.h
      );
      if (hitTestProjectedQuads(clickX, clickY, projected, 4)) {
        setSelectedMarkupId(ann.id);
        return;
      }
    }
    setSelectedMarkupId(null);
  };

  const triggerPointWordLookup = (
    clientX: number,
    clientY: number,
    target: EventTarget | null
  ) => {
    if (
      activeTool !== 'select' ||
      stylusActive ||
      snipModeActive ||
      occlusionMode !== 'off' ||
      !onDefineWordText
    ) {
      return;
    }
    if (wrapperRef.current?.closest('[data-laser-active="true"]')) return;
    if (
      target instanceof Element &&
      target.closest(
        'input, textarea, select, button, [contenteditable="true"], .ff-template-field, [data-sticky-note]'
      )
    ) {
      return;
    }
    const hit = extractWordAtPoint(clientX, clientY);
    if (!hit) return;
    setPendingSelection(null);
    setCustomSelection(null);
    onDefineWordText(hit.word, hit.rect);
  };

  const pageHighlights = useMemo(
    () =>
      annotations.filter(
        (a) => a.pageNumber === pageNumber && a.tool === 'highlight'
      ),
    [annotations, pageNumber]
  );
  const pageBehindImages = useMemo(
    () =>
      annotations.filter(
        (a) =>
          !a.deleted &&
          a.pageNumber === pageNumber &&
          (a.tool === 'image' || a.tool === 'signature') &&
          Boolean(a.imageDataUrl) &&
          a.imageFormat?.wrapMode === 'behind'
      ),
    [annotations, pageNumber]
  );

  const filterClass = notebookMode
    ? readingFilter === 'dark'
      ? 'ff-notebook-canvas ff-notebook-canvas-dark'
      : 'ff-notebook-canvas'
    : readingFilter === 'sepia'
      ? 'sepia-[0.38] contrast-[0.96] brightness-[0.97]'
      : readingFilter === 'dark'
        ? 'invert-[0.98] hue-rotate-180 contrast-[1.06]'
        : '';

  const notebookPaperClass = notebookMode
    ? `ff-notebook-paper ${
        notebookPaper === 'ruled'
          ? 'ff-notebook-ruled'
          : notebookPaper === 'grid'
            ? 'ff-notebook-grid'
            : ''
      }`
    : 'bg-white';

  const studioCfg = notebookTheme?.studio;
  const studioFrameMetrics = studioCfg
    ? computeStudioFrameMetrics(notebookTheme, studioCfg)
    : null;
  const hasStudioFrame = Boolean(studioCfg && studioFrameMetrics?.hasOuterFrame);
  const frameBgColor =
    readingFilter === 'dark'
      ? '#151C28'
      : blendPaperWithWhite(notebookTheme?.paperColor, 0.42);
  const studioOuterEdgeStyle: React.CSSProperties | undefined = studioCfg
    ? {
        clipPath: buildPaperEdgeClipPath(
          studioCfg.paper.edgeStyle,
          studioCfg.paper.tearIntensity,
          studioCfg.paper.edgeIrregularity,
          studioCfg.paper.tearDepth
        ),
        filter: getPaperFilterCss(studioCfg.paper),
        opacity: studioCfg.paper.opacity,
      }
    : undefined;
  const sheetRingClass = notebookMode
    ? performanceMode
      ? 'ff-notebook-paper ring-1 ring-amber-900/20 dark:ring-amber-200/15'
      : 'ff-notebook-paper shadow-sm ring-1 ring-amber-900/15 dark:ring-amber-200/10'
    : performanceMode
      ? 'bg-white ring-1 ring-black/10 dark:ring-white/15'
      : 'bg-white shadow-sm ring-1 ring-black/[0.08] dark:ring-white/[0.1]';

  const pageContentNode = (
    <div
      ref={wrapperRef}
      onPointerDownCapture={(e) => {
        lastPointerTypeRef.current = e.pointerType;
      }}
      onContextMenu={(e) => {
        if (
          (isTextMarkupTool && lastPointerTypeRef.current === 'touch') ||
          (selectionMode !== 'browser' &&
            (activeTool === 'select' || isTextMarkupTool))
        ) {
          e.preventDefault();
        }
      }}
      onMouseUp={(e) => {
        if (e.button === 0) handleInteractionEnd(e.clientX, e.clientY);
      }}
      onDoubleClick={(e) => {
        if (openDictionaryOnDoubleClick) {
          triggerPointWordLookup(e.clientX, e.clientY, e.target);
          return;
        }
        // Double-click only selects the word and shows the normal TextSelectionPopup
        if (activeTool === 'select' && selectionMode !== 'browser') {
          if (selectionMode === 'app') {
            const wrapper = wrapperRef.current;
            if (wrapper) {
              const boxes =
                customBoxesRef.current.length > 0
                  ? customBoxesRef.current
                  : collectPdfSelectableBoxes();
              customBoxesRef.current = boxes;
              const pageRect = wrapper.getBoundingClientRect();
              const hitIdx = findHitBoxIndex(
                boxes,
                e.clientX - pageRect.left,
                e.clientY - pageRect.top,
                12
              );
              if (hitIdx >= 0) {
                const wordSel = buildCustomSelectionFromIndices(
                  boxes,
                  hitIdx,
                  hitIdx,
                  size.w,
                  size.h
                );
                if (wordSel) {
                  applyCustomSelection(
                    wordSel,
                    classifySelectionInput(
                      lastPointerTypeRef.current,
                      isCoarsePointerDevice()
                    ),
                    false
                  );
                }
              }
            }
          } else {
            handleInteractionEnd(e.clientX, e.clientY);
            window.requestAnimationFrame(() =>
              handleInteractionEnd(e.clientX, e.clientY)
            );
          }
        }
      }}
      onTouchEnd={(e) => {
        if (Date.now() - justHandledHoldHighlightAtRef.current < 260) return;
        const touch = e.changedTouches[0];
        if (touch) {
          if (openDictionaryOnDoubleClick) {
            const now = Date.now();
            const prev = lastWordTapRef.current;
            if (
              prev &&
              now - prev.time < 320 &&
              Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) < 26
            ) {
              lastWordTapRef.current = null;
              triggerPointWordLookup(touch.clientX, touch.clientY, e.target);
              return;
            }
            lastWordTapRef.current = {
              time: now,
              x: touch.clientX,
              y: touch.clientY,
            };
          } else {
            lastWordTapRef.current = null;
          }
          setTimeout(() => handleInteractionEnd(touch.clientX, touch.clientY), 40);
        }
      }}
      className={
        hasStudioFrame
          ? 'relative shrink-0 overflow-visible'
          : `relative rounded-[2px] shrink-0 overflow-visible ${sheetRingClass}`
      }
      style={{width: size.w, height: displayPageHeight, contain: 'layout style'}}
      data-page-number={pageNumber}
      data-notebook-mode={notebookMode ? notebookPaper : undefined}
      data-reflow-expanded={totalReflowExpansionNorm > 0 ? 'true' : undefined}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('application/x-folioforge-sticker')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const raw = e.dataTransfer?.getData('application/x-folioforge-sticker');
        if (!raw) return;
        e.preventDefault();
        e.stopPropagation();
        try {
          const parsed = JSON.parse(raw) as {
            kind: 'sticker' | 'washi' | 'sticky-note' | 'arrow-flag' | 'index-tab';
            label: string;
            dataUrl?: string;
            defaultW: number;
            aspectRatio: number;
            color?: string;
            edgeSide?: 'left' | 'right';
          };
          const rect = e.currentTarget.getBoundingClientRect();
          const dropX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.4;
          const dropY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.35;
          const safeX = Math.max(0.01, Math.min(0.88, dropX - (parsed.defaultW ?? 0.16) / 2));
          const safeY = Math.max(0.01, Math.min(0.9, dropY - 0.04));
          const newId =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? `stk-${crypto.randomUUID()}`
              : `stk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          if (
            parsed.kind === 'sticky-note' ||
            parsed.kind === 'arrow-flag' ||
            parsed.kind === 'index-tab'
          ) {
            const side: 'left' | 'right' =
              parsed.edgeSide ?? (dropX < 0.5 ? 'left' : 'right');
            onAddAnnotation({
              id: newId,
              pageNumber,
              tool: 'note',
              x:
                parsed.kind === 'index-tab'
                  ? side === 'left'
                    ? 0
                    : 0.85
                  : safeX,
              y: safeY,
              w: parsed.kind === 'sticky-note' ? 0.28 : 0.22,
              h: parsed.kind === 'sticky-note' ? 0.18 : 0.12,
              title: parsed.label,
              text: '',
              color: parsed.color ?? '#FEF08A',
              stickyVariant:
                parsed.kind === 'sticky-note' ? 'note' : parsed.kind,
              edgeSide: side,
              collapsed: parsed.kind !== 'sticky-note',
              strokeWidth: 1,
              zOrder: 2,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });
          } else if (parsed.dataUrl) {
            const wNorm = Math.max(0.06, Math.min(0.65, parsed.defaultW || 0.18));
            const ratio = Math.max(0.1, parsed.aspectRatio || 1);
            const pageRatio = size.w > 0 && size.h > 0 ? size.w / size.h : 0.77;
            const hNorm = Math.max(0.03, Math.min(0.6, (wNorm * pageRatio) / ratio));
            onAddAnnotation({
              id: newId,
              pageNumber,
              tool: 'image',
              x: safeX,
              y: safeY,
              w: wNorm,
              h: hNorm,
              color: '#000000',
              strokeWidth: 1,
              imageDataUrl: parsed.dataUrl,
              isSticker: true,
              stickerLabel: parsed.label,
              zOrder: parsed.kind === 'washi' ? 3 : 5,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });
          }
        } catch {
          // Ignore malformed drag payload
        }
      }}
    >
      {/* Inner paper clipping surface with isolation: isolate so multiply highlights & notebook ink blend directly */}
      <div
        className={`relative w-full h-full overflow-hidden rounded-[2px] ${notebookPaperClass}`}
        style={{
          isolation: 'isolate',
          ...(!hasStudioFrame && studioOuterEdgeStyle ? studioOuterEdgeStyle : {}),
        }}
      >
        {/* 0. View-only Indian School Copy / Register Margin, Header Rule & Spine */}
        {notebookMode && !notebookTheme?.studio && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-y-0 left-0 w-7 ff-notebook-spine"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-y-0 left-[8.5%] ff-notebook-margin-line"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-x-0 top-[5.2%] ff-notebook-header-rule"
            />
          </>
        )}

        {/* 1. Rendered PDF Canvas (double-buffered atomic paint — scales smoothly during zoom commit with zero blink) */}
        <canvas
          ref={canvasRef}
          style={{width: size.w, height: size.h}}
          className={`block ${performanceMode ? '' : 'transition-[filter] duration-150 '} ${filterClass}`}
        />

        {/* 1a. Live Notebook Studio Paper Tint, Lines & Layout, Binding & Backdrop (Page View) */}
        {notebookTheme?.studio && (
          <>
            {notebookTheme.paperColor &&
              notebookTheme.paperColor.toLowerCase() !== '#ffffff' &&
              readingFilter !== 'dark' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[1]"
                  style={{
                    backgroundColor: notebookTheme.paperColor,
                    mixBlendMode: 'multiply',
                    opacity: 0.42,
                  }}
                />
              )}
            <StudioLayoutLinesOverlay
              theme={notebookTheme}
              studio={notebookTheme.studio}
            />
            {!hasStudioFrame && (
              <>
                <NotebookBindingOverlay
                  bindingStyle={notebookTheme.bindingStyle}
                  legacySpineStyle={notebookTheme.spineStyle}
                  paperGrain={notebookTheme.paperGrain}
                  paperGrainOpacity={notebookTheme.paperGrainOpacity}
                  isDark={readingFilter === 'dark'}
                  studio={notebookTheme.studio}
                />
                <NotebookPaperDecorBackdrop
                  studio={notebookTheme.studio}
                  bindingClearance={studioFrameMetrics?.bindingClearance}
                />
              </>
            )}
          </>
        )}

        {/* Calm static exact-height placeholder while queued/rendering first frame (shows Retry after 3 auto-retries) */}
        {!canvasReady && (
          <div
            data-page-placeholder={pageNumber}
            className={`absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-white/95 dark:bg-[#151C28]/95 text-[#64748B] dark:text-slate-400 ${
              retryCount >= WATCHDOG_MAX_RETRIES || error
                ? 'pointer-events-auto z-30'
                : 'pointer-events-none'
            }`}
          >
            <div className="w-14 h-1 rounded-full bg-slate-200/80 dark:bg-slate-700/70 mb-1" />
            <span className="text-[11px] font-mono tabular-nums">
              Page {pageNumber}
            </span>
            {retryCount > 0 && retryCount < WATCHDOG_MAX_RETRIES && !error && (
              <span className="text-[10px] text-slate-400">
                Retrying ({retryCount}/{WATCHDOG_MAX_RETRIES})…
              </span>
            )}
            {(retryCount >= WATCHDOG_MAX_RETRIES || error) && (
              <div className="flex flex-col items-center gap-1.5 mt-1 px-3 text-center">
                <span className="text-[11px] text-rose-600 dark:text-rose-400 max-w-[240px]">
                  {error ?? `Page ${pageNumber} took longer than ${WATCHDOG_INITIAL_DELAY_MS / 1000}s to render.`}
                </span>
                <button
                  type="button"
                  onClick={handleManualRetry}
                  className="px-2.5 py-1 rounded-md bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-[11px] font-medium hover:opacity-90 cursor-pointer shadow-sm"
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        )}

        {/* 1b. Behind-Text Image Layer — direct sibling of canvas with NO z-index so mix-blend-mode blends directly with PDF text */}
        {!hideAnnotations && pageBehindImages.length > 0 && (
          <div
            aria-hidden="true"
            data-behind-text-image-layer="true"
            className="absolute inset-0 pointer-events-none overflow-hidden"
            style={{
              mixBlendMode: readingFilter === 'dark' ? 'screen' : 'multiply',
            }}
          >
            {pageBehindImages.map((ann) => {
              const fmt = normalizeImageFormat(ann.imageFormat);
              const cssFilter = buildImageCssFilter(fmt);
              const frame = getImageFrameStyles(fmt);
              const shiftPx =
                getCumulativeShiftAtY(pageReflowShifts, ann.y, ann.id) * size.h;
              const left = ann.x * size.w;
              const top = ann.y * size.h + shiftPx;
              const w = ann.w * size.w;
              const h = ann.h * size.h;
              const rotDeg = ann.imageFormat?.rotation ?? ann.rotation ?? 0;
              const tf: string[] = [];
              if (Math.abs(rotDeg) > 0.2) tf.push(`rotate(${rotDeg}deg)`);
              if (fmt.flipH) tf.push('scaleX(-1)');
              if (fmt.flipV) tf.push('scaleY(-1)');
              const crop = fmt.crop;
              const hasCrop =
                crop &&
                (crop.x > 0.002 ||
                  crop.y > 0.002 ||
                  crop.w < 0.998 ||
                  crop.h < 0.998);
              const clipPath =
                fmt.framePreset === 'circle-crop'
                  ? 'circle(50% at 50% 50%)'
                  : hasCrop && crop
                    ? `inset(${(crop.y * 100).toFixed(2)}% ${((1 - crop.x - crop.w) * 100).toFixed(2)}% ${((1 - crop.y - crop.h) * 100).toFixed(2)}% ${(crop.x * 100).toFixed(2)}%)`
                    : undefined;
              return (
                <div
                  key={ann.id}
                  style={{
                    position: 'absolute',
                    left,
                    top,
                    width: w,
                    height: h,
                    border: frame.border,
                    borderRadius: frame.borderRadius,
                    boxShadow: frame.boxShadow,
                    padding: frame.padding,
                    background: frame.backgroundColor,
                    opacity: Math.min(0.88, Math.max(0.15, fmt.opacity)),
                    transformOrigin: 'center center',
                    transform: tf.length > 0 ? tf.join(' ') : undefined,
                    overflow: 'hidden',
                  }}
                >
                  <img
                    src={ann.imageDataUrl}
                    alt=""
                    draggable={false}
                    style={{
                      filter: cssFilter === 'none' ? undefined : cssFilter,
                      clipPath,
                    }}
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* 2. Notebook Marker Highlight Layer — direct sibling of canvas with NO z-index on real PDFs */}
        {!pageTemplateInstance && !hideAnnotations && pageHighlights.length > 0 && (
          <svg
            width={size.w}
            height={displayPageHeight}
            viewBox={`0 0 ${size.w} ${displayPageHeight}`}
            className="absolute inset-0 pointer-events-none overflow-visible"
            style={{
              mixBlendMode: readingFilter === 'dark' ? 'screen' : 'multiply',
            }}
          >
            {pageHighlights.map((ann) => {
              const quads = getProjectedQuadsForAnnotation(
                ann,
                viewport,
                size.w,
                size.h
              );
              const hlShiftPx =
                getCumulativeShiftAtY(pageReflowShifts, ann.y, ann.id) * size.h;
              return (
                <g
                  key={ann.id}
                  transform={hlShiftPx ? `translate(0, ${hlShiftPx})` : undefined}
                >
                  {quads.map((q, idx) => (
                    <path
                      key={idx}
                      d={buildSoftQuadSvgPath(q.points, 3.2)}
                      fill={ann.color}
                      fillOpacity={
                        typeof ann.opacity === 'number'
                          ? Math.max(0.2, Math.min(0.85, ann.opacity))
                          : readingFilter === 'dark'
                            ? 0.44
                            : 0.62
                      }
                    />
                  ))}
                </g>
              );
            })}
          </svg>
        )}

        {/* 2b. Live Touch Hold-to-Highlight Preview (no popup, silent commit on release) */}
        {holdHighlightPreview && isTextMarkupTool && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              mixBlendMode: readingFilter === 'dark' ? 'screen' : 'multiply',
            }}
          >
            {holdHighlightPreview.lineRects.map((rect, idx) => {
              const previewColor =
                activeTool === 'highlight'
                  ? activeColor || DEFAULT_MARKER_HEX
                  : activeColor;
              return (
                <div
                  key={idx}
                  className="absolute rounded-[3px]"
                  style={{
                    left: `${rect.x * size.w}px`,
                    top:
                      activeTool === 'underline'
                        ? `${(rect.y + rect.h) * size.h - 2}px`
                        : activeTool === 'strikethrough'
                          ? `${(rect.y + rect.h * 0.5) * size.h - 1}px`
                          : `${rect.y * size.h}px`,
                    width: `${rect.w * size.w}px`,
                    height:
                      activeTool === 'highlight'
                        ? `${rect.h * size.h}px`
                        : '2.5px',
                    backgroundColor: previewColor,
                    opacity:
                      activeTool === 'highlight'
                        ? readingFilter === 'dark'
                          ? 0.48
                          : 0.65
                        : 0.9,
                  }}
                />
              );
            })}
          </div>
        )}

        {/* 3. Selectable Text Layer */}
        <div
          ref={textLayerRef}
          className="ff-text-layer"
          data-selection-mode={selectionMode}
          data-markup-tool={isTextMarkupTool ? activeTool : undefined}
          style={{
            touchAction: holdHighlightPreview ? 'none' : undefined,
            transformOrigin: '0 0',
            transform:
              renderedTextScale &&
              renderedTextScale > 0 &&
              Math.abs(scale / renderedTextScale - 1) > 0.002
                ? `scale(${(scale / renderedTextScale).toFixed(5)})`
                : undefined,
            ['--ff-highlight-selection-bg' as string]: hexToSelectionRgba(
              activeColor || DEFAULT_MARKER_HEX,
              0.45
            ),
          }}
          onPointerDown={handleCustomLayerPointerDown}
          onPointerMove={handleCustomLayerPointerMove}
          onPointerUp={handleCustomLayerPointerUp}
          onPointerCancel={handleCustomLayerPointerUp}
        />
      </div>

      {/* 3b. Custom App Selection Overlay & Draggable Handles (Selection mode: App menu only) */}
      {selectionMode === 'app' && customSelection && activeTool === 'select' && (
        <CustomSelectionOverlay
          selection={customSelection}
          pageWidth={size.w}
          pageHeight={size.h}
          containerRef={wrapperRef}
          highlightColor={isTextMarkupTool ? activeColor : undefined}
          onDragHandle={handleCustomHandleDrag}
        />
      )}

      {/* 4. Interactive Annotation Layer (underlines, strikes, shapes, notes, cover & retype, recolor popover) */}
      <AnnotationLayer
        pageNumber={pageNumber}
        width={size.w}
        height={size.h}
        viewport={viewport}
        scale={scale}
        readingFilter={readingFilter}
        annotations={annotations}
        hideAnnotations={hideAnnotations}
        activeTool={activeTool}
        activeColor={activeColor}
        strokeWidth={strokeWidth}
        fontSize={fontSize}
        activeStamp={activeStamp}
        pendingImageDataUrl={pendingImageDataUrl}
        pendingImageAspect={pendingImageAspect}
        selectedMarkupId={selectedMarkupId}
        onSelectMarkup={setSelectedMarkupId}
        onAddAnnotation={onAddAnnotation}
        onUpdateAnnotation={onUpdateAnnotation}
        onDeleteAnnotation={onDeleteAnnotation}
        onDeleteAnnotations={onDeleteAnnotations}
        onConsumePendingPlacement={onConsumePendingPlacement}
        groupedLines={groupedLines}
        sampleBackgroundColor={sampleBackgroundColor}
        selectedTextAnnotationId={selectedTextAnnotationId}
        onSelectTextAnnotation={onSelectTextAnnotation}
        textEditFormat={textEditFormat}
        formatPainterStyle={formatPainterStyle}
        onApplyFormatPainter={onApplyFormatPainter}
        onJumpToPage={onJumpToPage}
        stickyStartCollapsed={stickyStartCollapsed}
        stickyShowConnectors={stickyShowConnectors}
        stickyAllowShadowTilt={stickyAllowShadowTilt}
        highlightedChangeId={highlightedChangeId}
        onRecordTextEditHistory={onRecordTextEditHistory}
        experimentalOriginalPushDown={experimentalOriginalPushDown}
        pageReflowShifts={pageReflowShifts}
        onPageReflowShiftsChange={onPageReflowShiftsChange}
        hideInk={hideInk}
        selectedImageId={selectedImageId}
        onSelectImageAnnotation={onSelectImageAnnotation}
        onEditChartAnnotation={onEditChartAnnotation}
        onEditDiagramAnnotation={onEditDiagramAnnotation}
        onCreateChartFromTable={onCreateChartFromTable}
        onCreateDiagramFromTable={onCreateDiagramFromTable}
        onSendHighlightToNote={onAddSelectionToNotes}
        allowFreehandTextMarkup={Boolean(pageTemplateInstance)}
        highlightOpacity={highlightOpacity}
        palmRejection={stylusSettings?.palmRejection ?? true}
        fingerDraws={stylusSettings?.fingerDraws ?? false}
        onNotify={onNotify}
      />

      {/* 4b. Tablet Stylus Doodle Ink Layer (Pointer Events, pressure, palm rejection, lasso, shape snap) */}
      {stylusSettings && onCommitStylusStrokes && (
        <StylusInkLayer
          pageNumber={pageNumber}
          surface="pdf"
          width={size.w}
          height={displayPageHeight}
          active={stylusActive}
          hidden={hideAnnotations || hideInk}
          isDarkSurface={readingFilter === 'dark'}
          performanceMode={performanceMode}
          settings={stylusSettings}
          strokes={
            totalReflowExpansionNorm > 0
              ? stylusStrokes.map((st) => ({
                  ...st,
                  points: st.points.map((pt) => {
                    const sNorm = getCumulativeShiftAtY(pageReflowShifts, pt.y);
                    return {
                      ...pt,
                      y: Math.max(
                        0,
                        Math.min(1, (pt.y + sNorm) / (1 + totalReflowExpansionNorm))
                      ),
                    };
                  }),
                }))
              : stylusStrokes
          }
          layoutRevision={`${scale}-${size.w}x${displayPageHeight}`}
          onCommitPageStrokes={handleCommitStylusPage}
          onPreviewPageStrokes={
            onPreviewStylusStrokes ? handlePreviewStylusPage : undefined
          }
          onAutoActivateStylus={onAutoActivateStylus}
          onPenDetected={onPenDetected}
          onHint={handleStylusHint}
          onLassoOcrRequest={handleLassoOcrRequest}
          annotations={annotations.filter(
            (a) => a.pageNumber === pageNumber && !a.deleted && !a.locked
          )}
          onDeleteAnnotations={
            onDeleteAnnotations ??
            ((ids) => {
              ids.forEach((id) => onDeleteAnnotation(id));
            })
          }
          showConvertedInk={handwritingSettings?.keepOriginalInkVisible ?? false}
          autoConvertEnabled={Boolean(
            handwritingSettings?.enabled &&
              handwritingSettings?.mode === 'auto'
          )}
          autoConvertAllowWeak={true}
          autoConvertPauseMs={handwritingSettings?.autoPauseMs ?? 1100}
          inkDisplayMode={handwritingSettings?.displayMode ?? 'raw'}
          ruledLineHeightPx={ruledLineHeightPx}
          handwritingLanguage={handwritingSettings?.language ?? 'eng'}
          handwritingCaseMode={handwritingSettings?.caseMode ?? 'preserve'}
          quietInkMarkers={quietInkMarkers}
          onQuietMarkerAction={onQuietMarkerAction}
          onInkSizeHint={onInkSizeHint}
          onConvertStrokesToText={
            onConvertStrokesToText
              ? (payload) => {
                  onConvertStrokesToText({
                    ...payload,
                    surfaceWidth: size.w,
                    surfaceHeight: displayPageHeight,
                    onAddTextBox: (text, normRect, fontSizePx, meta) => {
                      const newId = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                      const chosenFont = (defaultWritingFont ?? 'kalam') as import('../types/document').TextEditFontFamily;
                      const typoCandidates: Array<{
                        fontFamily?: string;
                        fontSize?: number;
                        color?: string;
                        lineHeight?: number;
                        y?: number;
                      }> = [];
                      for (const a of annotations) {
                        if (a.pageNumber === pageNumber && (a.tool === 'text' || a.tool === 'textEdit')) {
                          typoCandidates.push({
                            fontFamily: a.fontFamily,
                            fontSize: a.fontSize,
                            color: a.color,
                            lineHeight: a.lineHeight,
                            y: a.y,
                          });
                        }
                      }
                      if (typoCandidates.length === 0 && groupedLines.length > 0 && size.h > 0) {
                        for (const gl of groupedLines) {
                          typoCandidates.push({
                            fontFamily: gl.fontFamily,
                            fontSize: gl.fontSize,
                            color: gl.color,
                            lineHeight: 1.25,
                            y: gl.normBox.y,
                          });
                        }
                      }
                      const matched = matchPageTypography({
                        normY: normRect.y,
                        suggestedFontSizePx: fontSizePx / Math.max(0.45, scale),
                        fallbackFontFamily: chosenFont,
                        fallbackColor: readingFilter === 'dark' ? '#E8EDF5' : '#141B29',
                        ruledLineHeightPx,
                        surfaceHeight: displayPageHeight,
                        candidates: typoCandidates,
                      });
                      onAddAnnotation({
                        id: newId,
                        pageNumber,
                        tool: 'text',
                        x: normRect.x,
                        y: matched.snappedY,
                        w: Math.max(0.14, Math.min(0.92, normRect.w)),
                        h: Math.max(0.04, Math.min(0.55, normRect.h)),
                        text,
                        fontFamily: matched.fontFamily as import('../types/document').TextEditFontFamily,
                        fontSize: matched.fontSize,
                        color: matched.color,
                        lineHeight: matched.lineHeight,
                        highlightBgColor: 'transparent',
                        coverBgColor: '#FFFFFF',
                        strokeWidth: 1,
                        handwritingWords: meta?.handwritingWords,
                        sourceConversionId: meta?.sourceConversionId,
                        createdAt: Date.now(),
                      });
                      onSelectTextAnnotation?.(newId);
                    },
                    onMarkConverted: (conversionId, strokeIds) => {
                      const idSet = new Set(strokeIds);
                      handleCommitStylusPage(
                        stylusStrokesRef.current.map((s) =>
                          idSet.has(s.id)
                            ? {...s, hiddenByConversionId: conversionId}
                            : s
                        )
                      );
                    },
                  });
                }
              : undefined
          }
        />
      )}

      {/* 4b-tpl. Shared Writable TemplatePage Overlay for Template & Notebook Pages (Original View) */}
      {/* Kept at z-[4] — strictly BELOW AnnotationLayer (z-10) so tables, text boxes, stickies, images & shapes are always editable! */}
      {pageTemplateInstance && !hideAnnotations && size.w > 0 && displayPageHeight > 0 && (
        <div
          data-pdf-template-overlay="true"
          className="absolute inset-0 z-[4]"
          style={{
            width: size.w,
            height: displayPageHeight,
            pointerEvents: 'none',
          }}
        >
          <TemplatePage
            instance={pageTemplateInstance}
            def={getWritableTemplateDefinition(
              pageTemplateInstance.templateId,
              customTemplates
            )}
            theme={notebookTheme ?? DEFAULT_NOTEBOOK_THEME}
            stylusSettings={stylusSettings ?? DEFAULT_STYLUS_SETTINGS}
            width={size.w}
            height={displayPageHeight}
            readOnly={readOnlyOriginal}
            spellCheck={templateSpellcheck}
            defaultWritingFont={defaultWritingFont}
            overlayOnPdf={true}
            performanceMode={performanceMode}
            drawMode={stylusActive}
            disableTextInteraction={activeTool !== 'select' || stylusActive}
            showMiniToolbar={false}
            onDismissOverlay={
              onDismissTemplateOverlay && pageTemplateInstance.placement !== 'page'
                ? () => {
                    void onDismissTemplateOverlay(pageTemplateInstance);
                  }
                : undefined
            }
            onRemoveTemplate={
              onRemoveTemplateInstance && !readOnlyOriginal
                ? () => {
                    void onRemoveTemplateInstance(pageTemplateInstance);
                  }
                : undefined
            }
            onChange={(next) => {
              void onSaveTemplateInstance?.(next);
            }}
          />
        </div>
      )}

      {/* 4b-hl. Multiply-blend Highlight Layer ABOVE TemplatePage (z-[8]) so marker highlights visibly tint typed template text */}
      {pageTemplateInstance && !hideAnnotations && pageHighlights.length > 0 && (
        <svg
          data-template-highlight-layer="true"
          width={size.w}
          height={displayPageHeight}
          viewBox={`0 0 ${size.w} ${displayPageHeight}`}
          className="absolute inset-0 z-[8] pointer-events-none overflow-visible"
          style={{
            mixBlendMode: readingFilter === 'dark' ? 'screen' : 'multiply',
          }}
        >
          {pageHighlights.map((ann) => {
            const quads = getProjectedQuadsForAnnotation(
              ann,
              viewport,
              size.w,
              size.h
            );
            const hlShiftPx =
              getCumulativeShiftAtY(pageReflowShifts, ann.y, ann.id) * size.h;
            return (
              <g
                key={ann.id}
                transform={hlShiftPx ? `translate(0, ${hlShiftPx})` : undefined}
              >
                {quads.map((q, idx) => (
                  <path
                    key={idx}
                    d={buildSoftQuadSvgPath(q.points, 3.2)}
                    fill={ann.color}
                    fillOpacity={
                      typeof ann.opacity === 'number'
                        ? Math.max(0.2, Math.min(0.85, ann.opacity))
                        : readingFilter === 'dark'
                          ? 0.44
                          : 0.58
                    }
                  />
                ))}
              </g>
            );
          })}
        </svg>
      )}

      {/* 4c. Image Occlusion Masks Layer (Draw & Quiz diagram labels offline) */}
      {occlusionMode !== 'off' &&
        onAddOcclusionMask &&
        onUpdateOcclusionMask &&
        onDeleteOcclusionMask &&
        onGradeOcclusionMask && (
          <ImageOcclusionLayer
            pageNumber={pageNumber}
            width={size.w}
            height={size.h}
            mode={occlusionMode}
            activeColor={occlusionColor}
            masks={occlusionMasks}
            reviews={studyReviews}
            onAddMask={onAddOcclusionMask}
            onUpdateMask={onUpdateOcclusionMask}
            onDeleteMask={onDeleteOcclusionMask}
            onGradeMask={onGradeOcclusionMask}
          />
        )}

      {/* 4d. Scanned-Page Region Snipping Overlay (drag to crop crisp PNG diagram) */}
      {snipModeActive && onCaptureSnip && (
        <RegionSnipOverlay
          pageNumber={pageNumber}
          width={size.w}
          height={size.h}
          active={snipModeActive}
          canvasRef={canvasRef}
          onCaptureSnip={onCaptureSnip}
        />
      )}

      {/* 5. Scanned Page Notice when text-markup tool is active on an image-only page */}
      {isTextMarkupTool && hasTextLayer === false && (
        <div
          onMouseUp={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[92%] rounded-xl border border-amber-400/80 bg-amber-50/95 dark:bg-[#161E2E]/95 px-3 py-2 shadow-sm flex flex-wrap items-center justify-center gap-2 text-xs text-amber-950 dark:text-amber-200 ${
            ocrHintPulse ? 'ring-2 ring-[#D93025]' : ''
          }`}
        >
          <ScanText className="w-4 h-4 text-[#D93025] shrink-0" />
          <span className="font-medium">
            Scanned page with no selectable text — OCR is needed to highlight words.
          </span>
          <div className="flex items-center gap-1.5">
            {onGoToOcr && (
              <button
                type="button"
                onClick={onGoToOcr}
                className="rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
              >
                Run Offline OCR
              </button>
            )}
            {onSelectTool && (
              <button
                type="button"
                onClick={() => onSelectTool('area')}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/80 bg-white dark:bg-[#141B29] px-2 py-1 text-[11px] font-medium text-[#141B29] dark:text-slate-100 hover:border-[#D93025] cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3 h-3" />
                <span>Area Box</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 6. Compact Glassmorphic Text Selection Pop-up */}
      {pendingSelection && activeTool === 'select' && selectionMode !== 'browser' && (
        <TextSelectionPopup
          anchor={pendingSelection.anchor}
          readingFilter={readingFilter}
          selectedText={pendingSelection.text}
          estimatedFontSizePt={pendingSelection.estimatedFontSizePt}
          defaultHighlightColor={activeColor}
          selectionMode={selectionMode}
          inputKind={pendingSelection.inputKind}
          platform={detectPlatform()}
          onRequestReposition={handleRepositionPopup}
          onHighlight={(colorHex) => {
            createTextMarkupFromSelection(
              pendingSelection,
              'highlight',
              colorHex
            );
            clearBrowserSelection();
            setCustomSelection(null);
            setPendingSelection(null);
          }}
          onUnderline={() => {
            createTextMarkupFromSelection(
              pendingSelection,
              'underline',
              '#16A34A'
            );
            clearBrowserSelection();
            setCustomSelection(null);
            setPendingSelection(null);
          }}
          onStrikethrough={() => {
            createTextMarkupFromSelection(
              pendingSelection,
              'strikethrough',
              '#D93025'
            );
            clearBrowserSelection();
            setCustomSelection(null);
            setPendingSelection(null);
          }}
          onComment={(commentText, colorHex) => {
            createTextMarkupFromSelection(
              pendingSelection,
              'highlight',
              colorHex,
              commentText
            );
            clearBrowserSelection();
            setCustomSelection(null);
            setPendingSelection(null);
          }}
          onCopy={() => {
            const textToCopy = pendingSelection.text;
            if (navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(textToCopy).then(
                () => onNotify?.('success', 'Copied selected text'),
                () => onNotify?.('info', 'Could not access clipboard')
              );
            } else {
              onNotify?.('info', 'Clipboard unavailable in this browser');
            }
            clearBrowserSelection();
            setCustomSelection(null);
            setPendingSelection(null);
          }}
          onEditText={({text, isBold, isItalic: editItalic, fontSize: editSize, fontFamily: editFont, color}) => {
            const bounds = computeNormalizedBounds(
              pendingSelection.lineRects,
              size.w,
              size.h
            );
            const normRects = pendingSelection.lineRects.map((r) => ({
              x: r.x / Math.max(1, size.w),
              y: r.y / Math.max(1, size.h),
              w: r.w / Math.max(1, size.w),
              h: r.h / Math.max(1, size.h),
            }));
            const firstRect = pendingSelection.lineRects[0] ?? {
              x: bounds.x * size.w,
              y: bounds.y * size.h,
              w: bounds.w * size.w,
              h: bounds.h * size.h,
            };
            const sampledBg = sampleBackgroundColor(firstRect);
            const matchedLines = groupedLines.filter(
              (ln) =>
                ln.normBox.y + ln.normBox.h >= bounds.y - 0.01 &&
                ln.normBox.y <= bounds.y + bounds.h + 0.01 &&
                ln.normBox.x <= bounds.x + bounds.w + 0.02 &&
                ln.normBox.x + ln.normBox.w >= bounds.x - 0.02
            );
            const matchedLine = matchedLines[0];
            const newId = makeId();
            onAddAnnotation({
              id: newId,
              pageNumber,
              tool: 'textEdit',
              x: bounds.x,
              y: bounds.y,
              w: bounds.w,
              h: bounds.h,
              rects: normRects,
              pdfQuads: pendingSelection.pdfQuads,
              selectedText: pendingSelection.text,
              originalLineId: matchedLine?.id,
              originalLineIds:
                matchedLines.length > 0
                  ? matchedLines.map((ln) => ln.id)
                  : undefined,
              originalText: pendingSelection.text,
              text,
              fontFamily: editFont ?? matchedLine?.fontFamily ?? textEditFormat?.fontFamily ?? 'sans',
              isBold,
              isItalic: editItalic ?? matchedLine?.isItalic ?? false,
              fontSize: editSize,
              color,
              textAlign: matchedLine?.textAlign ?? 'left',
              lineHeight: 1.28,
              rotation: matchedLine?.rotation ?? 0,
              coverBgColor: sampledBg,
              strokeWidth: 1,
              createdAt: Date.now(),
            });
            onSelectTextAnnotation?.(newId);
            onRecordTextEditHistory?.({
              action: 'edit',
              pageNumber,
              annotationId: newId,
              beforeText: pendingSelection.text,
              afterText: text,
            });
            clearBrowserSelection();
            setCustomSelection(null);
            setPendingSelection(null);
            onNotify?.(
              'info',
              'Applied visual text edit',
              'Visual overlay — not secure redaction. Use Protect → Permanent Redact for sensitive removal.'
            );
          }}
          onAddToNotes={
            onAddSelectionToNotes
              ? () => {
                  onAddSelectionToNotes(pendingSelection.text, pageNumber);
                  clearBrowserSelection();
                  setCustomSelection(null);
                  setPendingSelection(null);
                }
              : undefined
          }
          onMakeQuestion={
            onMakeSelectionQuestion
              ? () => {
                  onMakeSelectionQuestion(pendingSelection.text, pageNumber);
                  clearBrowserSelection();
                  setCustomSelection(null);
                  setPendingSelection(null);
                }
              : undefined
          }
          onReadAloud={
            onReadAloudText
              ? () => {
                  onReadAloudText(pendingSelection.text);
                  clearBrowserSelection();
                  setCustomSelection(null);
                  setPendingSelection(null);
                }
              : undefined
          }
          onDefineWord={
            showMeaningInSelectionPopup && onDefineWordText
              ? () => {
                  const host = wrapperRef.current;
                  const anchorRect =
                    extractSelectionViewportAnchor() ??
                    (host
                      ? (() => {
                          const hr = host.getBoundingClientRect();
                          return {
                            left: hr.left + Math.max(0, pendingSelection.anchor.x - 40),
                            top: hr.top + pendingSelection.anchor.topY,
                            right: hr.left + Math.min(hr.width, pendingSelection.anchor.x + 40),
                            bottom: hr.top + pendingSelection.anchor.bottomY,
                          };
                        })()
                      : undefined);
                  onDefineWordText(pendingSelection.text, anchorRect ?? undefined);
                  clearBrowserSelection();
                  setCustomSelection(null);
                  setPendingSelection(null);
                }
              : undefined
          }
          onClose={() => {
            clearBrowserSelection();
            setCustomSelection(null);
            setPendingSelection(null);
          }}
        />
      )}

      {/* Pinned Washi Tape, Stickers & Sticky Flags from Step 10 Note Power */}
      {pagePlacements.length > 0 && (
        <div
          data-page-decor-strip="true"
          className="pointer-events-none absolute top-1.5 left-2 z-20 flex items-center gap-1 flex-wrap max-w-[65%]"
        >
          {pagePlacements.map((pl) => {
            if (pl.kind === 'washi') {
              const wt = WASHI_TAPES.find((w) => w.id === pl.itemId);
              if (!wt) return null;
              return (
                <span
                  key={pl.id}
                  style={{background: wt.bgCss, borderColor: wt.borderColor}}
                  className="h-4 px-2 rounded-xs border text-[9px] font-semibold text-[#141B29] opacity-90 shadow-xs"
                >
                  {pl.label || wt.label}
                </span>
              );
            }
            if (pl.kind === 'flag') {
              const fl = STICKY_FLAG_MEANINGS.find((f) => f.id === pl.itemId);
              if (!fl) return null;
              return (
                <span
                  key={pl.id}
                  style={{backgroundColor: fl.color}}
                  className="h-4 px-1.5 rounded-r-full text-[9px] font-semibold text-white shadow-xs"
                >
                  {fl.label}
                </span>
              );
            }
            const st = NOTEBOOK_STICKERS.find((s) => s.id === pl.itemId);
            if (!st) return null;
            return (
              <span
                key={pl.id}
                style={{color: st.color}}
                className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white/90 border border-black/10 text-xs shadow-xs"
                title={st.label}
              >
                {st.symbol}
              </span>
            );
          })}
        </div>
      )}

      {/* 4c. Interactive Studio Ribbon & Movable Decorations (kept on outer frame when framed) */}
      {!hasStudioFrame &&
        (notebookTheme?.studio || (studioDecorations && studioDecorations.length > 0)) && (
          <NotebookPaperDecorLayer
            studio={notebookTheme?.studio}
            pageNumber={pageNumber}
            decorations={studioDecorations ?? []}
            drawMode={stylusActive}
            onUpdateDecoration={(id, patch) => onUpdateStudioDecoration?.(id, patch)}
            onDeleteDecoration={(id) => onDeleteStudioDecoration?.(id)}
            onPatchRibbon={onPatchStudioRibbon}
          />
        )}

      {/* Notebook-style Draggable Coloured Page-Edge Bookmark Ribbon Tab */}
      {!hasStudioFrame && pageBookmark && (
        <DraggablePageBookmarkTab
          bookmarkId={pageBookmark.id}
          title={pageBookmark.title}
          color={pageBookmark.color}
          tooltip={`${pageBookmark.title} (${pageBookmark.category})${pageBookmark.note ? ` — ${pageBookmark.note}` : ''}`}
          topOffsetClass="-top-1"
          onClick={() => onClickBookmarkRibbon?.()}
        />
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/95 p-6 text-center text-sm text-[#DC2626]">
          {error}
        </div>
      )}
    </div>
  );

  if (!hasStudioFrame || !studioFrameMetrics || !studioCfg || !notebookTheme) {
    return pageContentNode;
  }

  return (
    <div
      data-pdf-studio-frame={pageNumber}
      className={`relative rounded-[2px] shrink-0 overflow-visible ${sheetRingClass}`}
      style={{
        width: size.w + studioFrameMetrics.frameLeft + studioFrameMetrics.frameRight,
        height:
          displayPageHeight +
          studioFrameMetrics.frameTop +
          studioFrameMetrics.frameBottom,
        paddingTop: studioFrameMetrics.frameTop,
        paddingRight: studioFrameMetrics.frameRight,
        paddingBottom: studioFrameMetrics.frameBottom,
        paddingLeft: studioFrameMetrics.frameLeft,
        backgroundColor: frameBgColor,
        contain: 'layout style',
        ...(studioOuterEdgeStyle ?? {}),
      }}
    >
      {/* Binding coils, spine cover, grain & decorative frame sit cleanly OUTSIDE the PDF page bitmap */}
      <NotebookBindingOverlay
        bindingStyle={notebookTheme.bindingStyle}
        legacySpineStyle={notebookTheme.spineStyle}
        paperGrain={notebookTheme.paperGrain}
        paperGrainOpacity={notebookTheme.paperGrainOpacity}
        isDark={readingFilter === 'dark'}
        studio={studioCfg}
      />
      <NotebookPaperDecorBackdrop
        studio={studioCfg}
        bindingClearance={studioFrameMetrics.bindingClearance}
      />

      {pageContentNode}

      {/* Interactive ribbon & movable stationery decorations span the full physical sheet edge */}
      {(studioCfg || (studioDecorations && studioDecorations.length > 0)) && (
        <NotebookPaperDecorLayer
          studio={studioCfg}
          pageNumber={pageNumber}
          decorations={studioDecorations ?? []}
          drawMode={stylusActive}
          onUpdateDecoration={(id, patch) => onUpdateStudioDecoration?.(id, patch)}
          onDeleteDecoration={(id) => onDeleteStudioDecoration?.(id)}
          onPatchRibbon={onPatchStudioRibbon}
        />
      )}

      {pageBookmark && (
        <DraggablePageBookmarkTab
          bookmarkId={pageBookmark.id}
          title={pageBookmark.title}
          color={pageBookmark.color}
          tooltip={`${pageBookmark.title} (${pageBookmark.category})${pageBookmark.note ? ` — ${pageBookmark.note}` : ''}`}
          topOffsetClass="top-0"
          onClick={() => onClickBookmarkRibbon?.()}
        />
      )}
    </div>
  );
};

export const PdfPageCanvas = React.memo(PdfPageCanvasInner);

