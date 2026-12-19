import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  NOTEBOOK_RULE_RATIO,
  computeNotebookPageMetrics,
  computeNotebookTypography,
  extractPdfPageReflow,
  resolveHeadingDisplayColor,
  type ReflowHeadingBlock,
} from '../src/engines/pdfReflowEngine';
import {
  computeDesktopToolbarLayout,
  type ToolbarLayoutMode,
} from '../src/utils/toolbarLayout';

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

async function main() {
  // =========================================================================
  // FIX 1: HEADING BASELINES ALIGNED TO RULED LINES (20, 24, 32px + ZOOMS)
  // =========================================================================
  const grids = [20, 24, 32];
  const zooms = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5];

  await test('Fix 1: H1, H2, H3 aligned baselines match body baseline within 0.01px on 20/24/32px grids & 0.5x–2.5x zooms', () => {
    for (const grid of grids) {
      for (const zoom of zooms) {
        const metrics = computeNotebookPageMetrics(grid, zoom, 1024);
        const scaledUnit = metrics.unitPx;
        const typo = computeNotebookTypography(scaledUnit);
        const bodyBase = typo.body.alignedBaselinePx;
        const ruleY = scaledUnit * NOTEBOOK_RULE_RATIO;

        // Every heading sits on a single-line grid rhythm (lineHeightPx === scaledUnit)
        assert.equal(typo.h1.lineHeightPx, scaledUnit, `H1 lineHeight != unit at ${grid}px@${zoom}x`);
        assert.equal(typo.h2.lineHeightPx, scaledUnit, `H2 lineHeight != unit at ${grid}px@${zoom}x`);
        assert.equal(typo.h3.lineHeightPx, scaledUnit, `H3 lineHeight != unit at ${grid}px@${zoom}x`);

        // Baselines match body baseline exactly (<= 0.01px rounding tolerance)
        assert.ok(
          Math.abs(typo.h1.alignedBaselinePx - bodyBase) <= 0.01,
          `H1 baseline drift ${Math.abs(typo.h1.alignedBaselinePx - bodyBase)} at ${grid}px@${zoom}x`
        );
        assert.ok(
          Math.abs(typo.h2.alignedBaselinePx - bodyBase) <= 0.01,
          `H2 baseline drift ${Math.abs(typo.h2.alignedBaselinePx - bodyBase)} at ${grid}px@${zoom}x`
        );
        assert.ok(
          Math.abs(typo.h3.alignedBaselinePx - bodyBase) <= 0.01,
          `H3 baseline drift ${Math.abs(typo.h3.alignedBaselinePx - bodyBase)} at ${grid}px@${zoom}x`
        );

        // Baseline sits directly above the blue ruled line (0.75 * unit), never below it
        assert.ok(
          bodyBase < ruleY && ruleY - bodyBase <= scaledUnit * 0.06,
          `Baseline ${bodyBase} not seated immediately above rule ${ruleY} at ${grid}px@${zoom}x`
        );

        // Visual size hierarchy is preserved: H1 > H2 > H3 > body
        assert.ok(typo.h1.fontSizePx > typo.h2.fontSizePx);
        assert.ok(typo.h2.fontSizePx > typo.h3.fontSizePx);
        assert.ok(typo.h3.fontSizePx > typo.body.fontSizePx);
      }
    }
  });

  await test('Fix 1: Blue ruled line lands on exact integer pixels at 100% zoom for 20px (15px), 24px (18px), 32px (24px)', () => {
    assert.equal(20 * NOTEBOOK_RULE_RATIO, 15);
    assert.equal(24 * NOTEBOOK_RULE_RATIO, 18);
    assert.equal(32 * NOTEBOOK_RULE_RATIO, 24);
    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    assert.ok(
      css.includes('calc(var(--nb-unit, 24px) * 0.75)'),
      'CSS ruled/grid surface must position blue line at 0.75 * --nb-unit'
    );
  });

  // =========================================================================
  // FIX 2: RESPONSIVE TOOLBAR (768px–1920px), ZERO CLIPPING, HIGHLIGHT PINNED
  // =========================================================================
  await test('Fix 2: Reader toolbar never clips at ANY width 768–1920px (incl. 1240px) & Highlight is ALWAYS visible', () => {
    const testWidths: number[] = [];
    for (let w = 768; w <= 1920; w += 4) testWidths.push(w);
    if (!testWidths.includes(1240)) testWidths.push(1240);

    for (const width of testWidths) {
      for (const highlightActive of [false, true]) {
        for (const hasPendingAnnotations of [false, true]) {
          const layout = computeDesktopToolbarLayout(width, {
            mode: 'reader',
            activeStudio: 'home',
            highlightActive,
            hasPendingAnnotations,
            hasActiveTab: true,
          });

          assert.ok(
            layout.totalUsedWidthPx <= layout.availableWidthPx,
            `Reader toolbar clipped at ${width}px (hl=${highlightActive}, pending=${hasPendingAnnotations}): used ${layout.totalUsedWidthPx} > avail ${layout.availableWidthPx}`
          );
          assert.ok(
            layout.visibleIds.has('highlight'),
            `Highlight button MUST stay visible at ${width}px`
          );
          assert.ok(
            layout.visibleIds.has('select'),
            `Select button MUST stay visible at ${width}px`
          );
          assert.ok(
            !layout.overflowIds.includes('highlight'),
            `Highlight must never overflow into More at ${width}px`
          );
          // Every reader candidate is accounted for (33 items total: 3 pinned + 30 priority)
          assert.equal(
            layout.visibleIds.size + layout.overflowIds.length,
            33,
            `Lost/duplicated toolbar items at ${width}px`
          );
        }
      }
    }

    // Explicitly check the reported 1240px viewport
    const at1240 = computeDesktopToolbarLayout(1240, {
      mode: 'reader',
      activeStudio: 'home',
      highlightActive: false,
      hasPendingAnnotations: false,
      hasActiveTab: true,
    });
    assert.equal(at1240.showMoreButton, true, 'At 1240px, overflow items must move into More menu');
    assert.ok(at1240.overflowIds.length > 0, 'At 1240px, overflowIds must be non-empty');
    assert.ok(at1240.visibleIds.has('highlight'), 'At 1240px, Highlight must remain visible');

    // Explicitly check 1920px wide viewport (default state fits all 33 items without More menu;
    // when both highlight dots AND temporary Bake button expand simultaneously, overflow cleanly prevents clipping)
    const at1920 = computeDesktopToolbarLayout(1920, {
      mode: 'reader',
      activeStudio: 'home',
      highlightActive: false,
      hasPendingAnnotations: false,
      hasActiveTab: true,
    });
    assert.equal(at1920.showMoreButton, false, 'At 1920px default state, all buttons fit without More menu');
    assert.equal(at1920.overflowIds.length, 0);

    const at1920Expanded = computeDesktopToolbarLayout(1920, {
      mode: 'reader',
      activeStudio: 'home',
      highlightActive: true,
      hasPendingAnnotations: true,
      hasActiveTab: true,
    });
    assert.ok(at1920Expanded.totalUsedWidthPx <= at1920Expanded.availableWidthPx);
    assert.ok(at1920Expanded.visibleIds.has('signForms'));
    assert.ok(at1920Expanded.visibleIds.has('highlight'));
  });

  await test('Fix 2: Non-reader studio modes (page, convert, images, ocr, scan, protect, tools, start) never clip across 768–1920px', () => {
    const modes: ToolbarLayoutMode[] = [
      'start',
      'page',
      'convert',
      'images',
      'ocr',
      'scan',
      'protect',
      'tools',
    ];
    for (const mode of modes) {
      for (const width of [768, 900, 1024, 1150, 1240, 1366, 1440, 1600, 1920]) {
        const layout = computeDesktopToolbarLayout(width, {
          mode,
          activeStudio: mode === 'start' || mode === 'reader' ? 'home' : mode,
          highlightActive: false,
          hasPendingAnnotations: false,
          hasActiveTab: mode !== 'start',
        });
        assert.ok(
          layout.totalUsedWidthPx <= layout.availableWidthPx,
          `Studio "${mode}" clipped at ${width}px: used ${layout.totalUsedWidthPx} > avail ${layout.availableWidthPx}`
        );
      }
    }

    // Verify App.tsx no longer uses overflow-x-auto on the desktop toolbar
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    const toolbarMatch = appSrc.match(/data-desktop-toolbar="true"[\s\S]{0,6000}/);
    assert.ok(toolbarMatch, 'Desktop toolbar marker missing in App.tsx');
    assert.ok(
      !toolbarMatch[0].includes('overflow-x-auto'),
      'Desktop toolbar must not use overflow-x-auto (causes silent button clipping)'
    );
    assert.ok(
      appSrc.includes('data-toolbar-more-button="true"'),
      'Desktop toolbar must render the More button when items overflow'
    );
  });

  // =========================================================================
  // FIX 3: ORIGINAL HEADING COLORS, BOLD & AT MOST ONE BLANK LINE AROUND HEADINGS
  // =========================================================================
  await test('Fix 3: Real PDF extraction preserves original heading colors (crimson, navy, green) and bold vs non-bold', async () => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    // H1: 22pt Bold Crimson (#d93026)
    page.drawText('1. Constitutional History of India', {
      x: 60,
      y: 760,
      size: 22,
      font: fontBold,
      color: rgb(217 / 255, 48 / 255, 38 / 255),
    });

    // Body paragraph 1 (11pt Regular dark ink)
    page.drawText(
      'The constitutional framework evolved through successive reforms and debates.',
      {
        x: 60,
        y: 726,
        size: 11,
        font: fontRegular,
        color: rgb(0.1, 0.12, 0.16),
      }
    );
    page.drawText(
      'Each statute introduced new representative institutions across British India.',
      {
        x: 60,
        y: 710,
        size: 11,
        font: fontRegular,
        color: rgb(0.1, 0.12, 0.16),
      }
    );

    // H2: 14pt Bold Navy (#1f40ad)
    page.drawText('1.1 Government of India Act 1935', {
      x: 60,
      y: 676,
      size: 14,
      font: fontBold,
      color: rgb(31 / 255, 64 / 255, 173 / 255),
    });

    // Body paragraph 2
    page.drawText(
      'Provincial autonomy replaced dyarchy and established a federal court structure.',
      {
        x: 60,
        y: 650,
        size: 11,
        font: fontRegular,
        color: rgb(0.1, 0.12, 0.16),
      }
    );

    // H2 (regular, non-bold): 14pt Regular Forest Green (#298f64)
    page.drawText('1.2 Constituent Assembly Debates', {
      x: 60,
      y: 616,
      size: 14,
      font: fontRegular,
      color: rgb(41 / 255, 143 / 255, 100 / 255),
    });

    // Body paragraph 3
    page.drawText(
      'Members deliberated for nearly three years to draft fundamental rights.',
      {
        x: 60,
        y: 590,
        size: 11,
        font: fontRegular,
        color: rgb(0.1, 0.12, 0.16),
      }
    );

    // H3: 12pt Bold Plum (#7c2d8a)
    page.drawText('Key Drafting Committee Notes', {
      x: 60,
      y: 552,
      size: 12,
      font: fontBold,
      color: rgb(124 / 255, 45 / 255, 138 / 255),
    });

    // Body paragraph 4
    page.drawText(
      'The drafting committee refined every article after open public consultation.',
      {
        x: 60,
        y: 528,
        size: 11,
        font: fontRegular,
        color: rgb(0.1, 0.12, 0.16),
      }
    );

    const bytes = await pdfDoc.save();
    const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(bytes)});
    const doc = await loadingTask.promise;
    const pdfPage = await doc.getPage(1);

    const reflow = await extractPdfPageReflow(pdfPage, 1);
    await loadingTask.destroy();

    assert.equal(reflow.reflowable, true, 'Clean structured PDF should reflow cleanly');
    const headings = reflow.blocks.filter(
      (b): b is ReflowHeadingBlock => b.kind === 'heading'
    );
    assert.equal(headings.length, 4, `Expected 4 headings, got ${headings.length}`);

    const [h1, h2Bold, h2Regular, h3Bold] = headings;
    assert.equal(h1.level, 1);
    assert.equal(h1.isBold, true, 'H1 must preserve original bold=true');
    assert.equal(h1.colorHex, '#d93026', `Expected crimson #d93026, got ${h1.colorHex}`);

    assert.equal(h2Bold.level, 2);
    assert.equal(h2Bold.isBold, true, 'Bold H2 must preserve isBold=true');
    assert.equal(h2Bold.colorHex, '#1f40ad', `Expected navy #1f40ad, got ${h2Bold.colorHex}`);

    assert.equal(h2Regular.level, 2);
    assert.equal(h2Regular.isBold, false, 'Regular H2 must preserve isBold=false');
    assert.equal(
      h2Regular.colorHex,
      '#298f64',
      `Expected green #298f64, got ${h2Regular.colorHex}`
    );

    assert.equal(h3Bold.level, 3);
    assert.equal(h3Bold.isBold, true, 'Bold H3 must preserve isBold=true');
    assert.equal(
      h3Bold.colorHex,
      '#7c2d8a',
      `Expected plum #7c2d8a, got ${h3Bold.colorHex}`
    );
  });

  await test('Fix 3: resolveHeadingDisplayColor preserves vivid PDF colors on cream paper, guards near-white, and lifts dark ink in dark mode', () => {
    assert.equal(resolveHeadingDisplayColor('#d93026', false), '#d93026');
    assert.equal(resolveHeadingDisplayColor('#1f40ad', false), '#1f40ad');
    assert.equal(resolveHeadingDisplayColor('#298f64', false), '#298f64');
    // Near-white invisible on cream paper -> falls back to default notebook ink
    assert.equal(resolveHeadingDisplayColor('#f9fafb', false), undefined);
    // Dark navy on dark paper -> lifted to readable lighter blue while keeping hue
    const liftedDarkNavy = resolveHeadingDisplayColor('#1f40ad', true);
    assert.ok(liftedDarkNavy && liftedDarkNavy !== '#1f40ad');
    // Near-black on dark paper -> falls back to dark-mode paper ink
    assert.equal(resolveHeadingDisplayColor('#111827', true), undefined);
  });

  await test('Fix 3: NotebookReflowPage enforces at most 1 blank line around headings', () => {
    const nbSrc = fs.readFileSync(
      path.resolve('src/components/NotebookReflowPage.tsx'),
      'utf8'
    );
    assert.ok(
      nbSrc.includes('idx === 0 ? 0 : unit'),
      'Heading marginTopPx must be at most 1 unit (and 0 only at top so consecutive headings never stack flush)'
    );
    assert.ok(
      nbSrc.includes("block.level === 1 && nextBlock?.kind !== 'heading' ? unit : 0"),
      'Heading marginBottomPx must be at most 1 unit for H1 and 0 for H2/H3'
    );
    const headingRenderBlock = nbSrc.slice(
      nbSrc.indexOf("if (block.kind === 'heading')"),
      nbSrc.indexOf("if (block.kind === 'list')")
    );
    assert.ok(
      !headingRenderBlock.includes('unit * 2'),
      'Heading block must not use 2-unit lineHeight or 2-unit margins'
    );
  });

  // =========================================================================
  // FIX 4: RULED LINES CLEAR OF "Page 1 · Notebook Reflow" HEADER
  // =========================================================================
  await test('Fix 4: Header sits in unruled band strictly above the ruled/grid writing area', () => {
    const nbSrc = fs.readFileSync(
      path.resolve('src/components/NotebookReflowPage.tsx'),
      'utf8'
    );
    const headerIdx = nbSrc.indexOf('data-notebook-header="unruled"');
    const writingIdx = nbSrc.indexOf('data-notebook-writing-area="true"');
    assert.ok(headerIdx > 0, 'Unruled header attribute missing');
    assert.ok(writingIdx > headerIdx, 'Writing area must come strictly after the unruled header');

    // Ensure the outer sheet does NOT apply surfaceClass (ff-nb-ruled-surface / ff-nb-grid-surface) over the header
    const beforeHeader = nbSrc.slice(Math.max(0, headerIdx - 1200), headerIdx);
    assert.ok(
      !beforeHeader.includes('${surfaceClass}'),
      'Ruled/grid surfaceClass must NOT be applied to the outer container wrapping the header'
    );

    // Ensure the writing area DOES apply surfaceClass
    const writingTag = nbSrc.slice(writingIdx, writingIdx + 300);
    assert.ok(
      writingTag.includes('${surfaceClass}'),
      'Ruled/grid surfaceClass must be applied exclusively to the writing area below the header'
    );
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
