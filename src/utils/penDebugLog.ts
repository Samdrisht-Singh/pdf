export type PenDebugEventName =
  | 'pointerdown'
  | 'pointerup'
  | 'pointercancel'
  | 'lostpointercapture'
  | 'stroke-saved'
  | 'longtask'
  | 'canvas-metrics';

export interface InkCanvasMetrics {
  key: string;
  cssW: number;
  cssH: number;
  backingW: number;
  backingH: number;
  dpr: number;
  effectiveDpr: number;
  tileX: number;
  tileY: number;
  tileW: number;
  tileH: number;
  isTiled: boolean;
  pageW: number;
  pageH: number;
}

export interface PenDebugEntry {
  seq: number;
  ts: number;
  dt: number;
  event: PenDebugEventName;
  pointerType: string;
  pointerId: number;
  pressure: number | null;
  buttons: number | null;
  eventTs: number | null;
  handler: string;
  points?: number;
  moves?: number;
  coalesced?: number;
  downTs?: number | null;
  firstMoveTs?: number | null;
  upTs?: number | null;
  endedBy?: string;
  lowPoints?: boolean;
  durationMs?: number;
  note?: string;
}

type PointerLikeEvent = {
  pointerType?: string;
  pointerId?: number;
  pressure?: number;
  buttons?: number;
  timeStamp?: number;
};

interface StrokeTracker {
  pointerId: number;
  pointerType: string;
  downTs: number | null;
  downPressure: number | null;
  downButtons: number | null;
  firstMoveTs: number | null;
  firstMovePressure: number | null;
  firstMoveButtons: number | null;
  moveCount: number;
  coalescedCount: number;
  lastUpTs: number | null;
  endedBy: string | null;
}

const MAX_ENTRIES = 200;

let cachedEnabled: boolean | null = null;
let cachedSearch: string | null = null;
let seqCounter = 0;
let lastTimestamp: number | null = null;
let entries: PenDebugEntry[] = [];
let notifyTimer: number | null = null;
let longTaskObserverStarted = false;

const activeTrackers = new Map<number, StrokeTracker>();
const canvasMetricsMap = new Map<string, InkCanvasMetrics>();
let latestCanvasMetrics: InkCanvasMetrics | null = null;

const listeners = new Set<() => void>();

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function toNumOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function isPenDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const search = window.location.search || '';
  if (cachedEnabled !== null && cachedSearch === search) {
    return cachedEnabled;
  }
  cachedSearch = search;
  try {
    cachedEnabled = new URLSearchParams(search).get('pendebug') === '1';
  } catch {
    cachedEnabled = false;
  }
  if (cachedEnabled) {
    ensureLongTaskObserver();
  }
  return cachedEnabled;
}

function ensureLongTaskObserver(): void {
  if (longTaskObserverStarted || typeof window === 'undefined') return;
  if (typeof PerformanceObserver === 'undefined') return;
  longTaskObserverStarted = true;
  try {
    const supported = PerformanceObserver.supportedEntryTypes ?? [];
    if (!supported.includes('longtask')) return;
    const observer = new PerformanceObserver((list) => {
      if (!isPenDebugEnabled()) return;
      for (const item of list.getEntries()) {
        if (item.duration >= 50) {
          pushEntry({
            event: 'longtask',
            pointerType: '-',
            pointerId: -1,
            pressure: null,
            buttons: null,
            eventTs: round1(item.startTime),
            handler: 'MainThread',
            durationMs: round1(item.duration),
            note: `${round1(item.duration)}ms task >50ms`,
          });
        }
      }
    });
    observer.observe({type: 'longtask', buffered: false});
  } catch {
    // Long Task API unavailable in this browser
  }
}

const NOTIFY_THROTTLE_MS = 250;

function scheduleNotify(): void {
  if (notifyTimer !== null || typeof window === 'undefined') return;
  notifyTimer = window.setTimeout(() => {
    notifyTimer = null;
    listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore listener errors
      }
    });
  }, NOTIFY_THROTTLE_MS);
}

function pushEntry(partial: Omit<PenDebugEntry, 'seq' | 'ts' | 'dt'>): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const dt = lastTimestamp === null ? 0 : Math.max(0, round1(now - lastTimestamp));
  lastTimestamp = now;
  seqCounter += 1;

  const entry: PenDebugEntry = {
    seq: seqCounter,
    ts: round1(now),
    dt,
    ...partial,
  };

  entries.push(entry);
  if (entries.length > MAX_ENTRIES) {
    entries = entries.slice(entries.length - MAX_ENTRIES);
  }
  scheduleNotify();
}

export function recordPenDebugEvent(
  event: 'pointerdown' | 'pointerup' | 'pointercancel' | 'lostpointercapture',
  ev: PointerLikeEvent,
  handler: string,
  extra?: {points?: number; note?: string; endedBy?: string}
): void {
  if (!isPenDebugEnabled()) return;

  const pointerType = typeof ev.pointerType === 'string' ? ev.pointerType : '?';
  const pointerId = typeof ev.pointerId === 'number' ? ev.pointerId : -1;
  const pressureRaw = toNumOrNull(ev.pressure);
  const pressure = pressureRaw === null ? null : round3(pressureRaw);
  const buttons = toNumOrNull(ev.buttons);
  const eventTsRaw = toNumOrNull(ev.timeStamp);
  const eventTs = eventTsRaw === null ? null : round1(eventTsRaw);

  if (event === 'pointerdown') {
    activeTrackers.set(pointerId, {
      pointerId,
      pointerType,
      downTs: eventTs,
      downPressure: pressure,
      downButtons: buttons,
      firstMoveTs: null,
      firstMovePressure: null,
      firstMoveButtons: null,
      moveCount: 0,
      coalescedCount: 0,
      lastUpTs: null,
      endedBy: null,
    });
  }

  const tr = activeTrackers.get(pointerId);
  const endedBy = extra?.endedBy ?? (event !== 'pointerdown' ? `${handler}:${event}` : undefined);
  if (tr && event !== 'pointerdown') {
    tr.lastUpTs = eventTs;
    if (!tr.endedBy && endedBy) tr.endedBy = endedBy;
  }

  pushEntry({
    event,
    pointerType,
    pointerId,
    pressure,
    buttons,
    eventTs,
    handler,
    points: extra?.points,
    moves: tr && event !== 'pointerdown' ? tr.moveCount : undefined,
    coalesced: tr && event !== 'pointerdown' ? tr.coalescedCount : undefined,
    downTs: tr?.downTs ?? null,
    firstMoveTs: tr && event !== 'pointerdown' ? tr.firstMoveTs : null,
    upTs: event !== 'pointerdown' ? eventTs : null,
    endedBy,
    note: extra?.note,
  });
}

export function recordPenDebugMove(
  ev: PointerLikeEvent,
  coalescedCount: number,
  _handler: string
): void {
  if (!isPenDebugEnabled()) return;
  const pointerId = typeof ev.pointerId === 'number' ? ev.pointerId : -1;
  const tr = activeTrackers.get(pointerId);
  if (!tr) return;
  tr.moveCount += 1;
  tr.coalescedCount += Math.max(1, coalescedCount);
  if (tr.firstMoveTs === null) {
    const rawTs = toNumOrNull(ev.timeStamp);
    tr.firstMoveTs = rawTs === null ? null : round1(rawTs);
    const pRaw = toNumOrNull(ev.pressure);
    tr.firstMovePressure = pRaw === null ? null : round3(pRaw);
    tr.firstMoveButtons = toNumOrNull(ev.buttons);
  }
}

export function recordPenDebugStroke(
  handler: string,
  pointerType: string,
  pointerId: number,
  points: number,
  note?: string,
  endedBy?: string
): void {
  if (!isPenDebugEnabled()) return;
  const tr = activeTrackers.get(pointerId);
  const lowPoints = points < 3;
  pushEntry({
    event: 'stroke-saved',
    pointerType,
    pointerId,
    pressure: tr?.downPressure ?? null,
    buttons: tr?.downButtons ?? null,
    eventTs: tr?.lastUpTs ?? null,
    handler,
    points,
    moves: tr?.moveCount ?? 0,
    coalesced: tr?.coalescedCount ?? 0,
    downTs: tr?.downTs ?? null,
    firstMoveTs: tr?.firstMoveTs ?? null,
    upTs: tr?.lastUpTs ?? null,
    endedBy: endedBy ?? tr?.endedBy ?? handler,
    lowPoints,
    note,
  });
  activeTrackers.delete(pointerId);
}

export function recordInkCanvasMetrics(metrics: InkCanvasMetrics): void {
  if (!isPenDebugEnabled()) return;
  const prev = canvasMetricsMap.get(metrics.key);
  const changed =
    !prev ||
    Math.abs(prev.cssW - metrics.cssW) > 1 ||
    Math.abs(prev.cssH - metrics.cssH) > 1 ||
    prev.backingW !== metrics.backingW ||
    prev.backingH !== metrics.backingH ||
    Math.abs(prev.effectiveDpr - metrics.effectiveDpr) > 0.01 ||
    prev.isTiled !== metrics.isTiled ||
    Math.abs(prev.tileX - metrics.tileX) > 4 ||
    Math.abs(prev.tileY - metrics.tileY) > 4;

  canvasMetricsMap.set(metrics.key, metrics);
  latestCanvasMetrics = metrics;

  if (changed) {
    const mode = metrics.isTiled
      ? `tile(${Math.round(metrics.tileX)},${Math.round(metrics.tileY)} ${Math.round(metrics.tileW)}x${Math.round(metrics.tileH)})`
      : 'full';
    pushEntry({
      event: 'canvas-metrics',
      pointerType: '-',
      pointerId: -1,
      pressure: null,
      buttons: null,
      eventTs: null,
      handler: metrics.key,
      note: `css=${Math.round(metrics.cssW)}x${Math.round(metrics.cssH)} backing=${metrics.backingW}x${metrics.backingH} effDPR=${metrics.effectiveDpr.toFixed(3)} dpr=${metrics.dpr} ${mode} page=${Math.round(metrics.pageW)}x${Math.round(metrics.pageH)}`,
    });
  }
}

export function getLatestInkCanvasMetrics(): InkCanvasMetrics | null {
  return latestCanvasMetrics;
}

export function getPenDebugEntries(): PenDebugEntry[] {
  return entries.slice();
}

export function subscribePenDebugLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function clearPenDebugLog(): void {
  entries = [];
  seqCounter = 0;
  lastTimestamp = null;
  activeTrackers.clear();
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

function fmtNum(v: number | null | undefined, digits = 1): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(digits) : '-';
}

export function formatPenDebugLog(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown';
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const header = [
    `FolioForge Pen Debug Log (last ${entries.length}/${MAX_ENTRIES} events)`,
    `dpr=${dpr} ua=${ua}`,
  ];
  if (latestCanvasMetrics) {
    const m = latestCanvasMetrics;
    header.push(
      `latestCanvas=${m.key} page=${Math.round(m.pageW)}x${Math.round(m.pageH)} css=${Math.round(m.cssW)}x${Math.round(m.cssH)} backing=${m.backingW}x${m.backingH} effDPR=${m.effectiveDpr.toFixed(3)} dpr=${m.dpr} tiled=${m.isTiled}`
    );
  }
  header.push(
    'seq | +dt_ms | event | type | id | p | btn | evTs | moves/coal | downTs/1stMoveTs/upTs | endedBy | handler | pts | note'
  );
  const rows = entries.map((e) => {
    const pStr = e.pressure === null ? '-' : e.pressure.toFixed(3);
    const bStr = e.buttons === null ? '-' : String(e.buttons);
    const mcStr =
      typeof e.moves === 'number' ? `${e.moves}/${e.coalesced ?? 0}` : '-';
    const tsStr =
      e.downTs !== undefined || e.firstMoveTs !== undefined || e.upTs !== undefined
        ? `${fmtNum(e.downTs)}/${fmtNum(e.firstMoveTs)}/${fmtNum(e.upTs)}`
        : '-';
    const ptsStr = typeof e.points === 'number' ? String(e.points) : '-';
    const lowTag = e.lowPoints ? ' [LOW<3pts]' : '';
    const noteStr = `${e.note ?? ''}${lowTag}`.trim() || '-';
    return `${e.seq} | +${e.dt.toFixed(1)}ms | ${e.event} | ${e.pointerType} | ${e.pointerId} | ${pStr} | ${bStr} | ${fmtNum(e.eventTs)} | ${mcStr} | ${tsStr} | ${e.endedBy ?? '-'} | ${e.handler} | ${ptsStr} | ${noteStr}`;
  });
  return [...header, ...rows].join('\n');
}
