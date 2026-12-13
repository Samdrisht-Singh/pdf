/**
 * Automated verification for Run 3 (Steps 8, 9, 10 & 11):
 * - Step 8: Focus tools (reading ruler/spotlight, 7-channel ambient mixer w/ licences, sprint dimming, daily goal ink bar, 2-min start, mind-wander weekly summary, pre-read outline)
 * - Step 9: Revision & memory (1/3/7/21d spaced reminders, auto flashcards from highlights & Cornell cues + formulas/definitions + weak spots, draw-to-recall & teach-back, mistake notebook, exam countdown daily page target)
 * - Step 10: Note power & notebook feel (linked notes [[p.N]] + #tags + search, voice notes, stickers, washi tape, doodle borders, decorated cover, sticky flags w/ meanings, TOC + keyword index, quiet page-turn/pen/paper-rustle toggles)
 * - Step 11: Reading aids, comfort & organising (offline EN/HI dictionary, chapter chunks w/ progress ring, bionic bolding, warm tint w/ schedule, subject shelves, register daily log, weekly planner, printable revision pack PDF, calm weekly summary without streaks/badges)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  AMBIENT_CHANNELS,
  DEFAULT_FOCUS_TOOLS_SETTINGS,
  extractPreReadOutline,
  getTodayPagesReadCount,
  logMindWander,
  recordPageReadToday,
  summarizeWeeklyMindWanders,
  type FocusToolsSettings,
} from '../src/engines/focusToolsEngine';
import {
  DEFAULT_REVISION_STORE,
  MISTAKE_REASONS,
  SPACED_INTERVAL_DAYS,
  addMistakeEntry,
  computeExamDailyTarget,
  generateFlashcardsFromHighlightsAndCues,
  getDueReminders,
  rateFlashcard,
  reviewSpacedReminder,
  scheduleSpacedReminder,
  upsertExamCountdown,
} from '../src/engines/revisionMemoryEngine';
import {
  DEFAULT_NOTE_POWER_STORE,
  NOTEBOOK_STICKERS,
  STICKY_FLAG_MEANINGS,
  WASHI_TAPES,
  addPagePlacement,
  buildTocAndKeywordIndex,
  parseNoteLinksAndTags,
  searchLinkedNotes,
  updateDocCover,
  upsertLinkedNote,
} from '../src/engines/notePowerEngine';
import {
  DEFAULT_READING_AIDS_STORE,
  OFFLINE_DICTIONARY,
  assignDocToShelf,
  buildCalmWeeklySummary,
  buildDefaultChapterChunks,
  buildPrintableRevisionPackPdf,
  computeActiveWarmTintOpacity,
  dateKeyOffset,
  lookupOfflineDictionary,
  recordStudyMinutesToday,
  recordVisitedPageForDoc,
  splitWordForBionic,
} from '../src/engines/readingAidsEngine';
import {searchTools} from '../src/engines/toolFinderEngine';
import type {PdfAnnotation} from '../src/types/document';

function readSource(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

async function run(): Promise<void> {
  let passed = 0;
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`PASS [${passed}]: ${name}`);
  };

  // ── STEP 8: FOCUS TOOLS ────────────────────────────────────────────────────
  await check('Step 8: Ambient mixer lists all 7 local channels with ₹0/MIT licences', () => {
    const ids = AMBIENT_CHANNELS.map((c) => c.id);
    for (const req of ['rain', 'cafe', 'white', 'brown', 'fireplace', 'forest', 'library'] as const) {
      assert.ok(ids.includes(req), `Missing ambient channel: ${req}`);
    }
    for (const ch of AMBIENT_CHANNELS) {
      assert.ok(
        ch.sourceLicence.includes('MIT') || ch.sourceLicence.includes('₹0'),
        `Missing licence on ${ch.id}`
      );
    }
  });

  await check('Step 8: Daily reading goal ink bar tracks unique pages & mind-wander summarises weekly peaks', () => {
    let s: FocusToolsSettings = {
      ...DEFAULT_FOCUS_TOOLS_SETTINGS,
      pagesReadByDate: {},
      mindWanderLog: [],
    };
    const now = new Date('2026-05-10T14:30:00');
    s = recordPageReadToday(s, 3, now);
    s = recordPageReadToday(s, 4, now);
    s = recordPageReadToday(s, 3, now); // duplicate ignored
    assert.equal(getTodayPagesReadCount(s, now), 2);

    s = logMindWander(s, 3, 'Phone ping', now.getTime());
    s = logMindWander(s, 4, 'Tired eyes', now.getTime() + 60_000);
    const summary = summarizeWeeklyMindWanders(s.mindWanderLog, now.getTime() + 120_000);
    assert.equal(summary.totalThisWeek, 2);
    assert.equal(summary.peakWindowLabel, 'Afternoon (12–16)');
  });

  await check('Step 8: Pre-read outline extracts headings & key terms cleanly', () => {
    const sample = [
      '1. LAWS OF THERMODYNAMICS',
      'Thermodynamics governs energy conservation and entropy in physical systems.',
      '2.1 Entropy and Spontaneity',
      'Gibbs free energy determines spontaneity across chemical reactions.',
    ].join('\n');
    const outline = extractPreReadOutline(sample);
    assert.ok(outline.headings.length >= 2, 'Expected >= 2 headings');
    assert.ok(outline.keyTerms.length >= 2, 'Expected key terms extracted');
  });

  await check('Step 8: FocusReadingOverlay renders non-blocking ruler, spotlight, sprint dimming & ink bar', () => {
    const overlaySrc = readSource('src/components/FocusReadingOverlay.tsx');
    assert.ok(overlaySrc.includes('pointer-events-none'), 'Overlay must be non-blocking');
    assert.ok(overlaySrc.includes('data-reading-ruler="true"'));
    assert.ok(overlaySrc.includes('data-reading-spotlight="true"'));
    assert.ok(overlaySrc.includes('data-sprint-dimming="true"'));
    assert.ok(overlaySrc.includes('data-daily-goal-ink-bar="true"'));
  });

  // ── STEP 9: REVISION AND MEMORY ────────────────────────────────────────────
  await check('Step 9: Spaced reminders follow exact 1, 3, 7, 21 day intervals & reset on forgot', () => {
    assert.deepEqual([...SPACED_INTERVAL_DAYS], [1, 3, 7, 21]);
    const t0 = new Date('2026-05-01T10:00:00Z').getTime();
    const DAY = 24 * 60 * 60 * 1000;
    let store = {...DEFAULT_REVISION_STORE};
    store = scheduleSpacedReminder(
      store,
      {docKey: 'doc1', docName: 'Physics.pdf', pageNumber: 12, snippet: 'Gauss Law'},
      t0
    );
    assert.equal(store.reminders.length, 1);
    assert.equal(store.reminders[0].nextDueAt, t0 + 1 * DAY);
    assert.equal(getDueReminders(store.reminders, t0 + 1 * DAY + 1000).length, 1);

    const id = store.reminders[0].id;
    store = reviewSpacedReminder(store, id, true, t0 + 1 * DAY);
    assert.equal(store.reminders[0].stageIndex, 1);
    assert.equal(store.reminders[0].nextDueAt, t0 + 4 * DAY); // +3d

    store = reviewSpacedReminder(store, id, true, t0 + 4 * DAY);
    assert.equal(store.reminders[0].stageIndex, 2);
    assert.equal(store.reminders[0].nextDueAt, t0 + 11 * DAY); // +7d

    store = reviewSpacedReminder(store, id, false, t0 + 11 * DAY);
    assert.equal(store.reminders[0].stageIndex, 0); // reset to 1d on forgot
  });

  await check('Step 9: Flashcards auto-generate Formula, Definition & Cornell cards and track Weak Spots', () => {
    const anns: PdfAnnotation[] = [
      {
        id: 'h1',
        pageNumber: 5,
        tool: 'highlight',
        x: 0.1,
        y: 0.2,
        w: 0.5,
        h: 0.04,
        color: '#FDE047',
        strokeWidth: 2,
        text: 'F = m * a (Newton second law)',
        createdAt: 1,
      },
      {
        id: 'h2',
        pageNumber: 6,
        tool: 'highlight',
        x: 0.1,
        y: 0.3,
        w: 0.5,
        h: 0.04,
        color: '#86EFAC',
        strokeWidth: 2,
        text: 'Osmosis is defined as the movement of solvent through a semi-permeable membrane.',
        createdAt: 2,
      },
    ];
    let store = {...DEFAULT_REVISION_STORE};
    const res = generateFlashcardsFromHighlightsAndCues(store, 'doc1', anns, [
      {pageNumber: 7, cue: 'Why does ice float?', answer: 'Lower density than liquid water.'},
    ]);
    store = res.nextStore;
    assert.equal(res.addedCount, 3);
    assert.ok(store.flashcards.some((c) => c.kind === 'formula'), 'Formula card expected');
    assert.ok(store.flashcards.some((c) => c.kind === 'definition'), 'Definition card expected');
    assert.ok(store.flashcards.some((c) => c.kind === 'cornell'), 'Cornell card expected');

    // Rate missed -> flagged as weak spot
    const cardId = store.flashcards[0].id;
    store = rateFlashcard(store, cardId, 'missed');
    assert.equal(store.flashcards.find((c) => c.id === cardId)?.streakWeak, true);
  });

  await check('Step 9: Mistake notebook reasons & Exam countdown daily page target', () => {
    assert.ok(MISTAKE_REASONS.length >= 4);
    let store = {...DEFAULT_REVISION_STORE};
    store = addMistakeEntry(store, {
      docKey: 'doc1',
      pageNumber: 14,
      topic: 'Sign error in integration',
      whatWentWrong: 'Dropped minus sign on cos(x) antiderivative',
      reason: 'formula-forgot',
      correction: 'Remember minus sign on sin/cos integral',
    });
    assert.equal(store.mistakes.length, 1);

    const nowMs = new Date('2026-05-01T08:00:00').getTime();
    store = upsertExamCountdown(store, {
      examName: 'Physics Finals',
      examDateIso: '2026-05-11',
      totalPages: 120,
      completedPages: 20,
    });
    const target = computeExamDailyTarget(store.exams[0], nowMs);
    assert.equal(target.daysLeft, 10);
    assert.equal(target.remainingPages, 100);
    assert.equal(target.pagesPerDay, 10);
  });

  // ── STEP 10: NOTE POWER AND NOTEBOOK FEEL ──────────────────────────────────
  await check('Step 10: Linked notes parse [[p.N]] page links, #tags & searchable index', () => {
    const parsed = parseNoteLinksAndTags('See [[p.12]] and [[page 4]] for #physics #thermo_laws');
    assert.deepEqual(parsed.linkedPages, [4, 12]);
    assert.deepEqual(parsed.tags, ['physics', 'thermo_laws']);

    let store = {...DEFAULT_NOTE_POWER_STORE};
    store = upsertLinkedNote(store, {
      docKey: 'doc1',
      pageNumber: 2,
      title: 'Carnot Cycle Summary',
      body: 'Links to [[p.12]] #physics #exam',
    });
    const hits = searchLinkedNotes(store.notes, 'carnot', 'physics');
    assert.equal(hits.length, 1);
    assert.deepEqual(hits[0].linkedPages, [12]);
  });

  await check('Step 10: Stickers, washi tape, sticky flags (4 meanings), decorated cover & TOC/Keyword index', () => {
    assert.deepEqual(
      STICKY_FLAG_MEANINGS.map((f) => f.id),
      ['important', 'doubt', 'revise', 'exam']
    );
    assert.ok(NOTEBOOK_STICKERS.length >= 6);
    assert.ok(WASHI_TAPES.length >= 4);

    let store = {...DEFAULT_NOTE_POWER_STORE};
    store = addPagePlacement(store, 'doc1', {
      pageNumber: 1,
      kind: 'flag',
      itemId: 'exam',
      label: 'Exam',
    });
    store = updateDocCover(store, 'doc1', {subject: 'Physics', studentName: 'Aarav', enabled: true});
    assert.equal(store.byDoc['doc1'].placements.length, 1);
    assert.equal(store.byDoc['doc1'].cover.subject, 'Physics');
    assert.equal(store.byDoc['doc1'].cover.studentName, 'Aarav');

    const index = buildTocAndKeywordIndex([
      {
        pageNumber: 1,
        text: '1. ELECTROSTATICS\nElectric charge creates an electric field around particles.\nCharge conservation applies everywhere.',
      },
      {
        pageNumber: 2,
        text: '2. CAPACITANCE\nElectric field energy is stored inside a capacitor charge plate.',
      },
    ]);
    assert.ok(index.toc.length >= 2, 'TOC should extract chapter headings');
    assert.ok(
      index.keywords.some(
        (k) =>
          k.term.toLowerCase() === 'charge' &&
          k.pages.includes(1) &&
          k.pages.includes(2)
      ),
      'Keyword index should map repeated terms across pages'
    );
  });

  // ── STEP 11: READING AIDS, COMFORT AND ORGANISING ──────────────────────────
  await check('Step 11: Bundled offline English & Hindi dictionary searches EN, Devanagari & Hinglish', () => {
    assert.ok(OFFLINE_DICTIONARY.length >= 60);
    const enHit = lookupOfflineDictionary('photosynthesis');
    assert.equal(enHit[0]?.word, 'photosynthesis');
    assert.ok(enHit[0]?.hindi.includes('प्रकाश'));

    const hiHit = lookupOfflineDictionary('त्वरण');
    assert.equal(hiHit[0]?.word, 'acceleration');

    const hinglishHit = lookupOfflineDictionary('tvaran');
    assert.equal(hinglishHit[0]?.word, 'acceleration');
  });

  await check('Step 11: Bionic bolding, chapter chunks & scheduled warm tint', () => {
    const b = splitWordForBionic('thermodynamics');
    assert.ok(b.bold.length >= 5 && b.rest.length >= 5 && b.bold + b.rest === 'thermodynamics');

    const chunks = buildDefaultChapterChunks(24, 6);
    assert.equal(chunks.length, 4);
    assert.equal(chunks[0].startPage, 1);
    assert.equal(chunks[0].endPage, 6);

    // Overnight schedule 20:00 -> 07:00
    const sched = {enabled: false, strength: 0.25, scheduleEnabled: true, startHour: 20, endHour: 7};
    assert.equal(computeActiveWarmTintOpacity(sched, 22), 0.25);
    assert.equal(computeActiveWarmTintOpacity(sched, 5), 0.25);
    assert.equal(computeActiveWarmTintOpacity(sched, 13), 0);
  });

  await check('Step 11: Subject shelves, calm weekly summary (no streaks/badges) & printable revision pack PDF', async () => {
    const now = new Date('2026-05-10T10:00:00');
    let store = {...DEFAULT_READING_AIDS_STORE};
    store = assignDocToShelf(store, store.shelves[0].id, 'Thermodynamics.pdf');
    store = recordVisitedPageForDoc(store, 'doc1', 3);
    store = recordStudyMinutesToday(store, 25, now);
    assert.ok(store.shelves[0].docNames.includes('Thermodynamics.pdf'));

    const todayKey = dateKeyOffset(0, now);
    const weekly = buildCalmWeeklySummary({
      minutesStudiedByDate: store.minutesStudiedByDate,
      pagesReadByDate: {[todayKey]: [1, 2, 3]},
      cardsReviewedByDate: {[todayKey]: 8},
      now,
    });
    assert.equal(weekly.days.length, 7);
    assert.equal(weekly.totalMinutes, 25);
    assert.equal(weekly.totalPages, 3);
    assert.equal(weekly.totalCards, 8);
    assert.equal('streak' in weekly, false, 'Calm summary must not compute streaks');

    const pdfBytes = await buildPrintableRevisionPackPdf({
      docName: 'Thermodynamics.pdf',
      annotations: [
        {
          id: 'a1',
          pageNumber: 1,
          tool: 'highlight',
          x: 0.1,
          y: 0.1,
          w: 0.5,
          h: 0.05,
          color: '#FDE047',
          strokeWidth: 2,
          text: 'Energy cannot be created or destroyed.',
          createdAt: 1,
        },
      ],
      bookmarks: [
        {
          id: 'bm-1',
          pageNumber: 1,
          title: 'First Law',
          color: '#E11D48',
          category: 'important',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      flashcards: [],
      mistakes: [],
      reminders: [],
    });
    assert.ok(pdfBytes.byteLength > 500);
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    assert.equal(header, '%PDF-');
  });

  await check('Integration: Tool Finder indexes Steps 8–11 in English + Hindi/Hinglish & PdfReader wires all 4 panels', () => {
    assert.ok(searchTools('spotlight', true).some((r) => r.tool.id === 'tool-focus-tools'));
    assert.ok(searchTools('flashcards', true).some((r) => r.tool.id === 'tool-revision-memory'));
    assert.ok(searchTools('washi', true).some((r) => r.tool.id === 'tool-note-power'));
    assert.ok(searchTools('shabdkosh', true).some((r) => r.tool.id === 'tool-reading-aids'));

    const readerSrc = readSource('src/components/PdfReader.tsx');
    assert.ok(readerSrc.includes('<FocusReadingOverlay'));
    assert.ok(readerSrc.includes('<FocusToolsPanel'));
    assert.ok(readerSrc.includes('<RevisionMemoryPanel'));
    assert.ok(readerSrc.includes('<NotePowerPanel'));
    assert.ok(readerSrc.includes('<ReadingAidsPanel'));

    const appSrc = readSource('src/App.tsx');
    assert.ok(appSrc.includes("case 'tool-focus-tools':"));
    assert.ok(appSrc.includes("case 'tool-revision-memory':"));
    assert.ok(appSrc.includes("case 'tool-note-power':"));
    assert.ok(appSrc.includes("case 'tool-reading-aids':"));
  });

  console.log(`\nALL ${passed} RUN 3 (STEPS 8-11) CHECKS PASSED.`);
}

void run().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
