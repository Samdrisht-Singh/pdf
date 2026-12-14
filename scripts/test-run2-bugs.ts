/**
 * Run 2 Bug Reproduction & Verification Suite (Master Prompt v2)
 * Written FIRST before fixes to reproduce:
 *   2A: Structured table paste (HTML <table>, TSV, Markdown pipe) & crisp vector PDF baking
 *   2B: Live push-down reflow (Notebook normal flow + Original View experimental push-down,
 *       pull-back on shrink, Working Copy persistence, PDF export shift, and 100-page perf check)
 */
import assert from 'node:assert/strict';
import {createSamplePdf} from '../src/engines/pdfEngine';
import {extractStructuredPdfPages} from '../src/engines/officeConvertEngine';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import {exportNotebookViewToPdf} from '../src/engines/notebookExportEngine';
import {
  __resetInMemoryWorkingCopiesForTests,
  resolveWorkingCopyForPdf,
  saveWorkingCopyPatch,
} from '../src/engines/workingCopyDb';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
} from '../src/utils/notebookTheme';

async function run() {
  console.log('=== Run 2 Bug Reproduction & Regression Suite (2A / 2B) ===');
  let failures = 0;

  // ------------------------------------------------------------------
  // 2A: Structured table paste (HTML, TSV, Markdown) & vector PDF export
  // ------------------------------------------------------------------
  try {
    // Dynamically import the new tablePasteEngine (fails before implementation!)
    const mod = await import('../src/engines/tablePasteEngine').catch(() => null);
    assert.ok(mod, 'Missing src/engines/tablePasteEngine.ts (2A not implemented yet)');

    const htmlSample = `
      <table>
        <thead>
          <tr><th>Mode of Inheritance</th><th>Public</th><th>Protected</th><th>Private</th></tr>
        </thead>
        <tbody>
          <tr><td>Public</td><td>Public</td><td>Protected</td><td>Not Accessible</td></tr>
          <tr><td>Protected</td><td>Protected</td><td>Protected</td><td>Not Accessible</td></tr>
        </tbody>
      </table>
    `;
    const htmlParsed = mod.detectAndParsePastedTable({html: htmlSample, text: 'Mode of InheritancePublicProtectedPrivate'});
    assert.ok(htmlParsed, 'Should detect HTML <table>');
    assert.equal(htmlParsed.source, 'html');
    assert.equal(htmlParsed.table.rows.length, 3);
    assert.equal(htmlParsed.table.rows[0].length, 4);
    assert.equal(htmlParsed.table.rows[0][0].text, 'Mode of Inheritance');
    assert.equal(htmlParsed.table.rows[0][1].text, 'Public');
    assert.equal(htmlParsed.table.hasHeaderRow, true);
    assert.ok(
      !htmlParsed.table.rows[0][0].text.includes('inheritancePublic'),
      'Cells must never mash together'
    );

    const tsvSample = 'Topic\tFormula\tUnit\nForce\tF = m * a\tNewton\nWork\tW = F * d\tJoule';
    const tsvParsed = mod.detectAndParsePastedTable({text: tsvSample});
    assert.ok(tsvParsed, 'Should detect TSV table');
    assert.equal(tsvParsed.source, 'tsv');
    assert.equal(tsvParsed.table.rows.length, 3);
    assert.equal(tsvParsed.table.rows[1][1].text, 'F = m * a');

    const mdSample = [
      '| Property | Stack | Heap |',
      '| :--- | :---: | ---: |',
      '| Allocation | Automatic | Manual |',
      '| Speed | Fast | Slower |',
    ].join('\n');
    const mdParsed = mod.detectAndParsePastedTable({text: mdSample});
    assert.ok(mdParsed, 'Should detect Markdown pipe table');
    assert.equal(mdParsed.source, 'markdown');
    assert.equal(mdParsed.table.hasHeaderRow, true);
    assert.equal(mdParsed.table.rows.length, 3);
    assert.equal(mdParsed.table.rows[0][1].align, 'center');
    assert.equal(mdParsed.table.rows[0][2].align, 'right');

    // Bake table into Edited PDF & verify every cell is crisp selectable text in PDF
    const samplePdf = await createSamplePdf();
    const bakedEdited = await bakeAnnotationsToPdf(samplePdf, [
      {
        id: 'tbl-ann-1',
        pageNumber: 1,
        tool: 'table',
        x: 0.08,
        y: 0.25,
        w: 0.84,
        h: 0.22,
        color: '#141B29',
        strokeWidth: 1,
        tableData: htmlParsed.table,
        createdAt: Date.now(),
      },
    ]);
    const extractedEdited = await extractStructuredPdfPages(bakedEdited);
    assert.ok(
      extractedEdited[0].plainText.includes('Mode of Inheritance') &&
        extractedEdited[0].plainText.includes('Not Accessible'),
      'Edited PDF export must bake structured table cell text cleanly'
    );

    // Bake table into Notebook PDF export
    const bakedNotebook = await exportNotebookViewToPdf({
      docName: 'OOP-Notes.pdf',
      pages: [
        {
          pageNumber: 1,
          pageWidth: 595,
          pageHeight: 842,
          reflowable: true,
          blocks: [
            {
              id: 'b1',
              kind: 'paragraph',
              text: 'Inheritance summary below:',
              yTop: 120,
              lang: 'en',
            },
          ],
          hiddenChrome: [],
          spans: [],
          flattenedText: 'Inheritance summary below:',
          imageCount: 0,
          charCount: 26,
        },
      ],
      theme: DEFAULT_NOTEBOOK_THEME,
      docState: {
        ...EMPTY_NOTEBOOK_DOC_STATE,
        notebookTables: {
          '1::b1': [htmlParsed.table],
        },
      },
    });
    const extractedNotebook = await extractStructuredPdfPages(bakedNotebook);
    assert.ok(
      extractedNotebook[0].plainText.includes('Mode of Inheritance') &&
        extractedNotebook[0].plainText.includes('Protected'),
      'Notebook PDF export must bake vector tables cleanly'
    );

    console.log('PASS [2A]: HTML/TSV/Markdown table paste & vector PDF baking (Edited + Notebook)');
  } catch (err) {
    failures++;
    console.error('FAIL [2A]:', err instanceof Error ? err.message : err);
  }

  // ------------------------------------------------------------------
  // 2B: Live push-down reflow (Original View geometry, persistence, export & 100p perf)
  // ------------------------------------------------------------------
  try {
    const reflowMod = await import('../src/engines/pageReflowShiftEngine').catch(() => null);
    assert.ok(reflowMod, 'Missing src/engines/pageReflowShiftEngine.ts (2B not implemented yet)');

    // 1. Expand block at y=0.20, origH=0.04 -> live measured height grows to 0.14 (delta = +0.10)
    const shiftsExpanded = reflowMod.computeActivePageShifts(
      [
        {
          id: 'te-1',
          pageNumber: 1,
          tool: 'textEdit',
          x: 0.1,
          y: 0.2,
          w: 0.7,
          h: 0.04,
          color: '#141B29',
          coverBgColor: '#FFFDF8',
          strokeWidth: 1,
          text: 'Line 1\nLine 2\nLine 3\nLine 4',
          createdAt: Date.now(),
        },
      ],
      {'te-1': 140}, // 140px on a 1000px base page = 0.14 norm height
      1000
    );
    assert.equal(shiftsExpanded.length, 1);
    const delta = shiftsExpanded[0].deltaYNorm;
    assert.ok(Math.abs(delta - 0.1) < 0.005, `Expected deltaYNorm ≈ 0.10, got ${delta}`);

    // Annotation above anchorY (y=0.10) stays put; annotation below (y=0.50) shifts by +0.10!
    assert.equal(reflowMod.getCumulativeShiftAtY(shiftsExpanded, 0.1), 0);
    assert.ok(Math.abs(reflowMod.getCumulativeShiftAtY(shiftsExpanded, 0.5) - 0.1) < 0.005);

    // 2. Pull back when text shrinks back down to original height (40px)
    const shiftsShrunk = reflowMod.computeActivePageShifts(
      [
        {
          id: 'te-1',
          pageNumber: 1,
          tool: 'textEdit',
          x: 0.1,
          y: 0.2,
          w: 0.7,
          h: 0.04,
          color: '#141B29',
          coverBgColor: '#FFFDF8',
          strokeWidth: 1,
          text: 'Line 1',
          createdAt: Date.now(),
        },
      ],
      {'te-1': 40},
      1000
    );
    assert.equal(shiftsShrunk.length, 0, 'Shrinking text back to original height must pull shift back to 0');

    // 3. Working Copy persistence of pageReflowShifts
    __resetInMemoryWorkingCopiesForTests();
    const pdfBytes = await createSamplePdf();
    const resolved = await resolveWorkingCopyForPdf(pdfBytes, 'Reflow-Test.pdf');
    const saved = await saveWorkingCopyPatch(resolved.activeCopy.id, {
      pageReflowShifts: {1: shiftsExpanded},
    });
    assert.ok(saved?.pageReflowShifts?.[1]?.length === 1, 'Working Copy must persist pageReflowShifts');

    // 4. Edited PDF export extends page height & shifts below-anchor content with zero overlap
    const exportedShifted = await bakeAnnotationsToPdf(
      pdfBytes,
      [
        {
          id: 'te-1',
          pageNumber: 1,
          tool: 'textEdit',
          x: 0.1,
          y: 0.2,
          w: 0.7,
          h: 0.04,
          color: '#141B29',
          coverBgColor: '#FFFFFF',
          strokeWidth: 1,
          text: 'Expanded multi-line paragraph\nLine two\nLine three\nLine four',
          createdAt: Date.now(),
        },
        {
          id: 'hl-below',
          pageNumber: 1,
          tool: 'highlight',
          x: 0.1,
          y: 0.6,
          w: 0.5,
          h: 0.03,
          color: '#FEF08A',
          strokeWidth: 1,
          selectedText: 'Below highlight',
          createdAt: Date.now(),
        },
      ],
      {pageReflowShifts: {1: shiftsExpanded}}
    );
    const origPages = await extractStructuredPdfPages(pdfBytes);
    const shiftedPages = await extractStructuredPdfPages(exportedShifted);
    assert.ok(
      shiftedPages[0].height > origPages[0].height + 50,
      `Exported shifted PDF page height (${shiftedPages[0].height}) must exceed original (${origPages[0].height})`
    );

    // 5. 100-page performance check (must stay strictly under 16ms per edit frame)
    const hundredPageAnns = Array.from({length: 100}, (_, idx) => ({
      id: `ann-p-${idx + 1}`,
      pageNumber: idx + 1,
      tool: 'textEdit' as const,
      x: 0.1,
      y: 0.25,
      w: 0.7,
      h: 0.04,
      color: '#141B29',
      strokeWidth: 1,
      text: `Page ${idx + 1} text`,
      createdAt: Date.now(),
    }));
    const t0 = performance.now();
    for (let iter = 0; iter < 100; iter++) {
      // Strictly filter/compute for current page only (page 50)
      const currentPageOnly = hundredPageAnns.filter((a) => a.pageNumber === 50);
      reflowMod.computeActivePageShifts(currentPageOnly, {'ann-p-50': 130 + (iter % 20)}, 1000);
    }
    const elapsedMs = performance.now() - t0;
    assert.ok(
      elapsedMs < 50,
      `100 keystroke frames on 100-page doc took ${elapsedMs.toFixed(2)}ms (expected < 50ms total, <0.5ms/frame)`
    );

    console.log(
      `PASS [2B]: Push-down reflow math, shrink pull-back, Working Copy persistence, PDF export extension & 100-page perf (${elapsedMs.toFixed(2)}ms / 100 frames)`
    );
  } catch (err) {
    failures++;
    console.error('FAIL [2B]:', err instanceof Error ? err.message : err);
  }

  // ------------------------------------------------------------------
  // 2C: UI & Wiring Regression Checks (Notebook normal flow, Settings default OFF, Export wiring)
  // ------------------------------------------------------------------
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const nbSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/NotebookReflowPage.tsx'),
      'utf8'
    );
    assert.ok(
      nbSrc.includes('data-notebook-flow-table="true"'),
      'NotebookReflowPage must render pasted tables in normal document flow'
    );
    assert.ok(
      nbSrc.includes('detectAndParsePastedTable') && nbSrc.includes('onPaste='),
      'NotebookReflowPage must intercept structured table paste'
    );

    const drawerSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/FilesDrawer.tsx'),
      'utf8'
    );
    assert.ok(
      drawerSrc.includes('Experimental: push content down while editing'),
      'Settings must expose the Experimental: push content down while editing toggle'
    );
    assert.ok(
      drawerSrc.includes('preferences.experimentalOriginalPushDown'),
      'Settings toggle must bind to preferences.experimentalOriginalPushDown (default OFF)'
    );

    const appSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/App.tsx'),
      'utf8'
    );
    assert.ok(
      appSrc.includes('pageReflowShifts: activeTab.pageReflowShifts') &&
        appSrc.includes('pageReflowShifts: tab.pageReflowShifts'),
      'App.tsx must persist pageReflowShifts in Working Copy and pass them into bakeAnnotationsToPdf'
    );
    assert.ok(
      appSrc.includes('experimentalOriginalPushDown={Boolean('),
      'App.tsx must default experimentalOriginalPushDown to false when unset'
    );

    console.log(
      'PASS [2C]: Notebook normal-flow tables, Settings OFF-by-default toggle & App export/Working Copy wiring'
    );
  } catch (err) {
    failures++;
    console.error('FAIL [2C]:', err instanceof Error ? err.message : err);
  }

  if (failures > 0) {
    console.error(`\nReproduced ${failures} failing Run 2 test group(s).`);
    process.exit(1);
  }
  console.log('\nAll Run 2 tests (2A, 2B, 2C) passed!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
