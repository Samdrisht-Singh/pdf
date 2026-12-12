import type {
  NotebookDocState,
  PdfAnnotation,
  StudyNotebook,
} from '../types/document';

export interface StudyDoubtItem {
  id: string;
  pageNumber: number;
  text: string;
  createdAt: number;
  resolved: boolean;
}

export interface StudyReviewMeta {
  /** Key: highlight annotation ID or occlusion mask ID */
  id: string;
  kind: 'highlight' | 'occlusion';
  streak: number;
  knownCount: number;
  missCount: number;
  lastReviewedAt: number;
  /** Epoch ms when the item should return (missed -> next day) */
  nextReviewAt: number;
}

export interface ImageOcclusionMask {
  id: string;
  pageNumber: number;
  /** Normalized 0..1 coordinates relative to PDF page */
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  color: string;
  createdAt: number;
}

export interface GatekeeperPageRule {
  pageNumber: number;
  prompt: string;
  answerHint?: string;
  createdAt: number;
}

export interface StudySessionRecord {
  id: string;
  completedAt: number;
  focusMinutes: number;
  cardsReviewed: number;
  cardsKnew: number;
  doubtsCaptured: number;
  accuracyPct: number;
}

export interface StudyPastBestStats {
  bestAccuracyPct: number;
  longestSprintMinutes: number;
  mostCardsInSession: number;
  totalFocusMinutes: number;
  totalReviews: number;
  totalSprintsCompleted: number;
}

export interface DocumentStudyModeState {
  focusMinutes: number;
  breakMinutes: number;
  doubts: StudyDoubtItem[];
  reviews: Record<string, StudyReviewMeta>;
  occlusionMasks: ImageOcclusionMask[];
  gatekeepers: GatekeeperPageRule[];
  pastBest: StudyPastBestStats;
  sessions: StudySessionRecord[];
}

export interface ClozeBattleCard {
  id: string;
  annotationId: string;
  pageNumber: number;
  originalText: string;
  maskedText: string;
  hiddenWords: string[];
  color: string;
  review: StudyReviewMeta | null;
  isDue: boolean;
}

export interface BreakCornellCue {
  id: string;
  pageNumber: number;
  question: string;
  answer: string;
  source: 'study-notes' | 'cornell-page';
}

export const DEFAULT_STUDY_MODE_STATE: DocumentStudyModeState = {
  focusMinutes: 25,
  breakMinutes: 5,
  doubts: [],
  reviews: {},
  occlusionMasks: [],
  gatekeepers: [],
  pastBest: {
    bestAccuracyPct: 0,
    longestSprintMinutes: 0,
    mostCardsInSession: 0,
    totalFocusMinutes: 0,
    totalReviews: 0,
    totalSprintsCompleted: 0,
  },
  sessions: [],
};

export const OCCLUSION_MASK_COLORS = [
  '#1e293b',
  '#b91c1c',
  '#1d4ed8',
  '#0f766e',
  '#7c3aed',
];

const STUDY_STORAGE_PREFIX = 'folioforge_study_mode_v1::';
const DAY_MS = 24 * 60 * 60 * 1000;

function getStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined') {
      return (globalThis as {localStorage?: Storage}).localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function sanitizeStudyModeState(
  raw?: Partial<DocumentStudyModeState> | null
): DocumentStudyModeState {
  const src = raw ?? {};
  return {
    focusMinutes: Math.max(
      1,
      Math.min(120, Math.round(Number(src.focusMinutes) || 25))
    ),
    breakMinutes: Math.max(
      1,
      Math.min(60, Math.round(Number(src.breakMinutes) || 5))
    ),
    doubts: Array.isArray(src.doubts) ? src.doubts : [],
    reviews:
      src.reviews && typeof src.reviews === 'object' ? {...src.reviews} : {},
    occlusionMasks: Array.isArray(src.occlusionMasks) ? src.occlusionMasks : [],
    gatekeepers: Array.isArray(src.gatekeepers) ? src.gatekeepers : [],
    pastBest: {
      ...DEFAULT_STUDY_MODE_STATE.pastBest,
      ...(src.pastBest ?? {}),
    },
    sessions: Array.isArray(src.sessions) ? src.sessions.slice(0, 60) : [],
  };
}

export function loadDocumentStudyMode(docKey: string): DocumentStudyModeState {
  if (!docKey) return sanitizeStudyModeState(DEFAULT_STUDY_MODE_STATE);
  try {
    const raw = getStorage()?.getItem(`${STUDY_STORAGE_PREFIX}${docKey}`);
    if (!raw) return sanitizeStudyModeState(DEFAULT_STUDY_MODE_STATE);
    return sanitizeStudyModeState(
      JSON.parse(raw) as Partial<DocumentStudyModeState>
    );
  } catch {
    return sanitizeStudyModeState(DEFAULT_STUDY_MODE_STATE);
  }
}

export function saveDocumentStudyMode(
  docKey: string,
  state: DocumentStudyModeState
): void {
  if (!docKey) return;
  try {
    getStorage()?.setItem(
      `${STUDY_STORAGE_PREFIX}${docKey}`,
      JSON.stringify(sanitizeStudyModeState(state))
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Computes the remaining ink drain ratio (1.0 = full ink at start, 0.0 = empty).
 */
export function computeSprintInkRatio(
  remainingSeconds: number,
  totalSeconds: number
): number {
  if (totalSeconds <= 0) return 0;
  return Math.max(0, Math.min(1, remainingSeconds / totalSeconds));
}

export function formatStudyTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'your',
  'have',
  'been',
  'were',
  'they',
  'their',
  'there',
  'when',
  'where',
  'which',
  'about',
  'also',
  'only',
  'more',
  'most',
  'than',
  'then',
  'some',
  'such',
  'very',
  'each',
  'other',
  'through',
]);

/**
 * Turns a highlighted passage into a deterministic fill-in-the-blank cloze prompt
 * by blanking key content terms (length >= 4, non-stopwords, up to 3 blanks).
 */
export function generateClozeFromHighlight(text: string): {
  maskedText: string;
  hiddenWords: string[];
} {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return {maskedText: '', hiddenWords: []};

  const tokens = clean.split(' ');
  if (tokens.length === 1) {
    return {maskedText: '______', hiddenWords: [clean]};
  }

  // Score candidate words by length & specificity (digits, capitalized terms, long nouns)
  const candidates: Array<{idx: number; score: number; word: string}> = [];
  tokens.forEach((rawToken, idx) => {
    const bare = rawToken.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (bare.length < 4) return;
    if (STOP_WORDS.has(bare.toLowerCase())) return;
    let score = bare.length;
    if (/\d/.test(bare)) score += 6;
    if (idx > 0 && /^[A-Z]/.test(bare)) score += 4;
    candidates.push({idx, score, word: bare});
  });

  if (candidates.length === 0) {
    const longestIdx = tokens.reduce(
      (best, cur, idx) => (cur.length > tokens[best].length ? idx : best),
      0
    );
    const hidden = tokens[longestIdx];
    const out = tokens.map((t, i) => (i === longestIdx ? '______' : t));
    return {maskedText: out.join(' '), hiddenWords: [hidden]};
  }

  const maxBlanks = Math.max(1, Math.min(3, Math.ceil(tokens.length / 6)));
  candidates.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const pickedIndices = new Set<number>();
  for (const c of candidates) {
    if (pickedIndices.size >= maxBlanks) break;
    // Avoid adjacent blanks when possible so context remains readable
    if (pickedIndices.has(c.idx - 1) || pickedIndices.has(c.idx + 1)) {
      if (candidates.length > maxBlanks + 1) continue;
    }
    pickedIndices.add(c.idx);
  }

  const orderedPicked = Array.from(pickedIndices).sort((a, b) => a - b);
  const hiddenWords: string[] = [];
  const maskedTokens = tokens.map((tok, idx) => {
    if (!pickedIndices.has(idx)) return tok;
    const match = tok.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}]+)([^\p{L}\p{N}]*)$/u);
    if (!match) {
      hiddenWords.push(tok);
      return '______';
    }
    hiddenWords.push(match[2]);
    return `${match[1]}${'_'.repeat(Math.max(4, Math.min(10, match[2].length)))}${match[3]}`;
  });

  // Preserve reading order for hiddenWords
  if (orderedPicked.length !== hiddenWords.length) {
    return {
      maskedText: maskedTokens.join(' '),
      hiddenWords: orderedPicked.map((i) => tokens[i]),
    };
  }
  return {maskedText: maskedTokens.join(' '), hiddenWords};
}

/**
 * Builds the Highlight Battle cloze deck from all highlight annotations.
 */
export function buildHighlightBattleDeck(
  annotations: PdfAnnotation[],
  reviews: Record<string, StudyReviewMeta>,
  nowMs = Date.now()
): ClozeBattleCard[] {
  const highlights = annotations.filter(
    (a) => a.tool === 'highlight' && (a.selectedText ?? '').trim().length > 0
  );

  const cards: ClozeBattleCard[] = highlights.map((ann) => {
    const rawText = (ann.selectedText ?? '').trim();
    const {maskedText, hiddenWords} = generateClozeFromHighlight(rawText);
    const meta = reviews[ann.id] ?? null;
    const isDue = !meta || meta.nextReviewAt <= nowMs;
    return {
      id: `hb-${ann.id}`,
      annotationId: ann.id,
      pageNumber: ann.pageNumber,
      originalText: rawText,
      maskedText,
      hiddenWords,
      color: ann.color,
      review: meta,
      isDue,
    };
  });

  // Sort due/missed cards first, then by page number
  cards.sort((a, b) => {
    if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
    const missA = a.review?.missCount ?? 0;
    const missB = b.review?.missCount ?? 0;
    if (missA !== missB) return missB - missA;
    return a.pageNumber - b.pageNumber;
  });
  return cards;
}

/**
 * Schedules spaced repetition review for Highlight Battle & Image Occlusion cards.
 * - "missed" ALWAYS returns the next day (+24h) and resets streak to 0.
 * - "knew" advances streak intervals: 1d -> 3d -> 7d -> 14d -> 30d.
 */
export function gradeStudyCard(
  existing: StudyReviewMeta | undefined,
  id: string,
  kind: 'highlight' | 'occlusion',
  result: 'knew' | 'missed',
  nowMs = Date.now()
): StudyReviewMeta {
  const prev = existing ?? {
    id,
    kind,
    streak: 0,
    knownCount: 0,
    missCount: 0,
    lastReviewedAt: 0,
    nextReviewAt: nowMs,
  };

  if (result === 'missed') {
    return {
      ...prev,
      id,
      kind,
      streak: 0,
      missCount: prev.missCount + 1,
      lastReviewedAt: nowMs,
      nextReviewAt: nowMs + DAY_MS,
    };
  }

  const nextStreak = prev.streak + 1;
  const intervalDays =
    nextStreak === 1
      ? 1
      : nextStreak === 2
        ? 3
        : nextStreak === 3
          ? 7
          : nextStreak === 4
            ? 14
            : 30;
  return {
    ...prev,
    id,
    kind,
    streak: nextStreak,
    knownCount: prev.knownCount + 1,
    lastReviewedAt: nowMs,
    nextReviewAt: nowMs + intervalDays * DAY_MS,
  };
}

/**
 * Collects Cornell cues from both Study Notebooks and Notebook page Cornell columns
 * so Sprint breaks can calmly present one revision question.
 */
export function collectBreakCornellCues(
  notebooks: StudyNotebook[],
  notebookDocState?: NotebookDocState | null,
  docKey?: string
): BreakCornellCue[] {
  const cues: BreakCornellCue[] = [];

  for (const nb of notebooks) {
    if (docKey && nb.docKey && nb.docKey !== docKey) continue;
    for (const entry of nb.entries) {
      const q = entry.cue.trim();
      if (!q) continue;
      cues.push({
        id: `sn-${nb.id}-${entry.id}`,
        pageNumber: entry.pageNumber ?? 1,
        question: q,
        answer: entry.note.trim() || entry.sourceQuote?.trim() || '',
        source: 'study-notes',
      });
    }
  }

  if (notebookDocState?.cornellCues) {
    for (const [pageStr, rawCues] of Object.entries(
      notebookDocState.cornellCues
    )) {
      const pageNum = Number(pageStr) || 1;
      const summary = notebookDocState.cornellSummaries?.[pageNum]?.trim() || '';
      const lines = rawCues
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      lines.forEach((line, idx) => {
        cues.push({
          id: `nb-${pageNum}-${idx}`,
          pageNumber: pageNum,
          question: line,
          answer: summary,
          source: 'cornell-page',
        });
      });
    }
  }

  return cues;
}

/**
 * Picks a deterministic or rotating break cue from available cues.
 */
export function pickBreakCornellCue(
  cues: BreakCornellCue[],
  seedIndex = 0
): BreakCornellCue | null {
  if (cues.length === 0) return null;
  const idx = Math.abs(Math.floor(seedIndex)) % cues.length;
  return cues[idx];
}

/**
 * Checks whether navigating from `fromPage` to `toPage` crosses a locked Gatekeeper page.
 */
export function findBlockingGatekeeper(
  fromPage: number,
  toPage: number,
  gatekeepers: GatekeeperPageRule[],
  unlockedPages: Set<number>
): GatekeeperPageRule | null {
  if (toPage <= fromPage || gatekeepers.length === 0) return null;
  const sorted = [...gatekeepers].sort((a, b) => a.pageNumber - b.pageNumber);
  for (const gk of sorted) {
    // Crossing past gk.pageNumber (or entering it from before) while locked
    if (
      gk.pageNumber >= fromPage &&
      gk.pageNumber < toPage &&
      !unlockedPages.has(gk.pageNumber)
    ) {
      return gk;
    }
  }
  return null;
}

/**
 * Evaluates a "Fill the Copy" active recall attempt against the original reference text
 * using normalized content-word recall overlap (pure client-side, zero AI).
 */
export function evaluateFillTheCopyRecall(
  userAttempt: string,
  referenceText: string
): {
  scorePct: number;
  matchedKeywords: string[];
  missedKeywords: string[];
} {
  const tokenize = (s: string): string[] =>
    Array.from(
      new Set(
        s
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
      )
    );

  const refTokens = tokenize(referenceText);
  if (refTokens.length === 0) {
    return {scorePct: 100, matchedKeywords: [], missedKeywords: []};
  }
  const userSet = new Set(tokenize(userAttempt));
  const matchedKeywords = refTokens.filter((w) => userSet.has(w));
  const missedKeywords = refTokens.filter((w) => !userSet.has(w));
  const scorePct = Math.round((matchedKeywords.length / refTokens.length) * 100);
  return {
    scorePct,
    matchedKeywords,
    missedKeywords: missedKeywords.slice(0, 18),
  };
}

/**
 * Records a completed study session and updates personal bests ("Beat My Past Self").
 */
export function recordStudySessionStats(
  state: DocumentStudyModeState,
  sessionInput: {
    focusMinutes: number;
    cardsReviewed: number;
    cardsKnew: number;
    doubtsCaptured: number;
  },
  nowMs = Date.now()
): {
  nextState: DocumentStudyModeState;
  beatAccuracyBest: boolean;
  beatSprintBest: boolean;
} {
  const accuracyPct =
    sessionInput.cardsReviewed > 0
      ? Math.round((sessionInput.cardsKnew / sessionInput.cardsReviewed) * 100)
      : 0;

  const prevBest = state.pastBest;
  const beatAccuracyBest =
    sessionInput.cardsReviewed >= 1 &&
    accuracyPct > prevBest.bestAccuracyPct;
  const beatSprintBest =
    sessionInput.focusMinutes > prevBest.longestSprintMinutes;

  const entry: StudySessionRecord = {
    id: `sess-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    completedAt: nowMs,
    focusMinutes: sessionInput.focusMinutes,
    cardsReviewed: sessionInput.cardsReviewed,
    cardsKnew: sessionInput.cardsKnew,
    doubtsCaptured: sessionInput.doubtsCaptured,
    accuracyPct,
  };

  const nextBest: StudyPastBestStats = {
    bestAccuracyPct: Math.max(prevBest.bestAccuracyPct, accuracyPct),
    longestSprintMinutes: Math.max(
      prevBest.longestSprintMinutes,
      sessionInput.focusMinutes
    ),
    mostCardsInSession: Math.max(
      prevBest.mostCardsInSession,
      sessionInput.cardsReviewed
    ),
    totalFocusMinutes: prevBest.totalFocusMinutes + sessionInput.focusMinutes,
    totalReviews: prevBest.totalReviews + sessionInput.cardsReviewed,
    totalSprintsCompleted:
      prevBest.totalSprintsCompleted + (sessionInput.focusMinutes > 0 ? 1 : 0),
  };

  return {
    nextState: {
      ...state,
      pastBest: nextBest,
      sessions: [entry, ...state.sessions].slice(0, 60),
    },
    beatAccuracyBest,
    beatSprintBest,
  };
}
