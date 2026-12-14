/**
 * Automated verification suite for FolioForge v2 — Run 3: Insert & Format Studio.
 * Covers:
 *   3A: Image format, crop aspect math, frame presets, aspect-locked resize, PDF baking, no remove-bg
 *   3B: 10×10 table grid creation, spreadsheet formulas (SUM, AVERAGE, MIN, MAX, COUNT, IF, ROUND, SQRT, ABS, POWER, + - * /),
 *       cycle & div/0 guards, 6 number formats, AutoSum, Sort A->Z/Z->A, Filter, Merge/Unmerge, formula-baked PDF
 *   3C: All 7 offline SVG chart types, chartFromTable, vector chart PDF baking (Edited + Notebook),
 *       24 local icons, 10 equation templates & LaTeX-lite formatter, symbols, hyperlinks & shapes PDF baking
 *   3D: Home text styles (5 paragraph styles, Change Case 5 modes, Bullets, Numbering, Clear Formatting),
 *       Word Count & Document Stats, Hide Ink, Lock Copy, Ruler, Gridlines, Sync Split Scroll,
 *       no window.alert/confirm/open, no separate Track Changes panel.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';

import {
  DEFAULT_IMAGE_FORMAT,
  applyFramePreset,
  buildImageCssFilter,
  computeAspectCropRect,
  computeAspectLockedDimensions,
  getImageFrameStyles,
} from '../src/engines/imageFormatEngine';
import {
  computeAutoSumFormula,
  createEmptyTable,
  evaluateTableCell,
  formatTableNumber,
  getFilteredTableRowIndices,
  mergeTableCells,
  sortTableByColumn,
  unmergeTableCell,
} from '../src/engines/tableFormulaEngine';
import {
  CHART_PALETTES,
  chartFromTable,
  createDefaultChart,
  renderChartToSvg,
} from '../src/engines/chartEngine';
import {
  EQUATION_TEMPLATES,
  LOCAL_ICON_CATALOG,
  SYMBOL_CATALOG,
  computeDocumentStats,
  formatEquationExpression,
  getClearedTextFormat,
  getParagraphStylePreset,
  renderLocalIconToSvgDataUrl,
  toggleBulletList,
  toggleNumberedList,
  transformTextCase,
} from '../src/engines/insertExtrasEngine';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import {exportNotebookViewToPdf} from '../src/engines/notebookExportEngine';
import {DEFAULT_NOTEBOOK_THEME} from '../src/utils/notebookTheme';
import type {ChartType, PdfAnnotation, StructuredTableData} from '../src/types/document';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

// 1x1 transparent PNG data URL for headless PDF image baking tests
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function createSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const p = doc.addPage([595, 842]);
  p.drawText('FolioForge Run 3 Test Page', {x: 50, y: 780, size: 16});
  return doc.save();
}

async function runTests() {
  let passed = 0;
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`  PASS: ${name}`);
  };

  console.log('Running Run 3: Insert & Format Studio verification...');

  // ---------------------------------------------------------------------------
  // 3A. Images — Insert & Format
  // ---------------------------------------------------------------------------
  await check('3A.1 Image CSS filters, frame presets, aspect lock & crop math', () => {
    const css = buildImageCssFilter({
      brightness: 20,
      contrast: 15,
      sharpness: 35,
      grayscale: 50,
      sepia: 25,
      tint: 40,
      saturation: 10,
      blur: 2,
    });
    assert.ok(css.includes('brightness(1.20)'), 'brightness missing');
    assert.ok(css.includes('contrast('), 'contrast missing');
    assert.ok(css.includes('grayscale(50%)'), 'grayscale missing');
    assert.ok(css.includes('sepia('), 'sepia missing');
    assert.ok(css.includes('blur(2.0px)'), 'blur missing');

    const polaroid = getImageFrameStyles(applyFramePreset(DEFAULT_IMAGE_FORMAT, 'polaroid'));
    assert.equal(polaroid.backgroundColor, '#FFFFFF');
    assert.ok(polaroid.padding.includes('26px'));

    const circle = getImageFrameStyles(applyFramePreset(DEFAULT_IMAGE_FORMAT, 'circle-crop'));
    assert.equal(circle.borderRadius, '9999px');

    const locked = computeAspectLockedDimensions(0.4, 0.2, 'w', 0.6, true);
    assert.ok(Math.abs(locked.w - 0.6) < 0.001);
    assert.ok(Math.abs(locked.h - 0.3) < 0.001);

    const unlocked = computeAspectLockedDimensions(0.4, 0.2, 'w', 0.6, false);
    assert.equal(unlocked.h, 0.2);

    const crop1x1 = computeAspectCropRect(1600, 900, '1:1');
    assert.ok(Math.abs(crop1x1.w - 900 / 1600) < 0.001);
    assert.equal(crop1x1.h, 1);

    const crop16x9 = computeAspectCropRect(800, 800, '16:9');
    assert.equal(crop16x9.w, 1);
    assert.ok(Math.abs(crop16x9.h - 9 / 16) < 0.001);
  });

  await check('3A.2 PictureFormatPanel covers Adjust/Frame/Layout/Crop and omits remove-bg', () => {
    const src = readSrc('src/components/PictureFormatPanel.tsx');
    assert.ok(src.includes('FloatingPanel'), 'PictureFormatPanel must be movable FloatingPanel');
    assert.ok(src.includes('Brightness') && src.includes('Sharpness'), 'Adjust sliders missing');
    assert.ok(src.includes('Polaroid') && src.includes('Circle'), 'Frame presets missing');
    assert.ok(src.includes('In front of text') && src.includes('Behind text') && src.includes('In line with text'), 'Wrap modes missing');
    assert.ok(src.includes('Compress'), 'Compress picture missing');
    assert.ok(!/remove.?background/i.test(src), 'Remove background must be omitted in Run 3');
  });

  // ---------------------------------------------------------------------------
  // 3B. Tables — Full Studio & Formulas
  // ---------------------------------------------------------------------------
  await check('3B.1 Create 10×10 table via grid helper & evaluate all 10 spreadsheet formulas', () => {
    const big = createEmptyTable(10, 10, true);
    assert.equal(big.rows.length, 10);
    assert.equal(big.rows[0].length, 10);

    const tbl: StructuredTableData = {
      id: 'tbl-formula-test',
      hasHeaderRow: true,
      rows: [
        [{text: 'Item', bold: true}, {text: 'Qty', bold: true}, {text: 'Price', bold: true}, {text: 'Total', bold: true}],
        [{text: 'Pen'}, {text: '4'}, {text: '25'}, {text: '=B2*C2'}],
        [{text: 'Notebook'}, {text: '3'}, {text: '60'}, {text: '=B3*C3'}],
        [{text: 'Calc'}, {text: '2'}, {text: '150'}, {text: '=B4*C4'}],
        [{text: 'Summary'}, {text: '=SUM(B2:B4)'}, {text: '=AVERAGE(C2:C4)'}, {text: '=SUM(D2:D4)', numberFormat: 'currency-inr'}],
        [{text: 'Stats'}, {text: '=MIN(B2:B4)'}, {text: '=MAX(C2:C4)'}, {text: '=COUNT(D2:D4)'}],
        [{text: 'Logic'}, {text: '=IF(D5>500, 1, 0)'}, {text: '=ROUND(SQRT(20), 2)'}, {text: '=ABS(-12) + POWER(2, 3)'}],
        [{text: 'Errors'}, {text: '=10/0'}, {text: '=C8'}, {text: '=B8+1'}],
      ],
    };

    assert.equal(evaluateTableCell(tbl, 1, 3).numericValue, 100);
    assert.equal(evaluateTableCell(tbl, 2, 3).numericValue, 180);
    assert.equal(evaluateTableCell(tbl, 3, 3).numericValue, 300);
    assert.equal(evaluateTableCell(tbl, 4, 1).numericValue, 9);
    assert.ok(Math.abs((evaluateTableCell(tbl, 4, 2).numericValue ?? 0) - 78.333333) < 0.01);
    const totalEval = evaluateTableCell(tbl, 4, 3);
    assert.equal(totalEval.numericValue, 580);
    assert.ok(totalEval.displayValue.startsWith('₹580'), `Expected ₹580 format, got ${totalEval.displayValue}`);
    assert.equal(evaluateTableCell(tbl, 5, 1).numericValue, 2);
    assert.equal(evaluateTableCell(tbl, 5, 2).numericValue, 150);
    assert.equal(evaluateTableCell(tbl, 5, 3).numericValue, 3);
    assert.equal(evaluateTableCell(tbl, 6, 1).numericValue, 1);
    assert.equal(evaluateTableCell(tbl, 6, 2).numericValue, 4.47);
    assert.equal(evaluateTableCell(tbl, 6, 3).numericValue, 20);
    assert.equal(evaluateTableCell(tbl, 7, 1).error, '#DIV/0!');
    assert.equal(evaluateTableCell(tbl, 7, 2).error, '#CYCLE!');

    // Number formats
    assert.ok(formatTableNumber(1234.5, 'currency-inr').includes('₹'));
    assert.ok(formatTableNumber(1234.5, 'currency-usd').includes('$1,234.50'));
    assert.equal(formatTableNumber(0.256, 'percent'), '25.6%');
    assert.equal(formatTableNumber(1234567, 'comma'), '1,234,567');
    assert.equal(formatTableNumber(7.1, 'decimals-2'), '7.10');

    // AutoSum
    const autoFormula = computeAutoSumFormula(tbl, 4, 3);
    assert.equal(autoFormula, '=SUM(D2:D4)');
  });

  await check('3B.2 Sort A->Z / Z->A, Filter rows, and Merge/Unmerge cells', () => {
    const tbl: StructuredTableData = {
      id: 'tbl-ops',
      hasHeaderRow: true,
      rows: [
        [{text: 'Name', bold: true}, {text: 'Score', bold: true}],
        [{text: 'Zara'}, {text: '72'}],
        [{text: 'Aarav'}, {text: '95'}],
        [{text: 'Meera'}, {text: '84'}],
      ],
    };

    const sortedAsc = sortTableByColumn(tbl, 1, 'asc');
    assert.equal(sortedAsc.rows[1][0].text, 'Zara');
    assert.equal(sortedAsc.rows[3][0].text, 'Aarav');

    const sortedDesc = sortTableByColumn(tbl, 1, 'desc');
    assert.equal(sortedDesc.rows[1][0].text, 'Aarav');
    assert.equal(sortedDesc.rows[3][0].text, 'Zara');

    const filtered = getFilteredTableRowIndices({...tbl, filterCol: 0, filterQuery: 'aar'});
    assert.deepEqual(filtered, [0, 2]);

    const merged = mergeTableCells(tbl, 0, 0, 0, 1);
    assert.equal(merged.rows[0][0].colSpan, 2);
    assert.equal(merged.rows[0][1].mergedInto, '0,0');

    const unmerged = unmergeTableCell(merged, 0, 0);
    assert.equal(unmerged.rows[0][0].colSpan, undefined);
    assert.equal(unmerged.rows[0][1].mergedInto, undefined);
  });

  // ---------------------------------------------------------------------------
  // 3C. Charts & Insert Extras + PDF Vector Baking
  // ---------------------------------------------------------------------------
  await check('3C.1 All 7 offline chart types render valid SVG & chartFromTable converts formulas', () => {
    const types: ChartType[] = [
      'column-clustered',
      'column-stacked',
      'line',
      'pie',
      'doughnut',
      'bar',
      'scatter',
    ];
    for (const type of types) {
      const c = createDefaultChart(type);
      const svg = renderChartToSvg(c, 480, 280);
      assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `Invalid SVG for ${type}`);
      assert.ok(svg.includes(c.title), `Title missing in SVG for ${type}`);
    }
    assert.ok(Object.keys(CHART_PALETTES).length >= 5);

    const tbl: StructuredTableData = {
      id: 't-chart',
      hasHeaderRow: true,
      rows: [
        [{text: 'Topic'}, {text: 'Marks'}],
        [{text: 'Optics'}, {text: '=40+45'}],
        [{text: 'Waves'}, {text: '78'}],
      ],
    };
    const derived = chartFromTable(tbl, 'bar');
    assert.deepEqual(derived.categories, ['Optics', 'Waves']);
    assert.deepEqual(derived.series[0].values, [85, 78]);
  });

  await check('3C.2 Local icons (24), Equations (10 templates + formatter), Symbols catalog', () => {
    assert.ok(LOCAL_ICON_CATALOG.length >= 24, 'Expected at least 24 local icons');
    const url = renderLocalIconToSvgDataUrl(LOCAL_ICON_CATALOG[0], '#2563EB', 96);
    assert.ok(url.startsWith('data:image/svg+xml;charset=utf-8,'));

    assert.ok(EQUATION_TEMPLATES.length >= 10, 'Expected at least 10 equation templates');
    const formatted = formatEquationExpression('x = (-b \\pm \\sqrt{b^2 - 4ac}) / (2a)');
    assert.ok(formatted.includes('±') && formatted.includes('√') && formatted.includes('²'));

    assert.ok(SYMBOL_CATALOG.length >= 4, 'Expected categorized symbol catalog');
    const totalSyms = SYMBOL_CATALOG.reduce((s, g) => s + g.symbols.length, 0);
    assert.ok(totalSyms >= 40, 'Expected rich offline symbol set');
  });

  await check('3C.3 Bake Run 3 objects (formatted image, formula table, vector chart, hyperlink, equation, shapes) into Edited & Notebook PDFs', async () => {
    const baseBytes = await createSamplePdfBytes();
    const chartData = createDefaultChart('column-clustered');
    const tableData: StructuredTableData = {
      id: 'bake-tbl',
      hasHeaderRow: true,
      rows: [
        [{text: 'Item', bold: true}, {text: 'Cost', bold: true}],
        [{text: 'Book'}, {text: '120'}],
        [{text: 'Total'}, {text: '=SUM(B2:B2)', numberFormat: 'currency-inr'}],
      ],
    };

    const annotations: PdfAnnotation[] = [
      {
        id: 'img-1',
        pageNumber: 1,
        tool: 'image',
        color: '#141B29',
        x: 0.1,
        y: 0.1,
        w: 0.25,
        h: 0.15,
        strokeWidth: 1,
        imageDataUrl: TINY_PNG_DATA_URL,
        imageFormat: {
          ...DEFAULT_IMAGE_FORMAT,
          borderWidth: 2,
          borderColor: '#2563EB',
          caption: 'Figure 1: Sample diagram',
        },
        createdAt: Date.now(),
      },
      {
        id: 'tbl-1',
        pageNumber: 1,
        tool: 'table',
        color: '#141B29',
        x: 0.1,
        y: 0.3,
        w: 0.6,
        h: 0.18,
        strokeWidth: 1,
        tableData,
        createdAt: Date.now(),
      },
      {
        id: 'chart-1',
        pageNumber: 1,
        tool: 'chart',
        color: '#2563EB',
        x: 0.1,
        y: 0.52,
        w: 0.55,
        h: 0.26,
        strokeWidth: 1,
        chartData,
        createdAt: Date.now(),
      },
      {
        id: 'link-1',
        pageNumber: 1,
        tool: 'hyperlink',
        color: '#1D4ED8',
        x: 0.7,
        y: 0.15,
        w: 0.22,
        h: 0.04,
        strokeWidth: 1,
        text: 'Jump to Page 1',
        linkPageNumber: 1,
        createdAt: Date.now(),
      },
      {
        id: 'eq-1',
        pageNumber: 1,
        tool: 'equation',
        color: '#141B29',
        x: 0.7,
        y: 0.22,
        w: 0.22,
        h: 0.06,
        strokeWidth: 1,
        text: 'a² + b² = c²',
        equationLatex: 'a^2 + b^2 = c^2',
        createdAt: Date.now(),
      },
      {
        id: 'arrow-1',
        pageNumber: 1,
        tool: 'arrow',
        color: '#D93025',
        x: 0.7,
        y: 0.35,
        w: 0.15,
        h: 0.05,
        strokeWidth: 2,
        createdAt: Date.now(),
      },
      {
        id: 'tri-1',
        pageNumber: 1,
        tool: 'triangle',
        color: '#16A34A',
        x: 0.7,
        y: 0.44,
        w: 0.12,
        h: 0.08,
        strokeWidth: 2,
        createdAt: Date.now(),
      },
      {
        id: 'dia-1',
        pageNumber: 1,
        tool: 'diamond',
        color: '#7C3AED',
        x: 0.7,
        y: 0.56,
        w: 0.12,
        h: 0.08,
        strokeWidth: 2,
        createdAt: Date.now(),
      },
      {
        id: 'call-1',
        pageNumber: 1,
        tool: 'callout',
        color: '#D97706',
        x: 0.7,
        y: 0.68,
        w: 0.18,
        h: 0.09,
        strokeWidth: 1.5,
        text: 'Exam tip',
        createdAt: Date.now(),
      },
      {
        id: 'strike-1',
        pageNumber: 1,
        tool: 'text',
        color: '#141B29',
        x: 0.1,
        y: 0.85,
        w: 0.3,
        h: 0.05,
        strokeWidth: 1,
        text: 'Struck out item',
        isStrikethrough: true,
        createdAt: Date.now(),
      },
    ];

    const bakedEdited = await bakeAnnotationsToPdf(baseBytes, annotations, {
      stylusStrokes: [],
    });
    assert.ok(bakedEdited.length > baseBytes.length, 'Baked Edited PDF should include Run 3 objects');
    const loadedEdited = await PDFDocument.load(bakedEdited);
    assert.equal(loadedEdited.getPageCount(), 1);

    const bakedNotebook = await exportNotebookViewToPdf({
      docName: 'Run 3 Notebook Test',
      pages: [
        {
          pageNumber: 1,
          pageWidth: 595,
          pageHeight: 842,
          reflowable: true,
          blocks: [
            {
              id: 'p1-b1',
              kind: 'paragraph',
              text: 'First paragraph for Run 3 Notebook export verification.',
              lang: 'en',
              yTop: 60,
            },
          ],
          hiddenChrome: [],
          spans: [],
          flattenedText: 'First paragraph for Run 3 Notebook export verification.',
          imageCount: 0,
          charCount: 55,
        },
      ],
      theme: DEFAULT_NOTEBOOK_THEME,
      docState: {
        marginNotes: {},
        stickyNotes: [],
        inkStrokes: [],
        collapsedHeadings: [],
        imageLayouts: {},
        cornellCues: {},
        cornellSummaries: {},
        showHiddenChrome: false,
        notebookPageCharts: {1: [chartData]},
        notebookPageImages: {
          1: [
            {
              id: 'nb-img-1',
              dataUrl: TINY_PNG_DATA_URL,
              format: {...DEFAULT_IMAGE_FORMAT, caption: 'Notebook Image'},
            },
          ],
        },
      },
    });
    assert.ok(bakedNotebook.length > 500, 'Notebook PDF export with chart & image should succeed');
    const loadedNb = await PDFDocument.load(bakedNotebook);
    assert.ok(loadedNb.getPageCount() >= 1);
  });

  // ---------------------------------------------------------------------------
  // 3D. Home Text Styles & View Tools
  // ---------------------------------------------------------------------------
  await check('3D.1 Change Case (5 modes), Bullets, Numbering, Paragraph Styles (5) & Clear Formatting', () => {
    assert.equal(transformTextCase('hello world', 'upper'), 'HELLO WORLD');
    assert.equal(transformTextCase('HELLO WORLD', 'lower'), 'hello world');
    assert.equal(transformTextCase('hello study notes', 'title'), 'Hello Study Notes');
    assert.equal(transformTextCase('hello. second line!', 'sentence'), 'Hello. Second line!');
    assert.equal(transformTextCase('AbC', 'toggle'), 'aBc');

    const bulleted = toggleBulletList('Alpha\nBeta');
    assert.equal(bulleted, '• Alpha\n• Beta');
    assert.equal(toggleBulletList(bulleted), 'Alpha\nBeta');

    const numbered = toggleNumberedList('Alpha\nBeta');
    assert.equal(numbered, '1. Alpha\n2. Beta');
    assert.equal(toggleNumberedList(numbered), 'Alpha\nBeta');

    assert.equal(getParagraphStylePreset('h1').fontSize, 22);
    assert.equal(getParagraphStylePreset('h1').isBold, true);
    assert.equal(getParagraphStylePreset('h2').fontSize, 17);
    assert.equal(getParagraphStylePreset('h3').fontSize, 14);
    assert.equal(getParagraphStylePreset('no-spacing').lineHeight, 1.05);
    assert.equal(getParagraphStylePreset('normal').fontSize, 13);

    const cleared = getClearedTextFormat('serif');
    assert.equal(cleared.isBold, false);
    assert.equal(cleared.isStrikethrough, false);
    assert.equal(cleared.isSubscript, false);
    assert.equal(cleared.isSuperscript, false);
    assert.equal(cleared.indentLevel, 0);
    assert.equal(cleared.paragraphStyle, 'normal');
  });

  await check('3D.2 Document Word Count & Statistics', () => {
    const stats = computeDocumentStats({
      pageTexts: ['One two three. Four five.\n\nSecond paragraph here!'],
      numPages: 2,
      annotations: [
        {
          id: 'a1',
          pageNumber: 1,
          tool: 'highlight',
          color: '#FEF08A',
          x: 0.1,
          y: 0.1,
          w: 0.2,
          h: 0.03,
          strokeWidth: 1,
          createdAt: 1,
        },
        {
          id: 'a2',
          pageNumber: 1,
          tool: 'chart',
          color: '#2563EB',
          x: 0.1,
          y: 0.2,
          w: 0.4,
          h: 0.25,
          strokeWidth: 1,
          chartData: createDefaultChart('pie'),
          createdAt: 2,
        },
      ],
      stylusStrokes: [],
    });
    assert.equal(stats.pages, 2);
    assert.equal(stats.words, 8);
    assert.equal(stats.sentences, 3);
    assert.equal(stats.paragraphs, 2);
    assert.equal(stats.highlights, 1);
    assert.equal(stats.charts, 1);
  });

  await check('3D.3 Static UI wiring checks (Hide Ink, Lock Copy, Ruler, Gridlines, Sync Split, no alerts, no Track Changes)', () => {
    const appSrc = readSrc('src/App.tsx');
    const readerSrc = readSrc('src/components/PdfReader.tsx');
    const splitSrc = readSrc('src/components/SplitScreenPane.tsx');
    const barSrc = readSrc('src/components/TextEditStudioBar.tsx');

    assert.ok(appSrc.includes('Word Count'), 'Word count menu item missing');
    assert.ok(appSrc.includes('Hide Ink') && appSrc.includes('Show Ink'), 'Hide Ink toggle missing');
    assert.ok(appSrc.includes('Lock Copy') && appSrc.includes('Unlock Copy'), 'Lock copy toggle missing');
    assert.ok(appSrc.includes('Copy is locked (read-only)'), 'Locked copy banner missing');
    assert.ok(appSrc.includes('Ruler') && appSrc.includes('Gridlines'), 'Ruler/Gridlines toggles missing');
    assert.ok(readerSrc.includes('data-viewport-ruler="horizontal"') && readerSrc.includes('data-viewport-gridlines="true"'), 'Ruler/Gridlines overlays missing');
    assert.ok(splitSrc.includes('syncScroll') && splitSrc.includes('Synchronous scrolling'), 'Split synchronous scrolling missing');
    assert.ok(barSrc.includes('Strikethrough') && barSrc.includes('Subscript') && barSrc.includes('Superscript'), 'Home font extras missing');
    assert.ok(barSrc.includes('Clear Formatting'), 'Clear Formatting missing');

    // No native blocking dialogs or window.open in Run 3 files
    const run3Files = [
      'src/components/PictureFormatPanel.tsx',
      'src/components/TableGridPicker.tsx',
      'src/components/ChartStudioModal.tsx',
      'src/components/InsertExtrasModal.tsx',
      'src/components/DocumentStatsModal.tsx',
      'src/engines/tableFormulaEngine.ts',
      'src/engines/chartEngine.ts',
      'src/engines/imageFormatEngine.ts',
      'src/engines/insertExtrasEngine.ts',
    ];
    for (const rel of run3Files) {
      const content = readSrc(rel);
      assert.ok(!/\bwindow\.(alert|confirm|open)\s*\(/.test(content), `Forbidden window dialog/open in ${rel}`);
      assert.ok(!/Track Changes/i.test(content), `No separate Track Changes panel should exist in ${rel}`);
    }
  });

  console.log(`\nALL RUN 3 CHECKS PASSED (${passed}/${passed})`);
}

runTests().catch((err) => {
  console.error('RUN 3 TEST FAILED:', err);
  process.exit(1);
});
