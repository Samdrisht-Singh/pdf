import {
  ArrowRight,
  Circle,
  Download,
  Eraser,
  FileDown,
  Hand,
  Highlighter,
  ImagePlus,
  Maximize2,
  Minimize2,
  Minus,
  PenLine,
  Plus,
  Redo2,
  Shapes,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {recognizeAndStraightenShape} from '../engines/stylusInkEngine';
import type {
  SketchImageItem,
  SketchPage,
  SketchStroke,
  SketchTextBox,
  SketchToolType,
  StudyNotebook,
} from '../types/document';

interface VisualSketchCanvasProps {
  notebook: StudyNotebook;
  expanded: boolean;
  onToggleExpand: () => void;
  onPatchNotebook: (patch: Partial<StudyNotebook>) => void;
  onExportAsNewPdf?: () => void;
  exportingPdf?: boolean;
}

const COLOR_DOTS = [
  '#141B29', // black/ink
  '#DC2626', // red
  '#2563EB', // blue
  '#16A34A', // green
  '#EA580C', // orange
  '#9333EA', // purple
  '#DB2777', // rose
  '#92400E', // brown
];

const WIDTH_PRESETS = [
  {id: 'thin', label: 'Thin', px: 2},
  {id: 'med', label: 'Medium', px: 4},
  {id: 'thick', label: 'Thick', px: 7},
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyPage(paper: SketchPage['paper'] = 'blank'): SketchPage {
  return {
    id: makeId('sp'),
    paper,
    strokes: [],
    textBoxes: [],
    images: [],
  };
}

function renderStrokeOnCtx(
  ctx: CanvasRenderingContext2D,
  s: SketchStroke,
  w: number,
  h: number
) {
  if (s.points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = s.opacity;
  if (s.tool === 'highlighter') {
    ctx.globalCompositeOperation = 'multiply';
  }

  const p0 = s.points[0];
  const pLast = s.points[s.points.length - 1];
  const x0 = p0.x * w;
  const y0 = p0.y * h;
  const x1 = pLast.x * w;
  const y1 = pLast.y * h;

  if (s.tool === 'shape-line') {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  } else if (s.tool === 'shape-arrow') {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const headLen = Math.max(10, s.width * 3.5);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(
      x1 - headLen * Math.cos(angle - Math.PI / 6),
      y1 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(x1, y1);
    ctx.lineTo(
      x1 - headLen * Math.cos(angle + Math.PI / 6),
      y1 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  } else if (s.tool === 'shape-circle') {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = Math.abs(x1 - x0) / 2;
    const ry = Math.abs(y1 - y0) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (s.tool === 'shape-rect') {
    ctx.strokeRect(
      Math.min(x0, x1),
      Math.min(y0, y1),
      Math.abs(x1 - x0),
      Math.abs(y1 - y0)
    );
  } else {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let i = 1; i < s.points.length - 1; i++) {
      const mx = ((s.points[i].x + s.points[i + 1].x) / 2) * w;
      const my = ((s.points[i].y + s.points[i + 1].y) / 2) * h;
      ctx.quadraticCurveTo(s.points[i].x * w, s.points[i].y * h, mx, my);
    }
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

export const VisualSketchCanvas: React.FC<VisualSketchCanvasProps> = ({
  notebook,
  expanded,
  onToggleExpand,
  onPatchNotebook,
  onExportAsNewPdf,
  exportingPdf = false,
}) => {
  const pages: SketchPage[] =
    notebook.sketchPages && notebook.sketchPages.length > 0
      ? notebook.sketchPages
      : [createEmptyPage('blank')];

  const [pageIdx, setPageIdx] = useState(0);
  const safeIdx = Math.min(pageIdx, pages.length - 1);
  const currentPage = pages[safeIdx];

  const [tool, setTool] = useState<SketchToolType>('pen');
  const [penStyle, setPenStyle] = useState<'pen' | 'pencil'>('pen');
  const [shapeStraighten, setShapeStraighten] = useState(true);
  const [penOnly, setPenOnly] = useState(false);
  const [penPopoverOpen, setPenPopoverOpen] = useState(false);
  const [color, setColor] = useState('#141B29');
  const [widthPx, setWidthPx] = useState(3);
  const [textStyle, setTextStyle] =
    useState<SketchTextBox['style']>('title');
  const [redoStack, setRedoStack] = useState<SketchStroke[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeStrokeRef = useRef<SketchStroke | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const updateCurrentPage = (updater: (p: SketchPage) => SketchPage) => {
    const nextPages = pages.map((p, i) => (i === safeIdx ? updater(p) : p));
    onPatchNotebook({sketchPages: nextPages});
  };

  // Repaint canvas
  const repaint = () => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (const s of currentPage.strokes) {
      renderStrokeOnCtx(ctx, s, w, h);
    }
    if (activeStrokeRef.current) {
      renderStrokeOnCtx(ctx, activeStrokeRef.current, w, h);
    }
  };

  useEffect(() => {
    repaint();
    const onResize = () => repaint();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage.strokes, safeIdx, expanded, currentPage.paper]);

  const getNormPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (penOnly && e.pointerType === 'touch') return;
    e.preventDefault();
    const pt = getNormPt(e);

    if (tool === 'text') {
      const box: SketchTextBox = {
        id: makeId('tb'),
        x: Math.min(0.72, Math.max(0.04, pt.x)),
        y: Math.min(0.85, Math.max(0.04, pt.y)),
        text: textStyle === 'title' ? 'Topic Title' : textStyle === 'label' ? 'LABEL' : 'Note…',
        color: color === '#141B29' && textStyle === 'title' ? '#DB2777' : color,
        style: textStyle,
        fontSize: textStyle === 'title' ? 28 : textStyle === 'label' ? 16 : 15,
      };
      updateCurrentPage((p) => ({...p, textBoxes: [...p.textBoxes, box]}));
      setSelectedTextId(box.id);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'eraser') {
      const remaining = currentPage.strokes.filter(
        (s) =>
          !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.04)
      );
      if (remaining.length !== currentPage.strokes.length) {
        updateCurrentPage((p) => ({...p, strokes: remaining}));
      }
      return;
    }

    const isHL = tool === 'highlighter';
    activeStrokeRef.current = {
      id: makeId('sk'),
      tool,
      color,
      width: isHL ? widthPx * 4.5 : widthPx,
      opacity: isHL ? 0.34 : penStyle === 'pencil' ? 0.6 : 0.96,
      points: [pt],
    };
    setRedoStack([]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'eraser' && e.buttons > 0) {
      const pt = getNormPt(e);
      const remaining = currentPage.strokes.filter(
        (s) =>
          !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.04)
      );
      if (remaining.length !== currentPage.strokes.length) {
        updateCurrentPage((p) => ({...p, strokes: remaining}));
      }
      return;
    }
    if (!activeStrokeRef.current) return;
    const pt = getNormPt(e);
    if (activeStrokeRef.current.tool.startsWith('shape-')) {
      activeStrokeRef.current.points = [activeStrokeRef.current.points[0], pt];
    } else {
      activeStrokeRef.current.points.push(pt);
    }
    repaint();
  };

  const handlePointerUp = () => {
    if (!activeStrokeRef.current) return;
    const done = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (done.points.length >= 2) {
      let nextStroke = done;
      if (
        shapeStraighten &&
        (done.tool === 'pen' || done.tool === 'highlighter') &&
        done.points.length >= 5
      ) {
        const w = Math.max(1, stageRef.current?.clientWidth ?? 600);
        const h = Math.max(1, stageRef.current?.clientHeight ?? 400);
        const snapped = recognizeAndStraightenShape(
          done.points.map((p) => ({x: p.x * w, y: p.y * h, p: 0.5}))
        );
        if (snapped) {
          nextStroke = {
            ...done,
            points: snapped.points.map((p) => ({x: p.x / w, y: p.y / h})),
          };
        }
      }
      updateCurrentPage((p) => ({...p, strokes: [...p.strokes, nextStroke]}));
    }
    repaint();
  };

  const handleUndo = () => {
    if (currentPage.strokes.length === 0) return;
    const last = currentPage.strokes[currentPage.strokes.length - 1];
    setRedoStack((r) => [...r, last]);
    updateCurrentPage((p) => ({...p, strokes: p.strokes.slice(0, -1)}));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    updateCurrentPage((p) => ({...p, strokes: [...p.strokes, next]}));
  };

  const handleInsertImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const item: SketchImageItem = {
        id: makeId('img'),
        x: 0.2,
        y: 0.25,
        w: 0.45,
        h: 0.32,
        dataUrl: reader.result,
      };
      updateCurrentPage((p) => ({...p, images: [...p.images, item]}));
    };
    reader.readAsDataURL(file);
  };

  const handleExportPng = async () => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const stageW = Math.max(1, stage.clientWidth);
    const stageH = Math.max(1, stage.clientHeight);
    const dpr = canvas.width / stageW;

    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // 1. Paper background & subtle pattern
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.save();
    ctx.scale(dpr, dpr);
    if (currentPage.paper === 'ruled') {
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1;
      for (let y = 28; y < stageH; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(stageW, y);
        ctx.stroke();
      }
    } else if (currentPage.paper === 'grid') {
      ctx.strokeStyle = 'rgba(148,163,184,0.25)';
      ctx.lineWidth = 1;
      for (let x = 22; x < stageW; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, stageH);
        ctx.stroke();
      }
      for (let y = 22; y < stageH; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(stageW, y);
        ctx.stroke();
      }
    } else if (currentPage.paper === 'dots') {
      ctx.fillStyle = 'rgba(100,116,139,0.4)';
      for (let x = 22; x < stageW; x += 22) {
        for (let y = 22; y < stageH; y += 22) {
          ctx.beginPath();
          ctx.arc(x, y, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2. Placed images
    for (const imgItem of currentPage.images) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const drawW = imgItem.w * stageW;
          const drawH =
            img.naturalWidth > 0
              ? (drawW * img.naturalHeight) / img.naturalWidth
              : imgItem.h * stageH;
          ctx.drawImage(
            img,
            imgItem.x * stageW,
            imgItem.y * stageH,
            drawW,
            drawH
          );
          resolve();
        };
        img.onerror = () => resolve();
        img.src = imgItem.dataUrl;
      });
    }
    ctx.restore();

    // 3. Freehand strokes & shapes
    ctx.drawImage(canvas, 0, 0);

    // 4. Draggable text boxes / bubble titles / diagram labels
    ctx.save();
    ctx.scale(dpr, dpr);
    for (const tb of currentPage.textBoxes) {
      const tx = tb.x * stageW + 4;
      const ty = tb.y * stageH + tb.fontSize;
      const weight =
        tb.style === 'title' ? '900' : tb.style === 'label' ? '800' : '600';
      const family =
        tb.style === 'label'
          ? 'system-ui, sans-serif'
          : 'Kalam, cursive, system-ui, sans-serif';
      ctx.font = `${weight} ${tb.fontSize}px ${family}`;
      ctx.fillStyle = tb.color;
      const lines = (tb.text || '').split('\n');
      lines.forEach((line, idx) => {
        const display = tb.style === 'label' ? line.toUpperCase() : line;
        const ly = ty + idx * (tb.fontSize * 1.25);
        if (tb.style === 'title') {
          ctx.strokeStyle = 'rgba(20,27,41,0.55)';
          ctx.lineWidth = 1;
          ctx.strokeText(display, tx, ly);
        }
        ctx.fillText(display, tx, ly);
      });
    }
    ctx.restore();

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${notebook.title || 'visual-notes'}-p${safeIdx + 1}.png`;
    a.click();
  };

  const paperBgStyle: React.CSSProperties =
    currentPage.paper === 'ruled'
      ? {
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0, transparent 27px, rgba(148,163,184,0.3) 27px, rgba(148,163,184,0.3) 28px)',
        }
      : currentPage.paper === 'dots'
        ? {
            backgroundImage:
              'radial-gradient(rgba(100,116,139,0.36) 1.3px, transparent 1.3px)',
            backgroundSize: '22px 22px',
          }
        : currentPage.paper === 'grid'
          ? {
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }
          : {};

  return (
    <div className="rounded-xl border border-[#CBD5E1] dark:border-[#283347] overflow-hidden shadow-md flex flex-col bg-white dark:bg-[#141A24]">
      {/* GoodNotes-style Top Header Bar */}
      <div className="bg-[#1F2A44] text-white px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={notebook.title}
            onChange={(e) => onPatchNotebook({title: e.target.value})}
            placeholder="Sketch Note Title…"
            className="bg-transparent font-semibold text-white placeholder:text-slate-300 focus:outline-none truncate max-w-[160px]"
          />
          <span className="text-[10px] text-slate-300 font-mono">
            Page {safeIdx + 1}/{pages.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={currentPage.strokes.length === 0}
            className="p-1 rounded hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-1 rounded hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = [...pages, createEmptyPage(currentPage.paper)];
              onPatchNotebook({sketchPages: next});
              setPageIdx(next.length - 1);
            }}
            className="px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10.5px] inline-flex items-center gap-0.5 cursor-pointer"
            title="Add new sketch page"
          >
            <Plus className="w-3 h-3" />
            Page
          </button>
          {onExportAsNewPdf && (
            <button
              type="button"
              disabled={exportingPdf}
              onClick={onExportAsNewPdf}
              className="px-1.5 py-0.5 rounded bg-[#D93025] hover:bg-[#B91C1C] text-[10.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
              title="Export current Visual Sketch notes as a standalone PDF and open in a new tab"
            >
              <FileDown className="w-3 h-3" />
              {exportingPdf ? '…' : 'PDF'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportPng}
            className="p-1 rounded hover:bg-white/15 cursor-pointer"
            title="Download sketch as PNG"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-1 rounded hover:bg-white/15 cursor-pointer"
            title={expanded ? 'Compact panel width' : 'Expand canvas wider'}
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* GoodNotes-style Tool Strip */}
      <div className="relative px-2 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center gap-1.5">
        {penPopoverOpen && (tool === 'pen' || tool === 'highlighter') && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            data-sketch-pen-popover="true"
            className="absolute left-2 top-full mt-1.5 z-30 w-[280px] max-w-[calc(100%-16px)] rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white/98 dark:bg-[#161E2E]/98 shadow-2xl p-3 space-y-2.5 text-xs text-[#141B29] dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-semibold">Pen &amp; Highlighter</span>
              <button
                type="button"
                onClick={() => setPenPopoverOpen(false)}
                className="p-0.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close pen settings"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px]">
              {(
                [
                  {id: 'pen', label: 'Pen'},
                  {id: 'pencil', label: 'Pencil'},
                  {id: 'highlighter', label: 'Highlighter'},
                ] as const
              ).map((v) => {
                const active =
                  v.id === 'highlighter'
                    ? tool === 'highlighter'
                    : tool === 'pen' && penStyle === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      if (v.id === 'highlighter') {
                        setTool('highlighter');
                      } else {
                        setTool('pen');
                        setPenStyle(v.id);
                      }
                    }}
                    aria-pressed={active}
                    className={`flex-1 h-7 rounded-md font-medium cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {COLOR_DOTS.map((c) => (
                <button
                  key={`pop-${c}`}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Colour ${c}`}
                  style={{backgroundColor: c}}
                  className={`w-5 h-5 rounded-full border cursor-pointer ${
                    color.toLowerCase() === c.toLowerCase()
                      ? 'ring-2 ring-offset-1 ring-[#3B82F6] scale-110'
                      : 'border-black/15'
                  }`}
                />
              ))}
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">Thickness</span>
                <span className="font-mono tabular-nums">{widthPx}px</span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={widthPx}
                onChange={(e) => setWidthPx(Number(e.target.value))}
                className="w-full accent-[#3B82F6] cursor-pointer"
              />
            </label>
            <button
              type="button"
              onClick={() => setShapeStraighten((v) => !v)}
              aria-pressed={shapeStraighten}
              className={`w-full h-8 px-2.5 rounded-lg inline-flex items-center justify-between text-[11px] font-medium border cursor-pointer ${
                shapeStraighten
                  ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E2E8F0] dark:border-[#243044]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Shapes className="w-3.5 h-3.5" />
                <span>Shape straightening</span>
              </span>
              <span className="text-[10px] font-semibold">{shapeStraighten ? 'On' : 'Off'}</span>
            </button>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-black/35 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setPenOnly(true)}
                aria-pressed={penOnly}
                className={`flex-1 h-7 rounded-md inline-flex items-center justify-center gap-1 font-medium cursor-pointer ${
                  penOnly
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                <Hand className="w-3 h-3" />
                <span>Pen only</span>
              </button>
              <button
                type="button"
                onClick={() => setPenOnly(false)}
                aria-pressed={!penOnly}
                className={`flex-1 h-7 rounded-md font-medium cursor-pointer ${
                  !penOnly
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                Touch draws
              </button>
            </div>
          </div>
        )}
        {/* Drawing & Shape Tools */}
        <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#E2E8F0] dark:border-[#243044]">
          {(
            [
              {id: 'pen', icon: PenLine, title: 'Pen'},
              {id: 'highlighter', icon: Highlighter, title: 'Highlighter'},
              {id: 'eraser', icon: Eraser, title: 'Eraser'},
              {id: 'shape-arrow', icon: ArrowRight, title: 'Arrow'},
              {id: 'shape-circle', icon: Circle, title: 'Circle / Zoom Lens'},
              {id: 'shape-rect', icon: Square, title: 'Box'},
              {id: 'shape-line', icon: Minus, title: 'Straight Line'},
              {id: 'text', icon: Type, title: 'Add Text / Title Box'},
            ] as Array<{id: SketchToolType; icon: typeof PenLine; title: string}>
          ).map(({id, icon: Icon, title}) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if ((id === 'pen' || id === 'highlighter') && tool === id) {
                  setPenPopoverOpen((v) => !v);
                } else {
                  setPenPopoverOpen(false);
                  setTool(id);
                }
              }}
              title={title}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                tool === id
                  ? 'bg-[#1F2A44] text-white dark:bg-[#D93025]'
                  : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="Insert Diagram / Photo"
            className="p-1.5 rounded-lg text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleInsertImage(f);
              e.target.value = '';
            }}
          />
        </div>

        {/* Colour Swatches + Custom Picker */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-[#E2E8F0] dark:border-[#243044]">
          {COLOR_DOTS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                color.toLowerCase() === c.toLowerCase()
                  ? 'ring-2 ring-offset-1 ring-[#1F2A44] dark:ring-white scale-110'
                  : 'hover:scale-105'
              }`}
              style={{backgroundColor: c}}
              aria-label={`Colour ${c}`}
            />
          ))}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            title="Custom colour"
            className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
          />
        </div>

        {/* 3 Stroke Widths */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-[#E2E8F0] dark:border-[#243044]">
          {WIDTH_PRESETS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setWidthPx(w.px)}
              title={`${w.label} stroke`}
              className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                widthPx === w.px
                  ? 'bg-slate-200 dark:bg-slate-700'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span
                className="rounded-full bg-[#141B29] dark:bg-white block"
                style={{width: `${w.px + 3}px`, height: `${w.px + 3}px`}}
              />
            </button>
          ))}
        </div>

        {/* Text Style Picker when Text Tool active */}
        {tool === 'text' && (
          <div className="flex items-center gap-1 pr-1.5 border-r border-[#E2E8F0] dark:border-[#243044]">
            {(
              [
                {id: 'title', label: 'Bubble Title'},
                {id: 'label', label: 'Diagram Label'},
                {id: 'handwriting', label: 'Handwritten'},
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setTextStyle(st.id)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                  textStyle === st.id
                    ? 'bg-[#D93025] text-white'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        )}

        {/* Paper Style & Clear */}
        <div className="flex items-center gap-1 ml-auto">
          {(['blank', 'ruled', 'dots', 'grid'] as const).map((ps) => (
            <button
              key={ps}
              type="button"
              onClick={() => updateCurrentPage((p) => ({...p, paper: ps}))}
              className={`px-1.5 py-0.5 rounded text-[10px] capitalize cursor-pointer ${
                currentPage.paper === ps
                  ? 'bg-[#1F2A44] text-white dark:bg-slate-200 dark:text-[#141B29] font-semibold'
                  : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {ps}
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              updateCurrentPage((p) => ({
                ...p,
                strokes: [],
                textBoxes: [],
                images: [],
              }))
            }
            className="p-1 rounded text-slate-400 hover:text-red-500 cursor-pointer"
            title="Clear current page"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Full Freeform Canvas Stage */}
      <div
        ref={stageRef}
        className="relative w-full min-h-[520px] bg-white dark:bg-[#111622] overflow-hidden select-none"
        style={paperBgStyle}
      >
        {/* Empty hint */}
        {currentPage.strokes.length === 0 &&
          currentPage.textBoxes.length === 0 &&
          currentPage.images.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6 opacity-45">
              <p className="font-['Kalam',cursive] text-lg font-bold text-slate-500 dark:text-slate-300">
                Freeform Visual Sketch Canvas
              </p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                Draw diagrams with Pen &amp; Shapes, tap <strong>T</strong> to drop Bubble Titles or Labels anywhere, or insert a photo/diagram.
              </p>
            </div>
          )}

        {/* Placed Images */}
        {currentPage.images.map((img) => (
          <div
            key={img.id}
            style={{
              left: `${img.x * 100}%`,
              top: `${img.y * 100}%`,
              width: `${img.w * 100}%`,
            }}
            className="absolute z-10 group rounded-lg overflow-hidden border border-transparent hover:border-[#D93025]/60"
          >
            <img
              src={img.dataUrl}
              alt="Sketch diagram"
              className="w-full h-auto block pointer-events-none"
            />
            <button
              type="button"
              onClick={() =>
                updateCurrentPage((p) => ({
                  ...p,
                  images: p.images.filter((it) => it.id !== img.id),
                }))
              }
              className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white cursor-pointer"
              aria-label="Remove image"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}

        {/* Drawing Canvas */}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`absolute inset-0 w-full h-full z-20 touch-none ${
            tool === 'text' ? 'cursor-text' : 'cursor-crosshair'
          }`}
        />

        {/* Draggable Editable Text / Title / Label Boxes */}
        {currentPage.textBoxes.map((tb) => {
          const isSelected = selectedTextId === tb.id;
          return (
            <div
              key={tb.id}
              style={{
                left: `${tb.x * 100}%`,
                top: `${tb.y * 100}%`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedTextId(tb.id);
              }}
              className={`absolute z-30 group min-w-[80px] max-w-[85%] ${
                isSelected ? 'ring-1 ring-[#D93025] rounded-md' : ''
              }`}
            >
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const stage = stageRef.current;
                  if (!stage) return;
                  const rect = stage.getBoundingClientRect();
                  const startX = e.clientX;
                  const startY = e.clientY;
                  const origX = tb.x;
                  const origY = tb.y;
                  const onMove = (ev: PointerEvent) => {
                    const nx = Math.max(
                      0.02,
                      Math.min(0.82, origX + (ev.clientX - startX) / rect.width)
                    );
                    const ny = Math.max(
                      0.02,
                      Math.min(0.88, origY + (ev.clientY - startY) / rect.height)
                    );
                    updateCurrentPage((p) => ({
                      ...p,
                      textBoxes: p.textBoxes.map((b) =>
                        b.id === tb.id ? {...b, x: nx, y: ny} : b
                      ),
                    }));
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                className="opacity-0 group-hover:opacity-100 flex items-center justify-between gap-1 px-1 py-0.5 bg-[#1F2A44]/85 text-white rounded-t text-[9px] cursor-move"
              >
                <span>Drag</span>
                <button
                  type="button"
                  onClick={() =>
                    updateCurrentPage((p) => ({
                      ...p,
                      textBoxes: p.textBoxes.filter((b) => b.id !== tb.id),
                    }))
                  }
                  className="hover:text-red-300 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
              <textarea
                value={tb.text}
                onChange={(e) =>
                  updateCurrentPage((p) => ({
                    ...p,
                    textBoxes: p.textBoxes.map((b) =>
                      b.id === tb.id ? {...b, text: e.target.value} : b
                    ),
                  }))
                }
                rows={tb.style === 'title' ? 1 : 2}
                style={{
                  color: tb.color,
                  fontSize: `${tb.fontSize}px`,
                  WebkitTextStroke:
                    tb.style === 'title' ? '1px rgba(20,27,41,0.55)' : undefined,
                }}
                className={`bg-transparent resize both focus:outline-none leading-tight px-1 ${
                  tb.style === 'title'
                    ? "font-['Kalam',cursive] font-black tracking-wide"
                    : tb.style === 'label'
                      ? 'font-extrabold uppercase tracking-wider'
                      : "font-['Kalam',cursive] font-semibold"
                }`}
              />
            </div>
          );
        })}
      </div>

      {/* Multi-page Strip */}
      {pages.length > 1 && (
        <div className="px-2.5 py-1.5 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex items-center gap-1.5 overflow-x-auto">
          {pages.map((pg, idx) => (
            <button
              key={pg.id}
              type="button"
              onClick={() => setPageIdx(idx)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer shrink-0 ${
                idx === safeIdx
                  ? 'bg-[#1F2A44] text-white dark:bg-[#D93025]'
                  : 'border border-[#DDE2EA] dark:border-[#283347] text-slate-600 dark:text-slate-300'
              }`}
            >
              Page {idx + 1}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
