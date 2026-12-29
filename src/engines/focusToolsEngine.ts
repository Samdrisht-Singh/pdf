export type FocusOverlayMode = 'off' | 'ruler' | 'spotlight';
export type FocusRulerTint = 'amber' | 'teal' | 'slate';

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

export interface AmbientPreset {
  id: string;
  label: string;
  volumes: Record<AmbientChannelId, number>;
}

export const AMBIENT_CHANNELS: AmbientChannelMeta[] = [
  {
    id: 'rain',
    label: 'Rain',
    description: 'Layered rainfall & window droplets',
    sourceLicence: 'Stereo Web Audio synthesis (offline, local)',
  },
  {
    id: 'cafe',
    label: 'Café',
    description: 'Warm room murmur & subtle clink',
    sourceLicence: 'Stereo Web Audio synthesis (offline, local)',
  },
  {
    id: 'white',
    label: 'White Noise',
    description: 'Soft studio-filtered masking air',
    sourceLicence: 'Stereo Web Audio synthesis (offline, local)',
  },
  {
    id: 'brown',
    label: 'Brown Noise',
    description: 'Deep velvety waterfall rumble',
    sourceLicence: 'Stereo Web Audio synthesis (offline, local)',
  },
  {
    id: 'fireplace',
    label: 'Fireplace',
    description: 'Warm hearth & crackling embers',
    sourceLicence: 'Stereo Web Audio synthesis (offline, local)',
  },
  {
    id: 'forest',
    label: 'Forest',
    description: 'Canopy breeze & distant birdsong',
    sourceLicence: 'Stereo Web Audio synthesis (offline, local)',
  },
  {
    id: 'library',
    label: 'Library',
    description: 'Quiet hall tone & soft page turn',
    sourceLicence: 'Stereo Web Audio synthesis (offline, local)',
  },
];

export const AMBIENT_PRESETS: AmbientPreset[] = [
  {
    id: 'rainy-study',
    label: 'Rainy Study',
    volumes: {rain: 0.55, cafe: 0, white: 0, brown: 0.25, fireplace: 0, forest: 0, library: 0.2},
  },
  {
    id: 'cozy-hearth',
    label: 'Cozy Hearth',
    volumes: {rain: 0.35, cafe: 0, white: 0, brown: 0.15, fireplace: 0.6, forest: 0, library: 0},
  },
  {
    id: 'deep-focus',
    label: 'Deep Focus',
    volumes: {rain: 0, cafe: 0, white: 0.2, brown: 0.55, fireplace: 0, forest: 0, library: 0.25},
  },
  {
    id: 'morning-cafe',
    label: 'Café Morning',
    volumes: {rain: 0.2, cafe: 0.55, white: 0, brown: 0.1, fireplace: 0, forest: 0, library: 0.15},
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
  rulerTint: FocusRulerTint;
  bandHeightPx: number; // 40..180
  dimOpacity: number; // 0.2..0.82
  followLaserAndTouch: boolean;
  sprintDimming: boolean;
  preReadMode: boolean;
  dailyPageGoal: number;
  pagesReadByDate: Record<string, number[]>; // YYYY-MM-DD -> unique page numbers
  ambientVolumes: Record<AmbientChannelId, number>; // 0..1
  ambientMasterVolume: number; // 0..1
  mindWanderLog: MindWanderEvent[];
}

export const DEFAULT_AMBIENT_VOLUMES: Record<AmbientChannelId, number> = {
  rain: 0.5,
  cafe: 0,
  white: 0,
  brown: 0.25,
  fireplace: 0,
  forest: 0,
  library: 0.15,
};

export const DEFAULT_FOCUS_TOOLS_SETTINGS: FocusToolsSettings = {
  overlayMode: 'off',
  rulerTint: 'amber',
  bandHeightPx: 76,
  dimOpacity: 0.48,
  followLaserAndTouch: true,
  sprintDimming: false,
  preReadMode: false,
  dailyPageGoal: 15,
  pagesReadByDate: {},
  ambientVolumes: {...DEFAULT_AMBIENT_VOLUMES},
  ambientMasterVolume: 0.75,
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
      rulerTint:
        parsed.rulerTint === 'teal' || parsed.rulerTint === 'slate'
          ? parsed.rulerTint
          : 'amber',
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
      ambientMasterVolume:
        typeof parsed.ambientMasterVolume === 'number' &&
        Number.isFinite(parsed.ambientMasterVolume)
          ? Math.max(0, Math.min(1, parsed.ambientMasterVolume))
          : DEFAULT_FOCUS_TOOLS_SETTINGS.ambientMasterVolume,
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

  const termFreq = new Map<string, number>();
  const matches = rawText.match(/\b[A-Z][a-z]{3,}(?:[ \t]+[A-Z][a-z]{3,})?\b/g) ?? [];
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
 * Plays a gentle warm singing-bowl completion chime using Web Audio synthesis.
 */
export function playGentleCompletionChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext})
      .webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.22, now + 0.04);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    master.connect(ctx.destination);

    // Warm harmonic partials (528 Hz root + octave + gentle fifth shimmer)
    const freqs = [
      {f: 528, amp: 0.65, decay: 3.1},
      {f: 792, amp: 0.25, decay: 2.3},
      {f: 1056, amp: 0.14, decay: 1.8},
    ];
    for (const part of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(part.f, now);
      g.gain.setValueAtTime(part.amp, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + part.decay);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + part.decay + 0.05);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 3500);
  } catch {
    // ignore audio errors
  }
}

/**
 * Studio-quality, 100% offline stereo procedural Web Audio ambient soundscape mixer.
 * - Independent stereo L/R 8-second cosine-crossfaded buffers (seamless loops, zero seam ticks)
 * - Master dynamics compressor + warm high-shelf rolloff + click-free fade in/out
 * - Multi-layered organic textures: raindrops, fireplace crackles, café murmur + soft clink,
 *   canopy wind + sparse distant birdsong, library room tone + subtle page turns
 */
export class OfflineAmbientMixer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private channels = new Map<
    AmbientChannelId,
    {gain: GainNode; setVol: (v: number) => void; stop: () => void}
  >();
  private running = false;
  private masterVolume = 0.75;
  private listeners = new Set<(playing: boolean) => void>();

  public isPlaying(): boolean {
    return this.running;
  }

  public subscribe(fn: (playing: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.running);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    if (!this.compressor || !this.masterGain) {
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 24;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.04;
      comp.release.value = 0.25;

      const warmShelf = this.ctx.createBiquadFilter();
      warmShelf.type = 'highshelf';
      warmShelf.frequency.value = 4800;
      warmShelf.gain.value = -4.5;

      const master = this.ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(comp);
      comp.connect(warmShelf);
      warmShelf.connect(this.ctx.destination);

      this.compressor = comp;
      this.masterGain = master;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Generates a true stereo (2-channel decorrelated) seamless noise buffer with
   * a 0.6s cosine crossfade across the loop boundary so there is never an audible seam.
   */
  private createStereoSeamlessNoise(
    ctx: AudioContext,
    kind: 'white' | 'pink' | 'brown',
    durationSec = 8
  ): AudioBuffer {
    const sr = ctx.sampleRate;
    const length = Math.round(sr * durationSec);
    const fadeSamples = Math.min(Math.round(sr * 0.6), Math.floor(length / 4));
    const buffer = ctx.createBuffer(2, length, sr);

    const fillChannel = (target: Float32Array) => {
      const raw = new Float32Array(length + fadeSamples);
      if (kind === 'white') {
        for (let i = 0; i < raw.length; i++) {
          raw[i] = (Math.random() * 2 - 1) * 0.34;
        }
      } else if (kind === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < raw.length; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.095;
          b6 = w * 0.115926;
        }
      } else {
        let last = 0;
        for (let i = 0; i < raw.length; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.022 * w) / 1.022;
          raw[i] = last * 2.4;
        }
      }
      // Copy main span and equal-power crossfade tail into head for a seamless loop
      for (let i = 0; i < length; i++) {
        target[i] = raw[i];
      }
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const fadeIn = Math.sin(t * Math.PI * 0.5);
        const fadeOut = Math.cos(t * Math.PI * 0.5);
        target[i] = raw[length + i] * fadeOut + raw[i] * fadeIn;
      }
    };

    fillChannel(buffer.getChannelData(0));
    fillChannel(buffer.getChannelData(1));
    return buffer;
  }

  private createImpulseBurst(
    ctx: AudioContext,
    durationSec: number,
    decay: number
  ): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.max(16, Math.round(sr * durationSec));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return buf;
  }

  private schedulePannedLoop(
    minDelayMs: number,
    maxDelayMs: number,
    onTick: () => void
  ): () => void {
    let active = true;
    let timerId: number | null = null;
    const scheduleNext = () => {
      if (!active) return;
      const delay = minDelayMs + Math.random() * (maxDelayMs - minDelayMs);
      timerId = window.setTimeout(() => {
        if (!active) return;
        onTick();
        scheduleNext();
      }, delay);
    };
    scheduleNext();
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }

  private buildChannel(
    ctx: AudioContext,
    dest: AudioNode,
    id: AmbientChannelId,
    initialVolume: number
  ): {gain: GainNode; setVol: (v: number) => void; stop: () => void} {
    const gainScale =
      id === 'white'
        ? 0.28
        : id === 'brown'
          ? 0.72
          : id === 'library'
            ? 0.55
            : id === 'cafe'
              ? 0.58
              : 0.62;

    const gain = ctx.createGain();
    const clampedInit = Math.max(0, Math.min(1, initialVolume));
    gain.gain.value = clampedInit * gainScale;
    gain.connect(dest);

    const stoppers: Array<() => void> = [];
    const registerNode = (n: AudioNode) => {
      stoppers.push(() => {
        try {
          if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
            (n as OscillatorNode).stop();
          }
        } catch {
          // ignore
        }
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      });
    };

    const addNoiseBed = (
      kind: 'white' | 'pink' | 'brown',
      filterType: BiquadFilterType,
      freq: number,
      Q: number,
      bedGain: number,
      lfoRate?: number,
      lfoDepth?: number
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = this.createStereoSeamlessNoise(ctx, kind, kind === 'brown' ? 8 : 6);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = Q;

      const subGain = ctx.createGain();
      subGain.gain.value = bedGain;

      if (lfoRate && lfoDepth) {
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = lfoRate;
        const lfoG = ctx.createGain();
        lfoG.gain.value = lfoDepth;
        lfo.connect(lfoG);
        lfoG.connect(filter.frequency);
        lfo.start();
        registerNode(lfo);
        registerNode(lfoG);
      }

      src.connect(filter);
      filter.connect(subGain);
      subGain.connect(gain);
      src.start(ctx.currentTime + Math.random() * 0.15);
      registerNode(src);
      registerNode(filter);
      registerNode(subGain);
    };

    if (id === 'white') {
      // Smooth studio-grade masking noise (tamed lows + gentle high-frequency silkiness)
      addNoiseBed('white', 'lowpass', 4200, 0.5, 0.72);
      addNoiseBed('pink', 'bandpass', 950, 0.45, 0.55);
    } else if (id === 'brown') {
      // Deep velvety waterfall brown noise with subtle sub warmth & organic tide swell
      addNoiseBed('brown', 'lowpass', 360, 0.65, 0.95, 0.08, 65);
      addNoiseBed('pink', 'lowpass', 180, 0.7, 0.35);
    } else if (id === 'rain') {
      // Layer 1: Warm steady rain sheet on glass
      addNoiseBed('pink', 'lowpass', 2400, 0.55, 0.72, 0.11, 420);
      // Layer 2: Soft low-mid roof patter / outdoor wash
      addNoiseBed('brown', 'bandpass', 310, 0.75, 0.46, 0.07, 60);
      // Layer 3: Individual delicate stereo raindrop ticks on window glass
      const dropBuf = this.createImpulseBurst(ctx, 0.032, 3.2);
      const cancelDrops = this.schedulePannedLoop(90, 420, () => {
        if (!this.running || gain.gain.value < 0.008) return;
        const src = ctx.createBufferSource();
        src.buffer = dropBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1600 + Math.random() * 2800;
        bp.Q.value = 2.6 + Math.random() * 2.2;
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 1.6 - 0.8;
        const g = ctx.createGain();
        g.gain.value = 0.05 + Math.random() * 0.11;
        src.connect(bp);
        bp.connect(g);
        g.connect(pan);
        pan.connect(gain);
        src.start();
        src.onended = () => {
          src.disconnect();
          bp.disconnect();
          g.disconnect();
          pan.disconnect();
        };
      });
      stoppers.push(cancelDrops);
    } else if (id === 'cafe') {
      // Layer 1: Warm distant low-mid room bed
      addNoiseBed('brown', 'lowpass', 290, 0.7, 0.65);
      // Layer 2 & 3: Dual formant-filtered murmur mimicking distant voices (never harsh)
      addNoiseBed('pink', 'bandpass', 480, 1.4, 0.42, 0.19, 130);
      addNoiseBed('pink', 'bandpass', 880, 1.8, 0.24, 0.27, 210);
      // Layer 4: Sparse ultra-gentle porcelain cup / spoon chime
      const cancelClink = this.schedulePannedLoop(4500, 11500, () => {
        if (!this.running || gain.gain.value < 0.01) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const pan = ctx.createStereoPanner();
        osc.type = 'sine';
        const base = 1850 + Math.random() * 900;
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 0.99, now + 0.22);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.018 + Math.random() * 0.014, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        pan.pan.value = Math.random() * 1.4 - 0.7;
        osc.connect(g);
        g.connect(pan);
        pan.connect(gain);
        osc.start(now);
        osc.stop(now + 0.3);
        osc.onended = () => {
          osc.disconnect();
          g.disconnect();
          pan.disconnect();
        };
      });
      stoppers.push(cancelClink);
    } else if (id === 'fireplace') {
      // Layer 1: Deep hearth roar & warmth
      addNoiseBed('brown', 'lowpass', 240, 0.7, 0.85, 0.32, 65);
      // Layer 2: Gentle dancing flame hiss
      addNoiseBed('pink', 'bandpass', 620, 0.85, 0.24, 0.65, 160);
      // Layer 3: Crisp wood pops & soft ember crackles across stereo field
      const popBuf = this.createImpulseBurst(ctx, 0.045, 4.4);
      const cancelCrackles = this.schedulePannedLoop(180, 950, () => {
        if (!this.running || gain.gain.value < 0.008) return;
        const isPop = Math.random() > 0.7;
        const src = ctx.createBufferSource();
        src.buffer = popBuf;
        const filter = ctx.createBiquadFilter();
        filter.type = isPop ? 'bandpass' : 'highpass';
        filter.frequency.value = isPop
          ? 700 + Math.random() * 1400
          : 2200 + Math.random() * 2600;
        filter.Q.value = isPop ? 2.2 : 0.9;
        const g = ctx.createGain();
        g.gain.value = isPop ? 0.16 + Math.random() * 0.2 : 0.07 + Math.random() * 0.09;
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 1.4 - 0.7;
        src.connect(filter);
        filter.connect(g);
        g.connect(pan);
        pan.connect(gain);
        src.start();
        src.onended = () => {
          src.disconnect();
          filter.disconnect();
          g.disconnect();
          pan.disconnect();
        };
      });
      stoppers.push(cancelCrackles);
    } else if (id === 'forest') {
      // Layer 1 & 2: Sweeping breeze through pine canopy
      addNoiseBed('pink', 'bandpass', 720, 0.9, 0.56, 0.11, 310);
      addNoiseBed('brown', 'lowpass', 260, 0.7, 0.42, 0.07, 45);
      // Layer 3: Sparse delicate distant birdsong
      const cancelBirds = this.schedulePannedLoop(3200, 8600, () => {
        if (!this.running || gain.gain.value < 0.01) return;
        const notes = Math.random() > 0.45 ? 2 : 1;
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 1.6 - 0.8;
        pan.connect(gain);
        const start = ctx.currentTime;
        const baseFreq = 2200 + Math.random() * 1200;
        for (let n = 0; n < notes; n++) {
          const t0 = start + n * (0.14 + Math.random() * 0.08);
          const dur = 0.09 + Math.random() * 0.08;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq * (n === 1 ? 1.18 : 1), t0);
          osc.frequency.exponentialRampToValueAtTime(
            baseFreq * (n === 1 ? 0.98 : 1.24),
            t0 + dur
          );
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.022, t0 + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          osc.connect(g);
          g.connect(pan);
          osc.start(t0);
          osc.stop(t0 + dur + 0.02);
          osc.onended = () => {
            osc.disconnect();
            g.disconnect();
            if (n === notes - 1) pan.disconnect();
          };
        }
      });
      stoppers.push(cancelBirds);
    } else {
      // Library: velvet quiet hall room tone + rare soft page turn rustle
      addNoiseBed('brown', 'lowpass', 230, 0.7, 0.78);
      addNoiseBed('pink', 'bandpass', 420, 0.8, 0.14, 0.09, 55);
      const rustleBuf = this.createImpulseBurst(ctx, 0.28, 1.8);
      const cancelPages = this.schedulePannedLoop(6500, 14500, () => {
        if (!this.running || gain.gain.value < 0.01) return;
        const src = ctx.createBufferSource();
        src.buffer = rustleBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400 + Math.random() * 700;
        bp.Q.value = 1.2;
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 1.2 - 0.6;
        const g = ctx.createGain();
        g.gain.value = 0.035 + Math.random() * 0.025;
        src.connect(bp);
        bp.connect(g);
        g.connect(pan);
        pan.connect(gain);
        src.start();
        src.onended = () => {
          src.disconnect();
          bp.disconnect();
          g.disconnect();
          pan.disconnect();
        };
      });
      stoppers.push(cancelPages);
    }

    return {
      gain,
      setVol: (v: number) => {
        const nextVal = Math.max(0, Math.min(1, v)) * gainScale;
        gain.gain.setTargetAtTime(nextVal, ctx.currentTime, 0.09);
      },
      stop: () => {
        for (const fn of stoppers) fn();
        try {
          gain.disconnect();
        } catch {
          // ignore
        }
      },
    };
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && this.running) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.masterVolume * 0.85),
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public async start(
    volumes: Record<AmbientChannelId, number>,
    masterVolume = this.masterVolume
  ): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // autoplay blocked — still try building nodes
    }
    this.stopImmediate();
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.running = true;
    for (const ch of AMBIENT_CHANNELS) {
      const node = this.buildChannel(ctx, this.masterGain, ch.id, volumes[ch.id] ?? 0);
      this.channels.set(ch.id, node);
    }
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, this.masterVolume * 0.85),
      now + 0.35
    );
    this.emit();
    return true;
  }

  public setChannelVolume(id: AmbientChannelId, volume: number): void {
    const node = this.channels.get(id);
    if (!node) return;
    node.setVol(volume);
  }

  private stopImmediate(): void {
    for (const node of this.channels.values()) {
      node.stop();
    }
    this.channels.clear();
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    this.emit();
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
      const snapshot = Array.from(this.channels.values());
      this.channels.clear();
      window.setTimeout(() => {
        for (const node of snapshot) node.stop();
      }, 280);
    } else {
      this.stopImmediate();
    }
  }
}

// Module-level singleton so closing the Focus Tools panel keeps calm ambient sound playing
let sharedAmbientMixer: OfflineAmbientMixer | null = null;
export function getSharedAmbientMixer(): OfflineAmbientMixer {
  if (!sharedAmbientMixer) {
    sharedAmbientMixer = new OfflineAmbientMixer();
  }
  return sharedAmbientMixer;
}
