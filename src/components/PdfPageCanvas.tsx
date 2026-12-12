import {ScanText, Square} from 'lucide-react';
import type {PDFDocumentProxy, PageViewport} from 'pdfjs-dist';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {pdfjsLib} from '../engines/pdfjsLoader';
import {
  extractGroupedLinesFromPdfPage,
  sampleCoverBackgroundColor,
  type GroupedPdfTextLine,
} from '../engines/pdfTextEditEngine';
import type {PdfRenderQueue} from '../engines/pdfViewportLayout';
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
import type {
  AnnotationTool,
  NotebookPaperStyle,
  PdfAnnotation,
  ReadingFilter,
  StampKind,
  StylusSettings,
  StylusStroke,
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
import {
  ImageOcclusionLayer,
  type OcclusionLayerMode,
} from './ImageOcclusionLayer';
import {RegionSnipOverlay} from './RegionSnipOverlay';
import {StylusInkLayer} from './StylusInkLayer';
import {
  TextSelectionPopup,
  type TextSelectionPopupAnchor,
} from './TextSelectionPopup';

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
  notebookMode?: boolean;
  notebookPaper?: NotebookPaperStyle;
  onAddSelectionToNotes?: (selectedText: string, pageNumber: number) => void;
  onMakeSelectionQuestion?: (selectedText: string, pageNumber: number) => void;
  stylusActive?: boolean;
  stylusSettings?: StylusSettings;
  stylusStrokes?: StylusStroke[];
  onCommitStylusStrokes?: (pageNumber: number, nextPageStrokes: StylusStroke[]) => void;
  onPreviewStylusStrokes?: (pageNumber: number, nextPageStrokes: StylusStroke[]) => void;
  onAutoActivateStylus?: () => void;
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
  notebookMode = false,
  notebookPaper = 'ruled',
  onAddSelectionToNotes,
  onMakeSelectionQuestion,
  stylusActive = false,
  stylusSettings,
  stylusStrokes = [],
  onCommitStylusStrokes,
  onPreviewStylusStrokes,
  onAutoActivateStylus,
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
  onCaptureSnip,
  onNotify,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const onDimensionsRef = useRef(onDimensions);
  onDimensionsRef.current = onDimensions;
  const onGroupedLinesReadyRef = useRef(onGroupedLinesReady);
  onGroupedLinesReadyRef.current = onGroupedLinesReady;
  const renderPriorityRef = useRef(renderPriority);
  renderPriorityRef.current = renderPriority;

  // Cache PDF text content per (pdfDoc, pageNumber) so search/zoom never re-extracts
  const textContentCacheRef = useRef<{
    pdfDoc: PDFDocumentProxy;
    pageNumber: number;
    items: TextItemLike[];
  } | null>(null);
  const groupedLinesLoadedForRef = useRef<string | null>(null);

  const [size, setSize] = useState<{w: number; h: number}>(() => ({
    w: expectedWidth && expectedWidth > 0 ? Math.floor(expectedWidth) : 595,
    h: expectedHeight && expectedHeight > 0 ? Math.floor(expectedHeight) : 842,
  }));
  const [canvasReady, setCanvasReady] = useState(false);
  const [viewport, setViewport] = useState<PageViewport | null>(null);
  const [hasTextLayer, setHasTextLayer] = useState<boolean | null>(null);
  const [groupedLines, setGroupedLines] = useState<GroupedPdfTextLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingSelection, setPendingSelection] =
    useState<PendingTextSelection | null>(null);
  const [selectedMarkupId, setSelectedMarkupId] = useState<string | null>(null);
  const [ocrHintPulse, setOcrHintPulse] = useState(false);

  // Sync reserved dimensions immediately when precomputed layout changes (e.g. zoom)
  useEffect(() => {
    if (expectedWidth && expectedWidth > 0 && expectedHeight && expectedHeight > 0) {
      const nextW = Math.floor(expectedWidth);
      const nextH = Math.floor(expectedHeight);
      setSize((prev) =>
        Math.abs(prev.w - nextW) <= 1 && Math.abs(prev.h - nextH) <= 1
          ? prev
          : {w: nextW, h: nextH}
      );
    }
  }, [expectedWidth, expectedHeight]);

  // Free GPU canvas backing memory when unmounted (crucial for virtualised 100–300p PDFs)
  useEffect(() => {
    return () => {
      const c = canvasRef.current;
      if (c) {
        c.width = 0;
        c.height = 0;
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
      setCanvasReady(false);
    }
  }, [pdfDoc, pageNumber]);

  // 1. STATIC PDF CANVAS RENDER EFFECT:
  // Strictly isolated from annotations, stylus strokes, search queries, and callback identities.
  // Uses an offscreen backbuffer canvas and atomic blit so zoom/re-render NEVER flashes white.
  useEffect(() => {
    let cancelled = false;
    let renderTask: {cancel: () => void; promise: Promise<void>} | null = null;
    const taskKey = `pdf-page-${pageNumber}`;

    const runRender = async (signal: {cancelled: boolean}) => {
      try {
        if (cancelled || signal.cancelled) return;
        setError(null);
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || signal.cancelled) return;

        const baseViewport = page.getViewport({scale: 1});
        onDimensionsRef.current?.(
          pageNumber,
          baseViewport.width,
          baseViewport.height
        );

        const nextViewport = page.getViewport({scale});
        const cssW = Math.floor(nextViewport.width);
        const cssH = Math.floor(nextViewport.height);
        setSize((prev) =>
          Math.abs(prev.w - cssW) <= 1 && Math.abs(prev.h - cssH) <= 1
            ? prev
            : {w: cssW, h: cssH}
        );
        setViewport(nextViewport);

        const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
        const pixelW = Math.max(1, Math.floor(nextViewport.width * dpr));
        const pixelH = Math.max(1, Math.floor(nextViewport.height * dpr));

        // Render into offscreen backbuffer so visible canvas never blinks white mid-render
        const offscreen = document.createElement('canvas');
        offscreen.width = pixelW;
        offscreen.height = pixelH;
        const offCtx = offscreen.getContext('2d');
        if (!offCtx) return;

        offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, nextViewport.width, nextViewport.height);

        renderTask = page.render({
          canvas: offscreen,
          canvasContext: offCtx,
          viewport: nextViewport,
        });
        await renderTask.promise;

        if (cancelled || signal.cancelled) {
          offscreen.width = 0;
          offscreen.height = 0;
          return;
        }

        // Atomic blit onto the visible canvas
        const canvas = canvasRef.current;
        if (canvas) {
          if (canvas.width !== pixelW) canvas.width = pixelW;
          if (canvas.height !== pixelH) canvas.height = pixelH;
          canvas.style.width = `${cssW}px`;
          canvas.style.height = `${cssH}px`;
          const visCtx = canvas.getContext('2d');
          if (visCtx) {
            visCtx.setTransform(1, 0, 0, 1, 0, 0);
            visCtx.drawImage(offscreen, 0, 0);
          }
          setCanvasReady(true);
        }

        // Immediately release temporary offscreen GPU buffer
        offscreen.width = 0;
        offscreen.height = 0;
      } catch (err) {
        if (cancelled || signal.cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.includes('Rendering cancelled')) {
          setError(`Unable to render page ${pageNumber}: ${msg}`);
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
      queueHandle?.cancel();
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, scale, renderQueue]);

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
        textContainer.innerHTML = '';

        const queryLower = searchQuery.trim().toLowerCase();
        const measureCtx = getMeasureContext();
        const frag = document.createDocumentFragment();
        let matchCounter = 0;
        let selectableCharCount = 0;

        for (const item of items) {
          if (!item.str) continue;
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
          span.style.left = `${tx[4]}px`;
          span.style.top = `${tx[5] - fontHeight * 0.88}px`;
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

        textContainer.appendChild(frag);
        setHasTextLayer(selectableCharCount > 0);
      } catch {
        // ignore transient text-layer cancellation
      }
    }

    void buildTextLayer();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, viewport, scale, searchQuery, activeMatchOnPage]);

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
        strokeWidth: tool === 'highlight' ? 1 : Math.max(1.8, strokeWidth),
        createdAt: Date.now(),
      });
    },
    [onAddAnnotation, pageNumber, size.h, size.w, strokeWidth]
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
    };
  }, [scale, size.h, size.w, viewport]);

  const handleInteractionEnd = (clientX: number, clientY: number) => {
    // Only handle text selection / markup hit-testing in Select or Text-Markup modes
    if (activeTool !== 'select' && !isTextMarkupTool) return;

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
      } else {
        // Select mode -> show floating action pop-up
        setPendingSelection(extracted);
      }
      return;
    }

    // No text selected (collapsed click) -> check if user clicked an existing highlight/underline/strike
    setPendingSelection(null);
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

  const pageHighlights = annotations.filter(
    (a) => a.pageNumber === pageNumber && a.tool === 'highlight'
  );

  const filterClass = notebookMode
    ? readingFilter === 'dark'
      ? 'ff-notebook-canvas ff-notebook-canvas-dark'
      : 'ff-notebook-canvas'
    : readingFilter === 'sepia'
      ? 'sepia-[0.38] contrast-[0.96] brightness-[0.97]'
      : readingFilter === 'dark'
        ? 'invert-[0.88] hue-rotate-180 contrast-[0.95]'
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

  return (
    <div
      ref={wrapperRef}
      onMouseUp={(e) => {
        if (e.button === 0) handleInteractionEnd(e.clientX, e.clientY);
      }}
      onTouchEnd={(e) => {
        const touch = e.changedTouches[0];
        if (touch) {
          setTimeout(() => handleInteractionEnd(touch.clientX, touch.clientY), 40);
        }
      }}
      className={`relative rounded-[2px] shrink-0 overflow-visible ${
        notebookMode
          ? 'ff-notebook-paper shadow-[0_10px_28px_rgba(68,52,34,0.2),0_2px_6px_rgba(68,52,34,0.12),-3px_0_0_#c8b799] dark:shadow-[0_14px_38px_rgba(0,0,0,0.62),-3px_0_0_#2c2a24] ring-1 ring-amber-900/15 dark:ring-amber-200/10'
          : 'bg-white shadow-[0_6px_26px_rgba(15,23,42,0.09),0_1px_4px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.48)] ring-1 ring-black/[0.06] dark:ring-white/[0.08]'
      }`}
      style={{width: size.w, height: size.h}}
      data-page-number={pageNumber}
      data-notebook-mode={notebookMode ? notebookPaper : undefined}
    >
      {/* Inner paper clipping surface with isolation: isolate so multiply highlights & notebook ink blend directly */}
      <div
        className={`relative w-full h-full overflow-hidden rounded-[2px] ${notebookPaperClass}`}
        style={{isolation: 'isolate'}}
      >
        {/* 0. View-only Indian School Copy / Register Margin, Header Rule & Spine */}
        {notebookMode && (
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

        {/* 1. Rendered PDF Canvas (double-buffered atomic paint — never blinks on zoom or annotations) */}
        <canvas
          ref={canvasRef}
          className={`block transition-[filter] duration-150 ${filterClass}`}
        />

        {/* Calm exact-height placeholder while queued/rendering first frame */}
        {!canvasReady && !error && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-white/95 dark:bg-[#151C28]/95 text-[#64748B] dark:text-slate-400"
          >
            <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse mb-2" />
            <span className="text-[11px] font-mono tabular-nums">
              Page {pageNumber}
            </span>
          </div>
        )}

        {/* 2. Notebook Marker Highlight Layer — direct sibling of canvas with NO z-index */}
        {!hideAnnotations && pageHighlights.length > 0 && (
          <svg
            width={size.w}
            height={size.h}
            viewBox={`0 0 ${size.w} ${size.h}`}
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
              return (
                <g key={ann.id}>
                  {quads.map((q, idx) => (
                    <path
                      key={idx}
                      d={buildSoftQuadSvgPath(q.points, 3.2)}
                      fill={ann.color}
                      fillOpacity={readingFilter === 'dark' ? 0.44 : 0.62}
                    />
                  ))}
                </g>
              );
            })}
          </svg>
        )}

        {/* 3. Selectable Text Layer */}
        <div
          ref={textLayerRef}
          className="ff-text-layer"
          data-markup-tool={isTextMarkupTool ? activeTool : undefined}
        />
      </div>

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
        onConsumePendingPlacement={onConsumePendingPlacement}
        groupedLines={groupedLines}
        sampleBackgroundColor={sampleBackgroundColor}
        selectedTextAnnotationId={selectedTextAnnotationId}
        onSelectTextAnnotation={onSelectTextAnnotation}
        textEditFormat={textEditFormat}
        formatPainterStyle={formatPainterStyle}
        onApplyFormatPainter={onApplyFormatPainter}
        onRecordTextEditHistory={onRecordTextEditHistory}
      />

      {/* 4b. Tablet Stylus Doodle Ink Layer (Pointer Events, pressure, palm rejection, lasso, shape snap) */}
      {stylusSettings && onCommitStylusStrokes && (
        <StylusInkLayer
          pageNumber={pageNumber}
          surface="pdf"
          width={size.w}
          height={size.h}
          active={stylusActive}
          hidden={hideAnnotations}
          isDarkSurface={readingFilter === 'dark'}
          settings={stylusSettings}
          strokes={stylusStrokes}
          layoutRevision={`${scale}-${size.w}x${size.h}`}
          onCommitPageStrokes={(next) => onCommitStylusStrokes(pageNumber, next)}
          onPreviewPageStrokes={
            onPreviewStylusStrokes
              ? (next) => onPreviewStylusStrokes(pageNumber, next)
              : undefined
          }
          onAutoActivateStylus={onAutoActivateStylus}
          onHint={(msg) => onNotify?.('info', msg)}
        />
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
          className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[92%] rounded-xl border border-amber-400/80 bg-amber-50/95 dark:bg-[#161E2E]/95 backdrop-blur-md px-3 py-2 shadow-md flex flex-wrap items-center justify-center gap-2 text-xs text-amber-950 dark:text-amber-200 transition-transform ff-popup-enter ${
            ocrHintPulse ? 'scale-105 ring-2 ring-[#D93025]' : ''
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
      {pendingSelection && activeTool === 'select' && (
        <TextSelectionPopup
          anchor={pendingSelection.anchor}
          readingFilter={readingFilter}
          selectedText={pendingSelection.text}
          estimatedFontSizePt={pendingSelection.estimatedFontSizePt}
          defaultHighlightColor={activeColor}
          onHighlight={(colorHex) => {
            createTextMarkupFromSelection(
              pendingSelection,
              'highlight',
              colorHex
            );
            clearBrowserSelection();
            setPendingSelection(null);
          }}
          onUnderline={() => {
            createTextMarkupFromSelection(
              pendingSelection,
              'underline',
              '#16A34A'
            );
            clearBrowserSelection();
            setPendingSelection(null);
          }}
          onStrikethrough={() => {
            createTextMarkupFromSelection(
              pendingSelection,
              'strikethrough',
              '#D93025'
            );
            clearBrowserSelection();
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
            setPendingSelection(null);
          }}
          onEditText={({text, isBold, fontSize: editSize, color}) => {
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
            const matchedLine = groupedLines.find(
              (ln) =>
                Math.abs(ln.normBox.y - bounds.y) < 0.025 &&
                ln.normBox.x <= bounds.x + bounds.w &&
                ln.normBox.x + ln.normBox.w >= bounds.x
            );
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
              originalText: pendingSelection.text,
              text,
              fontFamily: matchedLine?.fontFamily ?? textEditFormat?.fontFamily ?? 'sans',
              isBold,
              isItalic: matchedLine?.isItalic ?? false,
              fontSize: editSize,
              color,
              textAlign: matchedLine?.textAlign ?? 'left',
              lineHeight: 1.2,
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
                  setPendingSelection(null);
                }
              : undefined
          }
          onMakeQuestion={
            onMakeSelectionQuestion
              ? () => {
                  onMakeSelectionQuestion(pendingSelection.text, pageNumber);
                  clearBrowserSelection();
                  setPendingSelection(null);
                }
              : undefined
          }
          onClose={() => {
            clearBrowserSelection();
            setPendingSelection(null);
          }}
        />
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/95 p-6 text-center text-sm text-[#DC2626]">
          {error}
        </div>
      )}
    </div>
  );
};

export const PdfPageCanvas = React.memo(PdfPageCanvasInner);

