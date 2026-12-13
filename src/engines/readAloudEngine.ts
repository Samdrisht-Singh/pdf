export type ReadAloudSleepTimer = 'off' | 'page' | '10' | '20' | '30';

export interface ReadAloudSettings {
  /** Playback speed: 0.5x .. 2.5x */
  rate: number;
  /** Voice pitch: 0.5 .. 2.0 */
  pitch: number;
  /** Fine voice frequency / tone in Hz: 90 .. 210 Hz (150 Hz = neutral) */
  frequencyHz: number;
  /** Playback volume: 0.1 .. 1.0 */
  volume: number;
  voiceURI: string; // '' = auto local voice
  autoAdvancePage: boolean;
  /** Strip page numbers ("page #1"), section prefixes ("1.1"), bullets & headers before speaking */
  cleanReading: boolean;
  sleepTimer: ReadAloudSleepTimer;
}

export const DEFAULT_READ_ALOUD_SETTINGS: ReadAloudSettings = {
  rate: 1.0,
  pitch: 1.0,
  frequencyHz: 150,
  volume: 1.0,
  voiceURI: '',
  autoAdvancePage: true,
  cleanReading: true,
  sleepTimer: 'off',
};

export const READ_ALOUD_SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0];

const STORAGE_KEY = 'ff_read_aloud_settings_v1';

export function loadReadAloudSettings(): ReadAloudSettings {
  try {
    if (typeof localStorage === 'undefined') return {...DEFAULT_READ_ALOUD_SETTINGS};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_READ_ALOUD_SETTINGS};
    const parsed = JSON.parse(raw) as Partial<ReadAloudSettings>;
    const rate =
      typeof parsed.rate === 'number' && Number.isFinite(parsed.rate)
        ? Math.max(0.5, Math.min(2.5, parsed.rate))
        : DEFAULT_READ_ALOUD_SETTINGS.rate;
    const pitch =
      typeof parsed.pitch === 'number' && Number.isFinite(parsed.pitch)
        ? Math.max(0.5, Math.min(2.0, parsed.pitch))
        : DEFAULT_READ_ALOUD_SETTINGS.pitch;
    const frequencyHz =
      typeof parsed.frequencyHz === 'number' && Number.isFinite(parsed.frequencyHz)
        ? Math.max(90, Math.min(210, Math.round(parsed.frequencyHz)))
        : DEFAULT_READ_ALOUD_SETTINGS.frequencyHz;
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0.1, Math.min(1.0, parsed.volume))
        : DEFAULT_READ_ALOUD_SETTINGS.volume;
    const sleepTimer: ReadAloudSleepTimer =
      parsed.sleepTimer === 'off' ||
      parsed.sleepTimer === 'page' ||
      parsed.sleepTimer === '10' ||
      parsed.sleepTimer === '20' ||
      parsed.sleepTimer === '30'
        ? parsed.sleepTimer
        : 'off';
    return {
      rate,
      pitch,
      frequencyHz,
      volume,
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      autoAdvancePage:
        typeof parsed.autoAdvancePage === 'boolean'
          ? parsed.autoAdvancePage
          : true,
      cleanReading:
        typeof parsed.cleanReading === 'boolean' ? parsed.cleanReading : true,
      sleepTimer,
    };
  } catch {
    return {...DEFAULT_READ_ALOUD_SETTINGS};
  }
}

export function saveReadAloudSettings(
  next: ReadAloudSettings
): ReadAloudSettings {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

/**
 * Combines coarse Pitch (0.5–2.0) and Frequency setter (90–210 Hz, neutral 150 Hz)
 * into the Web Speech API utterance.pitch range [0.1, 2.0].
 */
export function computeEffectiveSpeechPitch(
  pitch: number,
  frequencyHz: number
): number {
  const safePitch = Number.isFinite(pitch) ? Math.max(0.5, Math.min(2.0, pitch)) : 1.0;
  const safeFreq = Number.isFinite(frequencyHz)
    ? Math.max(90, Math.min(210, frequencyHz))
    : 150;
  const freqFactor = safeFreq / 150; // 0.60 .. 1.40
  return Number(Math.max(0.1, Math.min(2.0, safePitch * freqFactor)).toFixed(3));
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Removes noisy PDF layout artifacts before Read Aloud speaks:
 * - Page markers ("page #1", "Page 1 of 12", "p. 4", "- 3 -", "1 / 12", standalone numbers)
 * - Outline/section number prefixes ("1.1 ", "2.3.4 ", "[1] ", "• ")
 * - Repeated decorative dots/dashes/underscores and raw URLs
 */
export function cleanTextForReadAloud(rawText: string): string {
  if (!rawText) return '';

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const cleanedLines: string[] = [];

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    // Skip standalone page numbers & header/footer page stamps
    if (
      /^(?:page\s*#?\s*\d+(?:\s*(?:of|\/)\s*\d+)?|p{1,2}\.?\s*\d+(?:\s*[-–]\s*\d+)?|#\s*\d+|[-–—|•·]*\s*\d{1,4}\s*[-–—|•·]*|\d{1,4}\s*(?:\/|of)\s*\d{1,4})$/i.test(
        line
      )
    ) {
      continue;
    }

    // Skip decorative separator lines (-----, ....., _____)
    if (/^[.\-_=~*•▪◦·—–|/\\#]+$/.test(line)) {
      continue;
    }

    // Strip inline page stamps like "page #1", "(Page 3)", "[p. 12]"
    line = line
      .replace(/[[(]?\bpage\s*#\s*\d+(?:\s*(?:of|\/)\s*\d+)?[\])]?/gi, ' ')
      .replace(/[[(]\s*(?:page|p\.?)\s*\d+(?:\s*(?:of|\/)\s*\d+)?\s*[\])]/gi, ' ');

    // Strip leading outline/section numbers like "1.1 ", "2.3.4 ", "1.2.3. ", "[1] ", "(i) ", bullets
    line = line
      .replace(/^\s*(?:\d+(?:\.\d+)+)\.?[\s:–—-]+/, '')
      .replace(/^\s*(?:\[\d{1,3}\]|\(\d{1,3}\)|[•▪▫►▶●○◦‣⁃→⇒✦★■□]+)\s+/, '');

    // Collapse noisy leader dots (TOC "Chapter 1 ........ 12")
    line = line.replace(/\.{3,}\s*\d*\b/g, ' ');
    line = line.replace(/[_=~-]{4,}/g, ' ');

    // Shorten raw URLs so TTS doesn't spell out https://www...
    line = line.replace(/https?:\/\/\S+/gi, 'link');

    line = line.replace(/[ \t]{2,}/g, ' ').trim();
    if (!line) continue;

    // Skip lines that became just a bare number or symbol after stripping
    if (/^[\d.\-#/()[\]\s]+$/.test(line)) continue;

    cleanedLines.push(line);
  }

  return cleanedLines.join('\n');
}

export interface SplitSentencesOptions {
  cleanReading?: boolean;
}

/**
 * Cleans PDF extracted text (de-hyphenates line-wrap breaks, strips page/section noise
 * when `cleanReading` is enabled, collapses spaces) and splits cleanly into speakable
 * sentences supporting English & Hindi (Devanagari purna viram ।).
 */
export function splitTextIntoSentences(
  rawText: string,
  options: SplitSentencesOptions = {}
): string[] {
  if (!rawText || !rawText.trim()) return [];

  const useClean = options.cleanReading !== false;

  // Rejoin hyphenated line breaks like "photo-\nsynthesis" -> "photosynthesis"
  let prepared = rawText
    .replace(/([A-Za-z])-\s*\n\s*([a-z])/g, '$1$2')
    .replace(/\r\n/g, '\n');

  if (useClean) {
    prepared = cleanTextForReadAloud(prepared);
  }

  let cleaned = prepared
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();

  if (!cleaned) return [];

  // Protect common abbreviations and decimal numbers from false sentence splits
  const ABBR_TOKEN = '\uE000';
  cleaned = cleaned
    .replace(
      /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Fig|No|Vol|Ch|Sec|Eq|vs|etc|e\.g|i\.e|p|pp)\./gi,
      `$1${ABBR_TOKEN}`
    )
    .replace(/(\d)\.(\d)/g, `$1${ABBR_TOKEN}$2`);

  // Split on English (. ! ?) or Hindi purna viram (। ॥) or paragraph breaks
  const rawParts = cleaned
    .split(/(?<=[.!?।॥])\s+|\n+/)
    .map((s) => s.replaceAll(ABBR_TOKEN, '.').trim())
    .filter((s) => s.length > 0);

  // Split ultra-long run-on chunks (> 320 chars) cleanly on commas/semicolons
  const sentences: string[] = [];
  for (const part of rawParts) {
    if (part.length <= 320) {
      sentences.push(part);
      continue;
    }
    const clauses = part.split(/(?<=[,;:])\s+/);
    let buf = '';
    for (const clause of clauses) {
      if (buf && buf.length + clause.length + 1 > 260) {
        sentences.push(buf.trim());
        buf = clause;
      } else {
        buf = buf ? `${buf} ${clause}` : clause;
      }
    }
    if (buf.trim()) sentences.push(buf.trim());
  }

  return sentences;
}

export function detectTextLanguage(text: string): 'hi-IN' | 'en' {
  // Count Devanagari Unicode range (\u0900-\u097F)
  let devanagari = 0;
  let latin = 0;
  for (let i = 0; i < Math.min(text.length, 400); i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x0900 && code <= 0x097f) devanagari++;
    else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) latin++;
  }
  return devanagari > latin * 0.35 ? 'hi-IN' : 'en';
}

export interface LocalVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

export function getAvailableLocalVoices(): LocalVoiceOption[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    return voices
      .map((v) => ({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        localService: Boolean(v.localService),
      }))
      .sort((a, b) => {
        // Prefer offline/localService voices first, then English/Hindi
        if (a.localService !== b.localService) return a.localService ? -1 : 1;
        const aPref = /^(en|hi)/i.test(a.lang) ? 0 : 1;
        const bPref = /^(en|hi)/i.test(b.lang) ? 0 : 1;
        if (aPref !== bPref) return aPref - bPref;
        return a.name.localeCompare(b.name);
      });
  } catch {
    return [];
  }
}

export function pickBestVoice(
  voices: LocalVoiceOption[],
  preferredURI: string,
  sampleText: string
): LocalVoiceOption | null {
  if (voices.length === 0) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  const lang = detectTextLanguage(sampleText);
  if (lang === 'hi-IN') {
    return (
      voices.find((v) => v.localService && /^hi/i.test(v.lang)) ??
      voices.find((v) => /^hi/i.test(v.lang)) ??
      voices[0]
    );
  }
  return (
    voices.find((v) => v.localService && /^en[-_](IN|GB|US)/i.test(v.lang)) ??
    voices.find((v) => v.localService && /^en/i.test(v.lang)) ??
    voices.find((v) => /^en/i.test(v.lang)) ??
    voices[0]
  );
}

export function formatReadAloudRemaining(
  currentIndex: number,
  totalSentences: number,
  rate: number
): string {
  const remaining = Math.max(0, totalSentences - currentIndex);
  if (remaining === 0) return 'Done';
  const estSeconds = Math.max(1, Math.round((remaining * 5.2) / Math.max(0.5, rate)));
  if (estSeconds < 60) return `~${estSeconds}s left`;
  const mins = Math.ceil(estSeconds / 60);
  return `~${mins}m left`;
}
