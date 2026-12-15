/**
 * Run 5 Verification Suite:
 *   5A — Offline Vector Diagram Studio (all 7 diagram types, shorthand parse & serialize, SVG + vector PDF export)
 *   5B — Infinite Canvas Note Mode (all 8 placeable items, smart arrows, stylus strokes, Region & Tiled A4 PDF export)
 *   5C — One-Click Highlights → Structured Note (rule-based colour mapping, zero AI, clickable [[p.N]] citations)
 *   + Static wiring & zero-URL / zero-slop safety checks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, StandardFonts} from '@cantoo/pdf-lib';
import {
  DIAGRAM_KINDS,
  createDefaultDiagram,
  drawVectorDiagramOnPdfPage,
  parseDiagramShorthand,
  renderDiagramToSvg,
  serializeDiagramToShorthand,
} from '../src/engines/diagramEngine';
import {
  computeInfiniteCanvasBounds,
  createCanvasItem,
  createEmptyInfiniteCanvas,
  exportInfiniteCanvasToPdf,
  resolveCanvasArrowEndpoints,
} from '../src/engines/infiniteCanvasEngine';
import {
  HIGHLIGHT_COLOR_RULES,
  buildStructuredNoteFromHighlights,
  classifyHighlightColor,
} from '../src/engines/highlightsToNoteEngine';
import {
  SLASH_COMMANDS,
  createNoteBlock,
  exportBlocksToMarkdown,
  filterSlashCommands,
} from '../src/engines/noteBlocksEngine';
import {exportNoteBlocksStandalonePdf} from '../src/engines/noteBlocksPdfEngine';
import {exportNotebookToMarkdown, exportNotebookToPdf} from '../src/engines/studyNotesEngine';
import type {CanvasItemKind, DiagramKind, PdfAnnotation, StudyNotebook} from '../src/types/document';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error('       ', err instanceof Error ? err.message : err);
  }
}

async function run() {
  console.log('\n=== Run 5: Diagrams, Infinite Canvas & Highlights → Note ===\n');

  // -------------------------------------------------------------------------
  // 5A — Diagram Studio (7 types, shorthand, SVG, vector PDF)
  // -------------------------------------------------------------------------
  await test('5A.1 All 7 diagram types exist and generate positioned nodes + valid SVG', () => {
    const expected: DiagramKind[] = [
      'flowchart',
      'mindmap',
      'tree',
      'uml',
      'cycle',
      'timeline',
      'venn',
    ];
    assert.deepEqual(
      DIAGRAM_KINDS.map((k) => k.id),
      expected
    );

    for (const kind of expected) {
      const diag = createDefaultDiagram(kind, 'academic');
      assert.equal(diag.kind, kind);
      assert.ok(diag.nodes.length >= 2, `${kind} should have >=2 nodes`);
      const svgLight = renderDiagramToSvg(diag, 680, 400, false);
      const svgDark = renderDiagramToSvg(diag, 680, 400, true);
      assert.ok(svgLight.startsWith('<svg') && svgLight.endsWith('</svg>'));
      assert.ok(svgDark.includes('#111723'));
      const shorthand = serializeDiagramToShorthand(diag);
      assert.ok(shorthand.trim().length > 0, `${kind} shorthand should serialize`);
      const reparsed = parseDiagramShorthand(kind, shorthand, 'earth', diag.title);
      assert.ok(reparsed.nodes.length >= 2, `${kind} shorthand round-trip preserves nodes`);
    }
  });

  await test('5A.2 Flowchart labeled branch shorthand parses decision diamond & edge labels', () => {
    const diag = parseDiagramShorthand(
      'flowchart',
      'Start -> Check Input? -[Yes]-> Save -> End\nCheck Input? -[No]-> Retry -> Check Input?'
    );
    const decision = diag.nodes.find((n) => n.label === 'Check Input?');
    assert.ok(decision, 'Decision node found');
    assert.equal(decision.shape, 'diamond');
    assert.ok(diag.edges.some((e) => e.label === 'Yes'));
    assert.ok(diag.edges.some((e) => e.label === 'No'));
  });

  await test('5A.3 All 7 diagram types render cleanly as native vectors in @cantoo/pdf-lib', async () => {
    const doc = await PDFDocument.create();
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

    for (const meta of DIAGRAM_KINDS) {
      const page = doc.addPage([595, 842]);
      const diag = createDefaultDiagram(meta.id, 'academic');
      drawVectorDiagramOnPdfPage(
        page,
        diag,
        {x: 48, topY: 780, width: 499, height: 300},
        fontReg,
        fontBold
      );
    }

    const bytes = await doc.save();
    assert.ok(bytes.byteLength > 2500, 'Vector diagram PDF has substantial byte payload');
    const reloaded = await PDFDocument.load(bytes);
    assert.equal(reloaded.getPageCount(), 7);
  });

  await test('5A.4 /diagram slash command creates a diagram NoteBlock and exports to Markdown & vector PDF', async () => {
    assert.ok(SLASH_COMMANDS.some((c) => c.command === '/diagram'));
    assert.ok(filterSlashCommands('/diag').some((c) => c.blockType === 'diagram'));
    const blk = createNoteBlock('diagram');
    assert.equal(blk.type, 'diagram');
    assert.ok(blk.diagramData && blk.diagramData.nodes.length >= 2);

    const md = exportBlocksToMarkdown([blk]);
    assert.ok(md.includes('[Diagram (flowchart):'));

    const pdfBytes = await exportNoteBlocksStandalonePdf({
      title: 'Diagram Block Test',
      blocks: [createNoteBlock('h1', {text: 'Algorithms'}), blk],
    });
    const reloaded = await PDFDocument.load(pdfBytes);
    assert.ok(reloaded.getPageCount() >= 1);
  });

  // -------------------------------------------------------------------------
  // 5B — Infinite Canvas Note Mode (8 item kinds, arrows, Region & Tiled PDF)
  // -------------------------------------------------------------------------
  await test('5B.1 Infinite Canvas creates all 8 placeable item kinds + stylus strokes + smart arrows', () => {
    const state = createEmptyInfiniteCanvas();
    const kinds: CanvasItemKind[] = [
      'snip',
      'sticky',
      'image',
      'table',
      'chart',
      'code',
      'diagram',
      'text',
    ];
    const items = kinds.map((k, idx) =>
      createCanvasItem(k, {x: idx * 280, y: (idx % 2) * 260, pageNumber: idx + 1})
    );
    state.items = items;
    state.strokes = [
      {
        id: 'st-1',
        color: '#D93025',
        width: 3,
        points: [
          {x: 50, y: 50},
          {x: 180, y: 120},
          {x: 300, y: 90},
        ],
      },
    ];
    state.arrows = [
      {
        id: 'arr-1',
        fromItemId: items[0].id,
        toItemId: items[1].id,
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 0,
        color: '#D93025',
        label: 'leads to',
      },
    ];

    assert.equal(state.items.length, 8);
    const ep = resolveCanvasArrowEndpoints(state.arrows[0], state.items);
    assert.notEqual(ep.x1, ep.x2);
    const bounds = computeInfiniteCanvasBounds(state, 30);
    assert.ok(bounds.width > 1800, 'Wide canvas bounds calculated accurately');
  });

  await test('5B.2 Infinite Canvas exports single-page Region PDF and multi-page Tiled A4 PDF', async () => {
    const state = createEmptyInfiniteCanvas();
    state.items = [
      createCanvasItem('sticky', {x: 40, y: 40, title: 'Topic A', text: 'Electrostatics'}),
      createCanvasItem('table', {x: 400, y: 60}),
      createCanvasItem('chart', {x: 820, y: 80}),
      createCanvasItem('code', {x: 1280, y: 120, text: 'print("hello")'}),
      createCanvasItem('diagram', {x: 1650, y: 620}),
    ];
    state.arrows = [
      {
        id: 'arr-a',
        fromItemId: state.items[0].id,
        toItemId: state.items[1].id,
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 0,
        color: '#D93025',
      },
    ];
    state.strokes = [
      {
        id: 's-1',
        color: '#141B29',
        width: 2.5,
        points: [
          {x: 60, y: 240},
          {x: 240, y: 260},
        ],
      },
    ];

    const regionBytes = await exportInfiniteCanvasToPdf({
      title: 'Physics Board',
      state,
      mode: 'region',
    });
    const regionDoc = await PDFDocument.load(regionBytes);
    assert.equal(regionDoc.getPageCount(), 1, 'Region PDF is 1 fitted page');

    const tiledBytes = await exportInfiniteCanvasToPdf({
      title: 'Physics Board',
      state,
      mode: 'tiled',
    });
    const tiledDoc = await PDFDocument.load(tiledBytes);
    assert.ok(
      tiledDoc.getPageCount() >= 2,
      `Tiled PDF splits wide whiteboard across multiple A4 pages (got ${tiledDoc.getPageCount()})`
    );

    // Also verify StudyNotebook 'canvas' template exports cleanly to Markdown & PDF
    const nb: StudyNotebook = {
      id: 'nb-canvas-1',
      docKey: 'physics.pdf',
      docName: 'Physics.pdf',
      title: 'Physics Canvas',
      subject: 'Physics',
      date: '2026-12-14',
      template: 'canvas',
      font: 'normal',
      entries: [],
      summary: '',
      canvasState: state,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const md = exportNotebookToMarkdown(nb);
    assert.ok(md.includes('Infinite Canvas'));
    assert.ok(md.includes('Topic A'));
    const nbPdf = await exportNotebookToPdf(nb);
    const nbPdfDoc = await PDFDocument.load(nbPdf);
    assert.equal(nbPdfDoc.getPageCount(), 1);
  });

  // -------------------------------------------------------------------------
  // 5C — One-Click Highlights → Structured Note (rule-based, zero AI)
  // -------------------------------------------------------------------------
  await test('5C.1 Deterministic HSL colour classifier maps all 5 highlight colours accurately', () => {
    assert.equal(classifyHighlightColor('#60A5FA'), 'blue');
    assert.equal(classifyHighlightColor('#C084FC'), 'purple');
    assert.equal(classifyHighlightColor('#F87171'), 'red');
    assert.equal(classifyHighlightColor('#FACC15'), 'yellow');
    assert.equal(classifyHighlightColor('#4ADE80'), 'green');
    assert.equal(HIGHLIGHT_COLOR_RULES.blue.calloutKind, 'definition');
    assert.equal(HIGHLIGHT_COLOR_RULES.purple.calloutKind, 'formula');
    assert.equal(HIGHLIGHT_COLOR_RULES.red.calloutKind, 'mistake');
    assert.equal(HIGHLIGHT_COLOR_RULES.green.calloutKind, 'example');
  });

  await test('5C.2 buildStructuredNoteFromHighlights maps highlights to Run 4 blocks with [[p.N]] citations', () => {
    const sampleAnnotations: PdfAnnotation[] = [
      {
        id: 'h1',
        pageNumber: 3,
        tool: 'highlight',
        x: 0.1,
        y: 0.2,
        w: 0.4,
        h: 0.03,
        color: '#60A5FA',
        strokeWidth: 1,
        selectedText: 'Entropy measures disorder in a thermodynamic system.',
        createdAt: 1,
      },
      {
        id: 'h2',
        pageNumber: 5,
        tool: 'highlight',
        x: 0.1,
        y: 0.3,
        w: 0.4,
        h: 0.03,
        color: '#A855F7',
        strokeWidth: 1,
        selectedText: 'Delta S = Q_rev / T',
        createdAt: 2,
      },
      {
        id: 'h3',
        pageNumber: 8,
        tool: 'highlight',
        x: 0.1,
        y: 0.4,
        w: 0.4,
        h: 0.03,
        color: '#EF4444',
        strokeWidth: 1,
        selectedText: 'Do not use Celsius instead of Kelvin in entropy calculations.',
        createdAt: 3,
      },
      {
        id: 'h4',
        pageNumber: 12,
        tool: 'highlight',
        x: 0.1,
        y: 0.5,
        w: 0.4,
        h: 0.03,
        color: '#FACC15',
        strokeWidth: 1,
        selectedText: 'Isolated systems never decrease in total entropy.',
        createdAt: 4,
      },
      {
        id: 'h5',
        pageNumber: 14,
        tool: 'highlight',
        x: 0.1,
        y: 0.6,
        w: 0.4,
        h: 0.03,
        color: '#22C55E',
        strokeWidth: 1,
        selectedText: 'Melting 1 kg of ice at 273 K absorbs 334 kJ.',
        createdAt: 5,
      },
    ];

    const byColor = buildStructuredNoteFromHighlights({
      docName: 'Thermodynamics.pdf',
      annotations: sampleAnnotations,
      groupBy: 'colour',
    });

    assert.equal(byColor.highlightCount, 5);
    assert.equal(byColor.bucketCounts.blue, 1);
    assert.equal(byColor.bucketCounts.purple, 1);
    assert.equal(byColor.bucketCounts.red, 1);
    assert.equal(byColor.bucketCounts.yellow, 1);
    assert.equal(byColor.bucketCounts.green, 1);

    const defBlk = byColor.blocks.find((b) => b.calloutKind === 'definition');
    const formBlk = byColor.blocks.find((b) => b.calloutKind === 'formula');
    const trapBlk = byColor.blocks.find((b) => b.calloutKind === 'mistake');
    const exBlk = byColor.blocks.find((b) => b.calloutKind === 'example');
    const keyBlk = byColor.blocks.find(
      (b) => b.type === 'paragraph' && b.text.includes('Isolated systems')
    );

    assert.ok(defBlk && defBlk.text.includes('[[p.3]]'), 'Blue → Definition with [[p.3]]');
    assert.ok(formBlk && formBlk.text.includes('[[p.5]]'), 'Purple → Formula with [[p.5]]');
    assert.ok(trapBlk && trapBlk.text.includes('[[p.8]]'), 'Red → Exam Trap with [[p.8]]');
    assert.ok(keyBlk && keyBlk.text.includes('[[p.12]]'), 'Yellow → Key point with [[p.12]]');
    assert.ok(exBlk && exBlk.text.includes('[[p.14]]'), 'Green → Worked Example with [[p.14]]');

    const byPage = buildStructuredNoteFromHighlights({
      docName: 'Thermodynamics.pdf',
      annotations: sampleAnnotations,
      groupBy: 'page',
    });
    assert.equal(byPage.highlightCount, 5);
    assert.ok(byPage.blocks.some((b) => b.type === 'h2' && b.text === 'Page 3'));
  });

  // -------------------------------------------------------------------------
  // Static Wiring & Guardrails
  // -------------------------------------------------------------------------
  await test('5.Safety All new Run 5 files obey offline/security/design guardrails', () => {
    const files = [
      'src/engines/diagramEngine.ts',
      'src/engines/infiniteCanvasEngine.ts',
      'src/engines/highlightsToNoteEngine.ts',
      'src/components/DiagramStudioModal.tsx',
      'src/components/InfiniteCanvasView.tsx',
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.ok(!content.includes('https://'), `${rel} must contain zero https:// URLs`);
      assert.ok(!content.includes('dangerouslySetInnerHTML'), `${rel} must avoid dangerouslySetInnerHTML`);
      assert.ok(!content.includes('window.alert'), `${rel} must avoid window.alert`);
      assert.ok(!content.includes('window.confirm'), `${rel} must avoid window.confirm`);
      assert.ok(!content.includes('border-l-4'), `${rel} must avoid border-l-4`);
    }

    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('DiagramStudioModal'), 'App.tsx wires DiagramStudioModal');
    assert.ok(appSrc.includes('Diagram Studio'), 'Insert menu contains Diagram Studio');

    const panelSrc = fs.readFileSync(path.resolve('src/components/StudyNotesPanel.tsx'), 'utf8');
    assert.ok(panelSrc.includes('InfiniteCanvasView'), 'StudyNotesPanel renders InfiniteCanvasView');
    assert.ok(panelSrc.includes('data-highlights-to-note-btn'), 'StudyNotesPanel includes 1-click Highlights → Note button');
  });

  console.log(`\nRun 5 Suite Summary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
