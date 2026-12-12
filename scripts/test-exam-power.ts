import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';
import {
  SNIP_PIN_COLORS,
  addLabelPinToSnip,
  buildExamCheatSheetData,
  deleteLabelPinFromSnip,
  exportExamCheatSheetPdf,
  loadDocumentSnips,
  saveDocumentSnips,
  searchAcrossOfflineWorkspace,
  updateLabelPinOnSnip,
  type ScannedSnipRecord,
} from '../src/engines/examPowerEngine';
import {DEFAULT_STUDY_MODE_STATE, type DocumentStudyModeState} from '../src/engines/studyModeEngine';
import {
  BUILTIN_TEMPLATES,
  createTemplateInstanceFromDef,
} from '../src/engines/templatesEngine';
import type {
  DocumentTab,
  PdfAnnotation,
  StudyNotebook,
  WorkingCopyRecord,
} from '../src/types/document';
import {DEFAULT_NOTEBOOK_THEME, EMPTY_NOTEBOOK_DOC_STATE} from '../src/utils/notebookTheme';
import {computeDesktopToolbarLayout} from '../src/utils/toolbarLayout';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error('      ', err instanceof Error ? err.message : err);
    failed++;
  }
}

function makeMockLocalStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

async function main() {
  // Mock localStorage for Node test environment
  if (typeof globalThis.localStorage === 'undefined') {
    Object.defineProperty(globalThis, 'localStorage', {
      value: makeMockLocalStorage(),
      configurable: true,
    });
  }

  const sampleAnnotations: PdfAnnotation[] = [
    {
      id: 'ann-1',
      pageNumber: 2,
      tool: 'highlight',
      x: 0.1,
      y: 0.2,
      w: 0.6,
      h: 0.04,
      selectedText: 'Mitochondria produce ATP via oxidative phosphorylation in cristae.',
      color: '#fde047',
      strokeWidth: 1,
      createdAt: 1000,
    },
    {
      id: 'ann-2',
      pageNumber: 5,
      tool: 'highlight',
      x: 0.1,
      y: 0.4,
      w: 0.5,
      h: 0.04,
      selectedText: 'Enzyme kinetics follow the Michaelis-Menten equation V = Vmax[S]/(Km + [S]).',
      comment: 'Check Km definition before exam',
      color: '#86efac',
      strokeWidth: 1,
      createdAt: 2000,
    },
  ];

  const sampleNotebook: StudyNotebook = {
    id: 'nb-1',
    docKey: 'bio.pdf::4096',
    docName: 'Biology-Ch4.pdf',
    title: 'Cell Bio Cornell',
    subject: 'Biology',
    date: '2026-12-12',
    template: 'cornell',
    font: 'normal',
    entries: [
      {
        id: 'ent-1',
        pageNumber: 2,
        cue: 'Where does oxidative phosphorylation happen?',
        note: 'Inner mitochondrial membrane (cristae) using proton gradient.',
        createdAt: 1000,
        updatedAt: 1000,
      },
    ],
    summary: 'ATP synthesis relies on proton motive force.',
    createdAt: 1000,
    updatedAt: 2000,
  };

  const sampleStudyState: DocumentStudyModeState = {
    ...DEFAULT_STUDY_MODE_STATE,
    doubts: [
      {
        id: 'd-1',
        pageNumber: 5,
        text: 'Does competitive inhibition change Vmax or Km?',
        resolved: false,
        createdAt: 1500,
      },
    ],
    gatekeepers: [
      {
        pageNumber: 4,
        prompt: 'Recall the 3 stages of aerobic respiration.',
        answerHint: 'Glycolysis, Krebs cycle, Electron transport chain',
        createdAt: 1600,
      },
    ],
    occlusionMasks: [
      {
        id: 'occ-1',
        pageNumber: 3,
        x: 0.2,
        y: 0.3,
        w: 0.15,
        h: 0.08,
        label: 'ATP Synthase Complex',
        color: '#1e293b',
        createdAt: 1700,
      },
    ],
    reviews: {
      'ann-1': {
        id: 'ann-1',
        kind: 'highlight',
        streak: 0,
        knownCount: 0,
        missCount: 2,
        lastReviewedAt: Date.now() - 2000,
        nextReviewAt: Date.now() - 1000,
      },
      'occ-1': {
        id: 'occ-1',
        kind: 'occlusion',
        streak: 0,
        knownCount: 0,
        missCount: 1,
        lastReviewedAt: Date.now() - 2000,
        nextReviewAt: Date.now() - 1000,
      },
    },
  };

  const formulaDef = BUILTIN_TEMPLATES.find((t) => t.id === 'formulasheet')!;
  const tplInst = createTemplateInstanceFromDef(formulaDef, 'bio.pdf::4096', 5);
  tplInst.zoneValues[formulaDef.zones[0].id] = 'Michaelis-Menten: V0 = Vmax[S] / (Km + [S])';

  await test('1. 1-Click Night-Before-Exam Cheat Sheet aggregates missed cards, cues, highlights, templates, gatekeepers & doubts', () => {
    const sheet = buildExamCheatSheetData({
      docName: 'Biology-Ch4.pdf',
      docKey: 'bio.pdf::4096',
      annotations: sampleAnnotations,
      studyNotebooks: [sampleNotebook],
      notebookDocState: EMPTY_NOTEBOOK_DOC_STATE,
      studyModeState: sampleStudyState,
      templateInstances: [tplInst],
    });

    assert.equal(sheet.docName, 'Biology-Ch4.pdf');
    assert.ok(sheet.totalItems >= 6, `Expected >= 6 cheat sheet items, got ${sheet.totalItems}`);
    const ids = sheet.sections.map((s) => s.id);
    assert.ok(ids.includes('missed'), 'Must include Missed Battle/Occlusion section');
    assert.ok(ids.includes('cues'), 'Must include Cornell Cues section');
    assert.ok(ids.includes('highlights'), 'Must include Key Highlights section');
    assert.ok(ids.includes('templates'), 'Must include Templates & Formulas section');
    assert.ok(ids.includes('doubts'), 'Must include Open Doubts section');

    // Toggleable options filter sections cleanly
    const highlightsOnly = buildExamCheatSheetData({
      docName: 'Biology-Ch4.pdf',
      docKey: 'bio.pdf::4096',
      annotations: sampleAnnotations,
      studyNotebooks: [sampleNotebook],
      studyModeState: sampleStudyState,
      templateInstances: [tplInst],
      options: {
        includeMissedCards: false,
        includeCornellCues: false,
        includeHighlights: true,
        includeTemplates: false,
        includeGatekeepers: false,
        includeDoubts: false,
      },
    });
    assert.equal(highlightsOnly.sections.length, 1);
    assert.equal(highlightsOnly.sections[0].id, 'highlights');
  });

  await test('2. Offline Cheat Sheet PDF export works in both compact 2-column and 1-column printable layouts', async () => {
    const sheet = buildExamCheatSheetData({
      docName: 'Biology-Ch4.pdf',
      docKey: 'bio.pdf::4096',
      annotations: sampleAnnotations,
      studyNotebooks: [sampleNotebook],
      studyModeState: sampleStudyState,
      templateInstances: [tplInst],
    });

    const twoColBytes = await exportExamCheatSheetPdf(sheet, DEFAULT_NOTEBOOK_THEME, {
      columns: 2,
    });
    const doc2 = await PDFDocument.load(twoColBytes);
    assert.ok(doc2.getPageCount() >= 1, '2-col Cheat Sheet must produce >= 1 PDF page');

    const oneColBytes = await exportExamCheatSheetPdf(sheet, DEFAULT_NOTEBOOK_THEME, {
      columns: 1,
    });
    const doc1 = await PDFDocument.load(oneColBytes);
    assert.ok(doc1.getPageCount() >= 1, '1-col Cheat Sheet must produce >= 1 PDF page');
  });

  await test('3. Global Offline Search indexes open tabs, closed IndexedDB working copies, notebooks, templates & snips', () => {
    const openTab: DocumentTab = {
      id: 'tab-1',
      name: 'Biology-Ch4.pdf',
      bytes: new Uint8Array([37, 80, 68, 70]),
      contentHash: 'hash-bio',
      numPages: 12,
      currentPage: 1,
      zoom: 1,
      fitMode: 'width',
      viewMode: 'continuous',
      readingFilter: 'normal',
      bookmarks: [],
      annotations: sampleAnnotations,
      undoStack: [],
      redoStack: [],
      hideAnnotations: false,
      isDirty: false,
      version: 1,
    };

    const closedWorkingCopy: WorkingCopyRecord = {
      id: 'wc-chem-1',
      contentHash: 'hash-chem',
      fileName: 'Organic-Chem-Notes.pdf',
      name: 'My Exam Copy',
      annotations: [
        {
          id: 'ann-chem-1',
          pageNumber: 9,
          tool: 'highlight',
          x: 0.1,
          y: 0.1,
          w: 0.4,
          h: 0.04,
          selectedText: 'Enzyme catalysis lowers activation energy without shifting equilibrium.',
          color: '#fde047',
          strokeWidth: 1,
          createdAt: 3000,
        },
      ],
      stylusStrokes: [],
      notebookDocState: EMPTY_NOTEBOOK_DOC_STATE,
      studyNotebooks: [],
      studyProgress: {
        lastPage: 9,
        bookmarks: [9],
        pagesVisited: [1, 9],
        totalStudySeconds: 600,
        extra: {
          studyMode: {
            ...DEFAULT_STUDY_MODE_STATE,
            doubts: [
              {
                id: 'd-chem',
                pageNumber: 9,
                text: 'Compare Michaelis enzyme saturation curve with allosteric sigmoidal curve.',
                resolved: false,
                createdAt: 3100,
              },
            ],
          },
        },
      },
      textEditHistory: [],
      createdAt: 1000,
      updatedAt: 3100,
    };

    const snip: ScannedSnipRecord = {
      id: 'snip-1',
      docKey: 'bio.pdf::4096',
      pageNumber: 3,
      title: 'Enzyme Active Site Diagram',
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 300,
      height: 200,
      sourceRect: {x: 0.1, y: 0.2, w: 0.4, h: 0.3},
      pins: [{id: 'p1', x: 0.5, y: 0.5, label: 'Allosteric enzyme site', color: SNIP_PIN_COLORS[0]}],
      createdAt: 3200,
    };

    const hits = searchAcrossOfflineWorkspace('enzyme', {
      openTabs: [openTab],
      workingCopies: [closedWorkingCopy],
      studyNotebooks: [sampleNotebook],
      templateInstances: [tplInst],
      activeDocSnips: [snip],
    });

    assert.ok(hits.length >= 4, `Expected hits across open tab, closed copy, doubts & snip; got ${hits.length}`);
    assert.ok(hits[0].isOpenTab, 'Open tab hits should be ranked first');
    assert.ok(
      hits.some((h) => h.fileName === 'Organic-Chem-Notes.pdf' && h.contentHash === 'hash-chem'),
      'Must return matches from closed IndexedDB working copies'
    );
    assert.ok(
      hits.some((h) => h.sourceType === 'snip'),
      'Must match manual label pins inside scanned diagram snips'
    );
    assert.ok(
      hits.some((h) => h.sourceType === 'doubt'),
      'Must match parked doubts inside closed working copies'
    );

    // Query shorter than 2 chars returns empty cleanly
    assert.equal(
      searchAcrossOfflineWorkspace('e', {
        openTabs: [openTab],
        workingCopies: [],
        studyNotebooks: [],
        templateInstances: [],
      }).length,
      0
    );
  });

  await test('4. Scanned-Page Region Snip & Manual Label Pins CRUD + local persistence round-trip', () => {
    const baseSnip: ScannedSnipRecord = {
      id: 'snip-heart-1',
      docKey: 'anatomy.pdf::8192',
      pageNumber: 7,
      title: 'Heart Chambers Cross-Section',
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 400,
      height: 300,
      sourceRect: {x: 0.15, y: 0.2, w: 0.6, h: 0.45},
      pins: [],
      createdAt: Date.now(),
    };

    // Add pin (verify x/y clamping to [0,1])
    const withPin1 = addLabelPinToSnip(baseSnip, {
      x: 1.4,
      y: -0.2,
      label: 'Left Ventricle',
      color: SNIP_PIN_COLORS[0],
    });
    assert.equal(withPin1.pins.length, 1);
    assert.equal(withPin1.pins[0].x, 1);
    assert.equal(withPin1.pins[0].y, 0);

    // Update pin label
    const pinId = withPin1.pins[0].id;
    const updated = updateLabelPinOnSnip(withPin1, pinId, {
      label: 'Left Ventricle (oxygenated)',
    });
    assert.equal(updated.pins[0].label, 'Left Ventricle (oxygenated)');

    // Persist and reload via localStorage
    saveDocumentSnips('anatomy.pdf::8192', [updated]);
    const reloaded = loadDocumentSnips('anatomy.pdf::8192');
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].pins[0].label, 'Left Ventricle (oxygenated)');

    // Delete pin
    const afterDelete = deleteLabelPinFromSnip(updated, pinId);
    assert.equal(afterDelete.pins.length, 0);
  });

  await test('5. Desktop toolbar stays zero-clipping across 768–1920px with templates & examTools wired', () => {
    for (const width of [768, 1024, 1240, 1366, 1440, 1920]) {
      const layout = computeDesktopToolbarLayout(width, {
        mode: 'reader',
        activeStudio: 'home',
        highlightActive: true,
        hasPendingAnnotations: true,
        hasActiveTab: true,
      });
      assert.ok(
        layout.totalUsedWidthPx <= layout.availableWidthPx,
        `Toolbar clipped at ${width}px (${layout.totalUsedWidthPx} > ${layout.availableWidthPx})`
      );
      assert.ok(layout.visibleIds.has('highlight'), `Highlight must remain pinned at ${width}px`);
      const hasTemplates =
        layout.visibleIds.has('templates') || layout.overflowIds.includes('templates');
      const hasExamTools =
        layout.visibleIds.has('examTools') || layout.overflowIds.includes('examTools');
      assert.ok(hasTemplates && hasExamTools, `templates/examTools missing at ${width}px`);
    }
  });

  await test('6. Step 7 files contain zero external URLs, network fetch, or AI SDK references', () => {
    const files = [
      'src/engines/examPowerEngine.ts',
      'src/components/ExamPowerToolsModal.tsx',
      'src/components/RegionSnipOverlay.tsx',
      'src/components/SplitScreenPane.tsx',
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.ok(!/https?:\/\//i.test(src), `${rel} must not contain external URLs`);
      assert.ok(!/\bfetch\s*\(/i.test(src), `${rel} must not call fetch()`);
      assert.ok(!/@google\/genai|openai|anthropic/i.test(src), `${rel} must not reference AI SDKs`);
    }
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
