import React, {useCallback, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BarChart3,
  Code2,
  Download,
  Eraser,
  GitBranch,
  Hand,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  MousePointer2,
  PenTool,
  Scissors,
  StickyNote,
  Table2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {renderChartToSvg} from '../engines/chartEngine';
import {renderDiagramToSvg} from '../engines/diagramEngine';
import {
  computeInfiniteCanvasBounds,
  createCanvasItem,
  createEmptyInfiniteCanvas,
  exportInfiniteCanvasToPdf,
  makeCanvasId,
  resolveCanvasArrowEndpoints,
} from '../engines/infiniteCanvasEngine';
import {evaluateTableCell} from '../engines/tableFormulaEngine';
import type {
  CanvasArrow,
  CanvasBoardItem,
  CanvasInkStroke,
  CanvasItemKind,
  DiagramData,
  InfiniteCanvasState,
} from '../types/document';
import {DiagramStudioModal} from './DiagramStudioModal';

interface InfiniteCanvasViewProps {
  title: string;
  state: InfiniteCanvasState | undefined;
  currentPdfPage?: number;
  darkMode?: boolean;
  onChange: (next: InfiniteCanvasState) => void;
  onJumpToPage?: (pageNumber: number) => void;
  onNotify?: (msg: string) => void;
}

type CanvasTool = 'select' | 'pan' | 'pen' | 'eraser' | 'arrow';

const STICKY_COLORS = ['#FEF08A', '#BFDBFE', '#BBF7D0', '#FBCFE8', '#FED7AA'];
const PEN_COLORS = ['#141B29', '#D93025', '#1D4ED8', '#047857', '#7C3AED'];

export const InfiniteCanvasView: React.FC<InfiniteCanvasViewProps> = ({
  title,
  state,
  currentPdfPage = 1,
  darkMode = false,
  onChange,
  onJumpToPage,
  onNotify,
}) => {
  const canvas = state ?? createEmptyInfiniteCanvas();
  const [tool, setTool] = useState<CanvasTool>('select');
  const [penColor, setPenColor] = useState('#141B29');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [arrowStartItemId, setArrowStartItemId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [exporting, setExporting] = useState<'region' | 'tiled' | null>(null);
  const [editingDiagramItemId, setEditingDiagramItemId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageKindRef = useRef<'image' | 'snip'>('image');
  const activeStrokeRef = useRef<CanvasInkStroke | null>(null);
  const [draftStroke, setDraftStroke] = useState<CanvasInkStroke | null>(null);

  const updateCanvas = useCallback(
    (updater: (prev: InfiniteCanvasState) => InfiniteCanvasState) => {
      onChange(updater(state ?? createEmptyInfiniteCanvas()));
    },
    [onChange, state]
  );

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return {x: 100, y: 100};
      return {
        x: (clientX - rect.left - canvas.viewportX) / canvas.zoom,
        y: (clientY - rect.top - canvas.viewportY) / canvas.zoom,
      };
    },
    [canvas.viewportX, canvas.viewportY, canvas.zoom]
  );

  const addItem = useCallback(
    (kind: CanvasItemKind, extra?: {imageDataUrl?: string; title?: string}) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const cx = rect
        ? (rect.width / 2 - canvas.viewportX) / canvas.zoom - 110
        : 100 + canvas.items.length * 24;
      const cy = rect
        ? (rect.height / 2 - canvas.viewportY) / canvas.zoom - 80
        : 100 + canvas.items.length * 24;
      const offset = (canvas.items.length % 5) * 18;
      const item = createCanvasItem(kind, {
        x: Math.round(cx + offset),
        y: Math.round(cy + offset),
        pageNumber: currentPdfPage,
        color: STICKY_COLORS[canvas.items.length % STICKY_COLORS.length],
        imageDataUrl: extra?.imageDataUrl,
        title: extra?.title,
      });
      updateCanvas((prev) => ({
        ...prev,
        items: [...prev.items, item],
      }));
      setSelectedItemId(item.id);
      setTool('select');
    },
    [canvas.items.length, canvas.viewportX, canvas.viewportY, canvas.zoom, currentPdfPage, updateCanvas]
  );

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

  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button === 1 || tool === 'pan') {
        const startX = e.clientX;
        const startY = e.clientY;
        const origVx = canvas.viewportX;
        const origVy = canvas.viewportY;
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
        return;
      }

      if (tool === 'pen') {
        const pt = screenToWorld(e.clientX, e.clientY);
        const stroke: CanvasInkStroke = {
          id: makeCanvasId('stk'),
          color: penColor,
          width: 2.6,
          points: [pt],
        };
        activeStrokeRef.current = stroke;
        setDraftStroke(stroke);
        const onMove = (ev: PointerEvent) => {
          const nextPt = screenToWorld(ev.clientX, ev.clientY);
          if (!activeStrokeRef.current) return;
          activeStrokeRef.current = {
            ...activeStrokeRef.current,
            points: [...activeStrokeRef.current.points, nextPt],
          };
          setDraftStroke(activeStrokeRef.current);
        };
        const onUp = () => {
          const done = activeStrokeRef.current;
          activeStrokeRef.current = null;
          setDraftStroke(null);
          if (done && done.points.length >= 2) {
            updateCanvas((prev) => ({
              ...prev,
              strokes: [...prev.strokes, done],
            }));
          }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      if (tool === 'eraser') {
        const pt = screenToWorld(e.clientX, e.clientY);
        updateCanvas((prev) => ({
          ...prev,
          strokes: prev.strokes.filter(
            (st) => !st.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 18)
          ),
        }));
        return;
      }

      setSelectedItemId(null);
      setArrowStartItemId(null);
    },
    [canvas.viewportX, canvas.viewportY, penColor, screenToWorld, tool, updateCanvas]
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.91;
        const nextZoom = Math.max(0.3, Math.min(2.4, Number((canvas.zoom * factor).toFixed(2))));
        updateCanvas((prev) => ({...prev, zoom: nextZoom}));
      }
    },
    [canvas.zoom, updateCanvas]
  );

  const handleItemDragStart = useCallback(
    (e: React.PointerEvent, item: CanvasBoardItem) => {
      e.stopPropagation();
      if (tool === 'arrow') {
        if (!arrowStartItemId) {
          setArrowStartItemId(item.id);
        } else if (arrowStartItemId !== item.id) {
          const from = canvas.items.find((i) => i.id === arrowStartItemId);
          const arrow: CanvasArrow = {
            id: makeCanvasId('arr'),
            fromItemId: arrowStartItemId,
            toItemId: item.id,
            x1: (from?.x ?? 0) + (from?.w ?? 0) / 2,
            y1: (from?.y ?? 0) + (from?.h ?? 0) / 2,
            x2: item.x + item.w / 2,
            y2: item.y + item.h / 2,
            color: '#D93025',
          };
          updateCanvas((prev) => ({...prev, arrows: [...prev.arrows, arrow]}));
          setArrowStartItemId(null);
          setTool('select');
        } else {
          setArrowStartItemId(null);
        }
        return;
      }

      setSelectedItemId(item.id);
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = item.x;
      const origY = item.y;
      const zoom = canvas.zoom;

      const onMove = (ev: PointerEvent) => {
        const nx = Math.round(origX + (ev.clientX - startX) / zoom);
        const ny = Math.round(origY + (ev.clientY - startY) / zoom);
        updateCanvas((prev) => ({
          ...prev,
          items: prev.items.map((it) => (it.id === item.id ? {...it, x: nx, y: ny} : it)),
        }));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [arrowStartItemId, canvas.items, canvas.zoom, tool, updateCanvas]
  );

  const handleItemResizeStart = useCallback(
    (e: React.PointerEvent, item: CanvasBoardItem) => {
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origW = item.w;
      const origH = item.h;
      const zoom = canvas.zoom;
      const onMove = (ev: PointerEvent) => {
        const nw = Math.max(140, Math.round(origW + (ev.clientX - startX) / zoom));
        const nh = Math.max(90, Math.round(origH + (ev.clientY - startY) / zoom));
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
    [canvas.zoom, updateCanvas]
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
      setSelectedItemId((cur) => (cur === id ? null : cur));
    },
    [updateCanvas]
  );

  const handleFitView = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const b = computeInfiniteCanvasBounds(canvas, 40);
    const z = Math.max(0.35, Math.min(1.15, Math.min(rect.width / b.width, rect.height / b.height)));
    updateCanvas((prev) => ({
      ...prev,
      zoom: Number(z.toFixed(2)),
      viewportX: Math.round(-b.minX * z + 16),
      viewportY: Math.round(-b.minY * z + 16),
    }));
  }, [canvas, updateCanvas]);

  const handleExportPdf = useCallback(
    async (mode: 'region' | 'tiled') => {
      setExporting(mode);
      try {
        const bytes = await exportInfiniteCanvasToPdf({
          title: title || 'Infinite Canvas',
          state: canvas,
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
        onNotify?.(
          mode === 'region'
            ? 'Exported Infinite Canvas region PDF.'
            : 'Exported Infinite Canvas tiled multi-page PDF.'
        );
      } finally {
        setExporting(null);
      }
    },
    [canvas, onNotify, title]
  );

  const editingDiagramItem = useMemo(
    () => canvas.items.find((i) => i.id === editingDiagramItemId) ?? null,
    [canvas.items, editingDiagramItemId]
  );

  const allStrokes = draftStroke ? [...canvas.strokes, draftStroke] : canvas.strokes;

  const containerClass = expanded
    ? 'fixed inset-x-3 top-14 bottom-12 z-40 flex flex-col overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-2xl dark:border-[#2C3548] dark:bg-[#111723]'
    : 'flex h-[460px] flex-col overflow-hidden rounded-lg border border-[#DCE1EA] bg-white dark:border-[#2C3548] dark:bg-[#111723]';

  return (
    <div className={containerClass} data-infinite-canvas="true">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleImageFileChange}
      />

      {/* Compact Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#E5E9F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] dark:border-[#252D3D] dark:bg-[#161D2B]">
        {/* Mode tools */}
        <div className="flex flex-wrap items-center gap-1">
          {[
            {id: 'select' as const, icon: MousePointer2, label: 'Select'},
            {id: 'pan' as const, icon: Hand, label: 'Pan'},
            {id: 'pen' as const, icon: PenTool, label: 'Stylus'},
            {id: 'eraser' as const, icon: Eraser, label: 'Erase ink'},
            {id: 'arrow' as const, icon: ArrowRight, label: 'Arrow'},
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTool(t.id);
                  setArrowStartItemId(null);
                }}
                title={t.label}
                className={`flex items-center gap-1 rounded px-2 py-1 font-medium ${
                  tool === t.id
                    ? 'bg-[#D93025] text-white'
                    : 'text-[#334155] hover:bg-[#E2E8F0] dark:text-[#CBD5E1] dark:hover:bg-[#232C3F]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}

          {tool === 'pen' && (
            <div className="ml-1 flex items-center gap-1">
              {PEN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPenColor(c)}
                  aria-label={`Pen color ${c}`}
                  className={`h-4 w-4 rounded-full border ${
                    penColor === c ? 'scale-110 ring-2 ring-[#D93025]' : 'border-[#CBD5E1]'
                  }`}
                  style={{backgroundColor: c}}
                />
              ))}
            </div>
          )}
        </div>

        {/* Add 8 placeable items */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => addItem('sticky')}
            title="Add Sticky Note"
            className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[#334155] hover:bg-[#FEF9C3] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
          >
            <StickyNote className="h-3.5 w-3.5 text-[#CA8A04]" />
            Sticky
          </button>
          <button
            type="button"
            onClick={() => triggerImageUpload('snip')}
            title="Place PDF Snip image"
            className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[#334155] hover:bg-[#EFF6FF] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
          >
            <Scissors className="h-3.5 w-3.5 text-[#2563EB]" />
            Snip
          </button>
          <button
            type="button"
            onClick={() => triggerImageUpload('image')}
            title="Place Image"
            className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Img
          </button>
          <button
            type="button"
            onClick={() => addItem('table')}
            title="Place Formula Table"
            className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
          >
            <Table2 className="h-3.5 w-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => addItem('chart')}
            title="Place Chart"
            className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Chart
          </button>
          <button
            type="button"
            onClick={() => addItem('code')}
            title="Place Code Block"
            className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
          >
            <Code2 className="h-3.5 w-3.5" />
            Code
          </button>
          <button
            type="button"
            onClick={() => addItem('diagram')}
            title="Place Vector Diagram"
            className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
          >
            <GitBranch className="h-3.5 w-3.5 text-[#D93025]" />
            Diagram
          </button>
        </div>

        {/* Zoom + Export + Expand */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              updateCanvas((p) => ({...p, zoom: Math.max(0.3, Number((p.zoom - 0.15).toFixed(2)))}))
            }
            className="rounded p-1 hover:bg-[#E2E8F0] dark:hover:bg-[#232C3F]"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            className="rounded px-1.5 py-0.5 font-mono text-[10px] hover:bg-[#E2E8F0] dark:hover:bg-[#232C3F]"
            title="Fit all items"
          >
            {Math.round(canvas.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() =>
              updateCanvas((p) => ({...p, zoom: Math.min(2.4, Number((p.zoom + 0.15).toFixed(2)))}))
            }
            className="rounded p-1 hover:bg-[#E2E8F0] dark:hover:bg-[#232C3F]"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExportPdf('region')}
            className="flex items-center gap-1 rounded bg-[#141B29] px-2 py-1 font-medium text-white hover:bg-[#1E293B] disabled:opacity-50 dark:bg-[#EDF1F7] dark:text-[#141B29]"
            title="Export single-page Region PDF"
          >
            <Download className="h-3 w-3" />
            Region PDF
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExportPdf('tiled')}
            className="flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 font-medium text-[#141B29] hover:bg-[#F1F5F9] disabled:opacity-50 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#EDF1F7]"
            title="Export multi-page Tiled A4 PDF"
          >
            <Download className="h-3 w-3" />
            Tiled PDF
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded p-1 hover:bg-[#E2E8F0] dark:hover:bg-[#232C3F]"
            title={expanded ? 'Exit full canvas' : 'Expand canvas'}
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Pan & Zoom Infinite Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onWheel={handleWheel}
        className="relative flex-1 overflow-hidden select-none touch-none"
        style={{
          cursor:
            tool === 'pan'
              ? 'grab'
              : tool === 'pen'
                ? 'crosshair'
                : tool === 'arrow'
                  ? 'cell'
                  : 'default',
          backgroundColor: darkMode ? '#0F1520' : '#F9FAFC',
          backgroundImage: darkMode
            ? 'radial-gradient(#263145 1px, transparent 1px)'
            : 'radial-gradient(#CBD5E1 1px, transparent 1px)',
          backgroundSize: `${Math.max(12, 24 * canvas.zoom)}px ${Math.max(12, 24 * canvas.zoom)}px`,
          backgroundPosition: `${canvas.viewportX}px ${canvas.viewportY}px`,
        }}
      >
        {tool === 'arrow' && (
          <div className="pointer-events-none absolute top-2 left-2 z-20 rounded-md bg-[#D93025] px-2.5 py-1 text-xs font-medium text-white shadow">
            {arrowStartItemId
              ? 'Click destination item to complete arrow'
              : 'Click source item to start connector arrow'}
          </div>
        )}

        {canvas.items.length === 0 && canvas.strokes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
            <p className="text-sm font-semibold text-[#475569] dark:text-[#CBD5E1]">
              Infinite Canvas Whiteboard
            </p>
            <p className="mt-1 max-w-sm text-xs text-[#64748B] dark:text-[#94A3B8]">
              Place PDF snips, sticky notes, tables, charts, code blocks, diagrams, or draw with stylus — connect with arrows and export as Region or Tiled PDF.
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
          {/* SVG Layer for Arrows & Freehand Stylus Strokes */}
          <svg
            className="pointer-events-none overflow-visible"
            width={1}
            height={1}
            style={{position: 'absolute', left: 0, top: 0}}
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
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#D93025" />
              </marker>
            </defs>

            {canvas.arrows.map((arr) => {
              const {x1, y1, x2, y2} = resolveCanvasArrowEndpoints(arr, canvas.items);
              return (
                <g key={arr.id}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={arr.color || '#D93025'}
                    strokeWidth={2}
                    markerEnd="url(#ic-arrow)"
                  />
                  {arr.label && (
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 4}
                      fontSize="11"
                      fontWeight="600"
                      fill={arr.color || '#D93025'}
                    >
                      {arr.label}
                    </text>
                  )}
                </g>
              );
            })}

            {allStrokes.map((st) => {
              if (st.points.length < 2) return null;
              const d = st.points
                .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={st.id}
                  d={d}
                  fill="none"
                  stroke={st.color}
                  strokeWidth={st.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </svg>

          {/* Draggable Canvas Items */}
          {canvas.items.map((item) => {
            const isSel = item.id === selectedItemId;
            const isConn = item.id === arrowStartItemId;
            const chartDataUri =
              item.kind === 'chart' && item.chartData
                ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
                    renderChartToSvg(item.chartData, Math.max(220, item.w - 12), Math.max(120, item.h - 32), darkMode)
                  )}`
                : null;
            const diagramDataUri =
              item.kind === 'diagram' && item.diagramData
                ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
                    renderDiagramToSvg(item.diagramData, Math.max(240, item.w - 12), Math.max(130, item.h - 34), darkMode)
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
                  backgroundColor:
                    item.kind === 'sticky'
                      ? item.color || '#FEF08A'
                      : darkMode
                        ? '#1A2232'
                        : '#FFFFFF',
                }}
                className={`flex flex-col overflow-hidden rounded-lg border shadow-sm ${
                  isConn
                    ? 'border-[#D93025] ring-2 ring-[#D93025]/40'
                    : isSel
                      ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                      : 'border-[#CBD5E1] dark:border-[#334155]'
                }`}
              >
                {/* Item Header Bar */}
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
                    className={`min-w-0 flex-1 bg-transparent text-[11px] font-semibold focus:outline-none ${
                      item.kind === 'sticky' ? 'text-[#141B29]' : ''
                    }`}
                  />
                  {item.pageNumber && onJumpToPage && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onJumpToPage(item.pageNumber!)}
                      className="rounded bg-[#2563EB]/15 px-1 text-[9px] font-semibold text-[#1D4ED8] hover:underline"
                    >
                      p.{item.pageNumber}
                    </button>
                  )}
                  {item.kind === 'diagram' && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => setEditingDiagramItemId(item.id)}
                      className="rounded bg-[#D93025]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#D93025]"
                    >
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => deleteItem(item.id)}
                    className="rounded p-0.5 text-[#64748B] hover:text-[#D93025]"
                    title="Delete item"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                {/* Item Body */}
                <div className="min-h-0 flex-1 overflow-auto p-1.5">
                  {item.kind === 'sticky' || item.kind === 'text' ? (
                    <textarea
                      value={item.text ?? ''}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateItem(item.id, {text: e.target.value})}
                      placeholder="Write note…"
                      className={`h-full w-full resize-none bg-transparent text-xs focus:outline-none ${
                        item.kind === 'sticky' ? 'text-[#141B29]' : ''
                      }`}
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
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[11px] text-[#64748B]">
                      Empty {item.kind}
                    </div>
                  )}
                </div>

                {/* Bottom-Right Resize Handle */}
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
      </div>

      {/* Nested Diagram Studio Editor for Diagram items on Infinite Canvas */}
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
    </div>
  );
};
