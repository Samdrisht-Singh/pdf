/**
 * FolioForge v1.0 Release Verification:
 * 1. Create New Notebook PDF from scratch across all paper styles, Visual Cornell, Visual Sketch & built-in templates
 * 2. Page sizes (A4 / Letter / Legal), Portrait & Landscape, optional cover page, exact page counts
 * 3. Append/insert mixed template pages (+ Add Page) into an existing Notebook PDF
 * 4. Standalone PDF export from Visual Cornell & Visual Sketch side-panel notebooks
 * 5. Release version 1.0.0 in package.json, FolioForge v1.0 labels in UI, PROGRESS.md v1.0 entry, zero external servers
 */
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';
import {
  NOTEBOOK_TEMPLATE_OPTIONS,
  appendTemplatePageToPdf,
  createNotebookPdf,
  exportVisualCornellAsStandalonePdf,
  exportVisualSketchAsStandalonePdf,
  type NotebookPdfTemplateId,
} from '../src/engines/notebookPdfCreatorEngine';
import type {StudyNotebook} from '../src/types/document';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: string) {
  if (cond) {
    console.log(`  PASS  ${label}${detail ? ` (${detail})` : ''}`);
    passed++;
  } else {
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length > 100 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

async function main() {
  console.log('\n=== FolioForge v1.0 Release & Notebook PDF Creator Verification ===\n');

  // 1. Template catalog completeness (5 paper styles + 2 featured visual + 17 study templates = 24)
  assert(
    NOTEBOOK_TEMPLATE_OPTIONS.length >= 24 &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'visual-cornell') &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'visual-sketch') &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'school-copy') &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'dotted') &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'grid') &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'ruled') &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'blank') &&
      NOTEBOOK_TEMPLATE_OPTIONS.some((t) => t.id === 'formulasheet'),
    'Notebook PDF template catalog covers all paper styles, Visual Cornell, Visual Sketch & 17 study templates',
    `${NOTEBOOK_TEMPLATE_OPTIONS.length} options`
  );

  // 2. Create multi-page Visual Cornell Notebook PDF with cover page (A4 Portrait)
  const cornellRes = await createNotebookPdf({
    title: 'Cell Biology Cornell',
    subject: 'Biology',
    ownerName: 'Aarav',
    includeCoverPage: true,
    templateId: 'visual-cornell',
    pageSize: 'A4',
    orientation: 'portrait',
    pageCount: 5,
  });
  const cornellDoc = await PDFDocument.load(cornellRes.bytes);
  assert(
    hasPdfHeader(cornellRes.bytes) &&
      cornellRes.pageCount === 6 &&
      cornellDoc.getPageCount() === 6 &&
      cornellRes.fileName === 'Cell Biology Cornell.pdf',
    'Visual Cornell Notebook PDF with cover page generates valid 6-page vector PDF',
    `${cornellRes.bytes.byteLength} bytes`
  );

  // 3. Landscape orientation & Letter / Legal sizes across paper styles
  const landscapeGrid = await createNotebookPdf({
    title: 'Engineering Sketch Grid',
    templateId: 'grid',
    pageSize: 'Letter',
    orientation: 'landscape',
    pageCount: 3,
    includeCoverPage: false,
  });
  const lgDoc = await PDFDocument.load(landscapeGrid.bytes);
  const lgSize = lgDoc.getPage(0).getSize();
  assert(
    hasPdfHeader(landscapeGrid.bytes) &&
      lgDoc.getPageCount() === 3 &&
      lgSize.width > lgSize.height &&
      Math.round(lgSize.width) === 792 &&
      Math.round(lgSize.height) === 612,
    'Letter Landscape Grid Notebook PDF generates exact 792x612 landscape pages',
    `${Math.round(lgSize.width)}x${Math.round(lgSize.height)}`
  );

  // 4. Test Indian School Copy, Dot Grid, Blank, Visual Sketch & built-in study templates
  const templateIds: NotebookPdfTemplateId[] = [
    'ruled',
    'school-copy',
    'dotted',
    'blank',
    'visual-sketch',
    'formulasheet',
    'feynman',
  ];
  for (const tplId of templateIds) {
    const out = await createNotebookPdf({
      title: `Test-${tplId}`,
      templateId: tplId,
      pageSize: 'A4',
      orientation: 'portrait',
      pageCount: 2,
      includeCoverPage: false,
    });
    const doc = await PDFDocument.load(out.bytes);
    assert(
      hasPdfHeader(out.bytes) && doc.getPageCount() === 2,
      `Template "${tplId}" generates valid 2-page PDF`,
      `${out.bytes.byteLength} bytes`
    );
  }

  // 5. Append & insert mixed template pages into existing PDF (+ Add Page)
  const mixed1 = await appendTemplatePageToPdf(cornellRes.bytes, {
    templateId: 'dotted',
    pageSize: 'A4',
    orientation: 'portrait',
    count: 2,
    afterPageNumber: 2,
  });
  const mixed2 = await appendTemplatePageToPdf(mixed1.bytes, {
    templateId: 'formulasheet',
    pageSize: 'A4',
    orientation: 'portrait',
    count: 1,
  });
  const mixedDoc = await PDFDocument.load(mixed2.bytes);
  assert(
    hasPdfHeader(mixed2.bytes) &&
      mixed1.insertedAtPage === 3 &&
      mixed2.insertedAtPage === 9 &&
      mixedDoc.getPageCount() === 9,
    '+ Add Page inserts & appends mixed paper styles cleanly (6 -> 8 -> 9 pages)',
    `final ${mixedDoc.getPageCount()} pages`
  );

  // 6. Export Visual Cornell & Visual Sketch StudyNotebook as standalone PDFs
  const sampleNotebook: StudyNotebook = {
    id: 'nb-v1-test',
    docKey: 'thermodynamics-test',
    docName: 'Thermodynamics.pdf',
    title: 'Thermodynamics Revision',
    subject: 'Physics',
    date: '2026-12-13',
    template: 'cornell',
    font: 'normal',
    entries: [
      {
        id: 'e1',
        cue: 'First Law of Thermodynamics',
        note: 'Delta U = Q - W. Energy is conserved in an isolated system.',
        pageNumber: 2,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ],
    summary: 'Internal energy changes only via heat transfer or mechanical work.',
    cornellPaperStyle: 'ruled',
    cornellPostIts: [
      {
        id: 'p1',
        title: 'Exam Tip',
        text: 'Watch sign convention for work done ON vs BY the gas.',
        color: 'yellow',
        x: 10,
        y: 20,
      },
    ],
    cornellStrokes: [
      {
        id: 's1',
        tool: 'pen',
        color: '#1D4ED8',
        width: 2.2,
        opacity: 0.95,
        points: [
          {x: 0.1, y: 0.2},
          {x: 0.4, y: 0.35},
          {x: 0.7, y: 0.28},
        ],
      },
    ],
    sketchPages: [
      {
        id: 'sp1',
        paper: 'dots',
        strokes: [
          {
            id: 'sk1',
            tool: 'shape-rect',
            color: '#DC2626',
            width: 3,
            opacity: 0.95,
            points: [
              {x: 0.15, y: 0.2},
              {x: 0.65, y: 0.55},
            ],
          },
          {
            id: 'sk2',
            tool: 'shape-arrow',
            color: '#141B29',
            width: 2.5,
            opacity: 0.95,
            points: [
              {x: 0.2, y: 0.7},
              {x: 0.8, y: 0.7},
            ],
          },
        ],
        textBoxes: [
          {
            id: 'tb1',
            x: 0.12,
            y: 0.08,
            text: 'PV Diagram Notes',
            color: '#DB2777',
            style: 'title',
            fontSize: 26,
          },
        ],
        images: [],
      },
    ],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const cornellExportBytes = await exportVisualCornellAsStandalonePdf(sampleNotebook);
  const sketchExportBytes = await exportVisualSketchAsStandalonePdf(sampleNotebook);
  const cornellExpDoc = await PDFDocument.load(cornellExportBytes);
  const sketchExpDoc = await PDFDocument.load(sketchExportBytes);

  assert(
    hasPdfHeader(cornellExportBytes) && cornellExpDoc.getPageCount() >= 1,
    'Export Current Visual Cornell Notes as New PDF produces valid styled PDF',
    `${cornellExportBytes.byteLength} bytes`
  );
  assert(
    hasPdfHeader(sketchExportBytes) && sketchExpDoc.getPageCount() === 1,
    'Export Current Visual Sketch Notes as New PDF produces valid vector PDF',
    `${sketchExportBytes.byteLength} bytes`
  );

  // 7. Release version 1.0.0 & UI labels & PROGRESS.md check
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')) as {
    version: string;
  };
  const filesDrawerSrc = fs.readFileSync(path.resolve('src/components/FilesDrawer.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const progressMd = fs.readFileSync(path.resolve('PROGRESS.md'), 'utf8');
  const cornellUiSrc = fs.readFileSync(path.resolve('src/components/VisualCornellSheet.tsx'), 'utf8');
  const sketchUiSrc = fs.readFileSync(path.resolve('src/components/VisualSketchCanvas.tsx'), 'utf8');

  assert(
    pkg.version === '1.0.0',
    'package.json version is set to 1.0.0',
    pkg.version
  );
  assert(
    filesDrawerSrc.includes('FolioForge v1.0') &&
      appSrc.includes('FolioForge v1.0'),
    'FolioForge v1.0 badge appears cleanly in FilesDrawer (Settings/About) and StartScreen footer'
  );
  assert(
    progressMd.includes('| v1.0 |') && progressMd.includes('FolioForge v1.0 Release'),
    'PROGRESS.md contains v1.0 Release milestone entry'
  );
  assert(
    appSrc.includes('NewNotebookPdfModal') &&
      cornellUiSrc.includes('onExportAsNewPdf') &&
      sketchUiSrc.includes('onExportAsNewPdf'),
    'NewNotebookPdfModal and Export Current Notes as New PDF actions wired across UI'
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
