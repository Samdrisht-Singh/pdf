import {
  ArrowDown,
  ArrowUp,
  Bold,
  BookPlus,
  Check,
  Copy,
  ExternalLink,
  Italic,
  Lock,
  MessageSquare,
  Move,
  Pencil,
  RotateCcw,
  RotateCw,
  Sliders,
  Trash2,
  Underline,
  Unlock,
  X,
} from 'lucide-react';
import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {clampPopoverPosition} from '../utils/viewportPopover';
import {renderChartToSvg} from '../engines/chartEngine';
import {renderDiagramToSvg} from '../engines/diagramEngine';
import {recordUserCorrection} from '../engines/handwritingLexiconEngine';
import {sanitizeSafeUrl} from '../utils/safeUrl';
import {recordPenDebugEvent, recordPenDebugMove, recordPenDebugStroke} from '../utils/penDebugLog';
import {
  DEFAULT_IMAGE_FORMAT,
  buildImageCssFilter,
  computeAspectLockedDimensions,
  getImageFrameStyles,
  normalizeImageFormat,
} from '../engines/imageFormatEngine';
import {
  computeNonOverlappingTextOffsets,
  DEFAULT_TEXT_EDIT_FORMAT,
  estimateWrappedTextHeight,
  getCssFontFamily,
  groupLinesIntoParagraphBlocks,
  type GroupedPdfTextBlock,
  type GroupedPdfTextLine,
  type TextBlockLayoutInput,
} from '../engines/pdfTextEditEngine';
import {
  computeSelectionPopupPosition,
  MARKER_PRESETS,
  pdfQuadToViewport,
  type ProjectedQuad,
  type ViewportTransformLike,
} from '../engines/textSelectionGeometry';
import {
  arePageShiftsEqual,
  computeActivePageShifts,
  getCumulativeShiftAtY,
} from '../engines/pageReflowShiftEngine';
import {detectAndParsePastedTable} from '../engines/tablePasteEngine';
import {
  applyContinuousBufferEdits,
  buildContinuousTextBuffer,
  countTextLines,
  formatSelectedLineCount,
  hitTestMarqueeTextItems,
  normalizeRect,
} from '../engines/textMultiSelectEngine';
import {
  computeMarginStickyPosition,
  STICKY_COLOR_PRESETS,
} from '../engines/stickyNotesEngine';
import {EditableTableBlock} from './EditableTableBlock';
import {StickyNoteCard} from './StickyNoteCard';
import type {
  AnnotationTool,
  ChartData,
  DiagramData,
  NormalizedPoint,
  OriginalPageReflowShift,
  PdfAnnotation,
  ReadingFilter,
  StampKind,
  TextEditFormatStyle,
} from '../types/document';

interface AnnotationLayerProps {
  pageNumber: number;
  width: number;
  height: number;
  viewport: ViewportTransformLike | null;
  scale: number;
  readingFilter: ReadingFilter;
  annotations: PdfAnnotation[];
  hideAnnotations: boolean;
  activeTool: AnnotationTool;
  activeColor: string;
  strokeWidth: number;
  fontSize: number;
  activeStamp: StampKind;
  pendingImageDataUrl: string | null;
  pendingImageAspect: number; // width / height
  selectedMarkupId: string | null;
  onSelectMarkup: (id: string | null) => void;
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onDeleteAnnotations?: (ids: string[]) => void;
  onConsumePendingPlacement?: () => void;
  groupedLines?: GroupedPdfTextLine[];
  sampleBackgroundColor?: (boxCssPx: {
    x: number;
    y: number;
    w: number;
    h: number;
  }) => string;
  selectedTextAnnotationId?: string | null;
  onSelectTextAnnotation?: (id: string | null) => void;
  textEditFormat?: TextEditFormatStyle;
  formatPainterStyle?: TextEditFormatStyle | null;
  onApplyFormatPainter?: (id: string) => void;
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
  onJumpToPage?: (pageNumber: number) => void;
  stickyStartCollapsed?: boolean;
  stickyShowConnectors?: boolean;
  stickyAllowShadowTilt?: boolean;
  highlightedChangeId?: string | null;
  experimentalOriginalPushDown?: boolean;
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
  onSendHighlightToNote?: (text: string, pageNumber: number) => void;
  /** Enable drag-to-highlight/underline/strikethrough on notebook/template pages (no PDF text layer) */
  allowFreehandTextMarkup?: boolean;
  /** Configured highlighter opacity (0.2..0.85) */
  highlightOpacity?: number;
  /** When true (default), touch fingers pan/pinch instead of drawing ink */
  palmRejection?: boolean;
  /** When true, touch fingers may draw freehand ink */
  fingerDraws?: boolean;
  onNotify?: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}

interface DraftState {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  points: NormalizedPoint[];
}

export function getProjectedQuadsForAnnotation(
  ann: PdfAnnotation,
  viewport: ViewportTransformLike | null,
  width: number,
  height: number
): ProjectedQuad[] {
  if (ann.pdfQuads && ann.pdfQuads.length > 0 && viewport) {
    return ann.pdfQuads
      .filter((q) => q.length >= 8)
      .map((q) => pdfQuadToViewport(q, viewport));
  }
  if (ann.rects && ann.rects.length > 0) {
    return ann.rects.map((r) => {
      const x = r.x * width;
      const y = r.y * height;
      const w = Math.max(2, r.w * width);
      const h = Math.max(2, r.h * height);
      const tl: [number, number] = [x, y];
      const tr: [number, number] = [x + w, y];
      const bl: [number, number] = [x, y + h];
      const br: [number, number] = [x + w, y + h];
      return {points: [tl, tr, br, bl], box: {x, y, w, h}, tl, tr, bl, br};
    });
  }
  const x = ann.x * width;
  const y = ann.y * height;
  const w = Math.max(2, ann.w * width);
  const h = Math.max(2, ann.h * height);
  const tl: [number, number] = [x, y];
  const tr: [number, number] = [x + w, y];
  const bl: [number, number] = [x, y + h];
  const br: [number, number] = [x + w, y + h];
  return [{points: [tl, tr, br, bl], box: {x, y, w, h}, tl, tr, bl, br}];
}

// Shared cross-page clipboard for Ctrl+C / Ctrl+V annotation copy/paste.
let sharedAnnotationClipboard: PdfAnnotation | null = null;

export const AnnotationLayer: React.FC<AnnotationLayerProps> = ({
  pageNumber,
  width,
  height,
  viewport,
  scale,
  readingFilter,
  annotations,
  hideAnnotations,
  activeTool,
  activeColor,
  strokeWidth,
  fontSize,
  activeStamp,
  pendingImageDataUrl,
  pendingImageAspect,
  selectedMarkupId,
  onSelectMarkup,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDeleteAnnotations,
  onConsumePendingPlacement,
  groupedLines = [],
  sampleBackgroundColor,
  selectedTextAnnotationId = null,
  onSelectTextAnnotation,
  textEditFormat = DEFAULT_TEXT_EDIT_FORMAT,
  formatPainterStyle = null,
  onApplyFormatPainter,
  onRecordTextEditHistory,
  onJumpToPage,
  stickyStartCollapsed = true,
  stickyShowConnectors = true,
  stickyAllowShadowTilt = true,
  highlightedChangeId = null,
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
  onSendHighlightToNote,
  allowFreehandTextMarkup = false,
  highlightOpacity,
  palmRejection = true,
  fingerDraws = false,
  onNotify,
}) => {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const markupPopoverRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const [editingNote, setEditingNote] = useState<{
    x: number;
    y: number;
    title?: string;
    value: string;
    color?: string;
  } | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [openCommentCardId, setOpenCommentCardId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditDraft, setInlineEditDraft] = useState('');
  const [wordAltMenu, setWordAltMenu] = useState<{
    annId: string;
    wordId: string;
    wordText: string;
    alternatives: Array<{text: string; confidence: number}>;
    left: number;
    top: number;
  } | null>(null);
  const wordLongPressTimerRef = useRef<number | null>(null);
  const [selectedParagraphBlockIds, setSelectedParagraphBlockIds] = useState<
    string[]
  >([]);
  const [textMarquee, setTextMarquee] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const [continuousEditor, setContinuousEditor] = useState<{
    annotationIds: string[];
    draft: string;
  } | null>(null);

  const [moving, setMoving] = useState<{
    id: string;
    pointerId?: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origX2?: number;
    origY2?: number;
    hasDragged?: boolean;
  } | null>(null);
  const [resizing, setResizing] = useState<{
    id: string;
    pointerId?: number;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);
  const [rotating, setRotating] = useState<{
    id: string;
    pointerId?: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const onTouchPtrDown = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        activeTouchIdsRef.current.add(ev.pointerId);
      }
    };
    const onTouchPtrEnd = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        activeTouchIdsRef.current.delete(ev.pointerId);
      }
    };
    const onBlurClear = () => {
      activeTouchIdsRef.current.clear();
    };
    window.addEventListener('pointerdown', onTouchPtrDown, true);
    window.addEventListener('pointerup', onTouchPtrEnd, true);
    window.addEventListener('pointercancel', onTouchPtrEnd, true);
    window.addEventListener('blur', onBlurClear);
    return () => {
      window.removeEventListener('pointerdown', onTouchPtrDown, true);
      window.removeEventListener('pointerup', onTouchPtrEnd, true);
      window.removeEventListener('pointercancel', onTouchPtrEnd, true);
      window.removeEventListener('blur', onBlurClear);
    };
  }, []);

  // Ephemeral zero-lag preview transform during drag / resize / rotate.
  // Updated via RAF without calling onUpdateAnnotation until pointerup!
  const [liveTransform, setLiveTransform] = useState<{
    id: string;
    x?: number;
    y?: number;
    w?: number;
    h?: number;
    rotation?: number;
    x2?: number;
    y2?: number;
  } | null>(null);
  const liveTransformRef = useRef<{
    id: string;
    x?: number;
    y?: number;
    w?: number;
    h?: number;
    rotation?: number;
    x2?: number;
    y2?: number;
  } | null>(null);
  const dragRafRef = useRef<number>(0);
  const isTransforming = Boolean(moving || resizing || rotating);

  const [measuredTextHeights, setMeasuredTextHeights] = useState<
    Record<string, number>
  >({});
  const textBlockNodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const inlineTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const freshTextEditIdRef = useRef<string | null>(null);

  const pageAnns = useMemo(() => {
    const filtered = annotations.filter(
      (a) =>
        a.pageNumber === pageNumber ||
        (a.tool === 'note' && Boolean(a.pinnedEveryPage))
    );
    return [...filtered].sort((a, b) => {
      const aLock = a.locked ? -1000 : 0;
      const bLock = b.locked ? -1000 : 0;
      return aLock + (a.zOrder ?? 0) - (bLock + (b.zOrder ?? 0));
    });
  }, [annotations, pageNumber]);
  const [contextMenu, setContextMenu] = useState<{
    annId: string;
    x: number;
    y: number;
  } | null>(null);
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);
  const openAnnContextMenu = (e: React.MouseEvent, annId: string) => {
    if (activeTool !== 'select') return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(annId);
    const clamped = clampPopoverPosition({
      anchorRect: {
        left: e.clientX,
        top: e.clientY,
        right: e.clientX,
        bottom: e.clientY,
      },
      popoverWidth: 184,
      estimatedHeight: 240,
      margin: 8,
      gap: 2,
    });
    setContextMenu({annId, x: clamped.left, y: clamped.top});
  };
  const duplicateAnnotation = (ann: PdfAnnotation) => {
    const copyId = makeId();
    const copy: PdfAnnotation = {
      ...ann,
      id: copyId,
      pageNumber,
      locked: false,
      x: Math.min(0.92, ann.x + 0.025),
      y: Math.min(0.92, ann.y + 0.025),
      x2: ann.x2 !== undefined ? Math.min(0.98, ann.x2 + 0.025) : undefined,
      y2: ann.y2 !== undefined ? Math.min(0.98, ann.y2 + 0.025) : undefined,
      zOrder: (ann.zOrder ?? 0) + 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    onAddAnnotation(copy);
    setSelectedId(copyId);
    if ((copy.tool === 'image' || copy.tool === 'signature') && onSelectImageAnnotation) {
      onSelectImageAnnotation(copyId);
    }
  };
  const bringAnnotationToFront = (ann: PdfAnnotation) => {
    const maxZ = pageAnns.reduce((m, a) => Math.max(m, a.zOrder ?? 0), ann.zOrder ?? 0);
    onUpdateAnnotation(ann.id, {zOrder: maxZ + 1, updatedAt: Date.now()});
  };
  const sendAnnotationToBack = (ann: PdfAnnotation) => {
    const minZ = pageAnns.reduce((m, a) => Math.min(m, a.zOrder ?? 0), ann.zOrder ?? 0);
    onUpdateAnnotation(ann.id, {zOrder: Math.max(-20, minZ - 1), updatedAt: Date.now()});
  };
  const effectiveSelectedId =
    selectedTextAnnotationId ?? selectedImageId ?? selectedId;

  const paragraphBlocks = useMemo(() => {
    if (groupedLines.length === 0) return [];
    const sample = groupedLines.find(
      (l) => l.normBox.w > 0.001 && l.normBox.h > 0.001
    );
    const ptW = sample
      ? sample.box.w / sample.normBox.w
      : width / Math.max(0.01, scale);
    const ptH = sample
      ? sample.box.h / sample.normBox.h
      : height / Math.max(0.01, scale);
    return groupLinesIntoParagraphBlocks(groupedLines, ptW, ptH);
  }, [groupedLines, width, height, scale]);

  // Keep active inline textarea auto-sized so wrapped lines never clip or scroll
  useLayoutEffect(() => {
    const ta = inlineTextareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.max(20, ta.scrollHeight)}px`;
  }, [inlineEditId, inlineEditDraft, scale, width, height]);

  const lastReportedShiftsRef = useRef<OriginalPageReflowShift[]>(pageReflowShifts);
  lastReportedShiftsRef.current = pageReflowShifts;
  const onPageReflowShiftsChangeRef = useRef(onPageReflowShiftsChange);
  onPageReflowShiftsChangeRef.current = onPageReflowShiftsChange;

  // Measure rendered text & table overlay heights so lower blocks shift down without overlap
  useLayoutEffect(() => {
    const next: Record<string, number> = {};
    for (const ann of pageAnns) {
      const isInlineImage =
        ann.tool === 'image' &&
        (ann.imageFormat?.wrapMode === 'inline' ||
          ann.imageFormat?.wrapMode === 'top-bottom');
      if (
        ann.tool !== 'textEdit' &&
        ann.tool !== 'text' &&
        ann.tool !== 'table' &&
        !isInlineImage
      ) {
        continue;
      }
      const el = textBlockNodeMapRef.current.get(ann.id);
      if (!el) continue;
      const measured = Math.ceil(el.getBoundingClientRect().height);
      if (measured > 0) {
        next[ann.id] = measured;
      }
    }
    setMeasuredTextHeights((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (prevKeys.length !== nextKeys.length) return next;
      for (const k of nextKeys) {
        if (Math.abs((prev[k] ?? 0) - next[k]) >= 1) return next;
      }
      return prev;
    });

    // Run 2B + 3A: Always compute shifts for inline/top-bottom images (and for
    // text/tables when experimentalOriginalPushDown is enabled), and clear cleanly when removed.
    const hasInlineImage = pageAnns.some(
      (a) =>
        !a.deleted &&
        a.tool === 'image' &&
        (a.imageFormat?.wrapMode === 'inline' ||
          a.imageFormat?.wrapMode === 'top-bottom')
    );
    if (
      height > 20 &&
      (experimentalOriginalPushDown ||
        hasInlineImage ||
        lastReportedShiftsRef.current.length > 0)
    ) {
      const computed = computeActivePageShifts(pageAnns, next, height, {
        includeTextReflow: experimentalOriginalPushDown,
      });
      if (!arePageShiftsEqual(computed, lastReportedShiftsRef.current)) {
        lastReportedShiftsRef.current = computed;
        onPageReflowShiftsChangeRef.current?.(pageNumber, computed);
      }
    }
  }, [
    pageAnns,
    width,
    height,
    scale,
    inlineEditId,
    inlineEditDraft,
    experimentalOriginalPushDown,
    pageNumber,
  ]);

  const handlePasteStructuredTableInEdit = (
    e: React.ClipboardEvent,
    hostAnn?: PdfAnnotation
  ): boolean => {
    const html = e.clipboardData?.getData('text/html') ?? '';
    const text = e.clipboardData?.getData('text/plain') ?? '';
    const parsed = detectAndParsePastedTable({html, text});
    if (!parsed) return false;

    e.preventDefault();
    e.stopPropagation();

    const baseX = hostAnn ? Math.max(0.04, Math.min(0.4, hostAnn.x)) : 0.08;
    const hasHostText = Boolean(
      hostAnn && (inlineEditDraft.trim().length > 0 || (hostAnn.text ?? '').trim().length > 0)
    );
    const baseY = hostAnn
      ? Math.max(
          0.04,
          Math.min(0.84, hasHostText ? hostAnn.y + Math.max(0.04, hostAnn.h) + 0.01 : hostAnn.y)
        )
      : 0.2;
    const tableW = hostAnn
      ? Math.max(0.5, Math.min(0.88, Math.max(hostAnn.w, 0.78)))
      : 0.84;
    const estH = Math.min(0.45, Math.max(0.08, parsed.table.rows.length * 0.038 + 0.02));

    const newTableAnn: PdfAnnotation = {
      id: `tbl-ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageNumber,
      tool: 'table',
      x: baseX,
      y: baseY,
      w: Math.min(0.94 - baseX, tableW),
      h: estH,
      color: hostAnn?.color || '#141B29',
      coverBgColor: hostAnn?.coverBgColor || '#FFFFFF',
      strokeWidth: 1,
      fontSize: Math.max(9, Math.min(13, hostAnn?.fontSize ?? 11)),
      tableData: parsed.table,
      createdAt: Date.now(),
    };
    onAddAnnotation(newTableAnn);
    selectBox(newTableAnn.id, true);
    setInlineEditId(null);

    if (hostAnn && (parsed.beforeText || parsed.afterText)) {
      const merged = [inlineEditDraft, parsed.beforeText, parsed.afterText]
        .filter((s) => s && s.trim().length > 0)
        .join('\n');
      onUpdateAnnotation(hostAnn.id, {text: merged});
    }

    onNotify?.(
      'success',
      'Structured table pasted',
      `${parsed.table.rows.length}×${parsed.table.rows[0]?.length ?? 0} editable table (${parsed.source.toUpperCase()}) inserted`
    );
    return true;
  };

  const textBlockOffsets = useMemo(() => {
    const inputs: TextBlockLayoutInput[] = [];
    for (const ann of pageAnns) {
      if (ann.tool !== 'textEdit' && ann.tool !== 'text') continue;
      const isInline = inlineEditId === ann.id;
      const activeText = isInline ? inlineEditDraft : ann.text ?? '';
      const resolvedLineHeight =
        ann.lineHeight ?? DEFAULT_TEXT_EDIT_FORMAT.lineHeight;

      if (ann.tool === 'textEdit') {
        // Seamless background hide-mask (deleted or empty text, not editing) does not push other text blocks
        if (!isInline && (ann.deleted || activeText.trim().length === 0)) continue;
        const quads = getProjectedQuadsForAnnotation(
          ann,
          viewport,
          width,
          height
        );
        const first = quads[0];
        if (!first) continue;
        const maskPadX = 3;
        const maskPadTop = 3;
        const maskPadBottom = 4;
        const quadsMaxRight = quads.reduce(
          (acc, q) => Math.max(acc, q.box.x + q.box.w),
          first.box.x + first.box.w
        );
        const quadsMinLeft = quads.reduce(
          (acc, q) => Math.min(acc, q.box.x),
          first.box.x
        );
        const quadsMaxBottom = quads.reduce(
          (acc, q) => Math.max(acc, q.box.y + q.box.h),
          first.box.y + first.box.h
        );
        const quadsMinTop = quads.reduce(
          (acc, q) => Math.min(acc, q.box.y),
          first.box.y
        );
        const unionLeft = Math.max(0, quadsMinLeft - maskPadX);
        const unionTop = Math.max(0, quadsMinTop - maskPadTop);
        const unionW = Math.max(
          40,
          Math.min(width - unionLeft, quadsMaxRight - quadsMinLeft + maskPadX * 2)
        );
        const unionH = Math.max(
          18,
          Math.min(
            height - unionTop,
            quadsMaxBottom - quadsMinTop + maskPadTop + maskPadBottom
          )
        );
        const annLeftPx = ann.x * width;
        const annTopPx = ann.y * height;
        const isMovedByUser =
          Math.abs(annLeftPx - quadsMinLeft) > 6 ||
          Math.abs(annTopPx - quadsMinTop) > 6;
        const baseLeft = isMovedByUser ? annLeftPx : unionLeft;
        const baseTop = isMovedByUser ? annTopPx : unionTop;
        const computedPxSize = Math.max(
          8,
          (ann.fontSize ?? 12) * Math.max(0.4, scale)
        );
        const containerW = Math.min(
          Math.max(unionW + 4, ann.w * width + maskPadX * 2, 80),
          Math.max(80, width - baseLeft - 4)
        );
        const minBoxH = Math.max(
          unionH,
          computedPxSize * resolvedLineHeight + maskPadTop + maskPadBottom
        );
        const estimatedH = estimateWrappedTextHeight({
          text: activeText,
          containerWidthPx: containerW,
          fontSizePx: computedPxSize,
          lineHeight: resolvedLineHeight,
          minHeightPx: minBoxH,
          paddingYPx: maskPadTop + maskPadBottom,
        });
        const finalH = isInline
          ? Math.max(estimatedH, measuredTextHeights[ann.id] ?? 0)
          : measuredTextHeights[ann.id] ?? estimatedH;
        inputs.push({
          id: ann.id,
          left: baseLeft,
          top: baseTop,
          width: containerW,
          height: finalH,
        });
      } else {
        const baseLeft = ann.x * width;
        const baseTop = ann.y * height;
        const computedPxSize = Math.max(
          9,
          (ann.fontSize ?? 13) * Math.max(0.45, scale)
        );
        const containerW = Math.min(
          Math.max(96, ann.w * width),
          Math.max(96, width - baseLeft - 6)
        );
        const minBoxH = Math.max(24, ann.h * height);
        const estimatedH = estimateWrappedTextHeight({
          text: activeText,
          containerWidthPx: containerW,
          fontSizePx: computedPxSize,
          lineHeight: resolvedLineHeight,
          minHeightPx: minBoxH,
          paddingYPx: 4,
        });
        const finalH = isInline
          ? Math.max(estimatedH, measuredTextHeights[ann.id] ?? 0)
          : measuredTextHeights[ann.id] ?? estimatedH;
        inputs.push({
          id: ann.id,
          left: baseLeft,
          top: baseTop,
          width: containerW,
          height: finalH,
        });
      }
    }
    return computeNonOverlappingTextOffsets(inputs, 4);
  }, [
    pageAnns,
    viewport,
    width,
    height,
    scale,
    inlineEditId,
    inlineEditDraft,
    measuredTextHeights,
  ]);

  const selectBox = (id: string | null, isTextBox = false, isImage = false) => {
    setSelectedId(id);
    onSelectTextAnnotation?.(isTextBox ? id : null);
    onSelectImageAnnotation?.(isImage ? id : null);
  };

  const clearAllSelection = () => {
    setMultiSelectedIds([]);
    selectBox(null, false, false);
    setInlineEditId(null);
  };

  const toggleMultiSelect = (id: string) => {
    setInlineEditId(null);
    setMultiSelectedIds((prev) => {
      // Seed from existing single selection so Click A -> Ctrl+Click B selects both A & B
      const base =
        prev.length === 0 && effectiveSelectedId && effectiveSelectedId !== id
          ? [effectiveSelectedId]
          : prev;
      if (base.includes(id)) {
        const next = base.filter((x) => x !== id);
        if (next.length === 0) selectBox(null, false);
        return next;
      }
      return [...base, id];
    });
  };

  const resetTextEditBlock = (ann: PdfAnnotation) => {
    freshTextEditIdRef.current = null;
    setInlineEditId(null);
    onRecordTextEditHistory?.({
      action: 'reset-line',
      pageNumber,
      annotationId: ann.id,
      beforeText: ann.text,
      afterText: ann.originalText ?? ann.selectedText,
    });
    // Reset permanently removes the edit/mask record so original PDF text reappears
    onDeleteAnnotation(ann.id);
    clearAllSelection();
  };

  const deleteSelectedItems = (explicitIds?: string[]) => {
    const rawIds =
      explicitIds && explicitIds.length > 0
        ? explicitIds
        : multiSelectedIds.length > 0
          ? multiSelectedIds
          : effectiveSelectedId
            ? [effectiveSelectedId]
            : [];
    const pageAnnById = new Map(pageAnns.map((a) => [a.id, a]));
    const uniqueIds = Array.from(new Set(rawIds)).filter((id) => {
      const target = pageAnnById.get(id);
      return Boolean(target && !target.locked);
    });
    if (uniqueIds.length === 0 && selectedParagraphBlockIds.length === 0) return;
    freshTextEditIdRef.current = null;

    // Also mask any marquee/Shift-selected unedited PDF paragraph blocks
    if (selectedParagraphBlockIds.length > 0) {
      const selBlockSet = new Set(selectedParagraphBlockIds);
      for (const block of paragraphBlocks) {
        if (!selBlockSet.has(block.id)) continue;
        const cssBox = {
          x: block.normBox.x * width,
          y: block.normBox.y * height,
          w: block.normBox.w * width,
          h: block.normBox.h * height,
        };
        const sampledBg = sampleBackgroundColor
          ? sampleBackgroundColor(cssBox)
          : '#FFFFFF';
        onAddAnnotation({
          id: makeId(),
          pageNumber,
          tool: 'textEdit',
          x: block.normBox.x,
          y: block.normBox.y,
          w: block.normBox.w,
          h: block.normBox.h,
          rects: block.lineNormRects,
          pdfQuads: block.pdfQuads,
          selectedText: block.text,
          originalLineId: block.lineIds[0],
          originalLineIds: block.lineIds,
          originalText: block.text,
          text: '',
          deleted: true,
          fontFamily: block.fontFamily,
          fontSize: block.fontSize,
          isBold: block.isBold,
          isItalic: block.isItalic,
          color: block.color,
          textAlign: block.textAlign,
          lineHeight: block.lineHeight,
          letterSpacing: 0,
          rotation: block.rotation,
          coverBgColor: sampledBg,
          strokeWidth: 1,
          createdAt: Date.now(),
        });
      }
      setSelectedParagraphBlockIds([]);
    }

    if (uniqueIds.length > 0) {
      if (onDeleteAnnotations) {
        // Soft-deletes PDF 'textEdit' blocks ({deleted: true, text: ''}) & hard-removes user-added overlays
        onDeleteAnnotations(uniqueIds);
      } else {
        for (const id of uniqueIds) {
          const target = pageAnnById.get(id);
          if (target?.tool === 'textEdit') {
            onUpdateAnnotation(id, {deleted: true, text: ''});
          } else {
            onDeleteAnnotation(id);
          }
        }
      }
    }
    clearAllSelection();
  };

  // Clear multi-selection if tool changes or annotations are hidden
  useEffect(() => {
    setMultiSelectedIds([]);
    setSelectedParagraphBlockIds([]);
    setContinuousEditor(null);
  }, [activeTool, hideAnnotations]);

  // Keyboard Ctrl+A (select all page text in Edit Text mode), Delete / Backspace bulk deletion & Escape
  useEffect(() => {
    if (inlineEditId || continuousEditor) return;

    const onKeyDown = (e: KeyboardEvent) => {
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

      // Ctrl+A in Edit Text mode selects all text boxes & paragraph blocks on this page
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && activeTool === 'text') {
        const textAnns = pageAnns.filter(
          (a) => (a.tool === 'text' || a.tool === 'textEdit') && !a.deleted
        );
        const coveredIds = new Set<string>();
        for (const a of pageAnns) {
          if (a.originalLineId) coveredIds.add(a.originalLineId);
          if (a.originalLineIds) {
            for (const lid of a.originalLineIds) coveredIds.add(lid);
          }
        }
        const uncoveredBlocks = paragraphBlocks.filter(
          (b) => !b.lineIds.some((lid) => coveredIds.has(lid))
        );
        if (textAnns.length > 0 || uncoveredBlocks.length > 0) {
          e.preventDefault();
          setMultiSelectedIds(textAnns.map((a) => a.id));
          setSelectedParagraphBlockIds(uncoveredBlocks.map((b) => b.id));
        }
        return;
      }

      // Ctrl+C / Ctrl+V / Ctrl+D for selected sticker, sticky note, shape, arrow, or image
      const isMod = e.ctrlKey || e.metaKey;
      const keyLow = e.key.toLowerCase();
      if (isMod && keyLow === 'c' && effectiveSelectedId) {
        const sel = pageAnns.find((a) => a.id === effectiveSelectedId);
        if (sel && sel.tool !== 'highlight' && sel.tool !== 'underline' && sel.tool !== 'strikethrough') {
          sharedAnnotationClipboard = sel;
          return;
        }
      }
      if (isMod && keyLow === 'v' && sharedAnnotationClipboard) {
        // Only intercept internal annotation paste when clipboard has an annotation copied
        // and user isn't pasting text/images from OS clipboard in another field.
        e.preventDefault();
        duplicateAnnotation(sharedAnnotationClipboard);
        return;
      }
      if (isMod && keyLow === 'd' && effectiveSelectedId) {
        const sel = pageAnns.find((a) => a.id === effectiveSelectedId);
        if (sel) {
          e.preventDefault();
          duplicateAnnotation(sel);
          return;
        }
      }

      // Arrow keys nudge selected unlocked element (hold Shift for larger nudges)
      if (
        !isMod &&
        effectiveSelectedId &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        const sel = pageAnns.find((a) => a.id === effectiveSelectedId);
        if (sel && !sel.locked) {
          e.preventDefault();
          const step = e.shiftKey ? 0.015 : 0.0025;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          const patch: Partial<PdfAnnotation> = {
            x: Math.max(0, Math.min(0.98, sel.x + dx)),
            y: Math.max(0, Math.min(0.98, sel.y + dy)),
            updatedAt: Date.now(),
          };
          if (sel.x2 !== undefined) patch.x2 = Math.max(0, Math.min(1, sel.x2 + dx));
          if (sel.y2 !== undefined) patch.y2 = Math.max(0, Math.min(1, sel.y2 + dy));
          onUpdateAnnotation(sel.id, patch);
          return;
        }
      }

      const hasSelection =
        multiSelectedIds.length > 0 ||
        selectedParagraphBlockIds.length > 0 ||
        Boolean(effectiveSelectedId);
      if (e.key === 'Escape') {
        if (contextMenu) setContextMenu(null);
        if (hasSelection) {
          clearAllSelection();
          setSelectedParagraphBlockIds([]);
        }
        return;
      }
      if (!hasSelection) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const idsToRemove =
          multiSelectedIds.length > 0
            ? multiSelectedIds
            : effectiveSelectedId
              ? [effectiveSelectedId]
              : [];
        const pageAnnById = new Map(pageAnns.map((a) => [a.id, a]));
        const matchingOnPage = idsToRemove.filter((id) => {
          const item = pageAnnById.get(id);
          return Boolean(item && !item.locked);
        });
        if (matchingOnPage.length === 0 && selectedParagraphBlockIds.length === 0) return;
        e.preventDefault();
        deleteSelectedItems(matchingOnPage);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const commitInlineTextBoxEdit = (ann: PdfAnnotation) => {
    const prevText = ann.text ?? '';
    const nextText = inlineEditDraft;
    const isFresh = freshTextEditIdRef.current === ann.id;
    freshTextEditIdRef.current = null;
    setInlineEditId(null);

    // If user backspaced all text in an original PDF block to empty, keep it masked as deleted
    if (ann.tool === 'textEdit' && nextText.trim().length === 0) {
      onUpdateAnnotation(ann.id, {deleted: true, text: ''});
      onRecordTextEditHistory?.({
        action: 'edit',
        pageNumber,
        annotationId: ann.id,
        beforeText: prevText,
        afterText: '',
      });
      clearAllSelection();
      return;
    }

    // Empty newly added custom text box -> remove completely from state with no leftover mask
    if (ann.tool === 'text' && nextText.trim().length === 0) {
      onDeleteAnnotation(ann.id);
      clearAllSelection();
      return;
    }

    // Auto-discard untouched freshly clicked PDF block
    if (
      isFresh &&
      ann.tool === 'textEdit' &&
      nextText.trim() === (ann.originalText ?? '').trim()
    ) {
      onDeleteAnnotation(ann.id);
      selectBox(null, false);
      return;
    }

    if (nextText !== prevText || ann.deleted) {
      onUpdateAnnotation(ann.id, {text: nextText, deleted: false});
      onRecordTextEditHistory?.({
        action: 'edit',
        pageNumber,
        annotationId: ann.id,
        beforeText: prevText,
        afterText: nextText,
      });
    }
  };

  const cancelInlineTextBoxEdit = (ann: PdfAnnotation) => {
    const isFresh = freshTextEditIdRef.current === ann.id;
    freshTextEditIdRef.current = null;
    setInlineEditId(null);
    if (isFresh) {
      onDeleteAnnotation(ann.id);
      selectBox(null, false);
    }
  };

  // Dismiss clicked-highlight popover on Escape, scroll, or outside click
  useEffect(() => {
    if (!selectedMarkupId) return;
    const close = () => {
      setEditingCommentId(null);
      onSelectMarkup(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onScroll = (e: Event) => {
      if (
        markupPopoverRef.current &&
        e.target instanceof Node &&
        markupPopoverRef.current.contains(e.target)
      ) {
        return;
      }
      close();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'pen') {
        recordPenDebugEvent(
          'pointerdown',
          e,
          `AnnotationLayer:docCapture(p${pageNumber})`,
          {note: `markup=${selectedMarkupId ?? 'none'}`}
        );
      }
      if (
        markupPopoverRef.current &&
        e.target instanceof Node &&
        !markupPopoverRef.current.contains(e.target)
      ) {
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [selectedMarkupId, onSelectMarkup]);

  // Text-markup tools use native text selection on .ff-text-layer on real PDFs,
  // and direct drag-to-mark strips on notebook/template pages where text lives inside textareas.
  const isTextMarkupTool =
    activeTool === 'highlight' ||
    activeTool === 'underline' ||
    activeTool === 'strikethrough';
  const isDrawingMode =
    activeTool !== 'select' &&
    (!isTextMarkupTool || allowFreehandTextMarkup);

  const toNormalized = (clientX: number, clientY: number): NormalizedPoint => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return {x: 0, y: 0};
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const makeId = () =>
    `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const isPenDownRef = useRef(false);
  const inkTouchPanRef = useRef<{id: number; lastX: number; lastY: number} | null>(null);
  const inkPinchGuardRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen' || activeTool === 'ink') {
      recordPenDebugEvent(
        'pointerdown',
        e,
        `AnnotationLayer(p${pageNumber})`,
        {note: `tool=${activeTool}`}
      );
    }
    if (activeTool === 'ink' && e.pointerType === 'pen') {
      isPenDownRef.current = true;
      inkTouchPanRef.current = null;
      window.dispatchEvent(new CustomEvent('ff-pen-down'));
    }
    if (activeTool === 'ink' && e.pointerType === 'touch' && isPenDownRef.current) {
      return;
    }
    if (activeTool === 'ink' && e.pointerType === 'touch') {
      if (activeTouchIdsRef.current.size >= 2) {
        inkPinchGuardRef.current = true;
        inkTouchPanRef.current = null;
        if (draft) setDraft(null);
        return;
      }
      if (inkPinchGuardRef.current) return;
      if (palmRejection && !fingerDraws) {
        inkTouchPanRef.current = {
          id: e.pointerId,
          lastX: e.clientX,
          lastY: e.clientY,
        };
        return;
      }
    }
    if (!e.isPrimary) return;
    if (e.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2) {
      return;
    }
    if (!isDrawingMode) {
      clearAllSelection();
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    if (e.pointerType !== 'touch') {
      e.stopPropagation();
    }
    if (activeTool === 'ink') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    onSelectMarkup(null);

    const pt = toNormalized(e.clientX, e.clientY);

    if (activeTool === 'text') {
      // Start marquee selection drag across lines/paragraphs/text boxes in Edit Text mode
      if (!e.shiftKey) {
        clearAllSelection();
        setSelectedParagraphBlockIds([]);
      }
      setEditingNote(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      setTextMarquee({startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y});
      return;
    }

    setInlineEditId(null);
    setMultiSelectedIds([]);

    if (activeTool === 'note') {
      const isStickyPreset = STICKY_COLOR_PRESETS.some(
        (c) => c.bg.toLowerCase() === activeColor.toLowerCase()
      );
      setEditingNote({
        x: pt.x,
        y: pt.y,
        title: '',
        value: '',
        color: isStickyPreset ? activeColor : STICKY_COLOR_PRESETS[0].bg,
      });
      return;
    }

    if (activeTool === 'stamp') {
      const w = Math.min(0.32, 130 / Math.max(width, 1));
      const h = Math.min(0.1, 34 / Math.max(height, 1));
      onAddAnnotation({
        id: makeId(),
        pageNumber,
        tool: 'stamp',
        x: Math.max(0, Math.min(1 - w, pt.x - w / 2)),
        y: Math.max(0, Math.min(1 - h, pt.y - h / 2)),
        w,
        h,
        color: activeColor,
        strokeWidth: 2,
        stampKind: activeStamp,
        createdAt: Date.now(),
      });
      return;
    }

    if (activeTool === 'check' || activeTool === 'cross' || activeTool === 'dot') {
      const w = 22 / Math.max(width, 1);
      const h = 22 / Math.max(height, 1);
      onAddAnnotation({
        id: makeId(),
        pageNumber,
        tool: activeTool,
        x: Math.max(0, Math.min(1 - w, pt.x - w / 2)),
        y: Math.max(0, Math.min(1 - h, pt.y - h / 2)),
        w,
        h,
        color: activeColor,
        strokeWidth: 2,
        createdAt: Date.now(),
      });
      return;
    }

    if (
      (activeTool === 'image' || activeTool === 'signature') &&
      pendingImageDataUrl
    ) {
      const defaultW = activeTool === 'signature' ? 0.28 : 0.34;
      const safeAspect = Math.max(0.2, Math.min(8, pendingImageAspect || 2.5));
      const pxW = defaultW * width;
      const pxH = pxW / safeAspect;
      const w = Math.min(0.7, pxW / Math.max(width, 1));
      const h = Math.min(0.5, pxH / Math.max(height, 1));
      const newId = makeId();
      const placedX = Math.max(0, Math.min(1 - w, pt.x - w / 2));
      const placedY = Math.max(0, Math.min(1 - h, pt.y - h / 2));
      const bgFill = sampleBackgroundColor
        ? sampleBackgroundColor({
            x: placedX * width,
            y: placedY * height,
            w: w * width,
            h: h * height,
          })
        : '#FFFFFF';
      onAddAnnotation({
        id: newId,
        pageNumber,
        tool: activeTool,
        x: placedX,
        y: placedY,
        w,
        h,
        color: activeColor,
        strokeWidth: 1,
        coverBgColor: bgFill,
        imageDataUrl: pendingImageDataUrl,
        imageFormat: activeTool === 'image' ? {...DEFAULT_IMAGE_FORMAT} : undefined,
        createdAt: Date.now(),
      });
      if (activeTool === 'image') {
        selectBox(newId, false, true);
      }
      onConsumePendingPlacement?.();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft({
      startX: pt.x,
      startY: pt.y,
      curX: pt.x,
      curY: pt.y,
      points: [pt],
    });
  };

  // Window-level zero-lag drag/resize/rotate loop: prevents background text selection,
  // mobile page scroll interruption, and 60fps App-level re-render lag.
  const pageAnnsRef = useRef(pageAnns);
  pageAnnsRef.current = pageAnns;
  const onUpdateAnnotationRef = useRef(onUpdateAnnotation);
  onUpdateAnnotationRef.current = onUpdateAnnotation;

  useEffect(() => {
    if (!moving && !resizing && !rotating) return;

    const prevBodyUserSelect = document.body.style.userSelect;
    const prevWebkitUserSelect = (
      document.body.style as CSSStyleDeclaration & {webkitUserSelect?: string}
    ).webkitUserSelect;
    document.body.style.userSelect = 'none';
    (
      document.body.style as CSSStyleDeclaration & {webkitUserSelect?: string}
    ).webkitUserSelect = 'none';
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }

    const preventSelect = (ev: Event) => {
      ev.preventDefault();
    };
    const preventTouchScroll = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };

    const schedulePreview = (
      next: {
        id: string;
        x?: number;
        y?: number;
        w?: number;
        h?: number;
        rotation?: number;
        x2?: number;
        y2?: number;
      }
    ) => {
      liveTransformRef.current = next;
      if (!dragRafRef.current) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = 0;
          if (liveTransformRef.current) {
            setLiveTransform({...liveTransformRef.current});
          }
        });
      }
    };

    const activePointerId =
      moving?.pointerId ?? resizing?.pointerId ?? rotating?.pointerId;
    let abortedByMultiTouch = false;

    const abortTransformWithoutCommit = () => {
      if (abortedByMultiTouch) return;
      abortedByMultiTouch = true;
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
      liveTransformRef.current = null;
      setLiveTransform(null);
      setMoving(null);
      setResizing(null);
      setRotating(null);
    };

    const onWinPtrDownCancelIfMultiTouch = (ev: PointerEvent) => {
      if (
        ev.pointerType === 'touch' &&
        (activeTouchIdsRef.current.size >= 2 ||
          (activePointerId !== undefined && ev.pointerId !== activePointerId))
      ) {
        abortTransformWithoutCommit();
      }
    };

    const onWinTouchStartCancelIfMultiTouch = (ev: TouchEvent) => {
      if (ev.touches.length >= 2) {
        abortTransformWithoutCommit();
      }
    };

    let hasCrossedThreshold = Boolean(moving?.hasDragged);

    const onWinMove = (ev: PointerEvent) => {
      if (abortedByMultiTouch) return;
      if (ev.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2) {
        abortTransformWithoutCommit();
        return;
      }
      if (activePointerId !== undefined && ev.pointerId !== activePointerId) {
        return;
      }
      if (ev.cancelable) ev.preventDefault();

      if (rotating) {
        const deg = Math.round(
          (Math.atan2(ev.clientY - rotating.centerY, ev.clientX - rotating.centerX) *
            180) /
            Math.PI +
            90
        );
        const snapped =
          Math.abs(deg % 15) <= 2 ? Math.round(deg / 15) * 15 : deg;
        const normalized = ((snapped % 360) + 360) % 360;
        schedulePreview({id: rotating.id, rotation: normalized});
        return;
      }

      const layerRect = layerRef.current?.getBoundingClientRect();
      const layerW =
        layerRect && layerRect.width > 0 ? layerRect.width : Math.max(width, 1);
      const layerH =
        layerRect && layerRect.height > 0 ? layerRect.height : Math.max(height, 1);

      if (resizing) {
        const dw = (ev.clientX - resizing.startClientX) / layerW;
        const dh = (ev.clientY - resizing.startClientY) / layerH;
        const targetAnn = pageAnnsRef.current.find((a) => a.id === resizing.id);
        const origW = Math.max(0.02, resizing.origW);
        const origH = Math.max(0.015, resizing.origH);
        const maxW = Math.min(
          0.96,
          Math.max(origW, targetAnn ? 1 - targetAnn.x : 0.96)
        );
        const maxH = Math.min(
          0.95,
          Math.max(origH, targetAnn ? 1 - targetAnn.y : 0.95)
        );
        const shouldLockAspect =
          (targetAnn?.tool === 'image' &&
            (targetAnn.imageFormat?.lockAspectRatio ?? true)) ||
          (targetAnn?.tool === 'diagram' && !ev.shiftKey);

        let nextW = Math.max(0.02, Math.min(maxW, origW + dw));
        let nextH = Math.max(0.015, Math.min(maxH, origH + dh));
        if (shouldLockAspect) {
          const sx = (origW + dw) / origW;
          const sy = (origH + dh) / origH;
          const rawScale = Math.abs(sx - 1) >= Math.abs(sy - 1) ? sx : sy;
          const minScale = Math.max(0.02 / origW, 0.015 / origH);
          const maxScale = Math.min(maxW / origW, maxH / origH);
          const clampedScale = Math.max(minScale, Math.min(maxScale, rawScale));
          nextW = origW * clampedScale;
          nextH = origH * clampedScale;
        }
        schedulePreview({id: resizing.id, w: nextW, h: nextH});
        return;
      }

      if (moving) {
        const dxPx = ev.clientX - moving.startClientX;
        const dyPx = ev.clientY - moving.startClientY;
        if (!hasCrossedThreshold && Math.hypot(dxPx, dyPx) < 6) {
          return;
        }
        hasCrossedThreshold = true;
        const targetAnn = pageAnnsRef.current.find((a) => a.id === moving.id);
        const maxX = Math.max(0, 1 - Math.min(0.92, targetAnn?.w ?? 0.04));
        const maxY = Math.max(0, 1 - Math.min(0.92, targetAnn?.h ?? 0.04));
        const dx = dxPx / layerW;
        const dy = dyPx / layerH;
        const next: {
          id: string;
          x: number;
          y: number;
          x2?: number;
          y2?: number;
        } = {
          id: moving.id,
          x: Math.max(0, Math.min(maxX, moving.origX + dx)),
          y: Math.max(0, Math.min(maxY, moving.origY + dy)),
        };
        if (moving.origX2 !== undefined && moving.origY2 !== undefined) {
          next.x2 = Math.max(0, Math.min(1, moving.origX2 + dx));
          next.y2 = Math.max(0, Math.min(1, moving.origY2 + dy));
        }
        schedulePreview(next);
      }
    };

    const onWinUp = (ev: PointerEvent) => {
      if (activePointerId !== undefined && ev.pointerId !== activePointerId) {
        return;
      }
      if (ev.type === 'pointercancel' || abortedByMultiTouch) {
        abortTransformWithoutCommit();
        return;
      }
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
      const finalT = liveTransformRef.current;
      liveTransformRef.current = null;
      setLiveTransform(null);
      setMoving(null);
      setResizing(null);
      setRotating(null);

      if (finalT) {
        const targetAnn = pageAnnsRef.current.find((a) => a.id === finalT.id);
        const patch: Partial<PdfAnnotation> = {};
        if (finalT.x !== undefined) patch.x = finalT.x;
        if (finalT.y !== undefined) patch.y = finalT.y;
        if (finalT.w !== undefined) patch.w = finalT.w;
        if (finalT.h !== undefined) patch.h = finalT.h;
        if (finalT.x2 !== undefined) patch.x2 = finalT.x2;
        if (finalT.y2 !== undefined) patch.y2 = finalT.y2;
        if (finalT.rotation !== undefined) {
          patch.rotation = finalT.rotation;
          if (targetAnn?.tool === 'image') {
            patch.imageFormat = {
              ...normalizeImageFormat(targetAnn.imageFormat),
              rotation: finalT.rotation,
            };
          }
        }
        if (Object.keys(patch).length > 0) {
          onUpdateAnnotationRef.current(finalT.id, patch);
        }
      }
    };

    window.addEventListener('pointerdown', onWinPtrDownCancelIfMultiTouch, true);
    window.addEventListener('touchstart', onWinTouchStartCancelIfMultiTouch, {
      capture: true,
      passive: true,
    });
    window.addEventListener('pointermove', onWinMove, {passive: false});
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    window.addEventListener('selectstart', preventSelect);
    window.addEventListener('touchmove', preventTouchScroll, {passive: false});

    return () => {
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
      window.removeEventListener('pointerdown', onWinPtrDownCancelIfMultiTouch, true);
      window.removeEventListener('touchstart', onWinTouchStartCancelIfMultiTouch, true);
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
      window.removeEventListener('selectstart', preventSelect);
      window.removeEventListener('touchmove', preventTouchScroll);
      document.body.style.userSelect = prevBodyUserSelect;
      (
        document.body.style as CSSStyleDeclaration & {webkitUserSelect?: string}
      ).webkitUserSelect = prevWebkitUserSelect ?? '';
    };
  }, [moving, resizing, rotating, width, height]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen' || activeTool === 'ink') {
      recordPenDebugMove(e, 1, `AnnotationLayer(p${pageNumber})`);
    }
    if (moving || resizing || rotating) return;
    if (activeTool === 'ink' && e.pointerType === 'touch') {
      if (isPenDownRef.current) return;
      if (activeTouchIdsRef.current.size >= 2 || inkPinchGuardRef.current) return;
      if (inkTouchPanRef.current && inkTouchPanRef.current.id === e.pointerId) {
        const scroller = layerRef.current?.closest('[data-pdf-viewport]') as HTMLElement | null;
        if (scroller) {
          const dx = e.clientX - inkTouchPanRef.current.lastX;
          const dy = e.clientY - inkTouchPanRef.current.lastY;
          inkTouchPanRef.current.lastX = e.clientX;
          inkTouchPanRef.current.lastY = e.clientY;
          scroller.scrollLeft -= dx;
          scroller.scrollTop -= dy;
        }
        return;
      }
      if (palmRejection && !fingerDraws) return;
    }
    if (textMarquee) {
      const pt = toNormalized(e.clientX, e.clientY);
      setTextMarquee((prev) => (prev ? {...prev, curX: pt.x, curY: pt.y} : null));
      return;
    }
    if (!draft) return;
    const pt = toNormalized(e.clientX, e.clientY);
    if (activeTool === 'ink') {
      const last = draft.points[draft.points.length - 1];
      const dist = Math.hypot((pt.x - last.x) * width, (pt.y - last.y) * height);
      if (dist >= 2.5) {
        setDraft({...draft, curX: pt.x, curY: pt.y, points: [...draft.points, pt]});
      }
    } else {
      setDraft({...draft, curX: pt.x, curY: pt.y});
    }
  };

  const handlePointerUp = (
    e?: React.PointerEvent<HTMLDivElement>,
    eventName: 'pointerup' | 'pointercancel' | 'lostpointercapture' = 'pointerup'
  ) => {
    if (e && (e.pointerType === 'pen' || activeTool === 'ink')) {
      recordPenDebugEvent(
        eventName,
        e,
        `AnnotationLayer(p${pageNumber})`,
        {note: `tool=${activeTool}`}
      );
    }
    if (e?.pointerType === 'pen') {
      isPenDownRef.current = false;
    }
    if (e?.pointerType === 'touch') {
      if (inkTouchPanRef.current?.id === e.pointerId) {
        inkTouchPanRef.current = null;
      }
      if (activeTouchIdsRef.current.size === 0) {
        inkPinchGuardRef.current = false;
      }
    }
    if (moving || resizing || rotating) return;
    if (textMarquee) {
      const rect = normalizeRect(
        textMarquee.startX,
        textMarquee.startY,
        textMarquee.curX,
        textMarquee.curY
      );
      if (rect.w * width >= 6 || rect.h * height >= 6) {
        const coveredIds = new Set<string>();
        for (const a of pageAnns) {
          if (a.originalLineId) coveredIds.add(a.originalLineId);
          if (a.originalLineIds) {
            for (const lid of a.originalLineIds) coveredIds.add(lid);
          }
        }
        const uncovered = paragraphBlocks
          .filter((b) => !b.lineIds.some((lid) => coveredIds.has(lid)))
          .map((b) => ({
            id: b.id,
            text: b.text,
            lineCount: b.lines.length,
            normBox: b.normBox,
          }));
        const hit = hitTestMarqueeTextItems(rect, pageAnns, uncovered);
        setMultiSelectedIds((prev) =>
          Array.from(new Set([...prev, ...hit.annotationIds]))
        );
        setSelectedParagraphBlockIds((prev) =>
          Array.from(new Set([...prev, ...hit.paragraphBlockIds]))
        );
      }
      setTextMarquee(null);
      return;
    }
    if (!draft || !isDrawingMode) return;

    if (activeTool === 'ink') {
      if (draft.points.length >= 2) {
        const xs = draft.points.map((p) => p.x);
        const ys = draft.points.map((p) => p.y);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        onAddAnnotation({
          id: makeId(),
          pageNumber,
          tool: 'ink',
          x: minX,
          y: minY,
          w: Math.max(0.01, Math.max(...xs) - minX),
          h: Math.max(0.01, Math.max(...ys) - minY),
          points: draft.points,
          color: activeColor,
          strokeWidth,
          createdAt: Date.now(),
        });
        recordPenDebugStroke(
          `AnnotationLayer(p${pageNumber})`,
          e?.pointerType ?? '?',
          e?.pointerId ?? -1,
          draft.points.length,
          'saved-ink'
        );
      }
      setDraft(null);
      return;
    }

    if (activeTool === 'line' || activeTool === 'arrow') {
      const len = Math.hypot(
        (draft.curX - draft.startX) * width,
        (draft.curY - draft.startY) * height
      );
      if (len >= 5) {
        onAddAnnotation({
          id: makeId(),
          pageNumber,
          tool: activeTool,
          x: draft.startX,
          y: draft.startY,
          x2: draft.curX,
          y2: draft.curY,
          w: Math.abs(draft.curX - draft.startX),
          h: Math.abs(draft.curY - draft.startY),
          color: activeColor,
          strokeWidth,
          createdAt: Date.now(),
        });
      }
      setDraft(null);
      return;
    }

    const x = Math.min(draft.startX, draft.curX);
    const y = Math.min(draft.startY, draft.curY);
    const w = Math.abs(draft.curX - draft.startX);
    const h = Math.abs(draft.curY - draft.startY);

    if (isTextMarkupTool && allowFreehandTextMarkup) {
      if (w * width >= 6) {
        const minLinePx = Math.max(14, 18 * Math.max(0.75, scale));
        const safeH =
          activeTool === 'highlight'
            ? Math.max(h, minLinePx / Math.max(1, height))
            : Math.max(h, (12 * Math.max(0.75, scale)) / Math.max(1, height));
        const midY = (draft.startY + draft.curY) / 2;
        const normY = Math.max(0, Math.min(1 - safeH, midY - safeH / 2));
        onAddAnnotation({
          id: makeId(),
          pageNumber,
          tool: activeTool as 'highlight' | 'underline' | 'strikethrough',
          x,
          y: normY,
          w,
          h: safeH,
          rects: [{x, y: normY, w, h: safeH}],
          color: activeColor,
          opacity:
            activeTool === 'highlight'
              ? typeof highlightOpacity === 'number'
                ? Math.max(0.2, Math.min(0.85, highlightOpacity))
                : 0.45
              : undefined,
          strokeWidth: activeTool === 'highlight' ? 1 : Math.max(2, strokeWidth),
          createdAt: Date.now(),
        });
      }
      setDraft(null);
      return;
    }

    if (w * width >= 6 && h * height >= 4) {
      onAddAnnotation({
        id: makeId(),
        pageNumber,
        tool: activeTool as Exclude<AnnotationTool, 'select'>,
        x,
        y,
        w,
        h,
        color: activeColor,
        strokeWidth,
        createdAt: Date.now(),
      });
    }
    setDraft(null);
  };

  const commitStickyNote = () => {
    if (!editingNote) return;
    const text = editingNote.value.trim();
    const title = (editingNote.title ?? '').trim() || 'Note';
    if (text || (editingNote.title ?? '').trim()) {
      const existingNotesOnPage = pageAnns.filter((a) => a.tool === 'note').length;
      const marginPos = computeMarginStickyPosition(
        editingNote.x,
        editingNote.y,
        existingNotesOnPage
      );
      const chosenColor =
        editingNote.color ||
        (STICKY_COLOR_PRESETS.some(
          (c) => c.bg.toLowerCase() === activeColor.toLowerCase()
        )
          ? activeColor
          : STICKY_COLOR_PRESETS[0].bg);
      const now = Date.now();
      onAddAnnotation({
        id: makeId(),
        pageNumber,
        tool: 'note',
        x: marginPos.x,
        y: marginPos.y,
        w: 0.25,
        h: 0.18,
        color: chosenColor,
        strokeWidth: 1,
        fontSize,
        title,
        text,
        collapsed: false,
        pinnedOpen: true,
        shadow: stickyAllowShadowTilt,
        anchorPoint: {x: editingNote.x, y: editingNote.y},
        showConnector: stickyShowConnectors,
        createdAt: now,
        updatedAt: now,
      });
    }
    setEditingNote(null);
  };

  const handleClickParagraphBlock = (
    e: React.MouseEvent,
    block: GroupedPdfTextBlock
  ) => {
    e.stopPropagation();
    // Shift+Click or Ctrl/Cmd+Click adds/toggles this PDF paragraph block in multi-line selection
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      setSelectedParagraphBlockIds((prev) =>
        prev.includes(block.id)
          ? prev.filter((id) => id !== block.id)
          : [...prev, block.id]
      );
      return;
    }
    setMultiSelectedIds([]);
    setSelectedParagraphBlockIds([]);
    const cssBox = {
      x: block.normBox.x * width,
      y: block.normBox.y * height,
      w: block.normBox.w * width,
      h: block.normBox.h * height,
    };
    const sampledBg = sampleBackgroundColor
      ? sampleBackgroundColor(cssBox)
      : '#FFFFFF';
    const newId = makeId();
    onAddAnnotation({
      id: newId,
      pageNumber,
      tool: 'textEdit',
      x: block.normBox.x,
      y: block.normBox.y,
      w: block.normBox.w,
      h: block.normBox.h,
      rects: block.lineNormRects,
      pdfQuads: block.pdfQuads,
      selectedText: block.text,
      originalLineId: block.lineIds[0],
      originalLineIds: block.lineIds,
      originalText: block.text,
      text: block.text,
      fontFamily: block.fontFamily,
      fontSize: block.fontSize,
      isBold: block.isBold,
      isItalic: block.isItalic,
      color: block.color,
      textAlign: block.textAlign,
      lineHeight: block.lineHeight,
      letterSpacing: 0,
      rotation: block.rotation,
      coverBgColor: sampledBg,
      strokeWidth: 1,
      createdAt: Date.now(),
    });
    freshTextEditIdRef.current = newId;
    selectBox(newId, true);
    setInlineEditId(newId);
    setInlineEditDraft(block.text);
  };

  const selectedMarkupAnn = selectedMarkupId
    ? pageAnns.find(
        (a) =>
          a.id === selectedMarkupId &&
          (a.tool === 'highlight' ||
            a.tool === 'underline' ||
            a.tool === 'strikethrough')
      ) ?? null
    : null;

  const selectedMarkupAnchor = (() => {
    if (!selectedMarkupAnn) return null;
    const quads = getProjectedQuadsForAnnotation(
      selectedMarkupAnn,
      viewport,
      width,
      height
    );
    if (quads.length === 0) return null;
    const first = quads[0].box;
    const last = quads[quads.length - 1].box;
    return {
      cx: first.x + first.w / 2,
      topY: first.y,
      bottomY: last.y + last.h,
    };
  })();

  return (
    <div
      ref={layerRef}
      data-annotation-layer="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => handlePointerUp(e, 'pointerup')}
      onPointerCancel={(e) => handlePointerUp(e, 'pointercancel')}
      onLostPointerCapture={(e) => handlePointerUp(e, 'lostpointercapture')}
      style={{width, height}}
      className={`absolute left-0 top-0 z-10 ${
        isTransforming
          ? 'pointer-events-auto select-none touch-none cursor-grabbing'
          : isDrawingMode
            ? activeTool === 'text'
              ? 'pointer-events-auto cursor-default'
              : 'pointer-events-auto cursor-crosshair touch-none'
            : 'pointer-events-none'
      }`}
    >
      {/* Live Marquee Selection Box in Edit Text Mode */}
      {textMarquee && (
        <div
          data-text-marquee="true"
          className="pointer-events-none absolute z-30 border-2 border-[#2563EB] bg-[#2563EB]/15 rounded-[2px]"
          style={{
            left: Math.min(textMarquee.startX, textMarquee.curX) * width,
            top: Math.min(textMarquee.startY, textMarquee.curY) * height,
            width: Math.abs(textMarquee.curX - textMarquee.startX) * width,
            height: Math.abs(textMarquee.curY - textMarquee.startY) * height,
          }}
        />
      )}

      {/* Floating Bulk Selection Bar for Marquee / Shift+Click / Ctrl+Click / Ctrl+A Multi-Line Selection */}
      {!hideAnnotations &&
        (multiSelectedIds.length >= 2 || selectedParagraphBlockIds.length >= 1) &&
        (() => {
          const selectedAnns = pageAnns.filter((a) =>
            multiSelectedIds.includes(a.id)
          );
          const selectedBlocks = paragraphBlocks.filter((b) =>
            selectedParagraphBlockIds.includes(b.id)
          );
          const totalLineCount =
            selectedAnns.reduce((acc, a) => acc + countTextLines(a.text), 0) +
            selectedBlocks.reduce(
              (acc, b) => acc + Math.max(1, b.lines.length),
              0
            );

          const materializeSelectedBlocks = (): PdfAnnotation[] => {
            const created: PdfAnnotation[] = [];
            for (const block of selectedBlocks) {
              const cssBox = {
                x: block.normBox.x * width,
                y: block.normBox.y * height,
                w: block.normBox.w * width,
                h: block.normBox.h * height,
              };
              const sampledBg = sampleBackgroundColor
                ? sampleBackgroundColor(cssBox)
                : '#FFFFFF';
              const ann: PdfAnnotation = {
                id: makeId(),
                pageNumber,
                tool: 'textEdit',
                x: block.normBox.x,
                y: block.normBox.y,
                w: block.normBox.w,
                h: block.normBox.h,
                rects: block.lineNormRects,
                pdfQuads: block.pdfQuads,
                selectedText: block.text,
                originalLineId: block.lineIds[0],
                originalLineIds: block.lineIds,
                originalText: block.text,
                text: block.text,
                fontFamily: block.fontFamily,
                fontSize: block.fontSize,
                isBold: block.isBold,
                isItalic: block.isItalic,
                color: block.color,
                textAlign: block.textAlign,
                lineHeight: block.lineHeight,
                letterSpacing: 0,
                rotation: block.rotation,
                coverBgColor: sampledBg,
                strokeWidth: 1,
                createdAt: Date.now(),
              };
              onAddAnnotation(ann);
              created.push(ann);
            }
            if (created.length > 0) {
              setSelectedParagraphBlockIds([]);
              setMultiSelectedIds((prev) => [
                ...prev,
                ...created.map((c) => c.id),
              ]);
            }
            return [...selectedAnns, ...created];
          };

          const bulkFormat = (patch: Partial<PdfAnnotation>) => {
            const allTargets = materializeSelectedBlocks();
            for (const ann of allTargets) {
              onUpdateAnnotation(ann.id, patch);
            }
          };

          const bulkNudge = (dxPx: number, dyPx: number) => {
            const allTargets = materializeSelectedBlocks();
            const dx = dxPx / Math.max(1, width);
            const dy = dyPx / Math.max(1, height);
            for (const ann of allTargets) {
              onUpdateAnnotation(ann.id, {
                x: Math.max(0, Math.min(1 - ann.w, ann.x + dx)),
                y: Math.max(0, Math.min(1 - ann.h, ann.y + dy)),
              });
            }
          };

          const openContinuousMultiEditor = () => {
            const allTargets = materializeSelectedBlocks();
            const buf = buildContinuousTextBuffer(allTargets);
            setContinuousEditor({
              annotationIds: buf.orderedIds,
              draft: buf.joinedText,
            });
          };

          return (
            <div
              data-bulk-selection-bar="true"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-lg bg-[#141B29] text-white px-2.5 py-1.5 shadow-xl text-xs font-sans select-none max-w-[96%]"
            >
              <span className="font-semibold tabular-nums text-blue-300 px-1">
                {formatSelectedLineCount(totalLineCount)}
              </span>

              <button
                type="button"
                onClick={openContinuousMultiEditor}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium cursor-pointer"
                title="Edit all selected lines & paragraphs in one continuous text area"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit lines</span>
              </button>

              <button
                type="button"
                onClick={() => bulkFormat({isBold: true})}
                className="p-1 rounded hover:bg-white/15 cursor-pointer"
                title="Bold all selected lines"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => bulkFormat({isItalic: true})}
                className="p-1 rounded hover:bg-white/15 cursor-pointer"
                title="Italic all selected lines"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => bulkFormat({isUnderline: true})}
                className="p-1 rounded hover:bg-white/15 cursor-pointer"
                title="Underline all selected lines"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-0.5 px-0.5">
                {['#141B29', '#D93025', '#1D4ED8', '#15803D', '#7C3AED'].map(
                  (hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => bulkFormat({color: hex})}
                      className="w-3.5 h-3.5 rounded-full border border-white/60 cursor-pointer"
                      style={{backgroundColor: hex}}
                      title={`Recolour selected lines to ${hex}`}
                    />
                  )
                )}
              </div>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => bulkNudge(0, -6)}
                  className="px-1 py-0.5 rounded hover:bg-white/15 text-[10px] cursor-pointer"
                  title="Move selected lines up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => bulkNudge(0, 6)}
                  className="px-1 py-0.5 rounded hover:bg-white/15 text-[10px] cursor-pointer"
                  title="Move selected lines down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => bulkNudge(-6, 0)}
                  className="px-1 py-0.5 rounded hover:bg-white/15 text-[10px] cursor-pointer"
                  title="Move selected lines left"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => bulkNudge(6, 0)}
                  className="px-1 py-0.5 rounded hover:bg-white/15 text-[10px] cursor-pointer"
                  title="Move selected lines right"
                >
                  →
                </button>
              </div>

              <button
                type="button"
                onClick={() => deleteSelectedItems(multiSelectedIds)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D93025] hover:bg-[#b91c1c] text-white font-medium cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAllSelection();
                  setSelectedParagraphBlockIds([]);
                }}
                className="px-1.5 py-0.5 rounded hover:bg-white/15 text-slate-300 cursor-pointer"
                title="Clear selection (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })()}

      {/* Continuous Multi-Line / Multi-Paragraph Editor Surface */}
      {continuousEditor && (
        <div
          data-continuous-text-editor="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-12 left-1/2 -translate-x-1/2 z-40 pointer-events-auto w-[min(92%,560px)] rounded-xl border border-[#2563EB] bg-white dark:bg-[#151C28] shadow-2xl p-3 flex flex-col gap-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#141B29] dark:text-slate-100">
              Continuous Multi-Line Editor ({continuousEditor.annotationIds.length} blocks)
            </span>
            <span className="text-[10px] text-[#5A6578] dark:text-slate-400">
              Drag, Shift+Arrows, Ctrl+A, Delete, Cut/Copy/Paste freely across lines
            </span>
          </div>
          <textarea
            autoFocus
            rows={Math.min(12, Math.max(4, continuousEditor.draft.split('\n').length + 1))}
            value={continuousEditor.draft}
            onChange={(e) =>
              setContinuousEditor((prev) =>
                prev ? {...prev, draft: e.target.value} : null
              )
            }
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') {
                setContinuousEditor(null);
              }
            }}
            className="w-full rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 p-2.5 text-sm leading-relaxed outline-none focus:border-[#2563EB] resize-y select-text"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setContinuousEditor(null)}
              className="px-2.5 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-[#5A6578] dark:text-slate-300 hover:bg-black/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const targetAnns = pageAnns.filter((a) =>
                  continuousEditor.annotationIds.includes(a.id)
                );
                const plan = applyContinuousBufferEdits(
                  targetAnns,
                  continuousEditor.draft
                );
                for (const u of plan.updates) {
                  onUpdateAnnotation(u.id, u.patch);
                }
                if (plan.deleteIds.length > 0) {
                  deleteSelectedItems(plan.deleteIds);
                }
                setContinuousEditor(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply to page</span>
            </button>
          </div>
        </div>
      )}
      {/* Vector SVG layer for underlines, strikethroughs, area boxes, shapes, ink, check/cross/dot */}
      {/* Note: 'highlight' fills are rendered in the dedicated multiply-blend layer right above <canvas> */}
      {!hideAnnotations && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="absolute inset-0 overflow-visible pointer-events-none"
        >
          {pageAnns.map((ann) => {
            const svgShiftPx =
              getCumulativeShiftAtY(pageReflowShifts, ann.y, ann.id) * height;
            const x = ann.x * width;
            const y = ann.y * height + svgShiftPx;
            const w = ann.w * width;
            const h = ann.h * height;
            const isSel = selectedId === ann.id;
            const isMarkupSel = selectedMarkupId === ann.id;
            const interactiveProps =
              activeTool === 'select' && !ann.locked
                ? {
                    className: 'pointer-events-auto cursor-move',
                    onContextMenu: (e: React.MouseEvent<SVGElement>) =>
                      openAnnContextMenu(e, ann.id),
                    onPointerDown: (e: React.PointerEvent<SVGElement>) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      onSelectMarkup(null);
                      setSelectedId(ann.id);
                      if (ann.tool !== 'ink') {
                        setMoving({
                          id: ann.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: ann.x,
                          origY: ann.y,
                          origX2: ann.x2,
                          origY2: ann.y2,
                        });
                      }
                    },
                  }
                : {};

            switch (ann.tool) {
              case 'highlight': {
                // Only render subtle selection outline + comment badge + Changes Panel flash here
                const quads = getProjectedQuadsForAnnotation(
                  ann,
                  viewport,
                  width,
                  height
                );
                const isChangeFlash = highlightedChangeId === ann.id;
                if (!isMarkupSel && !ann.comment && !isChangeFlash) return null;
                const lastQuad = quads[quads.length - 1];
                return (
                  <g
                    key={ann.id}
                    className="pointer-events-none"
                    transform={svgShiftPx ? `translate(0, ${svgShiftPx})` : undefined}
                  >
                    {(isMarkupSel || isChangeFlash) &&
                      quads.map((q, idx) => (
                        <polygon
                          key={idx}
                          points={q.points.map((p) => `${p[0]},${p[1]}`).join(' ')}
                          fill={isChangeFlash ? 'rgba(217,48,37,0.14)' : 'none'}
                          stroke="#D93025"
                          strokeWidth={isChangeFlash ? 2 : 1.25}
                          strokeDasharray={isChangeFlash ? undefined : '3 2'}
                        />
                      ))}
                    {ann.comment && lastQuad && (
                      <circle
                        cx={Math.min(width - 5, lastQuad.box.x + lastQuad.box.w + 3)}
                        cy={Math.max(5, lastQuad.box.y + 3)}
                        r={4}
                        fill="#D93025"
                        stroke="#FFFFFF"
                        strokeWidth={1.2}
                      />
                    )}
                  </g>
                );
              }

              case 'underline': {
                const quads = getProjectedQuadsForAnnotation(
                  ann,
                  viewport,
                  width,
                  height
                );
                return (
                  <g
                    key={ann.id}
                    className="pointer-events-none"
                    transform={svgShiftPx ? `translate(0, ${svgShiftPx})` : undefined}
                  >
                    {quads.map((q, idx) => {
                      // Draw crisp line along bottom edge (reading order BL -> BR)
                      const sx = q.bl[0] + (q.tl[0] - q.bl[0]) * 0.08;
                      const sy = q.bl[1] + (q.tl[1] - q.bl[1]) * 0.08;
                      const ex = q.br[0] + (q.tr[0] - q.br[0]) * 0.08;
                      const ey = q.br[1] + (q.tr[1] - q.br[1]) * 0.08;
                      return (
                        <g key={idx}>
                          <line
                            x1={sx}
                            y1={sy}
                            x2={ex}
                            y2={ey}
                            stroke={ann.color}
                            strokeWidth={Math.max(1.8, ann.strokeWidth)}
                            strokeLinecap="round"
                          />
                          {(isMarkupSel || highlightedChangeId === ann.id) && (
                            <polygon
                              points={q.points
                                .map((p) => `${p[0]},${p[1]}`)
                                .join(' ')}
                              fill={highlightedChangeId === ann.id ? 'rgba(217,48,37,0.12)' : 'none'}
                              stroke="#D93025"
                              strokeWidth={highlightedChangeId === ann.id ? 2 : 1}
                              strokeDasharray={highlightedChangeId === ann.id ? undefined : '3 2'}
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              }

              case 'strikethrough': {
                const quads = getProjectedQuadsForAnnotation(
                  ann,
                  viewport,
                  width,
                  height
                );
                return (
                  <g
                    key={ann.id}
                    className="pointer-events-none"
                    transform={svgShiftPx ? `translate(0, ${svgShiftPx})` : undefined}
                  >
                    {quads.map((q, idx) => {
                      const sx = (q.tl[0] + q.bl[0]) / 2;
                      const sy = (q.tl[1] + q.bl[1]) / 2;
                      const ex = (q.tr[0] + q.br[0]) / 2;
                      const ey = (q.tr[1] + q.br[1]) / 2;
                      return (
                        <g key={idx}>
                          <line
                            x1={sx}
                            y1={sy}
                            x2={ex}
                            y2={ey}
                            stroke={ann.color}
                            strokeWidth={Math.max(1.8, ann.strokeWidth)}
                            strokeLinecap="round"
                          />
                          {isMarkupSel && (
                            <polygon
                              points={q.points
                                .map((p) => `${p[0]},${p[1]}`)
                                .join(' ')}
                              fill="none"
                              stroke="#D93025"
                              strokeWidth={1}
                              strokeDasharray="3 2"
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              }

              case 'area':
                return (
                  <rect
                    key={ann.id}
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill={ann.color}
                    fillOpacity={0.22}
                    stroke={isSel ? '#D93025' : ann.color}
                    strokeWidth={isSel ? 1.5 : 1}
                    strokeDasharray={isSel ? '4 2' : undefined}
                    {...interactiveProps}
                  />
                );

              case 'line':
                return (
                  <line
                    key={ann.id}
                    x1={x}
                    y1={y}
                    x2={(ann.x2 ?? ann.x + ann.w) * width}
                    y2={(ann.y2 ?? ann.y + ann.h) * height + svgShiftPx}
                    stroke={ann.color}
                    strokeWidth={Math.max(2, ann.strokeWidth)}
                    strokeLinecap="round"
                    {...interactiveProps}
                  />
                );
              case 'rect':
                return (
                  <rect
                    key={ann.id}
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill="transparent"
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth)}
                    {...interactiveProps}
                  />
                );
              case 'oval':
                return (
                  <ellipse
                    key={ann.id}
                    cx={x + w / 2}
                    cy={y + h / 2}
                    rx={w / 2}
                    ry={h / 2}
                    fill="transparent"
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth)}
                    {...interactiveProps}
                  />
                );
              case 'arrow': {
                const ax2 = (ann.x2 ?? ann.x + ann.w) * width;
                const ay2 = (ann.y2 ?? ann.y + ann.h) * height + svgShiftPx;
                const ang = Math.atan2(ay2 - y, ax2 - x);
                const headLen = Math.max(10, ann.strokeWidth * 4.5);
                const hx1 = ax2 - headLen * Math.cos(ang - Math.PI / 6);
                const hy1 = ay2 - headLen * Math.sin(ang - Math.PI / 6);
                const hx2 = ax2 - headLen * Math.cos(ang + Math.PI / 6);
                const hy2 = ay2 - headLen * Math.sin(ang + Math.PI / 6);
                return (
                  <g key={ann.id} {...interactiveProps}>
                    <line
                      x1={x}
                      y1={y}
                      x2={ax2}
                      y2={ay2}
                      stroke={ann.color}
                      strokeWidth={Math.max(2, ann.strokeWidth)}
                      strokeLinecap="round"
                    />
                    <polygon
                      points={`${ax2},${ay2} ${hx1},${hy1} ${hx2},${hy2}`}
                      fill={ann.color}
                    />
                  </g>
                );
              }
              case 'triangle':
                return (
                  <polygon
                    key={ann.id}
                    points={`${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}`}
                    fill="transparent"
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth)}
                    strokeLinejoin="round"
                    {...interactiveProps}
                  />
                );
              case 'diamond':
                return (
                  <polygon
                    key={ann.id}
                    points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`}
                    fill="transparent"
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth)}
                    strokeLinejoin="round"
                    {...interactiveProps}
                  />
                );
              case 'callout': {
                const bh = h * 0.78;
                return (
                  <polygon
                    key={ann.id}
                    points={`${x},${y} ${x + w},${y} ${x + w},${y + bh} ${x + w * 0.42},${y + bh} ${x + w * 0.2},${y + h} ${x + w * 0.25},${y + bh} ${x},${y + bh}`}
                    fill={ann.color}
                    fillOpacity={0.1}
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth)}
                    strokeLinejoin="round"
                    {...interactiveProps}
                  />
                );
              }
              case 'ink':
                if (hideInk) return null;
                return (
                  <polyline
                    key={ann.id}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={Math.max(1.5, ann.strokeWidth)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={(ann.points ?? [])
                      .map((p) => `${p.x * width},${p.y * height}`)
                      .join(' ')}
                    {...interactiveProps}
                  />
                );
              case 'check':
                return (
                  <g key={ann.id} {...interactiveProps}>
                    <rect x={x} y={y} width={w} height={h} fill="transparent" />
                    <polyline
                      fill="none"
                      stroke={ann.color}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={`${x + w * 0.15},${y + h * 0.55} ${x + w * 0.42},${y + h * 0.82} ${x + w * 0.88},${y + h * 0.18}`}
                    />
                  </g>
                );
              case 'cross':
                return (
                  <g key={ann.id} {...interactiveProps}>
                    <rect x={x} y={y} width={w} height={h} fill="transparent" />
                    <line
                      x1={x + w * 0.2}
                      y1={y + h * 0.2}
                      x2={x + w * 0.8}
                      y2={y + h * 0.8}
                      stroke={ann.color}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                    <line
                      x1={x + w * 0.8}
                      y1={y + h * 0.2}
                      x2={x + w * 0.2}
                      y2={y + h * 0.8}
                      stroke={ann.color}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                  </g>
                );
              case 'dot':
                return (
                  <circle
                    key={ann.id}
                    cx={x + w / 2}
                    cy={y + h / 2}
                    r={Math.max(4, Math.min(w, h) / 2.2)}
                    fill={ann.color}
                    {...interactiveProps}
                  />
                );
              default:
                return null;
            }
          })}

          {/* Live Draft Preview While Dragging Shapes/Area/Ink */}
          {draft && activeTool === 'ink' && (
            <polyline
              fill="none"
              stroke={activeColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={draft.points
                .map((p) => `${p.x * width},${p.y * height}`)
                .join(' ')}
            />
          )}
          {draft && (activeTool === 'line' || activeTool === 'arrow') && (
            <line
              x1={draft.startX * width}
              y1={draft.startY * height}
              x2={draft.curX * width}
              y2={draft.curY * height}
              stroke={activeColor}
              strokeWidth={strokeWidth}
              strokeDasharray="4 2"
            />
          )}
          {draft && isTextMarkupTool && allowFreehandTextMarkup && (() => {
            const dx = Math.min(draft.startX, draft.curX) * width;
            const dw = Math.max(2, Math.abs(draft.curX - draft.startX) * width);
            const rawDh = Math.abs(draft.curY - draft.startY) * height;
            const minLinePx = Math.max(14, 18 * Math.max(0.75, scale));
            const dh =
              activeTool === 'highlight'
                ? Math.max(rawDh, minLinePx)
                : Math.max(rawDh, 12 * Math.max(0.75, scale));
            const midPx = ((draft.startY + draft.curY) / 2) * height;
            const dy = Math.max(0, Math.min(height - dh, midPx - dh / 2));
            if (activeTool === 'highlight') {
              return (
                <rect
                  x={dx}
                  y={dy}
                  width={dw}
                  height={dh}
                  rx={3}
                  fill={activeColor}
                  fillOpacity={
                    typeof highlightOpacity === 'number'
                      ? Math.max(0.25, Math.min(0.8, highlightOpacity))
                      : 0.45
                  }
                />
              );
            }
            const lineY = activeTool === 'underline' ? dy + dh : dy + dh / 2;
            return (
              <line
                x1={dx}
                y1={lineY}
                x2={dx + dw}
                y2={lineY}
                stroke={activeColor}
                strokeWidth={Math.max(2, strokeWidth)}
                strokeLinecap="round"
              />
            );
          })()}
          {draft &&
            ['area', 'rect', 'oval', 'triangle', 'diamond', 'callout'].includes(
              activeTool
            ) && (
              <rect
                x={Math.min(draft.startX, draft.curX) * width}
                y={Math.min(draft.startY, draft.curY) * height}
                width={Math.abs(draft.curX - draft.startX) * width}
                height={Math.abs(draft.curY - draft.startY) * height}
                fill={activeTool === 'area' ? activeColor : 'transparent'}
                fillOpacity={0.24}
                stroke={activeColor}
                strokeWidth={1.5}
                strokeDasharray="4 2"
              />
            )}
        </svg>
      )}

      {/* Clickable Paragraph-Grouped PDF Blocks when Text Edit tool is active */}
      {!hideAnnotations &&
        activeTool === 'text' &&
        paragraphBlocks.length > 0 &&
        (() => {
          const coveredIds = new Set<string>();
          for (const a of pageAnns) {
            if (a.originalLineId) coveredIds.add(a.originalLineId);
            if (a.originalLineIds) {
              for (const lid of a.originalLineIds) coveredIds.add(lid);
            }
          }
          return paragraphBlocks.map((block) => {
            if (block.lineIds.some((lid) => coveredIds.has(lid))) return null;
            const isBlockSel = selectedParagraphBlockIds.includes(block.id);
            return (
              <button
                key={block.id}
                type="button"
                data-grouped-line-id={block.lineIds[0]}
                data-paragraph-block-id={block.id}
                data-paragraph-selected={isBlockSel ? 'true' : undefined}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => handleClickParagraphBlock(e, block)}
                style={{
                  left: block.normBox.x * width,
                  top:
                    block.normBox.y * height +
                    getCumulativeShiftAtY(pageReflowShifts, block.normBox.y) *
                      height,
                  width: Math.max(12, block.normBox.w * width),
                  height: Math.max(10, block.normBox.h * height),
                  transform:
                    block.rotation && Math.abs(block.rotation) > 0.5
                      ? `rotate(${block.rotation}deg)`
                      : undefined,
                }}
                title={
                  block.lines.length > 1
                    ? 'Click to edit paragraph · Shift+Click to multi-select'
                    : 'Click to edit text · Shift+Click to multi-select'
                }
                className={`absolute pointer-events-auto rounded-[2px] border transition-colors cursor-text ${
                  isBlockSel
                    ? 'border-[#2563EB] bg-[#2563EB]/20 ring-1 ring-[#2563EB]/60'
                    : 'border-transparent hover:border-[#2563EB]/50 hover:bg-[#2563EB]/[0.06]'
                }`}
              />
            );
          });
        })()}

      {/* HTML overlay elements for Cover & Retype (textEdit), Text Boxes, Tables, Notes, Stamps, Images & Signatures */}
      {!hideAnnotations &&
        pageAnns.map((ann) => {
          const isLiveTarget = liveTransform?.id === ann.id;
          const effX =
            isLiveTarget && liveTransform?.x !== undefined
              ? liveTransform.x
              : ann.x;
          const effY =
            isLiveTarget && liveTransform?.y !== undefined
              ? liveTransform.y
              : ann.y;
          const effW =
            isLiveTarget && liveTransform?.w !== undefined
              ? liveTransform.w
              : ann.w;
          const effH =
            isLiveTarget && liveTransform?.h !== undefined
              ? liveTransform.h
              : ann.h;
          const effRot =
            isLiveTarget && liveTransform?.rotation !== undefined
              ? liveTransform.rotation
              : undefined;
          const reflowShiftNorm = getCumulativeShiftAtY(
            pageReflowShifts,
            effY,
            ann.id
          );
          const reflowShiftPx = reflowShiftNorm * height;
          const left = effX * width;
          const top = effY * height + reflowShiftPx;
          const w = effW * width;
          const h = effH * height;
          const isInMulti = multiSelectedIds.includes(ann.id);
          const isSel = effectiveSelectedId === ann.id || isInMulti;
          const canInteractText =
            activeTool === 'select' || activeTool === 'text';

          const startDrag = (e: React.PointerEvent) => {
            if (ann.locked || e.button !== 0 || !e.isPrimary) return;
            if (e.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2) {
              return;
            }
            const isTextItem = ann.tool === 'text' || ann.tool === 'textEdit';
            if (isTextItem ? !canInteractText : activeTool !== 'select') return;
            e.stopPropagation();
            onSelectMarkup(null);

            // Shift+Click or Ctrl/Cmd+Click toggles multi-selection
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
              e.preventDefault();
              toggleMultiSelect(ann.id);
              return;
            }

            if (multiSelectedIds.length > 0) {
              setMultiSelectedIds([]);
            }

            if (isTextItem && formatPainterStyle && onApplyFormatPainter) {
              onApplyFormatPainter(ann.id);
              selectBox(ann.id, true);
              return;
            }
            selectBox(
              ann.id,
              isTextItem,
              ann.tool === 'image' || ann.tool === 'signature'
            );
            if (inlineEditId === ann.id) return;
            // In Edit Text mode, clicking an edited PDF block enters inline typing directly
            // instead of accidentally dragging it off its original line!
            if (ann.tool === 'textEdit' && activeTool === 'text') {
              setInlineEditId(ann.id);
              setInlineEditDraft(ann.text ?? '');
              return;
            }
            // Prevent browser native image drag, text selection, or touch scroll from hijacking the drag
            e.preventDefault();
            try {
              window.getSelection()?.removeAllRanges();
            } catch {
              // ignore
            }
            setMoving({
              id: ann.id,
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              origX: ann.x,
              origY: ann.y,
              hasDragged: false,
            });
          };

          if (ann.tool === 'textEdit') {
            const quads = getProjectedQuadsForAnnotation(
              ann,
              viewport,
              width,
              height
            );
            const first = quads[0];
            if (!first) return null;
            const resolvedLineHeight =
              ann.lineHeight ?? DEFAULT_TEXT_EDIT_FORMAT.lineHeight;
            const computedPxSize = Math.max(
              8,
              (ann.fontSize ?? 12) * Math.max(0.4, scale)
            );
            const coverBg =
              ann.coverBgColor && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(ann.coverBgColor)
                ? ann.coverBgColor
                : '#FFFFFF';
            const hasHighlightBg =
              Boolean(ann.highlightBgColor) &&
              ann.highlightBgColor !== 'transparent' &&
              ann.highlightBgColor !== 'rgba(0, 0, 0, 0)';
            const containerBg = hasHighlightBg ? ann.highlightBgColor! : coverBg;
            const isInline = inlineEditId === ann.id;
            const pushDownY = textBlockOffsets[ann.id] ?? 0;

            // Compute exact union bounding box of the ENTIRE paragraph/block
            // with expanded vertical padding (top - 3px, bottom + 4px) so descenders & lower edges never half-slice
            const maskPadX = 3;
            const maskPadTop = 3;
            const maskPadBottom = 4;
            const quadsMaxRight = quads.reduce(
              (acc, q) => Math.max(acc, q.box.x + q.box.w),
              first.box.x + first.box.w
            );
            const quadsMinLeft = quads.reduce(
              (acc, q) => Math.min(acc, q.box.x),
              first.box.x
            );
            const quadsMaxBottom = quads.reduce(
              (acc, q) => Math.max(acc, q.box.y + q.box.h),
              first.box.y + first.box.h
            );
            const quadsMinTop = quads.reduce(
              (acc, q) => Math.min(acc, q.box.y),
              first.box.y
            );
            const unionLeft = Math.max(0, quadsMinLeft - maskPadX);
            const unionTop = Math.max(0, quadsMinTop - maskPadTop);
            const unionW = Math.max(
              40,
              Math.min(width - unionLeft, quadsMaxRight - quadsMinLeft + maskPadX * 2)
            );
            const unionH = Math.max(
              18,
              Math.min(
                height - unionTop,
                quadsMaxBottom - quadsMinTop + maskPadTop + maskPadBottom
              )
            );

            // Deleted or emptied original PDF text block: render ONLY a seamless, non-interactive
            // solid background mask matching the page color (no border, no resize handle, no hover, no text).
            // Only Reset / Reset Page removes this mask and restores the original PDF text.
            if (!isInline && (ann.deleted || (ann.text ?? '').trim().length === 0)) {
              return (
                <div
                  key={ann.id}
                  data-text-cover-patch="true"
                  data-text-mask-only={ann.id}
                  data-deleted-pdf-block="true"
                  style={{
                    left: unionLeft,
                    top: unionTop + reflowShiftPx,
                    width: unionW,
                    height: unionH,
                    backgroundColor: coverBg,
                    border: 'none',
                    outline: 'none',
                    boxShadow: 'none',
                    padding: 0,
                    overflow: 'hidden',
                    pointerEvents: 'none',
                    zIndex: 2,
                  }}
                  className="absolute"
                />
              );
            }

            const isMovedByUser =
              Math.abs(left - quadsMinLeft) > 6 ||
              Math.abs(ann.y * height - quadsMinTop) > 6;
            const containerLeft = isMovedByUser ? left : unionLeft;
            const containerTop =
              (isMovedByUser ? top : unionTop + reflowShiftPx) + pushDownY;
            const containerW = Math.min(
              Math.max(unionW + 4, w + maskPadX * 2, 80),
              Math.max(80, width - containerLeft - 4)
            );
            const boxH = Math.max(
              unionH,
              computedPxSize * resolvedLineHeight + maskPadTop + maskPadBottom
            );
            const decoParts: string[] = [];
            if (ann.isUnderline) decoParts.push('underline');
            if (ann.isStrikethrough) decoParts.push('line-through');
            const subSupScale = ann.isSubscript || ann.isSuperscript ? 0.75 : 1;
            const sharedTypography: React.CSSProperties = {
              fontFamily: getCssFontFamily(ann.fontFamily),
              color: ann.color,
              fontSize: computedPxSize * subSupScale,
              fontWeight: ann.isBold ? 700 : 400,
              fontStyle: ann.isItalic ? 'italic' : 'normal',
              textDecorationLine:
                decoParts.length > 0 ? decoParts.join(' ') : 'none',
              verticalAlign: ann.isSuperscript
                ? 'super'
                : ann.isSubscript
                  ? 'sub'
                  : undefined,
              textAlign: ann.textAlign ?? 'left',
              lineHeight: resolvedLineHeight,
              letterSpacing: ann.letterSpacing
                ? `${ann.letterSpacing}px`
                : undefined,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'break-word',
              wordWrap: 'break-word',
              wordBreak: 'normal',
              boxSizing: 'border-box',
              padding: `${maskPadTop}px ${maskPadX}px ${maskPadBottom}px ${
                maskPadX + (ann.indentLevel ?? 0) * 16
              }px`,
              margin: 0,
            };

            return (
              <React.Fragment key={ann.id}>
                {/* Single solid opaque union cover patch clipped tightly to its own line box and strictly below all edits */}
                {(isMovedByUser || pushDownY > 0.5) && (
                  <div
                    data-text-cover-patch="true"
                    data-text-union-mask={ann.id}
                    style={{
                      left: unionLeft,
                      top: unionTop,
                      width: unionW,
                      height: unionH,
                      backgroundColor: coverBg,
                      border: 'none',
                      outline: 'none',
                      boxShadow: 'none',
                      padding: 0,
                      overflow: 'hidden',
                      pointerEvents: 'none',
                      zIndex: 2,
                    }}
                    className="absolute"
                  />
                )}

                {/* Unified Solid Opaque Mask + Editable Paragraph Container (height: auto, minHeight >= original paragraph union height) */}
                <div
                  ref={(node) => {
                    if (node) {
                      textBlockNodeMapRef.current.set(ann.id, node);
                    } else {
                      textBlockNodeMapRef.current.delete(ann.id);
                    }
                  }}
                  data-text-annotation-id={ann.id}
                  data-multi-selected={isInMulti ? 'true' : undefined}
                  onPointerDown={startDrag}
                  onDoubleClick={(e) => {
                    if (!canInteractText || e.ctrlKey || e.metaKey) return;
                    e.stopPropagation();
                    setMultiSelectedIds([]);
                    selectBox(ann.id, true);
                    setInlineEditId(ann.id);
                    setInlineEditDraft(ann.text ?? '');
                  }}
                  style={{
                    left: containerLeft,
                    top: containerTop,
                    width: containerW,
                    height: 'auto',
                    minHeight: boxH,
                    backgroundColor: coverBg,
                    zIndex: isInline ? 18 : isSel ? 14 : 8,
                    transform:
                      ann.rotation && Math.abs(ann.rotation) > 0.2
                        ? `rotate(${ann.rotation}deg)`
                        : undefined,
                    transformOrigin: 'center center',
                    boxSizing: 'border-box',
                  }}
                  className={`absolute rounded-[2px] ${
                    canInteractText
                      ? formatPainterStyle
                        ? 'pointer-events-auto cursor-crosshair'
                        : activeTool === 'text'
                          ? 'pointer-events-auto cursor-text'
                          : 'pointer-events-auto cursor-move'
                      : 'pointer-events-none'
                  } ${
                    isInline
                      ? 'ring-2 ring-[#2563EB]/60 shadow-xs'
                      : isInMulti
                        ? 'outline outline-2 outline-[#2563EB] ring-2 ring-[#2563EB]/25'
                        : isSel
                          ? 'outline outline-1 outline-[#2563EB]/70'
                          : ''
                  } ${highlightedChangeId === ann.id ? 'ff-change-flash' : ''}`}
                >
                  {isInline ? (
                    <>
                      <textarea
                        ref={inlineTextareaRef}
                        autoFocus
                        rows={1}
                        value={inlineEditDraft}
                        onPointerDown={(e) => e.stopPropagation()}
                        onPaste={(e) => handlePasteStructuredTableInEdit(e, ann)}
                        onChange={(e) => setInlineEditDraft(e.target.value)}
                        onBlur={() => commitInlineTextBoxEdit(ann)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            cancelInlineTextBoxEdit(ann);
                          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                            e.preventDefault();
                            commitInlineTextBoxEdit(ann);
                          }
                        }}
                        style={{
                          ...sharedTypography,
                          backgroundColor: containerBg,
                          width: '100%',
                          minHeight: boxH,
                          border: 0,
                          outline: 'none',
                          resize: 'none',
                          overflow: 'hidden',
                          display: 'block',
                        }}
                        className="block w-full focus:outline-none"
                      />
                      {/* Compact inline Done / Reset pill while actively typing */}
                      <div
                        onMouseDown={(e) => e.preventDefault()}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute -top-7 right-0 z-20 flex items-center gap-1 bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md shadow-sm px-1 py-0.5 text-[10px] font-sans font-normal not-italic no-underline text-[#141B29] dark:text-slate-100 whitespace-nowrap"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            commitInlineTextBoxEdit(ann);
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#2563EB] text-white font-medium cursor-pointer"
                          title="Finish editing (Ctrl+Enter)"
                        >
                          <Check className="w-2.5 h-2.5" />
                          <span>Done</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            resetTextEditBlock(ann);
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Restore original PDF text"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Reset</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSelectedItems([ann.id]);
                          }}
                          className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#D93025] text-white cursor-pointer"
                          title="Delete / hide PDF text"
                          aria-label="Delete PDF text"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div
                      style={{
                        ...sharedTypography,
                        backgroundColor: containerBg,
                        width: '100%',
                        minHeight: boxH,
                      }}
                    >
                      {ann.text}
                    </div>
                  )}

                  {isSel && !isInline && multiSelectedIds.length < 2 && (
                    <>
                      {/* Compact floating action bar (Edit, Move, Reset, Delete) */}
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute -top-8 left-0 z-20 flex items-center gap-1 bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md shadow px-1 py-0.5 text-[10px] font-sans font-normal not-italic no-underline text-[#141B29] dark:text-slate-100 whitespace-nowrap"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInlineEditId(ann.id);
                            setInlineEditDraft(ann.text ?? '');
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit text"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setMoving({
                              id: ann.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origX: ann.x,
                              origY: ann.y,
                              hasDragged: true,
                            });
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-grab active:cursor-grabbing"
                          title="Drag to reposition text block"
                        >
                          <Move className="w-2.5 h-2.5" />
                          <span>Move</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            resetTextEditBlock(ann);
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Reset block back to original PDF text"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Reset</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSelectedItems([ann.id]);
                          }}
                          className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#D93025] text-white cursor-pointer"
                          title="Delete / hide PDF text"
                          aria-label="Delete edited text"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>

                      {/* Subtle bottom-right resize handle */}
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setResizing({
                            id: ann.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origW: Math.max(0.08, ann.w),
                            origH: Math.max(0.03, ann.h),
                          });
                        }}
                        title="Drag to resize box width"
                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-xs bg-[#2563EB] border border-white cursor-nwse-resize"
                      />
                    </>
                  )}
                </div>
              </React.Fragment>
            );
          }

          if (ann.tool === 'text') {
            const isInline = inlineEditId === ann.id;
            const resolvedLineHeight =
              ann.lineHeight ?? DEFAULT_TEXT_EDIT_FORMAT.lineHeight;
            const computedPxSize = Math.max(
              9,
              (ann.fontSize ?? 13) * Math.max(0.45, scale)
            );
            const pushDownY = textBlockOffsets[ann.id] ?? 0;
            const containerW = Math.min(
              Math.max(96, w),
              Math.max(96, width - left - 6)
            );
            const minBoxH = Math.max(24, h);
            const boxBg =
              ann.highlightBgColor && ann.highlightBgColor !== 'transparent'
                ? ann.highlightBgColor
                : isSel || isInline
                  ? 'rgba(255,255,255,0.92)'
                  : 'transparent';
            const decoParts: string[] = [];
            if (ann.isUnderline) decoParts.push('underline');
            if (ann.isStrikethrough) decoParts.push('line-through');
            const subSupScale = ann.isSubscript || ann.isSuperscript ? 0.75 : 1;
            const sharedTypography: React.CSSProperties = {
              fontFamily: getCssFontFamily(ann.fontFamily),
              color: ann.color,
              fontSize: computedPxSize * subSupScale,
              fontWeight: ann.isBold ? 700 : 400,
              fontStyle: ann.isItalic ? 'italic' : 'normal',
              textDecorationLine:
                decoParts.length > 0 ? decoParts.join(' ') : 'none',
              verticalAlign: ann.isSuperscript
                ? 'super'
                : ann.isSubscript
                  ? 'sub'
                  : undefined,
              textAlign: ann.textAlign ?? 'left',
              lineHeight: resolvedLineHeight,
              letterSpacing: ann.letterSpacing
                ? `${ann.letterSpacing}px`
                : undefined,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'break-word',
              wordWrap: 'break-word',
              wordBreak: 'normal',
              boxSizing: 'border-box',
              padding: `2px 6px 2px ${6 + (ann.indentLevel ?? 0) * 16}px`,
              margin: 0,
            };

            return (
              <div
                key={ann.id}
                ref={(node) => {
                  if (node) {
                    textBlockNodeMapRef.current.set(ann.id, node);
                  } else {
                    textBlockNodeMapRef.current.delete(ann.id);
                  }
                }}
                data-text-annotation-id={ann.id}
                data-multi-selected={isInMulti ? 'true' : undefined}
                onPointerDown={startDrag}
                onDoubleClick={(e) => {
                  if (!canInteractText || e.ctrlKey || e.metaKey) return;
                  e.stopPropagation();
                  setMultiSelectedIds([]);
                  selectBox(ann.id, true);
                  setInlineEditId(ann.id);
                  setInlineEditDraft(ann.text ?? '');
                }}
                style={{
                  left,
                  top: top + pushDownY,
                  width: containerW,
                  height: 'auto',
                  minHeight: minBoxH,
                  backgroundColor: boxBg,
                  zIndex: isInline ? 18 : isSel ? 14 : 6,
                  transform:
                    ann.rotation && Math.abs(ann.rotation) > 0.2
                      ? `rotate(${ann.rotation}deg)`
                      : undefined,
                  transformOrigin: 'center center',
                  boxSizing: 'border-box',
                }}
                className={`absolute rounded-xs ${
                  canInteractText
                    ? formatPainterStyle
                      ? 'pointer-events-auto cursor-crosshair'
                      : 'pointer-events-auto cursor-move'
                    : 'pointer-events-none'
                } ${
                  isInMulti
                    ? 'outline outline-2 outline-[#2563EB] ring-2 ring-[#2563EB]/25'
                    : isSel
                      ? 'outline outline-1 outline-[#2563EB]/70'
                      : ''
                } ${highlightedChangeId === ann.id ? 'ff-change-flash' : ''}`}
              >
                {isInline ? (
                  <textarea
                    ref={inlineTextareaRef}
                    autoFocus
                    rows={1}
                    value={inlineEditDraft}
                    onPointerDown={(e) => e.stopPropagation()}
                    onPaste={(e) => handlePasteStructuredTableInEdit(e, ann)}
                    onChange={(e) => setInlineEditDraft(e.target.value)}
                    onBlur={() => commitInlineTextBoxEdit(ann)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        cancelInlineTextBoxEdit(ann);
                      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        commitInlineTextBoxEdit(ann);
                      }
                    }}
                    style={{
                      ...sharedTypography,
                      backgroundColor: boxBg,
                      width: '100%',
                      minHeight: minBoxH,
                      border: 0,
                      outline: 'none',
                      resize: 'none',
                      overflow: 'hidden',
                      display: 'block',
                    }}
                    className="block w-full focus:outline-none"
                  />
                ) : (
                  <div
                    style={{
                      ...sharedTypography,
                      width: '100%',
                      minHeight: minBoxH,
                    }}
                  >
                    {ann.handwritingWords && ann.handwritingWords.length > 0 && ann.text
                      ? (() => {
                          const raw = ann.text;
                          const tokens = raw.split(/(\s+)/);
                          let hwCursor = 0;
                          return tokens.map((tok, tIdx) => {
                            if (!tok || /^\s+$/.test(tok) || tok === '•' || tok === '-') {
                              return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
                            }
                            const matchedWord =
                              ann.handwritingWords?.find(
                                (w, wi) => wi >= hwCursor && w.text === tok
                              ) ?? ann.handwritingWords?.[hwCursor];
                            if (matchedWord) {
                              hwCursor = Math.min(
                                (ann.handwritingWords?.length ?? 1) - 1,
                                hwCursor + 1
                              );
                            }
                            const hasAlts =
                              matchedWord &&
                              matchedWord.alternatives &&
                              matchedWord.alternatives.length > 1;
                            const openWordMenu = (clientX: number, clientY: number) => {
                              if (!matchedWord || !hasAlts) return;
                              setWordAltMenu({
                                annId: ann.id,
                                wordId: matchedWord.id,
                                wordText: tok,
                                alternatives: matchedWord.alternatives,
                                left: Math.max(8, Math.min(window.innerWidth - 180, clientX)),
                                top: Math.max(8, Math.min(window.innerHeight - 180, clientY + 8)),
                              });
                            };
                            return (
                              <span
                                key={tIdx}
                                data-hw-word={matchedWord?.id}
                                title={hasAlts ? 'Long-press or right-click for alternatives' : undefined}
                                onContextMenu={(e) => {
                                  if (!hasAlts) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  openWordMenu(e.clientX, e.clientY);
                                }}
                                onPointerDown={(e) => {
                                  if (!hasAlts) return;
                                  const cx = e.clientX;
                                  const cy = e.clientY;
                                  if (wordLongPressTimerRef.current !== null) {
                                    window.clearTimeout(wordLongPressTimerRef.current);
                                  }
                                  wordLongPressTimerRef.current = window.setTimeout(() => {
                                    wordLongPressTimerRef.current = null;
                                    openWordMenu(cx, cy);
                                  }, 450);
                                }}
                                onPointerUp={() => {
                                  if (wordLongPressTimerRef.current !== null) {
                                    window.clearTimeout(wordLongPressTimerRef.current);
                                    wordLongPressTimerRef.current = null;
                                  }
                                }}
                                onPointerLeave={() => {
                                  if (wordLongPressTimerRef.current !== null) {
                                    window.clearTimeout(wordLongPressTimerRef.current);
                                    wordLongPressTimerRef.current = null;
                                  }
                                }}
                                onPointerCancel={() => {
                                  if (wordLongPressTimerRef.current !== null) {
                                    window.clearTimeout(wordLongPressTimerRef.current);
                                    wordLongPressTimerRef.current = null;
                                  }
                                }}
                                className={
                                  matchedWord?.lowConfidence
                                    ? 'underline decoration-dotted decoration-amber-500/80 underline-offset-2'
                                    : undefined
                                }
                              >
                                {tok}
                              </span>
                            );
                          });
                        })()
                      : ann.text}
                  </div>
                )}

                {wordAltMenu && wordAltMenu.annId === ann.id && (
                  <div
                    data-hw-word-alt-menu="true"
                    onPointerDown={(e) => e.stopPropagation()}
                    style={{
                      position: 'fixed',
                      left: wordAltMenu.left,
                      top: wordAltMenu.top,
                      zIndex: 9999,
                    }}
                    className="min-w-[140px] max-w-[220px] rounded-xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-xl p-1 text-xs font-sans text-[#141B29] dark:text-slate-100"
                  >
                    <div className="px-2 py-1 text-[10px] font-semibold text-[#5A6578] dark:text-slate-400 flex items-center justify-between gap-2">
                      <span>Alternatives</span>
                      <button
                        type="button"
                        onClick={() => setWordAltMenu(null)}
                        className="hover:text-[#D93025] cursor-pointer"
                        aria-label="Close alternatives"
                      >
                        ×
                      </button>
                    </div>
                    {wordAltMenu.alternatives.map((alt) => (
                      <button
                        key={alt.text}
                        type="button"
                        onClick={() => {
                          const nextWords = (ann.handwritingWords ?? []).map((w) =>
                            w.id === wordAltMenu.wordId
                              ? {...w, text: alt.text, lowConfidence: false}
                              : w
                          );
                          const nextText = (ann.text ?? '').replace(
                            wordAltMenu.wordText,
                            alt.text
                          );
                          recordUserCorrection(wordAltMenu.wordText, alt.text);
                          onUpdateAnnotation(ann.id, {
                            text: nextText,
                            handwritingWords: nextWords,
                          });
                          setWordAltMenu(null);
                        }}
                        className={`w-full text-left px-2 py-1 rounded-lg flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 ${
                          alt.text === wordAltMenu.wordText ? 'font-semibold text-[#D93025]' : ''
                        }`}
                      >
                        <span className="truncate">{alt.text}</span>
                        <span className="text-[10px] font-mono opacity-60">
                          {Math.round(alt.confidence * 100)}%
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {isSel && !isInline && multiSelectedIds.length < 2 && (
                  <>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="absolute -top-7 left-0 flex items-center gap-1 bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md shadow px-1 py-0.5 text-[10px] font-sans font-normal not-italic no-underline text-[#141B29] dark:text-slate-100 whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInlineEditId(ann.id);
                          setInlineEditDraft(ann.text ?? '');
                        }}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSelectedItems([ann.id]);
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#D93025] text-white cursor-pointer"
                        aria-label="Delete text"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const parent = e.currentTarget.parentElement;
                        if (!parent) return;
                        const r = parent.getBoundingClientRect();
                        setRotating({
                          id: ann.id,
                          centerX: r.left + r.width / 2,
                          centerY: r.top + r.height / 2,
                        });
                      }}
                      title="Drag to rotate"
                      aria-label="Rotate text box"
                      className="absolute -top-3.5 right-0 w-4 h-4 rounded-full bg-white dark:bg-[#18202F] border border-[#D93025] text-[#D93025] flex items-center justify-center shadow-xs cursor-grab"
                    >
                      <RotateCw className="w-2.5 h-2.5" />
                    </button>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setResizing({
                          id: ann.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origW: Math.max(0.1, ann.w),
                          origH: Math.max(0.035, ann.h),
                        });
                      }}
                      title="Drag to resize text box"
                      className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-xs bg-[#D93025] border border-white cursor-nwse-resize"
                    />
                  </>
                )}
              </div>
            );
          }

          if (ann.tool === 'table' && ann.tableData) {
            const tableW = Math.min(
              Math.max(160, w),
              Math.max(160, width - left - 8)
            );
            const tableBg = ann.coverBgColor || '#FFFFFF';
            return (
              <div
                key={ann.id}
                ref={(node) => {
                  if (node) {
                    textBlockNodeMapRef.current.set(ann.id, node);
                  } else {
                    textBlockNodeMapRef.current.delete(ann.id);
                  }
                }}
                data-table-annotation-id={ann.id}
                onPointerDown={(e) => {
                  if (activeTool === 'select' || activeTool === 'text') {
                    e.stopPropagation();
                    selectBox(ann.id, true);
                  }
                }}
                style={{
                  left,
                  top,
                  width: tableW,
                  backgroundColor:
                    readingFilter === 'dark' ? '#18202F' : tableBg,
                  zIndex: isSel ? 16 : 8,
                }}
                className={`absolute rounded-md p-1 shadow-xs pointer-events-auto focus-within:!z-[35] ${
                  isSel
                    ? 'ring-2 ring-[#2563EB]/60'
                    : 'ring-1 ring-slate-300/70 dark:ring-slate-600/70'
                } ${highlightedChangeId === ann.id ? 'ff-change-flash' : ''}`}
              >
                {isSel && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setMoving({
                        id: ann.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: ann.x,
                        origY: ann.y,
                        hasDragged: true,
                      });
                    }}
                    className="absolute -top-6 left-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-[#18202F] border border-slate-200 dark:border-slate-700 shadow-xs text-[10px] text-[#5A6578] dark:text-slate-300 cursor-grab active:cursor-grabbing select-none"
                    title="Drag to move table"
                  >
                    <Move className="w-2.5 h-2.5" />
                    <span>Move table</span>
                  </div>
                )}
                <EditableTableBlock
                  table={ann.tableData}
                  isDark={readingFilter === 'dark'}
                  paperColor={readingFilter === 'dark' ? '#18202F' : tableBg}
                  fontSizePx={Math.max(10, Math.round((ann.fontSize ?? 11) * Math.max(0.75, scale)))}
                  compact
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
                {isSel && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setResizing({
                        id: ann.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origW: Math.max(0.2, ann.w),
                        origH: Math.max(0.06, ann.h),
                      });
                    }}
                    title="Drag to resize table width"
                    className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-xs bg-[#2563EB] border border-white cursor-nwse-resize"
                  />
                )}
              </div>
            );
          }

          if (ann.tool === 'note') {
            return (
              <StickyNoteCard
                key={ann.id}
                note={{
                  id: ann.id,
                  pageNumber: ann.pageNumber,
                  x: ann.x,
                  y: ann.y + reflowShiftNorm,
                  w: ann.w,
                  h: ann.h,
                  title: ann.title,
                  text: ann.text ?? '',
                  textColor: ann.textColor,
                  color: ann.color,
                  paperStyle: ann.paperStyle,
                  noteType: ann.noteType,
                  noteTemplate: ann.noteTemplate,
                  collapsed: ann.collapsed ?? stickyStartCollapsed,
                  pinnedOpen: ann.pinnedOpen,
                  pinnedEveryPage: ann.pinnedEveryPage,
                  shadow: ann.shadow,
                  tilt: ann.tilt,
                  tags: ann.tags,
                  resolved: ann.resolved,
                  anchorPoint: ann.anchorPoint,
                  showConnector: ann.showConnector,
                  zoomPositions: ann.zoomPositions,
                  flashcardId: ann.flashcardId,
                  inkStrokes: ann.inkStrokes,
                  attachmentImage: ann.attachmentImage,
                  attachmentAudio: ann.attachmentAudio,
                  stickyFontSize: ann.stickyFontSize,
                  stickyFontFamily: ann.stickyFontFamily,
                  stickyFontSizePx: ann.stickyFontSizePx,
                  stickyBold: ann.stickyBold,
                  stickyItalic: ann.stickyItalic,
                  stickyTextAlign: ann.stickyTextAlign,
                  stickyLineHeight: ann.stickyLineHeight,
                  fitTextToSticker: ann.fitTextToSticker,
                  stickyRichSegments: ann.stickyRichSegments,
                  stickyVariant: ann.stickyVariant,
                  edgeSide: ann.edgeSide,
                  locked: ann.locked,
                  zOrder: ann.zOrder,
                  rotation: ann.rotation,
                  createdAt: ann.createdAt,
                  updatedAt: ann.updatedAt,
                }}
                pageWidth={width}
                pageHeight={height}
                zoom={scale}
                readingFilter={readingFilter}
                interactive={activeTool === 'select'}
                highlighted={highlightedChangeId === ann.id}
                defaultShowConnector={stickyShowConnectors}
                defaultAllowShadowTilt={stickyAllowShadowTilt}
                onUpdate={(patch) => {
                  const normalizedPatch =
                    patch.y !== undefined && reflowShiftNorm > 0
                      ? {...patch, y: Math.max(0, patch.y - reflowShiftNorm)}
                      : patch;
                  onUpdateAnnotation(ann.id, normalizedPatch);
                }}
                onDelete={() => deleteSelectedItems([ann.id])}
                onDuplicate={() => duplicateAnnotation(ann)}
                onBringToFront={() => bringAnnotationToFront(ann)}
                onSendToBack={() => sendAnnotationToBack(ann)}
                onJumpToPage={onJumpToPage}
              />
            );
          }

          if (ann.tool === 'stamp') {
            return (
              <div
                key={ann.id}
                data-multi-selected={isInMulti ? 'true' : undefined}
                onPointerDown={startDrag}
                style={{
                  left,
                  top,
                  width: Math.max(96, w),
                  height: Math.max(28, h),
                  borderColor: ann.color,
                  borderStyle:
                    ann.customStampBorder === 'dashed'
                      ? 'dashed'
                      : ann.customStampBorder === 'double'
                        ? 'double'
                        : 'solid',
                  color: ann.color,
                }}
                className={`absolute border-2 rounded-xs flex items-center justify-center font-bold tracking-wider text-xs bg-white/55 px-2 whitespace-nowrap ${
                  activeTool === 'select'
                    ? 'pointer-events-auto cursor-move'
                    : 'pointer-events-none'
                } ${
                  isInMulti
                    ? 'outline outline-2 outline-[#2563EB] ring-2 ring-[#2563EB]/25'
                    : isSel
                      ? 'ring-2 ring-[#D93025]/50'
                      : ''
                } ${highlightedChangeId === ann.id ? 'ff-change-flash' : ''}`}
              >
                {ann.customStampText ?? ann.stampKind ?? 'APPROVED'}
                {isSel && multiSelectedIds.length < 2 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSelectedItems([ann.id]);
                    }}
                    className="absolute -top-5 -right-1 bg-[#D93025] text-white rounded p-0.5 cursor-pointer"
                    aria-label="Delete stamp"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          }

          if ((ann.tool === 'image' || ann.tool === 'signature') && ann.imageDataUrl) {
            const fmt = normalizeImageFormat(ann.imageFormat);
            const cssFilter = buildImageCssFilter(fmt);
            const frame = getImageFrameStyles(fmt);
            const isImgSelected = isSel || selectedImageId === ann.id;
            const isBehindText = fmt.wrapMode === 'behind';
            const isBeingMoved = moving?.id === ann.id;
            const baseZ = isBehindText
              ? 1
              : fmt.wrapMode === 'in-front'
                ? 24
                : 14;
            const zIndex = isBehindText
              ? Math.max(1, 1 + (ann.zOrder ?? 0))
              : fmt.wrapMode === 'in-front'
                ? Math.max(20, baseZ + (ann.zOrder ?? 0))
                : Math.max(1, baseZ + (ann.zOrder ?? 0));
            const rotDeg = effRot ?? (ann.imageFormat?.rotation ?? ann.rotation ?? 0);
            const transformParts: string[] = [];
            if (Math.abs(rotDeg) > 0.2) transformParts.push(`rotate(${rotDeg}deg)`);
            if (fmt.flipH) transformParts.push('scaleX(-1)');
            if (fmt.flipV) transformParts.push('scaleY(-1)');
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

            // Behind-text images and LOCKED diagrams/stickers NEVER block PDF text selection or ink drawing across their body!
            const isLocked = Boolean(ann.locked);
            const bodyInteractive =
              activeTool === 'select' && !isLocked && (!isBehindText || isLiveTarget);
            const handleInsideTop = top < 26;

            return (
              <div
                key={ann.id}
                ref={(node) => {
                  if (
                    ann.tool === 'image' &&
                    (fmt.wrapMode === 'inline' || fmt.wrapMode === 'top-bottom')
                  ) {
                    if (node) textBlockNodeMapRef.current.set(ann.id, node);
                    else textBlockNodeMapRef.current.delete(ann.id);
                  }
                }}
                data-image-annotation-id={ann.id}
                data-wrap-mode={fmt.wrapMode}
                data-locked={isLocked ? 'true' : undefined}
                data-sticker={ann.isSticker ? 'true' : undefined}
                data-multi-selected={isInMulti ? 'true' : undefined}
                onPointerDown={bodyInteractive ? startDrag : undefined}
                onDragStart={(e) => e.preventDefault()}
                onContextMenu={(e) => {
                  if (isBeingMoved) e.preventDefault();
                  else openAnnContextMenu(e, ann.id);
                }}
                style={{
                  left,
                  top,
                  width: w,
                  height: h,
                  zIndex: isLocked ? 0 : isBeingMoved ? 35 : zIndex,
                  willChange: isBeingMoved ? 'left, top' : undefined,
                }}
                className={`absolute select-none touch-none ${
                  bodyInteractive
                    ? isBeingMoved
                      ? 'pointer-events-auto cursor-grabbing'
                      : 'pointer-events-auto cursor-grab'
                    : 'pointer-events-none'
                } ${
                  isInMulti
                    ? 'outline outline-2 outline-[#2563EB] ring-2 ring-[#2563EB]/25'
                    : isImgSelected
                      ? 'outline outline-2 outline-[#D93025]'
                      : ''
                } ${highlightedChangeId === ann.id ? 'ff-change-flash' : ''}`}
              >
                {/* Dedicated grab tab + subtle edge strips when Behind Text so interior passes clicks straight to PDF text */}
                {isBehindText && activeTool === 'select' && (
                  <>
                    <button
                      type="button"
                      data-behind-text-handle="true"
                      onPointerDown={startDrag}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectBox(ann.id, false, true);
                      }}
                      title="Drag or click to select behind-text image (text inside remains selectable)"
                      className={`pointer-events-auto absolute ${
                        handleInsideTop ? 'top-1 left-1' : '-top-5 left-0'
                      } z-20 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-medium bg-white/90 dark:bg-[#18202F]/90 text-[#475569] dark:text-slate-300 border ${
                        isImgSelected
                          ? 'border-[#D93025] text-[#D93025]'
                          : 'border-[#CBD5E1] dark:border-[#334155]'
                      } shadow-xs hover:border-[#D93025] hover:text-[#D93025] cursor-grab select-none touch-none`}
                    >
                      <Move className="w-2.5 h-2.5" />
                      <span>Behind text</span>
                    </button>
                    {/* 4-sided 6px border hit strips so user can tap/drag the frame edge without blocking interior text */}
                    <div
                      aria-hidden="true"
                      onPointerDown={startDrag}
                      className="pointer-events-auto absolute top-0 left-0 right-0 h-1.5 cursor-grab"
                    />
                    <div
                      aria-hidden="true"
                      onPointerDown={startDrag}
                      className="pointer-events-auto absolute bottom-0 left-0 right-0 h-1.5 cursor-grab"
                    />
                    <div
                      aria-hidden="true"
                      onPointerDown={startDrag}
                      className="pointer-events-auto absolute top-0 bottom-0 left-0 w-1.5 cursor-grab"
                    />
                    <div
                      aria-hidden="true"
                      onPointerDown={startDrag}
                      className="pointer-events-auto absolute top-0 bottom-0 right-0 w-1.5 cursor-grab"
                    />
                  </>
                )}

                {/* Behind-text pixels are rendered directly inside PdfPageCanvas's multiply blend layer;
                    inside AnnotationLayer render transparent box unless actively dragging/resizing/rotating */}
                {isBehindText && !isLiveTarget ? (
                  <div
                    style={{
                      width: w,
                      height: h,
                    }}
                    className="pointer-events-none"
                  />
                ) : (
                  <div
                    style={{
                      width: w,
                      height: h,
                      border: frame.border,
                      borderRadius: frame.borderRadius,
                      boxShadow: frame.boxShadow,
                      padding: frame.padding,
                      background:
                        fmt.wrapMode === 'in-front' && frame.backgroundColor === 'transparent'
                          ? '#FFFFFF'
                          : frame.backgroundColor,
                      opacity: isBehindText ? Math.min(0.45, fmt.opacity) : fmt.opacity,
                      transformOrigin: 'center center',
                      transform:
                        transformParts.length > 0
                          ? transformParts.join(' ')
                          : undefined,
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={ann.imageDataUrl}
                      alt={fmt.altText || ann.tool}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      style={{
                        filter: cssFilter === 'none' ? undefined : cssFilter,
                        clipPath,
                      }}
                      className="w-full h-full object-contain pointer-events-none select-none"
                    />
                  </div>
                )}
                {fmt.caption && (
                  <div className="absolute top-full left-0 right-0 mt-1 text-center text-[10px] italic text-[#475569] dark:text-slate-300 bg-white/85 dark:bg-[#151C28]/85 rounded px-1 py-0.5 truncate pointer-events-none">
                    {fmt.caption}
                  </div>
                )}
                {isImgSelected && multiSelectedIds.length < 2 && (
                  <>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="pointer-events-auto absolute -top-8 left-0 z-20 flex items-center gap-1 bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md shadow px-1 py-0.5 text-[10px] font-sans text-[#141B29] dark:text-slate-100 whitespace-nowrap select-none"
                    >
                      {ann.tool === 'image' && onSelectImageAnnotation && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectImageAnnotation(ann.id);
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Open Picture Format studio"
                        >
                          <Sliders className="w-2.5 h-2.5 text-[#D93025]" />
                          <span>Format</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateAnnotation(ann.id, {
                            locked: !ann.locked,
                            updatedAt: Date.now(),
                          });
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title={ann.locked ? 'Unlock' : 'Lock in place as background layer'}
                        aria-label={ann.locked ? 'Unlock image' : 'Lock image'}
                      >
                        {ann.locked ? (
                          <Unlock className="w-2.5 h-2.5 text-[#D93025]" />
                        ) : (
                          <Lock className="w-2.5 h-2.5 text-[#475569] dark:text-slate-300" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          bringAnnotationToFront(ann);
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Bring to front"
                        aria-label="Bring to front"
                      >
                        <ArrowUp className="w-2.5 h-2.5 text-[#475569] dark:text-slate-300" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sendAnnotationToBack(ann);
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Send to back"
                        aria-label="Send to back"
                      >
                        <ArrowDown className="w-2.5 h-2.5 text-[#475569] dark:text-slate-300" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateAnnotation(ann);
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Duplicate (Ctrl+D)"
                        aria-label="Duplicate image"
                      >
                        <Copy className="w-2.5 h-2.5 text-[#475569] dark:text-slate-300" />
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          const parentRect =
                            e.currentTarget.parentElement?.parentElement?.getBoundingClientRect();
                          if (!parentRect) return;
                          setRotating({
                            id: ann.id,
                            pointerId: e.pointerId,
                            centerX: parentRect.left + parentRect.width / 2,
                            centerY: parentRect.top + parentRect.height / 2,
                          });
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-grab touch-none"
                        title="Drag to rotate picture"
                        aria-label="Rotate image"
                      >
                        <RotateCw className="w-2.5 h-2.5 text-[#475569] dark:text-slate-300" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSelectedItems([ann.id]);
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#D93025] text-white cursor-pointer"
                        aria-label={`Delete ${ann.tool}`}
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        try {
                          window.getSelection()?.removeAllRanges();
                        } catch {
                          // ignore
                        }
                        setResizing({
                          id: ann.id,
                          pointerId: e.pointerId,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origW: Math.max(0.02, ann.w),
                          origH: Math.max(0.015, ann.h),
                        });
                      }}
                      title="Drag to resize"
                      className="pointer-events-auto absolute -bottom-2 -right-2 w-4 h-4 rounded-xs bg-[#D93025] border-2 border-white shadow cursor-nwse-resize touch-none"
                    />
                  </>
                )}
              </div>
            );
          }

          if (ann.tool === 'chart' && ann.chartData) {
            const chartW = Math.max(1, w);
            const chartH = Math.max(1, h);
            const chartRefW = 460;
            const chartRefH = Math.max(
              220,
              Math.min(720, Math.round(chartRefW * (chartH / chartW)))
            );
            const chartSvg = renderChartToSvg(
              ann.chartData,
              chartRefW,
              chartRefH,
              readingFilter === 'dark'
            );
            const chartSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(chartSvg)}`;
            return (
              <div
                key={ann.id}
                data-chart-annotation-id={ann.id}
                onPointerDown={startDrag}
                style={{
                  left,
                  top,
                  width: chartW,
                  height: chartH,
                  zIndex: isSel ? 16 : 9,
                }}
                className={`absolute rounded-lg overflow-hidden shadow-xs bg-white dark:bg-[#18202F] ${
                  activeTool === 'select'
                    ? 'pointer-events-auto cursor-move'
                    : 'pointer-events-none'
                } ${
                  isSel
                    ? 'ring-2 ring-[#2563EB]'
                    : 'ring-1 ring-slate-300/70 dark:ring-slate-600/70'
                } ${highlightedChangeId === ann.id ? 'ff-change-flash' : ''}`}
              >
                <img
                  src={chartSrc}
                  alt={ann.chartData.title || 'Chart'}
                  className="w-full h-full object-contain pointer-events-none select-none"
                />
                {isSel && multiSelectedIds.length < 2 && (
                  <>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="absolute -top-7 left-0 z-20 flex items-center gap-1 bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md shadow px-1 py-0.5 text-[10px] font-sans text-[#141B29] dark:text-slate-100 whitespace-nowrap"
                    >
                      {onEditChartAnnotation && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditChartAnnotation(ann);
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit chart data & styling"
                        >
                          <Pencil className="w-2.5 h-2.5 text-[#2563EB]" />
                          <span>Edit Chart</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSelectedItems([ann.id]);
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#D93025] text-white cursor-pointer"
                        aria-label="Delete chart"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setResizing({
                          id: ann.id,
                          pointerId: e.pointerId,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origW: Math.max(0.04, ann.w),
                          origH: Math.max(0.04, ann.h),
                        });
                      }}
                      title="Drag to resize chart"
                      className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-xs bg-[#2563EB] border border-white cursor-nwse-resize"
                    />
                  </>
                )}
              </div>
            );
          }

          if (ann.tool === 'diagram' && ann.diagramData) {
            const diagW = Math.max(1, w);
            const diagH = Math.max(1, h);
            const diagIntrinsicW = ann.diagramData.width || 680;
            const diagIntrinsicH = ann.diagramData.height || 400;
            const diagSvg = renderDiagramToSvg(
              ann.diagramData,
              diagIntrinsicW,
              diagIntrinsicH,
              readingFilter === 'dark'
            );
            const diagSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagSvg)}`;
            return (
              <div
                key={ann.id}
                data-diagram-annotation-id={ann.id}
                onPointerDown={startDrag}
                style={{
                  left,
                  top,
                  width: diagW,
                  height: diagH,
                  zIndex: isSel ? 16 : 9,
                }}
                className={`absolute rounded-lg overflow-hidden shadow-xs bg-white dark:bg-[#18202F] ${
                  activeTool === 'select'
                    ? 'pointer-events-auto cursor-move'
                    : 'pointer-events-none'
                } ${
                  isSel
                    ? 'ring-2 ring-[#D93025]'
                    : 'ring-1 ring-slate-300/70 dark:ring-slate-600/70'
                } ${highlightedChangeId === ann.id ? 'ff-change-flash' : ''}`}
              >
                <img
                  src={diagSrc}
                  alt={ann.diagramData.title || 'Diagram'}
                  className="w-full h-full object-contain pointer-events-none select-none"
                />
                {isSel && multiSelectedIds.length < 2 && (
                  <>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="absolute -top-7 left-0 z-20 flex items-center gap-1 bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md shadow px-1 py-0.5 text-[10px] font-sans text-[#141B29] dark:text-slate-100 whitespace-nowrap"
                    >
                      {onEditDiagramAnnotation && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditDiagramAnnotation(ann);
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit diagram in Diagram Studio"
                        >
                          <Pencil className="w-2.5 h-2.5 text-[#D93025]" />
                          <span>Edit Diagram</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSelectedItems([ann.id]);
                        }}
                        className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#D93025] text-white cursor-pointer"
                        aria-label="Delete diagram"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setResizing({
                          id: ann.id,
                          pointerId: e.pointerId,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origW: Math.max(0.04, ann.w),
                          origH: Math.max(0.04, ann.h),
                        });
                      }}
                      title="Drag to resize diagram (Shift for free aspect)"
                      className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-xs bg-[#D93025] border border-white cursor-nwse-resize"
                    />
                  </>
                )}
              </div>
            );
          }

          if (ann.tool === 'hyperlink') {
            const label = ann.text || ann.linkUrl || `Page ${ann.linkPageNumber ?? 1}`;
            const isInternal = Boolean(ann.linkPageNumber);
            return (
              <div
                key={ann.id}
                data-hyperlink-annotation-id={ann.id}
                onPointerDown={startDrag}
                style={{
                  left,
                  top,
                  minWidth: Math.max(80, w),
                  zIndex: isSel ? 15 : 8,
                }}
                className={`absolute px-1.5 py-0.5 rounded bg-white/85 dark:bg-[#151C28]/85 ${
                  activeTool === 'select'
                    ? 'pointer-events-auto cursor-move'
                    : 'pointer-events-none'
                } ${isSel ? 'ring-1 ring-[#2563EB]' : ''} ${
                  highlightedChangeId === ann.id ? 'ff-change-flash' : ''
                }`}
              >
                {isInternal ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (ann.linkPageNumber) onJumpToPage?.(ann.linkPageNumber);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-blue-400 underline cursor-pointer"
                    title={`Jump to page ${ann.linkPageNumber}`}
                  >
                    <span>{label}</span>
                  </button>
                ) : (() => {
                  const safeHref = sanitizeSafeUrl(ann.linkUrl);
                  if (!safeHref) {
                    return (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] dark:text-slate-400"
                        title="Unsafe link blocked"
                      >
                        <span>{label}</span>
                      </span>
                    );
                  }
                  return (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-blue-400 underline"
                      title={safeHref}
                    >
                      <span>{label}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  );
                })()}
                {isSel && multiSelectedIds.length < 2 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSelectedItems([ann.id]);
                    }}
                    className="absolute -top-5 -right-1 bg-[#D93025] text-white rounded p-0.5 cursor-pointer"
                    aria-label="Delete hyperlink"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          }

          if (ann.tool === 'equation') {
            return (
              <div
                key={ann.id}
                data-equation-annotation-id={ann.id}
                onPointerDown={startDrag}
                style={{
                  left,
                  top,
                  minWidth: Math.max(100, w),
                  color: ann.color || '#141B29',
                  fontSize: Math.max(12, (ann.fontSize ?? 16) * Math.max(0.65, scale)),
                  zIndex: isSel ? 15 : 8,
                }}
                className={`absolute px-2.5 py-1 rounded-md bg-white/90 dark:bg-[#151C28]/90 border border-[#E2E8F0] dark:border-[#243044] font-serif italic shadow-2xs ${
                  activeTool === 'select'
                    ? 'pointer-events-auto cursor-move'
                    : 'pointer-events-none'
                } ${isSel ? 'ring-2 ring-[#2563EB]' : ''} ${
                  highlightedChangeId === ann.id ? 'ff-change-flash' : ''
                }`}
              >
                {ann.text}
                {isSel && multiSelectedIds.length < 2 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSelectedItems([ann.id]);
                    }}
                    className="absolute -top-5 -right-1 bg-[#D93025] text-white rounded p-0.5 cursor-pointer"
                    aria-label="Delete equation"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          }

          // Delete button floating over selected SVG shapes
          if (isSel && multiSelectedIds.length < 2) {
            return (
              <button
                key={`del-${ann.id}`}
                type="button"
                style={{left: Math.max(0, left), top: Math.max(0, top - 22)}}
                onClick={(e) => {
                  e.stopPropagation();
                  deleteSelectedItems([ann.id]);
                }}
                className="absolute pointer-events-auto bg-[#D93025] text-white rounded px-1.5 py-0.5 text-[10px] flex items-center gap-1 shadow cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
            );
          }

          return null;
        })}

      {/* Movable & Resizable Highlight/Markup Comment Cards */}
      {!hideAnnotations &&
        pageAnns
          .filter(
            (ann) =>
              (ann.tool === 'highlight' ||
                ann.tool === 'underline' ||
                ann.tool === 'strikethrough') &&
              Boolean(ann.comment) &&
              Boolean(ann.commentBox) &&
              (!ann.commentBox!.collapsed || openCommentCardId === ann.id)
          )
          .map((ann) => {
            const box = ann.commentBox!;
            const quads = getProjectedQuadsForAnnotation(
              ann,
              viewport,
              width,
              height
            );
            const anchorQ = quads[0]?.box;
            const anchorPoint = anchorQ
              ? {
                  x: (anchorQ.x + anchorQ.w / 2) / Math.max(1, width),
                  y: (anchorQ.y + anchorQ.h / 2) / Math.max(1, height),
                  textSnippet: ann.selectedText,
                }
              : {x: ann.x, y: ann.y, textSnippet: ann.selectedText};
            return (
              <StickyNoteCard
                key={`comment-card-${ann.id}`}
                isCommentCard
                note={{
                  id: `comment-${ann.id}`,
                  pageNumber: ann.pageNumber,
                  x: box.x,
                  y: box.y,
                  w: box.w,
                  h: box.h,
                  title: ann.title || 'Highlight Comment',
                  text: ann.comment ?? '',
                  textColor: ann.textColor,
                  color: STICKY_COLOR_PRESETS[0].bg,
                  paperStyle: ann.paperStyle,
                  noteType: ann.noteType,
                  collapsed: Boolean(box.collapsed) && openCommentCardId !== ann.id,
                  pinnedOpen: box.pinnedOpen,
                  shadow: ann.shadow,
                  tilt: ann.tilt,
                  tags: ann.tags,
                  resolved: ann.resolved,
                  anchorPoint,
                  showConnector: ann.showConnector ?? stickyShowConnectors,
                  zoomPositions: ann.zoomPositions,
                  inkStrokes: ann.inkStrokes,
                  attachmentImage: ann.attachmentImage,
                  attachmentAudio: ann.attachmentAudio,
                  stickyFontSize: ann.stickyFontSize,
                  stickyFontFamily: ann.stickyFontFamily,
                  stickyFontSizePx: ann.stickyFontSizePx,
                  stickyBold: ann.stickyBold,
                  stickyItalic: ann.stickyItalic,
                  stickyTextAlign: ann.stickyTextAlign,
                  stickyLineHeight: ann.stickyLineHeight,
                  fitTextToSticker: ann.fitTextToSticker,
                  stickyRichSegments: ann.stickyRichSegments,
                  createdAt: ann.createdAt,
                  updatedAt: ann.updatedAt,
                }}
                pageWidth={width}
                pageHeight={height}
                zoom={scale}
                readingFilter={readingFilter}
                interactive={activeTool === 'select'}
                defaultShowConnector={stickyShowConnectors}
                defaultAllowShadowTilt={stickyAllowShadowTilt}
                onUpdate={(patch) => {
                  const nextBox = {
                    ...box,
                    ...(patch.x !== undefined ? {x: patch.x} : {}),
                    ...(patch.y !== undefined ? {y: patch.y} : {}),
                    ...(patch.w !== undefined ? {w: patch.w} : {}),
                    ...(patch.h !== undefined ? {h: patch.h} : {}),
                    ...(patch.collapsed !== undefined
                      ? {collapsed: patch.collapsed}
                      : {}),
                    ...(patch.pinnedOpen !== undefined
                      ? {pinnedOpen: patch.pinnedOpen}
                      : {}),
                  };
                  if (patch.collapsed === true && openCommentCardId === ann.id) {
                    setOpenCommentCardId(null);
                  }
                  onUpdateAnnotation(ann.id, {
                    ...(patch.title !== undefined ? {title: patch.title} : {}),
                    ...(patch.text !== undefined
                      ? {comment: patch.text}
                      : {}),
                    ...(patch.textColor !== undefined
                      ? {textColor: patch.textColor}
                      : {}),
                    ...(patch.paperStyle !== undefined
                      ? {paperStyle: patch.paperStyle}
                      : {}),
                    ...(patch.noteType !== undefined
                      ? {noteType: patch.noteType}
                      : {}),
                    ...(patch.shadow !== undefined
                      ? {shadow: patch.shadow}
                      : {}),
                    ...(patch.tilt !== undefined ? {tilt: patch.tilt} : {}),
                    ...(patch.tags !== undefined ? {tags: patch.tags} : {}),
                    ...(patch.resolved !== undefined
                      ? {resolved: patch.resolved}
                      : {}),
                    ...(patch.showConnector !== undefined
                      ? {showConnector: patch.showConnector}
                      : {}),
                    ...(patch.zoomPositions !== undefined
                      ? {zoomPositions: patch.zoomPositions}
                      : {}),
                    ...(patch.inkStrokes !== undefined
                      ? {inkStrokes: patch.inkStrokes}
                      : {}),
                    ...(patch.attachmentImage !== undefined
                      ? {attachmentImage: patch.attachmentImage}
                      : {}),
                    ...(patch.attachmentAudio !== undefined
                      ? {attachmentAudio: patch.attachmentAudio}
                      : {}),
                    ...(patch.stickyFontSize !== undefined
                      ? {stickyFontSize: patch.stickyFontSize}
                      : {}),
                    ...(patch.stickyFontFamily !== undefined
                      ? {stickyFontFamily: patch.stickyFontFamily}
                      : {}),
                    ...(patch.stickyFontSizePx !== undefined
                      ? {stickyFontSizePx: patch.stickyFontSizePx}
                      : {}),
                    ...(patch.stickyBold !== undefined
                      ? {stickyBold: patch.stickyBold}
                      : {}),
                    ...(patch.stickyItalic !== undefined
                      ? {stickyItalic: patch.stickyItalic}
                      : {}),
                    ...(patch.stickyTextAlign !== undefined
                      ? {stickyTextAlign: patch.stickyTextAlign}
                      : {}),
                    ...(patch.stickyLineHeight !== undefined
                      ? {stickyLineHeight: patch.stickyLineHeight}
                      : {}),
                    ...(patch.fitTextToSticker !== undefined
                      ? {fitTextToSticker: patch.fitTextToSticker}
                      : {}),
                    ...(patch.stickyRichSegments !== undefined
                      ? {stickyRichSegments: patch.stickyRichSegments}
                      : {}),
                    commentBox: nextBox,
                    updatedAt: Date.now(),
                  });
                }}
                onDelete={() => {
                  if (openCommentCardId === ann.id) setOpenCommentCardId(null);
                  onUpdateAnnotation(ann.id, {
                    comment: undefined,
                    commentBox: undefined,
                    updatedAt: Date.now(),
                  });
                }}
                onJumpToPage={onJumpToPage}
              />
            );
          })}

      {/* Floating Recolor / Comment / Remove Popover for Clicked Highlight, Underline, or Strikethrough */}
      {!hideAnnotations &&
        selectedMarkupAnn &&
        selectedMarkupAnchor &&
        (() => {
          const isEditingComment = editingCommentId === selectedMarkupAnn.id;
          const popW = isEditingComment ? 256 : 196;
          const popH = isEditingComment ? 140 : 38;
          const pos = computeSelectionPopupPosition({
            anchorCenterX: selectedMarkupAnchor.cx,
            selectionTopY: selectedMarkupAnchor.topY,
            selectionBottomY: selectedMarkupAnchor.bottomY,
            popupWidth: popW,
            popupHeight: popH,
            pageWidth: width,
            pageHeight: height,
            gap: 10,
            margin: 8,
          });
          const darkGlass = readingFilter === 'dark';
          return (
            <div
              ref={markupPopoverRef}
              style={{left: pos.left, top: pos.top}}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className={`absolute z-30 pointer-events-auto rounded-xl border backdrop-blur-md transition-colors duration-150 select-none ff-popup-enter ${
                darkGlass
                  ? 'bg-[#161E2E]/[0.85] hover:bg-[#161E2E] text-slate-100 border-slate-600/80 shadow-[0_8px_24px_rgba(0,0,0,0.42)]'
                  : 'bg-white/[0.84] hover:bg-white dark:bg-[#161E2E]/[0.85] dark:hover:bg-[#161E2E] text-[#141B29] dark:text-slate-100 border-slate-300/80 dark:border-slate-600/80 shadow-[0_8px_24px_rgba(15,23,42,0.14)]'
              }`}
            >
              <div className="min-h-11 sm:min-h-9 py-1 px-1.5 flex items-center gap-1 max-w-[300px]">
                {/* Recolor swatches (12 curated presets + custom colour picker) */}
                <div className="flex flex-wrap items-center gap-1 pr-1.5 border-r border-slate-300/70 dark:border-slate-600/70 max-w-[208px]">
                  {MARKER_PRESETS.map((preset) => {
                    const active =
                      selectedMarkupAnn.color.toLowerCase() ===
                      preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateAnnotation(selectedMarkupAnn.id, {
                            color: preset.hex,
                          })
                        }
                        className="w-6 h-6 sm:w-5 sm:h-5 rounded-full inline-flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                        title={`Recolor ${preset.label} (${preset.meaning})`}
                        aria-label={`Recolor ${preset.label}`}
                      >
                        <span
                          style={{backgroundColor: preset.hex}}
                          className={`w-4 h-4 rounded-full border border-black/20 flex items-center justify-center ${
                            active ? 'ring-2 ring-offset-1 ring-[#D93025]' : ''
                          }`}
                        >
                          {active && (
                            <Check className="w-2.5 h-2.5 text-slate-900" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                  <label
                    className="w-5 h-5 rounded-full border border-dashed border-slate-400 dark:border-slate-500 inline-flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-[#D93025] cursor-pointer relative overflow-hidden"
                    title="Pick custom recolour"
                  >
                    +
                    <input
                      type="color"
                      value={selectedMarkupAnn.color}
                      onChange={(e) =>
                        onUpdateAnnotation(selectedMarkupAnn.id, {
                          color: e.target.value,
                        })
                      }
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                      aria-label="Custom recolour"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isEditingComment) {
                      setEditingCommentId(null);
                    } else {
                      setEditingCommentId(selectedMarkupAnn.id);
                      setCommentDraft(selectedMarkupAnn.comment ?? '');
                    }
                  }}
                  className={`w-9 h-9 sm:w-7 sm:h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    selectedMarkupAnn.comment
                      ? 'bg-[#D93025]/12 text-[#D93025]'
                      : 'hover:bg-slate-900/[0.07] dark:hover:bg-white/12'
                  }`}
                  title={selectedMarkupAnn.comment ? 'Edit comment' : 'Add comment'}
                  aria-label={selectedMarkupAnn.comment ? 'Edit comment' : 'Add comment'}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>

                {onSendHighlightToNote && (
                  <button
                    type="button"
                    data-send-highlight-to-note="true"
                    onClick={() => {
                      const snippet =
                        selectedMarkupAnn.selectedText?.trim() ||
                        selectedMarkupAnn.comment?.trim() ||
                        `Highlight on Page ${pageNumber}`;
                      onSendHighlightToNote(snippet, pageNumber);
                      onSelectMarkup(null);
                    }}
                    className="w-9 h-9 sm:w-7 sm:h-7 rounded-lg inline-flex items-center justify-center text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer transition-colors"
                    title="Send to Note with [[p.N]] citation"
                    aria-label="Send highlight to note"
                  >
                    <BookPlus className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onDeleteAnnotation(selectedMarkupAnn.id);
                    setEditingCommentId(null);
                    onSelectMarkup(null);
                  }}
                  className="w-9 h-9 sm:w-7 sm:h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-[#DC2626] hover:bg-red-500/10 cursor-pointer transition-colors"
                  title="Remove markup"
                  aria-label="Remove markup"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {selectedMarkupAnn.comment && !isEditingComment && (
                <div className="px-2.5 pb-2 pt-1 border-t border-slate-200/80 dark:border-slate-700/70 max-w-[230px] space-y-1.5">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                    {selectedMarkupAnn.comment}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const existingBox = selectedMarkupAnn.commentBox;
                      const marginPos = computeMarginStickyPosition(
                        selectedMarkupAnchor.cx / Math.max(1, width),
                        selectedMarkupAnchor.topY / Math.max(1, height),
                        0
                      );
                      onUpdateAnnotation(selectedMarkupAnn.id, {
                        commentBox: existingBox
                          ? {...existingBox, collapsed: false, pinnedOpen: true}
                          : {
                              x: marginPos.x,
                              y: marginPos.y,
                              w: 0.26,
                              h: 0.18,
                              collapsed: false,
                              pinnedOpen: true,
                            },
                        updatedAt: Date.now(),
                      });
                      setOpenCommentCardId(selectedMarkupAnn.id);
                      onSelectMarkup(null);
                    }}
                    className="text-[10px] font-semibold text-[#D93025] hover:underline cursor-pointer"
                  >
                    Open movable / resizable comment card
                  </button>
                </div>
              )}

              {isEditingComment && (
                <div className="p-2 border-t border-slate-200/80 dark:border-slate-700/70 w-[256px] space-y-1.5">
                  <textarea
                    autoFocus
                    rows={2}
                    value={commentDraft}
                    onChange={(e) => setCommentDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        onUpdateAnnotation(selectedMarkupAnn.id, {
                          comment: commentDraft.trim() || undefined,
                        });
                        setEditingCommentId(null);
                      }
                    }}
                    placeholder="Write a comment..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141E] p-1.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingCommentId(null)}
                      className="px-2 py-1 text-[11px] text-slate-500 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateAnnotation(selectedMarkupAnn.id, {
                          comment: commentDraft.trim() || undefined,
                        });
                        setEditingCommentId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#D93025] text-white text-[11px] font-medium cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* Sticky Note Input Popover (sticky notes ONLY — never used for text overlays) */}
      {editingNote && (
        <div
          style={{
            left: Math.min(width - 220, Math.max(8, editingNote.x * width)),
            top: Math.min(height - 96, Math.max(8, editingNote.y * height)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-30 pointer-events-auto w-52 rounded-md bg-white dark:bg-[#18202F] border border-amber-500 shadow-lg p-2 space-y-1.5"
        >
          <div className="flex items-center gap-1 flex-wrap pb-0.5">
            {STICKY_COLOR_PRESETS.slice(0, 7).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setEditingNote({...editingNote, color: c.bg})}
                style={{backgroundColor: c.bg}}
                className={`w-4 h-4 rounded-full border border-black/25 cursor-pointer ${
                  (editingNote.color ?? STICKY_COLOR_PRESETS[0].bg).toLowerCase() ===
                  c.bg.toLowerCase()
                    ? 'ring-2 ring-offset-1 ring-[#D93025]'
                    : ''
                }`}
                title={c.label}
              />
            ))}
            <label
              className="w-4 h-4 rounded-full border border-dashed border-slate-400 flex items-center justify-center cursor-pointer overflow-hidden"
              title="Custom sticky colour"
            >
              <input
                type="color"
                value={editingNote.color ?? STICKY_COLOR_PRESETS[0].bg}
                onChange={(e) =>
                  setEditingNote({...editingNote, color: e.target.value})
                }
                className="w-6 h-6 -m-1 cursor-pointer border-0 bg-transparent"
              />
            </label>
          </div>
          <input
            type="text"
            value={editingNote.title ?? ''}
            onChange={(e) =>
              setEditingNote({...editingNote, title: e.target.value})
            }
            placeholder="Note title (optional)…"
            className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-1.5 py-1 text-xs font-bold text-[#141B29] dark:text-slate-100 focus:outline-none"
          />
          <textarea
            autoFocus
            rows={2}
            value={editingNote.value}
            onChange={(e) =>
              setEditingNote({...editingNote, value: e.target.value})
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitStickyNote();
              } else if (e.key === 'Escape') {
                setEditingNote(null);
              }
            }}
            placeholder="Type sticky note…"
            className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] p-1.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditingNote(null)}
              className="px-2 py-0.5 text-[11px] text-[#5A6578] hover:text-[#141B29] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={commitStickyNote}
              className="px-2.5 py-0.5 rounded bg-amber-600 text-white text-[11px] font-medium cursor-pointer"
            >
              Place
            </button>
          </div>
        </div>
      )}

      {/* Accessible Locked Background Layers chip bar (no hover/touch trap to unlock diagrams) */}
      {!hideAnnotations &&
        activeTool === 'select' &&
        pageAnns.some((a) => (a.tool === 'image' || a.tool === 'signature') && a.locked) && (
          <div
            data-locked-layers-bar="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute top-2 left-2 z-30 flex flex-wrap items-center gap-1 max-w-[70%]"
          >
            {pageAnns
              .filter((a) => (a.tool === 'image' || a.tool === 'signature') && a.locked)
              .map((lockedAnn) => (
                <button
                  key={lockedAnn.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateAnnotation(lockedAnn.id, {
                      locked: false,
                      updatedAt: Date.now(),
                    });
                    selectBox(lockedAnn.id, false, true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/85 text-white text-[10px] font-medium shadow hover:bg-[#D93025] cursor-pointer"
                  title="Tap to unlock and move/resize this locked layer"
                >
                  <Lock className="w-2.5 h-2.5" />
                  <span className="truncate max-w-[120px]">
                    {lockedAnn.stickerLabel ||
                      lockedAnn.imageFormat?.altText ||
                      'Locked image'}
                  </span>
                  <span className="opacity-80">· Unlock</span>
                </button>
              ))}
          </div>
        )}

      {/* Desktop Right-Click Context Menu for Images, Stickers, Shapes, Arrows & Callouts */}
      {contextMenu &&
        typeof document !== 'undefined' &&
        (() => {
          const target = pageAnns.find((a) => a.id === contextMenu.annId);
          if (!target) return null;
          return createPortal(
            <div
              role="menu"
              data-annotation-context-menu="true"
              onPointerDown={(e) => e.stopPropagation()}
              style={{left: contextMenu.x, top: contextMenu.y}}
              className="fixed z-[1000] min-w-[172px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] shadow-xl py-1 text-xs font-sans text-slate-800 dark:text-slate-100 select-none"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  bringAnnotationToFront(target);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5 opacity-70" />
                <span>Bring to front</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  sendAnnotationToBack(target);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5 opacity-70" />
                <span>Send to back</span>
              </button>
              {(target.tool === 'image' || target.tool === 'signature') && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    const nextRot = ((target.imageFormat?.rotation ?? target.rotation ?? 0) + 90) % 360;
                    onUpdateAnnotation(target.id, {
                      rotation: nextRot,
                      imageFormat: target.imageFormat
                        ? {...target.imageFormat, rotation: nextRot}
                        : undefined,
                      updatedAt: Date.now(),
                    });
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 opacity-70" />
                  <span>Rotate 90°</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  onUpdateAnnotation(target.id, {
                    locked: !target.locked,
                    updatedAt: Date.now(),
                  });
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                {target.locked ? (
                  <Unlock className="w-3.5 h-3.5 opacity-70" />
                ) : (
                  <Lock className="w-3.5 h-3.5 opacity-70" />
                )}
                <span>{target.locked ? 'Unlock' : 'Lock in place'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  duplicateAnnotation(target);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 opacity-70" />
                <span>Duplicate</span>
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
              <button
                type="button"
                role="menuitem"
                disabled={Boolean(target.locked)}
                onClick={() => {
                  setContextMenu(null);
                  if (!target.locked) deleteSelectedItems([target.id]);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-red-50 dark:hover:bg-red-950/40 text-[#DC2626] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{target.locked ? 'Locked (unlock to delete)' : 'Delete'}</span>
              </button>
            </div>,
            document.body
          );
        })()}
    </div>
  );
};
