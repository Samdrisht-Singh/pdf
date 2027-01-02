import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eraser,
  Frame,
  GitBranch,
  Grid3X3,
  Hand,
  Image as ImageIcon,
  Lasso,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  MousePointer2,
  PenTool,
  Scissors,
  Shapes,
  SlidersHorizontal,
  StickyNote,
  Table2,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {renderChartToSvg} from '../engines/chartEngine';
import {renderDiagramToSvg} from '../engines/diagramEngine';
import {getInkOnPaperBlendStyle} from '../engines/realNotebookEngine';
import {recognizeAndStraightenShape} from '../engines/stylusInkEngine';
import {
  computeInfiniteCanvasBounds,
  createCanvasItem,
  createEmptyInfiniteCanvas,
  exportInfiniteCanvasToPdf,
  makeCanvasId,
  resolveCanvasArrowEndpoints,
  smoothStrokePoints,
  snapValueToGrid,
} from '../engines/infiniteCanvasEngine';
import {
  getPaperThemeById,
  PAPER_THEMES,
} from '../engines/notebookPdfCreatorEngine';
import {evaluateTableCell} from '../engines/tableFormulaEngine';
import type {
  CanvasArrow,
  CanvasBackgroundStyle,
  CanvasBoardItem,
  CanvasInkStroke,
  CanvasItemKind,
  CanvasSmoothingLevel,
  DiagramData,
  InfiniteCanvasState,
  PlacedVaultAsset,
} from '../types/document';
import {DiagramStudioModal} from './DiagramStudioModal';
import {NotebookBindingOverlay} from './NotebookBindingOverlay';
import {RealNotebookAppearancePanel} from './RealNotebookAppearancePanel';
import {StudyAssetVaultModal} from './StudyAssetVaultModal';
import {VaultAssetViewer} from './VaultAssetViewer';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

interface InfiniteCanvasViewProps {
  title: string;
  state: InfiniteCanvasState | undefined;
  currentPdfPage?: number;
  darkMode?: boolean;
  fullPageMode?: boolean;
  onChange: (next: InfiniteCanvasState) => void;
  onJumpToPage?: (pageNumber: number) => void;
  onNotify?: (msg: string) => void;
}

type CanvasTool = 'select' | 'lasso' | 'pan' | 'pen' | 'eraser' | 'arrow';

const STICKY_COLORS = ['#FEF08A', '#BFDBFE', '#BBF7D0', '#FBCFE8', '#FED7AA', '#E9D5FF'];
const PEN_COLORS_LIGHT = ['#141B29', '#D93025', '#1D4ED8', '#047857', '#7C3AED', '#D97706'];
const PEN_COLORS_DARK = ['#F8FAFC', '#F87171', '#60A5FA', '#34D399', '#C084FC', '#FBBF24'];
const PEN_WIDTHS = [1.5, 2.5, 4, 6, 10];
const MIN_CANVAS_ZOOM = 0.25;
const MAX_CANVAS_ZOOM = 10.0;
const ZOOM_PRESETS = [0.25, 0.5, 1, 2, 4, 6, 8, 10];
const BG_OPTIONS: Array<{id: CanvasBackgroundStyle; label: string}> = [
  {id: 'blank', label: 'Blank'},
  {id: 'dots', label: 'Dots'},
  {id: 'grid', label: 'Square'},
  {id: 'isometric', label: 'Isometric'},
  {id: 'lined', label: 'Lined'},
];
const SMOOTH_OPTIONS: Array<{id: CanvasSmoothingLevel; label: string}> = [
  {id: 'off', label: 'Off'},
  {id: 'low', label: 'Low'},
  {id: 'medium', label: 'Med'},
  {id: 'high', label: 'High'},
];

function pointInPolygon(
  px: number,
  py: number,
  poly: Array<{x: number; y: number}>
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#94A3B8').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return `rgba(148,163,184,${alpha})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export const InfiniteCanvasView: React.FC<InfiniteCanvasViewProps> = ({
  title,
  state,
  currentPdfPage = 1,
  darkMode = false,
  fullPageMode = false,
  onChange,
  onJumpToPage,
  onNotify,
}) => {
  const {isFeatureLocked} = useLicense();
  // Local mirror for 60fps gestures + debounced IndexedDB persistence
  const [localCanvas, setLocalCanvas] = useState<InfiniteCanvasState>(() =>
    state ? {...createEmptyInfiniteCanvas(), ...state} : createEmptyInfiniteCanvas()
  );
  const localCanvasRef = useRef(localCanvas);
  localCanvasRef.current = localCanvas;

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Sync incoming state only when external source replaces it while we have no pending local edits
  useEffect(() => {
    if (!dirtyRef.current && state) {
      setLocalCanvas({...createEmptyInfiniteCanvas(), ...state});
    }
  }, [state]);

  const flushSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (dirtyRef.current) {
      dirtyRef.current = false;
      onChangeRef.current(localCanvasRef.current);
    }
  }, []);

  useEffect(() => {
    return () => {
      flushSave();
    };
  }, [flushSave]);

  const updateCanvas = useCallback(
    (updater: (prev: InfiniteCanvasState) => InfiniteCanvasState, immediate = false) => {
      setLocalCanvas((prev) => {
        const next = updater(prev);
        localCanvasRef.current = next;
        dirtyRef.current = true;
        if (immediate) {
          if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
          dirtyRef.current = false;
          onChangeRef.current(next);
        } else {
          if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
          saveTimerRef.current = setTimeout(() => {
            saveTimerRef.current = null;
            if (dirtyRef.current) {
              dirtyRef.current = false;
              onChangeRef.current(localCanvasRef.current);
            }
          }, 250);
        }
        return next;
      });
    },
    []
  );

  const canvas = localCanvas;
  const activeTheme = useMemo(
    () => getPaperThemeById(canvas.paperTheme ?? (darkMode ? 'dark-charcoal' : 'white')),
    [canvas.paperTheme, darkMode]
  );
  const isDarkStage = activeTheme.isDark;
  const bgStyle: CanvasBackgroundStyle = canvas.background ?? 'dots';
  const gridSpacing = Math.max(12, Math.min(64, canvas.gridSpacing ?? 24));
  const gridOpacity = Math.max(0.05, Math.min(0.9, canvas.gridOpacity ?? 0.35));
  const snapToGrid = Boolean(canvas.snapToGrid);
  const palmRejection = Boolean(canvas.palmRejection);
  const smoothing: CanvasSmoothingLevel = canvas.smoothing ?? 'medium';
  const showMinimap = Boolean(canvas.showMinimap);

  const penSwatches = isDarkStage ? PEN_COLORS_DARK : PEN_COLORS_LIGHT;

  const [tool, setTool] = useState<CanvasTool>('select');
  const [penColor, setPenColor] = useState(isDarkStage ? '#F8FAFC' : '#141B29');
  const [penWidth, setPenWidth] = useState(2.5);
  const [penStyle, setPenStyle] = useState<'pen' | 'pencil'>('pen');
  const [shapeStraighten, setShapeStraighten] = useState(true);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [selectedStrokeIds, setSelectedStrokeIds] = useState<string[]>([]);
  const [arrowStartItemId, setArrowStartItemId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [exporting, setExporting] = useState<'region' | 'tiled' | 'frames' | null>(null);
  const [editingDiagramItemId, setEditingDiagramItemId] = useState<string | null>(null);
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [realLookOpen, setRealLookOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [frameMenuOpen, setFrameMenuOpen] = useState(false);
  const [penPopoverOpen, setPenPopoverOpen] = useState(false);

  useEffect(() => {
    if (!penPopoverOpen && !zoomMenuOpen && !frameMenuOpen && !customizeOpen && !realLookOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPenPopoverOpen(false);
        setZoomMenuOpen(false);
        setFrameMenuOpen(false);
        setCustomizeOpen(false);
        setRealLookOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [penPopoverOpen, zoomMenuOpen, frameMenuOpen, customizeOpen, realLookOpen]);
  const [spacePressed, setSpacePressed] = useState(false);
  const [draftStroke, setDraftStroke] = useState<CanvasInkStroke | null>(null);
  const [lassoPoly, setLassoPoly] = useState<Array<{x: number; y: number}> | null>(null);
  const [stageSize, setStageSize] = useState({w: 960, h: 600});

  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageKindRef = useRef<'image' | 'snip'>('image');
  const activeStrokeRef = useRef<CanvasInkStroke | null>(null);
  const lassoRef = useRef<Array<{x: number; y: number}> | null>(null);
  const activePointersRef = useRef<Map<number, {x: number; y: number; type: string}>>(new Map());
  const pinchStateRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    origZoom: number;
    origVx: number;
    origVy: number;
  } | null>(null);

  // Track stage viewport dimensions for culling & minimap
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setStageSize({w: r.width, h: r.height});
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [expanded, fullPageMode]);

  // Switch default pen ink when toggling between light/dark paper themes if still on default
  useEffect(() => {
    if (isDarkStage && penColor === '#141B29') setPenColor('#F8FAFC');
    if (!isDarkStage && penColor === '#F8FAFC') setPenColor('#141B29');
  }, [isDarkStage, penColor]);

  // Keyboard shortcuts: Space+Drag pan, Delete/Backspace selected
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.code === 'Space' && !isTyping) {
        setSpacePressed(true);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isTyping) {
        if (selectedItemIds.length > 0 || selectedStrokeIds.length > 0) {
          e.preventDefault();
          const itemSet = new Set(selectedItemIds);
          const strokeSet = new Set(selectedStrokeIds);
          updateCanvas((prev) => ({
            ...prev,
            items: prev.items.filter((it) => !itemSet.has(it.id)),
            arrows: prev.arrows.filter(
              (a) =>
                (!a.fromItemId || !itemSet.has(a.fromItemId)) &&
                (!a.toItemId || !itemSet.has(a.toItemId))
            ),
            strokes: prev.strokes.filter((st) => !strokeSet.has(st.id)),
          }));
          setSelectedItemIds([]);
          setSelectedStrokeIds([]);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [selectedItemIds, selectedStrokeIds, updateCanvas]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const c = localCanvasRef.current;
      if (!rect) return {x: 100, y: 100};
      return {
        x: (clientX - rect.left - c.viewportX) / c.zoom,
        y: (clientY - rect.top - c.viewportY) / c.zoom,
      };
    },
    []
  );

  const addItem = useCallback(
    (
      kind: CanvasItemKind,
      extra?: {
        imageDataUrl?: string;
        title?: string;
        frameOrientation?: 'portrait' | 'landscape';
      }
    ) => {
      const c = localCanvasRef.current;
      const rect = stageRef.current?.getBoundingClientRect();
      const baseW = rect?.width ?? 800;
      const baseH = rect?.height ?? 500;
      const cx = (baseW / 2 - c.viewportX) / c.zoom - (kind === 'frame' ? 210 : 110);
      const cy = (baseH / 2 - c.viewportY) / c.zoom - (kind === 'frame' ? 240 : 80);
      const offset = (c.items.length % 5) * 18;
      const existingFrames = c.items.filter((i) => i.kind === 'frame').length;
      const item = createCanvasItem(kind, {
        x: snapValueToGrid(cx + offset, c.gridSpacing ?? 24, c.snapToGrid),
        y: snapValueToGrid(cy + offset, c.gridSpacing ?? 24, c.snapToGrid),
        pageNumber: currentPdfPage,
        color: STICKY_COLORS[c.items.length % STICKY_COLORS.length],
        imageDataUrl: extra?.imageDataUrl,
        title:
          extra?.title ??
          (kind === 'frame' ? `Frame ${existingFrames + 1}` : undefined),
        frameOrientation: extra?.frameOrientation,
        frameOrder: existingFrames + 1,
      });
      updateCanvas((prev) => ({
        ...prev,
        items: [...prev.items, item],
      }));
      setSelectedItemIds([item.id]);
      setSelectedStrokeIds([]);
      setTool('select');
    },
    [currentPdfPage, updateCanvas]
  );

  // Direct Ctrl+V clipboard image paste onto canvas
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && !stageRef.current?.closest('[data-infinite-canvas="true"]')?.contains(document.activeElement)) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of Array.from(items)) {
        if (it.type.startsWith('image/')) {
          const blob = it.getAsFile();
          if (!blob) continue;
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              addItem('image', {imageDataUrl: reader.result, title: 'Pasted Image'});
              onNotify?.('Pasted image onto Infinite Canvas.');
            }
          };
          reader.readAsDataURL(blob);
          return;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addItem, onNotify]);

  const triggerImageUpload = useCallback((kind: 'image' | 'snip') => {
    pendingImageKindRef.current = kind;
    fileInputRef.current?.click();
  }, []);

  const handleImageFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const kind = pendingImageKindRef.current;
          addItem(kind, {
            imageDataUrl: reader.result,
            title:
              kind === 'snip'
                ? `PDF Snip (p.${currentPdfPage})`
                : file.name.replace(/\.[^.]+$/, ''),
          });
        }
      };
      reader.readAsDataURL(file);
    },
    [addItem, currentPdfPage]
  );

  const zoomAtPoint = useCallback(
    (nextZoomRaw: number, screenX?: number, screenY?: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const nextZoom = Math.max(
        MIN_CANVAS_ZOOM,
        Math.min(MAX_CANVAS_ZOOM, Number(nextZoomRaw.toFixed(3)))
      );
      updateCanvas((prev) => {
        if (!rect) return {...prev, zoom: nextZoom};
        const px = screenX ?? rect.width / 2;
        const py = screenY ?? rect.height / 2;
        const wx = (px - prev.viewportX) / prev.zoom;
        const wy = (py - prev.viewportY) / prev.zoom;
        return {
          ...prev,
          zoom: nextZoom,
          viewportX: Math.round(px - wx * nextZoom),
          viewportY: Math.round(py - wy * nextZoom),
        };
      });
    },
    [updateCanvas]
  );

  const startPanDrag = useCallback(
    (startX: number, startY: number) => {
      const origVx = localCanvasRef.current.viewportX;
      const origVy = localCanvasRef.current.viewportY;
      const onMove = (ev: PointerEvent) => {
        updateCanvas((prev) => ({
          ...prev,
          viewportX: origVx + (ev.clientX - startX),
          viewportY: origVy + (ev.clientY - startY),
        }));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [updateCanvas]
  );

  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      setZoomMenuOpen(false);
      setFrameMenuOpen(false);

      // Register pointer for multi-touch pinch/pan
      if (e.pointerType === 'touch') {
        activePointersRef.current.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
          type: e.pointerType,
        });
        if (activePointersRef.current.size === 2) {
          const pts = Array.from(activePointersRef.current.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const rect = stageRef.current?.getBoundingClientRect();
          pinchStateRef.current = {
            dist: Math.max(10, dist),
            midX: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0),
            midY: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0),
            origZoom: localCanvasRef.current.zoom,
            origVx: localCanvasRef.current.viewportX,
            origVy: localCanvasRef.current.viewportY,
          };
          activeStrokeRef.current = null;
          setDraftStroke(null);
          return;
        }
      }

      // Palm rejection: when enabled, single finger touch pans smoothly instead of drawing
      const touchBlockedByPalmRejection = palmRejection && e.pointerType === 'touch';

      if (e.button === 1 || tool === 'pan' || spacePressed || touchBlockedByPalmRejection) {
        startPanDrag(e.clientX, e.clientY);
        return;
      }

      if (tool === 'pen') {
        const pt = screenToWorld(e.clientX, e.clientY);
        const stroke: CanvasInkStroke = {
          id: makeCanvasId('stk'),
          color: penColor,
          width: penStyle === 'pencil' ? Math.max(1, penWidth * 0.9) : penWidth,
          opacity: penStyle === 'pencil' ? 0.58 : 0.96,
          smoothing,
          points: [pt],
        };
        activeStrokeRef.current = stroke;
        setDraftStroke(stroke);
        const onMove = (ev: PointerEvent) => {
          if (activePointersRef.current.size >= 2) return;
          if (!activeStrokeRef.current) return;
          const nextPt = screenToWorld(ev.clientX, ev.clientY);
          const updated: CanvasInkStroke = {
            ...activeStrokeRef.current,
            points: [...activeStrokeRef.current.points, nextPt],
          };
          activeStrokeRef.current = updated;
          setDraftStroke(updated);
        };
        const onUp = () => {
          const done = activeStrokeRef.current;
          activeStrokeRef.current = null;
          setDraftStroke(null);
          if (done && done.points.length >= 2) {
            let finalPoints = smoothStrokePoints(done.points, done.smoothing ?? smoothing);
            if (shapeStraighten && done.points.length >= 5) {
              const snapped = recognizeAndStraightenShape(
                done.points.map((p) => ({x: p.x, y: p.y, p: 0.5}))
              );
              if (snapped) {
                finalPoints = snapped.points.map((p) => ({x: p.x, y: p.y}));
              }
            }
            const smoothed: CanvasInkStroke = {
              ...done,
              points: finalPoints,
            };
            updateCanvas((prev) => ({
              ...prev,
              strokes: [...prev.strokes, smoothed],
            }));
          }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      if (tool === 'lasso') {
        const startPt = screenToWorld(e.clientX, e.clientY);
        lassoRef.current = [startPt];
        setLassoPoly([startPt]);
        const onMove = (ev: PointerEvent) => {
          const pt = screenToWorld(ev.clientX, ev.clientY);
          if (!lassoRef.current) return;
          const next = [...lassoRef.current, pt];
          lassoRef.current = next;
          setLassoPoly(next);
        };
        const onUp = () => {
          const poly = lassoRef.current;
          lassoRef.current = null;
          setLassoPoly(null);
          if (poly && poly.length >= 3) {
            const c = localCanvasRef.current;
            const hitItems = c.items
              .filter((it) => it.kind !== 'frame')
              .filter((it) => pointInPolygon(it.x + it.w / 2, it.y + it.h / 2, poly))
              .map((it) => it.id);
            const hitStrokes = c.strokes
              .filter((st) => st.points.some((p) => pointInPolygon(p.x, p.y, poly)))
              .map((st) => st.id);
            setSelectedItemIds(hitItems);
            setSelectedStrokeIds(hitStrokes);
          }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      if (tool === 'eraser') {
        const eraseAt = (clientX: number, clientY: number) => {
          const pt = screenToWorld(clientX, clientY);
          const tol = 18 / Math.max(0.4, localCanvasRef.current.zoom);
          updateCanvas((prev) => ({
            ...prev,
            strokes: prev.strokes.filter(
              (st) => !st.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < tol)
            ),
          }));
        };
        eraseAt(e.clientX, e.clientY);
        const onMove = (ev: PointerEvent) => eraseAt(ev.clientX, ev.clientY);
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      setSelectedItemIds([]);
      setSelectedStrokeIds([]);
      setArrowStartItemId(null);
    },
    [
      palmRejection,
      penColor,
      penWidth,
      screenToWorld,
      smoothing,
      spacePressed,
      startPanDrag,
      tool,
      updateCanvas,
    ]
  );

  // Two-finger pinch-zoom & pan tracking
  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'touch' || !activePointersRef.current.has(e.pointerId)) return;
      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        type: e.pointerType,
      });
      if (activePointersRef.current.size === 2 && pinchStateRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const rect = stageRef.current?.getBoundingClientRect();
        const curMidX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
        const curMidY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
        const ps = pinchStateRef.current;
        const nextZoom = Math.max(
          MIN_CANVAS_ZOOM,
          Math.min(MAX_CANVAS_ZOOM, ps.origZoom * (dist / ps.dist))
        );
        const wx = (ps.midX - ps.origVx) / ps.origZoom;
        const wy = (ps.midY - ps.origVy) / ps.origZoom;
        updateCanvas((prev) => ({
          ...prev,
          zoom: Number(nextZoom.toFixed(3)),
          viewportX: Math.round(curMidX - wx * nextZoom),
          viewportY: Math.round(curMidY - wy * nextZoom),
        }));
      }
    },
    [updateCanvas]
  );

  const handleStagePointerUpOrCancel = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
  }, []);

  // Native non-passive wheel & Safari gesture listeners so Ctrl+Scroll / trackpad
  // pinch zooms ONLY the Infinite Canvas (never the entire PWA/browser window).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onNativeWheel = (e: WheelEvent) => {
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        const normalizedDelta =
          e.deltaMode === 1
            ? e.deltaY * 16
            : e.deltaMode === 2
              ? e.deltaY * 320
              : e.deltaY;
        const clampedDelta = Math.max(-180, Math.min(180, normalizedDelta));
        const factor = Math.max(0.84, Math.min(1.18, Math.exp(-clampedDelta * 0.0024)));
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        zoomAtPoint(localCanvasRef.current.zoom * factor, sx, sy);
        return;
      }

      // Let inner scrollable editors (e.g. long text cards) scroll normally when not zooming
      const target = e.target as HTMLElement | null;
      const scrollable = target?.closest('textarea, [data-canvas-scroll="true"]') as HTMLElement | null;
      if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 2) {
        const atTop = scrollable.scrollTop <= 0 && e.deltaY < 0;
        const atBottom =
          scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1 &&
          e.deltaY > 0;
        if (!atTop && !atBottom) return;
      }

      e.preventDefault();
      e.stopPropagation();
      updateCanvas((prev) => ({
        ...prev,
        viewportX: Math.round(prev.viewportX - e.deltaX),
        viewportY: Math.round(prev.viewportY - e.deltaY),
      }));
    };

    let gestureBaseZoom = localCanvasRef.current.zoom;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureBaseZoom = localCanvasRef.current.zoom;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const ge = e as Event & {scale?: number; clientX?: number; clientY?: number};
      if (typeof ge.scale === 'number' && Number.isFinite(ge.scale)) {
        const rect = el.getBoundingClientRect();
        const sx = typeof ge.clientX === 'number' ? ge.clientX - rect.left : rect.width / 2;
        const sy = typeof ge.clientY === 'number' ? ge.clientY - rect.top : rect.height / 2;
        zoomAtPoint(gestureBaseZoom * ge.scale, sx, sy);
      }
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', onNativeWheel, {passive: false});
    el.addEventListener('gesturestart', onGestureStart, {passive: false});
    el.addEventListener('gesturechange', onGestureChange, {passive: false});
    el.addEventListener('gestureend', onGestureEnd, {passive: false});

    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
    };
  }, [updateCanvas, zoomAtPoint]);

  const handleItemDragStart = useCallback(
    (e: React.PointerEvent, item: CanvasBoardItem) => {
      if (tool === 'pen' || tool === 'lasso' || tool === 'eraser' || spacePressed) {
        return; // Let stage handle drawing / lasso / space-pan seamlessly
      }
      e.stopPropagation();

      if (tool === 'arrow') {
        if (item.kind === 'frame') return;
        if (!arrowStartItemId) {
          setArrowStartItemId(item.id);
        } else if (arrowStartItemId !== item.id) {
          const from = localCanvasRef.current.items.find((i) => i.id === arrowStartItemId);
          const arrow: CanvasArrow = {
            id: makeCanvasId('arr'),
            fromItemId: arrowStartItemId,
            toItemId: item.id,
            x1: (from?.x ?? 0) + (from?.w ?? 0) / 2,
            y1: (from?.y ?? 0) + (from?.h ?? 0) / 2,
            x2: item.x + item.w / 2,
            y2: item.y + item.h / 2,
            color: activeTheme.accentHex || '#D93025',
          };
          updateCanvas((prev) => ({...prev, arrows: [...prev.arrows, arrow]}));
          setArrowStartItemId(null);
          setTool('select');
        } else {
          setArrowStartItemId(null);
        }
        return;
      }

      const isAlreadyMulti = selectedItemIds.includes(item.id) && (selectedItemIds.length > 1 || selectedStrokeIds.length > 0);
      const dragItemIds = isAlreadyMulti ? selectedItemIds : [item.id];
      const dragStrokeIds = isAlreadyMulti ? selectedStrokeIds : [];

      if (!isAlreadyMulti) {
        setSelectedItemIds([item.id]);
        setSelectedStrokeIds([]);
      }

      const startX = e.clientX;
      const startY = e.clientY;
      const zoom = localCanvasRef.current.zoom;
      const gStep = localCanvasRef.current.gridSpacing ?? 24;
      const gSnap = Boolean(localCanvasRef.current.snapToGrid);
      const origItems = new Map(
        localCanvasRef.current.items
          .filter((it) => dragItemIds.includes(it.id))
          .map((it) => [it.id, {x: it.x, y: it.y}])
      );
      const origStrokes = new Map(
        localCanvasRef.current.strokes
          .filter((st) => dragStrokeIds.includes(st.id))
          .map((st) => [st.id, st.points.map((p) => ({...p}))])
      );

      const onMove = (ev: PointerEvent) => {
        const dx = (ev.clientX - startX) / zoom;
        const dy = (ev.clientY - startY) / zoom;
        updateCanvas((prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            const orig = origItems.get(it.id);
            if (!orig) return it;
            return {
              ...it,
              x: snapValueToGrid(orig.x + dx, gStep, gSnap),
              y: snapValueToGrid(orig.y + dy, gStep, gSnap),
            };
          }),
          strokes: prev.strokes.map((st) => {
            const origPts = origStrokes.get(st.id);
            if (!origPts) return st;
            return {
              ...st,
              points: origPts.map((p) => ({x: p.x + dx, y: p.y + dy})),
            };
          }),
        }));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [
      activeTheme.accentHex,
      arrowStartItemId,
      selectedItemIds,
      selectedStrokeIds,
      spacePressed,
      tool,
      updateCanvas,
    ]
  );

  const handleItemResizeStart = useCallback(
    (e: React.PointerEvent, item: CanvasBoardItem) => {
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origW = item.w;
      const origH = item.h;
      const zoom = localCanvasRef.current.zoom;
      const gStep = localCanvasRef.current.gridSpacing ?? 24;
      const gSnap = Boolean(localCanvasRef.current.snapToGrid);
      const onMove = (ev: PointerEvent) => {
        const nw = Math.max(120, snapValueToGrid(origW + (ev.clientX - startX) / zoom, gStep, gSnap));
        const nh = Math.max(76, snapValueToGrid(origH + (ev.clientY - startY) / zoom, gStep, gSnap));
        updateCanvas((prev) => ({
          ...prev,
          items: prev.items.map((it) => (it.id === item.id ? {...it, w: nw, h: nh} : it)),
        }));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [updateCanvas]
  );

  const updateItem = useCallback(
    (id: string, patch: Partial<CanvasBoardItem>) => {
      updateCanvas((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === id ? {...it, ...patch} : it)),
      }));
    },
    [updateCanvas]
  );

  const deleteItem = useCallback(
    (id: string) => {
      updateCanvas((prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.id !== id),
        arrows: prev.arrows.filter((a) => a.fromItemId !== id && a.toItemId !== id),
      }));
      setSelectedItemIds((cur) => cur.filter((x) => x !== id));
    },
    [updateCanvas]
  );

  // Batch Lasso Actions: Duplicate / Recolor / Scale / Delete
  const handleDuplicateSelection = useCallback(() => {
    const itemSet = new Set(selectedItemIds);
    const strokeSet = new Set(selectedStrokeIds);
    const newItemIds: string[] = [];
    const newStrokeIds: string[] = [];
    updateCanvas((prev) => {
      const clonedItems = prev.items
        .filter((it) => itemSet.has(it.id))
        .map((it) => {
          const id = makeCanvasId(it.kind);
          newItemIds.push(id);
          return {...it, id, x: it.x + 28, y: it.y + 28};
        });
      const clonedStrokes = prev.strokes
        .filter((st) => strokeSet.has(st.id))
        .map((st) => {
          const id = makeCanvasId('stk');
          newStrokeIds.push(id);
          return {
            ...st,
            id,
            points: st.points.map((p) => ({x: p.x + 28, y: p.y + 28})),
          };
        });
      return {
        ...prev,
        items: [...prev.items, ...clonedItems],
        strokes: [...prev.strokes, ...clonedStrokes],
      };
    });
    setSelectedItemIds(newItemIds);
    setSelectedStrokeIds(newStrokeIds);
  }, [selectedItemIds, selectedStrokeIds, updateCanvas]);

  const handleRecolorSelection = useCallback(
    (color: string) => {
      const itemSet = new Set(selectedItemIds);
      const strokeSet = new Set(selectedStrokeIds);
      updateCanvas((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          itemSet.has(it.id) && it.kind === 'sticky' ? {...it, color} : it
        ),
        strokes: prev.strokes.map((st) =>
          strokeSet.has(st.id) ? {...st, color} : st
        ),
      }));
    },
    [selectedItemIds, selectedStrokeIds, updateCanvas]
  );

  const handleScaleSelection = useCallback(
    (factor: number) => {
      const itemSet = new Set(selectedItemIds);
      updateCanvas((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          itemSet.has(it.id)
            ? {
                ...it,
                w: Math.max(120, Math.round(it.w * factor)),
                h: Math.max(76, Math.round(it.h * factor)),
              }
            : it
        ),
      }));
    },
    [selectedItemIds, updateCanvas]
  );

  const handleDeleteSelection = useCallback(() => {
    const itemSet = new Set(selectedItemIds);
    const strokeSet = new Set(selectedStrokeIds);
    updateCanvas((prev) => ({
      ...prev,
      items: prev.items.filter((it) => !itemSet.has(it.id)),
      arrows: prev.arrows.filter(
        (a) =>
          (!a.fromItemId || !itemSet.has(a.fromItemId)) &&
          (!a.toItemId || !itemSet.has(a.toItemId))
      ),
      strokes: prev.strokes.filter((st) => !strokeSet.has(st.id)),
    }));
    setSelectedItemIds([]);
    setSelectedStrokeIds([]);
  }, [selectedItemIds, selectedStrokeIds, updateCanvas]);

  const handleFitView = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const b = computeInfiniteCanvasBounds(localCanvasRef.current, 48);
    const z = Math.max(
      0.25,
      Math.min(1.5, Math.min(rect.width / b.width, rect.height / b.height))
    );
    updateCanvas((prev) => ({
      ...prev,
      zoom: Number(z.toFixed(2)),
      viewportX: Math.round(-b.minX * z + (rect.width - b.width * z) / 2),
      viewportY: Math.round(-b.minY * z + (rect.height - b.height * z) / 2),
    }));
    setZoomMenuOpen(false);
  }, [updateCanvas]);

  const handleExportPdf = useCallback(
    async (mode: 'region' | 'tiled' | 'frames') => {
      flushSave();
      setExporting(mode);
      try {
        const current = localCanvasRef.current;
        const bytes = await exportInfiniteCanvasToPdf({
          title: title || 'Infinite Canvas',
          state: current,
          mode,
        });
        const blob = new Blob([bytes as unknown as BlobPart], {type: 'application/pdf'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(title || 'canvas').replace(/[^a-z0-9-_]+/gi, '_')}_${mode}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        const frameCount = current.items.filter((i) => i.kind === 'frame').length;
        onNotify?.(
          mode === 'frames'
            ? frameCount > 0
              ? `Exported ${frameCount} canvas frame${frameCount === 1 ? '' : 's'} as multi-page PDF.`
              : 'No frames found — exported full canvas as PDF.'
            : mode === 'region'
              ? 'Exported Infinite Canvas region PDF.'
              : 'Exported Infinite Canvas tiled multi-page PDF.'
        );
      } finally {
        setExporting(null);
      }
    },
    [flushSave, onNotify, title]
  );

  // Viewport Culling (only render objects intersecting visible screen + zoom-scaled buffer)
  const visibleBounds = useMemo(() => {
    const buffer = 220 / Math.max(0.25, Math.min(canvas.zoom, 1));
    const minX = -canvas.viewportX / canvas.zoom - buffer;
    const minY = -canvas.viewportY / canvas.zoom - buffer;
    const maxX = (stageSize.w - canvas.viewportX) / canvas.zoom + buffer;
    const maxY = (stageSize.h - canvas.viewportY) / canvas.zoom + buffer;
    return {minX, minY, maxX, maxY};
  }, [canvas.viewportX, canvas.viewportY, canvas.zoom, stageSize.h, stageSize.w]);

  const visibleItems = useMemo(() => {
    const frames: CanvasBoardItem[] = [];
    const regular: CanvasBoardItem[] = [];
    for (const it of canvas.items) {
      if (
        it.x + it.w < visibleBounds.minX ||
        it.x > visibleBounds.maxX ||
        it.y + it.h < visibleBounds.minY ||
        it.y > visibleBounds.maxY
      ) {
        continue;
      }
      if (it.kind === 'frame') frames.push(it);
      else regular.push(it);
    }
    return [...frames, ...regular];
  }, [canvas.items, visibleBounds]);

  // Bounding-box overlap culling so long strokes never vanish at high zoom (e.g. 1000%)
  // when their individual vertices straddle the viewport edges.
  const visibleStrokes = useMemo(() => {
    const all = draftStroke ? [...canvas.strokes, draftStroke] : canvas.strokes;
    return all.filter((st) => {
      if (st.points.length < 2) return false;
      let sMinX = Infinity;
      let sMinY = Infinity;
      let sMaxX = -Infinity;
      let sMaxY = -Infinity;
      for (const p of st.points) {
        if (p.x < sMinX) sMinX = p.x;
        if (p.y < sMinY) sMinY = p.y;
        if (p.x > sMaxX) sMaxX = p.x;
        if (p.y > sMaxY) sMaxY = p.y;
      }
      const pad = Math.max(4, st.width);
      return !(
        sMaxX + pad < visibleBounds.minX ||
        sMinX - pad > visibleBounds.maxX ||
        sMaxY + pad < visibleBounds.minY ||
        sMinY - pad > visibleBounds.maxY
      );
    });
  }, [canvas.strokes, draftStroke, visibleBounds]);

  const visibleArrows = useMemo(() => {
    return canvas.arrows.filter((arr) => {
      const {x1, y1, x2, y2} = resolveCanvasArrowEndpoints(arr, canvas.items);
      return !(
        Math.max(x1, x2) < visibleBounds.minX ||
        Math.min(x1, x2) > visibleBounds.maxX ||
        Math.max(y1, y2) < visibleBounds.minY ||
        Math.min(y1, y2) > visibleBounds.maxY
      );
    });
  }, [canvas.arrows, canvas.items, visibleBounds]);

  const frameCount = useMemo(
    () => canvas.items.filter((i) => i.kind === 'frame').length,
    [canvas.items]
  );

  // Minimap metrics
  const minimapBounds = useMemo(() => computeInfiniteCanvasBounds(canvas, 60), [canvas]);
  const minimapW = 148;
  const minimapH = 98;
  const minimapScale = Math.min(
    minimapW / Math.max(200, minimapBounds.width),
    minimapH / Math.max(200, minimapBounds.height)
  );

  const handleMinimapClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const wx = minimapBounds.minX + mx / minimapScale;
      const wy = minimapBounds.minY + my / minimapScale;
      updateCanvas((prev) => ({
        ...prev,
        viewportX: Math.round(stageSize.w / 2 - wx * prev.zoom),
        viewportY: Math.round(stageSize.h / 2 - wy * prev.zoom),
      }));
    },
    [minimapBounds.minX, minimapBounds.minY, minimapScale, stageSize.h, stageSize.w, updateCanvas]
  );

  const editingDiagramItem = useMemo(
    () => canvas.items.find((i) => i.id === editingDiagramItemId) ?? null,
    [canvas.items, editingDiagramItemId]
  );

  const scaledStep = Math.max(10, gridSpacing * canvas.zoom);
  const patternLineColor = hexToRgba(activeTheme.lineHex, gridOpacity);

  const containerClass = fullPageMode
    ? 'flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-[#111723]'
    : expanded
      ? 'fixed inset-x-3 top-14 bottom-12 z-40 flex flex-col overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-2xl dark:border-[#2C3548] dark:bg-[#111723]'
      : 'flex h-[500px] flex-col overflow-hidden rounded-lg border border-[#DCE1EA] bg-white dark:border-[#2C3548] dark:bg-[#111723]';

  const hasSelection = selectedItemIds.length > 0 || selectedStrokeIds.length > 0;

  if (isFeatureLocked('exam-os')) {
    return (
      <div className={containerClass} data-infinite-canvas="true">
        <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
          <ProFeatureGateCard featureKey="exam-os" />
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass} data-infinite-canvas="true">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleImageFileChange}
      />

      {/* Primary Top Toolbar: spacious when fullscreen/expanded, compact 2-row scrollable when docked inside the side panel */}
      {(() => {
        const isCompactPanel = !fullPageMode && !expanded;
        return (
          <div className="border-b border-[#E5E9F0] bg-[#F8FAFC] text-[11px] dark:border-[#252D3D] dark:bg-[#161D2B] shrink-0">
            {/* Row 1: Mode tools + Zoom + Expand */}
            <div className={`flex items-center justify-between gap-1.5 px-2 py-1 ${isCompactPanel ? 'overflow-x-auto no-scrollbar' : 'flex-wrap'}`}>
              <div className="flex items-center gap-0.5 shrink-0">
                {[
                  {id: 'select' as const, icon: MousePointer2, label: 'Select'},
                  {id: 'lasso' as const, icon: Lasso, label: 'Lasso'},
                  {id: 'pan' as const, icon: Hand, label: 'Pan'},
                  {id: 'pen' as const, icon: PenTool, label: 'Stylus'},
                  {id: 'eraser' as const, icon: Eraser, label: 'Erase'},
                  {id: 'arrow' as const, icon: ArrowRight, label: 'Arrow'},
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-canvas-tool={t.id}
                      onClick={() => {
                        if (t.id === 'pen' && tool === 'pen') {
                          setPenPopoverOpen((v) => !v);
                        } else {
                          setPenPopoverOpen(false);
                          setTool(t.id);
                        }
                        setArrowStartItemId(null);
                      }}
                      title={t.label}
                      aria-label={t.label}
                      className={`h-7 flex items-center gap-1 rounded px-2 font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                        tool === t.id
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-[#334155] hover:bg-[#E2E8F0] dark:text-[#CBD5E1] dark:hover:bg-[#232C3F]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      {(!isCompactPanel || tool === t.id) && (
                        <span>{t.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <div className="flex items-center rounded border border-[#DCE1EA] bg-white dark:border-[#2C3548] dark:bg-[#1E2534] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const step = canvas.zoom > 6 ? 1 : canvas.zoom > 2.5 ? 0.5 : 0.15;
                      zoomAtPoint(canvas.zoom - step);
                    }}
                    className="rounded-l p-1 hover:bg-[#E2E8F0] cursor-pointer dark:hover:bg-[#232C3F]"
                    title="Zoom out"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setZoomMenuOpen((v) => !v)}
                      className="px-1.5 py-0.5 font-mono text-[10px] hover:bg-[#E2E8F0] cursor-pointer dark:hover:bg-[#232C3F] whitespace-nowrap"
                      title="Zoom presets"
                    >
                      {Math.round(canvas.zoom * 100)}%
                    </button>
                    {zoomMenuOpen && (
                      <div className="absolute right-0 top-full z-40 mt-1 w-28 rounded-lg border border-[#CBD5E1] bg-white p-1 shadow-xl dark:border-[#334155] dark:bg-[#161D2B]">
                        {ZOOM_PRESETS.map((z) => (
                          <button
                            key={z}
                            type="button"
                            onClick={() => {
                              zoomAtPoint(z);
                              setZoomMenuOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded px-2 py-1 text-[11px] hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                          >
                            <span>{Math.round(z * 100)}%</span>
                            {Math.abs(canvas.zoom - z) < 0.03 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                            )}
                          </button>
                        ))}
                        <div className="my-0.5 border-t border-slate-200 dark:border-slate-700" />
                        <button
                          type="button"
                          onClick={handleFitView}
                          className="w-full rounded px-2 py-1 text-left text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer dark:text-emerald-300 dark:hover:bg-emerald-900/20"
                        >
                          Fit Content
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const step = canvas.zoom >= 6 ? 1 : canvas.zoom >= 2.5 ? 0.5 : 0.15;
                      zoomAtPoint(canvas.zoom + step);
                    }}
                    className="rounded-r p-1 hover:bg-[#E2E8F0] cursor-pointer dark:hover:bg-[#232C3F]"
                    title="Zoom in"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>

                {!fullPageMode && (
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-[#E2E8F0] cursor-pointer dark:hover:bg-[#232C3F] shrink-0"
                    title={expanded ? 'Exit full canvas' : 'Expand canvas'}
                  >
                    {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Insert items, Frame, Grid, Map & Exports — single slim scrollable strip */}
            <div className={`flex items-center gap-1 border-t border-[#E5E9F0]/70 dark:border-[#252D3D]/70 px-2 py-1 ${isCompactPanel ? 'overflow-x-auto no-scrollbar' : 'flex-wrap'}`}>
              <button
                type="button"
                onClick={() => addItem('text')}
                title="Add Text Box"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <Type className="h-3 w-3 shrink-0" />
                <span>Text</span>
              </button>
              <button
                type="button"
                onClick={() => addItem('sticky')}
                title="Add Sticky Note"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#FEF9C3] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <StickyNote className="h-3 w-3 text-[#CA8A04] shrink-0" />
                <span>Sticky</span>
              </button>
              <button
                type="button"
                onClick={() => triggerImageUpload('image')}
                title="Add Image (or press Ctrl+V)"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <ImageIcon className="h-3 w-3 shrink-0" />
                <span>Img</span>
              </button>
              <button
                type="button"
                onClick={() => triggerImageUpload('snip')}
                title="Place PDF Snip image"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#EFF6FF] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <Scissors className="h-3 w-3 text-[#2563EB] shrink-0" />
                <span>Snip</span>
              </button>
              <button
                type="button"
                onClick={() => addItem('table')}
                title="Place Formula Table"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <Table2 className="h-3 w-3 shrink-0" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => addItem('chart')}
                title="Place Chart"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <BarChart3 className="h-3 w-3 shrink-0" />
                <span>Chart</span>
              </button>
              <button
                type="button"
                onClick={() => addItem('code')}
                title="Place Code Block"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <Code2 className="h-3 w-3 shrink-0" />
                <span>Code</span>
              </button>
              <button
                type="button"
                onClick={() => addItem('diagram')}
                title="Place Vector Diagram"
                className="h-6 flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 text-[#334155] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
              >
                <GitBranch className="h-3 w-3 text-[#D93025] shrink-0" />
                <span>Diagram</span>
              </button>
              <button
                type="button"
                onClick={() => setVaultModalOpen(true)}
                title="Open Study Asset Vault (50+ offline STEM & study diagrams)"
                className="h-6 flex items-center gap-1 rounded border border-[#0F766E]/40 bg-[#F0FDFA] px-1.5 font-medium text-[#0F766E] hover:bg-[#CCFBF1] cursor-pointer whitespace-nowrap shrink-0 dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300"
              >
                <Layers className="h-3 w-3 shrink-0" />
                <span>{isCompactPanel ? 'Vault' : 'Study Vault'}</span>
              </button>
              <button
                type="button"
                onClick={() => setRealLookOpen((v) => !v)}
                title="Real Notebook Appearance (binding, paper grain, ink blend, Mildliner swatches)"
                className={`h-6 flex items-center gap-1 rounded border px-1.5 font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                  realLookOpen
                    ? 'border-[#141B29] bg-[#141B29] text-white dark:border-slate-100 dark:bg-slate-100 dark:text-[#141B29]'
                    : 'border-[#DCE1EA] bg-white text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]'
                }`}
              >
                <BookOpen className="h-3 w-3 shrink-0" />
                <span>{isCompactPanel ? 'Look' : 'Real Look'}</span>
              </button>

              {/* Add Export Frame Menu */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  data-canvas-add-frame="true"
                  onClick={() => setFrameMenuOpen((v) => !v)}
                  title="Add PDF Export Frame"
                  className="h-6 flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 font-medium text-emerald-700 hover:bg-emerald-500/20 cursor-pointer whitespace-nowrap dark:text-emerald-300"
                >
                  <Frame className="h-3 w-3 shrink-0" />
                  <span>Frame</span>
                  {frameCount > 0 && (
                    <span className="rounded bg-emerald-600 px-1 text-[9px] text-white">
                      {frameCount}
                    </span>
                  )}
                </button>
                {frameMenuOpen && (
                  <div className="absolute right-0 top-full z-40 mt-1 w-40 rounded-lg border border-[#CBD5E1] bg-white p-1 shadow-xl dark:border-[#334155] dark:bg-[#161D2B]">
                    <button
                      type="button"
                      onClick={() => {
                        addItem('frame', {frameOrientation: 'portrait'});
                        setFrameMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                    >
                      <span>A4 Portrait Frame</span>
                      <span className="h-3.5 w-2.5 rounded-[1px] border border-emerald-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addItem('frame', {frameOrientation: 'landscape'});
                        setFrameMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                    >
                      <span>A4 Landscape Frame</span>
                      <span className="h-2.5 w-3.5 rounded-[1px] border border-emerald-600" />
                    </button>
                  </div>
                )}
              </div>

              <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#2C3548] shrink-0 mx-0.5" />

              <button
                type="button"
                data-canvas-customize-toggle="true"
                onClick={() => setCustomizeOpen((v) => !v)}
                title="Canvas background, grid & theme settings"
                className={`h-6 flex items-center gap-1 rounded px-1.5 font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                  customizeOpen
                    ? 'bg-emerald-600 text-white'
                    : 'border border-[#DCE1EA] bg-white text-[#334155] hover:bg-slate-100 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3 shrink-0" />
                <span>Grid</span>
              </button>

              <button
                type="button"
                data-canvas-minimap-toggle="true"
                onClick={() =>
                  updateCanvas((p) => ({...p, showMinimap: !p.showMinimap}))
                }
                title="Toggle minimap"
                className={`h-6 w-6 inline-flex items-center justify-center rounded cursor-pointer shrink-0 ${
                  showMinimap
                    ? 'bg-emerald-600 text-white'
                    : 'text-[#334155] hover:bg-[#E2E8F0] dark:text-[#CBD5E1] dark:hover:bg-[#232C3F]'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
              </button>

              {frameCount > 0 && (
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExportPdf('frames')}
                  className="h-6 flex items-center gap-1 rounded bg-emerald-600 px-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  title="Export each labeled Frame as an A4 PDF page"
                >
                  <Download className="h-3 w-3 shrink-0" />
                  <span>Frames ({frameCount})</span>
                </button>
              )}
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExportPdf('region')}
                className="h-6 flex items-center gap-1 rounded bg-[#141B29] px-2 font-medium text-white hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 dark:bg-[#EDF1F7] dark:text-[#141B29]"
                title="Export single-page Region PDF"
              >
                <Download className="h-3 w-3 shrink-0" />
                <span>{isCompactPanel ? 'Region' : 'Region PDF'}</span>
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExportPdf('tiled')}
                className="h-6 flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 font-medium text-[#141B29] hover:bg-[#F1F5F9] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#EDF1F7]"
                title="Export multi-page Tiled A4 PDF"
              >
                <Download className="h-3 w-3 shrink-0" />
                <span>{isCompactPanel ? 'Tiled' : 'Tiled PDF'}</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Live Canvas Customization Strip (Background, Grid Spacing, Opacity, Paper Theme, Snap) */}
      {customizeOpen && (
        <div
          data-canvas-customize-bar="true"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#E5E9F0] bg-white px-3 py-2 text-[11px] dark:border-[#252D3D] dark:bg-[#121824]"
        >
          <div className="flex items-center gap-1">
            <span className="font-semibold text-slate-500 dark:text-slate-400">Bg:</span>
            {BG_OPTIONS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                data-canvas-bg={bg.id}
                onClick={() => updateCanvas((p) => ({...p, background: bg.id}))}
                className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                  bgStyle === bg.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {bg.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              Spacing {gridSpacing}px
            </span>
            <input
              type="range"
              min={12}
              max={64}
              step={2}
              value={gridSpacing}
              onChange={(e) =>
                updateCanvas((p) => ({...p, gridSpacing: Number(e.target.value)}))
              }
              className="w-20 accent-emerald-600"
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              Opacity {Math.round(gridOpacity * 100)}%
            </span>
            <input
              type="range"
              min={0.05}
              max={0.9}
              step={0.05}
              value={gridOpacity}
              onChange={(e) =>
                updateCanvas((p) => ({...p, gridOpacity: Number(e.target.value)}))
              }
              className="w-20 accent-emerald-600"
            />
          </label>

          <div className="flex items-center gap-1">
            <span className="font-semibold text-slate-500 dark:text-slate-400">Theme:</span>
            {PAPER_THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                title={th.label}
                data-canvas-theme={th.id}
                onClick={() => updateCanvas((p) => ({...p, paperTheme: th.id}))}
                style={{backgroundColor: th.bgHex}}
                className={`h-5 w-5 rounded-full border cursor-pointer ${
                  activeTheme.id === th.id
                    ? 'scale-110 border-emerald-600 ring-2 ring-emerald-500/40'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              />
            ))}
          </div>

          <label className="flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer dark:text-slate-200">
            <input
              type="checkbox"
              checked={snapToGrid}
              onChange={(e) => updateCanvas((p) => ({...p, snapToGrid: e.target.checked}))}
              className="accent-emerald-600"
            />
            <Grid3X3 className="h-3.5 w-3.5" />
            <span>Snap</span>
          </label>
        </div>
      )}

      {/* Real Notebook Mode Appearance Strip */}
      {realLookOpen && (
        <div
          data-canvas-real-look="true"
          className="border-b border-[#E5E9F0] bg-white px-3 py-2.5 dark:border-[#252D3D] dark:bg-[#121824]"
        >
          <RealNotebookAppearancePanel
            compact
            showTypographyPairing={false}
            values={{
              bindingStyle: canvas.bindingStyle,
              paperThemeId: activeTheme.id,
              paperGrain: canvas.paperGrain,
              paperGrainOpacity: canvas.paperGrainOpacity,
              inkBlendMode: canvas.inkBlendMode,
              highlighterColor: canvas.highlighterColor,
              headerFontFamily: canvas.headerFontFamily,
              bodyFontFamily: canvas.bodyFontFamily,
            }}
            onChange={(patch) =>
              updateCanvas((p) => ({
                ...p,
                ...(patch.bindingStyle !== undefined ? {bindingStyle: patch.bindingStyle} : {}),
                ...(patch.paperThemeId !== undefined ? {paperTheme: patch.paperThemeId} : {}),
                ...(patch.paperGrain !== undefined ? {paperGrain: patch.paperGrain} : {}),
                ...(patch.paperGrainOpacity !== undefined ? {paperGrainOpacity: patch.paperGrainOpacity} : {}),
                ...(patch.inkBlendMode !== undefined ? {inkBlendMode: patch.inkBlendMode} : {}),
                ...(patch.highlighterColor !== undefined ? {highlighterColor: patch.highlighterColor} : {}),
                ...(patch.headerFontFamily !== undefined ? {headerFontFamily: patch.headerFontFamily} : {}),
                ...(patch.bodyFontFamily !== undefined ? {bodyFontFamily: patch.bodyFontFamily} : {}),
              }))
            }
          />
        </div>
      )}

      {/* Pan & Zoom Infinite Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUpOrCancel}
        onPointerCancel={handleStagePointerUpOrCancel}
        className="relative flex-1 overflow-hidden select-none touch-none"
        style={{
          overscrollBehavior: 'none',
          cursor:
            spacePressed || tool === 'pan'
              ? 'grab'
              : tool === 'pen' || tool === 'lasso'
                ? 'crosshair'
                : tool === 'arrow'
                  ? 'cell'
                  : 'default',
          backgroundColor: activeTheme.bgHex,
        }}
      >
        {/* Real Notebook Mode: Procedural Paper Grain + Spiral/Stitched Binding */}
        <NotebookBindingOverlay
          bindingStyle={canvas.bindingStyle}
          paperGrain={canvas.paperGrain}
          paperGrainOpacity={canvas.paperGrainOpacity}
          isDark={isDarkStage}
        />

        {/* Dynamic Vector Background Pattern (Blank / Dots / Square Grid / Isometric / Lined) */}
        {bgStyle !== 'blank' && (
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              {(() => {
                const wrapMod = (val: number, period: number) =>
                  period > 0 ? ((val % period) + period) % period : 0;
                const patX = wrapMod(canvas.viewportX, scaledStep);
                const patY = wrapMod(canvas.viewportY, scaledStep);
                const isoH = scaledStep * 1.732;
                const isoY = wrapMod(canvas.viewportY, isoH);
                return (
                  <>
                    {bgStyle === 'dots' && (
                      <pattern
                        id="ic-bg-dots"
                        width={scaledStep}
                        height={scaledStep}
                        patternUnits="userSpaceOnUse"
                        x={patX}
                        y={patY}
                      >
                        <circle
                          cx={scaledStep / 2}
                          cy={scaledStep / 2}
                          r={Math.max(0.8, Math.min(8, 1.15 * canvas.zoom))}
                          fill={patternLineColor}
                        />
                      </pattern>
                    )}
                    {bgStyle === 'grid' && (
                      <pattern
                        id="ic-bg-grid"
                        width={scaledStep}
                        height={scaledStep}
                        patternUnits="userSpaceOnUse"
                        x={patX}
                        y={patY}
                      >
                        <path
                          d={`M ${scaledStep} 0 L 0 0 0 ${scaledStep}`}
                          fill="none"
                          stroke={patternLineColor}
                          strokeWidth={0.85}
                        />
                      </pattern>
                    )}
                    {bgStyle === 'lined' && (
                      <pattern
                        id="ic-bg-lined"
                        width={scaledStep}
                        height={scaledStep}
                        patternUnits="userSpaceOnUse"
                        x={patX}
                        y={patY}
                      >
                        <line
                          x1={0}
                          y1={scaledStep - 0.5}
                          x2={scaledStep}
                          y2={scaledStep - 0.5}
                          stroke={patternLineColor}
                          strokeWidth={0.9}
                        />
                      </pattern>
                    )}
                    {bgStyle === 'isometric' && (
                      <pattern
                        id="ic-bg-iso"
                        width={scaledStep}
                        height={isoH}
                        patternUnits="userSpaceOnUse"
                        x={patX}
                        y={isoY}
                      >
                        <path
                          d={`M 0 0 L ${scaledStep} ${isoH} M ${scaledStep} 0 L 0 ${isoH} M 0 ${scaledStep * 0.866} L ${scaledStep} ${scaledStep * 0.866}`}
                          fill="none"
                          stroke={patternLineColor}
                          strokeWidth={0.7}
                        />
                      </pattern>
                    )}
                  </>
                );
              })()}
            </defs>
            <rect
              width="100%"
              height="100%"
              fill={
                bgStyle === 'dots'
                  ? 'url(#ic-bg-dots)'
                  : bgStyle === 'grid'
                    ? 'url(#ic-bg-grid)'
                    : bgStyle === 'lined'
                      ? 'url(#ic-bg-lined)'
                      : 'url(#ic-bg-iso)'
              }
            />
          </svg>
        )}

        {/* Contextual Hint Pill */}
        {tool === 'arrow' && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white shadow">
            {arrowStartItemId
              ? 'Click destination card to complete arrow'
              : 'Click source card to start connector arrow'}
          </div>
        )}
        {tool === 'lasso' && !hasSelection && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white shadow">
            Draw a loop around items or ink strokes to multi-select
          </div>
        )}

        {/* Floating Selection Action Bar (Lasso / Multi-Select) */}
        {hasSelection && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur dark:border-slate-700 dark:bg-[#161D2B]/95 ff-popover-enter"
          >
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {selectedItemIds.length + selectedStrokeIds.length} selected
            </span>
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              onClick={handleDuplicateSelection}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
              title="Duplicate selection"
            >
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </button>
            {selectedItemIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleScaleSelection(0.88)}
                  className="rounded px-1.5 py-0.5 font-mono hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                  title="Shrink selected items"
                >
                  −Size
                </button>
                <button
                  type="button"
                  onClick={() => handleScaleSelection(1.14)}
                  className="rounded px-1.5 py-0.5 font-mono hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                  title="Grow selected items"
                >
                  +Size
                </button>
              </>
            )}
            <div className="flex items-center gap-1">
              {STICKY_COLORS.slice(0, 5).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleRecolorSelection(c)}
                  style={{backgroundColor: c}}
                  className="h-4 w-4 rounded-full border border-slate-300 cursor-pointer"
                  title="Recolor selection"
                />
              ))}
            </div>
            <button
              type="button"
              onClick={handleDeleteSelection}
              className="flex items-center gap-1 rounded bg-red-600/12 px-1.5 py-0.5 font-semibold text-red-600 hover:bg-red-600/20 cursor-pointer dark:text-red-400"
            >
              <Trash2 className="h-3 w-3" />
              <span>Delete</span>
            </button>
          </div>
        )}

        {/* Compact Pen Customization Panel (tap active Stylus button again to toggle) */}
        {tool === 'pen' && penPopoverOpen && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            data-canvas-stylus-bar="true"
            className="absolute top-3 left-3 z-30 w-[300px] max-w-[calc(100%-24px)] space-y-2.5 rounded-xl border border-slate-200 bg-white/98 p-3 text-xs text-[#141B29] shadow-2xl backdrop-blur dark:border-slate-700 dark:bg-[#161D2B]/98 dark:text-slate-100 ff-popover-enter"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-semibold">Pen settings</span>
              <button
                type="button"
                onClick={() => setPenPopoverOpen(false)}
                className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                aria-label="Close pen settings"
              >
                Done
              </button>
            </div>

            {/* Style: Pen / Pencil */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] dark:bg-black/35">
              {(['pen', 'pencil'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPenStyle(st)}
                  aria-pressed={penStyle === st}
                  className={`flex-1 h-7 rounded-md font-medium capitalize cursor-pointer ${
                    penStyle === st
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Colour */}
            <div className="flex flex-wrap items-center gap-1.5">
              {penSwatches.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPenColor(c)}
                  aria-label={`Pen color ${c}`}
                  style={{backgroundColor: c}}
                  className={`h-6 w-6 rounded-full border cursor-pointer ${
                    penColor === c
                      ? 'scale-110 ring-2 ring-[#3B82F6] ring-offset-1 dark:ring-offset-[#161D2B]'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                />
              ))}
            </div>

            {/* Thickness */}
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">Thickness</span>
                <span className="font-mono tabular-nums">{penWidth.toFixed(1)}px</span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={penWidth}
                onChange={(e) => setPenWidth(Number(e.target.value))}
                className="w-full accent-[#3B82F6] cursor-pointer"
              />
            </label>

            {/* Shape straightening */}
            <button
              type="button"
              onClick={() => setShapeStraighten((v) => !v)}
              aria-pressed={shapeStraighten}
              className={`w-full h-8 px-2.5 rounded-lg inline-flex items-center justify-between text-[11px] font-medium border cursor-pointer ${
                shapeStraighten
                  ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Shapes className="w-3.5 h-3.5" />
                <span>Shape straightening</span>
              </span>
              <span className="text-[10px] font-semibold">{shapeStraighten ? 'On' : 'Off'}</span>
            </button>

            {/* Pen only / Touch draws */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] dark:bg-black/35">
              <button
                type="button"
                onClick={() => updateCanvas((p) => ({...p, palmRejection: true}))}
                aria-pressed={palmRejection}
                className={`flex-1 h-7 rounded-md inline-flex items-center justify-center gap-1 font-medium cursor-pointer ${
                  palmRejection
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                <Hand className="w-3 h-3" />
                <span>Pen only</span>
              </button>
              <button
                type="button"
                onClick={() => updateCanvas((p) => ({...p, palmRejection: false}))}
                aria-pressed={!palmRejection}
                className={`flex-1 h-7 rounded-md font-medium cursor-pointer ${
                  !palmRejection
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                Touch draws
              </button>
            </div>

            {/* Existing smoothing selector preserved */}
            <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/80 dark:border-slate-700">
              <span className="text-[10.5px] font-medium text-slate-500">Smoothing</span>
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {SMOOTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateCanvas((p) => ({...p, smoothing: opt.id}))}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                      smoothing === opt.id
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {canvas.items.length === 0 && canvas.strokes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
            <p
              style={{color: activeTheme.textHex}}
              className="text-sm font-semibold opacity-80"
            >
              Infinite Canvas Workspace
            </p>
            <p
              style={{color: activeTheme.textHex}}
              className="mt-1 max-w-md text-xs opacity-55"
            >
              Add text boxes, sticky notes, pasted screenshots (Ctrl+V), diagrams, tables, or draw with stylus. Drop A4 Export Frames anywhere to export multi-page PDFs.
            </p>
            <p
              style={{color: activeTheme.textHex}}
              className="mt-2 text-[10px] font-medium opacity-45"
            >
              Laptop: Wheel to pan · Ctrl+Wheel zoom · Space+Drag pan · Tablet: Two-finger pan &amp; pinch zoom
            </p>
          </div>
        )}

        {/* World Transform Layer */}
        <div
          style={{
            transform: `translate(${canvas.viewportX}px, ${canvas.viewportY}px) scale(${canvas.zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute inset-0"
        >
          {/* SVG Layer for Arrows, Culled Ink Strokes & Active Lasso Loop */}
          <svg
            className="pointer-events-none overflow-visible"
            width={1}
            height={1}
            style={{position: 'absolute', left: 0, top: 0, zIndex: 20}}
          >
            <defs>
              <marker
                id="ic-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill={activeTheme.accentHex || '#D93025'} />
              </marker>
            </defs>

            {visibleArrows.map((arr) => {
              const {x1, y1, x2, y2} = resolveCanvasArrowEndpoints(arr, canvas.items);
              return (
                <g key={arr.id}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={arr.color || activeTheme.accentHex || '#D93025'}
                    strokeWidth={2}
                    markerEnd="url(#ic-arrow)"
                  />
                  {arr.label && (
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 4}
                      fontSize="11"
                      fontWeight="600"
                      fill={arr.color || activeTheme.accentHex || '#D93025'}
                    >
                      {arr.label}
                    </text>
                  )}
                </g>
              );
            })}

            {visibleStrokes.map((st) => {
              const d = st.points
                .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
                .join(' ');
              const isSel = selectedStrokeIds.includes(st.id);
              const haloExtra = 6 / Math.max(0.5, canvas.zoom);
              return (
                <g key={st.id}>
                  {isSel && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#2563EB"
                      strokeOpacity={0.35}
                      strokeWidth={st.width + haloExtra}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      shapeRendering="geometricPrecision"
                    />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={st.color}
                    strokeOpacity={st.opacity ?? 1}
                    strokeWidth={st.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    shapeRendering="geometricPrecision"
                  />
                </g>
              );
            })}

            {lassoPoly && lassoPoly.length >= 2 && (
              <polygon
                points={lassoPoly.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="rgba(37, 99, 235, 0.12)"
                stroke="#2563EB"
                strokeWidth={1.5 / canvas.zoom}
                strokeDasharray="6 4"
              />
            )}
          </svg>

          {/* Culled Draggable Canvas Items & Export Frames */}
          {visibleItems.map((item) => {
            const isSel = selectedItemIds.includes(item.id);
            const isConn = item.id === arrowStartItemId;

            if (item.kind === 'frame') {
              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => handleItemDragStart(e, item)}
                  style={{
                    position: 'absolute',
                    left: item.x,
                    top: item.y,
                    width: item.w,
                    height: item.h,
                    zIndex: 1,
                  }}
                  className={`rounded-lg border-2 border-dashed ${
                    isSel
                      ? 'border-emerald-600 bg-emerald-500/[0.04]'
                      : 'border-emerald-600/55 bg-emerald-500/[0.02]'
                  }`}
                >
                  <div className="flex -translate-y-7 items-center justify-between gap-1 px-0.5">
                    <div className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                      <Frame className="h-3 w-3" />
                      <input
                        type="text"
                        value={item.title ?? 'Frame'}
                        onPointerDown={(e) => e.stopPropagation()}
                        onChange={(e) => updateItem(item.id, {title: e.target.value})}
                        className="w-24 bg-transparent text-[10px] font-semibold text-white focus:outline-none"
                      />
                      <span className="opacity-75">
                        {item.frameOrientation === 'landscape' ? 'A4-L' : 'A4-P'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => deleteItem(item.id)}
                      className="rounded bg-white/90 dark:bg-slate-800/90 p-0.5 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 shadow-xs cursor-pointer"
                      title="Delete frame"
                      aria-label="Delete frame"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <div
                    onPointerDown={(e) => handleItemResizeStart(e, item)}
                    className="absolute right-0 bottom-0 h-4 w-4 cursor-nwse-resize"
                    title="Resize export frame"
                  >
                    <svg viewBox="0 0 12 12" className="h-full w-full text-emerald-600">
                      <path d="M 4 11 L 11 4 M 8 11 L 11 8" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                  </div>
                </div>
              );
            }

            const chartDataUri =
              item.kind === 'chart' && item.chartData
                ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
                    renderChartToSvg(item.chartData, Math.max(220, item.w - 12), Math.max(120, item.h - 32), isDarkStage)
                  )}`
                : null;
            const diagramDataUri =
              item.kind === 'diagram' && item.diagramData
                ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
                    renderDiagramToSvg(item.diagramData, Math.max(240, item.w - 12), Math.max(130, item.h - 34), isDarkStage)
                  )}`
                : null;

            return (
              <div
                key={item.id}
                onPointerDown={(e) => handleItemDragStart(e, item)}
                style={{
                  position: 'absolute',
                  left: item.x,
                  top: item.y,
                  width: item.w,
                  height: item.h,
                  zIndex: item.zIndex ?? 10,
                  backgroundColor:
                    item.kind === 'sticky'
                      ? item.color || '#FEF08A'
                      : (item.kind === 'diagram' || item.kind === 'vault-asset') &&
                          canvas.inkBlendMode !== false
                        ? 'transparent'
                        : isDarkStage
                          ? '#1A2232'
                          : '#FFFFFF',
                  color: item.kind === 'sticky' ? '#141B29' : isDarkStage ? '#F1F5F9' : '#141B29',
                }}
                className={`flex flex-col overflow-hidden rounded-lg border shadow-sm ${
                  isConn
                    ? 'border-[#D93025] ring-2 ring-[#D93025]/40'
                    : isSel
                      ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                      : 'border-[#CBD5E1] dark:border-[#334155]'
                }`}
              >
                <div className="flex cursor-grab items-center justify-between gap-1 border-b border-black/10 px-2 py-1 text-[10px] font-semibold">
                  <input
                    type="text"
                    value={item.title ?? item.codeFilename ?? item.kind}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      updateItem(
                        item.id,
                        item.kind === 'code'
                          ? {codeFilename: e.target.value}
                          : {title: e.target.value}
                      )
                    }
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-semibold focus:outline-none"
                  />
                  {item.pageNumber && onJumpToPage && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onJumpToPage(item.pageNumber!)}
                      className="rounded bg-[#2563EB]/15 px-1 text-[9px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      p.{item.pageNumber}
                    </button>
                  )}
                  {item.kind === 'diagram' && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => setEditingDiagramItemId(item.id)}
                      className="rounded bg-[#D93025]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#D93025] cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => deleteItem(item.id)}
                    className="rounded p-0.5 text-[#64748B] hover:text-[#D93025] cursor-pointer"
                    title="Delete item"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-auto p-1.5">
                  {item.kind === 'sticky' || item.kind === 'text' ? (
                    <textarea
                      value={item.text ?? ''}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateItem(item.id, {text: e.target.value})}
                      placeholder="Write note…"
                      style={item.fontSize ? {fontSize: item.fontSize} : undefined}
                      className="h-full w-full resize-none bg-transparent text-xs focus:outline-none"
                    />
                  ) : item.kind === 'code' ? (
                    <textarea
                      value={item.text ?? ''}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateItem(item.id, {text: e.target.value})}
                      spellCheck={false}
                      className="h-full w-full resize-none rounded bg-[#0F172A] p-1.5 font-mono text-[11px] text-[#E2E8F0] focus:outline-none"
                    />
                  ) : (item.kind === 'image' || item.kind === 'snip') && item.imageDataUrl ? (
                    <img
                      src={item.imageDataUrl}
                      alt={item.title || 'Canvas image'}
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  ) : item.kind === 'table' && item.tableData ? (
                    <table className="w-full border-collapse text-[10px]">
                      <tbody>
                        {item.tableData.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => {
                              const val = evaluateTableCell(item.tableData!, rIdx, cIdx).displayValue;
                              return (
                                <td
                                  key={cIdx}
                                  className={`border border-[#CBD5E1] px-1 py-0.5 ${
                                    rIdx === 0 ? 'bg-[#EFF4FB] font-semibold dark:bg-[#243046]' : ''
                                  }`}
                                >
                                  <input
                                    type="text"
                                    value={cell.text}
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onChange={(e) => {
                                      const nextRows = item.tableData!.rows.map((r, ri) =>
                                        ri === rIdx
                                          ? r.map((c, ci) =>
                                              ci === cIdx ? {...c, text: e.target.value} : c
                                            )
                                          : r
                                      );
                                      updateItem(item.id, {
                                        tableData: {...item.tableData!, rows: nextRows},
                                      });
                                    }}
                                    title={val}
                                    className="w-full bg-transparent focus:outline-none"
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : chartDataUri ? (
                    <img
                      src={chartDataUri}
                      alt={item.chartData?.title || 'Chart'}
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  ) : diagramDataUri ? (
                    <img
                      src={diagramDataUri}
                      alt={item.diagramData?.title || 'Diagram'}
                      draggable={false}
                      className="h-full w-full object-contain"
                      style={getInkOnPaperBlendStyle(
                        isDarkStage,
                        canvas.inkBlendMode !== false
                      )}
                    />
                  ) : item.kind === 'vault-asset' && item.vaultAssetData ? (
                    <div
                      className="h-full w-full"
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <VaultAssetViewer
                        asset={item.vaultAssetData}
                        isDarkPaper={isDarkStage}
                        inkBlendMode={canvas.inkBlendMode !== false}
                        editable
                        compact
                        allowLocalZoom={false}
                        onChange={(nextAsset: PlacedVaultAsset) =>
                          updateItem(item.id, {vaultAssetData: nextAsset})
                        }
                      />
                    </div>
                  ) : (
                    <div className="flex h-full items-center justify-center text-[11px] text-[#64748B]">
                      Empty {item.kind}
                    </div>
                  )}
                </div>

                <div
                  onPointerDown={(e) => handleItemResizeStart(e, item)}
                  className="absolute right-0 bottom-0 h-3.5 w-3.5 cursor-nwse-resize"
                  title="Drag to resize"
                >
                  <svg viewBox="0 0 12 12" className="h-full w-full text-[#94A3B8]">
                    <path d="M 4 11 L 11 4 M 8 11 L 11 8" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                </div>
              </div>
            );
          })}
        </div>

        {/* Toggleable Corner Minimap */}
        {showMinimap && (
          <div
            onClick={handleMinimapClick}
            onPointerDown={(e) => e.stopPropagation()}
            data-canvas-minimap="true"
            style={{width: minimapW, height: minimapH}}
            className="absolute right-3 bottom-3 z-30 overflow-hidden rounded-lg border border-slate-300/90 bg-white/85 shadow-lg backdrop-blur cursor-crosshair dark:border-slate-600 dark:bg-[#111723]/85"
            title="Click to navigate"
          >
            {canvas.items.map((it) => (
              <div
                key={it.id}
                style={{
                  position: 'absolute',
                  left: (it.x - minimapBounds.minX) * minimapScale,
                  top: (it.y - minimapBounds.minY) * minimapScale,
                  width: Math.max(3, it.w * minimapScale),
                  height: Math.max(3, it.h * minimapScale),
                  backgroundColor:
                    it.kind === 'frame'
                      ? 'rgba(5, 150, 105, 0.2)'
                      : it.kind === 'sticky'
                        ? it.color || '#FACC15'
                        : '#64748B',
                  border: it.kind === 'frame' ? '1px solid #059669' : undefined,
                }}
              />
            ))}
            <div
              style={{
                position: 'absolute',
                left: (-canvas.viewportX / canvas.zoom - minimapBounds.minX) * minimapScale,
                top: (-canvas.viewportY / canvas.zoom - minimapBounds.minY) * minimapScale,
                width: Math.max(8, (stageSize.w / canvas.zoom) * minimapScale),
                height: Math.max(8, (stageSize.h / canvas.zoom) * minimapScale),
              }}
              className="pointer-events-none border-[1.5px] border-emerald-600 bg-emerald-500/10"
            />
          </div>
        )}
      </div>

      {/* Nested Diagram Studio Editor */}
      <DiagramStudioModal
        open={Boolean(editingDiagramItem)}
        initialDiagram={editingDiagramItem?.diagramData ?? null}
        darkMode={darkMode}
        onClose={() => setEditingDiagramItemId(null)}
        onInsert={(updated: DiagramData) => {
          if (editingDiagramItemId) {
            updateItem(editingDiagramItemId, {
              title: updated.title || 'Diagram',
              diagramData: updated,
            });
          }
          setEditingDiagramItemId(null);
        }}
      />
      <StudyAssetVaultModal
        open={vaultModalOpen}
        darkMode={isDarkStage}
        defaultInkBlend={canvas.inkBlendMode !== false}
        onClose={() => setVaultModalOpen(false)}
        onInsert={(placed) => {
          const cx = (-canvas.viewportX + stageSize.w / 2) / canvas.zoom - 180;
          const cy = (-canvas.viewportY + stageSize.h / 2) / canvas.zoom - 140;
          const item = createCanvasItem('vault-asset', {
            x: snapToGrid ? snapValueToGrid(cx, gridSpacing) : Math.round(cx),
            y: snapToGrid ? snapValueToGrid(cy, gridSpacing) : Math.round(cy),
            title: placed.title,
            vaultAssetData: placed,
          });
          updateCanvas((p) => ({...p, items: [...p.items, item]}));
          setSelectedItemIds([item.id]);
          setVaultModalOpen(false);
          onNotify?.(`Added "${placed.title}" from Study Asset Vault`);
        }}
      />
    </div>
  );
};
