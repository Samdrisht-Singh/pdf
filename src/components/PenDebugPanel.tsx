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
  return 'border-b border-slate-800/70 hover:bg-slate-800/60';
}

function fmtOpt(v: number | null | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : '-';
}

export const PenDebugPanel: React.FC = () => {
  const enabled = isPenDebugEnabled();
  const [entries, setEntries] = useState<PenDebugEntry[]>(() =>
    enabled ? getPenDebugEntries() : []
  );
  const [metrics, setMetrics] = useState<InkCanvasMetrics | null>(() =>
    enabled ? getLatestInkCanvasMetrics() : null
  );
  const [collapsed, setCollapsed] = useState(false);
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
    </div>
  );
};
