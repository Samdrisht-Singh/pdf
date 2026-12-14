import {
  Eraser,
  FileDown,
  Maximize2,
  Minimize2,
  PenLine,
  Plus,
  StickyNote,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import type {
  CornellPostIt,
  SketchStroke,
  StudyNotebook,
  StudyNoteEntry,
} from '../types/document';

interface VisualCornellSheetProps {
  notebook: StudyNotebook;
  currentPage: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onPatchNotebook: (patch: Partial<StudyNotebook>) => void;
  onJumpToPage: (pageNumber: number) => void;
  onExportAsNewPdf?: () => void;
  exportingPdf?: boolean;
}

const POST_IT_COLORS = [
  {id: 'yellow', bg: '#FFF7C2', border: '#E8D574', text: '#8C6218'},
  {id: 'pink', bg: '#FFE4EC', border: '#F2B2C6', text: '#8B2649'},
  {id: 'mint', bg: '#DCFCE7', border: '#86EFAC', text: '#166534'},
  {id: 'sky', bg: '#E0F2FE', border: '#7DD3FC', text: '#075985'},
];

const INK_COLORS = ['#1E293B', '#B91C1C', '#1D4ED8', '#15803D', '#C2410C', '#7E22CE'];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getPaperBackground(
  style: 'ruled' | 'blank' | 'grid' | 'dots',
  lineHeightPx: number
): React.CSSProperties {
  if (style === 'blank') return {};
  if (style === 'grid') {
    return {
      backgroundImage:
        'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
      backgroundSize: `${lineHeightPx}px ${lineHeightPx}px`,
    };
  }
  if (style === 'dots') {
    return {
      backgroundImage:
        'radial-gradient(rgba(100,116,139,0.34) 1.25px, transparent 1.25px)',
      backgroundSize: `${lineHeightPx}px ${lineHeightPx}px`,
    };
  }
  return {
    backgroundImage:
      'repeating-linear-gradient(to bottom, transparent 0, transparent 27px, rgba(180, 175, 155, 0.45) 27px, rgba(180, 175, 155, 0.45) 28px)',
  };
}

export const VisualCornellSheet: React.FC<VisualCornellSheetProps> = ({
  notebook,
  currentPage,
  expanded,
  onToggleExpand,
  onPatchNotebook,
  onJumpToPage,
  onExportAsNewPdf,
  exportingPdf = false,
}) => {
  const paperStyle = notebook.cornellPaperStyle ?? 'ruled';
  const postIts = notebook.cornellPostIts ?? [];
  const strokes = notebook.cornellStrokes ?? [];

  const [drawMode, setDrawMode] = useState(false);
  const [drawTool, setDrawTool] = useState<'pen' | 'eraser'>('pen');
  const [inkColor, setInkColor] = useState('#1E293B');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const notesBoxRef = useRef<HTMLDivElement | null>(null);
  const activeStrokeRef = useRef<SketchStroke | null>(null);

  const fontClass =
    notebook.font === 'handwriting' ? 'font-["Kalam",cursive]' : '';

  // Ensure at least one entry exists
  const entries: StudyNoteEntry[] =
    notebook.entries.length > 0
      ? notebook.entries
      : [
          {
            id: makeId('c'),
            cue: '',
            note: '',
            pageNumber: currentPage,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        ];

  const updateEntry = (id: string, patch: Partial<StudyNoteEntry>) => {
    const exists = notebook.entries.some((e) => e.id === id);
    const next = exists
      ? notebook.entries.map((e) =>
          e.id === id ? {...e, ...patch, updatedAt: Date.now()} : e
        )
      : [
          ...entries.map((e) =>
            e.id === id ? {...e, ...patch, updatedAt: Date.now()} : e
          ),
        ];
    onPatchNotebook({entries: next});
  };

  const addRow = () => {
    const row: StudyNoteEntry = {
      id: makeId('c'),
      cue: '',
      note: '',
      pageNumber: currentPage,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    onPatchNotebook({entries: [...entries, row]});
  };

  const deleteRow = (id: string) => {
    if (entries.length <= 1) {
      updateEntry(id, {cue: '', note: ''});
      return;
    }
    onPatchNotebook({entries: entries.filter((e) => e.id !== id)});
  };

  const insertDiamondBullet = (entry: StudyNoteEntry) => {
    const prefix = entry.note.trim().length > 0 && !entry.note.endsWith('\n') ? '\n' : '';
    updateEntry(entry.id, {note: `${entry.note}${prefix}◆ `});
  };

  const addPostIt = () => {
    const next: CornellPostIt = {
      id: makeId('pi'),
      title: 'Also',
      text: '',
      color: 'yellow',
      x: Math.min(24, 6 + (postIts.length % 3) * 6),
      y: Math.min(58, 16 + postIts.length * 10),
    };
    onPatchNotebook({cornellPostIts: [...postIts, next]});
  };

  const updatePostIt = (id: string, patch: Partial<CornellPostIt>) => {
    onPatchNotebook({
      cornellPostIts: postIts.map((p) => (p.id === id ? {...p, ...patch} : p)),
    });
  };

  const deletePostIt = (id: string) => {
    onPatchNotebook({
      cornellPostIts: postIts.filter((p) => p.id !== id),
    });
  };

  // Render sketch strokes overlay in the Note-Taking column
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = notesBoxRef.current;
    if (!canvas || !host) return;
    const w = host.clientWidth;
    const h = Math.max(host.clientHeight, 340);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const drawStroke = (s: SketchStroke) => {
      if (s.points.length < 2) return;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = s.opacity;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const s of strokes) drawStroke(s);
    if (activeStrokeRef.current) drawStroke(activeStrokeRef.current);
  }, [strokes, entries.length, expanded, paperStyle]);

  const getNormPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPt(e);
    if (drawTool === 'eraser') {
      const remaining = strokes.filter(
        (s) =>
          !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.045)
      );
      if (remaining.length !== strokes.length) {
        onPatchNotebook({cornellStrokes: remaining});
      }
      return;
    }
    activeStrokeRef.current = {
      id: makeId('cs'),
      tool: 'pen',
      color: inkColor,
      width: 2.2,
      opacity: 0.95,
      points: [pt],
    };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode) return;
    const pt = getNormPt(e);
    if (drawTool === 'eraser' && e.buttons > 0) {
      const remaining = strokes.filter(
        (s) =>
          !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.045)
      );
      if (remaining.length !== strokes.length) {
        onPatchNotebook({cornellStrokes: remaining});
      }
      return;
    }
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(pt);
    const canvas = canvasRef.current;
    const host = notesBoxRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = host.clientWidth;
    const h = Math.max(host.clientHeight, 340);
    const pts = activeStrokeRef.current.points;
    if (pts.length >= 2) {
      const prev = pts[pts.length - 2];
      const curr = pts[pts.length - 1];
      ctx.strokeStyle = activeStrokeRef.current.color;
      ctx.lineWidth = activeStrokeRef.current.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x * w, prev.y * h);
      ctx.lineTo(curr.x * w, curr.y * h);
      ctx.stroke();
    }
  };

  const handleCanvasUp = () => {
    if (!activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished.points.length >= 2) {
      onPatchNotebook({cornellStrokes: [...strokes, finished]});
    }
  };

  return (
    <div className="space-y-2">
      {/* Compact Visual Cornell Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
        <div className="flex items-center gap-1 flex-wrap">
          {(['ruled', 'blank', 'grid', 'dots'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onPatchNotebook({cornellPaperStyle: st})}
              className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium capitalize border cursor-pointer transition-colors ${
                paperStyle === st
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                  : 'border-[#DDE2EA] dark:border-[#283347] text-[#5A6578] dark:text-slate-300'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setDrawMode((v) => !v)}
            className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold inline-flex items-center gap-1 border cursor-pointer ${
              drawMode
                ? 'bg-[#D93025] text-white border-[#D93025]'
                : 'border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-slate-200'
            }`}
            title="Draw diagrams or arrows directly in the Note-Taking column"
          >
            <PenLine className="w-3 h-3" />
            {drawMode ? 'Drawing ON' : 'Draw'}
          </button>

          {drawMode && (
            <>
              <button
                type="button"
                onClick={() =>
                  setDrawTool((t) => (t === 'pen' ? 'eraser' : 'pen'))
                }
                className={`p-1 rounded border cursor-pointer ${
                  drawTool === 'eraser'
                    ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                    : 'border-[#DDE2EA] dark:border-[#283347]'
                }`}
                title="Toggle Eraser"
              >
                <Eraser className="w-3 h-3" />
              </button>
              <div className="flex items-center gap-0.5">
                {INK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setInkColor(c);
                      setDrawTool('pen');
                    }}
                    className={`w-3.5 h-3.5 rounded-full cursor-pointer ${
                      inkColor === c && drawTool === 'pen'
                        ? 'ring-2 ring-offset-1 ring-[#D93025]'
                        : ''
                    }`}
                    style={{backgroundColor: c}}
                    aria-label={`Ink ${c}`}
                  />
                ))}
              </div>
              {strokes.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onPatchNotebook({cornellStrokes: strokes.slice(0, -1)})
                  }
                  className="p-1 rounded border border-[#DDE2EA] dark:border-[#283347] cursor-pointer"
                  title="Undo last stroke"
                >
                  <Undo2 className="w-3 h-3" />
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={addPostIt}
            className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold border border-amber-400/80 bg-[#FFF7C2] text-[#8C6218] inline-flex items-center gap-1 cursor-pointer"
            title="Add a yellow Post-it sticky note onto the Cornell page"
          >
            <StickyNote className="w-3 h-3" />
            + Post-it
          </button>

          {onExportAsNewPdf && (
            <button
              type="button"
              disabled={exportingPdf}
              onClick={onExportAsNewPdf}
              className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold border border-[#D93025]/40 bg-[#D93025]/10 text-[#D93025] hover:bg-[#D93025]/15 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              title="Export current Visual Cornell notes as a standalone PDF and open in a new tab"
            >
              <FileDown className="w-3 h-3" />
              {exportingPdf ? 'Exporting…' : 'New PDF'}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleExpand}
            className="p-1 rounded border border-[#DDE2EA] dark:border-[#283347] text-[#5A6578] dark:text-slate-300 cursor-pointer"
            title={expanded ? 'Compact panel width' : 'Expand Cornell page wider'}
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Authentic Paper Cornell Notebook Page */}
      <div
        className="w-full max-w-full min-w-0 rounded-xl border border-[#D4CEBC] dark:border-[#2D394E] shadow-md overflow-hidden bg-[#FAF8F0] dark:bg-[#141A24] text-[#1E293B] dark:text-slate-100"
      >
        {/* Top Header Band: Sage Title Box + Name / Date / Subject / Topic */}
        <div className="grid grid-cols-12 border-b-[1.5px] border-[#4A4E57] dark:border-slate-500">
          <div className="col-span-4 sm:col-span-3 bg-[#E6EFE8] dark:bg-[#1C2A24] p-2.5 flex flex-col items-center justify-center text-center border-r border-[#D4CEBC] dark:border-[#2D394E]">
            <div
              className="text-[13px] sm:text-[15px] font-black tracking-wide leading-tight text-[#141B29] dark:text-emerald-100"
              style={{fontFamily: 'Georgia, "Times New Roman", serif'}}
            >
              CORNELL
              <br />
              NOTE
              <br />
              TAKING
            </div>
          </div>

          <div
            className="col-span-8 sm:col-span-9 p-2.5 flex flex-col justify-end gap-1.5"
            style={getPaperBackground('ruled', 28)}
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={notebook.studentName ?? ''}
                onChange={(e) => onPatchNotebook({studentName: e.target.value})}
                placeholder="Name…"
                className={`w-full bg-transparent border-b border-dashed border-[#94A3B8]/60 text-[12px] font-semibold text-[#1E3A5F] dark:text-sky-200 focus:outline-none focus:border-[#D93025] ${fontClass}`}
              />
              <input
                type="date"
                value={notebook.date}
                onChange={(e) => onPatchNotebook({date: e.target.value})}
                className="w-full bg-transparent border-b border-dashed border-[#94A3B8]/60 text-[11px] font-mono text-[#1E3A5F] dark:text-sky-200 focus:outline-none focus:border-[#D93025]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={notebook.subject}
                onChange={(e) => onPatchNotebook({subject: e.target.value})}
                placeholder="Subject…"
                className={`w-full bg-transparent border-b border-dashed border-[#94A3B8]/60 text-[12px] font-semibold text-[#1E3A5F] dark:text-sky-200 focus:outline-none focus:border-[#D93025] ${fontClass}`}
              />
              <input
                type="text"
                value={notebook.title}
                onChange={(e) => onPatchNotebook({title: e.target.value})}
                placeholder="Topic…"
                className={`w-full bg-transparent border-b border-dashed border-[#94A3B8]/60 text-[12px] font-semibold text-[#1E3A5F] dark:text-sky-200 focus:outline-none focus:border-[#D93025] ${fontClass}`}
              />
            </div>
          </div>
        </div>

        {/* Main 2-Column Body (2.5" : 6" -> ~30% Cue / ~70% Note-Taking) */}
        <div className="grid grid-cols-12 relative min-h-[360px]">
          {/* CUE COLUMN (Left ~30%) */}
          <div
            className="col-span-4 border-r-[1.5px] border-[#4A4E57] dark:border-slate-500 p-2 flex flex-col gap-2 min-w-0"
            style={getPaperBackground('ruled', 28)}
          >
            <div className="rounded-md border-[1.5px] border-[#334155] dark:border-slate-400 bg-[#FAF8F0]/90 dark:bg-[#141A24]/90 py-1 px-1.5 text-center text-[11px] font-extrabold tracking-wider text-[#1E293B] dark:text-slate-100">
              CUE COLUMN
            </div>

            <div className="space-y-2 flex-1">
              {entries.map((entry, idx) => (
                <div key={entry.id} className="group relative">
                  <div className="flex items-center justify-between mb-0.5">
                    {entry.pageNumber ? (
                      <button
                        type="button"
                        onClick={() => onJumpToPage(entry.pageNumber!)}
                        className="text-[9.5px] font-mono text-[#1D4ED8] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        p.{entry.pageNumber}
                      </button>
                    ) : (
                      <span className="text-[9.5px] text-slate-400">#{idx + 1}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteRow(entry.id)}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
                      title="Delete row"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <textarea
                    value={entry.cue}
                    onChange={(e) => updateEntry(entry.id, {cue: e.target.value})}
                    placeholder={
                      idx === 0
                        ? "Keywords, vocab, exam questions… (WHAT's, WHO's, WHEN's, WHERE's)"
                        : 'Cue / question…'
                    }
                    rows={3}
                    className={`w-full bg-transparent resize-y text-[13px] leading-[28px] text-[#1D4ED8] dark:text-sky-300 placeholder:text-[#1D4ED8]/45 dark:placeholder:text-sky-300/40 focus:outline-none ${fontClass}`}
                  />
                </div>
              ))}
            </div>

            {/* Classic Cue Helper Card */}
            <div className="rounded-md bg-[#DBEAFE]/75 dark:bg-sky-950/50 border border-[#93C5FD]/60 dark:border-sky-800/60 px-2 py-1.5 text-center text-[10px] font-bold text-[#1E40AF] dark:text-sky-200 leading-snug">
              WHAT&apos;S · WHO&apos;S · WHEN&apos;S · WHERE&apos;S
            </div>
          </div>

          {/* NOTE TAKING COLUMN (Right ~70%) */}
          <div
            ref={notesBoxRef}
            className="col-span-8 p-2 flex flex-col gap-2 relative min-w-0"
            style={getPaperBackground(paperStyle, 28)}
          >
            <div className="rounded-md border-[1.5px] border-[#EC4899] bg-[#FAF8F0]/90 dark:bg-[#141A24]/90 py-1 px-2 text-center text-[11px] font-extrabold tracking-wider text-[#DB2777] dark:text-pink-400">
              NOTE TAKING COLUMN
            </div>

            <div className="space-y-2 flex-1 relative z-10">
              {entries.map((entry, idx) => (
                <div key={entry.id} className="group">
                  <div className="flex items-center justify-end gap-1 mb-0.5">
                    <button
                      type="button"
                      onClick={() => insertDiamondBullet(entry)}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 hover:bg-amber-200 cursor-pointer"
                      title="Insert ◆ bullet point"
                    >
                      ◆ Bullet
                    </button>
                  </div>
                  <textarea
                    value={entry.note}
                    onChange={(e) => updateEntry(entry.id, {note: e.target.value})}
                    placeholder={
                      idx === 0
                        ? "◆ Main points & objectives\n◆ Diagrams, sketches & processes\n◆ WHY's and HOW's…"
                        : 'Detailed notes, examples, shorthand…'
                    }
                    rows={4}
                    className={`w-full bg-transparent resize-y text-[13.5px] leading-[28px] text-[#1E293B] dark:text-slate-100 placeholder:text-[#9A3412]/50 dark:placeholder:text-amber-300/40 focus:outline-none ${fontClass}`}
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-[#94A3B8] text-[11px] font-medium text-[#5A6578] dark:text-slate-300 hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Cue + Note Row
              </button>
            </div>

            {/* Freehand Sketch Overlay inside Note-Taking Column */}
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasDown}
              onPointerMove={handleCanvasMove}
              onPointerUp={handleCanvasUp}
              onPointerCancel={handleCanvasUp}
              className={`absolute inset-0 w-full h-full ${
                drawMode
                  ? 'z-20 cursor-crosshair touch-none'
                  : 'z-0 pointer-events-none'
              }`}
            />

            {/* Embedded Yellow Post-it Notes ("If you run out of space, add a post-it") */}
            {postIts.map((pi) => {
              const palette =
                POST_IT_COLORS.find((c) => c.id === pi.color) ?? POST_IT_COLORS[0];
              const clampedX = Math.max(2, Math.min(28, pi.x));
              const clampedY = Math.max(8, Math.min(68, pi.y));
              return (
                <div
                  key={pi.id}
                  style={{
                    left: `${clampedX}%`,
                    top: `${clampedY}%`,
                    maxWidth: 'calc(100% - 16px)',
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                    color: palette.text,
                  }}
                  className="absolute z-30 w-40 sm:w-44 rounded-sm border shadow-md p-2 rotate-[-0.8deg]"
                >
                  <div
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement)?.closest('button, input')) return;
                      const host = notesBoxRef.current;
                      if (!host) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const rect = host.getBoundingClientRect();
                      const startX = e.clientX;
                      const startY = e.clientY;
                      const origX = clampedX;
                      const origY = clampedY;
                      const onMove = (ev: PointerEvent) => {
                        const nx = Math.max(
                          2,
                          Math.min(28, origX + ((ev.clientX - startX) / Math.max(1, rect.width)) * 100)
                        );
                        const ny = Math.max(
                          8,
                          Math.min(68, origY + ((ev.clientY - startY) / Math.max(1, rect.height)) * 100)
                        );
                        updatePostIt(pi.id, {x: Math.round(nx), y: Math.round(ny)});
                      };
                      const onUp = () => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onUp);
                      };
                      window.addEventListener('pointermove', onMove);
                      window.addEventListener('pointerup', onUp);
                    }}
                    title="Drag header to move Post-it"
                    className="flex items-center justify-between gap-1 mb-1 cursor-move select-none"
                  >
                    <input
                      type="text"
                      value={pi.title}
                      onChange={(e) =>
                        updatePostIt(pi.id, {title: e.target.value})
                      }
                      className={`w-full bg-transparent text-xs font-bold focus:outline-none ${fontClass}`}
                      placeholder="Also…"
                    />
                    <button
                      type="button"
                      onClick={() => deletePostIt(pi.id)}
                      className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                      aria-label="Delete post-it"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <textarea
                    value={pi.text}
                    onChange={(e) => updatePostIt(pi.id, {text: e.target.value})}
                    rows={3}
                    placeholder="Extra note or reminder…"
                    className={`w-full bg-transparent text-[11.5px] leading-snug resize-none focus:outline-none ${fontClass}`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom SUMMARY SECTION (Green Ink on Ruled Lines) */}
        <div
          className="border-t-[1.5px] border-[#4A4E57] dark:border-slate-500 p-2.5 space-y-1.5"
          style={getPaperBackground('ruled', 28)}
        >
          <div className="rounded-md border-[1.5px] border-[#334155] dark:border-slate-400 bg-[#FAF8F0]/90 dark:bg-[#141A24]/90 py-1 px-2 text-center text-[11px] font-extrabold tracking-wider text-[#1E293B] dark:text-slate-100">
            SUMMARY SECTION
          </div>
          <textarea
            value={notebook.summary}
            onChange={(e) => onPatchNotebook({summary: e.target.value})}
            rows={3}
            placeholder="Write a concise after-class summary of your cue keywords and key takeaways…"
            className={`w-full bg-transparent resize-y text-[13.5px] leading-[28px] text-[#15803D] dark:text-emerald-300 placeholder:text-[#15803D]/50 dark:placeholder:text-emerald-300/45 focus:outline-none ${fontClass}`}
          />
        </div>
      </div>
    </div>
  );
};
