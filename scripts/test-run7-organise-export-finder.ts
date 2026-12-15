/**
 * Run 7 Verification Test Suite:
 * 7A — Organise Pages Modal (drag-reorder, rotate, Safety Vault delete, insert, split, extract, merge)
 * 7B — Note Export (Print-ready PDF w/ cover+TOC+page numbers, Obsidian Markdown, Word .docx, .folio Study Pack)
 * 7C — Tool Finder (Ctrl+K) single central registry for Runs 1-7 + ? Keyboard Shortcuts Sheet
 * + Static offline / safety rules check across Run 7 files.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import {PDFDocument, PageSizes} from '@cantoo/pdf-lib';

import {
  deletePages,
  extractPages,
  getPdfPageCount,
  insertBlankPage,
  mergePdfs,
  reorderPages,
  rotatePages,
  splitPdfByRanges,
} from '../src/engines/pdfEngine';
import {
  exportNotePrintReadyPdf,
  exportNoteToDocx,
  exportNoteToFolioPack,
  exportNoteToObsidianMarkdown,
  notebookToExportBlocks,
} from '../src/engines/noteExportEngine';
import {createNoteBlock} from '../src/engines/noteBlocksEngine';
import {createEmptyTable} from '../src/engines/tableFormulaEngine';
import {inspectStudyPackFolio} from '../src/engines/studyPackEngine';
import {
  searchTools,
  TOOL_FINDER_REGISTRY,
} from '../src/engines/toolFinderEngine';
import {formatSafetyReasonLabel} from '../src/engines/safetyVaultDb';
import type {StudyNotebook} from '../src/types/document';

const ROOT = process.cwd();

async function makeSamplePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const p = doc.addPage(PageSizes.A4);
    p.drawText(`Page ${i + 1}`, {x: 60, y: 760, size: 16});
  }
  return new Uint8Array(await doc.save());
}

function makeRichNotebook(): StudyNotebook {
  const tbl = createEmptyTable(3, 2);
  tbl.rows[0][0].text = 'Topic';
  tbl.rows[0][1].text = 'Marks';
  tbl.rows[1][0].text = 'Electrostatics';
  tbl.rows[1][1].text = '12';
  tbl.rows[2][0].text = 'Total';
  tbl.rows[2][1].text = '=SUM(B2:B2)';

  const codeBlock = createNoteBlock('code', {
    codeLanguage: 'python',
    codeFilename: 'field.py',
    text: 'def field(q, r):\n    k = 9e9\n    return k * q / (r ** 2)',
    pageNumber: 4,
  });
  codeBlock.expectedOutput = '9000.0';

  const tableBlock = createNoteBlock('table', {pageNumber: 5});
  tableBlock.tableData = tbl;

  const checklistBlock = createNoteBlock('checklist', {pageNumber: 6});
  checklistBlock.checklistItems = [
    {id: 'chk-1', text: 'Solve NCERT Exemplar Q1-Q10', checked: true},
  ];

  return {
    id: 'nb-run7-test',
    docKey: 'doc-physics',
    docName: 'Physics-Ch1.pdf',
    title: 'Electrostatics Master Notes',
    subject: 'Physics Class 12',
    date: '2026-12-15',
    font: 'normal',
    template: 'blocks',
    entries: [],
    blocks: [
      createNoteBlock('h1', {text: 'Coulomb Law & Electric Field', pageNumber: 1}),
      createNoteBlock('callout', {
        calloutKind: 'definition',
        text: 'Force between two point charges is proportional to {{q1 * q2 / r^2}}. See [[Gauss Law]].',
        pageNumber: 2,
      }),
      createNoteBlock('callout', {
        calloutKind: 'formula',
        text: 'E = F / q0 = kQ / r^2',
        pageNumber: 2,
      }),
      createNoteBlock('callout', {
        calloutKind: 'exam',
        text: 'Always draw vector directions clearly for dipole axial & equatorial cases.',
        pageNumber: 3,
      }),
      createNoteBlock('callout', {
        calloutKind: 'mistake',
        text: 'Never substitute negative charge sign twice when computing vector magnitude.',
        pageNumber: 3,
      }),
      createNoteBlock('h2', {text: 'Worked Derivation & Code', pageNumber: 4}),
      createNoteBlock('math', {text: 'E = (1 / 4pi e0) * (q / r^2)', pageNumber: 4}),
      codeBlock,
      createNoteBlock('toggle', {
        toggleTitle: 'What is the SI unit of electric flux?',
        text: 'N·m²/C (or V·m)',
        pageNumber: 5,
      }),
      tableBlock,
      checklistBlock,
      createNoteBlock('page-link', {
        text: 'Check dipole diagram on [[p.4]]',
        pageNumber: 4,
      }),
    ],
    summary: 'Complete revision summary for Chapter 1 Electrostatics.',
    createdAt: Date.now() - 10_000,
    updatedAt: Date.now(),
  };
}

let passed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    throw err;
  }
}

async function main() {
  console.log('Running Run 7 verification tests (Organise Modal, 4-Format Note Export, Tool Finder & Shortcuts)...');

  // 7A — Organise Pages Modal & PDF operations + Safety Vault delete guard
  await runTest('7A.1 PDF organise operations (reorder, rotate, delete, blank insert, extract, split, merge)', async () => {
    const pdf4 = await makeSamplePdf(4);
    assert.equal(await getPdfPageCount(pdf4), 4);

    const reordered = await reorderPages(pdf4, [4, 1, 2, 3]);
    assert.equal(await getPdfPageCount(reordered), 4);

    const rotated = await rotatePages(reordered, [1, 2], 90);
    const loadedRot = await PDFDocument.load(rotated);
    assert.equal(loadedRot.getPage(0).getRotation().angle, 90);
    assert.equal(loadedRot.getPage(2).getRotation().angle, 0);

    const deleted = await deletePages(pdf4, [2]);
    assert.equal(await getPdfPageCount(deleted), 3);

    const inserted = await insertBlankPage(deleted, 1, 'A4');
    assert.equal(await getPdfPageCount(inserted), 4);

    const extracted = await extractPages(pdf4, [1, 3]);
    assert.equal(await getPdfPageCount(extracted), 2);

    const splits = await splitPdfByRanges(pdf4, ['1-2', '3-4']);
    assert.equal(splits.length, 2);
    assert.equal(await getPdfPageCount(splits[0].bytes), 2);
    assert.equal(await getPdfPageCount(splits[1].bytes), 2);

    const merged = await mergePdfs([
      {name: 'part1.pdf', bytes: splits[0].bytes},
      {name: 'part2.pdf', bytes: splits[1].bytes},
    ]);
    assert.equal(merged.pageCount, 4);
    assert.equal(await getPdfPageCount(merged.bytes), 4);

    assert.equal(formatSafetyReasonLabel('before-delete-pages'), 'Before Delete Pages');
  });

  await runTest('7A.2 OrganisePagesModal & App.tsx enforce Safety Vault checkpoint + confirmation before delete', () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/OrganisePagesModal.tsx'),
      'utf8'
    );
    assert.ok(modalSrc.includes('data-organise-pages-modal="true"'));
    assert.ok(modalSrc.includes('data-delete-pages-confirm="true"'));
    assert.ok(modalSrc.includes("onSaveSafetyCheckpoint('before-delete-pages')"));
    assert.ok(modalSrc.includes('reorderPages'));
    assert.ok(modalSrc.includes('rotatePages'));
    assert.ok(modalSrc.includes('deletePages'));
    assert.ok(modalSrc.includes('insertBlankPage'));
    assert.ok(modalSrc.includes('appendTemplatePageToPdf'));
    assert.ok(modalSrc.includes('extractPages'));
    assert.ok(modalSrc.includes('splitPdfByRanges'));
    assert.ok(modalSrc.includes('mergePdfs'));

    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('<OrganisePagesModal'));
    assert.ok(appSrc.includes('data-app-delete-pages-confirm="true"'));
    assert.ok(appSrc.includes("'before-delete-pages'"));
  });

  // 7B — Note Export (4 formats)
  await runTest('7B.1 Print-ready PDF export (cover page, TOC, page numbers & vectors)', async () => {
    const nb = makeRichNotebook();
    assert.ok(notebookToExportBlocks(nb).length >= 10);

    const res = await exportNotePrintReadyPdf(nb, {
      includeCover: true,
      includeToc: true,
      includePageNumbers: true,
    });
    assert.ok(res.fileName.endsWith('.pdf'));
    assert.ok(res.bytes.length > 1500, 'Expected non-trivial PDF output');
    assert.equal(
      String.fromCharCode(res.bytes[0], res.bytes[1], res.bytes[2], res.bytes[3]),
      '%PDF'
    );
    const loaded = await PDFDocument.load(res.bytes);
    assert.equal(loaded.getPageCount(), res.pageCount);
    assert.ok(res.pageCount >= 2, 'Should include cover page + content page(s)');
  });

  await runTest('7B.2 Obsidian Markdown (.md) export (YAML frontmatter, callouts, [[wikilinks]], code, math, table)', () => {
    const nb = makeRichNotebook();
    const res = exportNoteToObsidianMarkdown(nb);
    assert.ok(res.fileName.endsWith('.md'));
    assert.ok(res.markdown.startsWith('---\n'), 'Must start with YAML frontmatter');
    assert.ok(res.markdown.includes('title: "Electrostatics Master Notes"'));
    assert.ok(res.markdown.includes('> [!info]'), 'Definition maps to Obsidian [!info]');
    assert.ok(res.markdown.includes('> [!tip]'), 'Formula maps to Obsidian [!tip]');
    assert.ok(res.markdown.includes('> [!important]'), 'Exam maps to Obsidian [!important]');
    assert.ok(res.markdown.includes('> [!warning]'), 'Mistake maps to Obsidian [!warning]');
    assert.ok(res.markdown.includes('[[Gauss Law]]'), 'Preserves [[wikilinks]]');
    assert.ok(res.markdown.includes('```python'), 'Includes fenced code block');
    assert.ok(res.markdown.includes('$$'), 'Includes LaTeX math block');
    assert.ok(res.markdown.includes('| Topic | Marks |'), 'Includes Markdown table');
    assert.ok(res.markdown.includes('- [x] Solve NCERT Exemplar Q1-Q10'));
  });

  await runTest('7B.3 Word Document (.docx) export via bundled docx library', async () => {
    const nb = makeRichNotebook();
    const res = await exportNoteToDocx(nb);
    assert.ok(res.fileName.endsWith('.docx'));
    assert.ok(res.bytes.length > 2000);
    assert.equal(res.bytes[0], 0x50); // 'P'
    assert.equal(res.bytes[1], 0x4b); // 'K'

    const zip = await JSZip.loadAsync(res.bytes);
    const docXml = await zip.file('word/document.xml')?.async('string');
    assert.ok(docXml, 'DOCX must contain word/document.xml');
    assert.ok(docXml.includes('Electrostatics Master Notes'));
    assert.ok(docXml.includes('Coulomb Law'));
    assert.ok(docXml.includes('12'), 'Evaluated table formula value must appear in DOCX');

    const footerFiles = Object.keys(zip.files).filter((k) =>
      /^word\/footer\d*\.xml$/.test(k)
    );
    assert.ok(footerFiles.length >= 1, 'DOCX must include a page-number footer');
  });

  await runTest('7B.4 Study Pack (.folio) export directly from a Study Note + StudyNotesPanel UI wiring', async () => {
    const nb = makeRichNotebook();
    const res = await exportNoteToFolioPack(nb, {numPages: 6});
    assert.ok(res.fileName.endsWith('.folio'));
    assert.ok(res.bytes.length > 200);

    const inspected = await inspectStudyPackFolio(res.bytes);
    assert.equal(inspected.valid, true);
    if (inspected.valid) {
      assert.equal(inspected.manifest.packTitle, nb.title);
      assert.equal(inspected.payload.studyNotebooks.length, 1);
      assert.equal(inspected.payload.studyNotebooks[0].id, nb.id);
    }

    const panelSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/StudyNotesPanel.tsx'),
      'utf8'
    );
    assert.ok(panelSrc.includes('data-export-print-pdf="true"'));
    assert.ok(panelSrc.includes('data-export-obsidian-md="true"'));
    assert.ok(panelSrc.includes('data-export-word-docx="true"'));
    assert.ok(panelSrc.includes('data-export-folio-pack="true"'));
  });

  // 7C — Tool Finder (Ctrl+K) single central registry + ? Shortcuts sheet
  await runTest('7C.1 Central TOOL_FINDER_REGISTRY covers Runs 1-7 with zero duplicates & 100% App.tsx wiring', () => {
    const ids = TOOL_FINDER_REGISTRY.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length, 'Registry must not contain duplicate IDs');

    const requiredRun1To7Ids = [
      'tool-safety-vault',
      'tool-folders',
      'tool-pdf-to-pptx',
      'tool-insert-image',
      'tool-insert-table',
      'tool-insert-chart',
      'tool-insert-extras',
      'tool-doc-stats',
      'tool-hide-ink',
      'tool-lock-copy',
      'tool-ruler-gridlines',
      'tool-note-blocks',
      'tool-diagram-studio',
      'tool-infinite-canvas',
      'tool-highlights-to-note',
      'tool-quick-capture',
      'tool-split-pdf-note',
      'tool-lasso-ocr',
      'tool-register-designer',
      'tool-revision-slides',
      'tool-due-today',
      'tool-organise-modal',
      'tool-export-note-formats',
      'tool-keyboard-shortcuts',
    ];
    for (const id of requiredRun1To7Ids) {
      assert.ok(ids.includes(id), `Missing Run 1-7 tool in registry: ${id}`);
    }

    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    for (const id of ids) {
      assert.ok(
        appSrc.includes(`case '${id}':`),
        `Every registered tool must be handled in App.tsx ToolFinderModal switch: missing ${id}`
      );
    }
  });

  await runTest('7C.2 Tool Finder supports English, Hindi/Hinglish & typo-tolerant fuzzy queries', () => {
    const hinglishCases: [string, string][] = [
      ['suraksha', 'tool-safety-vault'],
      ['sarani', 'tool-insert-table'],
      ['mohar', 'tool-register-designer'],
      ['aaj ka revision', 'tool-due-today'],
      ['kunji', 'tool-keyboard-shortcuts'],
      ['vyavastha', 'tool-organise-modal'],
      ['obsidian', 'tool-export-note-formats'],
    ];
    for (const [q, expectedId] of hinglishCases) {
      const results = searchTools(q, true);
      assert.ok(
        results.slice(0, 5).some((r) => r.tool.id === expectedId),
        `Query "${q}" should match "${expectedId}" in top 5 (got ${results.slice(0, 5).map((r) => r.tool.id).join(', ')})`
      );
    }

    const typoCases: [string, string][] = [
      ['highlter', 'tool-highlight'],
      ['reigster', 'tool-register-designer'],
      ['obsidan', 'tool-export-note-formats'],
      ['shrotcuts', 'tool-keyboard-shortcuts'],
    ];
    for (const [q, expectedId] of typoCases) {
      const results = searchTools(q, true);
      assert.ok(
        results.slice(0, 5).some((r) => r.tool.id === expectedId),
        `Typo query "${q}" should match "${expectedId}"`
      );
    }
  });

  await runTest('7C.3 Keyboard Shortcuts Sheet (?) component & global ? shortcut wiring', () => {
    const sheetSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/KeyboardShortcutsModal.tsx'),
      'utf8'
    );
    assert.ok(sheetSrc.includes('data-shortcuts-modal="true"'));
    assert.ok(sheetSrc.includes("'Ctrl', 'K'"));
    assert.ok(sheetSrc.includes("'Alt', 'N'"));
    assert.ok(sheetSrc.includes("'?'"));

    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('<KeyboardShortcutsModal'));
    assert.ok(appSrc.includes("e.key === '?'"));
  });

  await runTest('Static audit: zero external URLs, zero border-l-4, zero alert/confirm/open/dangerouslySetInnerHTML in Run 7 files', () => {
    const run7Files = [
      'src/engines/noteExportEngine.ts',
      'src/components/OrganisePagesModal.tsx',
      'src/components/KeyboardShortcutsModal.tsx',
      'src/engines/toolFinderEngine.ts',
    ];
    for (const rel of run7Files) {
      const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.ok(!/https?:\/\//i.test(text), `Found literal URL in ${rel}`);
      assert.ok(!text.includes('border-l-4'), `Found border-l-4 in ${rel}`);
      assert.ok(
        !text.includes('dangerouslySetInnerHTML'),
        `Found dangerouslySetInnerHTML in ${rel}`
      );
      assert.ok(
        !/window\.(alert|confirm|open)\s*\(/.test(text),
        `Found forbidden window.alert/confirm/open in ${rel}`
      );
    }
  });

  console.log(`\nRun 7 verification complete: ${passed} passed, 0 failed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
