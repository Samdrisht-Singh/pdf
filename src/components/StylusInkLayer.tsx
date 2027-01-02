import {BookPlus, Check, Copy, Palette, ScanText, Sparkles, Trash2, Wand2, X} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {computeNormalizedRectFromLassoPoints} from '../engines/lassoOcrEngine';
import {
  checkInkTooLargeForLine,
  neatenStrokes,
} from '../engines/handwritingNeatenEngine';
import {recognizeStrokes} from '../engines/handwritingRecognitionEngine';
import {
  computeViewportCanvasSlice,
  type CanvasSlice,
} from '../engines/pdfViewportLayout';
import {
  recordInkCanvasMetrics,
  recordPenDebugEvent,
  recordPenDebugMove,
  recordPenDebugStroke,
} from '../utils/penDebugLog';
import {
  applyAreaEraseToStrokes,
  computeStrokesBounds,
  drawStylusStrokeOnCanvas,
  encodeCanvasPointsToStroke,
  getAnnotationCanvasBounds,
  hitTestStrokeErase,
  isPenBarrelEraser,
  normalizePressure,
  projectStrokeToCanvas,
  recognizeAndStraightenShape,
  scaleSelectedStrokes,
  scaleStrokeWidthForSurface,
  selectAnnotationsInLasso,
  selectAnnotationsInRect,
  selectStrokesInLasso,
  selectStrokesInRect,
  shouldRejectPalmPointer,
  smoothCanvasPoints,
  STYLUS_PEN_COLORS,
  translateSelectedStrokes,
  type BlockRect,
  type CanvasPoint,
  type PalmRejectionTracker,
} from '../engines/stylusInkEngine';
import type {
  HandwritingCaseMode,
  HandwritingLanguage,
  NormalizedRect,
  PdfAnnotation,
  QuietInkMarker,
  StraightenedShapeKind,
  StylusBrushTool,
  StylusSettings,
  StylusStroke,
  StylusSurface,
} from '../types/document';

export interface StylusInkLayerProps {
  pageNumber: number;
  surface: StylusSurface;
  width: number;
  height: number;
  /** Whether the Stylus Doodle mode is currently open/active */
  active: boolean;
  /** Hide ink when user toggles "Hide Annotations" */
  hidden?: boolean;
  /** Dark paper/filter flag so highlighter switches to screen blend */
  isDarkSurface?: boolean;
  /** Lowers canvas DPR cap in Performance mode */
  performanceMode?: boolean;
  settings: StylusSettings;
  /** All strokes for this page & surface */
  strokes: StylusStroke[];
  /** Optional provider for live text/reflow block bounding boxes (relative to this layer) */
  getBlockRects?: () => BlockRect[];
  /** Incrementing key whenever reflow layout/zoom/collapse changes so anchored ink reprojects */
  layoutRevision?: string | number;
  /** Commit a full replacement of this page+surface's strokes (pushes onto undo history) */
  onCommitPageStrokes: (nextPageStrokes: StylusStroke[]) => void;
  /** Live update during drag without spamming undo stack (undo snapshot pushed on start) */
  onPreviewPageStrokes?: (nextPageStrokes: StylusStroke[]) => void;
  /** Called if a hardware stylus ('pen') touches the page while doodle mode is closed */
  onAutoActivateStylus?: () => void;
  /** Called on hardware stylus ('pen') event so Palm Rejection can auto-enable */
  onPenDetected?: () => void;
  /** Optional subtle feedback callback (e.g. shape snapped) */
  onHint?: (message: string) => void;
  /** Run 6C: Lasso any PDF region -> Offline OCR (eng+hin) into editable text box or note block */
  onLassoOcrRequest?: (payload: {
    pageNumber: number;
    rect: NormalizedRect;
    target: 'textbox' | 'note';
  }) => void;
  /** Keep original ink strokes visible after converting to text (default true; ink is never deleted) */
  showConvertedInk?: boolean;
  /** Convert selected or auto-paused ink strokes into an editable text box */
  onConvertStrokesToText?: (payload: {
    pageNumber: number;
    surface: StylusSurface;
    strokes: StylusStroke[];
    source: 'manual' | 'auto';
    caseModeOverride?: HandwritingCaseMode;
  }) => void;
  /** Enable automatic conversion after pause while drawing */
  autoConvertEnabled?: boolean;
  /** Allow weak fallback recognizer to run on every Auto pause (default true; false when no strong recognizer is installed) */
  autoConvertAllowWeak?: boolean;
  /** Auto conversion pause in ms */
  autoConvertPauseMs?: number;
  /** Non-destructive ink display mode: 'raw' or 'neat' */
  inkDisplayMode?: 'raw' | 'neat';
  /** Optional ruled line spacing in px for neatening & "write smaller" hint */
  ruledLineHeightPx?: number;
  /** Active recognition language (for quiet marker quick switcher) */
  handwritingLanguage?: HandwritingLanguage;
  /** Active letter case mode (Keep as written by default) */
  handwritingCaseMode?: HandwritingCaseMode;
  /** Quiet clickable markers placed beside failed or low-confidence ink */
  quietInkMarkers?: QuietInkMarker[];
  /** Called when user picks an option in a quiet marker popover */
  onQuietMarkerAction?: (
    action: 'retry' | 'neaten' | 'dismiss' | 'accept' | 'set-language',
    marker: QuietInkMarker,
    language?: HandwritingLanguage
  ) => void;
  /** Reports quietly if recent ink is much taller than a ruled line (never triggers a toast) */
  onInkSizeHint?: (tooLarge: boolean) => void;
  /** Optional scribble-over-text erase callback */
  onScribbleStrokeEnded?: (stroke: StylusStroke) => boolean;
  /** Optional unlocked annotations on this page so Lasso can multi-select & delete them along with ink strokes */
  annotations?: PdfAnnotation[];
  /** Called when Lasso deletes one or more selected page annotations */
  onDeleteAnnotations?: (ids: string[]) => void;
}

function hashStrokeSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 997) + 1;
}

function describeSnappedShape(
  kind: StraightenedShapeKind,
  points: CanvasPoint[]
): string {
  if (kind === 'line') return 'Line';
  if (kind === 'arrow') return 'Arrow';
  if (kind === 'diamond') return 'Diamond';
  if (kind === 'triangle') return 'Triangle';

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);

  if (kind === 'ellipse') {
    return Math.abs(w - h) <= Math.max(4, Math.max(w, h) * 0.08)
      ? 'Circle'
      : 'Oval';
  }

  // Rotation-invariant aspect check when points come from 4x8-segment rectangle
  if (points.length === 33) {
    const e1 = Math.hypot(points[8].x - points[0].x, points[8].y - points[0].y);
    const e2 = Math.hypot(
      points[16].x - points[8].x,
      points[16].y - points[8].y
    );
    const ratio = e1 / Math.max(1, e2);
    return ratio >= 0.94 && ratio <= 1.06 ? 'Square' : 'Rectangle';
  }
  const ratio = w / h;
  return ratio >= 0.94 && ratio <= 1.06 ? 'Square' : 'Rectangle';
}

const StylusInkLayerInner: React.FC<StylusInkLayerProps> = ({
  pageNumber,
  surface,
  width,
  height,
  active,
  hidden = false,
  isDarkSurface = false,
  performanceMode = false,
  settings,
  strokes,
  getBlockRects,
  layoutRevision,
  onCommitPageStrokes,
  onPreviewPageStrokes,
  onAutoActivateStylus,
  onPenDetected,
  onHint,
  onLassoOcrRequest,
  showConvertedInk = false,
  onConvertStrokesToText,
  autoConvertEnabled = false,
  autoConvertAllowWeak = true,
  autoConvertPauseMs = 1100,
  inkDisplayMode = 'raw',
  ruledLineHeightPx,
  handwritingLanguage = 'eng',
  handwritingCaseMode = 'preserve',
  quietInkMarkers = [],
  onQuietMarkerAction,
  onInkSizeHint,
  onScribbleStrokeEnded,
  annotations = [],
  onDeleteAnnotations,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  // Cached host rect during active pointer gesture so coalesced pointermove avoids layout thrash
  const activeHostRectRef = useRef<DOMRect | null>(null);
  // Tracks how many points of the current live pen/pencil stroke have already been painted incrementally
  const liveDrawnCountRef = useRef<number>(0);
  const liveNeedsFullClearRef = useRef<boolean>(true);
  // Active viewport canvas slices (full-page when sharp, or visible viewport + overscan at high zoom)
  const committedSliceRef = useRef<CanvasSlice | null>(null);
  const liveSliceRef = useRef<CanvasSlice | null>(null);
  const sliceScrollRafRef = useRef<number | null>(null);
  // Tracks what was already painted on committedCanvasRef so appending a stroke is O(1)
  const committedPaintedStateRef = useRef<{
    key: string;
    strokeIds: string[];
    count: number;
  } | null>(null);
  const immediatePaintedStrokeRef = useRef<{id: string; key: string} | null>(null);

  const effectiveActive = active && settings.tool !== 'laser';
  const shouldMountCommitted = !hidden && (strokes.length > 0 || effectiveActive);
  const shouldMountLive = effectiveActive;

  // Palm rejection + multi-touch tracking
  const isPenDownRef = useRef<boolean>(false);
  const palmTrackerRef = useRef<PalmRejectionTracker>({
    activePenId: null,
    lastPenUpTime: 0,
  });
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const pinchGuardActiveRef = useRef<boolean>(false);

  // Live drawing state kept strictly in refs for zero-lag 120Hz+ rAF painting
  const drawingRef = useRef<{
    pointerId: number;
    pointerType: string;
    mode:
      | StylusBrushTool
      | 'eraser-stroke'
      | 'eraser-area'
      | 'lasso'
      | 'lasso-drag'
      | 'lasso-resize';
    points: CanvasPoint[];
    lastTime: number;
    lastX: number;
    lastY: number;
    lastPressure: number;
    snappedShape: {kind: StraightenedShapeKind; points: CanvasPoint[]} | null;
    snappedHoldPos: {x: number; y: number} | null;
    holdTimer: ReturnType<typeof setTimeout> | null;
    erasedIds: Set<string>;
    areaWorkingStrokes: StylusStroke[] | null;
    areaChanged: boolean;
    lassoDragStart: {x: number; y: number} | null;
    lassoDragBaseStrokes: StylusStroke[] | null;
    lassoDragDx: number;
    lassoDragDy: number;
    resizeHandle?: 'nw' | 'ne' | 'sw' | 'se' | null;
    resizeAnchorBounds?: {x: number; y: number; w: number; h: number} | null;
    resizeNextBounds?: {x: number; y: number; w: number; h: number} | null;
  } | null>(null);

  const rafPendingRef = useRef(false);
  const eraserCursorRef = useRef<{x: number; y: number; visible: boolean}>({
    x: 0,
    y: 0,
    visible: false,
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedAnnIds, setSelectedAnnIds] = useState<string[]>([]);
  const [lassoOcrRect, setLassoOcrRect] = useState<NormalizedRect | null>(null);
  const [menuCaseMode, setMenuCaseMode] = useState<HandwritingCaseMode>(handwritingCaseMode);
  useEffect(() => {
    setMenuCaseMode(handwritingCaseMode);
  }, [handwritingCaseMode]);
  const [snappedBadge, setSnappedBadge] = useState<string | null>(null);
  const [openMarkerId, setOpenMarkerId] = useState<string | null>(null);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied'>('idle');
  const autoConvertTimerRef = useRef<number | null>(null);
  const pendingAutoIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      if (autoConvertTimerRef.current !== null) {
        window.clearTimeout(autoConvertTimerRef.current);
      }
    };
  }, []);

  const projectStrokesToSurfaceNorm = useCallback(
    (items: StylusStroke[]): StylusStroke[] => {
      if (width < 4 || height < 4) return items;
      const list = getBlockRects ? getBlockRects() : [];
      if (list.length === 0) return items;
      const map = new Map<string, BlockRect>();
      for (const b of list) map.set(b.id, b);
      return items.map((s) => {
        if (!s.anchor) return s;
        const projected = projectStrokeToCanvas(s, width, height, map);
        if (!projected || projected.length === 0) return s;
        return {
          ...s,
          anchor: undefined,
          points: projected.map((pt, idx) => ({
            x: Math.max(0, Math.min(1, pt.x / width)),
            y: Math.max(0, Math.min(1, pt.y / height)),
            p: pt.p,
            t: s.points[idx]?.t,
          })),
        };
      });
    },
    [width, height, getBlockRects]
  );

  useEffect(() => {
    if (!active || !onConvertStrokesToText) return;
    const onConvertPage = (e: Event) => {
      const detail = (e as CustomEvent<{pageNumber?: number; surface?: StylusSurface}>).detail;
      if (detail?.pageNumber !== undefined && detail.pageNumber !== pageNumber) return;
      if (detail?.surface !== undefined && detail.surface !== surface) return;
      const unconverted = strokesRef.current.filter(
        (s) =>
          !s.hiddenByConversionId &&
          s.tool !== 'highlighter' &&
          s.points &&
          s.points.length >= 2
      );
      if (unconverted.length === 0) {
        onHint?.('No unconverted ink strokes on this page.');
        return;
      }
      onConvertStrokesToText({
        pageNumber,
        surface,
        strokes: projectStrokesToSurfaceNorm(unconverted),
        source: 'manual',
      });
    };
    window.addEventListener('ff-convert-page-ink', onConvertPage);
    return () => window.removeEventListener('ff-convert-page-ink', onConvertPage);
  }, [active, onConvertStrokesToText, pageNumber, surface, projectStrokesToSurfaceNorm]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedAnnIdSet = useMemo(() => new Set(selectedAnnIds), [selectedAnnIds]);

  // Keep latest strokes & annotations in refs for smooth event handlers
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;

  // Clear lasso selection when switching away from lasso or closing doodle mode
  useEffect(() => {
    if (!active || settings.tool !== 'lasso') {
      setSelectedIds((prev) => (prev.length === 0 ? prev : []));
      setSelectedAnnIds((prev) => (prev.length === 0 ? prev : []));
      setLassoOcrRect(null);
    }
  }, [active, settings.tool]);

  // Prune any selected stroke IDs that no longer exist (e.g. after undo)
  useEffect(() => {
    if (selectedIds.length === 0) return;
    const valid = new Set(strokes.map((s) => s.id));
    const filtered = selectedIds.filter((id) => valid.has(id));
    if (filtered.length !== selectedIds.length) {
      setSelectedIds(filtered);
    }
  }, [strokes, selectedIds]);

  // Prune any selected annotation IDs that were deleted or locked
  useEffect(() => {
    if (selectedAnnIds.length === 0) return;
    const valid = new Set(
      annotations.filter((a) => !a.deleted && !a.locked).map((a) => a.id)
    );
    const filtered = selectedAnnIds.filter((id) => valid.has(id));
    if (filtered.length !== selectedAnnIds.length) {
      setSelectedAnnIds(filtered);
    }
  }, [annotations, selectedAnnIds]);

  const handleDeleteCurrentSelection = useCallback(() => {
    if (selectedIds.length > 0) {
      const idSet = new Set(selectedIds);
      const next = strokesRef.current.filter((s) => !idSet.has(s.id));
      onCommitPageStrokes(next);
    }
    if (selectedAnnIds.length > 0 && onDeleteAnnotations) {
      onDeleteAnnotations(selectedAnnIds.slice());
    }
    setSelectedIds([]);
    setSelectedAnnIds([]);
    setLassoOcrRect(null);
    setShowColorMenu(false);
    setCopyState('idle');
  }, [selectedIds, selectedAnnIds, onCommitPageStrokes, onDeleteAnnotations]);

  // Support Delete / Backspace / Escape for multi-item lasso selection
  useEffect(() => {
    if (
      !active ||
      settings.tool !== 'lasso' ||
      (selectedIds.length === 0 && selectedAnnIds.length === 0)
    ) {
      return;
    }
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
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteCurrentSelection();
      } else if (e.key === 'Escape') {
        setSelectedIds([]);
        setSelectedAnnIds([]);
        setLassoOcrRect(null);
        setShowColorMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, settings.tool, selectedIds.length, selectedAnnIds.length, handleDeleteCurrentSelection]);

  const readBlockRects = useCallback((): {
    list: BlockRect[];
    map: Map<string, BlockRect>;
  } => {
    const list = getBlockRects ? getBlockRects() : [];
    const map = new Map<string, BlockRect>();
    for (const b of list) map.set(b.id, b);
    return {list, map};
  }, [getBlockRects]);

  // Compute current stroke selection bounds for lasso move/resize handles
  const selectionBounds = useMemo(() => {
    if (selectedIds.length === 0 || width < 4 || height < 4) return null;
    const {map} = readBlockRects();
    return computeStrokesBounds(strokes, selectedIdSet, width, height, map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, selectedIdSet, strokes, width, height, layoutRevision, readBlockRects]);

  const selectedAnnBoxes = useMemo(() => {
    if (selectedAnnIds.length === 0 || width < 4 || height < 4) return [];
    const boxes: Array<{id: string; x: number; y: number; w: number; h: number}> = [];
    for (const ann of annotations) {
      if (!selectedAnnIdSet.has(ann.id)) continue;
      const box = getAnnotationCanvasBounds(ann, width, height);
      if (box) boxes.push({id: ann.id, ...box});
    }
    return boxes;
  }, [selectedAnnIds, selectedAnnIdSet, annotations, width, height]);

  const combinedSelectionBounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let found = false;
    if (selectionBounds) {
      minX = Math.min(minX, selectionBounds.x);
      minY = Math.min(minY, selectionBounds.y);
      maxX = Math.max(maxX, selectionBounds.x + selectionBounds.w);
      maxY = Math.max(maxY, selectionBounds.y + selectionBounds.h);
      found = true;
    }
    for (const b of selectedAnnBoxes) {
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
      found = true;
    }
    if (!found) return null;
    return {
      x: minX,
      y: minY,
      w: Math.max(16, maxX - minX),
      h: Math.max(16, maxY - minY),
    };
  }, [selectionBounds, selectedAnnBoxes]);

  const totalSelectedCount = selectedIds.length + selectedAnnIds.length;

  const getVisibleRectRelativeToHost = useCallback((): {
    left: number;
    top: number;
    right: number;
    bottom: number;
  } | null => {
    const host = hostRef.current;
    if (!host || width < 2 || height < 2) return null;
    const hostRect = host.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0) return null;
    const scroller = host.closest('[data-pdf-viewport]') as HTMLElement | null;
    const scrollerRect = scroller ? scroller.getBoundingClientRect() : null;
    const vw = window.innerWidth || hostRect.right;
    const vh = window.innerHeight || hostRect.bottom;
    const clipLeft = scrollerRect ? Math.max(0, scrollerRect.left) : 0;
    const clipTop = scrollerRect ? Math.max(0, scrollerRect.top) : 0;
    const clipRight = scrollerRect ? Math.min(vw, scrollerRect.right) : vw;
    const clipBottom = scrollerRect ? Math.min(vh, scrollerRect.bottom) : vh;
    const left = Math.max(0, clipLeft - hostRect.left);
    const top = Math.max(0, clipTop - hostRect.top);
    const right = Math.min(width, clipRight - hostRect.left);
    const bottom = Math.min(height, clipBottom - hostRect.top);
    return right > left && bottom > top ? {left, top, right, bottom} : null;
  }, [width, height]);

  const sliceStillCoversViewport = useCallback(
    (
      slice: CanvasSlice | null,
      visibleRect: {left: number; top: number; right: number; bottom: number} | null,
      marginPx: number
    ): boolean => {
      if (!slice || !visibleRect) return false;
      if (!slice.isTiled) return true;
      const leftOk = slice.x <= 1 || visibleRect.left >= slice.x + marginPx;
      const topOk = slice.y <= 1 || visibleRect.top >= slice.y + marginPx;
      const rightOk =
        slice.x + slice.w >= width - 1 || visibleRect.right <= slice.x + slice.w - marginPx;
      const bottomOk =
        slice.y + slice.h >= height - 1 || visibleRect.bottom <= slice.y + slice.h - marginPx;
      return leftOk && topOk && rightOk && bottomOk;
    },
    [width, height]
  );

  const computeCurrentSlice = useCallback((): CanvasSlice => {
    const visibleRect = getVisibleRectRelativeToHost();
    // Tighter overscan in Performance mode so tablet 2.4M cap still achieves full 1.25 DPR
    const overscanPx = performanceMode ? 64 : 160;
    return computeViewportCanvasSlice(
      width,
      height,
      visibleRect,
      window.devicePixelRatio || 1,
      performanceMode,
      overscanPx
    );
  }, [width, height, performanceMode, getVisibleRectRelativeToHost]);

  const applySliceToCanvas = useCallback(
    (canvas: HTMLCanvasElement, slice: CanvasSlice, logKey: string) => {
      const nextLeft = `${slice.x}px`;
      const nextTop = `${slice.y}px`;
      const nextW = `${slice.w}px`;
      const nextH = `${slice.h}px`;
      if (canvas.style.left !== nextLeft) canvas.style.left = nextLeft;
      if (canvas.style.top !== nextTop) canvas.style.top = nextTop;
      if (canvas.style.width !== nextW) canvas.style.width = nextW;
      if (canvas.style.height !== nextH) canvas.style.height = nextH;
      if (canvas.width !== slice.pixelW || canvas.height !== slice.pixelH) {
        canvas.width = slice.pixelW;
        canvas.height = slice.pixelH;
      }
      recordInkCanvasMetrics({
        key: logKey,
        cssW: slice.w,
        cssH: slice.h,
        backingW: canvas.width,
        backingH: canvas.height,
        dpr: window.devicePixelRatio || 1,
        effectiveDpr: slice.effectiveDpr,
        tileX: slice.x,
        tileY: slice.y,
        tileW: slice.w,
        tileH: slice.h,
        isTiled: slice.isTiled,
        pageW: width,
        pageH: height,
      });
    },
    [width, height]
  );

  const makeCommittedPaintKey = useCallback(
    (slice: CanvasSlice) =>
      `${slice.x},${slice.y},${slice.w},${slice.h},${slice.pixelW},${slice.pixelH},${slice.effectiveDpr.toFixed(4)}|${width}x${height}|${hidden ? 1 : 0}|${isDarkSurface ? 1 : 0}|${inkDisplayMode}|${showConvertedInk ? 1 : 0}|${ruledLineHeightPx ?? ''}|${selectedIds.join(',')}|${layoutRevision ?? ''}`,
    [
      width,
      height,
      hidden,
      isDarkSurface,
      inkDisplayMode,
      showConvertedInk,
      ruledLineHeightPx,
      selectedIds,
      layoutRevision,
    ]
  );

  // Repaint the committed strokes canvas (O(1) incremental when only strokes are appended!)
  const paintCommittedCanvas = useCallback(
    (forceFullRepaint = false) => {
      const canvas = committedCanvasRef.current;
      if (!canvas || !shouldMountCommitted || width < 2 || height < 2) return;
      const visibleRect = getVisibleRectRelativeToHost();
      const marginPx = performanceMode ? 8 : 40;
      const existingSlice = committedSliceRef.current;
      const slice =
        existingSlice &&
        !forceFullRepaint &&
        sliceStillCoversViewport(existingSlice, visibleRect, marginPx) &&
        (existingSlice.isTiled || !computeCurrentSlice().isTiled)
          ? existingSlice
          : computeCurrentSlice();
      const sliceChanged =
        !existingSlice ||
        existingSlice.x !== slice.x ||
        existingSlice.y !== slice.y ||
        existingSlice.w !== slice.w ||
        existingSlice.h !== slice.h ||
        existingSlice.pixelW !== slice.pixelW ||
        existingSlice.pixelH !== slice.pixelH;
      committedSliceRef.current = slice;
      if (sliceChanged || canvas.width !== slice.pixelW || canvas.height !== slice.pixelH) {
        applySliceToCanvas(canvas, slice, `committed(${surface} p${pageNumber})`);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(
        slice.effectiveDpr,
        0,
        0,
        slice.effectiveDpr,
        -slice.x * slice.effectiveDpr,
        -slice.y * slice.effectiveDpr
      );

      const draggingLasso = drawingRef.current?.mode === 'lasso-drag';
      const resizingLasso = drawingRef.current?.mode === 'lasso-resize';
      const paintKey = makeCommittedPaintKey(slice);
      const prevState = committedPaintedStateRef.current;

      // Fast O(1) incremental path: if nothing changed except appending 1+ strokes
      // (and no lasso transform or neat reflow re-layout is active), only draw new strokes!
      if (
        !forceFullRepaint &&
        !sliceChanged &&
        !hidden &&
        !draggingLasso &&
        !resizingLasso &&
        inkDisplayMode !== 'neat' &&
        selectedIdSet.size === 0 &&
        prevState &&
        prevState.key === paintKey &&
        strokes.length >= prevState.count
      ) {
        let prefixMatches = true;
        for (let i = 0; i < prevState.count; i++) {
          if (strokes[i]?.id !== prevState.strokeIds[i]) {
            prefixMatches = false;
            break;
          }
        }
        if (prefixMatches) {
          const {map} = readBlockRects();
          const immediate = immediatePaintedStrokeRef.current;
          for (let i = prevState.count; i < strokes.length; i++) {
            const stroke = strokes[i];
            if (!showConvertedInk && stroke.hiddenByConversionId) continue;
            if (immediate && immediate.id === stroke.id && immediate.key === paintKey) {
              continue;
            }
            const projected = projectStrokeToCanvas(stroke, width, height, map);
            if (!projected || projected.length === 0) continue;
            const strokeWidthPx = scaleStrokeWidthForSurface(stroke.width, width);
            drawStylusStrokeOnCanvas(ctx, projected, {
              tool: stroke.tool,
              color: stroke.color,
              baseWidthPx: strokeWidthPx,
              opacity: stroke.opacity,
              isDarkSurface,
              seed: hashStrokeSeed(stroke.id),
              shapeKind: stroke.shapeKind,
            });
          }
          immediatePaintedStrokeRef.current = null;
          committedPaintedStateRef.current = {
            key: paintKey,
            strokeIds: strokes.map((s) => s.id),
            count: strokes.length,
          };
          return;
        }
      }

      immediatePaintedStrokeRef.current = null;
      ctx.clearRect(slice.x, slice.y, slice.w, slice.h);

      if (hidden) {
        committedPaintedStateRef.current = {key: paintKey, strokeIds: [], count: 0};
        return;
      }

    const {map} = readBlockRects();
    const dragDx = draggingLasso ? drawingRef.current!.lassoDragDx : 0;
    const dragDy = draggingLasso ? drawingRef.current!.lassoDragDy : 0;

    const resizeAnchor = resizingLasso ? drawingRef.current!.resizeAnchorBounds : null;
    const resizeNext = resizingLasso ? drawingRef.current!.resizeNextBounds : null;

    const neatPointsMap =
      inkDisplayMode === 'neat'
        ? neatenStrokes(strokes, {
            surfaceWidth: width,
            surfaceHeight: height,
            ruledLineHeightPx,
            snapToGrid: Boolean(ruledLineHeightPx && ruledLineHeightPx >= 16),
          }).pointsById
        : null;

    for (const stroke of strokes) {
      if (!showConvertedInk && stroke.hiddenByConversionId) continue;
      const effectiveStroke =
        neatPointsMap && neatPointsMap.has(stroke.id)
          ? {...stroke, points: neatPointsMap.get(stroke.id)!}
          : stroke;
      const projected = projectStrokeToCanvas(effectiveStroke, width, height, map);
      if (!projected || projected.length === 0) continue;

      const isSelected = selectedIdSet.has(stroke.id);
      let pts = projected;
      let strokeWidthPx = scaleStrokeWidthForSurface(stroke.width, width);
      if (isSelected && resizingLasso && resizeAnchor && resizeNext) {
        const sx = resizeNext.w / Math.max(8, resizeAnchor.w);
        const sy = resizeNext.h / Math.max(8, resizeAnchor.h);
        pts = projected.map((p) => ({
          x: resizeNext.x + (p.x - resizeAnchor.x) * sx,
          y: resizeNext.y + (p.y - resizeAnchor.y) * sy,
          p: p.p,
        }));
        strokeWidthPx = Math.max(0.8, strokeWidthPx * Math.sqrt(Math.max(0.15, sx * sy)));
      } else if (isSelected && (dragDx !== 0 || dragDy !== 0)) {
        pts = projected.map((p) => ({x: p.x + dragDx, y: p.y + dragDy, p: p.p}));
      }

      if (slice.isTiled) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
        const pad = Math.max(12, strokeWidthPx * 1.5);
        if (
          maxX + pad < slice.x ||
          minX - pad > slice.x + slice.w ||
          maxY + pad < slice.y ||
          minY - pad > slice.y + slice.h
        ) {
          continue;
        }
      }

      drawStylusStrokeOnCanvas(ctx, pts, {
        tool: stroke.tool,
        color: stroke.color,
        baseWidthPx: strokeWidthPx,
        opacity: stroke.opacity,
        isDarkSurface,
        seed: hashStrokeSeed(stroke.id),
        shapeKind: stroke.shapeKind,
      });
    }

    // Draw dashed bounding box around lasso-selected strokes
    if (selectedIdSet.size > 0) {
      const bounds =
        resizingLasso && resizeNext
          ? resizeNext
          : computeStrokesBounds(strokes, selectedIdSet, width, height, map);
      if (bounds) {
        ctx.save();
        ctx.strokeStyle = '#d93025';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.fillStyle = 'rgba(217, 48, 37, 0.04)';
        const bx = resizingLasso ? bounds.x : bounds.x + dragDx;
        const by = resizingLasso ? bounds.y : bounds.y + dragDy;
        ctx.fillRect(bx, by, bounds.w, bounds.h);
        ctx.strokeRect(bx, by, bounds.w, bounds.h);
        ctx.restore();
      }
    }
    // Save painted state so subsequent stroke appends run in O(1) instead of redrawing the page
    committedPaintedStateRef.current = {
      key: paintKey,
      strokeIds: strokes.map((s) => s.id),
      count: strokes.length,
    };
  }, [
    shouldMountCommitted,
    width,
    height,
    hidden,
    strokes,
    selectedIdSet,
    isDarkSurface,
    readBlockRects,
    inkDisplayMode,
    ruledLineHeightPx,
    showConvertedInk,
    performanceMode,
    getVisibleRectRelativeToHost,
    sliceStillCoversViewport,
    computeCurrentSlice,
    applySliceToCanvas,
    makeCommittedPaintKey,
    surface,
    pageNumber,
  ]);

  useEffect(() => {
    paintCommittedCanvas();
  }, [paintCommittedCanvas, layoutRevision]);

  // Size the live canvas whenever surface dimensions change or stylus activates
  const syncLiveCanvasSlice = useCallback(
    (force = false) => {
      const canvas = liveCanvasRef.current;
      if (!canvas || !shouldMountLive || width < 2 || height < 2) return;
      // Never resize or move the pointer-capture canvas mid-stroke
      if (drawingRef.current) return;
      const visibleRect = getVisibleRectRelativeToHost();
      const marginPx = performanceMode ? 8 : 40;
      const prev = liveSliceRef.current;
      if (
        !force &&
        prev &&
        sliceStillCoversViewport(prev, visibleRect, marginPx) &&
        (prev.isTiled || !computeCurrentSlice().isTiled)
      ) {
        return;
      }
      const slice = computeCurrentSlice();
      const changed =
        !prev ||
        prev.x !== slice.x ||
        prev.y !== slice.y ||
        prev.w !== slice.w ||
        prev.h !== slice.h ||
        prev.pixelW !== slice.pixelW ||
        prev.pixelH !== slice.pixelH;
      liveSliceRef.current = slice;
      if (changed || canvas.width !== slice.pixelW || canvas.height !== slice.pixelH) {
        applySliceToCanvas(canvas, slice, `live(${surface} p${pageNumber})`);
        liveDrawnCountRef.current = 0;
        liveNeedsFullClearRef.current = true;
      }
    },
    [
      shouldMountLive,
      width,
      height,
      performanceMode,
      getVisibleRectRelativeToHost,
      sliceStillCoversViewport,
      computeCurrentSlice,
      applySliceToCanvas,
      surface,
      pageNumber,
    ]
  );

  useEffect(() => {
    syncLiveCanvasSlice(true);
  }, [syncLiveCanvasSlice, layoutRevision]);

  // Keep tiled canvases aligned with the visible viewport during scrolling at high zoom
  // Uses overscan hysteresis so small scrolls perform ZERO GPU reallocations or repaints.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || (!shouldMountCommitted && !shouldMountLive)) return;
    const scroller = host.closest('[data-pdf-viewport]') as HTMLElement | null;
    const target: EventTarget = scroller ?? window;
    const onScrollOrResize = () => {
      if (sliceScrollRafRef.current !== null) return;
      sliceScrollRafRef.current = window.requestAnimationFrame(() => {
        sliceScrollRafRef.current = null;
        const visibleRect = getVisibleRectRelativeToHost();
        const marginPx = performanceMode ? 8 : 40;
        const cSlice = committedSliceRef.current;
        const lSlice = liveSliceRef.current;
        const committedOk =
          !shouldMountCommitted ||
          (sliceStillCoversViewport(cSlice, visibleRect, marginPx) &&
            (cSlice?.isTiled || !computeCurrentSlice().isTiled));
        const liveOk =
          !shouldMountLive ||
          Boolean(drawingRef.current) ||
          (sliceStillCoversViewport(lSlice, visibleRect, marginPx) &&
            (lSlice?.isTiled || !computeCurrentSlice().isTiled));
        if (committedOk && liveOk) return;
        if (!committedOk) paintCommittedCanvas(true);
        if (!liveOk && !drawingRef.current) syncLiveCanvasSlice(true);
      });
    };
    target.addEventListener('scroll', onScrollOrResize, {passive: true});
    window.addEventListener('resize', onScrollOrResize, {passive: true});
    return () => {
      target.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      if (sliceScrollRafRef.current !== null) {
        window.cancelAnimationFrame(sliceScrollRafRef.current);
        sliceScrollRafRef.current = null;
      }
    };
  }, [
    shouldMountCommitted,
    shouldMountLive,
    performanceMode,
    getVisibleRectRelativeToHost,
    sliceStillCoversViewport,
    computeCurrentSlice,
    paintCommittedCanvas,
    syncLiveCanvasSlice,
  ]);

  // Release GPU backing stores cleanly on unmount
  useEffect(() => {
    return () => {
      const committed = committedCanvasRef.current;
      if (committed) {
        committed.width = 0;
        committed.height = 0;
      }
      const live = liveCanvasRef.current;
      if (live) {
        live.width = 0;
        live.height = 0;
      }
    };
  }, []);

  // Repaint ONLY the live stroke canvas on rAF (incremental O(1) segments for pen/pencil)
  const paintLiveCanvas = useCallback(() => {
    rafPendingRef.current = false;
    const canvas = liveCanvasRef.current;
    if (!canvas || !shouldMountLive || width < 2 || height < 2) return;
    const slice = liveSliceRef.current ?? computeCurrentSlice();
    if (!liveSliceRef.current) {
      liveSliceRef.current = slice;
      applySliceToCanvas(canvas, slice, `live(${surface} p${pageNumber})`);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(
      slice.effectiveDpr,
      0,
      0,
      slice.effectiveDpr,
      -slice.x * slice.effectiveDpr,
      -slice.y * slice.effectiveDpr
    );

    const draw = drawingRef.current;

    // Fast incremental O(1) path for active pen/pencil strokes (no full-canvas clear or O(N) replay!)
    const incrementalTool: 'pen' | 'pencil' | null =
      draw && (draw.mode === 'pen' || draw.mode === 'pencil') ? draw.mode : null;
    if (
      draw &&
      incrementalTool &&
      !draw.snappedShape &&
      !liveNeedsFullClearRef.current &&
      liveDrawnCountRef.current > 0 &&
      draw.points.length >= liveDrawnCountRef.current
    ) {
      const startIdx = Math.max(0, liveDrawnCountRef.current - 2);
      const segPts = draw.points.slice(startIdx);
      if (segPts.length >= 2) {
        const baseW = scaleStrokeWidthForSurface(settings.width, width);
        drawStylusStrokeOnCanvas(ctx, segPts, {
          tool: incrementalTool,
          color: settings.color,
          baseWidthPx: baseW,
          isDarkSurface,
          seed: 42 + startIdx,
        });
      }
      liveDrawnCountRef.current = draw.points.length;
      return;
    }

    // Full clear + draw (start/end of stroke, highlighter to prevent alpha stacking, shape snap, lasso, eraser)
    ctx.clearRect(slice.x, slice.y, slice.w, slice.h);
    liveNeedsFullClearRef.current = false;

    if (draw) {
      if (
        draw.mode === 'pen' ||
        draw.mode === 'pencil' ||
        draw.mode === 'highlighter'
      ) {
        const pts = draw.snappedShape ? draw.snappedShape.points : draw.points;
        const color =
          draw.mode === 'highlighter'
            ? settings.highlighterColor
            : settings.color;
        const baseW = scaleStrokeWidthForSurface(
          draw.mode === 'highlighter'
            ? settings.highlighterWidth
            : settings.width,
          width
        );
        drawStylusStrokeOnCanvas(ctx, pts, {
          tool: draw.mode,
          color,
          baseWidthPx: baseW,
          isDarkSurface,
          seed: 42,
          shapeKind: draw.snappedShape?.kind,
        });
        liveDrawnCountRef.current =
          (draw.mode === 'pen' || draw.mode === 'pencil') && !draw.snappedShape
            ? draw.points.length
            : 0;
      } else if (draw.mode === 'lasso' && draw.points.length >= 2) {
        liveDrawnCountRef.current = 0;
        ctx.save();
        ctx.strokeStyle = '#d93025';
        ctx.fillStyle = 'rgba(217, 48, 37, 0.07)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        if (settings.selectionMode === 'rect') {
          const p0 = draw.points[0];
          const p1 = draw.points[draw.points.length - 1];
          const rx = Math.min(p0.x, p1.x);
          const ry = Math.min(p0.y, p1.y);
          const rw = Math.abs(p1.x - p0.x);
          const rh = Math.abs(p1.y - p0.y);
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        } else {
          ctx.beginPath();
          ctx.moveTo(draw.points[0].x, draw.points[0].y);
          for (let i = 1; i < draw.points.length; i++) {
            ctx.lineTo(draw.points[i].x, draw.points[i].y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else {
        liveDrawnCountRef.current = 0;
      }
    } else {
      liveDrawnCountRef.current = 0;
    }

    // Eraser cursor ring
    const cursor = eraserCursorRef.current;
    if (
      cursor.visible &&
      (draw?.mode === 'eraser-stroke' ||
        draw?.mode === 'eraser-area' ||
        (effectiveActive &&
          (settings.tool === 'eraser-stroke' ||
            settings.tool === 'eraser-area')))
    ) {
      const r = scaleStrokeWidthForSurface(settings.eraserRadius, width);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(217, 48, 37, 0.10)';
      ctx.fill();
      ctx.strokeStyle = '#d93025';
      ctx.lineWidth = 1.3;
      ctx.setLineDash(
        draw?.mode === 'eraser-stroke' || settings.tool === 'eraser-stroke'
          ? [3, 3]
          : []
      );
      ctx.stroke();
      ctx.restore();
    }
  }, [effectiveActive, shouldMountLive, width, height, performanceMode, settings, isDarkSurface]);

  const scheduleLivePaint = useCallback(() => {
    if (rafPendingRef.current) return;
    rafPendingRef.current = true;
    requestAnimationFrame(paintLiveCanvas);
  }, [paintLiveCanvas]);

  const clearHoldTimer = () => {
    if (drawingRef.current?.holdTimer) {
      clearTimeout(drawingRef.current.holdTimer);
      drawingRef.current.holdTimer = null;
    }
  };

  // Auto-activate on pen contact ONLY when user explicitly turns Auto pen ON (off by default so pen acts like a hand for reading)
  useEffect(() => {
    const host = hostRef.current?.parentElement;
    if (!host || active || !settings.autoActivateOnPen) return;
    const onPenContact = (e: PointerEvent) => {
      if (e.pointerType === 'pen' && e.isPrimary) {
        recordPenDebugEvent(
          'pointerdown',
          e,
          `StylusInkLayer:autoActivate(${surface} p${pageNumber})`
        );
        onAutoActivateStylus?.();
      }
    };
    host.addEventListener('pointerdown', onPenContact, {capture: true, passive: true});
    return () => {
      host.removeEventListener('pointerdown', onPenContact, {capture: true});
    };
  }, [active, settings.autoActivateOnPen, onAutoActivateStylus]);

  // One-finger scrolling done in code: the canvas uses touch-action: none so the
  // browser can never take over a pen stroke and cancel it.
  const fingerPanRef = useRef<{
    id: number;
    x: number;
    y: number;
    scrollerX: HTMLElement | null;
    scrollerY: HTMLElement | null;
  } | null>(null);

  const findScrollableAncestors = (
    el: HTMLElement
  ): {scrollerX: HTMLElement | null; scrollerY: HTMLElement | null} => {
    let scrollerX: HTMLElement | null = null;
    let scrollerY: HTMLElement | null = null;
    let node: HTMLElement | null = el;
    while (node && (!scrollerX || !scrollerY)) {
      const style = getComputedStyle(node);
      if (
        !scrollerX &&
        /(auto|scroll)/.test(style.overflowX) &&
        node.scrollWidth > node.clientWidth
      ) {
        scrollerX = node;
      }
      if (
        !scrollerY &&
        /(auto|scroll)/.test(style.overflowY) &&
        node.scrollHeight > node.clientHeight
      ) {
        scrollerY = node;
      }
      node = node.parentElement;
    }
    return {scrollerX, scrollerY};
  };

  // Global cleanup so rejected touches (not pointer-captured) or off-canvas lifts
  // never leak into activeTouchIdsRef / activePenId and permanently block scrolling or drawing.
  useEffect(() => {
    const onWinPointerMove = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch') return;
      const pan = fingerPanRef.current;
      if (!pan || pan.id !== ev.pointerId) return;
      if (
        isPenDownRef.current ||
        pinchGuardActiveRef.current ||
        activeTouchIdsRef.current.size >= 2
      ) {
        fingerPanRef.current = null;
        return;
      }
      const dx = pan.x - ev.clientX;
      const dy = pan.y - ev.clientY;
      pan.x = ev.clientX;
      pan.y = ev.clientY;
      if (pan.scrollerX && dx !== 0) pan.scrollerX.scrollLeft += dx;
      if (pan.scrollerY && dy !== 0) pan.scrollerY.scrollTop += dy;
    };

    const onWinPointerEnd = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        activeTouchIdsRef.current.delete(ev.pointerId);
        if (fingerPanRef.current?.id === ev.pointerId) {
          fingerPanRef.current = null;
        }
        if (activeTouchIdsRef.current.size === 0) {
          pinchGuardActiveRef.current = false;
        }
      } else if (ev.pointerType === 'pen' && ev.target !== liveCanvasRef.current) {
        if (
          palmTrackerRef.current.activePenId === ev.pointerId ||
          !drawingRef.current ||
          drawingRef.current.pointerId === ev.pointerId
        ) {
          recordPenDebugEvent(
            ev.type === 'pointercancel' ? 'pointercancel' : 'pointerup',
            ev,
            `StylusInkLayer:winCapture(${surface} p${pageNumber})`,
            {
              endedBy: `StylusInkLayer:winCapture:${ev.type}`,
              points: drawingRef.current?.points.length,
            }
          );
          isPenDownRef.current = false;
          palmTrackerRef.current.activePenId = null;
          palmTrackerRef.current.lastPenUpTime = ev.timeStamp || performance.now();
        }
      }
    };

    const onWinReset = () => {
      activeTouchIdsRef.current.clear();
      fingerPanRef.current = null;
      pinchGuardActiveRef.current = false;
      isPenDownRef.current = false;
      palmTrackerRef.current.activePenId = null;
    };

    window.addEventListener('pointermove', onWinPointerMove, {passive: true});
    window.addEventListener('pointerup', onWinPointerEnd, true);
    window.addEventListener('pointercancel', onWinPointerEnd, true);
    window.addEventListener('blur', onWinReset);
    document.addEventListener('visibilitychange', onWinReset);
    return () => {
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('pointerup', onWinPointerEnd, true);
      window.removeEventListener('pointercancel', onWinPointerEnd, true);
      window.removeEventListener('blur', onWinReset);
      document.removeEventListener('visibilitychange', onWinReset);
    };
  }, []);

  const toLocalPoint = (
    clientX: number,
    clientY: number,
    cachedRect?: DOMRect | null
  ): {x: number; y: number} => {
    const rect = cachedRect ?? hostRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return {x: 0, y: 0};
    return {
      x: Math.max(0, Math.min(width, clientX - rect.left)),
      y: Math.max(0, Math.min(height, clientY - rect.top)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    recordPenDebugEvent(
      'pointerdown',
      e,
      `StylusInkLayer(${surface} p${pageNumber})`,
      effectiveActive ? undefined : {note: 'inactive'}
    );
    if (!effectiveActive) return;

    // 1) Hardware stylus takes immediate priority: abort any finger pan or pinch in progress
    if (e.pointerType === 'pen') {
      isPenDownRef.current = true;
      fingerPanRef.current = null;
      onPenDetected?.();
      palmTrackerRef.current.activePenId = e.pointerId;
      window.dispatchEvent(new CustomEvent('ff-pen-down'));
    }

    // 2) Ignore all finger touch input while the stylus is actively down
    if (e.pointerType === 'touch' && isPenDownRef.current) {
      return;
    }

    // 3) Track multi-touch so 2-finger pinch-zoom NEVER leaves stray marks or scroll jumps
    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.add(e.pointerId);
      if (activeTouchIdsRef.current.size >= 2) {
        pinchGuardActiveRef.current = true;
        fingerPanRef.current = null;
        // Cancel any in-progress touch stroke immediately and release capture so pinch-zoom gets both fingers
        if (drawingRef.current?.pointerType === 'touch') {
          const prevTouchId = drawingRef.current.pointerId;
          clearHoldTimer();
          try {
            if (e.currentTarget.hasPointerCapture(prevTouchId)) {
              e.currentTarget.releasePointerCapture(prevTouchId);
            }
          } catch {
            // ignore
          }
          drawingRef.current = null;
          activeHostRectRef.current = null;
          liveDrawnCountRef.current = 0;
          liveNeedsFullClearRef.current = true;
          scheduleLivePaint();
        }
        return;
      }

      // Remaining finger after a pinch ended -> ignore until all fingers lift
      if (pinchGuardActiveRef.current) {
        return;
      }
    }

    // 4) Palm rejection & finger-scroll discipline
    if (shouldRejectPalmPointer(e, palmTrackerRef.current, settings)) {
      // A rejected finger may scroll, unless it looks like a resting palm
      const tracker = palmTrackerRef.current;
      const nowTs = e.timeStamp || performance.now();
      const dtSincePen = nowTs - tracker.lastPenUpTime;
      const looksLikePalm =
        isPenDownRef.current ||
        tracker.activePenId !== null ||
        (tracker.lastPenUpTime > 0 && dtSincePen >= 0 && dtSincePen < 450) ||
        e.width > 45 ||
        e.height > 45;
      if (
        e.pointerType === 'touch' &&
        !settings.fingerDraws &&
        !looksLikePalm &&
        activeTouchIdsRef.current.size === 1
      ) {
        const {scrollerX, scrollerY} = findScrollableAncestors(e.currentTarget);
        fingerPanRef.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          scrollerX,
          scrollerY,
        };
      }
      return;
    }

    // Mouse only draws on left button (or hardware pen barrel eraser button === 5)
    const barrelEraser = isPenBarrelEraser(e);
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    // Let touch pointerdown bubble so the viewport's two-finger pinch-zoom tracker sees finger #1
    if (e.pointerType !== 'touch') {
      e.stopPropagation();
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    activeHostRectRef.current = hostRef.current?.getBoundingClientRect() ?? null;
    const pt = toLocalPoint(e.clientX, e.clientY, activeHostRectRef.current);
    const now = e.timeStamp || performance.now();
    const initialPressure = normalizePressure(e.pressure, e.pointerType, 0, 0.55);

    // Determine effective tool (hardware pen-button eraser overrides brush temporarily)
    if (settings.tool === 'laser') return;
    let mode:
      | StylusBrushTool
      | 'eraser-stroke'
      | 'eraser-area'
      | 'lasso'
      | 'lasso-drag'
      | 'lasso-resize' = barrelEraser
      ? settings.tool === 'eraser-area'
        ? 'eraser-area'
        : 'eraser-stroke'
      : settings.tool;

    // If Lasso is active and user presses on a corner handle -> resize! Inside box -> drag-move!
    let resizeHandle: 'nw' | 'ne' | 'sw' | 'se' | null = null;
    if (mode === 'lasso' && selectedIdSet.size > 0 && selectionBounds) {
      const handleHit = 16;
      const corners: Array<{id: 'nw' | 'ne' | 'sw' | 'se'; x: number; y: number}> = [
        {id: 'nw', x: selectionBounds.x, y: selectionBounds.y},
        {id: 'ne', x: selectionBounds.x + selectionBounds.w, y: selectionBounds.y},
        {id: 'sw', x: selectionBounds.x, y: selectionBounds.y + selectionBounds.h},
        {id: 'se', x: selectionBounds.x + selectionBounds.w, y: selectionBounds.y + selectionBounds.h},
      ];
      for (const c of corners) {
        if (Math.hypot(pt.x - c.x, pt.y - c.y) <= handleHit) {
          resizeHandle = c.id;
          break;
        }
      }
      if (resizeHandle) {
        mode = 'lasso-resize';
      } else if (
        pt.x >= selectionBounds.x &&
        pt.x <= selectionBounds.x + selectionBounds.w &&
        pt.y >= selectionBounds.y &&
        pt.y <= selectionBounds.y + selectionBounds.h
      ) {
        mode = 'lasso-drag';
      } else {
        setSelectedIds([]);
        setSelectedAnnIds([]);
        setLassoOcrRect(null);
        setShowColorMenu(false);
        setCopyState('idle');
      }
    } else if (mode === 'lasso') {
      setSelectedIds([]);
      setSelectedAnnIds([]);
      setLassoOcrRect(null);
      setShowColorMenu(false);
      setCopyState('idle');
    }

    liveDrawnCountRef.current = 0;
    liveNeedsFullClearRef.current = true;
    drawingRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      mode,
      points: [{x: pt.x, y: pt.y, p: initialPressure}],
      lastTime: now,
      lastX: pt.x,
      lastY: pt.y,
      lastPressure: initialPressure,
      snappedShape: null,
      snappedHoldPos: null,
      holdTimer: null,
      erasedIds: new Set<string>(),
      areaWorkingStrokes: mode === 'eraser-area' ? strokesRef.current.slice() : null,
      areaChanged: false,
      lassoDragStart: mode === 'lasso-drag' ? {x: pt.x, y: pt.y} : null,
      lassoDragBaseStrokes:
        mode === 'lasso-drag' || mode === 'lasso-resize'
          ? strokesRef.current.slice()
          : null,
      lassoDragDx: 0,
      lassoDragDy: 0,
      resizeHandle,
      resizeAnchorBounds: mode === 'lasso-resize' && selectionBounds ? {...selectionBounds} : null,
      resizeNextBounds: mode === 'lasso-resize' && selectionBounds ? {...selectionBounds} : null,
    };

    if (mode === 'eraser-stroke' || mode === 'eraser-area') {
      eraserCursorRef.current = {x: pt.x, y: pt.y, visible: true};
      runEraserAtPoint(pt.x, pt.y);
    }

    scheduleLivePaint();
  };

  const runEraserAtPoint = (x: number, y: number) => {
    const draw = drawingRef.current;
    if (!draw) return;
    const radiusPx = scaleStrokeWidthForSurface(settings.eraserRadius, width);
    const {map} = readBlockRects();

    if (draw.mode === 'eraser-stroke') {
      const hits = hitTestStrokeErase(
        strokesRef.current,
        x,
        y,
        radiusPx,
        width,
        height,
        map
      );
      let added = false;
      for (const id of hits) {
        if (!draw.erasedIds.has(id)) {
          draw.erasedIds.add(id);
          added = true;
        }
      }
      if (added) {
        const filtered = strokesRef.current.filter(
          (s) => !draw.erasedIds.has(s.id)
        );
        onPreviewPageStrokes?.(filtered);
      }
    } else if (draw.mode === 'eraser-area' && draw.areaWorkingStrokes) {
      const res = applyAreaEraseToStrokes(
        draw.areaWorkingStrokes,
        x,
        y,
        radiusPx,
        width,
        height,
        map
      );
      if (res.changed) {
        draw.areaWorkingStrokes = res.nextStrokes;
        draw.areaChanged = true;
        onPreviewPageStrokes?.(res.nextStrokes);
      }
    }
  };

  const scheduleShapeHoldSnap = () => {
    clearHoldTimer();
    const draw = drawingRef.current;
    if (!draw) return;
    if (
      draw.mode !== 'pen' &&
      draw.mode !== 'pencil' &&
      draw.mode !== 'highlighter'
    ) {
      return;
    }
    if (!settings.shapeStraighten) return;

    draw.holdTimer = setTimeout(() => {
      const current = drawingRef.current;
      if (!current || current.points.length < 5) return;
      const recognized = recognizeAndStraightenShape(current.points);
      if (recognized) {
        current.snappedShape = recognized;
        current.snappedHoldPos = {x: current.lastX, y: current.lastY};
        liveDrawnCountRef.current = 0;
        liveNeedsFullClearRef.current = true;
        setSnappedBadge(describeSnappedShape(recognized.kind, recognized.points));
        scheduleLivePaint();
      }
    }, 420);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Finger panning is handled on window pointermove so scrolling continues smoothly across page gaps
    if (fingerPanRef.current?.id === e.pointerId) return;
    if (e.pointerType === 'touch' && (isPenDownRef.current || pinchGuardActiveRef.current || activeTouchIdsRef.current.size >= 2)) {
      return;
    }
    const draw = drawingRef.current;

    // Show soft eraser hover ring even before pressing
    if (
      effectiveActive &&
      (settings.tool === 'eraser-stroke' || settings.tool === 'eraser-area') &&
      !draw
    ) {
      const ptHover = toLocalPoint(e.clientX, e.clientY);
      eraserCursorRef.current = {x: ptHover.x, y: ptHover.y, visible: true};
      liveNeedsFullClearRef.current = true;
      scheduleLivePaint();
      return;
    }

    if (!draw || draw.pointerId !== e.pointerId) return;

    e.preventDefault();
    e.stopPropagation();

    const cachedRect = activeHostRectRef.current;

    // Dragging lasso-selected strokes
    if (draw.mode === 'lasso-drag' && draw.lassoDragStart) {
      const ptNow = toLocalPoint(e.clientX, e.clientY, cachedRect);
      draw.lassoDragDx = ptNow.x - draw.lassoDragStart.x;
      draw.lassoDragDy = ptNow.y - draw.lassoDragStart.y;
      paintCommittedCanvas();
      return;
    }

    // Resizing lasso-selected strokes with corner handles
    if (draw.mode === 'lasso-resize' && draw.resizeAnchorBounds && draw.resizeHandle) {
      const ptNow = toLocalPoint(e.clientX, e.clientY, cachedRect);
      const ab = draw.resizeAnchorBounds;
      const minSize = 18;
      let nx = ab.x;
      let ny = ab.y;
      let nw = ab.w;
      let nh = ab.h;
      if (draw.resizeHandle === 'se') {
        nw = Math.max(minSize, ptNow.x - ab.x);
        nh = Math.max(minSize, ptNow.y - ab.y);
      } else if (draw.resizeHandle === 'ne') {
        nw = Math.max(minSize, ptNow.x - ab.x);
        const bottom = ab.y + ab.h;
        ny = Math.min(bottom - minSize, ptNow.y);
        nh = bottom - ny;
      } else if (draw.resizeHandle === 'sw') {
        const right = ab.x + ab.w;
        nx = Math.min(right - minSize, ptNow.x);
        nw = right - nx;
        nh = Math.max(minSize, ptNow.y - ab.y);
      } else if (draw.resizeHandle === 'nw') {
        const right = ab.x + ab.w;
        const bottom = ab.y + ab.h;
        nx = Math.min(right - minSize, ptNow.x);
        ny = Math.min(bottom - minSize, ptNow.y);
        nw = right - nx;
        nh = bottom - ny;
      }
      draw.resizeNextBounds = {x: nx, y: ny, w: nw, h: nh};
      paintCommittedCanvas();
      return;
    }

    // Use high-frequency coalesced events (120–240Hz on Apple Pencil / S-Pen)
    const nativeEv = e.nativeEvent as PointerEvent & {
      getCoalescedEvents?: () => PointerEvent[];
    };
    const samples: Array<{
      clientX: number;
      clientY: number;
      pressure: number;
      timeStamp: number;
    }> =
      typeof nativeEv.getCoalescedEvents === 'function'
        ? nativeEv.getCoalescedEvents()
        : [];
    const list =
      samples.length > 0
        ? samples
        : [
            {
              clientX: e.clientX,
              clientY: e.clientY,
              pressure: e.pressure,
              timeStamp: e.timeStamp || performance.now(),
            },
          ];

    recordPenDebugMove(
      e,
      list.length,
      `StylusInkLayer(${surface} p${pageNumber})`
    );

    let movedSignificantly = false;
    for (const s of list) {
      const local = toLocalPoint(s.clientX, s.clientY, cachedRect);
      const dist = Math.hypot(local.x - draw.lastX, local.y - draw.lastY);
      if (dist < 1.35) continue;

      const dt = Math.max(1, (s.timeStamp || performance.now()) - draw.lastTime);
      const speed = dist / dt;
      const p = normalizePressure(
        s.pressure,
        draw.pointerType,
        speed,
        draw.lastPressure
      );

      draw.points.push({x: local.x, y: local.y, p});
      draw.lastX = local.x;
      draw.lastY = local.y;
      draw.lastTime = s.timeStamp || performance.now();
      draw.lastPressure = p;
      movedSignificantly = true;

      if (draw.mode === 'eraser-stroke' || draw.mode === 'eraser-area') {
        eraserCursorRef.current = {x: local.x, y: local.y, visible: true};
        liveNeedsFullClearRef.current = true;
        runEraserAtPoint(local.x, local.y);
      }
    }

    if (movedSignificantly) {
      if (draw.snappedShape) {
        // Ignore sub-9px tremor at hold position so preview stays rock-steady while holding
        const holdPos = draw.snappedHoldPos;
        const distFromHold = holdPos
          ? Math.hypot(draw.lastX - holdPos.x, draw.lastY - holdPos.y)
          : Infinity;
        if (distFromHold < 9) {
          return;
        }
        draw.snappedShape = null;
        draw.snappedHoldPos = null;
        liveDrawnCountRef.current = 0;
        liveNeedsFullClearRef.current = true;
        setSnappedBadge(null);
      }
      scheduleShapeHoldSnap();
      scheduleLivePaint();
    }
  };

  const finishPointer = (
    e: React.PointerEvent<HTMLCanvasElement>,
    cancelled = false,
    eventName: 'pointerup' | 'pointercancel' | 'lostpointercapture' = cancelled
      ? 'pointercancel'
      : 'pointerup'
  ) => {
    recordPenDebugEvent(
      eventName,
      e,
      `StylusInkLayer(${surface} p${pageNumber})`,
      {
        endedBy: `StylusInkLayer:${eventName}`,
        ...(drawingRef.current?.pointerId === e.pointerId
          ? {points: drawingRef.current.points.length}
          : {note: 'no-active-draw'}),
      }
    );
    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(e.pointerId);
      if (fingerPanRef.current?.id === e.pointerId) fingerPanRef.current = null;
      if (activeTouchIdsRef.current.size === 0) {
        pinchGuardActiveRef.current = false;
      }
    }
    if (e.pointerType === 'pen') {
      if (
        palmTrackerRef.current.activePenId === e.pointerId ||
        !drawingRef.current ||
        drawingRef.current.pointerId === e.pointerId
      ) {
        isPenDownRef.current = false;
        palmTrackerRef.current.activePenId = null;
        palmTrackerRef.current.lastPenUpTime = e.timeStamp || performance.now();
      }
    }

    const draw = drawingRef.current;
    if (!draw || draw.pointerId !== e.pointerId) return;

    clearHoldTimer();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    drawingRef.current = null;
    activeHostRectRef.current = null;
    liveDrawnCountRef.current = 0;
    liveNeedsFullClearRef.current = true;
    setSnappedBadge(null);

    // If the system cancels a pen stroke, keep what was already written
    const keepPenInk =
      draw.pointerType === 'pen' &&
      (draw.mode === 'pen' || draw.mode === 'pencil' || draw.mode === 'highlighter') &&
      draw.points.length > 1;

    if (cancelled && !keepPenInk) {
      recordPenDebugStroke(
        `StylusInkLayer(${surface} p${pageNumber})`,
        draw.pointerType,
        draw.pointerId,
        draw.points.length,
        `dropped-on-${eventName}`,
        `StylusInkLayer:${eventName}`
      );
      scheduleLivePaint();
      paintCommittedCanvas();
      return;
    }

    if (draw.mode === 'eraser-stroke') {
      if (draw.erasedIds.size > 0) {
        const next = strokesRef.current.filter(
          (s) => !draw.erasedIds.has(s.id)
        );
        onCommitPageStrokes(next);
      }
      scheduleLivePaint();
      return;
    }

    if (draw.mode === 'eraser-area') {
      if (draw.areaChanged && draw.areaWorkingStrokes) {
        onCommitPageStrokes(draw.areaWorkingStrokes);
      }
      scheduleLivePaint();
      return;
    }

    if (draw.mode === 'lasso') {
      const visibleStrokes = strokesRef.current.filter(
        (s) => !s.hiddenByConversionId
      );
      if (settings.selectionMode === 'rect' && draw.points.length >= 2) {
        const p0 = draw.points[0];
        const p1 = draw.points[draw.points.length - 1];
        const rx = Math.min(p0.x, p1.x);
        const ry = Math.min(p0.y, p1.y);
        const rw = Math.abs(p1.x - p0.x);
        const rh = Math.abs(p1.y - p0.y);
        if (rw >= 6 && rh >= 6) {
          const {map} = readBlockRects();
          const found = selectStrokesInRect(
            visibleStrokes,
            {x: rx, y: ry, w: rw, h: rh},
            width,
            height,
            map
          );
          const foundAnns =
            onDeleteAnnotations && annotationsRef.current.length > 0
              ? selectAnnotationsInRect(
                  annotationsRef.current,
                  {x: rx, y: ry, w: rw, h: rh},
                  width,
                  height
                )
              : [];
          setSelectedIds(found);
          setSelectedAnnIds(foundAnns);
          setLassoOcrRect({
            x: Math.max(0, rx / Math.max(1, width)),
            y: Math.max(0, ry / Math.max(1, height)),
            w: Math.min(1, rw / Math.max(1, width)),
            h: Math.min(1, rh / Math.max(1, height)),
          });
        }
      } else if (draw.points.length >= 4) {
        const {map} = readBlockRects();
        const found = selectStrokesInLasso(
          visibleStrokes,
          draw.points,
          width,
          height,
          map
        );
        const foundAnns =
          onDeleteAnnotations && annotationsRef.current.length > 0
            ? selectAnnotationsInLasso(
                annotationsRef.current,
                draw.points,
                width,
                height
              )
            : [];
        setSelectedIds(found);
        setSelectedAnnIds(foundAnns);
        const normRect = computeNormalizedRectFromLassoPoints(
          draw.points,
          width,
          height
        );
        setLassoOcrRect(normRect);
      }
      scheduleLivePaint();
      return;
    }

    if (draw.mode === 'lasso-drag') {
      if (
        draw.lassoDragBaseStrokes &&
        (Math.abs(draw.lassoDragDx) > 1.5 || Math.abs(draw.lassoDragDy) > 1.5)
      ) {
        const {list} = readBlockRects();
        const moved = translateSelectedStrokes(
          draw.lassoDragBaseStrokes,
          selectedIdSet,
          draw.lassoDragDx,
          draw.lassoDragDy,
          width,
          height,
          list
        );
        onCommitPageStrokes(moved);
      }
      scheduleLivePaint();
      paintCommittedCanvas();
      return;
    }

    if (draw.mode === 'lasso-resize') {
      if (
        draw.lassoDragBaseStrokes &&
        draw.resizeAnchorBounds &&
        draw.resizeNextBounds
      ) {
        const {list} = readBlockRects();
        const scaled = scaleSelectedStrokes(
          draw.lassoDragBaseStrokes,
          selectedIdSet,
          draw.resizeAnchorBounds,
          draw.resizeNextBounds,
          width,
          height,
          list
        );
        onCommitPageStrokes(scaled);
      }
      scheduleLivePaint();
      paintCommittedCanvas();
      return;
    }

    // Commit pen / pencil / highlighter stroke
    let finalCanvasPoints = draw.snappedShape
      ? draw.snappedShape.points
      : draw.points;
    let shapeKind = draw.snappedShape?.kind;

    // Also allow crisp auto-straightening on release if Shape Snap is ON and user drew a clear shape
    if (!shapeKind && settings.shapeStraighten && finalCanvasPoints.length >= 5) {
      const snapped = recognizeAndStraightenShape(finalCanvasPoints);
      if (snapped) {
        finalCanvasPoints = snapped.points;
        shapeKind = snapped.kind;
        onHint?.(
          `Straightened ${describeSnappedShape(snapped.kind, snapped.points).toLowerCase()}`
        );
      }
    }

    // Extra smoothing for laptop mouse/trackpad strokes so lines & letters look neat without a stylus
    if (
      !shapeKind &&
      settings.mouseSmoothing &&
      e.pointerType === 'mouse' &&
      finalCanvasPoints.length >= 3
    ) {
      finalCanvasPoints = smoothCanvasPoints(smoothCanvasPoints(finalCanvasPoints));
    }

    if (finalCanvasPoints.length >= 1) {
      const {list} = readBlockRects();
      const encoded = encodeCanvasPointsToStroke(
        finalCanvasPoints,
        width,
        height,
        list
      );
      const isHl = draw.mode === 'highlighter';
      const mappedInputType: 'stylus' | 'touch' | 'mouse' =
        draw.pointerType === 'pen'
          ? 'stylus'
          : draw.pointerType === 'touch'
            ? 'touch'
            : 'mouse';
      const newStroke: StylusStroke = {
        id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        pageNumber,
        surface,
        tool: draw.mode,
        color: isHl ? settings.highlighterColor : settings.color,
        width: isHl ? settings.highlighterWidth : settings.width,
        opacity: isHl ? 0.46 : draw.mode === 'pencil' ? 0.68 : 0.96,
        points: encoded.points,
        anchor: encoded.anchor,
        shapeKind,
        inputType: mappedInputType,
        createdAt: Date.now(),
      };

      // Conservative scribble-over-text erase gesture check (skips normal strokes)
      if (!isHl && !shapeKind && onScribbleStrokeEnded?.(newStroke)) {
        recordPenDebugStroke(
          `StylusInkLayer(${surface} p${pageNumber})`,
          draw.pointerType,
          draw.pointerId,
          newStroke.points.length,
          'scribble-consumed'
        );
        scheduleLivePaint();
        return;
      }

      // Draw immediately onto committedCanvasRef so there is ZERO 1-frame flash/vanish
      // while React processes onCommitPageStrokes before paintLiveCanvas clears liveCanvasRef.
      const committedCanvas = committedCanvasRef.current;
      if (committedCanvas && !hidden && width >= 2 && height >= 2) {
        const slice = committedSliceRef.current ?? computeCurrentSlice();
        if (!committedSliceRef.current) {
          committedSliceRef.current = slice;
          applySliceToCanvas(committedCanvas, slice, `committed(${surface} p${pageNumber})`);
        }
        const cctx = committedCanvas.getContext('2d');
        if (cctx) {
          cctx.setTransform(
            slice.effectiveDpr,
            0,
            0,
            slice.effectiveDpr,
            -slice.x * slice.effectiveDpr,
            -slice.y * slice.effectiveDpr
          );
          drawStylusStrokeOnCanvas(cctx, finalCanvasPoints, {
            tool: newStroke.tool,
            color: newStroke.color,
            baseWidthPx: scaleStrokeWidthForSurface(newStroke.width, width),
            opacity: newStroke.opacity,
            isDarkSurface,
            seed: hashStrokeSeed(newStroke.id),
            shapeKind: newStroke.shapeKind,
          });
          immediatePaintedStrokeRef.current = {
            id: newStroke.id,
            key: makeCommittedPaintKey(slice),
          };
        }
      }

      const nextPageStrokes = [...strokesRef.current, newStroke];
      strokesRef.current = nextPageStrokes;
      onCommitPageStrokes(nextPageStrokes);
      recordPenDebugStroke(
        `StylusInkLayer(${surface} p${pageNumber})`,
        draw.pointerType,
        draw.pointerId,
        newStroke.points.length,
        cancelled ? `kept-on-${eventName}` : 'saved',
        `StylusInkLayer:${eventName}`
      );

      // Quiet "write smaller" hint sent ONLY to Stylus panel status line (never a pop-up!)
      if (!isHl && !shapeKind && onInkSizeHint) {
        const recent = nextPageStrokes
          .filter((s) => !s.hiddenByConversionId && !s.shapeKind && s.tool !== 'highlighter')
          .slice(-6);
        const check = checkInkTooLargeForLine(recent, height, ruledLineHeightPx);
        onInkSizeHint(check.tooLarge);
      }

      // Optional Auto Ink-to-text conversion after pause (never blocks drawing;
      // include line/ellipse strokes because letters like H, I, T, E, O snap to those!)
      const isNonLetterShape =
        shapeKind === 'rect' ||
        shapeKind === 'triangle' ||
        shapeKind === 'arrow';
      if (
        autoConvertEnabled &&
        autoConvertAllowWeak &&
        onConvertStrokesToText &&
        !isHl &&
        !isNonLetterShape &&
        newStroke.points.length >= 2
      ) {
        pendingAutoIdsRef.current.add(newStroke.id);
        if (autoConvertTimerRef.current !== null) {
          window.clearTimeout(autoConvertTimerRef.current);
        }
        autoConvertTimerRef.current = window.setTimeout(() => {
          const ids = new Set(pendingAutoIdsRef.current);
          pendingAutoIdsRef.current.clear();
          const batch = strokesRef.current.filter(
            (s) => ids.has(s.id) && !s.hiddenByConversionId && s.points.length >= 2
          );
          if (batch.length > 0) {
            onConvertStrokesToText({
              pageNumber,
              surface,
              strokes: projectStrokesToSurfaceNorm(batch),
              source: 'auto',
            });
          }
        }, Math.max(1250, autoConvertPauseMs));
      }
    }

    syncLiveCanvasSlice();
    scheduleLivePaint();
  };

  // Always touch-action: none while writing. With pan-x/pan-y, tablet browsers can
  // treat a pen drag as a scroll. Finger scrolling is handled by fingerPanRef.
  const touchActionClass = !effectiveActive
    ? 'pointer-events-none'
    : 'pointer-events-auto touch-none';

  const cursorClass = !effectiveActive
    ? ''
    : settings.tool === 'lasso'
      ? 'cursor-crosshair'
      : settings.tool === 'eraser-stroke' || settings.tool === 'eraser-area'
        ? 'cursor-cell'
        : 'cursor-crosshair';

  return (
    <div
      ref={hostRef}
      data-stylus-layer={`${surface}-${pageNumber}`}
      className="absolute inset-0 z-25 pointer-events-none select-none"
    >
      {/* 1. Committed Vector Ink Canvas (lazy-mounted: 0 GPU canvases on pages without ink!) */}
      {shouldMountCommitted && (
        <canvas
          ref={committedCanvasRef}
          className="absolute top-0 left-0 pointer-events-none"
        />
      )}

      {/* 2. Low-Lag Live Stroke & Pointer Events Capture Canvas (mounted ONLY while Stylus Doodle is open) */}
      {shouldMountLive && (
        <canvas
          ref={liveCanvasRef}
          style={{touchAction: effectiveActive ? 'none' : undefined}}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPointer(e, false, 'pointerup')}
          onPointerCancel={(e) => finishPointer(e, true, 'pointercancel')}
          onLostPointerCapture={(e) => finishPointer(e, true, 'lostpointercapture')}
          onPointerLeave={() => {
            if (eraserCursorRef.current.visible) {
              eraserCursorRef.current.visible = false;
              liveNeedsFullClearRef.current = true;
              scheduleLivePaint();
            }
          }}
          className={`absolute top-0 left-0 ${touchActionClass} ${cursorClass}`}
        />
      )}

      {/* Quiet snapped-shape indicator during hold-still */}
      {snappedBadge && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none rounded-lg bg-[#141B29]/90 text-white px-2.5 py-1 text-[11px] font-medium shadow-sm">
          Snapped · {snappedBadge}
        </div>
      )}

      {/* Run 6C: Lasso Region -> Offline OCR (eng+hin) overlay when user lassos any region on PDF */}
      {effectiveActive &&
        settings.tool === 'lasso' &&
        lassoOcrRect &&
        onLassoOcrRequest &&
        totalSelectedCount === 0 && (
          <>
            <div
              style={{
                left: lassoOcrRect.x * width,
                top: lassoOcrRect.y * height,
                width: lassoOcrRect.w * width,
                height: lassoOcrRect.h * height,
              }}
              className="absolute z-30 pointer-events-none border-2 border-dashed border-[#D93025] bg-[#D93025]/6 rounded-sm"
            />
            <div
              data-lasso-ocr-bar="true"
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: Math.max(8, Math.min(width - 290, lassoOcrRect.x * width)),
                top: Math.max(
                  8,
                  lassoOcrRect.y * height > 46
                    ? lassoOcrRect.y * height - 42
                    : Math.min(
                        height - 44,
                        (lassoOcrRect.y + lassoOcrRect.h) * height + 8
                      )
                ),
              }}
              className="absolute z-40 pointer-events-auto h-9 px-2 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#2A364B] shadow-md flex items-center gap-1.5 ff-popover-enter text-[11px]"
            >
              <button
                type="button"
                onClick={() => {
                  onLassoOcrRequest({
                    pageNumber,
                    rect: lassoOcrRect,
                    target: 'textbox',
                  });
                  setLassoOcrRect(null);
                }}
                className="h-7 px-2 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Run offline EN + Hindi OCR and insert editable text box"
              >
                <ScanText className="w-3.5 h-3.5" />
                <span>OCR → Text Box</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLassoOcrRequest({
                    pageNumber,
                    rect: lassoOcrRect,
                    target: 'note',
                  });
                  setLassoOcrRect(null);
                }}
                className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[#141B29] dark:text-slate-100 hover:border-[#D93025] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Run offline EN + Hindi OCR and send to Study Note with [[p.N]]"
              >
                <BookPlus className="w-3.5 h-3.5 text-[#D93025]" />
                <span>OCR → Note</span>
              </button>
              <button
                type="button"
                onClick={() => setLassoOcrRect(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Cancel lasso OCR"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}

      {/* Dashed outlines around lasso-selected annotations */}
      {effectiveActive &&
        settings.tool === 'lasso' &&
        selectedAnnBoxes.map((b) => (
          <div
            key={`sel-ann-${b.id}`}
            data-lasso-selected-ann={b.id}
            style={{left: b.x, top: b.y, width: b.w, height: b.h}}
            className="absolute z-30 pointer-events-none border-2 border-dashed border-[#D93025] bg-[#D93025]/8 rounded-sm"
          />
        ))}

      {/* Selection corner resize handles (for ink strokes) */}
      {effectiveActive &&
        settings.tool === 'lasso' &&
        selectedIds.length > 0 &&
        selectionBounds &&
        (
          [
            {id: 'nw', left: selectionBounds.x, top: selectionBounds.y, cursor: 'nwse-resize'},
            {id: 'ne', left: selectionBounds.x + selectionBounds.w, top: selectionBounds.y, cursor: 'nesw-resize'},
            {id: 'sw', left: selectionBounds.x, top: selectionBounds.y + selectionBounds.h, cursor: 'nesw-resize'},
            {id: 'se', left: selectionBounds.x + selectionBounds.w, top: selectionBounds.y + selectionBounds.h, cursor: 'nwse-resize'},
          ] as const
        ).map((h) => (
          <div
            key={h.id}
            data-selection-handle={h.id}
            style={{
              left: h.left - 5,
              top: h.top - 5,
              cursor: h.cursor,
            }}
            className="absolute z-35 w-2.5 h-2.5 rounded-[2px] bg-white border-2 border-[#D93025] shadow-sm pointer-events-none"
          />
        ))}

      {/* Small Floating Menu above selection: count, ink actions, Delete, Close */}
      {effectiveActive &&
        settings.tool === 'lasso' &&
        totalSelectedCount > 0 &&
        combinedSelectionBounds && (
          <div
            data-ink-selection-menu="true"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: Math.max(
                8,
                Math.min(
                  width - (selectedIds.length > 0 ? 485 : 190),
                  combinedSelectionBounds.x
                )
              ),
              top: Math.max(
                8,
                combinedSelectionBounds.y > 48
                  ? combinedSelectionBounds.y - 44
                  : Math.min(
                      height - 46,
                      combinedSelectionBounds.y + combinedSelectionBounds.h + 10
                    )
              ),
            }}
            className="absolute z-40 pointer-events-auto h-9 px-1.5 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#2A364B] shadow-lg flex items-center gap-1 ff-popover-enter text-[11px]"
          >
            <span className="px-1.5 font-semibold tabular-nums text-[#D93025] whitespace-nowrap">
              {totalSelectedCount} selected
            </span>

            {selectedIds.length > 0 && onConvertStrokesToText && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const chosen = strokesRef.current.filter(
                      (s) => selectedIdSet.has(s.id) && !s.hiddenByConversionId
                    );
                    if (chosen.length > 0) {
                      onConvertStrokesToText({
                        pageNumber,
                        surface,
                        strokes: projectStrokesToSurfaceNorm(chosen),
                        source: 'manual',
                        caseModeOverride: menuCaseMode,
                      });
                    }
                    setSelectedIds([]);
                    setSelectedAnnIds([]);
                    setLassoOcrRect(null);
                    setShowColorMenu(false);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Replace selected ink with editable typed text"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Convert to text</span>
                </button>
                <select
                  data-testid="ink-menu-case-select"
                  value={menuCaseMode}
                  onChange={(e) =>
                    setMenuCaseMode(e.target.value as HandwritingCaseMode)
                  }
                  className="h-7 px-1 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#101826] text-[10.5px] font-medium text-[#141B29] dark:text-slate-100 cursor-pointer"
                  title="Letter case for converted text"
                  aria-label="Converted text letter case"
                >
                  <option value="preserve">Keep case</option>
                  <option value="sentence">Sentence</option>
                  <option value="upper">UPPER</option>
                </select>
              </>
            )}

            {selectedIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const chosen = strokesRef.current.filter(
                      (s) => selectedIdSet.has(s.id) && !s.hiddenByConversionId
                    );
                    if (chosen.length === 0) return;
                    const res = neatenStrokes(chosen, {
                      surfaceWidth: width,
                      surfaceHeight: height,
                      ruledLineHeightPx,
                      snapToGrid: Boolean(ruledLineHeightPx && ruledLineHeightPx >= 16),
                    });
                    if (res.pointsById.size === 0) return;
                    const next = strokesRef.current.map((s) =>
                      res.pointsById.has(s.id)
                        ? {...s, points: res.pointsById.get(s.id)!}
                        : s
                    );
                    onCommitPageStrokes(next);
                    onHint?.('Neatened selected ink.');
                  }}
                  className="h-7 px-2 rounded-lg text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Neaten selected handwriting alignment and slant"
                >
                  <Wand2 className="w-3 h-3 text-[#5A6578] dark:text-slate-300" />
                  <span>Neaten</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const chosen = strokesRef.current.filter(
                      (s) => selectedIdSet.has(s.id) && !s.hiddenByConversionId
                    );
                    if (chosen.length === 0 || copyState === 'copying') return;
                    setCopyState('copying');
                    void recognizeStrokes(projectStrokesToSurfaceNorm(chosen), {
                      language: handwritingLanguage,
                      caseMode: menuCaseMode,
                      surfaceWidth: width,
                      surfaceHeight: height,
                      ruledLineHeightPx,
                    })
                      .then(async (res) => {
                        const txt = res.text.trim();
                        if (!txt) {
                          onHint?.('No readable text found in selection.');
                          setCopyState('idle');
                          return;
                        }
                        try {
                          await navigator.clipboard.writeText(txt);
                          setCopyState('copied');
                          onHint?.(`Copied "${txt.slice(0, 32)}"`);
                          window.setTimeout(() => setCopyState('idle'), 1600);
                        } catch {
                          onHint?.(txt.slice(0, 48));
                          setCopyState('idle');
                        }
                      })
                      .catch(() => {
                        onHint?.('Could not copy text offline.');
                        setCopyState('idle');
                      });
                  }}
                  className="h-7 px-2 rounded-lg text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Recognize and copy selected ink as text"
                >
                  {copyState === 'copied' ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#5A6578] dark:text-slate-300" />
                  )}
                  <span>
                    {copyState === 'copying'
                      ? 'Copying…'
                      : copyState === 'copied'
                        ? 'Copied'
                        : 'Copy as text'}
                  </span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowColorMenu((v) => !v)}
                    className="h-7 px-2 rounded-lg text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Change ink colour"
                    aria-label="Colour"
                  >
                    <Palette className="w-3 h-3 text-[#5A6578] dark:text-slate-300" />
                    <span>Colour</span>
                  </button>
                  {showColorMenu && (
                    <div className="absolute left-0 top-9 z-50 flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#2A364B] shadow-lg">
                      {STYLUS_PEN_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            const next = strokesRef.current.map((s) =>
                              selectedIdSet.has(s.id) ? {...s, color: c.hex} : s
                            );
                            onCommitPageStrokes(next);
                            setShowColorMenu(false);
                          }}
                          style={{backgroundColor: c.hex}}
                          className="w-5 h-5 rounded-full border border-black/20 hover:scale-110 transition-transform cursor-pointer"
                          title={`Colour ${c.label}`}
                          aria-label={`Colour ${c.label}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={handleDeleteCurrentSelection}
              className="h-7 px-2 rounded-lg text-[#DC2626] hover:bg-red-500/10 inline-flex items-center gap-1 font-semibold cursor-pointer whitespace-nowrap"
              title="Delete all selected items (Delete)"
              aria-label="Delete selected items"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setSelectedAnnIds([]);
                setLassoOcrRect(null);
                setShowColorMenu(false);
              }}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label="Clear selection"
              title="Clear selection (Esc)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {/* Quiet clickable markers next to failed or low-confidence ink (zero pop-ups / toasts) */}
      {!hidden &&
        quietInkMarkers.map((marker) => {
          const mx = Math.max(8, Math.min(width - 20, marker.x * width + 6));
          const my = Math.max(8, Math.min(height - 20, marker.y * height));
          const isOpen = openMarkerId === marker.id;
          const isLowConf = marker.reason === 'low-confidence';
          return (
            <div
              key={marker.id}
              data-hw-quiet-marker={marker.reason}
              style={{left: mx, top: my}}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute z-35 pointer-events-auto"
            >
              <button
                type="button"
                onClick={() => setOpenMarkerId((prev) => (prev === marker.id ? null : marker.id))}
                title={
                  isLowConf
                    ? `Low-confidence ink (${Math.round((marker.confidence ?? 0) * 100)}%) — tap for options`
                    : 'Could not read ink — tap for options'
                }
                aria-label={isLowConf ? 'Low-confidence ink options' : 'Unrecognized ink options'}
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shadow-sm border cursor-pointer transition-transform hover:scale-110 ${
                  isLowConf
                    ? 'bg-amber-400 border-amber-600/60 text-amber-950'
                    : 'bg-white dark:bg-[#1E293B] border-amber-500/70 text-amber-700 dark:text-amber-300'
                }`}
              >
                {isLowConf ? '·' : '?'}
              </button>

              {isOpen && (
                <div
                  data-hw-quiet-marker-popover="true"
                  className="absolute left-0 top-6 z-50 w-52 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#2A364B] shadow-lg p-2 space-y-1.5 text-[11px] ff-popover-enter"
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] text-[#5A6578] dark:text-slate-400">
                    <span className="font-semibold text-[#141B29] dark:text-slate-200">
                      {isLowConf
                        ? `Uncertain (${Math.round((marker.confidence ?? 0) * 100)}%)`
                        : 'Kept as ink'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMarkerId(null);
                        onQuietMarkerAction?.('dismiss', marker);
                      }}
                      className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Dismiss marker"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  {isLowConf && marker.candidateText && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMarkerId(null);
                        onQuietMarkerAction?.('accept', marker);
                      }}
                      className="w-full text-left px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 text-amber-900 dark:text-amber-200 text-[10.5px] font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer truncate"
                    >
                      Use &ldquo;{marker.candidateText}&rdquo;
                    </button>
                  )}

                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMarkerId(null);
                        onQuietMarkerAction?.('retry', marker);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-[10.5px] font-semibold cursor-pointer"
                    >
                      Try again
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMarkerId(null);
                        onQuietMarkerAction?.('neaten', marker);
                      }}
                      className="px-2 py-1 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[#141B29] dark:text-slate-200 hover:border-[#D93025] text-[10.5px] font-medium cursor-pointer"
                    >
                      Neaten only
                    </button>
                  </div>

                  <div className="flex items-center gap-1 pt-0.5 border-t border-[#ECEFF4] dark:border-[#243044]">
                    <span className="text-[9.5px] text-[#5A6578] dark:text-slate-400 mr-auto">
                      Choose language
                    </span>
                    {(
                      [
                        {id: 'eng', label: 'EN'},
                        {id: 'hin', label: 'हि'},
                        {id: 'auto', label: 'Auto'},
                      ] as const
                    ).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setOpenMarkerId(null);
                          onQuietMarkerAction?.('set-language', marker, l.id);
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer ${
                          handwritingLanguage === l.id
                            ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29]'
                            : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
};

export const StylusInkLayer = React.memo(StylusInkLayerInner);
