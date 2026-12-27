import {Check, ChevronDown, ChevronUp, Copy, Trash2} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {
  clearPenDebugLog,
  formatPenDebugLog,
  getLatestInkCanvasMetrics,
  getPenDebugEntries,
  isPenDebugEnabled,
  subscribePenDebugLog,
  type InkCanvasMetrics,
  type PenDebugEntry,
} from '../utils/penDebugLog';

function copyTextFallback(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function eventBadgeClass(entry: PenDebugEntry): string {
  if (entry.lowPoints) return 'text-rose-300 font-bold';
  switch (entry.event) {
    case 'pointerdown':
      return 'text-sky-300';
    case 'pointerup':
      return 'text-emerald-300';
    case 'pointercancel':
      return 'text-rose-400 font-semibold';
    case 'lostpointercapture':
      return 'text-amber-300 font-semibold';
    case 'stroke-saved':
      return 'text-violet-300';
    case 'longtask':
      return 'text-amber-300 font-bold';
    case 'canvas-metrics':
      return 'text-cyan-300';
    case 'seen-id':
      return 'text-fuchsia-300 font-semibold';
  }
}

function rowHighlightClass(entry: PenDebugEntry): string {
  if (entry.lowPoints) {
    return 'bg-rose-950/75 text-rose-100 border-b border-rose-800/70';
  }
  if (entry.event === 'longtask') {
    return 'bg-amber-950/50 text-amber-100 border-b border-amber-800/60';
  }
  if (entry.event === 'canvas-metrics') {
    return 'bg-cyan-950/35 text-cyan-100 border-b border-cyan-900/50';
  }
  if (entry.event === 'seen-id') {
    return 'bg-fuchsia-950/35 text-fuchsia-100 border-b border-fuchsia-900/50';
  }
  return 'border-b border-slate-800/70 hover:bg-slate-800/60';
}

function fmtOpt(v: number | null | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : '-';
}

interface BareStrokeLog {
  id: number;
  type: string;
  downTs: number;
  durMs: number;
  moves: number;
  coal: number;
  maxDist: number;
  ended: string;
  gapFromPrevId: number;
}

const BarePenTestOverlay: React.FC<{onClose: () => void}> = ({onClose}) => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const useCaptureRef = React.useRef(true);
  const [useCapture, setUseCapture] = useState(true);
  const [summary, setSummary] = useState('Write with pen below — zero React updates during strokes.');
  const [copied, setCopied] = useState(false);
  const logsRef = React.useRef<BareStrokeLog[]>([]);
  const activeRef = React.useRef<{
    id: number;
    type: string;
    downTs: number;
    lastX: number;
    lastY: number;
    startX: number;
    startY: number;
    moves: number;
    coal: number;
    maxDist: number;
  } | null>(null);
  const lastPenIdRef = React.useRef<number | null>(null);

  useEffect(() => {
    useCaptureRef.current = useCapture;
  }, [useCapture]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  const updateSummary = () => {
    const penLogs = logsRef.current.filter((l) => l.type === 'pen');
    const shortDots = penLogs.filter((l) => l.moves <= 2 || l.durMs < 20).length;
    const skipped = penLogs.filter((l) => l.gapFromPrevId > 1).length;
    const last = penLogs[penLogs.length - 1];
    setSummary(
      `pen=${penLogs.length} short(<20ms or <=2mv)=${shortDots} idSkips=${skipped}` +
        (last
          ? ` | last: id=${last.id} dur=${last.durMs.toFixed(1)}ms mv/coal=${last.moves}/${last.coal} dist=${last.maxDist.toFixed(1)}px ${last.ended}`
          : '')
    );
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.pointerType !== 'pen' && e.pointerType !== 'mouse') return;
    if (useCaptureRef.current) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    activeRef.current = {
      id: e.pointerId,
      type: e.pointerType,
      downTs: e.timeStamp,
      lastX: x,
      lastY: y,
      startX: x,
      startY: y,
      moves: 0,
      coal: 0,
      maxDist: 0,
    };
    const ctx = e.currentTarget.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    const a = activeRef.current;
    if (!a || a.id !== e.pointerId) return;
    const ne = e.nativeEvent as PointerEvent & {getCoalescedEvents?: () => PointerEvent[]};
    const list = typeof ne.getCoalescedEvents === 'function' ? ne.getCoalescedEvents() : [];
    const pts = list.length > 0 ? list : [ne];
    a.moves += 1;
    a.coal += pts.length;
    const ctx = e.currentTarget.getContext('2d');
    const rect = e.currentTarget.getBoundingClientRect();
    if (ctx) {
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.lastX, a.lastY);
      for (const p of pts) {
        const x = p.clientX - rect.left;
        const y = p.clientY - rect.top;
        const d = Math.hypot(x - a.startX, y - a.startY);
        if (d > a.maxDist) a.maxDist = d;
        ctx.lineTo(x, y);
        a.lastX = x;
        a.lastY = y;
      }
      ctx.stroke();
    }
  };

  const handleEnd = (e: React.PointerEvent<HTMLCanvasElement>, ended: string) => {
    e.stopPropagation();
    const a = activeRef.current;
    if (!a || a.id !== e.pointerId) return;
    activeRef.current = null;
    if (useCaptureRef.current) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    const durMs = Math.max(0, e.timeStamp - a.downTs);
    const gap =
      a.type === 'pen' && lastPenIdRef.current !== null ? a.id - lastPenIdRef.current : 1;
    if (a.type === 'pen') lastPenIdRef.current = a.id;
    logsRef.current.push({
      id: a.id,
      type: a.type,
      downTs: a.downTs,
      durMs,
      moves: a.moves,
      coal: a.coal,
      maxDist: a.maxDist,
      ended,
      gapFromPrevId: gap,
    });
    if (durMs < 20 || a.moves <= 2) {
      const ctx = e.currentTarget.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(a.startX, a.startY, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    updateSummary();
  };

  const handleCopyBare = async () => {
    const header = [
      `BareCanvasTest capture=${useCapture} ua=${navigator.userAgent}`,
      'id | type | gapId | durMs | moves/coal | maxDistPx | ended | downTs',
    ];
    const rows = logsRef.current.map(
      (l) =>
        `${l.id} | ${l.type} | ${l.gapFromPrevId} | ${l.durMs.toFixed(1)} | ${l.moves}/${l.coal} | ${l.maxDist.toFixed(1)} | ${l.ended} | ${l.downTs.toFixed(1)}`
    );
    const text = [...header, ...rows].join('\n');
    let ok = false;
    try {
      await navigator.clipboard?.writeText(text);
      ok = true;
    } catch {
      ok = copyTextFallback(text);
    }
    setCopied(ok);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleClear = () => {
    logsRef.current = [];
    lastPenIdRef.current = null;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    setSummary('Cleared — write with pen below.');
  };

  return (
    <div
      data-pen-debug-panel="true"
      className="fixed inset-0 z-[120] bg-white flex flex-col select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900 text-slate-100 text-[11px] font-sans">
        <div className="flex items-center gap-3">
          <span className="font-semibold">Bare Pen Canvas Test</span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={useCapture}
              onChange={(e) => setUseCapture(e.target.checked)}
            />
            setPointerCapture
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyBare}
            className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
          >
            {copied ? 'Copied!' : 'Copy bare log'}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
      <div className="px-3 py-1 bg-slate-800 text-cyan-200 font-mono text-[10px]">
        {summary} (red dot = &lt;20ms or &lt;=2 moves)
      </div>
      <canvas
        ref={canvasRef}
        data-bare-pen-canvas="true"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={(e) => handleEnd(e, 'up')}
        onPointerCancel={(e) => handleEnd(e, 'cancel')}
        className="flex-1 w-full h-full touch-none cursor-crosshair bg-white"
      />
    </div>
  );
};

export const PenDebugPanel: React.FC = () => {
  const enabled = isPenDebugEnabled();
  const [entries, setEntries] = useState<PenDebugEntry[]>(() =>
    enabled ? getPenDebugEntries() : []
  );
  const [metrics, setMetrics] = useState<InkCanvasMetrics | null>(() =>
    enabled ? getLatestInkCanvasMetrics() : null
  );
  const [collapsed, setCollapsed] = useState(false);
  const [showBareTest, setShowBareTest] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'err'>('idle');

  useEffect(() => {
    if (!enabled) return;
    setEntries(getPenDebugEntries());
    setMetrics(getLatestInkCanvasMetrics());
    return subscribePenDebugLog(() => {
      setEntries(getPenDebugEntries());
      setMetrics(getLatestInkCanvasMetrics());
    });
  }, [enabled]);

  if (!enabled) return null;

  const stop = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  const handleCopy = async () => {
    const text = formatPenDebugLog();
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      ok = copyTextFallback(text);
    }
    setCopied(ok ? 'ok' : 'err');
    window.setTimeout(() => setCopied('idle'), 1600);
  };

  const MAX_DISPLAY_ROWS = 40;
  const displayRows = entries.slice(-MAX_DISPLAY_ROWS).reverse();

  return (
    <div
      data-pen-debug-panel="true"
      onPointerDown={stop}
      onPointerMove={stop}
      onPointerUp={stop}
      className="fixed bottom-14 left-2.5 z-[95] pointer-events-auto select-text rounded-lg border border-slate-600/80 bg-[#0F172A]/95 text-slate-100 shadow-2xl font-mono text-[10px] leading-tight"
      style={{
        width: collapsed ? 'auto' : 'min(96vw, 880px)',
        maxHeight: collapsed ? 'auto' : '46vh',
      }}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-slate-700/80">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-1.5 font-sans text-[11px] font-semibold text-slate-100 hover:text-white cursor-pointer"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>Pen Debug</span>
          <span className="text-slate-400 font-mono text-[10px]">({entries.length}/200)</span>
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowBareTest(true)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-fuchsia-700 hover:bg-fuchsia-600 text-white font-sans text-[10px] font-medium cursor-pointer"
          >
            Bare test
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-sans text-[10px] font-medium cursor-pointer"
          >
            {copied === 'ok' ? (
              <>
                <Check className="w-3 h-3" />
                Copied
              </>
            ) : copied === 'err' ? (
              'Copy failed'
            ) : (
              <>
                <Copy className="w-3 h-3" />
                Copy log
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => clearPenDebugLog()}
            title="Clear log"
            aria-label="Clear log"
            className="flex items-center gap-1 px-1.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {!collapsed && metrics && (
        <div className="px-2.5 py-1 border-b border-slate-700/70 bg-slate-900/90 text-[10px] text-cyan-200 flex flex-wrap gap-x-3 gap-y-0.5">
          <span>{metrics.key}</span>
          <span>
            page {Math.round(metrics.pageW)}×{Math.round(metrics.pageH)}
          </span>
          <span>
            CSS {Math.round(metrics.cssW)}×{Math.round(metrics.cssH)}
          </span>
          <span>
            backing {metrics.backingW}×{metrics.backingH}
          </span>
          <span>
            effDPR {metrics.effectiveDpr.toFixed(3)} / DPR {metrics.dpr}
          </span>
          <span className={metrics.isTiled ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
            {metrics.isTiled
              ? `tiled(${Math.round(metrics.tileX)},${Math.round(metrics.tileY)})`
              : 'full-page'}
          </span>
        </div>
      )}

      {!collapsed && (
        <div className="overflow-auto max-h-[36vh] p-1.5">
          {displayRows.length === 0 ? (
            <div className="px-2 py-3 text-slate-400 font-sans text-[11px]">
              Write with the pen to record up to 200 events (strokes &lt; 3 pts highlighted red; Copy log exports chronological order).
            </div>
          ) : (
            <>
              {entries.length > MAX_DISPLAY_ROWS && (
                <div className="px-1.5 pb-1 text-[9px] font-sans text-slate-400">
                  Showing newest {MAX_DISPLAY_ROWS} of {entries.length} — Copy log exports all {entries.length}
                </div>
              )}
              <table className="w-full border-collapse text-left whitespace-nowrap">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700/70">
                  <th className="px-1 py-0.5">#</th>
                  <th className="px-1 py-0.5">+dt</th>
                  <th className="px-1 py-0.5">event</th>
                  <th className="px-1 py-0.5">type</th>
                  <th className="px-1 py-0.5">id</th>
                  <th className="px-1 py-0.5">p</th>
                  <th className="px-1 py-0.5">btn</th>
                  <th className="px-1 py-0.5">mv/coal</th>
                  <th className="px-1 py-0.5">evTs(d/1st/u)</th>
                  <th className="px-1 py-0.5">endedBy</th>
                  <th className="px-1 py-0.5">pts / note</th>
                </tr>
              </thead>
              <tbody>
                {displayRows.map((e) => (
                  <tr key={e.seq} className={rowHighlightClass(e)}>
                    <td className="px-1 py-0.5 text-slate-500">{e.seq}</td>
                    <td className="px-1 py-0.5 text-slate-300">+{e.dt.toFixed(1)}</td>
                    <td className={`px-1 py-0.5 ${eventBadgeClass(e)}`}>{e.event}</td>
                    <td className="px-1 py-0.5">{e.pointerType}</td>
                    <td className="px-1 py-0.5 text-slate-300">{e.pointerId}</td>
                    <td className="px-1 py-0.5 text-slate-300">
                      {e.pressure === null ? '-' : e.pressure.toFixed(2)}
                    </td>
                    <td className="px-1 py-0.5 text-slate-300">
                      {e.buttons === null ? '-' : e.buttons}
                    </td>
                    <td className="px-1 py-0.5 text-slate-200">
                      {typeof e.moves === 'number' ? `${e.moves}/${e.coalesced ?? 0}` : '-'}
                    </td>
                    <td className="px-1 py-0.5 text-slate-300">
                      {e.downTs !== undefined || e.firstMoveTs !== undefined || e.upTs !== undefined
                        ? `${fmtOpt(e.downTs)}/${fmtOpt(e.firstMoveTs)}/${fmtOpt(e.upTs)}`
                        : fmtOpt(e.eventTs)}
                    </td>
                    <td className="px-1 py-0.5 text-slate-200">{e.endedBy ?? e.handler}</td>
                    <td className="px-1 py-0.5">
                      {typeof e.points === 'number' ? (
                        <span className={e.lowPoints ? 'text-rose-300 font-bold' : ''}>
                          {e.points}pts
                        </span>
                      ) : (
                        ''
                      )}
                      {typeof e.points === 'number' && e.note ? ' ' : ''}
                      {e.note ?? ''}
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </>
          )}
        </div>
      )}
      {showBareTest && <BarePenTestOverlay onClose={() => setShowBareTest(false)} />}
    </div>
  );
};
