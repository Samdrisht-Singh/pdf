import type {PdfAnnotation} from '../types/document';

export const SPACED_INTERVAL_DAYS = [1, 3, 7, 21] as const;

export interface SpacedReminderItem {
  id: string;
  docKey: string;
  docName: string;
  pageNumber: number;
  snippet: string;
  stageIndex: number; // 0->1d, 1->3d, 2->7d, 3->21d, 4->mastered
  nextDueAt: number;
  createdAt: number;
  lastReviewedAt?: number;
}

export type FlashcardKind = 'basic' | 'formula' | 'definition' | 'cornell';

export interface StudyFlashcard {
  id: string;
  docKey: string;
  pageNumber: number;
  kind: FlashcardKind;
  front: string;
  back: string;
  sourceHighlightId?: string;
  reviews: number;
  correctCount: number;
  streakWeak: boolean; // flagged when missed or shaky
  lastReviewedAt?: number;
  createdAt: number;
}

export type MistakeReason =
  | 'concept-gap'
  | 'silly-slip'
  | 'formula-forgot'
  | 'misread-question'
  | 'time-pressure'
  | 'calculation';

export const MISTAKE_REASONS: {id: MistakeReason; label: string}[] = [
  {id: 'concept-gap', label: 'Concept gap'},
  {id: 'formula-forgot', label: 'Forgot formula'},
  {id: 'silly-slip', label: 'Silly slip'},
  {id: 'misread-question', label: 'Misread question'},
  {id: 'calculation', label: 'Calculation error'},
  {id: 'time-pressure', label: 'Time pressure'},
];

export interface MistakeEntry {
  id: string;
  docKey: string;
  pageNumber: number;
  topic: string;
  whatWentWrong: string;
  reason: MistakeReason;
  correction: string;
  resolved: boolean;
  createdAt: number;
}

export interface ExamCountdown {
  id: string;
  examName: string;
  examDateIso: string; // YYYY-MM-DD
  totalPages: number;
  completedPages: number;
  createdAt: number;
}

export interface RecallSessionRecord {
  id: string;
  docKey: string;
  pageNumber: number;
  mode: 'draw' | 'teach-back';
  prompt: string;
  durationSec: number;
  sketchDataUrl?: string;
  audioDataUrl?: string;
  notes?: string;
  createdAt: number;
}

export interface RevisionMemoryStore {
  reminders: SpacedReminderItem[];
  flashcards: StudyFlashcard[];
  mistakes: MistakeEntry[];
  exams: ExamCountdown[];
  recallSessions: RecallSessionRecord[];
  /** YYYY-MM-DD -> cards reviewed count for calm weekly summary */
  cardsReviewedByDate: Record<string, number>;
}

export const DEFAULT_REVISION_STORE: RevisionMemoryStore = {
  reminders: [],
  flashcards: [],
  mistakes: [],
  exams: [],
  recallSessions: [],
  cardsReviewedByDate: {},
};

const STORAGE_KEY = 'ff_revision_memory_v1';
const DAY_MS = 24 * 60 * 60 * 1000;

function todayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadRevisionMemoryStore(): RevisionMemoryStore {
  try {
    if (typeof localStorage === 'undefined') return {...DEFAULT_REVISION_STORE};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_REVISION_STORE};
    const parsed = JSON.parse(raw) as Partial<RevisionMemoryStore>;
    return {
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      recallSessions: Array.isArray(parsed.recallSessions)
        ? parsed.recallSessions.slice(-24)
        : [],
      cardsReviewedByDate:
        parsed.cardsReviewedByDate && typeof parsed.cardsReviewedByDate === 'object'
          ? parsed.cardsReviewedByDate
          : {},
    };
  } catch {
    return {...DEFAULT_REVISION_STORE};
  }
}

export function saveRevisionMemoryStore(
  next: RevisionMemoryStore
): RevisionMemoryStore {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore quota errors
  }
  return next;
}

export function scheduleSpacedReminder(
  store: RevisionMemoryStore,
  input: {docKey: string; docName: string; pageNumber: number; snippet: string},
  nowMs: number = Date.now()
): RevisionMemoryStore {
  const item: SpacedReminderItem = {
    id: `sr-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    docKey: input.docKey,
    docName: input.docName,
    pageNumber: input.pageNumber,
    snippet: input.snippet.trim() || `Page ${input.pageNumber}`,
    stageIndex: 0,
    nextDueAt: nowMs + SPACED_INTERVAL_DAYS[0] * DAY_MS,
    createdAt: nowMs,
  };
  return saveRevisionMemoryStore({
    ...store,
    reminders: [item, ...store.reminders],
  });
}

export function reviewSpacedReminder(
  store: RevisionMemoryStore,
  reminderId: string,
  remembered: boolean,
  nowMs: number = Date.now()
): RevisionMemoryStore {
  const nextReminders = store.reminders.map((r) => {
    if (r.id !== reminderId) return r;
    if (!remembered) {
      return {
        ...r,
        stageIndex: 0,
        nextDueAt: nowMs + SPACED_INTERVAL_DAYS[0] * DAY_MS,
        lastReviewedAt: nowMs,
      };
    }
    const nextStage = Math.min(SPACED_INTERVAL_DAYS.length, r.stageIndex + 1);
    const intervalDays =
      SPACED_INTERVAL_DAYS[Math.min(nextStage, SPACED_INTERVAL_DAYS.length - 1)];
    return {
      ...r,
      stageIndex: nextStage,
      nextDueAt:
        nextStage >= SPACED_INTERVAL_DAYS.length
          ? nowMs + 30 * DAY_MS
          : nowMs + intervalDays * DAY_MS,
      lastReviewedAt: nowMs,
    };
  });
  return saveRevisionMemoryStore({...store, reminders: nextReminders});
}

export function removeSpacedReminder(
  store: RevisionMemoryStore,
  reminderId: string
): RevisionMemoryStore {
  return saveRevisionMemoryStore({
    ...store,
    reminders: store.reminders.filter((r) => r.id !== reminderId),
  });
}

export function getDueReminders(
  reminders: SpacedReminderItem[],
  nowMs: number = Date.now()
): SpacedReminderItem[] {
  return reminders
    .filter((r) => r.nextDueAt <= nowMs)
    .sort((a, b) => a.nextDueAt - b.nextDueAt);
}

/**
 * Generates flashcards automatically from highlights & Cornell cue lines without duplicating existing cards.
 */
export function generateFlashcardsFromHighlightsAndCues(
  store: RevisionMemoryStore,
  docKey: string,
  annotations: PdfAnnotation[],
  cornellCues: {pageNumber: number; cue: string; answer: string}[] = []
): {nextStore: RevisionMemoryStore; addedCount: number} {
  const existingSourceIds = new Set(
    store.flashcards.map((c) => c.sourceHighlightId).filter(Boolean)
  );
  const existingFronts = new Set(
    store.flashcards
      .filter((c) => c.docKey === docKey)
      .map((c) => c.front.trim().toLowerCase())
  );
  const now = Date.now();
  const added: StudyFlashcard[] = [];

  for (const ann of annotations) {
    if (ann.tool !== 'highlight' && ann.tool !== 'underline') continue;
    const text = (ann.text || '').trim();
    if (text.length < 8) continue;
    if (existingSourceIds.has(ann.id)) continue;

    // Detect formula vs definition vs general highlight (avoid treating hyphens in words like "semi-permeable" as minus)
    const isFormula =
      (/(?:[=×÷√∑∫^]|->|⇒)/.test(text) || /\s[+\-*/]\s/.test(text)) &&
      text.length <= 140;
    const defMatch = text.match(
      /^([^:–—-]{3,42})\s*(?::|is defined as|refers to|means|–|—)\s*(.+)$/i
    );

    let kind: FlashcardKind = 'basic';
    let front = '';
    let back = '';

    if (isFormula) {
      kind = 'formula';
      front = ann.comment?.trim()
        ? `Formula: ${ann.comment.trim()}`
        : `Recall the formula from page ${ann.pageNumber}`;
      back = text;
    } else if (defMatch) {
      kind = 'definition';
      front = `Define: ${defMatch[1].trim()}`;
      back = defMatch[2].trim();
    } else {
      front = ann.comment?.trim()
        ? ann.comment.trim()
        : `Key idea on p.${ann.pageNumber}: "${text.slice(0, 42)}${text.length > 42 ? '…' : ''}"`;
      back = text;
    }

    if (existingFronts.has(front.toLowerCase())) continue;
    existingFronts.add(front.toLowerCase());
    added.push({
      id: `fc-${now}-${Math.random().toString(36).slice(2, 6)}`,
      docKey,
      pageNumber: ann.pageNumber,
      kind,
      front,
      back,
      sourceHighlightId: ann.id,
      reviews: 0,
      correctCount: 0,
      streakWeak: false,
      createdAt: now,
    });
  }

  for (const c of cornellCues) {
    const front = c.cue.trim();
    const back = c.answer.trim();
    if (!front || !back || existingFronts.has(front.toLowerCase())) continue;
    existingFronts.add(front.toLowerCase());
    added.push({
      id: `fc-cornell-${now}-${Math.random().toString(36).slice(2, 6)}`,
      docKey,
      pageNumber: c.pageNumber,
      kind: 'cornell',
      front,
      back,
      reviews: 0,
      correctCount: 0,
      streakWeak: false,
      createdAt: now,
    });
  }

  if (added.length === 0) return {nextStore: store, addedCount: 0};
  const nextStore = saveRevisionMemoryStore({
    ...store,
    flashcards: [...added, ...store.flashcards],
  });
  return {nextStore, addedCount: added.length};
}

export function addManualFlashcard(
  store: RevisionMemoryStore,
  input: {
    docKey: string;
    pageNumber: number;
    kind: FlashcardKind;
    front: string;
    back: string;
  }
): RevisionMemoryStore {
  const card: StudyFlashcard = {
    id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docKey: input.docKey,
    pageNumber: input.pageNumber,
    kind: input.kind,
    front: input.front.trim(),
    back: input.back.trim(),
    reviews: 0,
    correctCount: 0,
    streakWeak: false,
    createdAt: Date.now(),
  };
  return saveRevisionMemoryStore({
    ...store,
    flashcards: [card, ...store.flashcards],
  });
}

export function rateFlashcard(
  store: RevisionMemoryStore,
  cardId: string,
  outcome: 'got-it' | 'shaky' | 'missed',
  nowMs: number = Date.now()
): RevisionMemoryStore {
  const dateK = todayKey(new Date(nowMs));
  const nextCards = store.flashcards.map((c) => {
    if (c.id !== cardId) return c;
    const reviews = c.reviews + 1;
    const correctCount = c.correctCount + (outcome === 'got-it' ? 1 : 0);
    const accuracy = correctCount / reviews;
    const streakWeak =
      outcome !== 'got-it' || (reviews >= 2 && accuracy < 0.65);
    return {
      ...c,
      reviews,
      correctCount,
      streakWeak,
      lastReviewedAt: nowMs,
    };
  });
  return saveRevisionMemoryStore({
    ...store,
    flashcards: nextCards,
    cardsReviewedByDate: {
      ...store.cardsReviewedByDate,
      [dateK]: (store.cardsReviewedByDate[dateK] ?? 0) + 1,
    },
  });
}

export function removeFlashcard(
  store: RevisionMemoryStore,
  cardId: string
): RevisionMemoryStore {
  return saveRevisionMemoryStore({
    ...store,
    flashcards: store.flashcards.filter((c) => c.id !== cardId),
  });
}

export function addMistakeEntry(
  store: RevisionMemoryStore,
  input: Omit<MistakeEntry, 'id' | 'resolved' | 'createdAt'>
): RevisionMemoryStore {
  const entry: MistakeEntry = {
    ...input,
    id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    resolved: false,
    createdAt: Date.now(),
  };
  return saveRevisionMemoryStore({
    ...store,
    mistakes: [entry, ...store.mistakes],
  });
}

export function toggleMistakeResolved(
  store: RevisionMemoryStore,
  mistakeId: string
): RevisionMemoryStore {
  return saveRevisionMemoryStore({
    ...store,
    mistakes: store.mistakes.map((m) =>
      m.id === mistakeId ? {...m, resolved: !m.resolved} : m
    ),
  });
}

export function removeMistakeEntry(
  store: RevisionMemoryStore,
  mistakeId: string
): RevisionMemoryStore {
  return saveRevisionMemoryStore({
    ...store,
    mistakes: store.mistakes.filter((m) => m.id !== mistakeId),
  });
}

export function upsertExamCountdown(
  store: RevisionMemoryStore,
  input: {
    id?: string;
    examName: string;
    examDateIso: string;
    totalPages: number;
    completedPages: number;
  }
): RevisionMemoryStore {
  const now = Date.now();
  if (input.id) {
    return saveRevisionMemoryStore({
      ...store,
      exams: store.exams.map((ex) =>
        ex.id === input.id
          ? {
              ...ex,
              examName: input.examName.trim(),
              examDateIso: input.examDateIso,
              totalPages: Math.max(1, Math.round(input.totalPages)),
              completedPages: Math.max(0, Math.round(input.completedPages)),
            }
          : ex
      ),
    });
  }
  const created: ExamCountdown = {
    id: `exam-${now}-${Math.random().toString(36).slice(2, 5)}`,
    examName: input.examName.trim() || 'Upcoming Exam',
    examDateIso: input.examDateIso,
    totalPages: Math.max(1, Math.round(input.totalPages)),
    completedPages: Math.max(0, Math.round(input.completedPages)),
    createdAt: now,
  };
  return saveRevisionMemoryStore({
    ...store,
    exams: [created, ...store.exams],
  });
}

export function removeExamCountdown(
  store: RevisionMemoryStore,
  examId: string
): RevisionMemoryStore {
  return saveRevisionMemoryStore({
    ...store,
    exams: store.exams.filter((e) => e.id !== examId),
  });
}

export function computeExamDailyTarget(
  exam: ExamCountdown,
  nowMs: number = Date.now()
): {daysLeft: number; remainingPages: number; pagesPerDay: number} {
  const targetMs = new Date(`${exam.examDateIso}T00:00:00`).getTime();
  const todayStart = new Date(nowMs);
  todayStart.setHours(0, 0, 0, 0);
  const diffDays = Number.isFinite(targetMs)
    ? Math.max(0, Math.ceil((targetMs - todayStart.getTime()) / DAY_MS))
    : 0;
  const remainingPages = Math.max(0, exam.totalPages - exam.completedPages);
  const divisor = Math.max(1, diffDays);
  return {
    daysLeft: diffDays,
    remainingPages,
    pagesPerDay: remainingPages === 0 ? 0 : Math.ceil(remainingPages / divisor),
  };
}

export function saveRecallSession(
  store: RevisionMemoryStore,
  session: Omit<RecallSessionRecord, 'id' | 'createdAt'>
): RevisionMemoryStore {
  const rec: RecallSessionRecord = {
    ...session,
    id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    createdAt: Date.now(),
  };
  return saveRevisionMemoryStore({
    ...store,
    recallSessions: [rec, ...store.recallSessions].slice(0, 20),
  });
}
