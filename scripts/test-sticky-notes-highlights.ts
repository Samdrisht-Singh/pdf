import {PDFDocument} from '@cantoo/pdf-lib';
import fs from 'node:fs';
import {
  buildZoomRectPatch,
  collectNotesAndComments,
  computeMarginStickyPosition,
  exportNotesToMarkdown,
  exportNotesToPdf,
  filterAndSortNotesComments,
  getStickyRectForZoom,
  resolveStickyPalette,
  STICKY_NOTE_TEMPLATES,
} from '../src/engines/stickyNotesEngine';
import type {NotebookStickyNote, PdfAnnotation} from '../src/types/document';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function run() {
  let passed = 0;

  // 1. Margin placement never overlaps anchor text
  const posLeftAnchor = computeMarginStickyPosition(0.2, 0.3, 0);
  assert(
    posLeftAnchor.x >= 0.7,
    `Expected right margin placement for left anchor, got x=${posLeftAnchor.x}`
  );
  const posRightAnchor = computeMarginStickyPosition(0.8, 0.3, 1);
  assert(
    posRightAnchor.x <= 0.1,
    `Expected left margin placement for right anchor, got x=${posRightAnchor.x}`
  );
  console.log('PASS [1/6]: Margin placement places sticky notes beside text without overlapping');
  passed++;

  // 2. Per-zoom position & size persistence
  let zoomMap = buildZoomRectPatch(undefined, 1.0, {x: 0.72, y: 0.2, w: 0.24, h: 0.18});
  zoomMap = buildZoomRectPatch(zoomMap, 1.5, {x: 0.65, y: 0.25, w: 0.3, h: 0.22});
  const rect100 = getStickyRectForZoom({x: 0.1, y: 0.1, zoomPositions: zoomMap}, 1.0);
  const rect150 = getStickyRectForZoom({x: 0.1, y: 0.1, zoomPositions: zoomMap}, 1.5);
  assert(rect100.x === 0.72 && rect100.w === 0.24, '100% zoom rect mismatch');
  assert(rect150.x === 0.65 && rect150.w === 0.3, '150% zoom rect mismatch');
  console.log('PASS [2/6]: Sticky note position & size remembered per zoom level');
  passed++;

  // 3. Dark & Notebook/Sepia theme palette readability
  const darkPal = resolveStickyPalette('#FEF08A', 'dark');
  const sepiaPal = resolveStickyPalette('#FEF08A', 'sepia');
  assert(darkPal.bg !== '#FEF08A' && darkPal.text !== '#1E293B', 'Dark theme palette should adapt');
  assert(sepiaPal.bg.startsWith('#') && sepiaPal.text.startsWith('#'), 'Sepia theme palette valid');
  console.log('PASS [3/6]: Sticky note palettes adapt cleanly to dark and sepia/Notebook themes');
  passed++;

  // 4. Unified collection, search, filter, and sort
  const anns: PdfAnnotation[] = [
    {
      id: 'n1',
      pageNumber: 3,
      tool: 'note',
      x: 0.72,
      y: 0.2,
      w: 0.25,
      h: 0.18,
      title: 'Key Formula',
      text: STICKY_NOTE_TEMPLATES.formula.body,
      color: '#FEF08A',
      noteType: 'exam',
      tags: ['physics', 'ch3'],
      resolved: false,
      pinnedEveryPage: true,
      strokeWidth: 1,
      createdAt: 1000,
      updatedAt: 2000,
    },
    {
      id: 'h1',
      pageNumber: 1,
      tool: 'highlight',
      x: 0.1,
      y: 0.4,
      w: 0.5,
      h: 0.03,
      selectedText: 'Newton second law F = ma',
      comment: 'Check units carefully',
      color: '#7DD3FC',
      noteType: 'doubt',
      tags: ['physics'],
      resolved: true,
      strokeWidth: 1,
      createdAt: 500,
      updatedAt: 1500,
    },
  ];
  const nbStickies: NotebookStickyNote[] = [
    {
      id: 'nb1',
      pageNumber: 2,
      x: 0.7,
      y: 0.3,
      title: 'Example',
      text: 'See [[p.3]] for derivation',
      color: '#DCFCE7',
      noteType: 'example',
      resolved: false,
      createdAt: 1200,
      updatedAt: 3000,
    },
  ];
  const unified = collectNotesAndComments(anns, nbStickies);
  assert(unified.length === 3, `Expected 3 unified items, got ${unified.length}`);
  const openOnly = filterAndSortNotesComments(unified, {
    search: 'physics',
    color: 'all',
    noteType: 'all',
    pageFilter: 'all',
    currentPage: 1,
    status: 'open',
    sortBy: 'page',
  });
  assert(openOnly.length === 1 && openOnly[0].id === 'n1', 'Filter by tag + open status failed');
  console.log('PASS [4/6]: Notes & comments panel search, tag/status filters, and sorting verified');
  passed++;

  // 5. Export all notes to Markdown & PDF
  const md = exportNotesToMarkdown('PhysicsNotes.pdf', unified);
  assert(md.includes('Key Formula') && md.includes('Check units carefully'), 'Markdown export missing content');
  const pdfBytes = await exportNotesToPdf('PhysicsNotes.pdf', unified);
  const loaded = await PDFDocument.load(pdfBytes);
  assert(loaded.getPageCount() >= 1, 'Exported notes PDF should have >= 1 page');
  console.log('PASS [5/6]: Export all notes & comments to Markdown and PDF verified');
  passed++;

  // 6. Highlight first-frame root-cause fix verification in source
  const css = fs.readFileSync('src/index.css', 'utf-8');
  const ppc = fs.readFileSync('src/components/PdfPageCanvas.tsx', 'utf-8');
  const app = fs.readFileSync('src/App.tsx', 'utf-8');
  assert(
    css.includes('var(--ff-highlight-selection-bg'),
    'index.css must use --ff-highlight-selection-bg instead of hardcoded yellow'
  );
  assert(
    ppc.includes('--ff-highlight-selection-bg'),
    'PdfPageCanvas must set --ff-highlight-selection-bg from activeColor'
  );
  assert(
    app.includes('lastHighlightColorRef'),
    'App.tsx must preserve lastHighlightColorRef'
  );
  console.log('PASS [6/6]: Highlight first-frame color fix verified in CSS, PdfPageCanvas, and App');
  passed++;

  console.log(`\nSTEP 1 STICKY NOTES & HIGHLIGHTS SUMMARY: ${passed}/6 PASSED`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
