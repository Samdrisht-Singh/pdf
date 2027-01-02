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
  upTs: number;
  durMs: number;
  moves: number;
  coal: number;
  maxDist: number;
  ended: string;
  gapFromPrevId: number;
  isDot: boolean;
  startX: number;
  startY: number;
  touchSessionId: number | null;
}

interface BareTouchSession {
  seq: number;
  touchId: number;
  startTs: number;
  endTs: number | null;
  ended: string | null;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  maxDist: number;
  lastMoveTs: number | null;
  moveTimestamps: number[];
  maxForce: number;
  touchType: string;
}

interface BareTimelineEvent {
  ts: number;
  dt: number;
  source: 'ptr' | 'touch';
  event: string;
  id: number;
  touches: string;
  x: number;
  y: number;
  force: number;
  meta: string;
}

interface DotTouchVerdict {
  status: 'YES' | 'NO' | 'NO-TOUCH';
  duringMoves: number;
  afterMoves: number;
  sessionDurMs: number | null;
  sessionMaxDist: number | null;
  sessionEnded: string;
  maxForce: number | null;
  touchType: string;
  touchId: number | null;
  reason: string;
}

const MAX_TIMELINE_EVENTS = 400;

function readTouchType(t: Touch): string {
  const ext = t as Touch & {touchType?: string};
  return typeof ext.touchType === 'string' && ext.touchType ? ext.touchType : '-';
}

function evaluateDotTouch(
  stroke: BareStrokeLog,
  nextStrokeDownTs: number | null,
  sessions: BareTouchSession[],
  timeline: BareTimelineEvent[]
): DotTouchVerdict {
  const windowEnd =
    nextStrokeDownTs !== null
      ? Math.min(nextStrokeDownTs, stroke.downTs + 1000)
      : stroke.downTs + 1000;

  let session: BareTouchSession | null = null;
  if (stroke.touchSessionId !== null) {
    session = sessions.find((s) => s.seq === stroke.touchSessionId) ?? null;
  }
  if (!session) {
    let bestDelta = Infinity;
    for (const s of sessions) {
      const overlaps =
        s.startTs <= stroke.upTs + 25 && (s.endTs === null || s.endTs >= stroke.downTs - 25);
      const delta = Math.abs(s.startTs - stroke.downTs);
      if ((overlaps || delta <= 35) && delta < bestDelta) {
        bestDelta = delta;
        session = s;
      }
    }
  }

  let duringMoves = 0;
  let afterMoves = 0;
  if (session) {
    for (const mts of session.moveTimestamps) {
      if (mts >= stroke.downTs - 2 && mts <= stroke.upTs + 1) {
        duringMoves += 1;
      } else if (mts > stroke.upTs + 1 && mts <= windowEnd) {
        afterMoves += 1;
      }
    }
  } else {
    for (const ev of timeline) {
      if (ev.source !== 'touch' || ev.event !== 'touchmove') continue;
      if (ev.ts >= stroke.downTs - 2 && ev.ts <= stroke.upTs + 1) {
        duringMoves += 1;
      } else if (ev.ts > stroke.upTs + 1 && ev.ts <= windowEnd) {
        afterMoves += 1;
      }
    }
  }

  if (!session && duringMoves === 0 && afterMoves === 0) {
    return {
      status: 'NO-TOUCH',
      duringMoves: 0,
      afterMoves: 0,
      sessionDurMs: null,
      sessionMaxDist: null,
      sessionEnded: '-',
      maxForce: null,
      touchType: '-',
      touchId: null,
      reason: 'no overlapping touch events',
    };
  }

  const sessionDurMs =
    session && session.endTs !== null ? Math.max(0, session.endTs - session.startTs) : null;
  const sessionMaxDist = session ? session.maxDist : null;
  const sessionEnded = session ? (session.ended ?? 'open') : '-';

  const continuedAfterUp = afterMoves > 0;
  const movedMoreThanPtr = sessionMaxDist !== null && sessionMaxDist > Math.max(5, stroke.maxDist + 3);
  const stayedDownLonger = sessionDurMs !== null && sessionDurMs > stroke.durMs + 25;
  const stillOpen = session !== null && session.endTs === null;

  const reasons: string[] = [];
  if (continuedAfterUp) reasons.push(`+${afterMoves} touchmove after up`);
  if (movedMoreThanPtr && sessionMaxDist !== null) {
    reasons.push(`touch moved ${sessionMaxDist.toFixed(1)}px vs ptr ${stroke.maxDist.toFixed(1)}px`);
  }
  if (stayedDownLonger && sessionDurMs !== null) {
    reasons.push(`touch lasted ${sessionDurMs.toFixed(1)}ms vs ptr ${stroke.durMs.toFixed(1)}ms`);
  }
  if (stillOpen) reasons.push('touch still open');

  const keptMoving = continuedAfterUp || movedMoreThanPtr || stayedDownLonger;

  return {
    status: keptMoving ? 'YES' : 'NO',
    duringMoves,
    afterMoves,
    sessionDurMs,
    sessionMaxDist,
    sessionEnded,
    maxForce: session ? session.maxForce : null,
    touchType: session ? session.touchType : '-',
    touchId: session ? session.touchId : null,
    reason: keptMoving
      ? reasons.join(', ')
      : `touch stopped with ptr (${duringMoves}mv, ${sessionDurMs !== null ? `${sessionDurMs.toFixed(1)}ms` : 'open'}, ${sessionMaxDist !== null ? `${sessionMaxDist.toFixed(1)}px` : '-'})`,
  };
}

const BarePenTestOverlay: React.FC<{onClose: () => void}> = ({onClose}) => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const useCaptureRef = React.useRef(true);
  const [useCapture, setUseCapture] = useState(true);
  const [summary, setSummary] = useState(
    'Write with pen below — blue=pointer, amber=touch, red=dot (<20ms or <=2 moves). Non-passive touch listeners with preventDefault.'
  );
  const [copied, setCopied] = useState(false);
  const logsRef = React.useRef<BareStrokeLog[]>([]);
  const touchSessionsRef = React.useRef<BareTouchSession[]>([]);
  const activeTouchSessionsRef = React.useRef<Map<number, BareTouchSession>>(new Map());
  const touchSeqRef = React.useRef(0);
  const touchCountsRef = React.useRef({start: 0, move: 0, end: 0, cancel: 0});
  const timelineRef = React.useRef<BareTimelineEvent[]>([]);
  const lastTimelineTsRef = React.useRef<number | null>(null);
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
    touchSessionId: number | null;
  } | null>(null);
  const lastPenIdRef = React.useRef<number | null>(null);

  const pushTimeline = (
    ts: number,
    source: 'ptr' | 'touch',
    event: string,
    id: number,
    touches: string,
    x: number,
    y: number,
    force: number,
    meta: string
  ) => {
    const dt = lastTimelineTsRef.current === null ? 0 : Math.max(0, ts - lastTimelineTsRef.current);
    lastTimelineTsRef.current = ts;
    const arr = timelineRef.current;
    arr.push({ts, dt, source, event, id, touches, x, y, force, meta});
    if (arr.length > MAX_TIMELINE_EVENTS) {
      arr.splice(0, arr.length - MAX_TIMELINE_EVENTS);
    }
  };

  const updateSummary = () => {
    const logs = logsRef.current;
    const penLogs = logs.filter((l) => l.type === 'pen');
    const dotIndices = penLogs
      .map((l, idx) => ({l, idx}))
      .filter(({l}) => l.isDot);
    let touchYes = 0;
    let touchNo = 0;
    let touchNone = 0;
    for (const {l, idx} of dotIndices) {
      const next = penLogs[idx + 1]?.downTs ?? null;
      const v = evaluateDotTouch(l, next, touchSessionsRef.current, timelineRef.current);
      if (v.status === 'YES') touchYes += 1;
      else if (v.status === 'NO') touchNo += 1;
      else touchNone += 1;
    }
    const skipped = penLogs.filter((l) => l.gapFromPrevId > 1).length;
    const tc = touchCountsRef.current;
    const last = penLogs[penLogs.length - 1];
    setSummary(
      `pen=${penLogs.length} dots=${dotIndices.length} (touchKeptMoving: YES=${touchYes} NO=${touchNo} NO-TOUCH=${touchNone}) idSkips=${skipped} | touch(s/m/e/c)=${tc.start}/${tc.move}/${tc.end}/${tc.cancel}` +
        (last
          ? ` | last: id=${last.id} dur=${last.durMs.toFixed(1)}ms mv/coal=${last.moves}/${last.coal} dist=${last.maxDist.toFixed(1)}px ${last.ended}`
          : '')
    );
  };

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getPrimaryTouch = (e: TouchEvent): Touch | null =>
      e.changedTouches.length > 0
        ? e.changedTouches[0]
        : e.touches.length > 0
          ? e.touches[0]
          : null;

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      touchCountsRef.current.start += 1;
      const rect = canvas.getBoundingClientRect();
      const ctx = canvas.getContext('2d');
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        const x = t.clientX - rect.left;
        const y = t.clientY - rect.top;
        const force = typeof t.force === 'number' ? t.force : 0;
        const touchType = readTouchType(t);
        const seq = ++touchSeqRef.current;
        const session: BareTouchSession = {
          seq,
          touchId: t.identifier,
          startTs: e.timeStamp,
          endTs: null,
          ended: null,
          startX: x,
          startY: y,
          lastX: x,
          lastY: y,
          maxDist: 0,
          lastMoveTs: null,
          moveTimestamps: [],
          maxForce: force,
          touchType,
        };
        touchSessionsRef.current.push(session);
        activeTouchSessionsRef.current.set(t.identifier, session);
        if (activeRef.current && activeRef.current.touchSessionId === null) {
          activeRef.current.touchSessionId = seq;
        }
        pushTimeline(
          e.timeStamp,
          'touch',
          'touchstart',
          t.identifier,
          `${e.touches.length}/${e.changedTouches.length}`,
          x,
          y,
          force,
          `tt=${touchType} s#${seq}`
        );
        if (ctx) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.55)';
          ctx.beginPath();
          ctx.arc(x, y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (e.changedTouches.length === 0) {
        const t = getPrimaryTouch(e);
        pushTimeline(
          e.timeStamp,
          'touch',
          'touchstart',
          t ? t.identifier : -1,
          `${e.touches.length}/${e.changedTouches.length}`,
          0,
          0,
          0,
          'empty'
        );
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      touchCountsRef.current.move += 1;
      const rect = canvas.getBoundingClientRect();
      const ctx = canvas.getContext('2d');
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        const x = t.clientX - rect.left;
        const y = t.clientY - rect.top;
        const force = typeof t.force === 'number' ? t.force : 0;
        const touchType = readTouchType(t);
        const session = activeTouchSessionsRef.current.get(t.identifier);
        if (session) {
          const d = Math.hypot(x - session.startX, y - session.startY);
          if (d > session.maxDist) session.maxDist = d;
          if (force > session.maxForce) session.maxForce = force;
          session.lastMoveTs = e.timeStamp;
          session.moveTimestamps.push(e.timeStamp);
          if (ctx) {
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(session.lastX, session.lastY);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          session.lastX = x;
          session.lastY = y;
        }
        pushTimeline(
          e.timeStamp,
          'touch',
          'touchmove',
          t.identifier,
          `${e.touches.length}/${e.changedTouches.length}`,
          x,
          y,
          force,
          `tt=${touchType}${session ? ` s#${session.seq}` : ''}`
        );
      }
    };

    const onTouchFinish = (e: TouchEvent, kind: 'touchend' | 'touchcancel') => {
      e.preventDefault();
      e.stopPropagation();
      if (kind === 'touchend') touchCountsRef.current.end += 1;
      else touchCountsRef.current.cancel += 1;
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        const x = t.clientX - rect.left;
        const y = t.clientY - rect.top;
        const force = typeof t.force === 'number' ? t.force : 0;
        const touchType = readTouchType(t);
        const session = activeTouchSessionsRef.current.get(t.identifier);
        if (session) {
          const d = Math.hypot(x - session.startX, y - session.startY);
          if (d > session.maxDist) session.maxDist = d;
          if (force > session.maxForce) session.maxForce = force;
          session.endTs = e.timeStamp;
          session.ended = kind === 'touchend' ? 'end' : 'cancel';
          activeTouchSessionsRef.current.delete(t.identifier);
        }
        pushTimeline(
          e.timeStamp,
          'touch',
          kind,
          t.identifier,
          `${e.touches.length}/${e.changedTouches.length}`,
          x,
          y,
          force,
          `tt=${touchType}${session ? ` s#${session.seq} mv=${session.moveTimestamps.length} d=${session.maxDist.toFixed(1)}` : ''}`
        );
      }
      updateSummary();
    };

    const onTouchEnd = (e: TouchEvent) => onTouchFinish(e, 'touchend');
    const onTouchCancel = (e: TouchEvent) => onTouchFinish(e, 'touchcancel');

    const opts: AddEventListenerOptions = {passive: false};
    canvas.addEventListener('touchstart', onTouchStart, opts);
    canvas.addEventListener('touchmove', onTouchMove, opts);
    canvas.addEventListener('touchend', onTouchEnd, opts);
    canvas.addEventListener('touchcancel', onTouchCancel, opts);
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart, opts);
      canvas.removeEventListener('touchmove', onTouchMove, opts);
      canvas.removeEventListener('touchend', onTouchEnd, opts);
      canvas.removeEventListener('touchcancel', onTouchCancel, opts);
    };
  }, []);

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pushTimeline(
      e.timeStamp,
      'ptr',
      'pointerdown',
      e.pointerId,
      '-',
      x,
      y,
      e.pressure,
      `${e.pointerType} btn=${e.buttons}`
    );
    if (e.pointerType !== 'pen' && e.pointerType !== 'mouse') return;
    if (useCaptureRef.current) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    let touchSessionId: number | null = null;
    for (const s of activeTouchSessionsRef.current.values()) {
      if (Math.abs(e.timeStamp - s.startTs) <= 35) {
        touchSessionId = s.seq;
        break;
      }
    }
    if (touchSessionId === null) {
      const recent = touchSessionsRef.current[touchSessionsRef.current.length - 1];
      if (recent && Math.abs(e.timeStamp - recent.startTs) <= 25) {
        touchSessionId = recent.seq;
      }
    }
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
      touchSessionId,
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
    pushTimeline(
      e.timeStamp,
      'ptr',
      'pointermove',
      e.pointerId,
      '-',
      a.lastX,
      a.lastY,
      e.pressure,
      `${e.pointerType} btn=${e.buttons} coal=${pts.length}`
    );
  };

  const handleEnd = (e: React.PointerEvent<HTMLCanvasElement>, ended: string) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pushTimeline(
      e.timeStamp,
      'ptr',
      ended === 'up' ? 'pointerup' : 'pointercancel',
      e.pointerId,
      '-',
      x,
      y,
      e.pressure,
      `${e.pointerType} btn=${e.buttons}`
    );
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
    const isDot = durMs < 20 || a.moves <= 2;
    const gap =
      a.type === 'pen' && lastPenIdRef.current !== null ? a.id - lastPenIdRef.current : 1;
    if (a.type === 'pen') lastPenIdRef.current = a.id;
    logsRef.current.push({
      id: a.id,
      type: a.type,
      downTs: a.downTs,
      upTs: e.timeStamp,
      durMs,
      moves: a.moves,
      coal: a.coal,
      maxDist: a.maxDist,
      ended,
      gapFromPrevId: gap,
      isDot,
      startX: a.startX,
      startY: a.startY,
      touchSessionId: a.touchSessionId,
    });
    if (isDot) {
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
    const logs = logsRef.current;
    const penLogs = logs.filter((l) => l.type === 'pen');
    const tc = touchCountsRef.current;
    const verdicts = logs.map((l) => {
      if (!l.isDot) return null;
      const penIdx = penLogs.indexOf(l);
      const nextDown = penIdx >= 0 ? (penLogs[penIdx + 1]?.downTs ?? null) : null;
      return evaluateDotTouch(l, nextDown, touchSessionsRef.current, timelineRef.current);
    });
    const dotVerdicts = verdicts.filter((v): v is DotTouchVerdict => v !== null);
    const yesCount = dotVerdicts.filter((v) => v.status === 'YES').length;
    const noCount = dotVerdicts.filter((v) => v.status === 'NO').length;
    const noneCount = dotVerdicts.filter((v) => v.status === 'NO-TOUCH').length;

    const header = [
      `BareCanvasTest capture=${useCapture} touchPassive=false touchPreventDefault=true dpr=${window.devicePixelRatio || 1} ua=${navigator.userAgent}`,
      `summary: pen=${penLogs.length} dots=${dotVerdicts.length} touchKeptMoving(YES=${yesCount} NO=${noCount} NO-TOUCH=${noneCount}) touchCounts(s/m/e/c)=${tc.start}/${tc.move}/${tc.end}/${tc.cancel}`,
      '',
      '=== STROKES ===',
      'id | type | gapId | durMs | moves/coal | maxDistPx | ended | downTs | dot | touchKeptMoving | tDuring/tAfter | tSessDurMs | tMaxDistPx | tEnd | tMaxForce',
    ];
    const strokeRows = logs.map((l, i) => {
      const v = verdicts[i];
      if (!v) {
        return `${l.id} | ${l.type} | ${l.gapFromPrevId} | ${l.durMs.toFixed(1)} | ${l.moves}/${l.coal} | ${l.maxDist.toFixed(1)} | ${l.ended} | ${l.downTs.toFixed(1)} | - | - | - | - | - | - | -`;
      }
      return `${l.id} | ${l.type} | ${l.gapFromPrevId} | ${l.durMs.toFixed(1)} | ${l.moves}/${l.coal} | ${l.maxDist.toFixed(1)} | ${l.ended} | ${l.downTs.toFixed(1)} | DOT | ${v.status} | ${v.duringMoves}/${v.afterMoves} | ${v.sessionDurMs !== null ? v.sessionDurMs.toFixed(1) : 'open'} | ${v.sessionMaxDist !== null ? v.sessionMaxDist.toFixed(1) : '-'} | ${v.sessionEnded} | ${v.maxForce !== null ? v.maxForce.toFixed(3) : '-'}`;
    });

    const dotHeader = ['', '=== DOTS DETAIL (did touch keep receiving movement?) ==='];
    const dotRows =
      dotVerdicts.length === 0
        ? ['(none)']
        : logs
            .map((l, i) => {
              const v = verdicts[i];
              if (!v) return null;
              return `id=${l.id} downTs=${l.downTs.toFixed(1)} ptr(${l.durMs.toFixed(1)}ms ${l.moves}/${l.coal} ${l.maxDist.toFixed(1)}px ${l.ended}) -> touchKeptMoving=${v.status} [tid=${v.touchId ?? '-'} tt=${v.touchType}] ${v.reason}`;
            })
            .filter((row): row is string => row !== null);

    const timelineHeader = [
      '',
      `=== INTERLEAVED POINTER + TOUCH TIMELINE (last ${timelineRef.current.length}/${MAX_TIMELINE_EVENTS} events) ===`,
      'ts | +dt | src | event | id | touches/chg | x,y | force/p | meta',
    ];
    const timelineRows = timelineRef.current.map(
      (ev) =>
        `${ev.ts.toFixed(1)} | +${ev.dt.toFixed(1)} | ${ev.source} | ${ev.event} | ${ev.id} | ${ev.touches} | ${ev.x.toFixed(1)},${ev.y.toFixed(1)} | ${ev.force.toFixed(3)} | ${ev.meta}`
    );

    const text = [
      ...header,
      ...strokeRows,
      ...dotHeader,
      ...dotRows,
      ...timelineHeader,
      ...timelineRows,
    ].join('\n');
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
    touchSessionsRef.current = [];
    activeTouchSessionsRef.current.clear();
    touchSeqRef.current = 0;
    touchCountsRef.current = {start: 0, move: 0, end: 0, cancel: 0};
    timelineRef.current = [];
    lastTimelineTsRef.current = null;
    activeRef.current = null;
    lastPenIdRef.current = null;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    setSummary('Cleared — write with pen below (blue=pointer, amber=touch, red=dot).');
  };

  return (
    <div
      data-pen-debug-panel="true"
      className="fixed inset-0 z-[120] bg-white flex flex-col select-none ff-view-fade"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900 text-slate-100 text-[11px] font-sans">
        <div className="flex items-center gap-3">
          <span className="font-semibold">Bare Pen + Touch Canvas Test</span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={useCapture}
              onChange={(e) => setUseCapture(e.target.checked)}
            />
            setPointerCapture
          </label>
          <span className="text-amber-300 text-[10px]">
            touch: passive=false, preventDefault
          </span>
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
        {summary}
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
