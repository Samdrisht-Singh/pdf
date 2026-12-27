export type PenDebugEventName =
  | 'pointerdown'
  | 'pointerup'
  | 'pointercancel'
  | 'lostpointercapture'
  | 'stroke-saved';

export interface PenDebugEntry {
  seq: number;
  ts: number;
  dt: number;
  event: PenDebugEventName;
  pointerType: string;
  pointerId: number;
  pressure: number | null;
  buttons: number | null;
  handler: string;
  points?: number;
  note?: string;
}

type PointerLikeEvent = {
  pointerType?: string;
  pointerId?: number;
  pressure?: number;
  buttons?: number;
  timeStamp?: number;
};

const MAX_ENTRIES = 50;

let cachedEnabled: boolean | null = null;
let cachedSearch: string | null = null;
let seqCounter = 0;
let lastTimestamp: number | null = null;
let entries: PenDebugEntry[] = [];
let rafPending = false;

const listeners = new Set<() => void>();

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
  return cachedEnabled;
}

function scheduleNotify(): void {
  if (rafPending || typeof window === 'undefined') return;
  rafPending = true;
  window.requestAnimationFrame(() => {
    rafPending = false;
    listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore listener errors
      }
    });
  });
}

function pushEntry(partial: Omit<PenDebugEntry, 'seq' | 'ts' | 'dt'>): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const dt = lastTimestamp === null ? 0 : Math.max(0, Math.round((now - lastTimestamp) * 10) / 10);
  lastTimestamp = now;
  seqCounter += 1;

  const entry: PenDebugEntry = {
    seq: seqCounter,
    ts: Math.round(now * 10) / 10,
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
  event: Exclude<PenDebugEventName, 'stroke-saved'>,
  ev: PointerLikeEvent,
  handler: string,
  extra?: {points?: number; note?: string}
): void {
  if (!isPenDebugEnabled()) return;
  pushEntry({
    event,
    pointerType: typeof ev.pointerType === 'string' ? ev.pointerType : '?',
    pointerId: typeof ev.pointerId === 'number' ? ev.pointerId : -1,
    pressure:
      typeof ev.pressure === 'number' && Number.isFinite(ev.pressure)
        ? Math.round(ev.pressure * 1000) / 1000
        : null,
    buttons:
      typeof ev.buttons === 'number' && Number.isFinite(ev.buttons)
        ? ev.buttons
        : null,
    handler,
    points: extra?.points,
    note: extra?.note,
  });
}

export function recordPenDebugStroke(
  handler: string,
  pointerType: string,
  pointerId: number,
  points: number,
  note?: string
): void {
  if (!isPenDebugEnabled()) return;
  pushEntry({
    event: 'stroke-saved',
    pointerType,
    pointerId,
    pressure: null,
    buttons: null,
    handler,
    points,
    note,
  });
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
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function formatPenDebugLog(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown';
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const header = [
    `FolioForge Pen Debug Log (last ${entries.length}/${MAX_ENTRIES} events)`,
    `dpr=${dpr} ua=${ua}`,
    'seq | +dt_ms | event | pointerType | pointerId | pressure | buttons | handler | points | note',
  ];
  const rows = entries.map((e) => {
    const pStr = e.pressure === null ? '-' : e.pressure.toFixed(3);
    const bStr = e.buttons === null ? '-' : String(e.buttons);
    const ptsStr = typeof e.points === 'number' ? String(e.points) : '-';
    const noteStr = e.note ? e.note : '-';
    return `${e.seq} | +${e.dt.toFixed(1)}ms | ${e.event} | ${e.pointerType} | ${e.pointerId} | ${pStr} | ${bStr} | ${e.handler} | ${ptsStr} | ${noteStr}`;
  });
  return [...header, ...rows].join('\n');
}
