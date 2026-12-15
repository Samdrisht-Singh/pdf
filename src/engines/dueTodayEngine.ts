/**
 * Unified "Due Today" Queue Engine (Run 6F — ₹0, 100% local & offline).
 *
 * Aggregates all 4 actionable study queues into one calm, prioritized list
 * (zero fake scores, zero gamified streaks):
 *   1. Spaced-repetition cards due today (reminders + highlight/occlusion reviews + unreviewed flashcards)
 *   2. Unresolved doubts (Doubt Parking)
 *   3. Weak spots (low-accuracy / missed flashcards & study review items)
 *   4. Mistake notebook items (unresolved errors)
 */
import type {PdfAnnotation} from '../types/document';
import type {RevisionMemoryStore} from './revisionMemoryEngine';
import type {DocumentStudyModeState} from './studyModeEngine';

export type DueTodayCategory = 'spaced-card' | 'doubt' | 'weak-spot' | 'mistake';

export interface DueTodayItem {
  id: string;
  sourceId: string;
  category: DueTodayCategory;
  sourceKind:
    | 'spaced-reminder'
    | 'flashcard'
    | 'highlight-review'
    | 'occlusion-review'
    | 'doubt'
    | 'mistake';
  title: string;
  detail: string;
  answerHint?: string;
  pageNumber?: number;
  docKey?: string;
  docName?: string;
  dueAt?: number;
  /** Lower number = higher priority in the unified queue */
  priority: number;
  metaLabel: string;
}

export interface DueTodayQueue {
  items: DueTodayItem[];
  counts: {
    all: number;
    spacedCards: number;
    doubts: number;
    weakSpots: number;
    mistakes: number;
  };
}

function getEndOfTodayMs(nowMs: number): number {
  const d = new Date(nowMs);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function buildDueTodayQueue(params: {
  revisionStore: RevisionMemoryStore;
  studyState: DocumentStudyModeState;
  annotations?: PdfAnnotation[];
  activeDocKey?: string;
  activeDocName?: string;
  nowMs?: number;
}): DueTodayQueue {
  const nowMs = params.nowMs ?? Date.now();
  const endOfTodayMs = getEndOfTodayMs(nowMs);
  const items: DueTodayItem[] = [];
  const annById = new Map<string, PdfAnnotation>();
  for (const a of params.annotations ?? []) {
    annById.set(a.id, a);
  }
  const maskById = new Map(
    (params.studyState.occlusionMasks ?? []).map((m) => [m.id, m])
  );

  // 1a. Spaced-repetition reminders due today (or overdue)
  for (const rem of params.revisionStore.reminders) {
    if (rem.nextDueAt <= endOfTodayMs) {
      const overdue = rem.nextDueAt < nowMs - 24 * 60 * 60 * 1000;
      items.push({
        id: `due-rem-${rem.id}`,
        sourceId: rem.id,
        category: 'spaced-card',
        sourceKind: 'spaced-reminder',
        title: rem.snippet,
        detail: `${rem.docName} · Stage ${rem.stageIndex + 1}/4`,
        pageNumber: rem.pageNumber,
        docKey: rem.docKey,
        docName: rem.docName,
        dueAt: rem.nextDueAt,
        priority: overdue ? 1 : 2,
        metaLabel: overdue ? 'Overdue card' : 'Due today',
      });
    }
  }

  // 1b. Flashcards: separate Weak Spots vs Spaced Cards due today
  for (const card of params.revisionStore.flashcards) {
    const accuracy = card.reviews > 0 ? card.correctCount / card.reviews : 1;
    const isWeak =
      card.streakWeak || (card.reviews >= 2 && accuracy < 0.65);

    if (isWeak) {
      items.push({
        id: `due-weak-fc-${card.id}`,
        sourceId: card.id,
        category: 'weak-spot',
        sourceKind: 'flashcard',
        title: card.front,
        detail:
          card.reviews > 0
            ? `Missed / shaky (${card.correctCount}/${card.reviews} correct)`
            : 'Marked weak',
        answerHint: card.back,
        pageNumber: card.pageNumber,
        docKey: card.docKey,
        dueAt: card.lastReviewedAt ?? card.createdAt,
        priority: 3,
        metaLabel: 'Weak flashcard',
      });
    } else {
      const neverReviewed = card.reviews === 0;
      const dueAgain =
        typeof card.lastReviewedAt === 'number' &&
        nowMs - card.lastReviewedAt >= 24 * 60 * 60 * 1000;
      if (neverReviewed || dueAgain) {
        items.push({
          id: `due-fc-${card.id}`,
          sourceId: card.id,
          category: 'spaced-card',
          sourceKind: 'flashcard',
          title: card.front,
          detail: neverReviewed ? 'New flashcard' : `${card.reviews} review${card.reviews === 1 ? '' : 's'}`,
          answerHint: card.back,
          pageNumber: card.pageNumber,
          docKey: card.docKey,
          dueAt: card.lastReviewedAt ?? card.createdAt,
          priority: 4,
          metaLabel: 'Flashcard due',
        });
      }
    }
  }

  // 1c. Highlight & Image Occlusion spaced reviews from Study Mode
  for (const review of Object.values(params.studyState.reviews ?? {})) {
    const isWeak =
      review.missCount > 0 && review.missCount >= review.knownCount;
    const isDue = review.nextReviewAt <= endOfTodayMs;
    if (!isWeak && !isDue) continue;

    const ann = annById.get(review.id);
    const mask = maskById.get(review.id);
    const pageNum = ann?.pageNumber ?? mask?.pageNumber;
    const title =
      ann?.selectedText?.trim() ||
      ann?.comment?.trim() ||
      mask?.label?.trim() ||
      (review.kind === 'occlusion'
        ? `Diagram occlusion on p.${pageNum ?? 1}`
        : `Highlighted recall card on p.${pageNum ?? 1}`);

    items.push({
      id: `due-sr-${review.id}`,
      sourceId: review.id,
      category: isWeak ? 'weak-spot' : 'spaced-card',
      sourceKind:
        review.kind === 'occlusion' ? 'occlusion-review' : 'highlight-review',
      title: title.slice(0, 120),
      detail: isWeak
        ? `Missed ${review.missCount} time${review.missCount === 1 ? '' : 's'}`
        : `Scheduled review`,
      pageNumber: pageNum,
      docKey: params.activeDocKey,
      docName: params.activeDocName,
      dueAt: review.nextReviewAt,
      priority: isWeak ? 3 : 4,
      metaLabel: isWeak
        ? review.kind === 'occlusion'
          ? 'Weak diagram'
          : 'Weak highlight'
        : 'Recall card due',
    });
  }

  // 2. Unresolved Doubts (Doubt Parking)
  for (const doubt of params.studyState.doubts ?? []) {
    if (doubt.resolved) continue;
    items.push({
      id: `due-doubt-${doubt.id}`,
      sourceId: doubt.id,
      category: 'doubt',
      sourceKind: 'doubt',
      title: doubt.text,
      detail: `Parked on page ${doubt.pageNumber}`,
      pageNumber: doubt.pageNumber,
      docKey: params.activeDocKey,
      docName: params.activeDocName,
      dueAt: doubt.createdAt,
      priority: 5,
      metaLabel: 'Unresolved doubt',
    });
  }

  // 4. Unresolved Mistake Notebook items
  for (const mistake of params.revisionStore.mistakes ?? []) {
    if (mistake.resolved) continue;
    items.push({
      id: `due-mistake-${mistake.id}`,
      sourceId: mistake.id,
      category: 'mistake',
      sourceKind: 'mistake',
      title: mistake.topic || mistake.whatWentWrong,
      detail: mistake.whatWentWrong,
      answerHint: mistake.correction,
      pageNumber: mistake.pageNumber,
      docKey: mistake.docKey,
      dueAt: mistake.createdAt,
      priority: 6,
      metaLabel: mistake.reason.replace('-', ' '),
    });
  }

  items.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return (a.dueAt ?? 0) - (b.dueAt ?? 0);
  });

  const spacedCards = items.filter((i) => i.category === 'spaced-card').length;
  const doubts = items.filter((i) => i.category === 'doubt').length;
  const weakSpots = items.filter((i) => i.category === 'weak-spot').length;
  const mistakes = items.filter((i) => i.category === 'mistake').length;

  return {
    items,
    counts: {
      all: items.length,
      spacedCards,
      doubts,
      weakSpots,
      mistakes,
    },
  };
}
