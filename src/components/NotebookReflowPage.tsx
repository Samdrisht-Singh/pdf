import {StickyNoteCard} from './StickyNoteCard';
import {NotebookBindingOverlay} from './NotebookBindingOverlay';
import {
  DraggablePageBookmarkTab,
  NotebookPaperDecorBackdrop,
  NotebookPaperDecorLayer,
} from './NotebookPaperDecorLayer';
import {
  PAGE_SIZE_PRESETS,
  buildPaperEdgeClipPath,
  getPaperFilterCss,
} from '../engines/notebookStudioEngine';
import {
  NOTEBOOK_STICKERS,
  STICKY_FLAG_MEANINGS,
  WASHI_TAPES,
  type DoodleBorderStyle,
  type PageStickerPlacement,
} from '../engines/notePowerEngine';
import {splitWordForBionic} from '../engines/readingAidsEngine';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GripHorizontal,
  Image as ImageIcon,
  MessageSquare,
  MessageSquarePlus,
  Pencil,
  Plus,
  RotateCcw,
  ScanText,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type {PDFDocumentProxy, PageViewport} from 'pdfjs-dist';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  computeNotebookPageMetrics,
  computeNotebookTypography,
  computeScaledFigureBox,
  extractPdfPageReflow,
  mapSelectionTextToPdfQuads,
  resolveHeadingDisplayColor,
  segmentTextWithAnnotations,
  type ReflowBlock,
  type ReflowInlineRun,
  type ReflowPageData,
} from '../engines/pdfReflowEngine';
import {
  DEFAULT_MARKER_HEX,
  MARKER_PRESETS,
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
import {formatRegisterHeaderFooter} from '../engines/registerDesignerEngine';
import {
  getWritableTemplateDefinition,
  type TemplateDefinition,
  type TemplatePageInstance,
} from '../engines/templatesEngine';
import {DEFAULT_STYLUS_SETTINGS} from '../utils/stylusStorage';
import {TemplatePage} from './TemplatePage';
import type {
  AnnotationTool,
  HandwritingLanguage,
  HandwritingSettings,
  HandwritingWordResult,
  NotebookBookmark,
  NotebookCustomTheme,
  NotebookDocState,
  NotebookFontFamily,
  NotebookImageAlign,
  NotebookImageLayout,
  NotebookImageSize,
  NotebookInkStroke,
  NotebookPaperStyle,
  NotebookStickyNote,
  PdfAnnotation,
  QuietInkMarker,
  ReadingFilter,
  SelectionMode,
  StampKind,
  StylusSettings,
  StylusStroke,
} from '../types/document';
import type {BlockRect} from '../engines/stylusInkEngine';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
  STICKY_NOTE_COLORS,
  getThemeLineAlignment,
  getWritingStyleForTemplate,
  hexToRgba,
  isHexDark,
  notebookFontFamilyCss,
} from '../utils/notebookTheme';
import {
  getDeterministicWordJitter,
  isHandwritingFont,
  resolveEffectiveInkColor,
  splitWordsPreservingWhitespace,
} from '../engines/handwritingFontsEngine';
import {EditableTableBlock} from './EditableTableBlock';
import {CustomSelectionOverlay} from './CustomSelectionOverlay';
import {PdfPageCanvas} from './PdfPageCanvas';
import {matchPageTypography} from '../engines/handwritingRecognitionEngine';
import {StylusInkLayer} from './StylusInkLayer';
import {
  TextSelectionPopup,
  type TextSelectionPopupAnchor,
} from './TextSelectionPopup';
import {renderChartToSvg} from '../engines/chartEngine';
import {renderDiagramToSvg} from '../engines/diagramEngine';
import {
  buildImageCssFilter,
  getImageFrameStyles,
  normalizeImageFormat,
} from '../engines/imageFormatEngine';
import {detectAndParsePastedTable} from '../engines/tablePasteEngine';
import type {
  ChartData,
  DiagramData,
  NotebookStudioConfig,
  StructuredTableData,
  StudioDecorationItem,
} from '../types/document';
import {NoteBlockEditor} from './NoteBlockEditor';
import {MathInlineText} from './MathRichText';
import {containsMathExpression} from '../engines/mathRenderEngine';
import {
  extractSelectionViewportAnchor,
  extractWordAtPoint,
} from '../engines/dictionaryEngine';

export type NotebookDrawMode = 'none' | 'pen' | 'eraser';

interface NotebookReflowPageProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  /** User's shared baseline grid unit (20..32px, default 24) */
  notebookLineHeight: number;
  notebookPaper: NotebookPaperStyle;
  /** Full custom notebook theme (paper, colours, layout, spine, font) */
  notebookTheme?: NotebookCustomTheme;
  /** Per-document notebook note-making & layout state */
  docState?: NotebookDocState;
  /** Repeated running header/footer signatures detected across the document */
  repeatedChromeSignatures?: Set<string>;
  /** Freehand notebook pen / eraser overlay mode */
  notebookDrawMode?: NotebookDrawMode;
  notebookPenColor?: string;
  notebookPenWidth?: number;
  onPatchDocState?: (updater: (prev: NotebookDocState) => NotebookDocState) => void;
  onReflowDataReady?: (pageNumber: number, data: ReflowPageData) => void;
  /** Pre-cached reflow data to avoid loading flash when scrolling back to visited pages */
  cachedReflowData?: ReflowPageData;
  /** Reserved placeholder height while loading first time */
  expectedHeight?: number;
  /** Reports measured sheet height for accurate continuous virtualisation */
  onMeasuredHeight?: (pageNumber: number, heightPx: number) => void;
  /** Zoom multiplier derived from reader effectiveScale (1.0 = Fit Width) */
  zoomFactor: number;
  /** Optional reading-width cap (px) matching continuousLayout so sheet width never diverges */
  readingWidthCapPx?: number;
  /** Original scale passed to PdfPageCanvas when showing fallback original page */
  pdfScale: number;
  containerWidth: number;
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
  onConsumePendingPlacement?: () => void;
  onGoToOcr?: () => void;
  onSelectTool?: (tool: AnnotationTool) => void;
  onAddSelectionToNotes: (selectedText: string, pageNumber: number) => void;
  onMakeSelectionQuestion: (selectedText: string, pageNumber: number) => void;
  stylusActive?: boolean;
  stylusSettings?: StylusSettings;
  stylusStrokes?: StylusStroke[];
  pdfStylusStrokes?: StylusStroke[];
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
  onAutoActivateStylus?: () => void;
  handwritingSettings?: HandwritingSettings;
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
        handwritingWords?: HandwritingWordResult[];
        sourceConversionId?: string;
        baselineY?: number;
      }
    ) => void;
    onMarkConverted: (conversionId: string, strokeIds: string[]) => void;
  }) => void;
  readOnlyOriginal?: boolean;
  performanceMode?: boolean;
  selectionMode?: SelectionMode;
  highlightedChangeId?: string | null;
  pageBookmark?: NotebookBookmark | null;
  onClickBookmarkRibbon?: () => void;
  onReadAloudText?: (text: string) => void;
  onDefineWordText?: (
    text: string,
    avoidRect?: {left: number; top: number; right: number; bottom: number}
  ) => void;
  openDictionaryOnDoubleClick?: boolean;
  showMeaningInSelectionPopup?: boolean;
  bionicReading?: boolean;
  preReadMode?: boolean;
  doodleBorder?: DoodleBorderStyle;
  pagePlacements?: PageStickerPlacement[];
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
  hideInk?: boolean;
  onCreateChartFromTable?: (chart: ChartData, pageNumber: number) => void;
  onCreateDiagramFromTable?: (diagram: DiagramData, pageNumber: number) => void;
  onEditNotebookChart?: (pageNumber: number, chart: ChartData) => void;
  onEditNotebookDiagram?: (pageNumber: number, diagram: DiagramData) => void;
  numPages?: number;
  onJumpToPage?: (pageNumber: number) => void;
  onNotify?: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
  pageTemplateInstance?: TemplatePageInstance | null;
  customTemplates?: TemplateDefinition[];
  templateSpellcheck?: boolean;
  defaultWritingFont?: NotebookFontFamily;
  onSaveTemplateInstance?: (inst: TemplatePageInstance) => Promise<void> | void;
  onRemoveTemplateInstance?: (inst: TemplatePageInstance) => Promise<void> | void;
  studioDecorations?: StudioDecorationItem[];
  onUpdateStudioDecoration?: (id: string, patch: Partial<StudioDecorationItem>) => void;
  onDeleteStudioDecoration?: (id: string) => void;
  onPatchStudioRibbon?: (patch: Partial<NotebookStudioConfig['ribbon']>) => void;
}

interface PendingReflowSelection {
  text: string;
  anchor: TextSelectionPopupAnchor;
  inputKind: SelectionInputKind;
}

interface StyledTextChunk {
  text: string;
  bold: boolean;
  italic: boolean;
  annotation: PdfAnnotation | null;
}

/**
 * Merges PDF inline bold/italic runs with synced highlight/underline/strikethrough
 * ranges so inline bold words remain bold inside highlighted passages.
 */
function mergeRunsWithAnnotations(
  text: string,
  runs: ReflowInlineRun[] | undefined,
  markups: PdfAnnotation[]
): StyledTextChunk[] {
  const segs = segmentTextWithAnnotations(text, markups);
  if (!runs || runs.length === 0) {
    return segs.map((s) => ({
      text: s.text,
      bold: false,
      italic: false,
      annotation: s.annotation ?? null,
    }));
  }

  // Build character-level style map from runs
  const runSpans: {start: number; end: number; bold: boolean; italic: boolean}[] =
    [];
  let cursor = 0;
  for (const r of runs) {
    const len = r.text.length;
    if (len > 0) {
      runSpans.push({
        start: cursor,
        end: cursor + len,
        bold: Boolean(r.bold),
        italic: Boolean(r.italic),
      });
      cursor += len;
    }
  }
  // If runs length does not match text cleanly (e.g. whitespace normalized), fall back safely
  if (cursor !== text.length) {
    if (markups.length === 0) {
      return runs.map((r) => ({
        text: r.text,
        bold: Boolean(r.bold),
        italic: Boolean(r.italic),
        annotation: null,
      }));
    }
    return segs.map((s) => ({
      text: s.text,
      bold: false,
      italic: false,
      annotation: s.annotation ?? null,
    }));
  }

  const out: StyledTextChunk[] = [];
  let pos = 0;
  for (const seg of segs) {
    const segStart = pos;
    const segEnd = pos + seg.text.length;
    const ann = seg.annotation ?? null;
    pos = segEnd;

    let sub = segStart;
    for (const rs of runSpans) {
      if (rs.end <= sub) continue;
      if (rs.start >= segEnd) break;
      const a = Math.max(sub, rs.start);
      const b = Math.min(segEnd, rs.end);
      if (a > sub) {
        out.push({
          text: text.slice(sub, a),
          bold: false,
          italic: false,
          annotation: ann,
        });
      }
      if (b > a) {
        out.push({
          text: text.slice(a, b),
          bold: rs.bold,
          italic: rs.italic,
          annotation: ann,
        });
      }
      sub = b;
    }
    if (sub < segEnd) {
      out.push({
        text: text.slice(sub, segEnd),
        bold: false,
        italic: false,
        annotation: ann,
      });
    }
  }
  return out;
}

const NotebookReflowPageInner: React.FC<NotebookReflowPageProps> = ({
  pdfDoc,
  pageNumber,
  notebookLineHeight,
  notebookPaper,
  notebookTheme,
  docState = EMPTY_NOTEBOOK_DOC_STATE,
  repeatedChromeSignatures,
  notebookDrawMode = 'none',
  notebookPenColor = '#1d4ed8',
  notebookPenWidth = 2.2,
  onPatchDocState,
  onReflowDataReady,
  cachedReflowData,
  expectedHeight,
  onMeasuredHeight,
  zoomFactor,
  readingWidthCapPx,
  pdfScale,
  containerWidth,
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
  onConsumePendingPlacement,
  onGoToOcr,
  onSelectTool,
  onAddSelectionToNotes,
  onMakeSelectionQuestion,
  stylusActive = false,
  stylusSettings,
  stylusStrokes = [],
  pdfStylusStrokes = [],
  onCommitStylusStrokes,
  onPreviewStylusStrokes,
  onAutoActivateStylus,
  handwritingSettings,
  quietInkMarkers = [],
  onQuietMarkerAction,
  onInkSizeHint,
  onConvertStrokesToText,
  readOnlyOriginal = false,
  performanceMode = false,
  selectionMode = 'auto',
  highlightedChangeId = null,
  pageBookmark = null,
  onClickBookmarkRibbon,
  onReadAloudText,
  onDefineWordText,
  openDictionaryOnDoubleClick = false,
  showMeaningInSelectionPopup = true,
  bionicReading = false,
  preReadMode = false,
  doodleBorder = 'none',
  pagePlacements = [],
  onRecordTextEditHistory,
  hideInk = false,
  onCreateChartFromTable,
  onCreateDiagramFromTable,
  onEditNotebookChart,
  onEditNotebookDiagram,
  numPages,
  onJumpToPage,
  onNotify,
  pageTemplateInstance = null,
  customTemplates = [],
  templateSpellcheck = false,
  defaultWritingFont,
  onSaveTemplateInstance,
  onRemoveTemplateInstance,
  studioDecorations,
  onUpdateStudioDecoration,
  onDeleteStudioDecoration,
  onPatchStudioRibbon,
}) => {
  // === ALL HOOKS STRICTLY AT TOP (ABOVE ANY CONDITIONAL RETURN) ===
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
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
  const onDimensionsRef = useRef(onDimensions);
  onDimensionsRef.current = onDimensions;
  const onReflowDataReadyRef = useRef(onReflowDataReady);
  onReflowDataReadyRef.current = onReflowDataReady;
  const onMeasuredHeightRef = useRef(onMeasuredHeight);
  onMeasuredHeightRef.current = onMeasuredHeight;

  const [reflowData, setReflowData] = useState<ReflowPageData | null>(
    () => cachedReflowData ?? null
  );
  const [viewportScale1, setViewportScale1] = useState<PageViewport | null>(null);
  const [loading, setLoading] = useState(!cachedReflowData);
  const [forceReflow, setForceReflow] = useState(false);
  const [pendingSelection, setPendingSelection] =
    useState<PendingReflowSelection | null>(null);
  const [activeMarkup, setActiveMarkup] = useState<{
    ann: PdfAnnotation;
    x: number;
    y: number;
  } | null>(null);
  const [editingMarginBlockId, setEditingMarginBlockId] = useState<string | null>(
    null
  );
  const [marginDraft, setMarginDraft] = useState('');
  const [liveStroke, setLiveStroke] = useState<{x: number; y: number}[] | null>(
    null
  );
  const drawingRef = useRef(false);
  const erasingRef = useRef(false);
  const draggingStickyRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [docIsDark, setDocIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false
  );
  const [slashTriggerCount, setSlashTriggerCount] = useState(0);
  const [onDemandBlocksActive, setOnDemandBlocksActive] = useState(false);

  useEffect(() => {
    setOnDemandBlocksActive(false);
    setSlashTriggerCount(0);
  }, [pageNumber]);

  // Track last extracted (pdfDoc, pageNumber) so chrome-signature updates never flash loading skeleton
  const extractedKeyRef = useRef<string | null>(
    cachedReflowData ? `cached-${pageNumber}` : null
  );

  // Merge legacy props + full custom theme + remembered per-template writing style
  const effectiveTheme: NotebookCustomTheme = useMemo(() => {
    const base: NotebookCustomTheme = notebookTheme
      ? notebookTheme
      : {
          ...DEFAULT_NOTEBOOK_THEME,
          paperStyle: notebookPaper,
          lineHeight: notebookLineHeight,
        };
    const tplKey = base.paperStyle === 'cornell' ? 'cornell' : 'notebook';
    const ws = getWritingStyleForTemplate(base, tplKey, defaultWritingFont);
    return {
      ...base,
      fontFamily: ws.fontFamily,
      fontSizeRatio: ws.fontSizeRatio,
      inkStyleId: ws.inkStyleId,
      inkColor: ws.inkColor,
      inkTexture: ws.inkTexture,
      pencilGrain: ws.pencilGrain,
      baselineWobble: ws.baselineWobble,
    };
  }, [notebookTheme, notebookPaper, notebookLineHeight, defaultWritingFont]);

  useEffect(() => {
    if (
      typeof document === 'undefined' ||
      typeof MutationObserver === 'undefined'
    ) {
      return;
    }
    const root = document.documentElement;
    const sync = () => setDocIsDark(root.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, {attributes: true, attributeFilter: ['class']});
    return () => obs.disconnect();
  }, []);

  // Report rendered sheet height & internal sheet size with one unified ResizeObserver
  useEffect(() => {
    const el = sheetRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastReportedH = 0;
    const syncDims = () => {
      const rect = el.getBoundingClientRect();
      const rw = Math.round(Math.max(rect.width, el.offsetWidth));
      const rh = Math.ceil(Math.max(el.offsetHeight, el.scrollHeight, rect.height));
      if (rw > 20 && rh > 20) {
        setSheetSize((prev) =>
          Math.abs(prev.w - rw) < 2 && Math.abs(prev.h - rh) < 2 ? prev : {w: rw, h: rh}
        );
      }
      if (rh > 40 && Math.abs(rh - lastReportedH) >= 2) {
        lastReportedH = rh;
        onMeasuredHeightRef.current?.(pageNumber, rh);
      }
    };
    syncDims();
    const obs = new ResizeObserver(() => {
      syncDims();
    });
    obs.observe(el);
    if (contentRef.current) {
      obs.observe(contentRef.current);
    }
    return () => obs.disconnect();
  }, [pageNumber, loading, zoomFactor]);

  const isTextMarkupTool =
    activeTool === 'highlight' ||
    activeTool === 'underline' ||
    activeTool === 'strikethrough';

  const cachedReflowDataRef = useRef(cachedReflowData);
  cachedReflowDataRef.current = cachedReflowData;
  const extractedDocRef = useRef<PDFDocumentProxy | null>(null);
  const extractedChromeRef = useRef<Set<string> | undefined>(undefined);

  // Extract PDF text + images + hidden chrome for this page offline.
  // Isolated from callback identities (onDimensions / onReflowDataReady) and cachedReflowData
  // so caching results in parent never triggers a re-extraction loop.
  useEffect(() => {
    if (
      extractedDocRef.current === pdfDoc &&
      extractedKeyRef.current === `${pdfDoc.numPages}-${pageNumber}` &&
      extractedChromeRef.current === repeatedChromeSignatures
    ) {
      return;
    }

    let cancelled = false;
    const pageIdentity = `${pdfDoc.numPages}-${pageNumber}`;
    const existingCached = cachedReflowDataRef.current;
    const isNewPage = extractedKeyRef.current !== pageIdentity;
    if (isNewPage && !existingCached) {
      setLoading(true);
      setForceReflow(false);
    }
    setPendingSelection((prev) => (prev === null ? prev : null));
    setActiveMarkup((prev) => (prev === null ? prev : null));

    async function loadReflow() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const vp1 = page.getViewport({scale: 1});
        onDimensionsRef.current?.(pageNumber, vp1.width, vp1.height);
        setViewportScale1(vp1);

        // Reuse already-cached reflow data on remount if chrome signatures haven't changed
        if (
          existingCached &&
          existingCached.pageNumber === pageNumber &&
          (!repeatedChromeSignatures || repeatedChromeSignatures.size === 0)
        ) {
          extractedDocRef.current = pdfDoc;
          extractedChromeRef.current = repeatedChromeSignatures;
          extractedKeyRef.current = pageIdentity;
          setReflowData(existingCached);
          setLoading(false);
          return;
        }

        const data = await extractPdfPageReflow(page, pageNumber, {
          renderImages: true,
          repeatedChromeSignatures,
        });
        if (cancelled) return;
        extractedDocRef.current = pdfDoc;
        extractedChromeRef.current = repeatedChromeSignatures;
        extractedKeyRef.current = pageIdentity;
        setReflowData(data);
        onReflowDataReadyRef.current?.(pageNumber, data);
      } catch {
        if (!cancelled) {
          const fallback: ReflowPageData = {
            pageNumber,
            pageWidth: 595,
            pageHeight: 842,
            reflowable: false,
            reasonCode: 'scanned',
            reason:
              'Could not extract reflowable text on this page — showing original PDF page.',
            blocks: [],
            hiddenChrome: [],
            spans: [],
            flattenedText: '',
            imageCount: 0,
            charCount: 0,
          };
          extractedDocRef.current = pdfDoc;
          extractedChromeRef.current = repeatedChromeSignatures;
          extractedKeyRef.current = pageIdentity;
          setReflowData(fallback);
          onReflowDataReadyRef.current?.(pageNumber, fallback);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadReflow();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, repeatedChromeSignatures]);

  // Clear open popovers when line height, zoom, or tool changes
  useEffect(() => {
    setPendingSelection(null);
    setActiveMarkup(null);
  }, [effectiveTheme.lineHeight, zoomFactor, activeTool]);

  const effectivePageWidthCap =
    typeof readingWidthCapPx === 'number' && Number.isFinite(readingWidthCapPx)
      ? Math.min(effectiveTheme.pageWidth, readingWidthCapPx)
      : effectiveTheme.pageWidth;

  const metrics = useMemo(
    () =>
      computeNotebookPageMetrics(
        effectiveTheme.lineHeight,
        zoomFactor,
        containerWidth,
        {
          pageWidthPx: effectivePageWidthCap,
          sideMarginUnits: effectiveTheme.sideMarginUnits,
          marginLineUnits: effectiveTheme.marginLineUnits,
          showMarginLine: effectiveTheme.showMarginLine,
          fontSizeRatio: effectiveTheme.fontSizeRatio,
        }
      ),
    [
      effectiveTheme.lineHeight,
      effectivePageWidthCap,
      effectiveTheme.sideMarginUnits,
      effectiveTheme.marginLineUnits,
      effectiveTheme.showMarginLine,
      effectiveTheme.fontSizeRatio,
      zoomFactor,
      containerWidth,
    ]
  );

  const notebookAlignPx = getThemeLineAlignment(effectiveTheme, 'notebook');
  const typo = useMemo(
    () =>
      computeNotebookTypography(
        metrics.unitPx,
        effectiveTheme.fontSizeRatio,
        effectiveTheme.fontFamily,
        {lineAlignmentPx: notebookAlignPx}
      ),
    [
      metrics.unitPx,
      effectiveTheme.fontSizeRatio,
      effectiveTheme.fontFamily,
      notebookAlignPx,
    ]
  );

  const pageMarkups = useMemo(
    () =>
      hideAnnotations
        ? []
        : annotations.filter(
            (a) =>
              a.pageNumber === pageNumber &&
              (a.tool === 'highlight' ||
                a.tool === 'underline' ||
                a.tool === 'strikethrough')
          ),
    [annotations, hideAnnotations, pageNumber]
  );

  const pageStickies = useMemo(
    () =>
      docState.stickyNotes.filter(
        (s) => s.pageNumber === pageNumber || Boolean(s.pinnedEveryPage)
      ),
    [docState.stickyNotes, pageNumber]
  );

  const pageStrokes = useMemo(
    () => docState.inkStrokes.filter((s) => s.pageNumber === pageNumber),
    [docState.inkStrokes, pageNumber]
  );

  const collapsedSet = useMemo(
    () => new Set(docState.collapsedHeadings),
    [docState.collapsedHeadings]
  );

  // Compute visible blocks respecting collapsed headings (H1/H2/H3)
  const visibleBlocksWithMeta = useMemo(() => {
    const blocks = reflowData?.blocks ?? [];
    const result: {
      block: ReflowBlock;
      origIdx: number;
      collapsedCount: number;
    }[] = [];

    let i = 0;
    while (i < blocks.length) {
      const b = blocks[i];
      if (b.kind === 'heading' && collapsedSet.has(b.id)) {
        // Count and skip subsequent blocks until next heading with level <= b.level
        let skipped = 0;
        let j = i + 1;
        while (j < blocks.length) {
          const next = blocks[j];
          if (next.kind === 'heading' && next.level <= b.level) break;
          skipped++;
          j++;
        }
        result.push({block: b, origIdx: i, collapsedCount: skipped});
        i = j;
      } else {
        result.push({block: b, origIdx: i, collapsedCount: 0});
        i++;
      }
    }
    return result;
  }, [reflowData?.blocks, collapsedSet]);

  const createSyncedMarkup = useCallback(
    (
      selectedText: string,
      tool: 'highlight' | 'underline' | 'strikethrough',
      colorHex: string,
      comment?: string
    ) => {
      const mapped =
        reflowData && viewportScale1
          ? mapSelectionTextToPdfQuads(reflowData, selectedText, viewportScale1)
          : {
              pdfQuads: [],
              rects: [],
              bounds: {x: 0.1, y: 0.1, w: 0.3, h: 0.03},
            };

      onAddAnnotation({
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        pageNumber,
        tool,
        x: mapped.bounds.x,
        y: mapped.bounds.y,
        w: mapped.bounds.w,
        h: mapped.bounds.h,
        rects: mapped.rects.length > 0 ? mapped.rects : undefined,
        pdfQuads: mapped.pdfQuads.length > 0 ? mapped.pdfQuads : undefined,
        selectedText,
        comment: comment?.trim() || undefined,
        color: colorHex,
        strokeWidth: tool === 'highlight' ? 1 : Math.max(1.8, strokeWidth),
        createdAt: Date.now(),
      });
    },
    [onAddAnnotation, pageNumber, reflowData, strokeWidth, viewportScale1]
  );

  const [sheetSize, setSheetSize] = useState<{w: number; h: number}>({
    w: 820,
    h: 1000,
  });

  const handleFallbackCommitPdfStylus = useCallback(
    (pNum: number, next: StylusStroke[]) => {
      onCommitStylusStrokes?.('pdf', pNum, next);
    },
    [onCommitStylusStrokes]
  );

  const handleFallbackPreviewPdfStylus = useCallback(
    (pNum: number, next: StylusStroke[]) => {
      onPreviewStylusStrokes?.('pdf', pNum, next);
    },
    [onPreviewStylusStrokes]
  );

  const handleCommitNotebookStylus = useCallback(
    (next: StylusStroke[]) => {
      onCommitStylusStrokes?.('notebook', pageNumber, next);
    },
    [onCommitStylusStrokes, pageNumber]
  );

  const handlePreviewNotebookStylus = useCallback(
    (next: StylusStroke[]) => {
      onPreviewStylusStrokes?.('notebook', pageNumber, next);
    },
    [onPreviewStylusStrokes, pageNumber]
  );

  const handleNotebookStylusHint = useCallback(
    (msg: string) => {
      onNotify?.('info', msg);
    },
    [onNotify]
  );

  // (sheetSize is kept in sync by the unified ResizeObserver above)

  const getReflowBlockRects = useCallback((): BlockRect[] => {
    const sheet = sheetRef.current;
    if (!sheet) return [];
    const sRect = sheet.getBoundingClientRect();
    if (sRect.width < 10 || sRect.height < 10) return [];
    const nodes = sheet.querySelectorAll<HTMLElement>('[data-reflow-block-id]');
    const out: BlockRect[] = [];
    nodes.forEach((node) => {
      const id = node.dataset.reflowBlockId;
      if (!id) return;
      const r = node.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      out.push({
        id,
        x: r.left - sRect.left,
        y: r.top - sRect.top,
        w: r.width,
        h: r.height,
        textSnippet: (node.textContent ?? '').trim().slice(0, 48) || undefined,
      });
    });
    return out;
  }, []);

  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editingBlockDraft, setEditingBlockDraft] = useState('');
  const editingTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Live normal-flow push-down on every keystroke in Notebook View (no absolute overlays)
  useEffect(() => {
    const ta = editingTextareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.max(24, ta.scrollHeight)}px`;
  }, [editingBlockId, editingBlockDraft, metrics.unitPx, zoomFactor]);

  // === END OF HOOKS ===

  const notebookEditKey = (blockId: string) => `${pageNumber}::${blockId}`;

  const handleInsertBlockTable = (
    blockId: string,
    table: StructuredTableData
  ) => {
    if (!onPatchDocState || readOnlyOriginal) return;
    const key = notebookEditKey(blockId);
    onPatchDocState((prev) => {
      const existing = prev.notebookTables?.[key] ?? [];
      return {
        ...prev,
        notebookTables: {
          ...(prev.notebookTables ?? {}),
          [key]: [...existing, table],
        },
      };
    });
  };

  const handleUpdateBlockTable = (
    blockId: string,
    tableId: string,
    nextTable: StructuredTableData
  ) => {
    if (!onPatchDocState || readOnlyOriginal) return;
    const key = notebookEditKey(blockId);
    onPatchDocState((prev) => {
      const list = prev.notebookTables?.[key] ?? [];
      return {
        ...prev,
        notebookTables: {
          ...(prev.notebookTables ?? {}),
          [key]: list.map((t) => (t.id === tableId ? nextTable : t)),
        },
      };
    });
  };

  const handleDeleteBlockTable = (blockId: string, tableId: string) => {
    if (!onPatchDocState || readOnlyOriginal) return;
    const key = notebookEditKey(blockId);
    onPatchDocState((prev) => {
      const list = (prev.notebookTables?.[key] ?? []).filter(
        (t) => t.id !== tableId
      );
      const nextMap = {...(prev.notebookTables ?? {})};
      if (list.length === 0) delete nextMap[key];
      else nextMap[key] = list;
      return {...prev, notebookTables: nextMap};
    });
  };

  const handleInsertPageTable = (table: StructuredTableData) => {
    if (!onPatchDocState || readOnlyOriginal) return;
    onPatchDocState((prev) => {
      const existing = prev.notebookPageTables?.[pageNumber] ?? [];
      return {
        ...prev,
        notebookPageTables: {
          ...(prev.notebookPageTables ?? {}),
          [pageNumber]: [...existing, table],
        },
      };
    });
  };

  const handleUpdatePageTable = (
    tableId: string,
    nextTable: StructuredTableData
  ) => {
    if (!onPatchDocState || readOnlyOriginal) return;
    onPatchDocState((prev) => {
      const list = prev.notebookPageTables?.[pageNumber] ?? [];
      return {
        ...prev,
        notebookPageTables: {
          ...(prev.notebookPageTables ?? {}),
          [pageNumber]: list.map((t) => (t.id === tableId ? nextTable : t)),
        },
      };
    });
  };

  const handleDeletePageTable = (tableId: string) => {
    if (!onPatchDocState || readOnlyOriginal) return;
    onPatchDocState((prev) => {
      const list = (prev.notebookPageTables?.[pageNumber] ?? []).filter(
        (t) => t.id !== tableId
      );
      const nextMap = {...(prev.notebookPageTables ?? {})};
      if (list.length === 0) delete nextMap[pageNumber];
      else nextMap[pageNumber] = list;
      return {...prev, notebookPageTables: nextMap};
    });
  };

  const tryHandleStructuredTablePaste = (
    e: React.ClipboardEvent,
    targetBlock?: {id: string; originalText: string}
  ): boolean => {
    if (readOnlyOriginal || !onPatchDocState) return false;
    const html = e.clipboardData?.getData('text/html') ?? '';
    const text = e.clipboardData?.getData('text/plain') ?? '';
    const parsed = detectAndParsePastedTable({html, text});
    if (!parsed) return false;

    e.preventDefault();
    e.stopPropagation();

    if (targetBlock) {
      // Keep any non-table surrounding text inside the active block draft
      const extraText = [parsed.beforeText, parsed.afterText]
        .filter(Boolean)
        .join('\n')
        .trim();
      if (extraText) {
        const merged = editingBlockDraft.trim()
          ? `${editingBlockDraft}\n${extraText}`
          : extraText;
        setEditingBlockDraft(merged);
        handleSaveNotebookTextEdit(
          targetBlock.id,
          targetBlock.originalText,
          merged
        );
      } else {
        handleSaveNotebookTextEdit(
          targetBlock.id,
          targetBlock.originalText,
          editingBlockDraft
        );
      }
      handleInsertBlockTable(targetBlock.id, parsed.table);
    } else {
      handleInsertPageTable(parsed.table);
    }

    onNotify?.(
      'success',
      'Structured table pasted',
      `${parsed.table.rows.length}×${parsed.table.rows[0]?.length ?? 0} editable table (${parsed.source.toUpperCase()}) inserted in normal flow`
    );
    return true;
  };

  const getNotebookDisplayText = (blockId: string, original: string): string =>
    docState.notebookTextEdits?.[notebookEditKey(blockId)] ?? original;

  const isBlockEdited = (blockId: string): boolean =>
    Boolean(
      docState.notebookTextEdits &&
        Object.prototype.hasOwnProperty.call(
          docState.notebookTextEdits,
          notebookEditKey(blockId)
        )
    );

  const handleSaveNotebookTextEdit = (
    blockId: string,
    originalText: string,
    nextText: string
  ) => {
    setEditingBlockId(null);
    if (!onPatchDocState || readOnlyOriginal) return;
    const key = notebookEditKey(blockId);
    const prevDisplay = docState.notebookTextEdits?.[key] ?? originalText;
    if (nextText === prevDisplay) return;
    onPatchDocState((prev) => {
      const nextMap = {...(prev.notebookTextEdits ?? {})};
      if (nextText.trim() === originalText.trim()) {
        delete nextMap[key];
      } else {
        nextMap[key] = nextText;
      }
      return {...prev, notebookTextEdits: nextMap};
    });
    onRecordTextEditHistory?.({
      action: 'notebook-edit',
      pageNumber,
      annotationId: key,
      beforeText: prevDisplay,
      afterText: nextText,
    });
  };

  const handleResetNotebookTextEdit = (blockId: string, originalText: string) => {
    if (!onPatchDocState || readOnlyOriginal) return;
    const key = notebookEditKey(blockId);
    const prevDisplay = docState.notebookTextEdits?.[key];
    if (prevDisplay === undefined) return;
    onPatchDocState((prev) => {
      const nextMap = {...(prev.notebookTextEdits ?? {})};
      delete nextMap[key];
      return {...prev, notebookTextEdits: nextMap};
    });
    onRecordTextEditHistory?.({
      action: 'reset-line',
      pageNumber,
      annotationId: key,
      beforeText: prevDisplay,
      afterText: originalText,
    });
  };

  const clearBrowserSelection = () => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
  };

  const handleToggleCollapse = (headingId: string) => {
    if (!onPatchDocState) return;
    onPatchDocState((prev) => {
      const exists = prev.collapsedHeadings.includes(headingId);
      return {
        ...prev,
        collapsedHeadings: exists
          ? prev.collapsedHeadings.filter((id) => id !== headingId)
          : [...prev.collapsedHeadings, headingId],
      };
    });
  };

  const handleSaveMarginNote = (blockId: string, text: string) => {
    if (!onPatchDocState) return;
    const trimmed = text.trim();
    onPatchDocState((prev) => {
      const nextNotes = {...prev.marginNotes};
      if (trimmed) nextNotes[blockId] = trimmed;
      else delete nextNotes[blockId];
      return {...prev, marginNotes: nextNotes};
    });
    setEditingMarginBlockId(null);
    setMarginDraft('');
  };

  const handlePatchImageLayout = (
    blockId: string,
    patch: Partial<NotebookImageLayout>
  ) => {
    if (!onPatchDocState) return;
    onPatchDocState((prev) => {
      const current = prev.imageLayouts[blockId] ?? {
        size: 'medium' as NotebookImageSize,
        align: 'center' as NotebookImageAlign,
      };
      return {
        ...prev,
        imageLayouts: {
          ...prev.imageLayouts,
          [blockId]: {...current, ...patch},
        },
      };
    });
  };

  const handleUpdateSticky = (
    stickyId: string,
    patch: Partial<NotebookStickyNote>
  ) => {
    if (!onPatchDocState) return;
    onPatchDocState((prev) => ({
      ...prev,
      stickyNotes: prev.stickyNotes.map((s) =>
        s.id === stickyId ? {...s, ...patch} : s
      ),
    }));
  };

  const handleDeleteSticky = (stickyId: string) => {
    if (!onPatchDocState) return;
    onPatchDocState((prev) => ({
      ...prev,
      stickyNotes: prev.stickyNotes.filter((s) => s.id !== stickyId),
    }));
  };

  // Freehand Pen & Eraser handlers in normalized sheet coords (0..1)
  const getNormalizedPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return {x, y};
  };

  const eraseAtPoint = (pt: {x: number; y: number}) => {
    if (!onPatchDocState) return;
    const hitRadius = 0.028;
    const hitIds = new Set<string>();
    for (const s of pageStrokes) {
      for (const p of s.points) {
        if (Math.hypot(p.x - pt.x, p.y - pt.y) <= hitRadius) {
          hitIds.add(s.id);
          break;
        }
      }
    }
    if (hitIds.size > 0) {
      onPatchDocState((prev) => ({
        ...prev,
        inkStrokes: prev.inkStrokes.filter((s) => !hitIds.has(s.id)),
      }));
    }
  };

  const handleInkPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (notebookDrawMode === 'none') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    if (notebookDrawMode === 'pen') {
      drawingRef.current = true;
      setLiveStroke([pt]);
    } else if (notebookDrawMode === 'eraser') {
      erasingRef.current = true;
      eraseAtPoint(pt);
    }
  };

  const handleInkPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (notebookDrawMode === 'pen' && drawingRef.current) {
      const pt = getNormalizedPoint(e);
      setLiveStroke((prev) => {
        if (!prev) return [pt];
        const last = prev[prev.length - 1];
        if (last && Math.hypot(last.x - pt.x, last.y - pt.y) < 0.002) {
          return prev;
        }
        return [...prev, pt];
      });
    } else if (notebookDrawMode === 'eraser' && erasingRef.current) {
      eraseAtPoint(getNormalizedPoint(e));
    }
  };

  const handleInkPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawingRef.current) {
      drawingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (liveStroke && liveStroke.length >= 2 && onPatchDocState) {
        const stroke: NotebookInkStroke = {
          id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber,
          color: notebookPenColor,
          width: notebookPenWidth,
          points: liveStroke,
        };
        onPatchDocState((prev) => ({
          ...prev,
          inkStrokes: [...prev.inkStrokes, stroke],
        }));
      }
      setLiveStroke(null);
    }
    if (erasingRef.current) {
      erasingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const computeSheetVisibleBounds = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return undefined;
    const sheetRect = sheet.getBoundingClientRect();
    const scrollParent = sheet.closest('[data-pdf-viewport]') as HTMLElement | null;
    const vpRect = scrollParent
      ? scrollParent.getBoundingClientRect()
      : {
          left: 0,
          top: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
        };
    return {
      left: Math.max(0, vpRect.left - sheetRect.left),
      top: Math.max(0, vpRect.top - sheetRect.top),
      right: Math.min(sheetRect.width, vpRect.right - sheetRect.left),
      bottom: Math.min(sheetRect.height, vpRect.bottom - sheetRect.top),
    };
  }, []);

  const extractNativeNotebookSelection =
    useCallback((): PendingReflowSelection | null => {
      const sheet = sheetRef.current;
      const content = contentRef.current;
      if (!sheet || !content) return null;

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

      const text = sel.toString().replace(/\s+/g, ' ').trim();
      if (!text) return null;

      const range = sel.getRangeAt(0);
      if (!content.contains(range.commonAncestorContainer)) return null;

      const sheetRect = sheet.getBoundingClientRect();
      const rects = range.getClientRects();
      if (rects.length === 0) return null;

      const first = rects[0];
      const last = rects[rects.length - 1];
      const inputKind = classifySelectionInput(
        lastPointerTypeRef.current,
        isCoarsePointerDevice()
      );

      return {
        text,
        inputKind,
        anchor: {
          x: first.left - sheetRect.left + first.width / 2,
          topY: first.top - sheetRect.top,
          bottomY: last.bottom - sheetRect.top,
          pageWidth: sheetRect.width,
          pageHeight: sheetRect.height,
          visibleBounds: computeSheetVisibleBounds(),
        },
      };
    }, [computeSheetVisibleBounds]);

  const collectNotebookSelectableBoxes = useCallback((): CustomSelectableBox[] => {
    const sheet = sheetRef.current;
    const content = contentRef.current;
    if (!sheet || !content) return [];
    const sheetRect = sheet.getBoundingClientRect();
    return extractWordBoxesFromContainer(content, sheetRect);
  }, []);

  const applyCustomNotebookSelection = useCallback(
    (
      sel: CustomSelectionResult | null,
      inputKind: SelectionInputKind,
      commitMarkup = false
    ) => {
      const sheet = sheetRef.current;
      if (!sel || !sheet) {
        setCustomSelection(null);
        setPendingSelection(null);
        return;
      }
      if (commitMarkup && isTextMarkupTool) {
        const color =
          activeTool === 'highlight'
            ? activeColor || DEFAULT_MARKER_HEX
            : activeColor;
        createSyncedMarkup(sel.text, activeTool, color);
        setCustomSelection(null);
        setPendingSelection(null);
        return;
      }
      const sheetRect = sheet.getBoundingClientRect();
      setActiveMarkup(null);
      setCustomSelection(sel);
      setPendingSelection({
        text: sel.text,
        inputKind,
        anchor: {
          x: sel.anchor.x,
          topY: sel.anchor.topY,
          bottomY: sel.anchor.bottomY,
          pageWidth: sheetRect.width,
          pageHeight: sheetRect.height,
          visibleBounds: computeSheetVisibleBounds(),
        },
      });
    },
    [
      activeColor,
      activeTool,
      computeSheetVisibleBounds,
      createSyncedMarkup,
      isTextMarkupTool,
    ]
  );

  // Clear custom selection when mode or tool changes
  useEffect(() => {
    if (
      selectionMode !== 'app' ||
      notebookDrawMode !== 'none' ||
      (activeTool !== 'select' && !isTextMarkupTool)
    ) {
      setCustomSelection(null);
    }
    if (selectionMode === 'browser' && activeTool === 'select') {
      setPendingSelection(null);
    }
  }, [activeTool, isTextMarkupTool, notebookDrawMode, selectionMode]);

  // Live native handle-drag tracking in Notebook view via `selectionchange`
  useEffect(() => {
    if (
      selectionMode !== 'auto' ||
      activeTool !== 'select' ||
      notebookDrawMode !== 'none' ||
      stylusActive
    ) {
      return;
    }
    let rafId = 0;
    const onSelectionChange = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const extracted = extractNativeNotebookSelection();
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
  }, [
    activeTool,
    extractNativeNotebookSelection,
    notebookDrawMode,
    selectionMode,
    stylusActive,
  ]);

  const handleRepositionPopup = useCallback(() => {
    if (selectionMode === 'app') {
      const visibleBounds = computeSheetVisibleBounds();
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
    const extracted = extractNativeNotebookSelection();
    if (extracted) {
      setPendingSelection(extracted);
    } else {
      setPendingSelection(null);
    }
  }, [computeSheetVisibleBounds, extractNativeNotebookSelection, selectionMode]);

  // Cancel any in-flight touch hold-to-highlight when switching tools or unmounting
  useEffect(() => {
    if (!isTextMarkupTool || notebookDrawMode !== 'none' || stylusActive) {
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
  }, [isTextMarkupTool, notebookDrawMode, stylusActive]);

  // Prevent browser scroll from hijacking the drag ONLY after the 320ms hold-to-highlight locks
  useEffect(() => {
    const contentEl = contentRef.current;
    if (!contentEl || !isTextMarkupTool || notebookDrawMode !== 'none' || stylusActive) {
      return;
    }
    const onTouchMove = (ev: TouchEvent) => {
      if (holdDragRef.current?.activated) {
        ev.preventDefault();
      }
    };
    contentEl.addEventListener('touchmove', onTouchMove, {passive: false});
    return () => {
      contentEl.removeEventListener('touchmove', onTouchMove);
    };
  }, [isTextMarkupTool, notebookDrawMode, stylusActive, reflowData]);

  const handleCustomContentPointerDown = (
    e: React.PointerEvent<HTMLElement>
  ) => {
    if (notebookDrawMode !== 'none' || stylusActive) {
      return;
    }
    if (sheetRef.current?.closest('[data-laser-active="true"]')) {
      return;
    }
    if (
      e.target instanceof Element &&
      e.target.closest('textarea, input, button, [contenteditable="true"]')
    ) {
      return;
    }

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
      const sheet = sheetRef.current;
      if (!sheet) return;
      const boxes = collectNotebookSelectableBoxes();
      customBoxesRef.current = boxes;
      if (boxes.length === 0) return;

      const sheetRect = sheet.getBoundingClientRect();
      const startX = e.clientX - sheetRect.left;
      const startY = e.clientY - sheetRect.top;
      const hitIdx = findHitBoxIndex(boxes, startX, startY, 18);
      if (hitIdx < 0) return;

      if (holdDragRef.current?.timer !== null && holdDragRef.current?.timer !== undefined) {
        window.clearTimeout(holdDragRef.current.timer);
      }

      const pointerId = e.pointerId;
      const targetEl = e.currentTarget;
      const timer = window.setTimeout(() => {
        const activeHold = holdDragRef.current;
        if (!activeHold || activeHold.pointerId !== pointerId) return;
        activeHold.activated = true;
        activeHold.timer = null;
        try {
          targetEl.setPointerCapture(pointerId);
        } catch {
          // ignore
        }
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(12);
          }
        } catch {
          // ignore
        }
        const curSheet = sheetRef.current;
        if (!curSheet) return;
        const curRect = curSheet.getBoundingClientRect();
        const initial = buildCustomSelectionFromIndices(
          customBoxesRef.current,
          activeHold.lockedStartIdx,
          activeHold.lockedStartIdx,
          curRect.width,
          curRect.height
        );
        if (initial) {
          holdHighlightPreviewRef.current = initial;
          setHoldHighlightPreview(initial);
          setPendingSelection(null);
          setActiveMarkup(null);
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

    // 1b. Stylus immediate drag-to-highlight on coarse tablets when CSS suppresses native selection for markup tools
    if (
      e.pointerType === 'pen' &&
      isTextMarkupTool &&
      isCoarsePointerDevice() &&
      selectionMode !== 'app'
    ) {
      const sheet = sheetRef.current;
      if (!sheet) return;
      const boxes = collectNotebookSelectableBoxes();
      customBoxesRef.current = boxes;
      if (boxes.length === 0) return;
      const sheetRect = sheet.getBoundingClientRect();
      const startX = e.clientX - sheetRect.left;
      const startY = e.clientY - sheetRect.top;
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
        sheetRect.width,
        sheetRect.height
      );
      if (initial) {
        holdHighlightPreviewRef.current = initial;
        setHoldHighlightPreview(initial);
      }
      return;
    }

    if (selectionMode !== 'app') {
      return;
    }
    if (activeTool !== 'select' && !isTextMarkupTool) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    const boxes = collectNotebookSelectableBoxes();
    customBoxesRef.current = boxes;
    if (boxes.length === 0) return;

    const sheetRect = sheet.getBoundingClientRect();
    const startX = e.clientX - sheetRect.left;
    const startY = e.clientY - sheetRect.top;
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
          sheetRect.width,
          sheetRect.height
        );
        if (initial) {
          applyCustomNotebookSelection(initial, 'touch', false);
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

  const handleCustomContentPointerMove = (
    e: React.PointerEvent<HTMLElement>
  ) => {
    const activeHold = holdDragRef.current;
    if (activeHold && activeHold.pointerId === e.pointerId) {
      const sheet = sheetRef.current;
      if (!sheet) return;
      const sheetRect = sheet.getBoundingClientRect();
      const curX = e.clientX - sheetRect.left;
      const curY = e.clientY - sheetRect.top;
      const dist = Math.hypot(curX - activeHold.startX, curY - activeHold.startY);

      if (!activeHold.activated) {
        if (dist > HOLD_CANCEL_MOVE_PX) {
          if (activeHold.timer !== null) window.clearTimeout(activeHold.timer);
          holdDragRef.current = null;
        }
        return;
      }

      e.preventDefault();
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
        sheetRect.width,
        sheetRect.height
      );
      if (sel) {
        holdHighlightPreviewRef.current = sel;
        setHoldHighlightPreview(sel);
      }
      return;
    }

    const drag = customDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || selectionMode !== 'app') {
      return;
    }
    const sheet = sheetRef.current;
    if (!sheet) return;
    const sheetRect = sheet.getBoundingClientRect();
    const curX = e.clientX - sheetRect.left;
    const curY = e.clientY - sheetRect.top;
    const dx = curX - drag.startX;
    const dy = curY - drag.startY;
    const dist = Math.hypot(dx, dy);

    if (!drag.selecting) {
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
      sheetRect.width,
      sheetRect.height
    );
    if (sel) {
      const inputKind = classifySelectionInput(
        drag.pointerType,
        isCoarsePointerDevice()
      );
      applyCustomNotebookSelection(sel, inputKind, false);
    }
  };

  const handleCustomContentPointerUp = (
    e: React.PointerEvent<HTMLElement>
  ) => {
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
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      if (wasActivated && e.type !== 'pointercancel' && isTextMarkupTool) {
        const sheet = sheetRef.current;
        let finalSel = latestPreview;
        if (activeHold.hasDraggedAfterLock && sheet) {
          const sheetRect = sheet.getBoundingClientRect();
          const endX = e.clientX - sheetRect.left;
          const endY = e.clientY - sheetRect.top;
          const endIdx = findNearestBoxIndex(customBoxesRef.current, endX, endY);
          if (endIdx >= 0) {
            finalSel =
              buildCustomSelectionFromIndices(
                customBoxesRef.current,
                activeHold.lockedStartIdx,
                endIdx,
                sheetRect.width,
                sheetRect.height
              ) ?? latestPreview;
          }
        }
        if (finalSel) {
          justHandledHoldHighlightAtRef.current = Date.now();
          const color =
            activeTool === 'highlight'
              ? activeColor || DEFAULT_MARKER_HEX
              : activeColor;
          createSyncedMarkup(finalSel.text, activeTool, color);
          clearBrowserSelection();
          setCustomSelection(null);
          setPendingSelection(null);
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
    const sheet = sheetRef.current;
    customDragRef.current = null;

    if (!wasSelecting || !sheet) return;
    const sheetRect = sheet.getBoundingClientRect();
    const endX = e.clientX - sheetRect.left;
    const endY = e.clientY - sheetRect.top;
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
      sheetRect.width,
      sheetRect.height
    );
    if (sel) {
      const inputKind = classifySelectionInput(
        drag.pointerType,
        isCoarsePointerDevice()
      );
      applyCustomNotebookSelection(sel, inputKind, isTextMarkupTool);
    }
  };

  const handleCustomNotebookHandleDrag = useCallback(
    (handle: 'start' | 'end', localX: number, localY: number) => {
      const sheet = sheetRef.current;
      if (!customSelection || !sheet) return;
      const sheetRect = sheet.getBoundingClientRect();
      const boxes =
        customBoxesRef.current.length > 0
          ? customBoxesRef.current
          : collectNotebookSelectableBoxes();
      customBoxesRef.current = boxes;
      const next = updateCustomSelectionHandle(
        boxes,
        customSelection.startIdx,
        customSelection.endIdx,
        handle,
        localX,
        localY,
        sheetRect.width,
        sheetRect.height
      );
      if (next) {
        const inputKind = classifySelectionInput(
          lastPointerTypeRef.current,
          isCoarsePointerDevice()
        );
        applyCustomNotebookSelection(next, inputKind, false);
      }
    },
    [
      applyCustomNotebookSelection,
      collectNotebookSelectableBoxes,
      customSelection,
    ]
  );

  const handleSelectionEnd = () => {
    if (notebookDrawMode !== 'none' || selectionMode === 'app') return;
    if (sheetRef.current?.closest('[data-laser-active="true"]')) return;
    if (Date.now() - justHandledHoldHighlightAtRef.current < 260) return;
    const extracted = extractNativeNotebookSelection();
    if (!extracted) {
      setPendingSelection(null);
      return;
    }

    if (isTextMarkupTool) {
      const color =
        activeTool === 'highlight'
          ? activeColor || DEFAULT_MARKER_HEX
          : activeColor;
      createSyncedMarkup(extracted.text, activeTool, color);
      clearBrowserSelection();
      setPendingSelection(null);
      return;
    }

    if (selectionMode === 'browser') {
      setPendingSelection(null);
      return;
    }

    setActiveMarkup(null);
    setPendingSelection(extracted);
  };

  // Render text with inline bold/italic runs + optional Bionic bolding + Pre-read dimming + synced highlights + search marks
  const renderRichText = (
    text: string,
    runs?: ReflowInlineRun[],
    isHeadingContext: boolean = false
  ) => {
    const chunks = mergeRunsWithAnnotations(text, runs, pageMarkups);
    const qLower = searchQuery.trim().toLowerCase();

    const hasPaperEffects = Boolean(
      effectiveTheme.baselineWobble ||
        effectiveTheme.inkTexture ||
        effectiveTheme.pencilGrain
    );
    let globalWordIdx = 0;
    const renderWobblyWords = (raw: string, keyPrefix: string): React.ReactNode => {
      if (!hasPaperEffects || !raw) return raw;
      const tokens = splitWordsPreservingWhitespace(raw);
      return tokens.map((tok, ti) => {
        if (tok.isWhitespace) return tok.value;
        const wIdx = globalWordIdx++;
        const jitter = getDeterministicWordJitter(
          `nb-p${pageNumber}-${text.slice(0, 24)}`,
          wIdx,
          {
            baselineWobble: effectiveTheme.baselineWobble,
            inkTexture: effectiveTheme.inkTexture,
            pencilGrain: effectiveTheme.pencilGrain,
            scale: zoomFactor,
          }
        );
        const hasTx = jitter.dyPx !== 0 || jitter.rotateDeg !== 0;
        return (
          <span
            key={`${keyPrefix}-w-${ti}`}
            className={hasTx ? 'ff-wobble-word' : undefined}
            style={{
              transform: hasTx
                ? `translateY(${jitter.dyPx}px) rotate(${jitter.rotateDeg}deg)`
                : undefined,
              opacity: jitter.opacityFactor < 1 ? jitter.opacityFactor : undefined,
            }}
          >
            {tok.value}
          </span>
        );
      });
    };

    const renderBionicWords = (raw: string, keyPrefix: string) => {
      if (!bionicReading || isHeadingContext) {
        return renderWobblyWords(raw, keyPrefix);
      }
      const tokens = raw.split(/(\s+)/);
      return tokens.map((tok, ti) => {
        if (!tok || /^\s+$/.test(tok)) return tok;
        const {bold, rest} = splitWordForBionic(tok);
        const wIdx = globalWordIdx++;
        const jitter = hasPaperEffects
          ? getDeterministicWordJitter(
              `nb-p${pageNumber}-${text.slice(0, 24)}`,
              wIdx,
              {
                baselineWobble: effectiveTheme.baselineWobble,
                inkTexture: effectiveTheme.inkTexture,
                pencilGrain: effectiveTheme.pencilGrain,
                scale: zoomFactor,
              }
            )
          : null;
        const hasTx = jitter && (jitter.dyPx !== 0 || jitter.rotateDeg !== 0);
        return (
          <span
            key={`${keyPrefix}-b-${ti}`}
            className={hasTx ? 'ff-wobble-word' : undefined}
            style={
              jitter
                ? {
                    transform: hasTx
                      ? `translateY(${jitter.dyPx}px) rotate(${jitter.rotateDeg}deg)`
                      : undefined,
                    opacity:
                      jitter.opacityFactor < 1 ? jitter.opacityFactor : undefined,
                  }
                : undefined
            }
          >
            <strong className="font-semibold">{bold}</strong>
            {rest}
          </span>
        );
      });
    };

    return chunks.map((chunk, idx) => {
      const renderSearchSplit = (raw: string) => {
        if (!qLower) {
          if (containsMathExpression(raw)) {
            return <MathInlineText key={`${idx}-math`} text={raw} />;
          }
          return renderBionicWords(raw, `${idx}`);
        }
        const lower = raw.toLowerCase();
        const parts: React.ReactNode[] = [];
        let cursor = 0;
        let hit = lower.indexOf(qLower, cursor);
        if (hit === -1) {
          if (containsMathExpression(raw)) {
            return <MathInlineText key={`${idx}-math`} text={raw} />;
          }
          return renderBionicWords(raw, `${idx}`);
        }
        while (hit !== -1) {
          if (hit > cursor) parts.push(raw.slice(cursor, hit));
          parts.push(
            <mark
              key={`${idx}-${hit}`}
              className="bg-amber-300/70 dark:bg-amber-400/45 text-inherit rounded-xs px-0.5"
            >
              {raw.slice(hit, hit + qLower.length)}
            </mark>
          );
          cursor = hit + qLower.length;
          hit = lower.indexOf(qLower, cursor);
        }
        if (cursor < raw.length) parts.push(raw.slice(cursor));
        return parts;
      };

      const preReadDimClass =
        preReadMode && !isHeadingContext && !chunk.bold && !chunk.annotation
          ? 'opacity-25 transition-opacity duration-200 hover:opacity-100'
          : '';

      const wrapInlineWeight = (node: React.ReactNode) => {
        if (chunk.bold && chunk.italic) {
          return (
            <strong className="font-bold italic">{node}</strong>
          );
        }
        if (chunk.bold) {
          return <strong className="font-bold">{node}</strong>;
        }
        if (chunk.italic) {
          return <em className={`italic ${preReadDimClass}`}>{node}</em>;
        }
        return preReadDimClass ? (
          <span className={preReadDimClass}>{node}</span>
        ) : (
          node
        );
      };

      if (!chunk.annotation) {
        return (
          <React.Fragment key={idx}>
            {wrapInlineWeight(renderSearchSplit(chunk.text))}
          </React.Fragment>
        );
      }

      const ann = chunk.annotation;
      const onClickMark = (e: React.MouseEvent<HTMLSpanElement>) => {
        e.stopPropagation();
        const sheet = sheetRef.current;
        if (!sheet) return;
        const sRect = sheet.getBoundingClientRect();
        const mRect = e.currentTarget.getBoundingClientRect();
        setPendingSelection(null);
        setActiveMarkup({
          ann,
          x: Math.max(
            8,
            Math.min(
              Math.max(8, sRect.width - 270),
              mRect.left - sRect.left + mRect.width / 2 - 120
            )
          ),
          y: Math.max(8, mRect.top - sRect.top - 48),
        });
      };

      if (ann.tool === 'highlight') {
        return (
          <mark
            key={idx}
            onClick={onClickMark}
            style={{
              backgroundColor: ann.color,
              color: '#141B29',
              boxDecorationBreak: 'clone',
              WebkitBoxDecorationBreak: 'clone',
            }}
            className="rounded-[2px] px-0.5 cursor-pointer transition-opacity hover:opacity-90"
            title={
              ann.comment
                ? `Comment: ${ann.comment}`
                : 'Click to recolor or remove highlight'
            }
          >
            {wrapInlineWeight(renderSearchSplit(chunk.text))}
          </mark>
        );
      }

      if (ann.tool === 'underline') {
        return (
          <span
            key={idx}
            onClick={onClickMark}
            style={{
              textDecorationLine: 'underline',
              textDecorationColor: ann.color,
              textDecorationThickness: '2px',
              textUnderlineOffset: '2px',
            }}
            className="cursor-pointer"
            title="Click to recolor or remove underline"
          >
            {wrapInlineWeight(renderSearchSplit(chunk.text))}
          </span>
        );
      }

      return (
        <span
          key={idx}
          onClick={onClickMark}
          style={{
            textDecorationLine: 'line-through',
            textDecorationColor: ann.color,
            textDecorationThickness: '2px',
          }}
          className="cursor-pointer"
          title="Click to recolor or remove strikethrough"
        >
          {wrapInlineWeight(renderSearchSplit(chunk.text))}
        </span>
      );
    });
  };

  // Resolve active paper/ink colours (respect custom theme; auto-adapt default cream in dark mode)
  const isDefaultCream =
    effectiveTheme.paperColor.toLowerCase() ===
      DEFAULT_NOTEBOOK_THEME.paperColor.toLowerCase() &&
    effectiveTheme.inkColor.toLowerCase() ===
      DEFAULT_NOTEBOOK_THEME.inkColor.toLowerCase() &&
    (!effectiveTheme.inkStyleId || effectiveTheme.inkStyleId === 'custom');
  const autoDark = isDefaultCream && (readingFilter === 'dark' || docIsDark);

  const resolvedPaperColor = autoDark ? '#1e1d1a' : effectiveTheme.paperColor;
  const resolvedInkColor = autoDark
    ? '#EFEAE0'
    : resolveEffectiveInkColor({
        paperColor: resolvedPaperColor,
        inkColor: effectiveTheme.inkColor,
        inkStyleId: effectiveTheme.inkStyleId,
      });
  const isDarkPaper = isHexDark(resolvedPaperColor);
  const studio = effectiveTheme.studio;
  const resolvedLineRgba = hexToRgba(
    effectiveTheme.lineColor,
    studio ? Math.max(0.06, Math.min(0.92, studio.layout.lineOpacity)) : isDarkPaper ? 0.42 : 0.28
  );
  const resolvedGridVRgba = hexToRgba(
    effectiveTheme.lineColor,
    studio
      ? Math.max(0.05, Math.min(0.9, studio.layout.lineOpacity * 0.72))
      : isDarkPaper
        ? 0.30
        : 0.18
  );
  const resolvedMarginRgba = hexToRgba(
    effectiveTheme.marginColor,
    isDarkPaper ? 0.72 : 0.45
  );
  const mutedTextColor = isDarkPaper ? '#CBD5E1' : '#7A6B55';
  const bodyFontCss = notebookFontFamilyCss(effectiveTheme.fontFamily);

  // Loading placeholder sized to exact reserved height so scroll position never collapses
  if (loading) {
    return (
      <div
        data-page-number={pageNumber}
        data-notebook-page={pageNumber}
        style={{
          width: metrics.pageWidthPx,
          minHeight: expectedHeight && expectedHeight > 0 ? expectedHeight : Math.max(metrics.unitPx * 32, 768),
          backgroundColor: resolvedPaperColor,
          color: mutedTextColor,
          ['--nb-unit' as string]: `${metrics.unitPx}px`,
          ['--nb-line-color' as string]: resolvedLineRgba,
        }}
        className={`relative rounded-[2px] ff-nb-ruled-surface ${
          performanceMode ? 'shadow-none' : 'shadow-sm'
        } ring-1 ring-amber-900/15 dark:ring-amber-200/10 flex items-center justify-center text-xs shrink-0`}
      >
        Laying out Page {pageNumber} onto notebook lines…
      </div>
    );
  }

  // Honest Fallback: show original PDF page with clear explanation (never drop content!)
  // Wait: if pageTemplateInstance exists (a live writable template/notebook page), render it in Notebook view instead of dropping to static canvas!
  if (!pageTemplateInstance && reflowData && !reflowData.reflowable && !forceReflow) {
    return (
      <div
        ref={sheetRef}
        data-page-number={pageNumber}
        data-notebook-page={pageNumber}
        data-notebook-fallback={reflowData.reasonCode ?? 'original'}
        className="flex flex-col items-center gap-2.5 shrink-0 max-w-full"
      >
        <div
          style={{maxWidth: Math.max(metrics.pageWidthPx, 320)}}
          className="w-full rounded-xl border border-amber-400/75 bg-[#FFFBEB] dark:bg-[#1E1C16] px-3.5 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertCircle className="w-4 h-4 text-[#D93025] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-semibold">
                Page {pageNumber} · Original PDF View
              </span>
              <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90 leading-snug mt-0.5">
                {reflowData.reason}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {reflowData.reasonCode === 'scanned' && onGoToOcr && (
              <button
                type="button"
                onClick={onGoToOcr}
                className="inline-flex items-center gap-1 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
              >
                <ScanText className="w-3.5 h-3.5" />
                <span>Run Offline OCR</span>
              </button>
            )}
            {reflowData.blocks.length > 0 && (
              <button
                type="button"
                onClick={() => setForceReflow(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/80 bg-white dark:bg-[#141B29] px-2.5 py-1 text-[11px] font-medium text-[#141B29] dark:text-slate-100 hover:border-[#D93025] cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3 h-3" />
                <span>Reflow anyway</span>
              </button>
            )}
          </div>
        </div>

        <PdfPageCanvas
          pdfDoc={pdfDoc}
          pageNumber={pageNumber}
          scale={pdfScale}
          readingFilter={readingFilter}
          searchQuery={searchQuery}
          activeMatchOnPage={activeMatchOnPage}
          onDimensions={onDimensions}
          annotations={annotations}
          hideAnnotations={hideAnnotations}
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
          notebookMode={false}
          notebookPaper={effectiveTheme.paperStyle}
          onAddSelectionToNotes={onAddSelectionToNotes}
          onMakeSelectionQuestion={onMakeSelectionQuestion}
          stylusActive={stylusActive}
          stylusSettings={stylusSettings}
          stylusStrokes={pdfStylusStrokes}
          onCommitStylusStrokes={
            onCommitStylusStrokes ? handleFallbackCommitPdfStylus : undefined
          }
          onPreviewStylusStrokes={
            onPreviewStylusStrokes ? handleFallbackPreviewPdfStylus : undefined
          }
          onAutoActivateStylus={onAutoActivateStylus}
          performanceMode={performanceMode}
          selectionMode={selectionMode}
          onNotify={onNotify}
        />
      </div>
    );
  }

  const unit = metrics.unitPx;
  const paperStyle = effectiveTheme.paperStyle;
  const isCornell = paperStyle === 'cornell';
  const isTwoCol = paperStyle === 'twocolumn' && metrics.pageWidthPx >= 640;

  const surfaceClass = pageTemplateInstance
    ? ''
    : paperStyle === 'ruled' || paperStyle === 'cornell' || paperStyle === 'twocolumn'
      ? 'ff-nb-ruled-surface'
      : paperStyle === 'grid'
        ? 'ff-nb-grid-surface'
        : paperStyle === 'dotted'
          ? 'ff-nb-dotted-surface'
          : '';

  const alignClass =
    effectiveTheme.textAlign === 'justify' ? 'ff-nb-justified' : 'text-left';

  const canPlaceLeftMarginNote =
    !isCornell && !isTwoCol && metrics.marginLeftPx >= 112;

  const hiddenChrome = reflowData?.hiddenChrome ?? [];
  const showChrome = Boolean(docState.showHiddenChrome);

  const renderBlock = (
    block: ReflowBlock,
    idx: number,
    collapsedCount: number
  ) => {
    const prevBlock =
      idx > 0 ? visibleBlocksWithMeta[idx - 1].block : null;
    const nextBlock =
      idx < visibleBlocksWithMeta.length - 1
        ? visibleBlocksWithMeta[idx + 1].block
        : null;

    if (block.kind === 'heading') {
      const spec =
        block.level === 1
          ? typo.h1
          : block.level === 2
            ? typo.h2
            : typo.h3;
      const displayColor = resolveHeadingDisplayColor(
        block.colorHex,
        isDarkPaper
      );
      const marginTopPx = idx === 0 ? 0 : unit;
      const marginBottomPx =
        block.level === 1 && nextBlock?.kind !== 'heading' ? unit : 0;
      const HeadingTag =
        block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
      const isCollapsed = collapsedSet.has(block.id);
      const headingDisplay = getNotebookDisplayText(block.id, block.text);
      const headingEdited = isBlockEdited(block.id);
      const isEditingHeading = editingBlockId === block.id;

      return (
        <div
          key={block.id}
          id={`nb-heading-${block.id}`}
          data-heading-id={block.id}
          data-reflow-block-id={block.id}
          className="relative group/heading"
          style={{
            marginTop: `${marginTopPx}px`,
            marginBottom: `${marginBottomPx}px`,
            breakAfter: 'avoid',
          }}
        >
          {/* Collapse / Expand section toggle in left gutter */}
          {onPatchDocState && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleCollapse(block.id);
              }}
              style={{
                left: '-22px',
                top: `${Math.max(0, Math.round((spec.lineHeightPx - 18) / 2))}px`,
                color: mutedTextColor,
              }}
              className="absolute w-5 h-5 rounded flex items-center justify-center opacity-55 group-hover/heading:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-opacity cursor-pointer select-none"
              title={isCollapsed ? 'Expand section' : 'Collapse section'}
              aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
              aria-expanded={!isCollapsed}
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 text-[#D93025]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {/* Direct Notebook-only Edit / Reset controls on hover */}
          {onPatchDocState && !readOnlyOriginal && !isEditingHeading && (
            <div
              style={{
                right: '-20px',
                top: `${Math.max(0, Math.round((spec.lineHeightPx - 18) / 2))}px`,
              }}
              className="absolute flex items-center gap-0.5 opacity-0 group-hover/heading:opacity-100 transition-opacity select-none"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingBlockId(block.id);
                  setEditingBlockDraft(headingDisplay);
                }}
                style={{color: mutedTextColor}}
                className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                title="Edit heading directly in Notebook (original PDF untouched)"
                aria-label="Edit heading"
              >
                <Pencil className="w-3 h-3" />
              </button>
              {headingEdited && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleResetNotebookTextEdit(block.id, block.text);
                  }}
                  className="w-5 h-5 rounded flex items-center justify-center text-[#D93025] hover:bg-red-500/10 cursor-pointer"
                  title="Reset heading to original PDF text"
                  aria-label="Reset heading"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {isEditingHeading ? (
            <textarea
              ref={editingTextareaRef}
              autoFocus
              rows={1}
              value={editingBlockDraft}
              onClick={(e) => e.stopPropagation()}
              onPaste={(e) =>
                tryHandleStructuredTablePaste(e, {
                  id: block.id,
                  originalText: block.text,
                })
              }
              onChange={(e) => {
                setEditingBlockDraft(e.target.value);
                e.currentTarget.style.height = 'auto';
                e.currentTarget.style.height = `${Math.max(spec.lineHeightPx, e.currentTarget.scrollHeight)}px`;
              }}
              onBlur={() =>
                handleSaveNotebookTextEdit(
                  block.id,
                  block.text,
                  editingBlockDraft
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setEditingBlockId(null);
                } else if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSaveNotebookTextEdit(
                    block.id,
                    block.text,
                    editingBlockDraft
                  );
                }
              }}
              style={{
                position: 'relative',
                top: `${spec.baselineShiftPx}px`,
                fontSize: `${spec.fontSizePx}px`,
                lineHeight: `${spec.lineHeightPx}px`,
                fontFamily: isHandwritingFont(effectiveTheme.fontFamily)
                  ? bodyFontCss
                  : 'var(--font-display)',
                fontWeight: block.isBold ? 700 : 500,
                color: displayColor ?? resolvedInkColor,
                overflow: 'hidden',
              }}
              className="block w-full bg-transparent outline outline-1 outline-[#D93025]/70 rounded-xs px-0.5 resize-none focus:outline-[#D93025]"
            />
          ) : (
            <HeadingTag
              lang={block.lang}
              data-heading-level={block.level}
              data-baseline-shift={spec.baselineShiftPx}
              onDoubleClick={() => {
                if (readOnlyOriginal || !onPatchDocState) return;
                setEditingBlockId(block.id);
                setEditingBlockDraft(headingDisplay);
              }}
              style={{
                position: 'relative',
                top: `${spec.baselineShiftPx}px`,
                fontSize: `${spec.fontSizePx}px`,
                lineHeight: `${spec.lineHeightPx}px`,
                marginTop: 0,
                marginBottom: 0,
                letterSpacing: 'normal',
                fontFamily: isHandwritingFont(effectiveTheme.fontFamily)
                  ? bodyFontCss
                  : 'var(--font-display)',
                fontWeight: block.isBold ? 700 : 500,
                color: displayColor ?? resolvedInkColor,
              }}
              className=""
            >
              {renderRichText(headingDisplay, undefined, true)}
              {isCollapsed && collapsedCount > 0 && (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleCollapse(block.id);
                  }}
                  style={{
                    fontSize: `${Math.max(10, Math.round(typo.caption.fontSizePx))}px`,
                    color: '#D93025',
                  }}
                  className="ml-2 font-sans font-medium cursor-pointer select-none underline decoration-dotted"
                >
                  ({collapsedCount} hidden — tap to expand)
                </span>
              )}
            </HeadingTag>
          )}
        </div>
      );
    }

    if (block.kind === 'list') {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          key={block.id}
          data-reflow-block-id={block.id}
          style={{
            marginTop: 0,
            marginBottom: `${unit}px`,
            paddingLeft: 0,
          }}
          className="list-none"
        >
          {block.items.map((item) => (
            <li
              key={item.id}
              lang={item.lang}
              style={{
                position: 'relative',
                top: `${typo.body.baselineShiftPx}px`,
                fontSize: `${typo.body.fontSizePx}px`,
                lineHeight: `${unit}px`,
                paddingLeft: `${Math.round(unit * 1.15)}px`,
                textIndent: `-${Math.round(unit * 1.15)}px`,
              }}
              className={alignClass}
            >
              <span
                style={{
                  display: 'inline-block',
                  width: `${Math.round(unit * 1.15)}px`,
                  textIndent: 0,
                  color: effectiveTheme.marginColor,
                }}
                className="font-semibold select-none"
              >
                {item.marker}
              </span>
              {renderRichText(item.text, item.runs)}
            </li>
          ))}
        </ListTag>
      );
    }

    if (block.kind === 'figure') {
      const imgLayout: NotebookImageLayout = docState.imageLayouts[block.id] ?? {
        size: 'medium',
        align: 'center',
      };
      const widthRatio =
        imgLayout.size === 'small'
          ? 0.42
          : imgLayout.size === 'full'
            ? 1.0
            : 0.72;
      const availableW = isTwoCol
        ? Math.max(180, Math.floor((metrics.contentWidthPx - unit * 1.5) / 2))
        : isCornell
          ? Math.max(200, Math.floor(metrics.contentWidthPx * 0.68))
          : metrics.contentWidthPx;
      const targetMaxW = Math.max(110, Math.round(availableW * widthRatio));
      const snapped = computeScaledFigureBox(
        block.naturalWidth,
        block.naturalHeight,
        targetMaxW,
        Math.round(unit * 14),
        unit
      );
      const justifyAlignClass =
        imgLayout.align === 'left'
          ? 'items-start'
          : imgLayout.align === 'right'
            ? 'items-end'
            : 'items-center';
      const slotJustifyClass =
        imgLayout.align === 'left'
          ? 'justify-start'
          : imgLayout.align === 'right'
            ? 'justify-end'
            : 'justify-center';

      return (
        <figure
          key={block.id}
          data-reflow-block-id={block.id}
          data-snapped-lines={snapped.lineSpan}
          data-image-size={imgLayout.size}
          data-image-align={imgLayout.align}
          style={{
            marginTop: 0,
            marginBottom: `${unit}px`,
            breakInside: 'avoid',
          }}
          className={`relative group/fig w-full flex flex-col ${justifyAlignClass} select-none`}
        >
          {/* Per-Image Size (S/M/F) & Align (L/C/R) Controls */}
          {onPatchDocState && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-1 right-1 z-20 opacity-0 group-hover/fig:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 rounded-lg border border-slate-300/80 dark:border-slate-600/80 bg-white dark:bg-[#161E2E] shadow-sm px-1 py-0.5 text-[10px]"
            >
              {(
                [
                  {id: 'small', label: 'S', title: 'Small image'},
                  {id: 'medium', label: 'M', title: 'Medium image'},
                  {id: 'full', label: 'F', title: 'Full width image'},
                ] as {id: NotebookImageSize; label: string; title: string}[]
              ).map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => handlePatchImageLayout(block.id, {size: sz.id})}
                  className={`w-5 h-5 rounded font-semibold cursor-pointer ${
                    imgLayout.size === sz.id
                      ? 'bg-[#D93025] text-white'
                      : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title={sz.title}
                >
                  {sz.label}
                </button>
              ))}
              <span className="w-px h-3 bg-slate-300 dark:bg-slate-600 mx-0.5" />
              {(
                [
                  {id: 'left', icon: AlignLeft, title: 'Align left'},
                  {id: 'center', icon: AlignCenter, title: 'Align centre'},
                  {id: 'right', icon: AlignRight, title: 'Align right'},
                ] as {
                  id: NotebookImageAlign;
                  icon: typeof AlignLeft;
                  title: string;
                }[]
              ).map(({id, icon: Icon, title}) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handlePatchImageLayout(block.id, {align: id})}
                  className={`w-5 h-5 rounded flex items-center justify-center cursor-pointer ${
                    imgLayout.align === id
                      ? 'bg-[#D93025] text-white'
                      : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title={title}
                >
                  <Icon className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}

          {/* Exact whole-line-snapped figure slot so subsequent lines stay dead-on the ruled grid */}
          <div
            style={{
              height: `${snapped.slotHeightPx}px`,
            }}
            className={`w-full flex items-center ${slotJustifyClass}`}
          >
            {block.dataUrl ? (
              <div className="flex items-center justify-center">
                <img
                  src={block.dataUrl}
                  alt={block.caption || `Page ${pageNumber} figure`}
                  style={{
                    width: `${snapped.drawW}px`,
                    height: `${snapped.drawH}px`,
                  }}
                  className="block object-contain"
                />
              </div>
            ) : (
              <div
                style={{
                  width: `${snapped.drawW}px`,
                  height: `${snapped.drawH}px`,
                }}
                className="rounded-md border border-dashed border-amber-900/30 bg-white/60 flex items-center justify-center text-xs text-[#6B5B45]"
              >
                Figure ({block.naturalWidth}×{block.naturalHeight})
              </div>
            )}
          </div>
          {block.caption && (
            <figcaption
              style={{
                position: 'relative',
                top: `${typo.caption.baselineShiftPx}px`,
                fontSize: `${typo.caption.fontSizePx}px`,
                lineHeight: `${unit}px`,
                marginTop: 0,
                color: mutedTextColor,
              }}
              className="text-center italic max-w-[92%] select-text"
            >
              {renderRichText(block.caption)}
            </figcaption>
          )}
        </figure>
      );
    }

    if (block.kind === 'table') {
      const editKey = notebookEditKey(block.id);
      const activeTable = docState.notebookRebuiltTableEdits?.[editKey] ?? block.table;
      const defaultMode: 'table' | 'image' =
        block.confidence < 0.72 && block.fallbackImageDataUrl ? 'image' : 'table';
      const activeMode = docState.notebookTableOverrides?.[editKey] ?? defaultMode;

      const availableW = isTwoCol
        ? Math.max(180, Math.floor((metrics.contentWidthPx - unit * 1.5) / 2))
        : isCornell
          ? Math.max(200, Math.floor(metrics.contentWidthPx * 0.68))
          : metrics.contentWidthPx;

      const imgNaturalW =
        block.fallbackNaturalWidth || Math.max(320, activeTable.rows[0]?.length * 90 || 480);
      const imgNaturalH =
        block.fallbackNaturalHeight || Math.max(96, activeTable.rows.length * unit);
      const snappedImg = computeScaledFigureBox(
        imgNaturalW,
        imgNaturalH,
        availableW,
        Math.round(unit * 16),
        unit
      );

      return (
        <div
          key={block.id}
          data-reflow-block-id={block.id}
          data-reflow-table-id={block.id}
          style={{
            marginTop: 0,
            marginBottom: `${unit}px`,
            breakInside: 'avoid',
          }}
          className="relative group/reftbl w-full"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {onPatchDocState && !readOnlyOriginal && (block.fallbackImageDataUrl || activeMode === 'image') && (
            <div className="mb-1 flex items-center justify-end gap-1.5 select-none">
              <button
                type="button"
                data-table-mode-toggle="true"
                onClick={(e) => {
                  e.stopPropagation();
                  const nextMode = activeMode === 'table' ? 'image' : 'table';
                  onPatchDocState((prev) => ({
                    ...prev,
                    notebookTableOverrides: {
                      ...(prev.notebookTableOverrides ?? {}),
                      [editKey]: nextMode,
                    },
                  }));
                }}
                className="inline-flex items-center gap-1 rounded-md border border-black/15 dark:border-white/20 bg-white/85 dark:bg-[#161E2E]/90 px-2 py-0.5 text-[10.5px] font-medium text-[#141B29] dark:text-slate-100 hover:border-[#D93025] hover:text-[#D93025] shadow-xs cursor-pointer"
                title={
                  activeMode === 'table'
                    ? 'Switch this table to a crisp cropped PDF image snapped to the ruled grid'
                    : 'Rebuild this PDF table into an editable notebook table'
                }
              >
                {activeMode === 'table' ? (
                  <>
                    <ImageIcon className="w-3 h-3" />
                    <span>Keep as image</span>
                  </>
                ) : (
                  <>
                    <Table2 className="w-3 h-3" />
                    <span>Rebuild as table</span>
                  </>
                )}
              </button>
            </div>
          )}

          {activeMode === 'image' && block.fallbackImageDataUrl ? (
            <figure
              className="w-full flex flex-col items-center select-none"
              data-snapped-lines={snappedImg.lineSpan}
            >
              <div
                style={{height: `${snappedImg.slotHeightPx}px`}}
                className="w-full flex items-center justify-center"
              >
                <div className="flex items-center justify-center">
                  <img
                    src={block.fallbackImageDataUrl}
                    alt={block.caption || `Page ${pageNumber} table`}
                    style={{
                      width: `${snappedImg.drawW}px`,
                      height: `${snappedImg.drawH}px`,
                    }}
                    className="block object-contain"
                  />
                </div>
              </div>
            </figure>
          ) : (
            <EditableTableBlock
              table={activeTable}
              readOnly={readOnlyOriginal || !onPatchDocState}
              isDark={isDarkPaper}
              inkColor={resolvedInkColor}
              paperColor={resolvedPaperColor}
              borderColor={resolvedLineRgba}
              headerBgColor={
                isDarkPaper ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.045)'
              }
              fontSizePx={Math.max(11, Math.round(typo.body.fontSizePx * 0.92))}
              notebookGridLineHeightPx={unit}
              onChange={(nextTbl) => {
                if (!onPatchDocState || readOnlyOriginal) return;
                onPatchDocState((prev) => ({
                  ...prev,
                  notebookRebuiltTableEdits: {
                    ...(prev.notebookRebuiltTableEdits ?? {}),
                    [editKey]: nextTbl,
                  },
                }));
              }}
              onCreateChartFromTable={
                onCreateChartFromTable
                  ? (chart) => onCreateChartFromTable(chart, pageNumber)
                  : undefined
              }
              onCreateDiagramFromTable={
                onCreateDiagramFromTable
                  ? (diagram) => onCreateDiagramFromTable(diagram, pageNumber)
                  : undefined
              }
            />
          )}
        </div>
      );
    }

    // Standard body paragraph locked strictly to --nb-unit, with optional margin note & direct inline edit
    const existingNote = docState.marginNotes[block.id] ?? '';
    const isEditingThisNote = editingMarginBlockId === block.id;
    const paraDisplay = getNotebookDisplayText(block.id, block.text);
    const paraEdited = isBlockEdited(block.id);
    const isEditingPara = editingBlockId === block.id;

    return (
      <div
        key={block.id}
        data-reflow-block-id={block.id}
        className="relative group/para"
        style={{
          marginTop: 0,
          marginBottom: `${unit}px`,
        }}
      >
        {/* Left-margin note display (when wide enough on desktop) */}
        {existingNote && !isEditingThisNote && canPlaceLeftMarginNote && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditingMarginBlockId(block.id);
              setMarginDraft(existingNote);
            }}
            style={{
              left: `-${metrics.marginLeftPx - 16}px`,
              width: `${Math.max(76, metrics.marginLeftPx - 28)}px`,
              top: 0,
              fontSize: `${Math.max(11, Math.round(typo.caption.fontSizePx))}px`,
              lineHeight: `${unit}px`,
              color: effectiveTheme.marginColor,
              fontFamily: isHandwritingFont(effectiveTheme.fontFamily)
                ? bodyFontCss
                : 'var(--font-handwriting)',
            }}
            className="absolute text-left break-words opacity-90 hover:opacity-100 cursor-pointer select-none"
            title="Click to edit margin note"
          >
            {existingNote}
          </button>
        )}

        {/* Subtle Right-Gutter Actions: Margin Note, Inline Edit, Reset Edited Paragraph */}
        {onPatchDocState && !isEditingThisNote && !isEditingPara && (
          <div
            style={{
              right: '-22px',
              top: `${Math.max(0, Math.round((unit - 18) / 2))}px`,
            }}
            className="absolute flex flex-col items-center gap-0.5 select-none"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditingMarginBlockId(block.id);
                setMarginDraft(existingNote);
              }}
              style={{
                color: existingNote ? effectiveTheme.marginColor : mutedTextColor,
              }}
              className={`w-5 h-5 rounded flex items-center justify-center transition-opacity cursor-pointer ${
                existingNote
                  ? 'opacity-80 hover:opacity-100'
                  : 'opacity-0 group-hover/para:opacity-75 hover:!opacity-100'
              }`}
              title={existingNote ? 'Edit margin note' : 'Add margin note'}
              aria-label={existingNote ? 'Edit margin note' : 'Add margin note'}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
            </button>
            {!readOnlyOriginal && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingBlockId(block.id);
                  setEditingBlockDraft(paraDisplay);
                }}
                style={{color: mutedTextColor}}
                className="w-5 h-5 rounded flex items-center justify-center opacity-0 group-hover/para:opacity-75 hover:!opacity-100 cursor-pointer"
                title="Edit paragraph directly in Notebook (original PDF untouched)"
                aria-label="Edit paragraph"
              >
                <Pencil className="w-3 h-3" />
              </button>
            )}
            {paraEdited && !readOnlyOriginal && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleResetNotebookTextEdit(block.id, block.text);
                }}
                className="w-5 h-5 rounded flex items-center justify-center text-[#D93025] opacity-75 hover:opacity-100 cursor-pointer"
                title="Reset paragraph to original PDF text"
                aria-label="Reset paragraph"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {isEditingPara ? (
          <textarea
            ref={editingTextareaRef}
            autoFocus
            rows={1}
            value={editingBlockDraft}
            onClick={(e) => e.stopPropagation()}
            onPaste={(e) =>
              tryHandleStructuredTablePaste(e, {
                id: block.id,
                originalText: block.text,
              })
            }
            onChange={(e) => {
              setEditingBlockDraft(e.target.value);
              e.currentTarget.style.height = 'auto';
              e.currentTarget.style.height = `${Math.max(unit, e.currentTarget.scrollHeight)}px`;
            }}
            onBlur={() =>
              handleSaveNotebookTextEdit(
                block.id,
                block.text,
                editingBlockDraft
              )
            }
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setEditingBlockId(null);
              } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                handleSaveNotebookTextEdit(
                  block.id,
                  block.text,
                  editingBlockDraft
                );
              }
            }}
            style={{
              position: 'relative',
              top: `${typo.body.baselineShiftPx}px`,
              fontSize: `${typo.body.fontSizePx}px`,
              lineHeight: `${unit}px`,
              color: resolvedInkColor,
              fontFamily: bodyFontCss,
              paddingTop: 0,
              paddingBottom: 0,
              overflow: 'hidden',
            }}
            className="block w-full bg-transparent outline outline-1 outline-[#D93025]/70 rounded-xs px-0.5 resize-none focus:outline-[#D93025]"
          />
        ) : (
          <p
            lang={block.lang}
            data-baseline-shift={typo.body.baselineShiftPx}
            onDoubleClick={() => {
              if (readOnlyOriginal || !onPatchDocState) return;
              setEditingBlockId(block.id);
              setEditingBlockDraft(paraDisplay);
            }}
            style={{
              position: 'relative',
              top: `${typo.body.baselineShiftPx}px`,
              fontSize: `${typo.body.fontSizePx}px`,
              lineHeight: `${unit}px`,
              marginTop: 0,
              marginBottom: 0,
            }}
            className={alignClass}
          >
            {renderRichText(paraDisplay, paraEdited ? undefined : block.runs)}
          </p>
        )}

        {/* Normal-flow pasted/inserted tables anchored to this paragraph (pushes lower blocks down live) */}
        {(docState.notebookTables?.[notebookEditKey(block.id)] ?? []).map(
          (tbl) => (
            <div
              key={tbl.id}
              data-notebook-flow-table="true"
              className="relative w-full mt-2"
            >
              <EditableTableBlock
                table={tbl}
                readOnly={readOnlyOriginal || !onPatchDocState}
                isDark={isDarkPaper}
                inkColor={resolvedInkColor}
                paperColor={resolvedPaperColor}
                borderColor={effectiveTheme.lineColor}
                fontSizePx={Math.max(11, Math.round(typo.body.fontSizePx * 0.9))}
                onChange={(nextTbl) =>
                  handleUpdateBlockTable(block.id, tbl.id, nextTbl)
                }
                onDelete={() => handleDeleteBlockTable(block.id, tbl.id)}
              />
            </div>
          )
        )}

        {/* Inline handwritten margin note fallback for phones / narrow margins / Cornell / Two-col */}
        {existingNote && !isEditingThisNote && !canPlaceLeftMarginNote && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditingMarginBlockId(block.id);
              setMarginDraft(existingNote);
            }}
            style={{
              fontSize: `${Math.max(12, Math.round(typo.caption.fontSizePx * 1.05))}px`,
              lineHeight: `${unit}px`,
              borderLeft: `2px solid ${effectiveTheme.marginColor}`,
              color: effectiveTheme.marginColor,
              fontFamily: isHandwritingFont(effectiveTheme.fontFamily)
                ? bodyFontCss
                : 'var(--font-handwriting)',
            }}
            className="block w-full text-left pl-2.5 mt-0 opacity-90 hover:opacity-100 cursor-pointer"
            title="Tap to edit margin note"
          >
            Note: {existingNote}
          </button>
        )}

        {/* Inline Margin Note Editor */}
        {isEditingThisNote && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-1 rounded-lg border border-amber-400/70 bg-white/95 dark:bg-[#161E2E]/95 p-2 shadow-sm space-y-1.5 select-none"
          >
            <textarea
              value={marginDraft}
              onChange={(e) => setMarginDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditingMarginBlockId(null);
                  setMarginDraft('');
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  handleSaveMarginNote(block.id, marginDraft);
                }
              }}
              rows={2}
              autoFocus
              placeholder="Write a margin note beside this paragraph..."
              style={{fontFamily: 'var(--font-handwriting)'}}
              className="w-full bg-transparent text-xs text-[#141B29] dark:text-slate-100 focus:outline-none resize-none"
            />
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => handleSaveMarginNote(block.id, '')}
                className="text-slate-500 hover:text-[#DC2626] cursor-pointer"
              >
                Remove
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingMarginBlockId(null);
                    setMarginDraft('');
                  }}
                  className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveMarginNote(block.id, marginDraft)}
                  className="px-2.5 py-0.5 rounded bg-[#D93025] text-white font-medium cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const studioPageWidthPx = (() => {
    if (!studio) return metrics.pageWidthPx;
    const preset = studio.paper.pageSizePreset;
    if (preset === 'A4') return metrics.pageWidthPx;
    const rawTarget =
      preset === 'custom'
        ? studio.paper.customWidthPx
        : (PAGE_SIZE_PRESETS.find((p) => p.id === preset)?.widthPx ?? 820);
    const target =
      typeof readingWidthCapPx === 'number' && Number.isFinite(readingWidthCapPx)
        ? Math.min(rawTarget, readingWidthCapPx)
        : rawTarget;
    const clampedZ = Math.max(0.25, Math.min(10, zoomFactor || 1));
    if (containerWidth < 640) {
      return Math.max(260, containerWidth - 16);
    }
    return clampedZ > 1.0
      ? Math.max(480, Math.round(target * clampedZ))
      : Math.min(Math.max(280, containerWidth - 48), Math.round(target * clampedZ));
  })();
  const studioClipPath = studio
    ? buildPaperEdgeClipPath(
        studio.paper.edgeStyle,
        studio.paper.tearIntensity,
        studio.paper.edgeIrregularity,
        studio.paper.tearDepth
      )
    : undefined;
  const studioPaperFilter = studio ? getPaperFilterCss(studio.paper) : undefined;
  const studioLineThick = studio ? Math.max(0.5, studio.layout.lineThickness) : 1;
  const studioSurfaceOverride: React.CSSProperties | undefined = (() => {
    if (!studio || pageTemplateInstance) return undefined;
    if (studio.layout.preset === 'music') return {backgroundImage: 'none'};
    if (paperStyle === 'ruled' || paperStyle === 'cornell' || paperStyle === 'twocolumn') {
      return {
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent calc(${unit}px * 0.75), ${resolvedLineRgba} calc(${unit}px * 0.75), ${resolvedLineRgba} calc(${unit}px * 0.75 + ${studioLineThick}px), transparent calc(${unit}px * 0.75 + ${studioLineThick}px), transparent ${unit}px)`,
        backgroundSize: `100% ${unit}px`,
      };
    }
    if (paperStyle === 'grid') {
      const gx = Math.max(12, studio.layout.gridSizeX);
      const gy = Math.max(12, studio.layout.gridSizeY);
      return {
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${gy - studioLineThick}px, ${resolvedLineRgba} ${gy - studioLineThick}px, ${resolvedLineRgba} ${gy}px), repeating-linear-gradient(to right, transparent 0px, transparent ${gx - studioLineThick}px, ${resolvedGridVRgba} ${gx - studioLineThick}px, ${resolvedGridVRgba} ${gx}px)`,
        backgroundSize: `${gx}px ${gy}px`,
      };
    }
    if (paperStyle === 'dotted') {
      const ds = Math.max(12, studio.layout.dotSpacing);
      const dr = Math.max(0.6, studio.layout.dotSize * 0.55);
      return {
        backgroundImage: `radial-gradient(circle at 50% 75%, ${resolvedLineRgba} ${dr}px, transparent ${dr + 0.35}px)`,
        backgroundSize: `${ds}px ${ds}px`,
      };
    }
    return undefined;
  })();

  // Compute physical binding clearance (spiral coils, ring binder, spine cover)
  // so decorative borders, header rules, margin lines, and text never overlap binding chrome.
  const bindingClearance = (() => {
    const empty = {left: 0, right: 0, top: 0, bottom: 0};
    const b = studio?.binding;
    const legacy = effectiveTheme.bindingStyle ?? (effectiveTheme.spineStyle === 'spiral' ? 'spiral-left' : effectiveTheme.spineStyle === 'stitched' ? 'stitched' : 'none');
    const pos = b?.bindingPosition ?? (legacy === 'spiral-top' ? 'top' : 'left');
    const hasSpiral = studio
      ? b!.spiralType !== 'none'
      : legacy === 'spiral-left' || legacy === 'spiral-top';
    const hasRings = Boolean(b && b.coverStyle === 'ring-binder');
    const hasSpine = studio
      ? b!.coverStyle !== 'none' && b!.coverStyle !== 'ring-binder'
      : legacy === 'stitched';
    const clearPx = hasSpiral || hasRings
      ? Math.max(38, Math.round((b?.coilDiameter ?? 18) * 1.45 + 12))
      : hasSpine
        ? 22
        : 0;
    if (clearPx <= 0) return empty;
    return {
      left: pos === 'left' ? clearPx : 0,
      right: pos === 'right' ? clearPx : 0,
      top: pos === 'top' ? clearPx : 0,
      bottom: pos === 'bottom' ? clearPx : 0,
    };
  })();

  const hasDecorBorder = Boolean(studio?.border && studio.border.style !== 'none');
  const decorBorderStrokePx = hasDecorBorder && studio?.border
    ? studio.border.style === 'double' || studio.border.style === 'vintage'
      ? Math.max(3, studio.border.thickness * 2)
      : studio.border.thickness
    : 0;
  const decorBorderPadPx = hasDecorBorder && studio?.border
    ? studio.border.spacing + decorBorderStrokePx
    : 0;
  const headerRuleLeftPx = bindingClearance.left + decorBorderPadPx;
  const headerRuleRightPx = bindingClearance.right + decorBorderPadPx;
  const headerHeightPx = Math.max(
    bindingClearance.top + decorBorderPadPx + 14,
    Math.max(16, Math.round(metrics.paddingTopPx * 0.7))
  );

  const rawMarginLineLeftPx = studio
    ? Math.max(18, Math.round((studioPageWidthPx * studio.layout.marginLinePositionPct) / 100))
    : Math.max(18, metrics.marginLeftPx - Math.round(unit * 0.55));
  const marginLineLeftPx = Math.max(
    rawMarginLineLeftPx,
    bindingClearance.left + decorBorderPadPx + 8
  );
  const innerBindingPadPx = studio ? studio.paper.innerMarginPx : 0;
  const safeContentLeftPx = Math.max(
    (isCornell ? Math.max(24, Math.round(metrics.marginRightPx)) : metrics.marginLeftPx) +
      (studio?.binding.bindingPosition === 'left' ? innerBindingPadPx : 0),
    bindingClearance.left + decorBorderPadPx + 12
  );
  const safeContentRightPx = Math.max(
    metrics.marginRightPx + (studio?.binding.bindingPosition === 'right' ? innerBindingPadPx : 0),
    bindingClearance.right + decorBorderPadPx + 12
  );
  const safeContentBottomPx = Math.max(
    metrics.paddingBottomPx,
    bindingClearance.bottom + decorBorderPadPx + 12
  );
  const effectiveShowShadow = studio ? studio.advanced.showPageShadow && !performanceMode : !performanceMode;

  return (
    <div
      ref={sheetRef}
      data-page-number={pageNumber}
      data-notebook-page={pageNumber}
      data-notebook-reflow="true"
      data-notebook-unit={unit}
      data-notebook-paper={paperStyle}
      onKeyDown={(e) => {
        if (
          e.key === '/' &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          !readOnlyOriginal &&
          onPatchDocState &&
          !(
            e.target instanceof Element &&
            e.target.closest('textarea, input, select, [contenteditable="true"]')
          )
        ) {
          e.preventDefault();
          setOnDemandBlocksActive(true);
          setSlashTriggerCount((c) => c + 1);
        }
      }}
      onPointerDownCapture={(e) => {
        lastPointerTypeRef.current = e.pointerType;
      }}
      onContextMenu={(e) => {
        if (
          notebookDrawMode === 'none' &&
          ((isTextMarkupTool && lastPointerTypeRef.current === 'touch') ||
            (selectionMode !== 'browser' &&
              (activeTool === 'select' || isTextMarkupTool))) &&
          !(
            e.target instanceof Element &&
            e.target.closest('textarea, input, [contenteditable="true"]')
          )
        ) {
          e.preventDefault();
        }
      }}
      onMouseUp={(e) => {
        if (e.button === 0) handleSelectionEnd();
      }}
      onDoubleClick={(e) => {
        if (openDictionaryOnDoubleClick) {
          if (
            activeTool !== 'select' ||
            notebookDrawMode !== 'none' ||
            stylusActive ||
            editingBlockId ||
            !onDefineWordText
          ) {
            return;
          }
          if (sheetRef.current?.closest('[data-laser-active="true"]')) return;
          if (
            e.target instanceof Element &&
            e.target.closest(
              'textarea, input, select, button, [contenteditable="true"], .ff-template-field, [data-sticky-note]'
            )
          ) {
            return;
          }
          const hit = extractWordAtPoint(e.clientX, e.clientY);
          if (!hit) return;
          setPendingSelection(null);
          setCustomSelection(null);
          onDefineWordText(hit.word, hit.rect);
          return;
        }
        // Double-click only selects the word and shows the normal TextSelectionPopup
        if (
          activeTool === 'select' &&
          notebookDrawMode === 'none' &&
          !stylusActive &&
          !editingBlockId &&
          selectionMode !== 'browser' &&
          !(
            e.target instanceof Element &&
            e.target.closest(
              'textarea, input, select, button, [contenteditable="true"], .ff-template-field, [data-sticky-note]'
            )
          )
        ) {
          if (selectionMode === 'app') {
            const sheet = sheetRef.current;
            if (sheet) {
              const boxes =
                customBoxesRef.current.length > 0
                  ? customBoxesRef.current
                  : collectNotebookSelectableBoxes();
              customBoxesRef.current = boxes;
              const sheetRect = sheet.getBoundingClientRect();
              const hitIdx = findHitBoxIndex(
                boxes,
                e.clientX - sheetRect.left,
                e.clientY - sheetRect.top,
                12
              );
              if (hitIdx >= 0) {
                const wordSel = buildCustomSelectionFromIndices(
                  boxes,
                  hitIdx,
                  hitIdx,
                  sheetRect.width,
                  sheetRect.height
                );
                if (wordSel) {
                  applyCustomNotebookSelection(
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
            handleSelectionEnd();
            window.requestAnimationFrame(() => handleSelectionEnd());
          }
        }
      }}
      onTouchEnd={(e) => {
        if (Date.now() - justHandledHoldHighlightAtRef.current < 260) return;
        const touch = e.changedTouches[0];
        if (
          openDictionaryOnDoubleClick &&
          touch &&
          activeTool === 'select' &&
          notebookDrawMode === 'none' &&
          !stylusActive &&
          !editingBlockId &&
          onDefineWordText
        ) {
          const target = e.target;
          const isEditable =
            target instanceof Element &&
            Boolean(
              target.closest(
                'textarea, input, select, button, [contenteditable="true"], .ff-template-field, [data-sticky-note]'
              )
            );
          const now = Date.now();
          const prev = lastWordTapRef.current;
          if (
            !isEditable &&
            prev &&
            now - prev.time < 320 &&
            Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) < 26
          ) {
            lastWordTapRef.current = null;
            const hit = extractWordAtPoint(touch.clientX, touch.clientY);
            if (hit) {
              setPendingSelection(null);
              setCustomSelection(null);
              onDefineWordText(hit.word, hit.rect);
              return;
            }
          }
          lastWordTapRef.current = {
            time: now,
            x: touch.clientX,
            y: touch.clientY,
          };
        } else {
          lastWordTapRef.current = null;
        }
        setTimeout(() => handleSelectionEnd(), 40);
      }}
      onClick={() => setActiveMarkup(null)}
      style={{
        width: studioPageWidthPx,
        minHeight: unit * 22,
        backgroundColor: resolvedPaperColor,
        color: resolvedInkColor,
        fontFamily: bodyFontCss,
        opacity: studio ? studio.paper.opacity : 1,
        filter: studioPaperFilter,
        ['--nb-unit' as string]: `${unit}px`,
        ['--nb-line-color' as string]: resolvedLineRgba,
        ['--nb-line-color-v' as string]: resolvedGridVRgba,
      }}
      className={`group/sheet relative rounded-[2px] shrink-0 overflow-visible ${
        effectiveShowShadow ? 'shadow-md' : 'shadow-none'
      } ${effectiveTheme.pencilGrain ? 'ff-pencil-stroke-text' : ''} ring-1 ring-black/10 dark:ring-white/10`}
    >
      {/* Inner sheet frame: grows naturally to fit all content with zero clipping or page overlap */}
      <div
        className="relative w-full rounded-[2px] flex flex-col"
        style={studioClipPath ? {clipPath: studioClipPath} : undefined}
      >
        {effectiveTheme.pencilGrain && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 ff-paper-pencil-grain z-0"
          />
        )}
        {/* Real Notebook Mode: Procedural Paper Grain + Spiral Left/Top or Stitched Spine */}
        <NotebookBindingOverlay
          bindingStyle={effectiveTheme.bindingStyle}
          legacySpineStyle={effectiveTheme.spineStyle}
          paperGrain={effectiveTheme.paperGrain}
          paperGrainOpacity={effectiveTheme.paperGrainOpacity}
          isDark={isHexDark(effectiveTheme.paperColor)}
          studio={studio}
        />

        {/* Advanced Studio: Passive full-page borders, corner ornaments & music staves */}
        {studio && (
          <NotebookPaperDecorBackdrop
            studio={studio}
            bindingClearance={bindingClearance}
          />
        )}

        {/* Classic Double Vertical Margin Line (customizable colour, position & toggle) */}
        {!pageTemplateInstance && effectiveTheme.showMarginLine && !isCornell && !isTwoCol && (
          <div
            aria-hidden="true"
            style={{
              left: `${marginLineLeftPx}px`,
              top: `${bindingClearance.top + decorBorderPadPx}px`,
              bottom: `${bindingClearance.bottom + decorBorderPadPx}px`,
              width: '4px',
              borderLeft: `1px solid ${resolvedMarginRgba}`,
              borderRight: `1px solid ${resolvedMarginRgba}`,
            }}
            className="pointer-events-none select-none absolute z-10"
          />
        )}

        {/* Clean Unruled Register Header Band — calm top margin with zero debug/status clutter */}
        <header
          data-notebook-header="unruled"
          style={{
            height: `${headerHeightPx}px`,
            paddingLeft: `${safeContentLeftPx}px`,
            paddingRight: `${safeContentRightPx}px`,
            color: mutedTextColor,
          }}
          className="relative shrink-0 flex items-center justify-end gap-2 text-[11px] font-mono tabular-nums select-none"
        >
          {forceReflow && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setForceReflow(false);
              }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-sans font-medium text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
              title="Switch back to original PDF page"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Original</span>
            </button>
          )}

          {/* Top double header rule inset inside binding & page border so it never overlaps coils or frame */}
          <div
            aria-hidden="true"
            data-notebook-header-rule="true"
            style={{
              left: `${headerRuleLeftPx}px`,
              right: `${headerRuleRightPx}px`,
              height: '4px',
              borderTop: `${effectiveTheme.indianDoubleMargin ? 1.5 : 1}px solid ${resolvedMarginRgba}`,
              borderBottom: `${effectiveTheme.indianDoubleMargin ? 1.5 : 1}px solid ${resolvedMarginRgba}`,
            }}
            className="pointer-events-none select-none absolute bottom-0"
          />
        </header>

        {/* Ruled / Grid / Dotted / Plain Writing Area — begins cleanly BELOW the header rule at y=0 */}
        <div
          data-notebook-writing-area="true"
          className={`relative flex-1 w-full ${surfaceClass}`}
          style={{
            minHeight: `${unit * 20}px`,
            paddingTop: hasDecorBorder ? 6 : 0,
            paddingBottom: pageTemplateInstance ? 16 : `${safeContentBottomPx}px`,
            paddingLeft: pageTemplateInstance ? 0 : `${safeContentLeftPx}px`,
            paddingRight: pageTemplateInstance ? 0 : `${safeContentRightPx}px`,
            ...(studioSurfaceOverride ?? {}),
          }}
        >
          {/* Optional Revealed Headers / Footers / Watermarks Strip */}
          {showChrome && hiddenChrome.length > 0 && (
            <div
              data-notebook-revealed-chrome="true"
              style={{
                marginBottom: `${unit}px`,
                lineHeight: `${unit}px`,
                fontSize: `${typo.caption.fontSizePx}px`,
                borderColor: resolvedLineRgba,
                color: mutedTextColor,
              }}
              className="border-b border-dashed pb-0 text-xs"
            >
              {hiddenChrome.map((item) => (
                <div
                  key={item.id}
                  style={{lineHeight: `${unit}px`}}
                  className="flex items-baseline gap-2 truncate"
                >
                  <span className="uppercase text-[9px] font-mono tracking-wider opacity-75 shrink-0">
                    [{item.kind.replace('_', ' ')}]
                  </span>
                  <span className="truncate italic">{item.text}</span>
                </div>
              ))}
            </div>
          )}

          {/* WRITABLE TEMPLATE PAGE (in Notebook View) or CORNELL / STANDARD REFLOW */}
          {pageTemplateInstance ? (
            <div
              data-notebook-template-page="true"
              className="relative z-10 w-full flex justify-center py-2"
            >
              <TemplatePage
                instance={pageTemplateInstance}
                def={getWritableTemplateDefinition(
                  pageTemplateInstance.templateId,
                  customTemplates
                )}
                theme={effectiveTheme}
                stylusSettings={stylusSettings ?? DEFAULT_STYLUS_SETTINGS}
                width={Math.max(240, Math.round(metrics.pageWidthPx - 24))}
                height={Math.round(
                  Math.max(240, Math.round(metrics.pageWidthPx - 24)) * 1.36
                )}
                readOnly={readOnlyOriginal}
                spellCheck={templateSpellcheck}
                defaultWritingFont={defaultWritingFont}
                drawMode={stylusActive || notebookDrawMode === 'pen'}
                showMiniToolbar={false}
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
          ) : isCornell ? (
            <div className="flex flex-col">
              <div className="flex flex-col sm:flex-row">
                {/* Left Cue Column locked to --nb-unit */}
                <div
                  style={{
                    borderColor: resolvedMarginRgba,
                  }}
                  className="sm:w-[30%] sm:pr-4 sm:border-r-2 pb-0 shrink-0"
                >
                  <div
                    style={{
                      lineHeight: `${unit}px`,
                      fontSize: `${Math.max(10, Math.round(typo.caption.fontSizePx))}px`,
                      color: effectiveTheme.marginColor,
                    }}
                    className="uppercase tracking-wider font-semibold select-none"
                  >
                    Cues &amp; Questions
                  </div>
                  <textarea
                    value={docState.cornellCues[pageNumber] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      onPatchDocState?.((prev) => ({
                        ...prev,
                        cornellCues: {...prev.cornellCues, [pageNumber]: val},
                      }));
                    }}
                    placeholder="Key terms, questions..."
                    rows={10}
                    style={{
                      position: 'relative',
                      top: `${typo.body.baselineShiftPx}px`,
                      lineHeight: `${unit}px`,
                      fontSize: `${typo.body.fontSizePx}px`,
                      fontFamily: isHandwritingFont(effectiveTheme.fontFamily)
                        ? bodyFontCss
                        : 'var(--font-handwriting)',
                      color: resolvedInkColor,
                      paddingTop: 0,
                      paddingBottom: 0,
                    }}
                    className={`w-full bg-transparent resize-y focus:outline-none ${
                      isDarkPaper ? 'placeholder:text-[#CBD5E1]/75' : 'placeholder:opacity-55'
                    }`}
                  />
                </div>

                {/* Right Notes Reflow Column */}
                <article
                  ref={contentRef}
                  tabIndex={-1}
                  data-selection-mode={selectionMode}
                  data-markup-tool={isTextMarkupTool ? activeTool : undefined}
                  onPaste={(e) => {
                    if (
                      (e.target as HTMLElement | null)?.tagName === 'TEXTAREA' ||
                      (e.target as HTMLElement | null)?.tagName === 'INPUT'
                    ) {
                      return;
                    }
                    tryHandleStructuredTablePaste(e);
                  }}
                  onPointerDown={handleCustomContentPointerDown}
                  onPointerMove={handleCustomContentPointerMove}
                  onPointerUp={handleCustomContentPointerUp}
                  onPointerCancel={handleCustomContentPointerUp}
                  className="relative flex-1 min-w-0 sm:pl-5 ff-nb-text-surface focus:outline-none"
                  style={{
                    ['--nb-unit' as string]: `${unit}px`,
                    touchAction: holdHighlightPreview ? 'none' : undefined,
                    isolation: 'isolate',
                  }}
                >
                  {/* Behind-Text Notebook Images (multiply blend behind notebook text so text stays readable & editable) */}
                  {(docState.notebookPageImages?.[pageNumber] ?? []).some(
                    (imgItem) => normalizeImageFormat(imgItem.format).wrapMode === 'behind'
                  ) && (
                    <div
                      data-notebook-behind-image-layer="true"
                      className="pointer-events-none absolute inset-0 overflow-hidden"
                      style={{
                        zIndex: 0,
                        mixBlendMode: isDarkPaper ? 'screen' : 'multiply',
                      }}
                    >
                      {(docState.notebookPageImages?.[pageNumber] ?? [])
                        .filter(
                          (imgItem) =>
                            normalizeImageFormat(imgItem.format).wrapMode === 'behind'
                        )
                        .map((imgItem, idx) => {
                          const fmt = normalizeImageFormat(imgItem.format);
                          const cssFilter = buildImageCssFilter(fmt);
                          const align = imgItem.align ?? 'center';
                          const leftPct =
                            align === 'left'
                              ? 4
                              : align === 'right'
                                ? Math.max(4, 96 - (imgItem.widthPct ?? 55))
                                : Math.max(4, (100 - (imgItem.widthPct ?? 55)) / 2);
                          return (
                            <div
                              key={imgItem.id}
                              style={{
                                position: 'absolute',
                                left: `${leftPct}%`,
                                top: `${12 + idx * 24}%`,
                                width: `${Math.max(20, Math.min(92, imgItem.widthPct ?? 55))}%`,
                                opacity: Math.min(0.82, Math.max(0.18, fmt.opacity)),
                              }}
                            >
                              <img
                                src={imgItem.dataUrl}
                                alt={fmt.altText || 'Behind text image'}
                                draggable={false}
                                style={{
                                  filter: cssFilter === 'none' ? undefined : cssFilter,
                                }}
                                className="w-full h-auto block pointer-events-none select-none"
                              />
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {/* Re-select / layout restore chips for Behind-Text notebook images */}
                  {!readOnlyOriginal &&
                    onPatchDocState &&
                    (docState.notebookPageImages?.[pageNumber] ?? [])
                      .filter(
                        (imgItem) =>
                          normalizeImageFormat(imgItem.format).wrapMode === 'behind'
                      )
                      .map((imgItem, idx) => {
                        const fmt = normalizeImageFormat(imgItem.format);
                        return (
                          <div
                            key={`behind-ctrl-${imgItem.id}`}
                            data-behind-text-handle="true"
                            onPointerDown={(e) => e.stopPropagation()}
                            className="relative z-20 mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-amber-400/60 bg-white/90 dark:bg-[#151C28]/90 px-2 py-0.5 text-[10px] shadow-xs select-none mr-1.5"
                          >
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              Behind text #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onPatchDocState((prev) => ({
                                  ...prev,
                                  notebookPageImages: {
                                    ...(prev.notebookPageImages ?? {}),
                                    [pageNumber]: (
                                      prev.notebookPageImages?.[pageNumber] ?? []
                                    ).map((it) =>
                                      it.id === imgItem.id
                                        ? {...it, format: {...fmt, wrapMode: 'inline'}}
                                        : it
                                    ),
                                  },
                                }))
                              }
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-[#D93025]/15 hover:text-[#D93025] cursor-pointer"
                            >
                              Inline
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onPatchDocState((prev) => ({
                                  ...prev,
                                  notebookPageImages: {
                                    ...(prev.notebookPageImages ?? {}),
                                    [pageNumber]: (
                                      prev.notebookPageImages?.[pageNumber] ?? []
                                    ).map((it) =>
                                      it.id === imgItem.id
                                        ? {...it, format: {...fmt, wrapMode: 'in-front'}}
                                        : it
                                    ),
                                  },
                                }))
                              }
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-[#D93025]/15 hover:text-[#D93025] cursor-pointer"
                            >
                              In front
                            </button>
                          </div>
                        );
                      })}

                  {/* In-Front-of-Text Notebook Images (opaque layer above notebook text; text under it is not selectable) */}
                  {(docState.notebookPageImages?.[pageNumber] ?? []).some(
                    (imgItem) => normalizeImageFormat(imgItem.format).wrapMode === 'in-front'
                  ) && (
                    <div
                      data-notebook-front-image-layer="true"
                      className="pointer-events-none absolute inset-0"
                      style={{zIndex: 24}}
                    >
                      {(docState.notebookPageImages?.[pageNumber] ?? [])
                        .filter(
                          (imgItem) =>
                            normalizeImageFormat(imgItem.format).wrapMode === 'in-front'
                        )
                        .map((imgItem, idx) => {
                          const fmt = normalizeImageFormat(imgItem.format);
                          const cssFilter = buildImageCssFilter(fmt);
                          const frame = getImageFrameStyles(fmt);
                          const align = imgItem.align ?? 'center';
                          const leftPct =
                            align === 'left'
                              ? 4
                              : align === 'right'
                                ? Math.max(4, 96 - (imgItem.widthPct ?? 52))
                                : Math.max(4, (100 - (imgItem.widthPct ?? 52)) / 2);
                          return (
                            <div
                              key={imgItem.id}
                              onPointerDown={(e) => e.stopPropagation()}
                              style={{
                                position: 'absolute',
                                left: `${leftPct}%`,
                                top: `${10 + idx * 24}%`,
                                width: `${Math.max(20, Math.min(92, imgItem.widthPct ?? 52))}%`,
                                border: fmt.framePreset === 'none' ? undefined : frame.border,
                                borderRadius: frame.borderRadius,
                                boxShadow: fmt.framePreset === 'none' ? undefined : frame.boxShadow,
                                padding: fmt.framePreset === 'none' ? undefined : frame.padding,
                                background:
                                  fmt.framePreset === 'none' ||
                                  frame.backgroundColor === 'transparent'
                                    ? 'transparent'
                                    : frame.backgroundColor,
                                opacity: fmt.opacity,
                              }}
                              className="pointer-events-auto select-none overflow-hidden"
                            >
                              <img
                                src={imgItem.dataUrl}
                                alt={fmt.altText || 'In front image'}
                                draggable={false}
                                onDragStart={(e) => e.preventDefault()}
                                style={{
                                  filter: cssFilter === 'none' ? undefined : cssFilter,
                                }}
                                className="w-full h-auto block select-none"
                              />
                              {!readOnlyOriginal && onPatchDocState && (
                                <div className="flex items-center justify-between gap-1 px-1.5 py-1 bg-white/95 dark:bg-[#151C28]/95 border-t border-black/10 text-[10px]">
                                  <span className="font-medium text-[#D93025]">In front</span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPatchDocState((prev) => ({
                                          ...prev,
                                          notebookPageImages: {
                                            ...(prev.notebookPageImages ?? {}),
                                            [pageNumber]: (
                                              prev.notebookPageImages?.[pageNumber] ?? []
                                            ).map((it) =>
                                              it.id === imgItem.id
                                                ? {...it, format: {...fmt, wrapMode: 'behind'}}
                                                : it
                                            ),
                                          },
                                        }))
                                      }
                                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-[#D93025]/15 cursor-pointer"
                                    >
                                      Behind
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPatchDocState((prev) => ({
                                          ...prev,
                                          notebookPageImages: {
                                            ...(prev.notebookPageImages ?? {}),
                                            [pageNumber]: (
                                              prev.notebookPageImages?.[pageNumber] ?? []
                                            ).map((it) =>
                                              it.id === imgItem.id
                                                ? {...it, format: {...fmt, wrapMode: 'inline'}}
                                                : it
                                            ),
                                          },
                                        }))
                                      }
                                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-[#D93025]/15 cursor-pointer"
                                    >
                                      Inline
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {visibleBlocksWithMeta.length > 0 ? (
                    visibleBlocksWithMeta.map(
                      ({block, collapsedCount}, vIdx) =>
                        renderBlock(block, vIdx, collapsedCount)
                    )
                  ) : (
                    <p
                      style={{
                        fontSize: `${typo.body.fontSizePx}px`,
                        lineHeight: `${unit}px`,
                        color: mutedTextColor,
                      }}
                      className="italic"
                    >
                      No text or images found on Page {pageNumber}.
                    </p>
                  )}

                  {/* Normal-flow page tables (pasted on page or synced from Original View) */}
                  {(docState.notebookPageTables?.[pageNumber] ?? []).map(
                    (tbl) => (
                      <div
                        key={tbl.id}
                        data-notebook-flow-table="true"
                        className="relative w-full mt-3"
                      >
                        <EditableTableBlock
                          table={tbl}
                          readOnly={readOnlyOriginal || !onPatchDocState}
                          isDark={isDarkPaper}
                          inkColor={resolvedInkColor}
                          paperColor={resolvedPaperColor}
                          borderColor={effectiveTheme.lineColor}
                          fontSizePx={Math.max(
                            11,
                            Math.round(typo.body.fontSizePx * 0.9)
                          )}
                          onChange={(nextTbl) =>
                            handleUpdatePageTable(tbl.id, nextTbl)
                          }
                          onDelete={() => handleDeletePageTable(tbl.id)}
                          onCreateChartFromTable={
                            onCreateChartFromTable
                              ? (chart) => onCreateChartFromTable(chart, pageNumber)
                              : undefined
                          }
                          onCreateDiagramFromTable={
                            onCreateDiagramFromTable
                              ? (diagram) => onCreateDiagramFromTable(diagram, pageNumber)
                              : undefined
                          }
                        />
                      </div>
                    )
                  )}
                  {!hideAnnotations &&
                    annotations
                      .filter(
                        (a) =>
                          a.pageNumber === pageNumber &&
                          a.tool === 'table' &&
                          a.tableData
                      )
                      .map((ann) => (
                        <div
                          key={ann.id}
                          data-notebook-flow-table="true"
                          className="relative w-full mt-3"
                        >
                          <EditableTableBlock
                            table={ann.tableData!}
                            readOnly={readOnlyOriginal}
                            isDark={isDarkPaper}
                            inkColor={resolvedInkColor}
                            paperColor={resolvedPaperColor}
                            borderColor={effectiveTheme.lineColor}
                            fontSizePx={Math.max(
                              11,
                              Math.round(typo.body.fontSizePx * 0.9)
                            )}
                            onChange={(nextTbl) =>
                              onUpdateAnnotation(ann.id, {tableData: nextTbl})
                            }
                            onDelete={() => onDeleteAnnotation(ann.id)}
                            onCreateChartFromTable={
                              onCreateChartFromTable
                                ? (chart) => onCreateChartFromTable(chart, pageNumber)
                                : undefined
                            }
                            onCreateDiagramFromTable={
                              onCreateDiagramFromTable
                                ? (diagram) => onCreateDiagramFromTable(diagram, pageNumber)
                                : undefined
                            }
                          />
                        </div>
                      ))}
                </article>
              </div>

              {/* Bottom Cornell Summary Band locked to --nb-unit */}
              <div
                style={{
                  borderTop: `2px solid ${resolvedMarginRgba}`,
                  marginTop: `${unit}px`,
                }}
              >
                <div
                  style={{
                    lineHeight: `${unit}px`,
                    fontSize: `${Math.max(10, Math.round(typo.caption.fontSizePx))}px`,
                    color: effectiveTheme.marginColor,
                  }}
                  className="uppercase tracking-wider font-semibold select-none"
                >
                  Page {pageNumber} Summary
                </div>
                <textarea
                  value={docState.cornellSummaries[pageNumber] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    onPatchDocState?.((prev) => ({
                      ...prev,
                      cornellSummaries: {
                        ...prev.cornellSummaries,
                        [pageNumber]: val,
                      },
                    }));
                  }}
                  placeholder="Summarise this page in 2–3 lines..."
                  rows={3}
                  style={{
                    position: 'relative',
                    top: `${typo.body.baselineShiftPx}px`,
                    lineHeight: `${unit}px`,
                    fontSize: `${typo.body.fontSizePx}px`,
                    fontFamily: isHandwritingFont(effectiveTheme.fontFamily)
                      ? bodyFontCss
                      : 'var(--font-handwriting)',
                    color: resolvedInkColor,
                    paddingTop: 0,
                    paddingBottom: 0,
                  }}
                  className={`w-full bg-transparent resize-y focus:outline-none ${
                    isDarkPaper ? 'placeholder:text-[#CBD5E1]/75' : 'placeholder:opacity-55'
                  }`}
                />
              </div>
            </div>
          ) : (
            /* STANDARD / TWO-COLUMN REFLOW ARTICLE — EVERY child snaps strictly to --nb-unit */
            <article
              ref={contentRef}
              tabIndex={-1}
              data-selection-mode={selectionMode}
              data-markup-tool={isTextMarkupTool ? activeTool : undefined}
              onPaste={(e) => {
                if (
                  (e.target as HTMLElement | null)?.tagName === 'TEXTAREA' ||
                  (e.target as HTMLElement | null)?.tagName === 'INPUT'
                ) {
                  return;
                }
                tryHandleStructuredTablePaste(e);
              }}
              onPointerDown={handleCustomContentPointerDown}
              onPointerMove={handleCustomContentPointerMove}
              onPointerUp={handleCustomContentPointerUp}
              onPointerCancel={handleCustomContentPointerUp}
              className="relative ff-nb-text-surface focus:outline-none"
              style={{
                ['--nb-unit' as string]: `${unit}px`,
                touchAction: holdHighlightPreview ? 'none' : undefined,
                ...(isTwoCol
                  ? {
                      columnCount: 2,
                      columnGap: `${Math.round(unit * 1.5)}px`,
                      columnRule: `1px solid ${resolvedLineRgba}`,
                    }
                  : {}),
              }}
            >
              {visibleBlocksWithMeta.length > 0 ? (
                visibleBlocksWithMeta.map(({block, collapsedCount}, vIdx) =>
                  renderBlock(block, vIdx, collapsedCount)
                )
              ) : (
                <p
                  style={{
                    fontSize: `${typo.body.fontSizePx}px`,
                    lineHeight: `${unit}px`,
                    color: mutedTextColor,
                  }}
                  className="italic"
                >
                  No text or images found on Page {pageNumber}.
                </p>
              )}

              {/* Normal-flow page tables (pasted on page or synced from Original View) */}
              {(docState.notebookPageTables?.[pageNumber] ?? []).map((tbl) => (
                <div
                  key={tbl.id}
                  data-notebook-flow-table="true"
                  className="relative w-full mt-3"
                >
                  <EditableTableBlock
                    table={tbl}
                    readOnly={readOnlyOriginal || !onPatchDocState}
                    isDark={isDarkPaper}
                    inkColor={resolvedInkColor}
                    paperColor={resolvedPaperColor}
                    borderColor={effectiveTheme.lineColor}
                    fontSizePx={Math.max(
                      11,
                      Math.round(typo.body.fontSizePx * 0.9)
                    )}
                    onChange={(nextTbl) =>
                      handleUpdatePageTable(tbl.id, nextTbl)
                    }
                    onDelete={() => handleDeletePageTable(tbl.id)}
                    onCreateChartFromTable={
                      onCreateChartFromTable
                        ? (chart) => onCreateChartFromTable(chart, pageNumber)
                        : undefined
                    }
                    onCreateDiagramFromTable={
                      onCreateDiagramFromTable
                        ? (diagram) => onCreateDiagramFromTable(diagram, pageNumber)
                        : undefined
                    }
                  />
                </div>
              ))}
              {!hideAnnotations &&
                annotations
                  .filter(
                    (a) =>
                      a.pageNumber === pageNumber &&
                      a.tool === 'table' &&
                      a.tableData
                  )
                  .map((ann) => (
                    <div
                      key={ann.id}
                      data-notebook-flow-table="true"
                      className="relative w-full mt-3"
                    >
                      <EditableTableBlock
                        table={ann.tableData!}
                        readOnly={readOnlyOriginal}
                        isDark={isDarkPaper}
                        inkColor={resolvedInkColor}
                        paperColor={resolvedPaperColor}
                        borderColor={effectiveTheme.lineColor}
                        fontSizePx={Math.max(
                          11,
                          Math.round(typo.body.fontSizePx * 0.9)
                        )}
                        onChange={(nextTbl) =>
                          onUpdateAnnotation(ann.id, {tableData: nextTbl})
                        }
                        onDelete={() => onDeleteAnnotation(ann.id)}
                        onCreateChartFromTable={
                          onCreateChartFromTable
                            ? (chart) => onCreateChartFromTable(chart, pageNumber)
                            : undefined
                        }
                        onCreateDiagramFromTable={
                          onCreateDiagramFromTable
                            ? (diagram) => onCreateDiagramFromTable(diagram, pageNumber)
                            : undefined
                        }
                      />
                    </div>
                  ))}

              {/* Normal-flow Notebook Charts (Run 3C) */}
              {(docState.notebookPageCharts?.[pageNumber] ?? []).map((chart) => {
                const svg = renderChartToSvg(chart, 520, 290, isDarkPaper);
                const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
                return (
                  <div
                    key={chart.id}
                    data-notebook-flow-chart="true"
                    className="group/nbchart relative w-full mt-4 bg-transparent"
                  >
                    <img
                      src={src}
                      alt={chart.title || 'Chart'}
                      className="w-full h-auto block"
                    />
                    {!readOnlyOriginal && onPatchDocState && (
                      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover/nbchart:opacity-100 transition-opacity">
                        {onEditNotebookChart && (
                          <button
                            type="button"
                            onClick={() => onEditNotebookChart(pageNumber, chart)}
                            className="px-2 py-1 rounded bg-white/95 dark:bg-[#18202F] border border-slate-200 dark:border-slate-700 text-[10px] font-medium shadow-xs cursor-pointer"
                          >
                            Edit Chart
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onPatchDocState((prev) => {
                              const list = (
                                prev.notebookPageCharts?.[pageNumber] ?? []
                              ).filter((c) => c.id !== chart.id);
                              const nextMap = {
                                ...(prev.notebookPageCharts ?? {}),
                              };
                              if (list.length === 0) delete nextMap[pageNumber];
                              else nextMap[pageNumber] = list;
                              return {...prev, notebookPageCharts: nextMap};
                            });
                          }}
                          className="p-1 rounded bg-[#D93025] text-white shadow-xs cursor-pointer"
                          aria-label="Delete chart"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Normal-flow Notebook Diagrams (Run 5A) */}
              {(docState.notebookPageDiagrams?.[pageNumber] ?? []).map((diagram) => {
                const svg = renderDiagramToSvg(diagram, 560, 320, isDarkPaper);
                const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
                return (
                  <div
                    key={diagram.id}
                    data-notebook-flow-diagram="true"
                    className="group/nbdiag relative w-full mt-4 bg-transparent"
                  >
                    <img
                      src={src}
                      alt={diagram.title || 'Diagram'}
                      className="w-full h-auto block"
                    />
                    {!readOnlyOriginal && onPatchDocState && (
                      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover/nbdiag:opacity-100 transition-opacity">
                        {onEditNotebookDiagram && (
                          <button
                            type="button"
                            onClick={() => onEditNotebookDiagram(pageNumber, diagram)}
                            className="px-2 py-1 rounded bg-white/95 dark:bg-[#18202F] border border-slate-200 dark:border-slate-700 text-[10px] font-medium shadow-xs cursor-pointer"
                          >
                            Edit Diagram
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onPatchDocState((prev) => {
                              const list = (
                                prev.notebookPageDiagrams?.[pageNumber] ?? []
                              ).filter((d) => d.id !== diagram.id);
                              const nextMap = {
                                ...(prev.notebookPageDiagrams ?? {}),
                              };
                              if (list.length === 0) delete nextMap[pageNumber];
                              else nextMap[pageNumber] = list;
                              return {...prev, notebookPageDiagrams: nextMap};
                            });
                          }}
                          className="p-1 rounded bg-[#D93025] text-white shadow-xs cursor-pointer"
                          aria-label="Delete diagram"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Normal-flow Notebook Images (Inline / Top-Bottom wrap modes) */}
              {(docState.notebookPageImages?.[pageNumber] ?? [])
                .filter((imgItem) => {
                  const m = normalizeImageFormat(imgItem.format).wrapMode;
                  return m !== 'behind' && m !== 'in-front';
                })
                .map((imgItem) => {
                const fmt = normalizeImageFormat(imgItem.format);
                const cssFilter = buildImageCssFilter(fmt);
                const frame = getImageFrameStyles(fmt);
                const align = imgItem.align ?? 'center';
                const alignClass =
                  align === 'left'
                    ? 'items-start'
                    : align === 'right'
                      ? 'items-end'
                      : 'items-center';
                const tf: string[] = [];
                if (fmt.rotation) tf.push(`rotate(${fmt.rotation}deg)`);
                if (fmt.flipH) tf.push('scaleX(-1)');
                if (fmt.flipV) tf.push('scaleY(-1)');
                const patchNbImage = (
                  patch: Partial<{
                    widthPct: number;
                    align: 'left' | 'center' | 'right';
                    format: typeof fmt;
                  }>
                ) => {
                  if (!onPatchDocState) return;
                  onPatchDocState((prev) => {
                    const list = (
                      prev.notebookPageImages?.[pageNumber] ?? []
                    ).map((it) =>
                      it.id === imgItem.id ? {...it, ...patch} : it
                    );
                    return {
                      ...prev,
                      notebookPageImages: {
                        ...(prev.notebookPageImages ?? {}),
                        [pageNumber]: list,
                      },
                    };
                  });
                };
                return (
                  <figure
                    key={imgItem.id}
                    data-notebook-flow-image="true"
                    className={`group/nbimg relative my-4 flex flex-col ${alignClass}`}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <div
                      style={{
                        width: `${Math.max(20, Math.min(100, imgItem.widthPct ?? 68))}%`,
                        border: frame.border,
                        borderRadius: frame.borderRadius,
                        boxShadow: frame.boxShadow,
                        padding: frame.padding,
                        background: frame.backgroundColor,
                        opacity: fmt.opacity,
                        transform: tf.length > 0 ? tf.join(' ') : undefined,
                        overflow: 'hidden',
                      }}
                    >
                      <img
                        src={imgItem.dataUrl}
                        alt={fmt.altText || 'Inserted image'}
                        draggable={false}
                        onDragStart={(e) => e.preventDefault()}
                        style={{
                          filter: cssFilter === 'none' ? undefined : cssFilter,
                        }}
                        className="w-full h-auto block select-none"
                      />
                    </div>
                    {!readOnlyOriginal && onPatchDocState ? (
                      <input
                        type="text"
                        value={fmt.caption ?? ''}
                        onPointerDown={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          patchNbImage({format: {...fmt, caption: e.target.value}})
                        }
                        placeholder="Add caption…"
                        className="mt-1 w-full max-w-[320px] bg-transparent text-[11px] italic opacity-80 focus:opacity-100 text-center focus:outline-none border-b border-transparent focus:border-[#D93025]"
                      />
                    ) : (
                      fmt.caption && (
                        <figcaption className="mt-1 text-[11px] italic opacity-75 text-center">
                          {fmt.caption}
                        </figcaption>
                      )
                    )}
                    {!readOnlyOriginal && onPatchDocState && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1 rounded-lg border border-black/10 dark:border-white/15 bg-white/90 dark:bg-[#151C28]/90 px-1.5 py-0.5 text-[10px] shadow-xs">
                        <button
                          type="button"
                          onClick={() => patchNbImage({align: 'left'})}
                          title="Align left"
                          className={`p-1 rounded cursor-pointer ${align === 'left' ? 'bg-[#D93025]/15 text-[#D93025]' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}
                        >
                          <AlignLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => patchNbImage({align: 'center'})}
                          title="Align center"
                          className={`p-1 rounded cursor-pointer ${align === 'center' ? 'bg-[#D93025]/15 text-[#D93025]' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}
                        >
                          <AlignCenter className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => patchNbImage({align: 'right'})}
                          title="Align right"
                          className={`p-1 rounded cursor-pointer ${align === 'right' ? 'bg-[#D93025]/15 text-[#D93025]' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}
                        >
                          <AlignRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchNbImage({
                              widthPct: Math.max(20, (imgItem.widthPct ?? 68) - 10),
                            })
                          }
                          title="Smaller"
                          className="px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 font-mono cursor-pointer"
                        >
                          −
                        </button>
                        <span className="font-mono tabular-nums opacity-70">
                          {Math.round(imgItem.widthPct ?? 68)}%
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patchNbImage({
                              widthPct: Math.min(100, (imgItem.widthPct ?? 68) + 10),
                            })
                          }
                          title="Larger"
                          className="px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 font-mono cursor-pointer"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchNbImage({
                              format: {...fmt, wrapMode: 'behind'},
                            })
                          }
                          title="Send image behind text (multiply blend)"
                          className="px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          Behind
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchNbImage({
                              format: {...fmt, wrapMode: 'in-front'},
                            })
                          }
                          title="Bring image in front of text"
                          className="px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          In front
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchNbImage({
                              format: {
                                ...fmt,
                                rotation: (fmt.rotation + 90) % 360,
                              },
                            })
                          }
                          title="Rotate 90°"
                          className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onPatchDocState((prev) => {
                              const list = (
                                prev.notebookPageImages?.[pageNumber] ?? []
                              ).filter((i) => i.id !== imgItem.id);
                              const nextMap = {
                                ...(prev.notebookPageImages ?? {}),
                              };
                              if (list.length === 0) delete nextMap[pageNumber];
                              else nextMap[pageNumber] = list;
                              return {...prev, notebookPageImages: nextMap};
                            });
                          }}
                          className="p-1 rounded text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          aria-label="Delete image"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </figure>
                );
              })}

              {/* Subtle hover-reveal "Add block" margin button — NEVER a permanent white box on ruled lines */}
              {!readOnlyOriginal && Boolean(onPatchDocState) && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    data-hover-add-block="true"
                    onClick={() => {
                      setOnDemandBlocksActive(true);
                      setSlashTriggerCount((c) => c + 1);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-slate-400/50 bg-white/80 dark:bg-[#161E2E]/80 text-[11px] font-medium text-[#5A6578] dark:text-slate-300 opacity-0 group-hover/sheet:opacity-95 focus:opacity-100 focus-visible:opacity-100 hover:border-[#D93025] hover:text-[#D93025] transition-opacity cursor-pointer select-none"
                    title="Add block on demand (or press / on this page)"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add block</span>
                  </button>
                </div>
              )}

              {/* Slash-command structured blocks rendered ONLY when blocks exist or user triggers Add block / '/' */}
              {((docState.notebookPageBlocks?.[pageNumber]?.length ?? 0) > 0 ||
                onDemandBlocksActive) && (
                <div
                  className="mt-2 pt-2 border-t border-black/10 dark:border-white/10"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <NoteBlockEditor
                    compact
                    openSlashTrigger={slashTriggerCount}
                    blocks={docState.notebookPageBlocks?.[pageNumber] ?? []}
                    onChange={(nextBlocks) => {
                      if (!onPatchDocState) return;
                      onPatchDocState((prev) => {
                        const nextMap = {...(prev.notebookPageBlocks ?? {})};
                        if (nextBlocks.length === 0) {
                          delete nextMap[pageNumber];
                        } else {
                          nextMap[pageNumber] = nextBlocks;
                        }
                        return {...prev, notebookPageBlocks: nextMap};
                      });
                    }}
                    currentPage={pageNumber}
                    numPages={numPages ?? pdfDoc.numPages}
                    onJumpToPage={onJumpToPage}
                    darkSurface={isDarkPaper}
                    notebookMode={true}
                    readOnly={Boolean(readOnlyOriginal || !onPatchDocState)}
                    onNotify={onNotify}
                  />
                </div>
              )}
            </article>
          )}
        </div>

        {/* Stylus Doodle Ink Layer (Pointer Events, pressure, palm rejection, text-block anchored!) */}
        {stylusSettings && onCommitStylusStrokes ? (
          <StylusInkLayer
            pageNumber={pageNumber}
            surface="notebook"
            width={sheetSize.w}
            height={sheetSize.h}
            active={stylusActive}
            hidden={hideAnnotations || hideInk}
            isDarkSurface={isDarkPaper}
            performanceMode={performanceMode}
            settings={stylusSettings}
            strokes={stylusStrokes}
            getBlockRects={getReflowBlockRects}
            layoutRevision={`${sheetSize.w}x${sheetSize.h}-${unit}-${effectiveTheme.paperStyle}-${effectiveTheme.pageWidth}-${effectiveTheme.fontFamily}-${docState.collapsedHeadings.join(',')}-${zoomFactor}`}
            onCommitPageStrokes={handleCommitNotebookStylus}
            onPreviewPageStrokes={
              onPreviewStylusStrokes ? handlePreviewNotebookStylus : undefined
            }
            onAutoActivateStylus={onAutoActivateStylus}
            onHint={handleNotebookStylusHint}
            annotations={annotations.filter(
              (a) =>
                a.pageNumber === pageNumber &&
                !a.deleted &&
                !a.locked &&
                a.tool !== 'textEdit'
            )}
            onDeleteAnnotations={(ids) => {
              ids.forEach((id) => onDeleteAnnotation(id));
            }}
            showConvertedInk={handwritingSettings?.keepOriginalInkVisible ?? false}
            autoConvertEnabled={Boolean(
              handwritingSettings?.enabled &&
                handwritingSettings?.mode === 'auto'
            )}
            autoConvertAllowWeak={true}
            autoConvertPauseMs={handwritingSettings?.autoPauseMs ?? 1100}
            inkDisplayMode={handwritingSettings?.displayMode ?? 'raw'}
            ruledLineHeightPx={unit}
            handwritingLanguage={handwritingSettings?.language ?? 'eng'}
            handwritingCaseMode={handwritingSettings?.caseMode ?? 'preserve'}
            quietInkMarkers={quietInkMarkers}
            onQuietMarkerAction={onQuietMarkerAction}
            onInkSizeHint={onInkSizeHint}
            onConvertStrokesToText={
              onConvertStrokesToText
                ? (payload) => {
                    const sheetW = sheetSize.w || sheetRef.current?.clientWidth || 720;
                    const sheetH = sheetSize.h || sheetRef.current?.clientHeight || 960;
                    onConvertStrokesToText({
                      ...payload,
                      surfaceWidth: sheetW,
                      surfaceHeight: sheetH,
                      onAddTextBox: (text, normRect, fontSizePx, meta) => {
                        const newId = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                        const chosenFont = (defaultWritingFont ?? effectiveTheme.fontFamily ?? 'kalam') as import('../types/document').TextEditFontFamily;
                        const matched = matchPageTypography({
                          normY: normRect.y,
                          suggestedFontSizePx: fontSizePx,
                          fallbackFontFamily: chosenFont,
                          fallbackColor: resolvedInkColor,
                          ruledLineHeightPx: unit,
                          surfaceHeight: sheetH,
                          candidates: [
                            {
                              fontFamily: effectiveTheme.fontFamily,
                              fontSize: typo.body.fontSizePx,
                              color: resolvedInkColor,
                              lineHeight: unit / Math.max(10, typo.body.fontSizePx),
                              y: normRect.y,
                            },
                          ],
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
                          coverBgColor: 'transparent',
                          strokeWidth: 1,
                          handwritingWords: meta?.handwritingWords,
                          sourceConversionId: meta?.sourceConversionId,
                          createdAt: Date.now(),
                        });
                      },
                      onMarkConverted: (conversionId, strokeIds) => {
                        const idSet = new Set(strokeIds);
                        handleCommitNotebookStylus(
                          stylusStrokes.map((s) =>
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
        ) : (
          !hideInk &&
          (pageStrokes.length > 0 ||
            liveStroke ||
            notebookDrawMode !== 'none') && (
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              onPointerDown={handleInkPointerDown}
              onPointerMove={handleInkPointerMove}
              onPointerUp={handleInkPointerUp}
              onPointerCancel={handleInkPointerUp}
              className={`absolute inset-0 w-full h-full z-20 ${
                notebookDrawMode === 'pen'
                  ? 'cursor-crosshair touch-none'
                  : notebookDrawMode === 'eraser'
                    ? 'cursor-cell touch-none'
                    : 'pointer-events-none'
              }`}
            >
              {pageStrokes.map((stroke) => (
                <polyline
                  key={stroke.id}
                  fill="none"
                  stroke={stroke.color}
                  strokeWidth={stroke.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  points={stroke.points
                    .map(
                      (p) =>
                        `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`
                    )
                    .join(' ')}
                />
              ))}
              {liveStroke && liveStroke.length > 1 && (
                <polyline
                  fill="none"
                  stroke={notebookPenColor}
                  strokeWidth={notebookPenWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  points={liveStroke
                    .map(
                      (p) =>
                        `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`
                    )
                    .join(' ')}
                />
              )}
            </svg>
          )
        )}

        {/* Editable Converted Text Boxes on Notebook Sheet */}
        {!hideAnnotations &&
          annotations
            .filter((a) => a.pageNumber === pageNumber && a.tool === 'text')
            .map((ann) => {
              const sW = sheetSize.w || sheetRef.current?.clientWidth || 720;
              const sH = sheetSize.h || sheetRef.current?.clientHeight || 960;
              return (
                <div
                  key={ann.id}
                  data-nb-text-annotation-id={ann.id}
                  style={{
                    left: `${Math.max(0, Math.min(96, ann.x * 100))}%`,
                    top: `${Math.max(0, Math.min(96, ann.y * 100))}%`,
                    width: `${Math.max(12, Math.min(92, ann.w * 100))}%`,
                    minHeight: `${Math.max(24, ann.h * sH)}px`,
                    zIndex: 24,
                  }}
                  className="absolute group/nbtxt"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <textarea
                    value={ann.text ?? ''}
                    rows={Math.max(1, (ann.text ?? '').split('\n').length)}
                    onChange={(e) =>
                      onUpdateAnnotation(ann.id, {text: e.target.value})
                    }
                    style={{
                      fontFamily: notebookFontFamilyCss(
                        (ann.fontFamily as NotebookFontFamily) ?? effectiveTheme.fontFamily
                      ),
                      fontSize: `${ann.fontSize ?? typo.body.fontSizePx}px`,
                      color: ann.color || resolvedInkColor,
                      lineHeight: ann.lineHeight ?? unit / Math.max(10, ann.fontSize ?? typo.body.fontSizePx),
                      width: '100%',
                    }}
                    className="block w-full bg-transparent hover:outline hover:outline-1 hover:outline-[#2563EB]/40 focus:outline focus:outline-1 focus:outline-[#2563EB]/80 focus:bg-white/75 dark:focus:bg-[#141B29]/75 rounded-xs px-1 py-0.5 resize-none focus:resize"
                    aria-label="Converted text"
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteAnnotation(ann.id)}
                    className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#D93025] text-white opacity-0 group-hover/nbtxt:opacity-100 focus:opacity-100 flex items-center justify-center text-[10px] shadow cursor-pointer"
                    title="Delete text box"
                    aria-label="Delete text box"
                  >
                    ×
                  </button>
                  <span className="sr-only">
                    {sW}×{sH}
                  </span>
                </div>
              );
            })}

        {/* Movable, Resizable, Collapsible Sticky Notes Layer */}
        {pageStickies.map((sticky) => (
          <StickyNoteCard
            key={sticky.id}
            note={sticky}
            pageWidth={sheetRef.current?.clientWidth || 720}
            pageHeight={sheetRef.current?.clientHeight || 960}
            zoom={1}
            readingFilter={readingFilter}
            interactive={true}
            highlighted={highlightedChangeId === sticky.id}
            onUpdate={(patch) => handleUpdateSticky(sticky.id, patch)}
            onDelete={() => handleDeleteSticky(sticky.id)}
          />
        ))}
      </div>

      {/* Floating Highlight Recolor / Delete Popover (synced with Original PDF annotations) */}
      {activeMarkup && (
        <div
          style={{left: activeMarkup.x, top: activeMarkup.y}}
          onClick={(e) => e.stopPropagation()}
          onMouseUp={(e) => e.stopPropagation()}
          className="absolute z-40 rounded-xl border border-slate-300/80 dark:border-slate-600/80 bg-white dark:bg-[#161E2E] shadow-md px-2 py-1.5 flex flex-wrap items-center gap-1.5 max-w-[260px] ff-popup-enter"
        >
          {MARKER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onUpdateAnnotation(activeMarkup.ann.id, {color: preset.hex});
                setActiveMarkup((prev) =>
                  prev ? {...prev, ann: {...prev.ann, color: preset.hex}} : null
                );
              }}
              style={{backgroundColor: preset.hex}}
              className={`w-5 h-5 rounded-full border border-black/20 cursor-pointer ${
                activeMarkup.ann.color.toLowerCase() === preset.hex.toLowerCase()
                  ? 'ring-2 ring-offset-1 ring-[#D93025]'
                  : ''
              }`}
              title={`Recolor ${preset.label} (${preset.meaning})`}
              aria-label={`Recolor ${preset.label}`}
            />
          ))}
          <label
            className="w-5 h-5 rounded-full border border-dashed border-slate-400 inline-flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-[#D93025] cursor-pointer relative overflow-hidden"
            title="Pick custom recolour"
          >
            +
            <input
              type="color"
              value={activeMarkup.ann.color}
              onChange={(e) => {
                const hex = e.target.value;
                onUpdateAnnotation(activeMarkup.ann.id, {color: hex});
                setActiveMarkup((prev) =>
                  prev ? {...prev, ann: {...prev.ann, color: hex}} : null
                );
              }}
              className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
              aria-label="Custom recolour"
            />
          </label>
          {activeMarkup.ann.comment && (
            <span
              className="max-w-[140px] truncate text-[11px] text-slate-600 dark:text-slate-300 px-1 inline-flex items-center gap-1"
              title={activeMarkup.ann.comment}
            >
              <MessageSquare className="w-3 h-3 text-[#D93025] shrink-0" />
              <span className="truncate">{activeMarkup.ann.comment}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              onDeleteAnnotation(activeMarkup.ann.id);
              setActiveMarkup(null);
            }}
            className="p-1 rounded-md text-slate-500 hover:text-[#DC2626] cursor-pointer"
            title="Remove highlight"
            aria-label="Remove highlight"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveMarkup(null)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Live Touch Hold-to-Highlight Preview (Notebook view — zero popups, silent auto-commit on release) */}
      {holdHighlightPreview && isTextMarkupTool && sheetRef.current && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            mixBlendMode: isDarkPaper ? 'screen' : 'multiply',
          }}
        >
          {holdHighlightPreview.lineRects.map((rect, idx) => {
            const w = sheetRef.current?.clientWidth || metrics.pageWidthPx;
            const h = sheetRef.current?.clientHeight || unit * 22;
            const previewColor =
              activeTool === 'highlight'
                ? activeColor || DEFAULT_MARKER_HEX
                : activeColor;
            return (
              <div
                key={idx}
                className="absolute rounded-[3px]"
                style={{
                  left: `${rect.x * w}px`,
                  top:
                    activeTool === 'underline'
                      ? `${(rect.y + rect.h) * h - 2}px`
                      : activeTool === 'strikethrough'
                        ? `${(rect.y + rect.h * 0.5) * h - 1}px`
                        : `${rect.y * h}px`,
                  width: `${rect.w * w}px`,
                  height:
                    activeTool === 'highlight' ? `${rect.h * h}px` : '2.5px',
                  backgroundColor: previewColor,
                  opacity:
                    activeTool === 'highlight'
                      ? isDarkPaper
                        ? 0.48
                        : 0.65
                      : 0.9,
                }}
              />
            );
          })}
        </div>
      )}

      {/* Custom App Selection Overlay & Draggable Handles (Selection mode: App menu only) */}
      {selectionMode === 'app' &&
        customSelection &&
        activeTool === 'select' &&
        sheetRef.current && (
          <CustomSelectionOverlay
            selection={customSelection}
            pageWidth={sheetRef.current.clientWidth || metrics.pageWidthPx}
            pageHeight={sheetRef.current.clientHeight || unit * 22}
            containerRef={sheetRef}
            onDragHandle={handleCustomNotebookHandleDrag}
          />
        )}

      {/* Compact Glassmorphic Text Selection Pop-up (same actions as Original PDF view) */}
      {pendingSelection &&
        activeTool === 'select' &&
        selectionMode !== 'browser' && (
          <TextSelectionPopup
            anchor={pendingSelection.anchor}
            readingFilter={readingFilter}
            selectedText={pendingSelection.text}
            estimatedFontSizePt={Math.round(metrics.bodyFontSizePx)}
            defaultHighlightColor={activeColor}
            selectionMode={selectionMode}
            inputKind={pendingSelection.inputKind}
            platform={detectPlatform()}
            onRequestReposition={handleRepositionPopup}
            onHighlight={(colorHex) => {
              createSyncedMarkup(pendingSelection.text, 'highlight', colorHex);
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
            }}
            onUnderline={() => {
              createSyncedMarkup(pendingSelection.text, 'underline', '#16A34A');
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
            }}
            onStrikethrough={() => {
              createSyncedMarkup(
                pendingSelection.text,
                'strikethrough',
                '#D93025'
              );
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
            }}
            onComment={(commentText, colorHex) => {
              createSyncedMarkup(
                pendingSelection.text,
                'highlight',
                colorHex,
                commentText
              );
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
            }}
            onCopy={() => {
              if (navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(pendingSelection.text).then(
                  () => onNotify?.('success', 'Copied selected text'),
                  () => onNotify?.('info', 'Could not access clipboard')
                );
              }
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
            }}
            onEditText={() => {
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
              onNotify?.(
                'info',
                'Switch to Original PDF to cover & retype PDF text',
                'Notebook view is view-only reflow and never alters the PDF file.'
              );
            }}
            onAddToNotes={() => {
              onAddSelectionToNotes(pendingSelection.text, pageNumber);
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
            }}
            onMakeQuestion={() => {
              onMakeSelectionQuestion(pendingSelection.text, pageNumber);
              clearBrowserSelection();
              setCustomSelection(null);
              setPendingSelection(null);
            }}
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
                    const sheet = sheetRef.current;
                    const anchorRect =
                      extractSelectionViewportAnchor() ??
                      (sheet
                        ? (() => {
                            const sr = sheet.getBoundingClientRect();
                            return {
                              left: sr.left + Math.max(0, pendingSelection.anchor.x - 40),
                              top: sr.top + pendingSelection.anchor.topY,
                              right: sr.left + Math.min(sr.width, pendingSelection.anchor.x + 40),
                              bottom: sr.top + pendingSelection.anchor.bottomY,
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

      {/* Optional Doodle Border overlay for Notebook feel */}
      {doodleBorder !== 'none' && (
        <div
          data-doodle-border={doodleBorder}
          className={`pointer-events-none absolute inset-2 z-10 rounded-lg ${
            doodleBorder === 'hand-drawn'
              ? 'border-2 border-dashed border-amber-700/35 dark:border-amber-300/30'
              : doodleBorder === 'notebook-dots'
                ? 'border-2 border-dotted border-slate-400/55 dark:border-slate-500/45'
                : doodleBorder === 'corners'
                  ? 'border border-double border-rose-500/35 dark:border-rose-400/30'
                  : 'border-2 border-amber-600/25 dark:border-amber-400/25 ring-2 ring-inset ring-amber-500/10'
          }`}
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

      {/* Advanced Studio: Interactive draggable/resizable ribbon & movable stickers/headings above writing & ink */}
      {(studio || (studioDecorations && studioDecorations.length > 0)) && (
        <NotebookPaperDecorLayer
          studio={studio}
          pageNumber={pageNumber}
          decorations={studioDecorations ?? []}
          drawMode={stylusActive || notebookDrawMode === 'pen'}
          onUpdateDecoration={(id, patch) => onUpdateStudioDecoration?.(id, patch)}
          onDeleteDecoration={(id) => onDeleteStudioDecoration?.(id)}
          onPatchRibbon={onPatchStudioRibbon}
        />
      )}

      {/* Notebook-style Draggable Coloured Page-Edge Bookmark Ribbon Tab */}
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

export const NotebookReflowPage = React.memo(NotebookReflowPageInner);

