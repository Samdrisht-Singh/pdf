import type {
  HandwritingCaseMode,
  HandwritingWordAlternative,
  HandwritingWordResult,
} from '../types/document';
import {
  listCustomDictionaryEntries,
  listMySavedWords,
  lookupWordOrPhrase,
  suggestCloseSpellings,
} from './dictionaryEngine';

const PERSONAL_VOCAB_KEY = 'folioforge_hw_personal_vocab_v1';

export interface PersonalVocabEntry {
  /** Lowercased corrected word key */
  key: string;
  /** User's preferred casing */
  word: string;
  /** Lowercased OCR/HW misreadings mapped to this word */
  variants: string[];
  count: number;
  updatedAt: number;
}

function readVocabMap(): Record<string, PersonalVocabEntry> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PERSONAL_VOCAB_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeVocabMap(map: Record<string, PersonalVocabEntry>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PERSONAL_VOCAB_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function stripEdgePunct(token: string): {
  lead: string;
  core: string;
  trail: string;
} {
  const m = token.match(/^([^A-Za-z0-9\u0900-\u097F]*)([A-Za-z0-9\u0900-\u097F'’\-]*)([^A-Za-z0-9\u0900-\u097F]*)$/);
  if (!m) return {lead: '', core: token, trail: ''};
  return {lead: m[1] ?? '', core: m[2] ?? '', trail: m[3] ?? ''};
}

/**
 * Pure Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

/**
 * Applies user's chosen case mode while preserving line breaks and bullet markers.
 * Default is 'preserve' ("Keep as written") — NEVER forces capitals.
 */
export function applyCaseMode(
  text: string,
  mode: HandwritingCaseMode = 'preserve'
): string {
  if (!text || mode === 'preserve') return text;
  if (mode === 'upper') {
    return text.toUpperCase();
  }
  // Sentence case: preserve line breaks & leading bullet markers ("• ", "- ")
  return text
    .split('\n')
    .map((line) => {
      if (!line.trim()) return line;
      const m = line.match(/^(\s*(?:[•\-–—*·]\s+)?)(.*)$/);
      const prefix = m?.[1] ?? '';
      const rest = m?.[2] ?? line;
      if (!rest) return line;
      const lower = rest.toLowerCase();
      // Capitalize first letter after start of line or sentence-ending punctuation (. ! ?)
      let capNext = true;
      let out = '';
      for (let i = 0; i < lower.length; i++) {
        const ch = lower[i];
        if (capNext && /[a-z]/.test(ch)) {
          out += ch.toUpperCase();
          capNext = false;
        } else {
          out += ch;
          if (ch === '.' || ch === '!' || ch === '?') {
            capNext = true;
          }
        }
      }
      // Keep standalone English pronoun "I" capitalized
      out = out.replace(/(^|\s)i(\s|['’]|$)/g, '$1I$2');
      return prefix + out;
    })
    .join('\n');
}

/**
 * Match the casing pattern of the user's written word onto a dictionary/vocab suggestion.
 * Never forces capitals unless the original word was written in ALL CAPS.
 */
export function matchWordCasing(original: string, suggestion: string): string {
  if (!original || !suggestion) return suggestion;
  const letters = original.replace(/[^A-Za-z]/g, '');
  if (letters.length === 0) return suggestion;
  if (letters.length >= 2 && letters === letters.toUpperCase()) {
    return suggestion.toUpperCase();
  }
  if (
    original[0] === original[0].toUpperCase() &&
    original[0] !== original[0].toLowerCase() &&
    original.slice(1) === original.slice(1).toLowerCase()
  ) {
    return suggestion[0].toUpperCase() + suggestion.slice(1).toLowerCase();
  }
  if (letters === letters.toLowerCase()) {
    return suggestion.toLowerCase();
  }
  return suggestion;
}

/**
 * Records a user correction into local personal vocabulary so future recognitions
 * automatically prefer the user's spelling/word.
 */
export function recordUserCorrection(
  originalRaw: string,
  correctedRaw: string
): void {
  const {core: orig} = stripEdgePunct(originalRaw.trim());
  const {core: corr} = stripEdgePunct(correctedRaw.trim());
  if (!corr || corr.length < 2 || /[\r\n]/.test(corr) || corr.split(/\s+/).length > 2) return;
  if (orig && orig === corr) return;

  const map = readVocabMap();
  const key = corr.toLowerCase();
  const existing = map[key];
  const origLower = orig.toLowerCase();
  const variants = existing ? [...existing.variants] : [];
  if (origLower && origLower !== key && !variants.includes(origLower)) {
    variants.push(origLower);
    if (variants.length > 12) variants.shift();
  }
  map[key] = {
    key,
    word: corr,
    variants,
    count: (existing?.count ?? 0) + 1,
    updatedAt: Date.now(),
  };
  writeVocabMap(map);
}

/**
 * Records word-level diffs between recognized text and user-edited text.
 */
export function learnFromTextEdit(beforeText: string, afterText: string): number {
  const a = beforeText.trim().split(/\s+/).filter(Boolean);
  const b = afterText.trim().split(/\s+/).filter(Boolean);
  if (a.length === 0 || b.length === 0) return 0;
  let learned = 0;

  if (a.length === b.length) {
    for (let i = 0; i < a.length; i++) {
      const o = stripEdgePunct(a[i]).core;
      const c = stripEdgePunct(b[i]).core;
      if (o && c && o !== c && c.length >= 2 && levenshteinDistance(o.toLowerCase(), c.toLowerCase()) <= 3) {
        recordUserCorrection(o, c);
        learned++;
      }
    }
    return learned;
  }

  // Handle single 2->1 merge (e.g. "photo synthesis" -> "photosynthesis")
  if (a.length === b.length + 1) {
    let prefix = 0;
    while (prefix < b.length && a[prefix] === b[prefix]) prefix++;
    let suffix = 0;
    while (
      suffix < b.length - prefix &&
      a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
    ) {
      suffix++;
    }
    if (prefix + suffix === b.length - 1) {
      const mergedOrig = stripEdgePunct(`${a[prefix]} ${a[prefix + 1]}`).core;
      const corr = stripEdgePunct(b[prefix]).core;
      if (mergedOrig && corr && corr.length >= 3) {
        recordUserCorrection(mergedOrig, corr);
        learned++;
      }
    }
    return learned;
  }

  // Handle single 1->2 split (e.g. "plantstake" -> "plants take")
  if (b.length === a.length + 1) {
    let prefix = 0;
    while (prefix < a.length && a[prefix] === b[prefix]) prefix++;
    let suffix = 0;
    while (
      suffix < a.length - prefix &&
      a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
    ) {
      suffix++;
    }
    if (prefix + suffix === a.length - 1) {
      const orig = stripEdgePunct(a[prefix]).core;
      const corr1 = stripEdgePunct(b[prefix]).core;
      const corr2 = stripEdgePunct(b[prefix + 1]).core;
      const compactOrig = orig.toLowerCase().replace(/\s+/g, '');
      const compactCorr = `${corr1}${corr2}`.toLowerCase();
      if (orig && corr1 && corr2 && levenshteinDistance(compactOrig, compactCorr) <= 2) {
        recordUserCorrection(orig, `${corr1} ${corr2}`);
        learned++;
      }
    }
  }
  return learned;
}

export function listPersonalVocab(): PersonalVocabEntry[] {
  return Object.values(readVocabMap()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function removePersonalVocabEntry(key: string): void {
  const map = readVocabMap();
  delete map[key.toLowerCase()];
  writeVocabMap(map);
}

export function clearPersonalVocab(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(PERSONAL_VOCAB_KEY);
  } catch {
    // ignore
  }
}

export function extractWordsFromText(text: string | undefined): string[] {
  if (!text) return [];
  const matches = text.match(/[A-Za-z][A-Za-z'’\-]{2,}/g) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const k = m.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(m);
      if (out.length >= 400) break;
    }
  }
  return out;
}

/**
 * Loads the user's saved Dictionary words + custom Dictionary entries safely (never throws).
 */
export async function loadSavedDictionaryWords(): Promise<string[]> {
  try {
    const [saved, custom] = await Promise.all([
      listMySavedWords().catch(() => []),
      listCustomDictionaryEntries().catch(() => []),
    ]);
    const out: string[] = [];
    for (const s of saved) {
      if (s.word?.trim()) out.push(s.word.trim());
    }
    for (const c of custom) {
      if (c.word?.trim()) out.push(c.word.trim());
    }
    return out;
  } catch {
    return [];
  }
}

export interface LexiconCleanupOptions {
  /** Extra words already on the page, document, or subject glossary */
  pageWords?: string[];
  /** Saved words from user's personal Dictionary list */
  savedWords?: string[];
  /** Confidence threshold below which words are cleaned & marked uncertain */
  lowConfidenceThreshold?: number;
  /** Whether to consult the bundled English dictionary (safe no-op if not loaded) */
  useBundledDictionary?: boolean;
}

export interface LexiconCleanupResult {
  words: HandwritingWordResult[];
  correctionsCount: number;
  usedPersonalVocab: boolean;
  usedPageWords: boolean;
  usedDictionary: boolean;
}

/**
 * Cleans up low-confidence recognized words using:
 * 1) User's personal vocabulary corrections (highest priority)
 * 2) Saved Dictionary words & words already on the page
 * 3) Bundled English dictionary spellings (when loaded)
 *
 * Keeps low-confidence words marked `lowConfidence: true` so the amber dot
 * and long-press alternatives menu always stay honest and reversible.
 */
export function cleanupWordsWithLexicon(
  words: HandwritingWordResult[],
  options: LexiconCleanupOptions = {}
): LexiconCleanupResult {
  if (words.length === 0) {
    return {
      words,
      correctionsCount: 0,
      usedPersonalVocab: false,
      usedPageWords: false,
      usedDictionary: false,
    };
  }

  const threshold = options.lowConfidenceThreshold ?? 0.65;
  const vocabEntries = listPersonalVocab();
  const vocabByVariant = new Map<string, PersonalVocabEntry>();
  const vocabByKey = new Map<string, PersonalVocabEntry>();
  for (const entry of vocabEntries) {
    vocabByKey.set(entry.key, entry);
    for (const v of entry.variants) {
      vocabByVariant.set(v.toLowerCase(), entry);
    }
  }

  const contextWords = new Map<string, string>();
  for (const w of options.savedWords ?? []) {
    const clean = stripEdgePunct(w.trim()).core;
    if (clean.length >= 2) contextWords.set(clean.toLowerCase(), clean);
  }
  for (const w of options.pageWords ?? []) {
    const clean = stripEdgePunct(w.trim()).core;
    if (clean.length >= 3) {
      const k = clean.toLowerCase();
      if (!contextWords.has(k)) contextWords.set(k, clean);
    }
  }

  let correctionsCount = 0;
  let usedPersonalVocab = false;
  let usedPageWords = false;
  let usedDictionary = false;

  const updated = words.map((word) => {
    const {lead, core, trail} = stripEdgePunct(word.text);
    // Skip numbers, single chars, bullets, or non-Latin words
    if (!core || core.length < 2 || !/[A-Za-z]/.test(core) || /^\d+$/.test(core)) {
      return word;
    }

    const lower = core.toLowerCase();
    const alts: HandwritingWordAlternative[] = [...(word.alternatives ?? [])];
    const addAlt = (candidateText: string, confidence: number) => {
      const full = `${lead}${candidateText}${trail}`;
      if (!alts.some((a) => a.text === full)) {
        alts.push({text: full, confidence});
      }
    };

    // 1. Personal vocabulary EXACT misreading match (always apply — user explicitly taught us!)
    const exactVocab = vocabByVariant.get(lower);
    if (exactVocab) {
      const cased = matchWordCasing(core, exactVocab.word);
      const nextText = `${lead}${cased}${trail}`;
      addAlt(core, word.confidence);
      const bumpedConf = Math.max(word.confidence, 0.78);
      // Put corrected word first
      const sortedAlts = [
        {text: nextText, confidence: bumpedConf},
        ...alts.filter((a) => a.text !== nextText),
      ].slice(0, 5);
      correctionsCount++;
      usedPersonalVocab = true;
      return {
        ...word,
        text: nextText,
        confidence: bumpedConf,
        lowConfidence: bumpedConf < threshold,
        alternatives: sortedAlts,
      };
    }

    // If word is already known in personal vocab / page words / dictionary and reasonably confident, keep it!
    const inKnownContext =
      vocabByKey.has(lower) || contextWords.has(lower);
    let inDictionary = false;
    if (options.useBundledDictionary !== false && core.length >= 2) {
      try {
        inDictionary = lookupWordOrPhrase(lower, {sourceLang: 'en'}).found;
      } catch {
        inDictionary = false;
      }
    }

    if (word.confidence >= 0.78 && (inKnownContext || inDictionary)) {
      return word;
    }

    // Already valid dictionary/context word with decent confidence -> keep original as-is
    if ((inKnownContext || inDictionary) && word.confidence >= threshold) {
      return word;
    }

    // Only auto-correct when confidence is below threshold OR the word isn't found in dictionary/context
    const maxDist = core.length >= 6 ? 2 : 1;
    let bestCand: {word: string; source: 'vocab' | 'context' | 'dict'; dist: number} | null = null;

    // 2. Fuzzy match against personal vocabulary
    for (const entry of vocabEntries) {
      if (Math.abs(entry.key.length - lower.length) > maxDist) continue;
      const d = levenshteinDistance(lower, entry.key);
      if (d > 0 && d <= maxDist) {
        if (!bestCand || d < bestCand.dist) {
          bestCand = {word: entry.word, source: 'vocab', dist: d};
        }
        addAlt(matchWordCasing(core, entry.word), Math.max(0.55, 0.85 - d * 0.14));
      }
    }

    // 3. Fuzzy match against saved Dictionary words & words already on the page
    if (!bestCand || bestCand.dist > 1) {
      for (const [k, origForm] of contextWords) {
        if (Math.abs(k.length - lower.length) > maxDist) continue;
        const d = levenshteinDistance(lower, k);
        if (d > 0 && d <= maxDist) {
          addAlt(matchWordCasing(core, origForm), Math.max(0.52, 0.8 - d * 0.14));
          if (!bestCand || d < bestCand.dist) {
            bestCand = {word: origForm, source: 'context', dist: d};
          }
        }
      }
    }

    // 4. Bundled English dictionary spelling suggestions
    if (options.useBundledDictionary !== false && !inDictionary) {
      try {
        const dictSuggestions = suggestCloseSpellings(lower, 4);
        for (const sg of dictSuggestions) {
          const d = levenshteinDistance(lower, sg.toLowerCase());
          if (d === 0 || d > maxDist) continue;
          addAlt(matchWordCasing(core, sg), Math.max(0.42, 0.72 - d * 0.14));
          if (!bestCand || d < bestCand.dist) {
            bestCand = {word: sg, source: 'dict', dist: d};
          }
        }
      } catch {
        // Dictionary not loaded yet; skip silently
      }
    }

    // Only auto-replace when we have a crisp close match AND original word was low-confidence or unknown
    if (
      bestCand &&
      bestCand.dist <= 1 &&
      (word.confidence < threshold || (!inDictionary && !inKnownContext && word.confidence < 0.78))
    ) {
      const cased = matchWordCasing(core, bestCand.word);
      const nextText = `${lead}${cased}${trail}`;
      // Stay cautious: keep lowConfidence true if original was very weak so user still sees the amber dot
      const nextConf =
        bestCand.source === 'vocab'
          ? Math.max(word.confidence, 0.74)
          : bestCand.source === 'context'
            ? Math.max(word.confidence, 0.68)
            : Math.min(0.64, Math.max(word.confidence, 0.56));
      const sortedAlts = [
        {text: nextText, confidence: nextConf},
        ...alts.filter((a) => a.text !== nextText),
      ].slice(0, 5);
      correctionsCount++;
      if (bestCand.source === 'vocab') usedPersonalVocab = true;
      else if (bestCand.source === 'context') usedPageWords = true;
      else usedDictionary = true;
      return {
        ...word,
        text: nextText,
        confidence: nextConf,
        lowConfidence: nextConf < threshold,
        alternatives: sortedAlts,
      };
    }

    return {
      ...word,
      alternatives: alts.slice(0, 5),
    };
  });

  return {
    words: updated,
    correctionsCount,
    usedPersonalVocab,
    usedPageWords,
    usedDictionary,
  };
}

/**
 * Pure Word Error Rate (WER) calculation for the Handwriting Test Page.
 */
export function computeWordErrorRate(expected: string, actual: string): number {
  const ref = expected.trim().split(/\s+/).filter(Boolean);
  const hyp = actual.trim().split(/\s+/).filter(Boolean);
  if (ref.length === 0) return hyp.length > 0 ? 1 : 0;
  const dp: number[][] = Array.from({length: ref.length + 1}, (_, i) =>
    Array.from({length: hyp.length + 1}, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= ref.length; i++) {
    for (let j = 1; j <= hyp.length; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[ref.length][hyp.length] / ref.length;
}
