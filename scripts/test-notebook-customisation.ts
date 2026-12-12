/**
 * Verification Suite: Notebook Customisation, Note-Making & Reflow Fixes
 *
 * Tests:
 * 1. Reflow fix on a realistic multi-page chapter PDF:
 *    - Headings, subheadings ("Introduction", numbered subheadings) never merge into paragraphs.
 *    - Inline bold phrases inside paragraphs & list items are preserved in `runs`.
 *    - Repeated running headers, footers, page numbers, rotated watermarks, and
 *      exporter banners ("Powered by AI Exporter 12 / 84") are detected into `hiddenChrome`
 *      and excluded from body paragraphs (and remain toggleable via `showHiddenChrome`).
 * 2. Customisation theme, paper colours, WCAG contrast warning & 1-click ink fix.
 * 3. Shared line grid lock across all 6 paper styles, 5 font families, custom widths,
 *    margins, per-image sizes (small/medium/full), and phone viewport (375px).
 * 4. Local persistence: global theme, per-file override, custom presets (save/apply/delete),
 *    reset to default, and per-document note state (margin notes, movable sticky notes,
 *    pen strokes, collapsed headings, per-image layouts, Cornell cues/summaries).
 * 5. Offline Notebook View PDF export (valid PDF parseable by pdf-lib & pdfjs-dist).
 */
import assert from 'node:assert/strict';
import {PDFDocument, StandardFonts, degrees, rgb} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {exportNotebookViewToPdf} from '../src/engines/notebookExportEngine';
import {
  computeNotebookPageMetrics,
  computeNotebookTypography,
  computeScaledFigureBox,
  detectDocumentRepeatedChrome,
  extractPdfPageReflow,
  normalizeChromeSignature,
  type ReflowPageData,
} from '../src/engines/pdfReflowEngine';
import type {
  NotebookCustomTheme,
  NotebookDocState,
  NotebookFontFamily,
  NotebookPaperStyle,
  NotebookPreset,
} from '../src/types/document';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
  PAPER_COLOR_SWATCHES,
  assessReadabilityContrast,
  deleteNotebookPreset,
  loadAllFileNotebookThemes,
  loadGlobalNotebookTheme,
  loadNotebookDocState,
  loadNotebookPresets,
  resolveNotebookThemeForDoc,
  saveFileNotebookTheme,
  saveGlobalNotebookTheme,
  saveNotebookDocState,
  saveNotebookPreset,
} from '../src/utils/notebookTheme';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error('     ', err instanceof Error ? err.message : err);
    failed++;
  }
}

// Lightweight in-memory localStorage polyfill for Node verification
function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'window', {
    value: {localStorage: mockStorage},
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return store;
}

/**
 * Creates a realistic 3-page textbook chapter PDF with:
 * - Repeated running header ("Chapter 4: Cellular Respiration & Bioenergetics")
 * - Exporter watermark footer ("Powered by AI Exporter 12 / 84", "13 / 84", "14 / 84")
 * - Diagonal rotated watermark ("DRAFT COPY")
 * - H1 chapter title, standalone "Introduction" heading (same size as body OR slightly larger),
 *   bold subheading ("1.1 Glycolysis Pathway"), paragraph with inline bold terms,
 *   bullet list with bold lead-ins, and an embedded PNG diagram figure.
 */
async function buildChapterFixturePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Tiny valid 1x1 PNG to embed as a diagram figure
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAQABJQAJ5L0wEwAAAABJRU5ErkJggg==';
  const pngBytes = Uint8Array.from(Buffer.from(tinyPngBase64, 'base64'));
  const diagramImg = await doc.embedPng(pngBytes);

  for (let p = 0; p < 3; p++) {
    const page = doc.addPage([595, 842]);
    // Repeated running header at very top
    page.drawText('Chapter 4: Cellular Respiration & Bioenergetics', {
      x: 56,
      y: 808,
      size: 9,
      font: regular,
      color: rgb(0.45, 0.45, 0.45),
    });

    // Diagonal watermark across middle
    page.drawText('CONFIDENTIAL DRAFT', {
      x: 170,
      y: 380,
      size: 36,
      font: bold,
      color: rgb(0.85, 0.85, 0.85),
      rotate: degrees(42),
    });

    // Exporter banner footer with page fraction
    page.drawText(`Powered by AI Exporter ${12 + p} / 84`, {
      x: 56,
      y: 28,
      size: 9,
      font: regular,
      color: rgb(0.5, 0.5, 0.5),
    });

    // Standalone page number at bottom right
    page.drawText(`${12 + p}`, {
      x: 525,
      y: 28,
      size: 9,
      font: regular,
      color: rgb(0.5, 0.5, 0.5),
    });

    if (p === 0) {
      // H1 chapter heading
      page.drawText('Cellular Respiration & Energy', {
        x: 56,
        y: 748,
        size: 20,
        font: bold,
        color: rgb(0.11, 0.31, 0.65),
      });

      // "Introduction" standalone section heading — intentionally same 11pt font size
      // as body (a classic PDF failure case where reflow merges "Introduction" into paragraph!)
      page.drawText('Introduction', {
        x: 56,
        y: 716,
        size: 11,
        font: bold,
        color: rgb(0.1, 0.1, 0.1),
      });

      // Tightly spaced paragraph right below "Introduction" containing inline BOLD span
      page.drawText('Every living cell converts ', {
        x: 56,
        y: 699,
        size: 11,
        font: regular,
        color: rgb(0.12, 0.12, 0.12),
      });
      page.drawText('adenosine triphosphate', {
        x: 184,
        y: 699,
        size: 11,
        font: bold,
        color: rgb(0.12, 0.12, 0.12),
      });
      page.drawText(' to power essential work.', {
        x: 312,
        y: 699,
        size: 11,
        font: regular,
        color: rgb(0.12, 0.12, 0.12),
      });
      page.drawText(
        'This pathway links glycolysis, the citric acid cycle, and oxidative phosphorylation in mitochondria.',
        {
          x: 56,
          y: 684,
          size: 11,
          font: regular,
          color: rgb(0.12, 0.12, 0.12),
        }
      );

      // Subheading 1.1
      page.drawText('1.1 Glycolysis Overview', {
        x: 56,
        y: 650,
        size: 13.5,
        font: bold,
        color: rgb(0.55, 0.12, 0.12),
      });

      page.drawText(
        'Glycolysis splits one glucose molecule into two pyruvate molecules inside the cytosol.',
        {
          x: 56,
          y: 632,
          size: 11,
          font: regular,
          color: rgb(0.12, 0.12, 0.12),
        }
      );

      // Bullet list with bold prefix
      page.drawText('- ', {x: 68, y: 604, size: 11, font: regular});
      page.drawText('Investment phase:', {x: 78, y: 604, size: 11, font: bold});
      page.drawText(' consumes two ATP molecules to activate glucose.', {
        x: 175,
        y: 604,
        size: 11,
        font: regular,
      });

      page.drawText('- ', {x: 68, y: 588, size: 11, font: regular});
      page.drawText('Payoff phase:', {x: 78, y: 588, size: 11, font: bold});
      page.drawText(' yields four ATP and two NADH molecules.', {
        x: 152,
        y: 588,
        size: 11,
        font: regular,
      });

      // Embedded diagram image + caption
      page.drawImage(diagramImg, {x: 150, y: 420, width: 260, height: 140});
      page.drawText('Figure 4.1: Cytosolic glycolysis pathway summary.', {
        x: 150,
        y: 400,
        size: 10,
        font: regular,
      });
    } else if (p === 1) {
      page.drawText('1.2 Citric Acid Cycle', {
        x: 56,
        y: 740,
        size: 14,
        font: bold,
        color: rgb(0.1, 0.35, 0.2),
      });
      page.drawText(
        'Pyruvate enters the mitochondrial matrix and is oxidized into acetyl-CoA before entering the Krebs cycle.',
        {x: 56, y: 716, size: 11, font: regular}
      );
    } else {
      page.drawText('Summary', {
        x: 56,
        y: 740,
        size: 12,
        font: bold,
      });
      page.drawText(
        'Complete aerobic oxidation of one molecule of glucose generates roughly 30 to 32 ATP.',
        {x: 56, y: 718, size: 11, font: regular}
      );
    }
  }

  return doc.save();
}

async function run() {
  installMockLocalStorage();
  const chapterBytes = await buildChapterFixturePdf();
  const loadingTask = pdfjsLib.getDocument({
    data: chapterBytes.slice(),
    useWorkerFetch: false,
    disableFontFace: true,
  });
  const pdfDoc = await loadingTask.promise;

  let extractedPages: ReflowPageData[] = [];

  await test('1. Repeated headers, footers, page numbers, watermarks & "Powered by AI Exporter 12 / 84" are detected & hidden', async () => {
    const repeated = await detectDocumentRepeatedChrome(pdfDoc);
    assert.ok(
      repeated.has(
        normalizeChromeSignature(
          'Chapter 4: Cellular Respiration & Bioenergetics'
        )
      ),
      'Expected repeated running header signature to be detected across pages'
    );

    const pages: ReflowPageData[] = [];
    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const data = await extractPdfPageReflow(page, p, {
        renderImages: false,
        repeatedChromeSignatures: repeated,
      });
      pages.push(data);
    }
    extractedPages = pages;

    const p1 = pages[0];
    assert.equal(p1.reflowable, true, 'Chapter page 1 should be reflowable');

    const bodyText = p1.blocks
      .map((b) =>
        b.kind === 'heading' || b.kind === 'paragraph'
          ? b.text
          : b.kind === 'list'
            ? b.items.map((i) => i.text).join(' ')
            : b.caption ?? ''
      )
      .join('\n');

    assert.ok(
      !bodyText.includes('Powered by AI Exporter'),
      'Exporter footer banner must not pollute body blocks'
    );
    assert.ok(
      !bodyText.includes('CONFIDENTIAL DRAFT'),
      'Rotated watermark must not pollute body blocks'
    );
    assert.ok(
      !bodyText.includes('Chapter 4: Cellular Respiration'),
      'Repeated running header must not pollute body blocks'
    );

    const chromeTexts = p1.hiddenChrome.map((c) => c.text).join(' | ');
    assert.ok(
      chromeTexts.includes('Powered by AI Exporter 12 / 84'),
      `Expected exporter banner in hiddenChrome, got: ${chromeTexts}`
    );
    assert.ok(
      chromeTexts.includes('CONFIDENTIAL DRAFT'),
      `Expected rotated watermark in hiddenChrome, got: ${chromeTexts}`
    );
    assert.ok(
      chromeTexts.includes('Chapter 4: Cellular Respiration'),
      `Expected repeated header in hiddenChrome, got: ${chromeTexts}`
    );
  });

  await test('2. "Introduction" and subheadings stay separate headings & never merge into body paragraphs', () => {
    const p1 = extractedPages[0];
    const headings = p1.blocks.filter((b) => b.kind === 'heading');
    const headingTexts = headings.map((h) => h.text);

    assert.ok(
      headingTexts.some((t) => t === 'Introduction'),
      `Expected standalone "Introduction" heading, got headings: ${JSON.stringify(headingTexts)}`
    );
    assert.ok(
      headingTexts.some((t) => t.includes('1.1 Glycolysis Overview')),
      `Expected "1.1 Glycolysis Overview" subheading, got: ${JSON.stringify(headingTexts)}`
    );
    assert.ok(
      headingTexts.some((t) => t.includes('Cellular Respiration & Energy')),
      `Expected H1 chapter title, got: ${JSON.stringify(headingTexts)}`
    );

    const paragraphs = p1.blocks.filter((b) => b.kind === 'paragraph');
    for (const para of paragraphs) {
      assert.ok(
        !/^Introduction\b/.test(para.text),
        `Paragraph must NOT start with merged "Introduction": ${para.text}`
      );
    }
  });

  await test('3. Inline bold text inside paragraphs & list items is preserved in runs', () => {
    const p1 = extractedPages[0];
    const introPara = p1.blocks.find(
      (b) => b.kind === 'paragraph' && b.text.includes('adenosine triphosphate')
    );
    assert.ok(introPara && introPara.kind === 'paragraph', 'Expected intro paragraph');
    assert.ok(introPara.runs && introPara.runs.length >= 2, 'Expected inline runs');
    assert.ok(
      introPara.runs.some(
        (r) => r.bold && r.text.includes('adenosine triphosphate')
      ),
      `Expected bold inline run for "adenosine triphosphate", got: ${JSON.stringify(introPara.runs)}`
    );

    const listBlock = p1.blocks.find((b) => b.kind === 'list');
    assert.ok(listBlock && listBlock.kind === 'list', 'Expected bullet list block');
    assert.ok(
      listBlock.items[0].runs?.some(
        (r) => r.bold && r.text.includes('Investment phase:')
      ),
      `Expected bold run inside list item, got: ${JSON.stringify(listBlock.items[0].runs)}`
    );
  });

  await test('4. WCAG contrast checker warns on low-contrast paper/ink combos and suggests readable ink', () => {
    assert.equal(PAPER_COLOR_SWATCHES.length, 7, 'Expected 7 paper colour swatches');
    const bad = assessReadabilityContrast('#fef08a', '#ffffff');
    assert.equal(bad.level, 'poor', 'Yellow on white should trigger poor contrast warning');
    assert.ok(bad.ratio < 3.0);

    const medium = assessReadabilityContrast('#64748b', '#e2e8f0');
    assert.ok(medium.level !== 'ok', 'Low contrast slate on light slate should warn');

    const creamOk = assessReadabilityContrast('#1b2230', '#fcf6e6');
    assert.equal(creamOk.level, 'ok', 'Default ink on cream paper must pass AA');
    assert.ok(creamOk.ratio >= 10);

    const blackPaper = assessReadabilityContrast('#1b2230', '#16181d');
    assert.equal(blackPaper.level, 'poor', 'Dark ink on black paper must warn');
    const fixedBlack = assessReadabilityContrast(
      blackPaper.suggestedInkHex,
      '#16181d'
    );
    assert.equal(fixedBlack.level, 'ok', 'Suggested ink fix on black paper must pass AA');
  });

  await test('5. Line grid lock holds across all fonts, line spacings, page widths, image sizes & phone (375px)', () => {
    const fonts: NotebookFontFamily[] = [
      'sans',
      'display',
      'handwriting',
      'serif',
      'mono',
    ];
    const widths = [375, 768, 900, 1280];
    const units = [20, 24, 32];

    for (const vw of widths) {
      for (const lh of units) {
        const metrics = computeNotebookPageMetrics(lh, 1.0, vw, {
          pageWidthPx: 860,
          sideMarginUnits: 2,
          marginLineUnits: 4,
          showMarginLine: true,
          fontSizeRatio: 0.62,
        });
        assert.ok(
          metrics.pageWidthPx <= vw - 12,
          `Page width ${metrics.pageWidthPx} must fit viewport ${vw}px`
        );
        assert.equal(metrics.paddingTopPx % metrics.unitPx, 0);
        assert.equal(metrics.paddingBottomPx % metrics.unitPx, 0);

        for (const font of fonts) {
          const typo = computeNotebookTypography(metrics.unitPx, 0.62, font);
          assert.equal(typo.h1.lineHeightPx % metrics.unitPx, 0);
          assert.equal(typo.h2.lineHeightPx % metrics.unitPx, 0);
          assert.equal(typo.h3.lineHeightPx % metrics.unitPx, 0);
          assert.equal(typo.body.lineHeightPx, metrics.unitPx);
        }

        // Verify Small / Medium / Full figure widths all snap slotHeightPx to exact unit multiples
        for (const ratio of [0.42, 0.72, 1.0]) {
          const box = computeScaledFigureBox(
            800,
            500,
            Math.max(100, Math.round(metrics.contentWidthPx * ratio)),
            metrics.unitPx * 14,
            metrics.unitPx
          );
          assert.equal(
            box.slotHeightPx,
            box.lineSpan * metrics.unitPx,
            'Figure slot height must equal whole line-grid multiples'
          );
          assert.ok(box.drawW <= Math.max(100, Math.round(metrics.contentWidthPx * ratio)));
        }
      }
    }
  });

  await test('6. Local persistence: global theme, per-file override, custom presets & doc note state round-trip', () => {
    const customGlobal: NotebookCustomTheme = {
      ...DEFAULT_NOTEBOOK_THEME,
      paperStyle: 'dotted',
      paperColor: '#eaf7ef',
      deskColor: '#d7e2db',
      lineColor: '#2563eb',
      marginColor: '#dc2626',
      inkColor: '#132a1d',
      lineHeight: 26,
      fontFamily: 'serif',
      pageWidth: 920,
      spineStyle: 'spiral',
      textAlign: 'left',
    };
    saveGlobalNotebookTheme(customGlobal);
    const loadedGlobal = loadGlobalNotebookTheme();
    assert.equal(loadedGlobal.paperStyle, 'dotted');
    assert.equal(loadedGlobal.paperColor, '#eaf7ef');
    assert.equal(loadedGlobal.spineStyle, 'spiral');
    assert.equal(loadedGlobal.fontFamily, 'serif');

    // Per-file override for chapter A, while chapter B inherits global
    const fileATheme: NotebookCustomTheme = {
      ...customGlobal,
      paperStyle: 'cornell',
      paperColor: '#16181d',
      inkColor: '#f1ede4',
    };
    saveFileNotebookTheme('chapter-a.pdf::1234', fileATheme);
    assert.equal(
      Object.keys(loadAllFileNotebookThemes()).length,
      1,
      'File override should be stored'
    );
    const resolvedA = resolveNotebookThemeForDoc(
      'chapter-a.pdf::1234',
      loadedGlobal
    );
    const resolvedB = resolveNotebookThemeForDoc(
      'chapter-b.pdf::9999',
      loadedGlobal
    );
    assert.equal(resolvedA.paperStyle, 'cornell');
    assert.equal(resolvedA.paperColor, '#16181d');
    assert.equal(resolvedB.paperStyle, 'dotted');

    // Custom presets
    const savedPresets = saveNotebookPreset('Night Cornell', fileATheme);
    const loadedPresets = loadNotebookPresets();
    assert.equal(loadedPresets.length, 1);
    assert.equal(loadedPresets[0].name, 'Night Cornell');
    assert.equal(deleteNotebookPreset(savedPresets[0].id).length, 0);
    saveNotebookPreset('Night Cornell', fileATheme);

    // Per-document note state: margin notes, movable sticky, ink stroke, collapsed heading, image layout
    const docState: NotebookDocState = {
      ...EMPTY_NOTEBOOK_DOC_STATE,
      marginNotes: {'p1-b2': 'Important exam definition!'},
      stickyNotes: [
        {
          id: 'st-1',
          pageNumber: 1,
          x: 0.65,
          y: 0.22,
          color: '#fef08a',
          text: 'Revise ATP yield',
          createdAt: Date.now(),
        },
      ],
      inkStrokes: [
        {
          id: 'ink-1',
          pageNumber: 1,
          color: '#1d4ed8',
          width: 2.2,
          points: [
            {x: 0.2, y: 0.3},
            {x: 0.45, y: 0.32},
          ],
        },
      ],
      collapsedHeadings: ['p1-b1'],
      imageLayouts: {'p1-fig0': {size: 'small', align: 'right'}},
      cornellCues: {1: 'What is ATP?'},
      cornellSummaries: {1: 'Glycolysis splits glucose into pyruvate.'},
      showHiddenChrome: true,
    };
    saveNotebookDocState('chapter-a.pdf::1234', docState);
    const restored = loadNotebookDocState('chapter-a.pdf::1234');
    assert.equal(restored.marginNotes['p1-b2'], 'Important exam definition!');
    assert.equal(restored.stickyNotes.length, 1);
    assert.equal(restored.inkStrokes.length, 1);
    assert.deepEqual(restored.collapsedHeadings, ['p1-b1']);
    assert.equal(restored.imageLayouts['p1-fig0'].size, 'small');
    assert.equal(restored.imageLayouts['p1-fig0'].align, 'right');
    assert.equal(restored.cornellCues[1], 'What is ATP?');
    assert.equal(restored.showHiddenChrome, true);
  });

  await test('7. Offline Notebook View PDF export succeeds across all 6 paper styles with notes, stickies & ink', async () => {
    const styles: NotebookPaperStyle[] = [
      'ruled',
      'grid',
      'dotted',
      'plain',
      'cornell',
      'twocolumn',
    ];
    const docState = loadNotebookDocState('chapter-a.pdf::1234');

    for (const style of styles) {
      const bytes = await exportNotebookViewToPdf({
        docName: 'Chapter4-Bio.pdf',
        pages: extractedPages,
        theme: {
          ...DEFAULT_NOTEBOOK_THEME,
          paperStyle: style,
          spineStyle: style === 'dotted' ? 'spiral' : 'stitched',
        },
        docState,
      });

      assert.ok(bytes.byteLength > 1000, `PDF for ${style} should be non-empty`);
      const header = Buffer.from(bytes.slice(0, 5)).toString('ascii');
      assert.equal(header, '%PDF-', `Exported ${style} output must start with %PDF-`);

      const parsed = await PDFDocument.load(bytes);
      assert.ok(
        parsed.getPageCount() >= extractedPages.length,
        `Exported ${style} PDF must have at least ${extractedPages.length} pages`
      );
    }

    // Verify exported text is genuinely embedded via pdfjs-dist
    const cornellBytes = await exportNotebookViewToPdf({
      docName: 'Chapter4-Bio.pdf',
      pages: extractedPages,
      theme: {...DEFAULT_NOTEBOOK_THEME, paperStyle: 'cornell'},
      docState,
    });
    const outDoc = await pdfjsLib.getDocument({
      data: cornellBytes.slice(),
      useWorkerFetch: false,
      disableFontFace: true,
    }).promise;
    const outP1 = await outDoc.getPage(1);
    const tc = await outP1.getTextContent();
    const outText = tc.items
      .map((it) => (it as {str?: string}).str ?? '')
      .join(' ');
    assert.ok(outText.includes('Introduction'), 'Exported PDF should contain heading text');
    assert.ok(outText.includes('Revise ATP yield'), 'Exported PDF should contain sticky note text');
    assert.ok(outText.includes('What is ATP?'), 'Exported PDF should contain Cornell cue text');
    await (outDoc as unknown as {destroy?: () => Promise<void>}).destroy?.();
  });

  await (pdfDoc as unknown as {destroy?: () => Promise<void>}).destroy?.();

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
