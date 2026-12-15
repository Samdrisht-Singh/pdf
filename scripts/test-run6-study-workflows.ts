/**
 * Run 6 — Study Workflows & Indian Register Polish Verification Suite
 * Tests 6A (Split Workspace + Alt+N Quick Capture + Send to Note),
 * 6B (Cross-Links & Backlinks Footer),
 * 6C (Lasso -> Offline OCR eng+hin),
 * 6D (Custom Paper & Indian Register Designer + Custom Stamps PDF Bake),
 * 6E (One-Click Revision Slides + Laser Pointer),
 * 6F (Unified "Due Today" Queue),
 * plus offline / security / design-constitution static checks.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';

import {
  classifyWikiLinkPayload,
  extractAllLinksFromNotebook,
  extractCrossLinksFromText,
  findBacklinksForNotebook,
  findNotebookByTitle,
  formatBacklinksSummary,
} from '../src/engines/crossLinkEngine';
import {
  BUILTIN_CUSTOM_STAMPS,
  clampLineSpacingMm,
  cssPxToMm,
  DEFAULT_REGISTER_CONFIG,
  exportCustomRegisterPdf,
  formatRegisterHeaderFooter,
  mmToCssPx,
  mmToPdfPt,
} from '../src/engines/registerDesignerEngine';
import {buildRevisionSlidesFromNotebook} from '../src/engines/revisionSlidesEngine';
import {buildDueTodayQueue} from '../src/engines/dueTodayEngine';
import {computeNormalizedRectFromLassoPoints} from '../src/engines/lassoOcrEngine';
import {parseInlineRecallTokens, createNoteBlock} from '../src/engines/noteBlocksEngine';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import type {PdfAnnotation, StudyNotebook} from '../src/types/document';
import type {RevisionMemoryStore} from '../src/engines/revisionMemoryEngine';
import {
  DEFAULT_STUDY_MODE_STATE,
  type DocumentStudyModeState,
} from '../src/engines/studyModeEngine';

const ROOT = path.resolve(import.meta.dirname, '..');

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

async function run() {
  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    try {
      await fn();
      passed++;
      console.log(`  PASS  ${name}`);
    } catch (err) {
      console.error(`  FAIL  ${name}`);
      throw err;
    }
  };

  console.log('Running Run 6 — Study Workflows & Indian Register Polish tests...');

  // ── 6A: Split Workspace + Quick Capture (Alt+N) + Send to Note ───────────
  await test('6A: [[p.21]] citation parsing & Quick Capture / Send to Note wiring', () => {
    const tokens = parseInlineRecallTokens('Review Newton 2nd Law [[p.21]] and {{F = ma}}');
    const pageToken = tokens.find((t) => t.kind === 'page-link');
    assert.ok(pageToken && pageToken.kind === 'page-link');
    assert.equal(pageToken.pageNumber, 21);

    const appSrc = readRel('src/App.tsx');
    assert.ok(appSrc.includes('QuickCaptureModal'), 'App wires QuickCaptureModal');
    assert.ok(appSrc.includes("e.key.toLowerCase() === 'n'") && appSrc.includes('e.altKey'), 'Alt+N shortcut wired');
    assert.ok(appSrc.includes("actionLabel: 'Send to Note'"), 'Snip capture offers instant Send to Note');

    const popupSrc = readRel('src/components/TextSelectionPopup.tsx');
    assert.ok(popupSrc.includes('Send to Note'), 'TextSelectionPopup has Send to Note');

    const annLayerSrc = readRel('src/components/AnnotationLayer.tsx');
    assert.ok(
      annLayerSrc.includes('data-send-highlight-to-note="true"'),
      'AnnotationLayer highlight popover has Send to Note'
    );
  });

  // ── 6B: Cross-Links & Backlinks Footer ───────────────────────────────────
  await test('6B: Cross-links ([[Note Title]], [[PDF Name#p.N]], [[p.N]]) & Backlinks summary', () => {
    assert.deepEqual(classifyWikiLinkPayload('p.21'), {
      kind: 'page',
      pageNumber: 21,
      raw: '[[p.21]]',
    });
    assert.deepEqual(classifyWikiLinkPayload('NCERT Physics Ch 4#p.17'), {
      kind: 'pdf-page',
      pdfName: 'NCERT Physics Ch 4',
      pageNumber: 17,
      raw: '[[NCERT Physics Ch 4#p.17]]',
    });
    assert.deepEqual(classifyWikiLinkPayload('Thermodynamics Laws'), {
      kind: 'note',
      noteTitle: 'Thermodynamics Laws',
      raw: '[[Thermodynamics Laws]]',
    });

    const inline = parseInlineRecallTokens(
      'See [[Thermodynamics Laws]] and [[NCERT Physics.pdf#p.12]] plus [[p.5]].'
    );
    assert.ok(inline.some((t) => t.kind === 'note-link' && t.noteTitle === 'Thermodynamics Laws'));
    assert.ok(
      inline.some(
        (t) =>
          t.kind === 'pdf-page-link' &&
          t.pdfName === 'NCERT Physics.pdf' &&
          t.pageNumber === 12
      )
    );
    assert.ok(inline.some((t) => t.kind === 'page-link' && t.pageNumber === 5));

    const targetNb: StudyNotebook = {
      id: 'nb-thermo',
      docKey: 'doc-phys',
      docName: 'Physics_Class11.pdf',
      title: 'Thermodynamics Laws',
      subject: 'Physics',
      date: '2026-12-15',
      template: 'blocks',
      font: 'normal',
      entries: [],
      blocks: [createNoteBlock('h1', {text: 'First Law of Thermodynamics'})],
      summary: '',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const nb2: StudyNotebook = {
      id: 'nb-chem',
      docKey: 'doc-chem',
      docName: 'Chemistry.pdf',
      title: 'Enthalpy Notes',
      subject: 'Chemistry',
      date: '2026-12-15',
      template: 'blocks',
      font: 'normal',
      entries: [],
      blocks: [createNoteBlock('paragraph', {text: 'Builds directly on [[Thermodynamics Laws]]'})],
      summary: '',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const nb3: StudyNotebook = {
      id: 'nb-rev',
      docKey: 'doc-phys',
      docName: 'Physics_Class11.pdf',
      title: 'Exam Checklist',
      subject: 'Physics',
      date: '2026-12-15',
      template: 'cornell',
      font: 'normal',
      entries: [
        {
          id: 'e1',
          cue: 'Laws',
          note: 'Revise [[Thermodynamics Laws]] before exam',
          pageNumber: 3,
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      summary: '',
      createdAt: 1000,
      updatedAt: 1000,
    };

    assert.equal(findNotebookByTitle([targetNb, nb2, nb3], 'thermodynamics laws')?.id, 'nb-thermo');
    assert.equal(extractCrossLinksFromText('See [[Thermodynamics Laws]]').length, 1);
    assert.equal(extractAllLinksFromNotebook(nb2).length, 1);

    const pdfSources = [
      {
        docKey: 'doc-phys',
        docName: 'Physics_Class11.pdf',
        annotations: [
          {
            id: 'a1',
            pageNumber: 8,
            tool: 'note',
            x: 0.1,
            y: 0.1,
            color: '#F59E0B',
            strokeWidth: 1,
            text: 'Cross-ref [[Thermodynamics Laws]]',
            createdAt: 1000,
          } as PdfAnnotation,
        ],
      },
    ];

    const backlinks = findBacklinksForNotebook(targetNb, [targetNb, nb2, nb3], pdfSources);
    assert.equal(backlinks.noteCount, 2);
    assert.equal(backlinks.pdfCount, 1);
    assert.equal(
      formatBacklinksSummary(backlinks.noteCount, backlinks.pdfCount),
      'Linked from 2 notes & 1 PDF'
    );

    const panelSrc = readRel('src/components/StudyNotesPanel.tsx');
    assert.ok(panelSrc.includes('data-backlinks-footer="true"'), 'Backlinks footer present');
  });

  // ── 6C: Lasso -> Offline OCR (eng + hin) ─────────────────────────────────
  await test('6C: Lasso bounding box geometry & offline eng+hin OCR wiring', () => {
    const rect = computeNormalizedRectFromLassoPoints(
      [
        {x: 200, y: 300},
        {x: 550, y: 320},
        {x: 520, y: 480},
        {x: 180, y: 460},
      ],
      1000,
      1000
    );
    assert.ok(rect !== null);
    assert.ok(rect.x >= 0.17 && rect.x <= 0.19);
    assert.ok(rect.y >= 0.29 && rect.y <= 0.31);
    assert.ok(rect.w > 0.35 && rect.w < 0.4);
    assert.ok(rect.h > 0.16 && rect.h < 0.21);

    // Tiny accidental tap should return null
    assert.equal(
      computeNormalizedRectFromLassoPoints(
        [
          {x: 500, y: 500},
          {x: 502, y: 502},
          {x: 503, y: 501},
        ],
        1000,
        1000
      ),
      null
    );

    const lassoEngineSrc = readRel('src/engines/lassoOcrEngine.ts');
    assert.ok(lassoEngineSrc.includes('eng+hin'), 'Uses offline eng+hin language default');
    assert.ok(lassoEngineSrc.includes('runOcrOnPages'), 'Delegates to offline Tesseract OCR engine');

    const inkLayerSrc = readRel('src/components/StylusInkLayer.tsx');
    assert.ok(inkLayerSrc.includes('data-lasso-ocr-bar="true"'), 'Lasso OCR action bar rendered');
    assert.ok(inkLayerSrc.includes('OCR → Text Box'), 'Offers editable text box target');
    assert.ok(inkLayerSrc.includes('OCR → Note'), 'Offers Study Note target');

    const pageCanvasSrc = readRel('src/components/PdfPageCanvas.tsx');
    assert.ok(
      pageCanvasSrc.includes('onLassoOcrRequest={handleLassoOcrRequest}'),
      'PdfPageCanvas wires handleLassoOcrRequest to StylusInkLayer'
    );
  });

  // ── 6D: Custom Paper & Register Designer + Custom Stamps PDF Baking ──────
  await test('6D: mm conversions, Indian double-margin register PDF & custom stamps bake', async () => {
    assert.equal(clampLineSpacingMm(3), 6);
    assert.equal(clampLineSpacingMm(18), 12);
    assert.equal(clampLineSpacingMm(8.5), 8.5);
    assert.equal(mmToCssPx(8), 30);
    assert.ok(Math.abs(cssPxToMm(mmToCssPx(9)) - 9) < 0.25);
    assert.ok(Math.abs(mmToPdfPt(8) - 22.68) < 0.1);

    const header = formatRegisterHeaderFooter('{subject} · {date} · Page {page} of {total}', {
      subject: 'Organic Chemistry',
      date: '15 Dec 2026',
      page: 2,
      totalPages: 12,
    });
    assert.equal(header, 'Organic Chemistry · 15 Dec 2026 · Page 2 of 12');

    const labels = BUILTIN_CUSTOM_STAMPS.map((s) => s.label);
    assert.ok(labels.includes('Revised ✓'));
    assert.ok(labels.includes('Ask Teacher'));
    assert.ok(labels.includes('VIP'));

    // Generate a 3-page Indian double-margin register PDF with custom stamps
    const registerBytes = await exportCustomRegisterPdf(
      {
        ...DEFAULT_REGISTER_CONFIG,
        subject: 'Physics Register',
        lineSpacingMm: 8,
        indianDoubleMargin: true,
        autoHeaderFooter: true,
        pageCount: 3,
      },
      {
        stamps: [
          {label: BUILTIN_CUSTOM_STAMPS[0].label, color: BUILTIN_CUSTOM_STAMPS[0].color, borderStyle: 'double', pageNumber: 1},
          {label: BUILTIN_CUSTOM_STAMPS[1].label, color: BUILTIN_CUSTOM_STAMPS[1].color, borderStyle: 'dashed', pageNumber: 2},
          {label: BUILTIN_CUSTOM_STAMPS[2].label, color: BUILTIN_CUSTOM_STAMPS[2].color, borderStyle: 'solid', pageNumber: 3},
        ],
      }
    );
    assert.ok(registerBytes.byteLength > 1500, 'Register PDF non-empty');
    const regDoc = await PDFDocument.load(registerBytes);
    assert.equal(regDoc.getPageCount(), 3, 'Register PDF has 3 pages');

    // Also verify pdfAnnotateEngine bakes custom stamps (including ✓ checkmark) onto any PDF
    const stampAnnotations: PdfAnnotation[] = [
      {
        id: 'st-1',
        pageNumber: 1,
        tool: 'stamp',
        x: 0.6,
        y: 0.12,
        w: 0.25,
        h: 0.06,
        color: '#059669',
        strokeWidth: 2,
        stampKind: 'APPROVED',
        customStampText: 'Revised ✓',
        customStampBorder: 'double',
        createdAt: Date.now(),
      },
      {
        id: 'st-2',
        pageNumber: 1,
        tool: 'stamp',
        x: 0.6,
        y: 0.22,
        w: 0.25,
        h: 0.06,
        color: '#D97706',
        strokeWidth: 2,
        stampKind: 'APPROVED',
        customStampText: 'Ask Teacher',
        customStampBorder: 'dashed',
        createdAt: Date.now(),
      },
    ];
    const baked = await bakeAnnotationsToPdf(registerBytes, stampAnnotations);
    assert.ok(baked.byteLength > registerBytes.byteLength, 'Baked PDF embeds custom stamps');
    const bakedDoc = await PDFDocument.load(baked);
    assert.equal(bakedDoc.getPageCount(), 3);
  });

  // ── 6E: One-Click Revision Slides + Laser Pointer ────────────────────────
  await test('6E: Auto-split note by H1/H2 into Revision Slides + Laser Pointer modal', () => {
    const nb: StudyNotebook = {
      id: 'nb-slides',
      docKey: 'doc-bio',
      docName: 'Biology_Cell.pdf',
      title: 'Cell Division',
      subject: 'Biology',
      date: '2026-12-15',
      template: 'blocks',
      font: 'normal',
      entries: [],
      blocks: [
        createNoteBlock('h1', {text: 'Mitosis'}),
        createNoteBlock('paragraph', {text: 'Equational division occurring in somatic cells [[p.4]]'}),
        createNoteBlock('callout', {
          text: 'Prophase → Metaphase → Anaphase → Telophase',
          calloutKind: 'summary',
        }),
        createNoteBlock('h2', {text: 'Meiosis I'}),
        createNoteBlock('paragraph', {text: 'Reductional division creating genetic variation [[p.9]]'}),
      ],
      summary: 'Mitosis = 2n→2n; Meiosis = 2n→n.',
      createdAt: 1000,
      updatedAt: 1000,
    };

    const slides = buildRevisionSlidesFromNotebook(nb);
    assert.equal(slides.length, 3, '2 heading sections + 1 summary slide');
    assert.equal(slides[0].title, 'Mitosis');
    assert.equal(slides[0].level, 1);
    assert.deepEqual(slides[0].pageRefs, [4]);
    assert.equal(slides[1].title, 'Meiosis I');
    assert.equal(slides[1].level, 2);
    assert.deepEqual(slides[1].pageRefs, [9]);
    assert.equal(slides[2].title, 'Summary & Key Takeaways');

    const slidesSrc = readRel('src/components/RevisionSlidesModal.tsx');
    assert.ok(slidesSrc.includes('data-revision-slides-modal="true"'));
    assert.ok(slidesSrc.includes('data-slides-laser-toggle="true"') && slidesSrc.includes('laserCanvasRef'));
    assert.ok(slidesSrc.includes("e.key === 'ArrowRight'") && slidesSrc.includes("e.key === 'ArrowLeft'"));
    assert.ok(slidesSrc.includes("e.key === 'l' || e.key === 'L'"), 'L shortcut toggles laser pointer');
  });

  // ── 6F: Unified "Due Today" Queue ────────────────────────────────────────
  await test('6F: Unified Due Today queue aggregates spaced cards, doubts, weak spots & mistakes', () => {
    const now = Date.UTC(2026, 11, 15, 10, 0, 0);
    const revStore: RevisionMemoryStore = {
      reminders: [
        {
          id: 'rem-1',
          docKey: 'doc-1',
          docName: 'Physics.pdf',
          pageNumber: 7,
          snippet: 'Kirchhoff Loop Law',
          stageIndex: 1,
          nextDueAt: now - 3600_000,
          createdAt: now - 86400_000 * 3,
        },
        {
          id: 'rem-future',
          docKey: 'doc-1',
          docName: 'Physics.pdf',
          pageNumber: 9,
          snippet: 'Future Topic',
          stageIndex: 2,
          nextDueAt: now + 86400_000 * 5,
          createdAt: now,
        },
      ],
      flashcards: [
        {
          id: 'fc-weak',
          docKey: 'doc-1',
          pageNumber: 12,
          kind: 'formula',
          front: 'Ohm Law',
          back: 'V = IR',
          reviews: 3,
          correctCount: 1,
          streakWeak: true,
          createdAt: now - 86400_000,
        },
      ],
      mistakes: [
        {
          id: 'mk-1',
          docKey: 'doc-1',
          pageNumber: 14,
          topic: 'Adiabatic Expansion',
          whatWentWrong: 'Flipped sign of work done by gas in adiabatic expansion',
          reason: 'formula-forgot',
          correction: 'W > 0 when gas expands',
          resolved: false,
          createdAt: now - 1000,
        },
      ],
      exams: [],
      recallSessions: [],
      cardsReviewedByDate: {},
    };

    const studyState: DocumentStudyModeState = {
      ...DEFAULT_STUDY_MODE_STATE,
      focusMinutes: 25,
      breakMinutes: 5,
      occlusionMasks: [],
      doubts: [
        {
          id: 'dbt-1',
          text: 'Why does internal energy depend only on T for ideal gas?',
          pageNumber: 11,
          resolved: false,
          createdAt: now - 2000,
        },
        {
          id: 'dbt-done',
          text: 'Already solved doubt',
          pageNumber: 2,
          resolved: true,
          createdAt: now - 5000,
        },
      ],
      gatekeepers: [],
      reviews: {
        'ann-h1': {
          id: 'ann-h1',
          kind: 'highlight',
          knownCount: 0,
          missCount: 2,
          streak: 0,
          lastReviewedAt: now - 86400_000,
          nextReviewAt: now - 1000,
        },
      },
      sessions: [],
    };

    const annotations: PdfAnnotation[] = [
      {
        id: 'ann-h1',
        pageNumber: 6,
        tool: 'highlight',
        x: 0.1,
        y: 0.2,
        w: 0.5,
        h: 0.03,
        color: '#FDE047',
        strokeWidth: 1,
        selectedText: 'First law of thermodynamics conservation of energy',
        createdAt: now - 86400_000,
      },
    ];

    const summary = buildDueTodayQueue({
      revisionStore: revStore,
      studyState,
      annotations,
      activeDocKey: 'doc-1',
      activeDocName: 'Physics.pdf',
      nowMs: now,
    });

    assert.equal(summary.counts.spacedCards, 1);
    assert.equal(summary.counts.weakSpots, 2, '1 weak flashcard + 1 missed highlight review');
    assert.equal(summary.counts.doubts, 1, 'only unresolved doubts included');
    assert.equal(summary.counts.mistakes, 1, 'only unresolved mistakes included');
    assert.equal(summary.counts.all, 5);
  });

  // ── Static Offline, Security & Design-Constitution Audit ─────────────────
  await test('Static audit: zero https://, zero border-l-4, zero unsafe dialogs in Run 6 files', () => {
    const run6Files = [
      'src/engines/crossLinkEngine.ts',
      'src/engines/registerDesignerEngine.ts',
      'src/engines/revisionSlidesEngine.ts',
      'src/engines/dueTodayEngine.ts',
      'src/engines/lassoOcrEngine.ts',
      'src/components/QuickCaptureModal.tsx',
      'src/components/RevisionSlidesModal.tsx',
      'src/components/DueTodayPanel.tsx',
      'src/components/RegisterDesignerModal.tsx',
    ];
    for (const rel of run6Files) {
      const content = readRel(rel);
      assert.ok(!content.includes('https://'), `No external https:// URL in ${rel}`);
      assert.ok(!content.includes('http://'), `No external http:// URL in ${rel}`);
      assert.ok(!content.includes('border-l-4'), `No border-l-4 accent strip in ${rel}`);
      assert.ok(!content.includes('dangerouslySetInnerHTML'), `No dangerouslySetInnerHTML in ${rel}`);
      assert.ok(!/window\.(alert|confirm|open)\(/.test(content), `No window.alert/confirm/open in ${rel}`);
    }
  });

  console.log(`\nRun 6 Study Workflows Suite: ${passed}/${passed} passed!`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
