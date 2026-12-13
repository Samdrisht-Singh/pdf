export type FocusOverlayMode = 'off' | 'ruler' | 'spotlight';

export type AmbientChannelId =
  | 'rain'
  | 'cafe'
  | 'white'
  | 'brown'
  | 'fireplace'
  | 'forest'
  | 'library';

export interface AmbientChannelMeta {
  id: AmbientChannelId;
  label: string;
  description: string;
  sourceLicence: string;
}

export const AMBIENT_CHANNELS: AmbientChannelMeta[] = [
  {
    id: 'rain',
    label: 'Rain',
    description: 'Soft rainfall on window glass',
    sourceLicence: 'Browser Web Audio synthesis (MIT / ₹0 local)',
  },
  {
    id: 'cafe',
    label: 'Café',
    description: 'Warm distant café murmur',
    sourceLicence: 'Browser Web Audio synthesis (MIT / ₹0 local)',
  },
  {
    id: 'white',
    label: 'White Noise',
    description: 'Steady even masking noise',
    sourceLicence: 'Browser Web Audio synthesis (MIT / ₹0 local)',
  },
  {
    id: 'brown',
    label: 'Brown Noise',
    description: 'Deep calming low-frequency rumble',
    sourceLicence: 'Browser Web Audio synthesis (MIT / ₹0 local)',
  },
  {
    id: 'fireplace',
    label: 'Fireplace',
    description: 'Warm hearth hum & soft crackle',
    sourceLicence: 'Browser Web Audio synthesis (MIT / ₹0 local)',
  },
  {
    id: 'forest',
    label: 'Forest',
    description: 'Breeze through leaves & distant air',
    sourceLicence: 'Browser Web Audio synthesis (MIT / ₹0 local)',
  },
  {
    id: 'library',
    label: 'Library',
    description: 'Quiet study hall room tone',
    sourceLicence: 'Browser Web Audio synthesis (MIT / ₹0 local)',
  },
];

export interface MindWanderEvent {
  id: string;
  timestamp: number;
  hour: number; // 0..23
  pageNumber?: number;
  note?: string;
}

export interface FocusToolsSettings {
  overlayMode: FocusOverlayMode;
  bandHeightPx: number; // 44..180
  dimOpacity: number; // 0.2..0.82
  followLaserAndTouch: boolean;
  sprintDimming: boolean;
  preReadMode: boolean;
  dailyPageGoal: number;
  pagesReadByDate: Record<string, number[]>; // YYYY-MM-DD -> unique page numbers
  ambientVolumes: Record<AmbientChannelId, number>; // 0..1
  mindWanderLog: MindWanderEvent[];
}

export const DEFAULT_AMBIENT_VOLUMES: Record<AmbientChannelId, number> = {
  rain: 0.35,
  cafe: 0,
  white: 0,
  brown: 0.2,
  fireplace: 0,
  forest: 0,
  library: 0,
};

export const DEFAULT_FOCUS_TOOLS_SETTINGS: FocusToolsSettings = {
  overlayMode: 'off',
  bandHeightPx: 76,
  dimOpacity: 0.48,
  followLaserAndTouch: true,
  sprintDimming: false,
  preReadMode: false,
  dailyPageGoal: 15,
  pagesReadByDate: {},
  ambientVolumes: {...DEFAULT_AMBIENT_VOLUMES},
  mindWanderLog: [],
};

const STORAGE_KEY = 'ff_focus_tools_v1';

export function todayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadFocusToolsSettings(): FocusToolsSettings {
  try {
    if (typeof localStorage === 'undefined') {
      return {...DEFAULT_FOCUS_TOOLS_SETTINGS};
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_FOCUS_TOOLS_SETTINGS};
    const parsed = JSON.parse(raw) as Partial<FocusToolsSettings>;
    const volumes = {...DEFAULT_AMBIENT_VOLUMES};
    if (parsed.ambientVolumes && typeof parsed.ambientVolumes === 'object') {
      for (const ch of AMBIENT_CHANNELS) {
        const v = parsed.ambientVolumes[ch.id];
        if (typeof v === 'number' && Number.isFinite(v)) {
          volumes[ch.id] = Math.max(0, Math.min(1, v));
        }
      }
    }
    return {
      overlayMode:
        parsed.overlayMode === 'ruler' || parsed.overlayMode === 'spotlight'
          ? parsed.overlayMode
          : 'off',
      bandHeightPx:
        typeof parsed.bandHeightPx === 'number'
          ? Math.max(40, Math.min(180, Math.round(parsed.bandHeightPx)))
          : DEFAULT_FOCUS_TOOLS_SETTINGS.bandHeightPx,
      dimOpacity:
        typeof parsed.dimOpacity === 'number'
          ? Math.max(0.2, Math.min(0.82, parsed.dimOpacity))
          : DEFAULT_FOCUS_TOOLS_SETTINGS.dimOpacity,
      followLaserAndTouch:
        typeof parsed.followLaserAndTouch === 'boolean'
          ? parsed.followLaserAndTouch
          : true,
      sprintDimming: Boolean(parsed.sprintDimming),
      preReadMode: Boolean(parsed.preReadMode),
      dailyPageGoal:
        typeof parsed.dailyPageGoal === 'number' && parsed.dailyPageGoal >= 1
          ? Math.min(500, Math.round(parsed.dailyPageGoal))
          : DEFAULT_FOCUS_TOOLS_SETTINGS.dailyPageGoal,
      pagesReadByDate:
        parsed.pagesReadByDate && typeof parsed.pagesReadByDate === 'object'
          ? parsed.pagesReadByDate
          : {},
      ambientVolumes: volumes,
      mindWanderLog: Array.isArray(parsed.mindWanderLog)
        ? parsed.mindWanderLog.slice(-200)
        : [],
    };
  } catch {
    return {...DEFAULT_FOCUS_TOOLS_SETTINGS};
  }
}

export function saveFocusToolsSettings(
  next: FocusToolsSettings
): FocusToolsSettings {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

export function recordPageReadToday(
  settings: FocusToolsSettings,
  pageNumber: number,
  now: Date = new Date()
): FocusToolsSettings {
  if (!Number.isFinite(pageNumber) || pageNumber < 1) return settings;
  const key = todayDateKey(now);
  const existing = settings.pagesReadByDate[key] ?? [];
  if (existing.includes(pageNumber)) return settings;
  const updatedMap: Record<string, number[]> = {
    ...settings.pagesReadByDate,
    [key]: [...existing, pageNumber],
  };
  // Keep last 30 days only
  const keys = Object.keys(updatedMap).sort().slice(-30);
  const trimmed: Record<string, number[]> = {};
  for (const k of keys) trimmed[k] = updatedMap[k];
  return saveFocusToolsSettings({
    ...settings,
    pagesReadByDate: trimmed,
  });
}

export function getTodayPagesReadCount(
  settings: FocusToolsSettings,
  now: Date = new Date()
): number {
  return (settings.pagesReadByDate[todayDateKey(now)] ?? []).length;
}

export function logMindWander(
  settings: FocusToolsSettings,
  pageNumber?: number,
  note?: string,
  nowMs: number = Date.now()
): FocusToolsSettings {
  const dt = new Date(nowMs);
  const ev: MindWanderEvent = {
    id: `mw-${nowMs}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: nowMs,
    hour: dt.getHours(),
    pageNumber,
    note: note?.trim() || undefined,
  };
  return saveFocusToolsSettings({
    ...settings,
    mindWanderLog: [...settings.mindWanderLog, ev].slice(-200),
  });
}

export interface MindWanderWeeklySummary {
  totalThisWeek: number;
  peakWindowLabel: string | null;
  peakCount: number;
  buckets: {label: string; startHour: number; count: number}[];
}

export function summarizeWeeklyMindWanders(
  log: MindWanderEvent[],
  nowMs: number = Date.now()
): MindWanderWeeklySummary {
  const weekAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const recent = log.filter((e) => e.timestamp >= weekAgo && e.timestamp <= nowMs + 60_000);
  const buckets = [
    {label: 'Early (5–9)', startHour: 5, count: 0},
    {label: 'Morning (9–12)', startHour: 9, count: 0},
    {label: 'Afternoon (12–16)', startHour: 12, count: 0},
    {label: 'Evening (16–20)', startHour: 16, count: 0},
    {label: 'Night (20–24)', startHour: 20, count: 0},
    {label: 'Late (0–5)', startHour: 0, count: 0},
  ];
  for (const ev of recent) {
    const h = ev.hour;
    if (h >= 5 && h < 9) buckets[0].count++;
    else if (h >= 9 && h < 12) buckets[1].count++;
    else if (h >= 12 && h < 16) buckets[2].count++;
    else if (h >= 16 && h < 20) buckets[3].count++;
    else if (h >= 20 && h < 24) buckets[4].count++;
    else buckets[5].count++;
  }
  let peak = buckets[0];
  for (const b of buckets) {
    if (b.count > peak.count) peak = b;
  }
  return {
    totalThisWeek: recent.length,
    peakWindowLabel: peak.count > 0 ? peak.label : null,
    peakCount: peak.count,
    buckets,
  };
}

/**
 * Extracts headings and key/capitalized terms from plain text for Pre-Read mode.
 */
export function extractPreReadOutline(rawText: string): {
  headings: string[];
  keyTerms: string[];
} {
  if (!rawText.trim()) return {headings: [], keyTerms: []};
  const lines = rawText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const headings: string[] = [];
  for (const ln of lines) {
    if (
      ln.length <= 82 &&
      !/[.!?]$/.test(ln) &&
      (/^(?:chapter|unit|section|part|topic|lesson|\d+(?:\.\d+)*|[A-Z]\.)\b/i.test(ln) ||
        ln === ln.toUpperCase() ||
        ln.split(/\s+/).length <= 8)
    ) {
      if (!headings.includes(ln)) headings.push(ln);
    }
    if (headings.length >= 10) break;
  }

  // Extract capitalized phrases / defined terms
  const termFreq = new Map<string, number>();
  const matches = rawText.match(/\b[A-Z][a-z]{3,}(?:\s+[A-Z][a-z]{3,})?\b/g) ?? [];
  const stop = new Set([
    'This',
    'That',
    'These',
    'Those',
    'There',
    'Their',
    'When',
    'Where',
    'Which',
    'While',
    'With',
    'From',
    'Into',
    'About',
    'After',
    'Before',
    'Under',
    'Over',
    'Page',
    'Figure',
    'Table',
  ]);
  for (const m of matches) {
    if (stop.has(m)) continue;
    termFreq.set(m, (termFreq.get(m) ?? 0) + 1);
  }
  const keyTerms = Array.from(termFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([t]) => t);

  return {headings, keyTerms};
}

/**
 * 100% Offline Procedural Web Audio Ambient Sound Mixer (7 simultaneous channels).
 * Generates noise buffers + gentle filters directly in the browser (₹0, zero network files).
 */
export class OfflineAmbientMixer {
  private ctx: AudioContext | null = null;
  private channels = new Map<
    AmbientChannelId,
    {gain: GainNode; stop: () => void}
  >();
  private running = false;

  public isPlaying(): boolean {
    return this.running;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    kind: 'white' | 'pink' | 'brown'
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    if (kind === 'white') {
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
    } else if (kind === 'pink') {
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.07;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 1.4;
      }
    }
    return buffer;
  }

  private buildChannel(
    ctx: AudioContext,
    id: AmbientChannelId,
    initialVolume: number
  ): {gain: GainNode; stop: () => void} {
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, initialVolume)) * 0.45;
    gain.connect(ctx.destination);

    const src = ctx.createBufferSource();
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    let lfo: OscillatorNode | null = null;
    let lfoGain: GainNode | null = null;

    if (id === 'white') {
      src.buffer = this.createNoiseBuffer(ctx, 'white');
      filter.type = 'lowpass';
      filter.frequency.value = 6500;
    } else if (id === 'brown') {
      src.buffer = this.createNoiseBuffer(ctx, 'brown');
      filter.type = 'lowpass';
      filter.frequency.value = 420;
    } else if (id === 'rain') {
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 0.7;
    } else if (id === 'cafe') {
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      filter.type = 'bandpass';
      filter.frequency.value = 520;
      filter.Q.value = 1.1;
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.25;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else if (id === 'fireplace') {
      src.buffer = this.createNoiseBuffer(ctx, 'brown');
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      lfo = ctx.createOscillator();
      lfo.frequency.value = 1.8;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else if (id === 'forest') {
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      filter.type = 'bandpass';
      filter.frequency.value = 780;
      filter.Q.value = 1.4;
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else {
      // library
      src.buffer = this.createNoiseBuffer(ctx, 'brown');
      filter.type = 'lowpass';
      filter.frequency.value = 260;
    }

    src.connect(filter);
    filter.connect(gain);
    src.start();

    return {
      gain,
      stop: () => {
        try {
          src.stop();
          src.disconnect();
          filter.disconnect();
          lfo?.stop();
          lfo?.disconnect();
          lfoGain?.disconnect();
          gain.disconnect();
        } catch {
          // ignore already stopped
        }
      },
    };
  }

  public start(volumes: Record<AmbientChannelId, number>): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.stop();
    for (const ch of AMBIENT_CHANNELS) {
      const node = this.buildChannel(ctx, ch.id, volumes[ch.id] ?? 0);
      this.channels.set(ch.id, node);
    }
    this.running = true;
    return true;
  }

  public setChannelVolume(id: AmbientChannelId, volume: number): void {
    const node = this.channels.get(id);
    if (!node || !this.ctx) return;
    const clamped = Math.max(0, Math.min(1, volume)) * 0.45;
    node.gain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.08);
  }

  public stop(): void {
    for (const node of this.channels.values()) {
      node.stop();
    }
    this.channels.clear();
    this.running = false;
  }
}
