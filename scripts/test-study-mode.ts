import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildHighlightBattleDeck,
  collectBreakCornellCues,
  computeSprintInkRatio,
  DEFAULT_STUDY_MODE_STATE,
  evaluateFillTheCopyRecall,
  findBlockingGatekeeper,
  formatStudyTimer,
  generateClozeFromHighlight,
  gradeStudyCard,
  loadDocumentStudyMode,
  pickBreakCornellCue,
  recordStudySessionStats,
  saveDocumentStudyMode,
  type DocumentStudyModeState,
} from '../src/engines/studyModeEngine';
import type {
  NotebookDocState,
  PdfAnnotation,
  StudyNotebook,
} from '../src/types/document';
import {EMPTY_NOTEBOOK_DOC_STATE} from '../src/utils/notebookTheme';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Running Step 3 — Study Mode & Image Occlusion tests...');

test('1. Sprint ink drain ratio & timer formatting', () => {
  assert.equal(computeSprintInkRatio(1500, 1500), 1);
  assert.equal(computeSprintInkRatio(750, 1500), 0.5);
  assert.equal(computeSprintInkRatio(0, 1500), 0);
  assert.equal(computeSprintInkRatio(-10, 1500), 0);
  assert.equal(formatStudyTimer(25 * 60), '25:00');
  assert.equal(formatStudyTimer(65), '01:05');
  assert.equal(formatStudyTimer(0), '00:00');
});

test('2. Highlight Battle cloze generation & next-day spaced review', () => {
  const cloze = generateClozeFromHighlight(
    'Mitochondria generate adenosine triphosphate through oxidative phosphorylation.'
  );
  assert.ok(cloze.hiddenWords.length >= 1 && cloze.hiddenWords.length <= 3);
  assert.ok(cloze.maskedText.includes('____'));

  const now = 1_700_000_000_000;
  const DAY = 24 * 60 * 60 * 1000;
  const annotations: PdfAnnotation[] = [
    {
      id: 'h1',
      pageNumber: 2,
      tool: 'highlight',
      x: 0.1,
      y: 0.2,
      w: 0.5,
      h: 0.04,
      color: '#FDE047',
      strokeWidth: 1,
      selectedText: 'Newton second law states that force equals mass times acceleration.',
      createdAt: now,
    },
    {
      id: 'h2',
      pageNumber: 5,
      tool: 'highlight',
      x: 0.1,
      y: 0.3,
      w: 0.4,
      h: 0.04,
      color: '#86EFAC',
      strokeWidth: 1,
      selectedText: 'Photosynthesis converts solar energy into chemical glucose.',
      createdAt: now,
    },
  ];

  // Missed card returns next day (+24h) and resets streak
  const missed = gradeStudyCard(undefined, 'h1', 'highlight', 'missed', now);
  assert.equal(missed.streak, 0);
  assert.equal(missed.missCount, 1);
  assert.equal(missed.nextReviewAt, now + DAY);

  // Knew card progresses 1d -> 3d -> 7d -> 14d -> 30d
  const k1 = gradeStudyCard(undefined, 'h2', 'highlight', 'knew', now);
  assert.equal(k1.streak, 1);
  assert.equal(k1.nextReviewAt, now + 1 * DAY);
  const k2 = gradeStudyCard(k1, 'h2', 'highlight', 'knew', now + DAY);
  assert.equal(k2.streak, 2);
  assert.equal(k2.nextReviewAt, now + DAY + 3 * DAY);
  const k3 = gradeStudyCard(k2, 'h2', 'highlight', 'knew', now + 4 * DAY);
  assert.equal(k3.streak, 3);
  assert.equal(k3.nextReviewAt, now + 4 * DAY + 7 * DAY);

  // Deck marks h1 due tomorrow, not due right now; due after +24h
  const deckNow = buildHighlightBattleDeck(annotations, {h1: missed, h2: k2}, now + 1000);
  assert.equal(deckNow.find((c) => c.annotationId === 'h1')?.isDue, false);
  const deckTomorrow = buildHighlightBattleDeck(
    annotations,
    {h1: missed, h2: k2},
    now + DAY + 1000
  );
  assert.equal(deckTomorrow.find((c) => c.annotationId === 'h1')?.isDue, true);
  assert.equal(deckTomorrow[0].annotationId, 'h1', 'Missed card should sort first when due');
});

test('3. Image Occlusion mask review scheduling (missed returns tomorrow)', () => {
  const now = 1_700_100_000_000;
  const DAY = 24 * 60 * 60 * 1000;
  const occMiss = gradeStudyCard(undefined, 'occ-1', 'occlusion', 'missed', now);
  assert.equal(occMiss.kind, 'occlusion');
  assert.equal(occMiss.streak, 0);
  assert.equal(occMiss.nextReviewAt, now + DAY);

  const occKnew = gradeStudyCard(occMiss, 'occ-1', 'occlusion', 'knew', now + DAY);
  assert.equal(occKnew.streak, 1);
  assert.equal(occKnew.knownCount, 1);
  assert.equal(occKnew.nextReviewAt, now + 2 * DAY);
});

test('4. Break Cornell cues collected from Study Notebooks and Cornell paper', () => {
  const notebooks: StudyNotebook[] = [
    {
      id: 'nb-1',
      title: 'Physics Ch. 1',
      subject: 'Physics',
      date: '2026-01-01',
      docKey: 'physics.pdf::1000',
      docName: 'physics.pdf',
      template: 'cornell',
      font: 'normal',
      createdAt: 1,
      updatedAt: 1,
      summary: 'Key laws',
      entries: [
        {
          id: 'e1',
          pageNumber: 3,
          cue: 'What is inertia?',
          note: 'Resistance of any physical object to a change in velocity.',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    },
  ];
  const nbDocState: NotebookDocState = {
    ...EMPTY_NOTEBOOK_DOC_STATE,
    cornellCues: {4: 'Define momentum\nState conservation of momentum'},
    cornellSummaries: {4: 'p = mv; total momentum stays constant in closed systems.'},
  };

  const cues = collectBreakCornellCues(notebooks, nbDocState, 'physics.pdf::1000');
  assert.equal(cues.length, 3);
  assert.equal(pickBreakCornellCue(cues, 0)?.question, 'What is inertia?');
  assert.equal(pickBreakCornellCue(cues, 1)?.pageNumber, 4);
  assert.equal(pickBreakCornellCue(cues, 4)?.question, 'Define momentum');
});

test('5. Doubt parking & Study state persistence round-trip', () => {
  const mem = createMemoryStorage();
  (globalThis as {localStorage?: Storage}).localStorage = mem;

  const state: DocumentStudyModeState = {
    ...DEFAULT_STUDY_MODE_STATE,
    focusMinutes: 30,
    breakMinutes: 7,
    doubts: [
      {
        id: 'dbt-1',
        pageNumber: 9,
        text: 'Why does entropy increase in adiabatic expansion?',
        createdAt: 12345,
        resolved: false,
      },
    ],
    occlusionMasks: [
      {
        id: 'occ-1',
        pageNumber: 4,
        x: 0.2,
        y: 0.3,
        w: 0.15,
        h: 0.08,
        label: 'Aorta',
        color: '#1e293b',
        createdAt: 12345,
      },
    ],
    gatekeepers: [
      {
        pageNumber: 6,
        prompt: 'Recall the 3 steps of glycolysis.',
        answerHint: 'Investment, cleavage, payoff.',
        createdAt: 12345,
      },
    ],
  };

  saveDocumentStudyMode('bio.pdf::4096', state);
  const loaded = loadDocumentStudyMode('bio.pdf::4096');
  assert.equal(loaded.focusMinutes, 30);
  assert.equal(loaded.breakMinutes, 7);
  assert.equal(loaded.doubts.length, 1);
  assert.equal(loaded.doubts[0].pageNumber, 9);
  assert.equal(loaded.occlusionMasks.length, 1);
  assert.equal(loaded.occlusionMasks[0].label, 'Aorta');
  assert.equal(loaded.gatekeepers.length, 1);
});

test('6. Gatekeeper page blocking and unlocking', () => {
  const gates = [
    {pageNumber: 3, prompt: 'Recall page 3', createdAt: 1},
    {pageNumber: 7, prompt: 'Recall page 7', createdAt: 1},
  ];
  const unlocked = new Set<number>();

  // Advancing past page 3 is blocked by gate 3
  const b1 = findBlockingGatekeeper(3, 4, gates, unlocked);
  assert.equal(b1?.pageNumber, 3);

  // Jumping backwards is never blocked
  assert.equal(findBlockingGatekeeper(5, 2, gates, unlocked), null);

  // Once page 3 is unlocked, moving 3 -> 4 succeeds, but 4 -> 9 hits gate 7
  unlocked.add(3);
  assert.equal(findBlockingGatekeeper(3, 4, gates, unlocked), null);
  assert.equal(findBlockingGatekeeper(4, 9, gates, unlocked)?.pageNumber, 7);
});

test('7. Fill the Copy active recall scoring', () => {
  const ref =
    'Photosynthesis occurs inside chloroplasts using chlorophyll pigments to synthesize glucose from carbon dioxide and water.';
  const partial =
    'Photosynthesis happens in chloroplasts with chlorophyll making glucose.';
  const result = evaluateFillTheCopyRecall(partial, ref);
  assert.ok(result.scorePct >= 25 && result.scorePct <= 85, `Unexpected score ${result.scorePct}`);
  assert.ok(result.matchedKeywords.includes('chloroplasts'));
  assert.ok(result.missedKeywords.includes('carbon') || result.missedKeywords.includes('dioxide'));
  const full = evaluateFillTheCopyRecall(ref, ref);
  assert.equal(full.scorePct, 100);
});

test('8. Beat My Past Self session logging & personal best detection', () => {
  const s1 = recordStudySessionStats(
    DEFAULT_STUDY_MODE_STATE,
    {focusMinutes: 25, cardsReviewed: 10, cardsKnew: 8, doubtsCaptured: 2},
    1000
  );
  assert.equal(s1.beatAccuracyBest, true);
  assert.equal(s1.beatSprintBest, true);
  assert.equal(s1.nextState.pastBest.bestAccuracyPct, 80);
  assert.equal(s1.nextState.pastBest.longestSprintMinutes, 25);

  const s2 = recordStudySessionStats(
    s1.nextState,
    {focusMinutes: 20, cardsReviewed: 10, cardsKnew: 9, doubtsCaptured: 1},
    2000
  );
  assert.equal(s2.beatAccuracyBest, true);
  assert.equal(s2.beatSprintBest, false);
  assert.equal(s2.nextState.pastBest.bestAccuracyPct, 90);
  assert.equal(s2.nextState.pastBest.totalFocusMinutes, 45);
  assert.equal(s2.nextState.pastBest.totalSprintsCompleted, 2);
});

test('9. Zero external URLs, AI calls, or network dependencies in Step 3 modules', () => {
  const files = [
    path.resolve('src/engines/studyModeEngine.ts'),
    path.resolve('src/components/ImageOcclusionLayer.tsx'),
    path.resolve('src/components/StudyModeUI.tsx'),
  ];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/https?:\/\//i.test(src), `External URL found in ${f}`);
    assert.ok(!/\bfetch\s*\(/i.test(src), `Network fetch found in ${f}`);
    assert.ok(!/@google\/genai|openai|anthropic/i.test(src), `AI SDK found in ${f}`);
  }
});

console.log(`\nStep 3 Study Mode & Image Occlusion: ${passed} tests passed.`);
