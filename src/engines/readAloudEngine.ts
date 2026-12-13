export type ReadAloudSleepTimer = 'off' | 'page' | '10' | '20' | '30';

export interface ReadAloudSettings {
  rate: number; // 0.6 .. 2.2
  pitch: number; // 0.7 .. 1.4
  voiceURI: string; // '' = auto local voice
  autoAdvancePage: boolean;
  sleepTimer: ReadAloudSleepTimer;
}

export const DEFAULT_READ_ALOUD_SETTINGS: ReadAloudSettings = {
  rate: 1.0,
  pitch: 1.0,
  voiceURI: '',
  autoAdvancePage: true,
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
        ? Math.max(0.6, Math.min(2.2, parsed.rate))
        : DEFAULT_READ_ALOUD_SETTINGS.rate;
    const pitch =
      typeof parsed.pitch === 'number' && Number.isFinite(parsed.pitch)
        ? Math.max(0.7, Math.min(1.4, parsed.pitch))
        : DEFAULT_READ_ALOUD_SETTINGS.pitch;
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
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      autoAdvancePage:
        typeof parsed.autoAdvancePage === 'boolean'
          ? parsed.autoAdvancePage
          : true,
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

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Cleans PDF extracted text (de-hyphenates line-wrap breaks, collapses spaces)
 * and splits cleanly into speakable sentences supporting English & Hindi (Devanagari purna viram ।).
 */
export function splitTextIntoSentences(rawText: string): string[] {
  if (!rawText || !rawText.trim()) return [];

  // Rejoin hyphenated line breaks like "photo-\nsynthesis" -> "photosynthesis"
  let cleaned = rawText
    .replace(/([A-Za-z])-\s*\n\s*([a-z])/g, '$1$2')
    .replace(/\r\n/g, '\n')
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

  // Merge tiny fragments (< 4 chars, e.g. stray page numbers) or split ultra-long run-on chunks (> 320 chars)
  const sentences: string[] = [];
  for (const part of rawParts) {
    if (part.length <= 320) {
      sentences.push(part);
      continue;
    }
    // Split long run-on sentences cleanly on commas/semicolons/word boundaries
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
