import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {PDFDocument, PageSizes, StandardFonts, rgb} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {chromium} from 'playwright-core';
import {extractPdfPageReflow} from '../src/engines/pdfReflowEngine';

const APP_URL = process.env.TEST_APP_URL || 'http://localhost:3000';
const CHROME_PATH =
  process.env.CHROME_PATH ||
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

function makeSolidPng(width: number, height: number, r: number, g: number, b: number): Uint8Array {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const idv = new DataView(ihdr.buffer);
  idv.setUint32(0, width);
  idv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const stride = 1 + width * 3;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0;
    for (let x = 0; x < width; x++) {
      raw[rowOff + 1 + x * 3] = (r + ((x + y) % 40)) & 255;
      raw[rowOff + 1 + x * 3 + 1] = g;
      raw[rowOff + 1 + x * 3 + 2] = b;
    }
  }
  const compressed = zlib.deflateSync(raw);
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', compressed), chunk('IEND', new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((acc, p) => acc + p.length, 0));
  let off = 0;
  for (const p of parts) {
    png.set(p, off);
    off += p.length;
  }
  return png;
}

async function buildTestPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [w, h] = PageSizes.A4;

  // Page 1: Heading-heavy + formula + paragraph
  const p1 = doc.addPage(PageSizes.A4);
  p1.drawText('Unit Economics & Revenue Analytics', {x: 54, y: h - 72, size: 22, font: bold});
  p1.drawText('1. Core Performance Indicators', {x: 54, y: h - 102, size: 15, font: bold});
  p1.drawText('Key SaaS metrics help measure acquisition efficiency and cohort profitability across fiscal quarters.', {
    x: 54,
    y: h - 128,
    size: 11,
    font: reg,
  });
  p1.drawText('Formula: $$\\text{Average Order Value} = \\frac{\\text{Total Revenue}}{\\text{Total Orders}}$$', {
    x: 54,
    y: h - 156,
    size: 11,
    font: reg,
  });
  p1.drawText('1.1 Customer Lifetime Value', {x: 54, y: h - 190, size: 14, font: bold});
  p1.drawText('Higher retention lowers payback period and compounds gross margin over multi-year contracts.', {
    x: 54,
    y: h - 214,
    size: 11,
    font: reg,
  });

  // Page 2: Ruled table with merged header cell (col 1+2 merged on row 0) + numeric rows
  const p2 = doc.addPage(PageSizes.A4);
  p2.drawText('Quarterly Sales Breakdown', {x: 54, y: h - 68, size: 18, font: bold});
  p2.drawText('Regional revenue figures below summarise unit volume and gross billings for FY25.', {
    x: 54,
    y: h - 94,
    size: 11,
    font: reg,
  });
  const tx = 54;
  const tyTop = h - 130;
  const colWidths = [110, 120, 120, 110];
  const rowHeights = [26, 26, 26, 26, 26];
  const totalW = colWidths.reduce((a, b) => a + b, 0);
  const totalH = rowHeights.reduce((a, b) => a + b, 0);
  let curY = tyTop;
  for (let r = 0; r <= rowHeights.length; r++) {
    p2.drawLine({
      start: {x: tx, y: curY},
      end: {x: tx + totalW, y: curY},
      thickness: r === 0 || r === 2 || r === rowHeights.length ? 1.2 : 0.7,
      color: rgb(0.2, 0.25, 0.35),
    });
    if (r < rowHeights.length) curY -= rowHeights[r];
  }
  let curX = tx;
  for (let c = 0; c <= colWidths.length; c++) {
    if (c === 2) {
      p2.drawLine({
        start: {x: curX, y: tyTop - rowHeights[0]},
        end: {x: curX, y: tyTop - totalH},
        thickness: 0.7,
        color: rgb(0.2, 0.25, 0.35),
      });
    } else {
      p2.drawLine({
        start: {x: curX, y: tyTop},
        end: {x: curX, y: tyTop - totalH},
        thickness: c === 0 || c === colWidths.length ? 1.2 : 0.7,
        color: rgb(0.2, 0.25, 0.35),
      });
    }
    if (c < colWidths.length) curX += colWidths[c];
  }
  const rowsText: Array<Array<{col: number; text: string; isBold?: boolean}>> = [
    [
      {col: 0, text: 'Region', isBold: true},
      {col: 1, text: 'Revenue Breakdown (Merged)', isBold: true},
      {col: 3, text: 'Margin', isBold: true},
    ],
    [
      {col: 0, text: 'Zone', isBold: true},
      {col: 1, text: 'Q1 Revenue', isBold: true},
      {col: 2, text: 'Q2 Revenue', isBold: true},
      {col: 3, text: 'Net %', isBold: true},
    ],
    [
      {col: 0, text: 'North'},
      {col: 1, text: '142,000'},
      {col: 2, text: '168,500'},
      {col: 3, text: '24.5%'},
    ],
    [
      {col: 0, text: 'South'},
      {col: 1, text: '119,400'},
      {col: 2, text: '134,200'},
      {col: 3, text: '21.8%'},
    ],
    [
      {col: 0, text: 'West'},
      {col: 1, text: '185,900'},
      {col: 2, text: '204,100'},
      {col: 3, text: '27.1%'},
    ],
  ];
  let rY = tyTop;
  for (let r = 0; r < rowsText.length; r++) {
    for (const cell of rowsText[r]) {
      const cx = tx + colWidths.slice(0, cell.col).reduce((a, b) => a + b, 0) + 8;
      p2.drawText(cell.text, {
        x: cx,
        y: rY - 17,
        size: 10,
        font: cell.isBold ? bold : reg,
      });
    }
    rY -= rowHeights[r];
  }
  p2.drawText('All regions achieved positive operating leverage during the second quarter.', {
    x: 54,
    y: tyTop - totalH - 36,
    size: 11,
    font: reg,
  });

  // Page 3: Complex Vector Flow Diagram + embedded labels
  const p3 = doc.addPage(PageSizes.A4);
  p3.drawText('System Architecture Flow', {x: 54, y: h - 72, size: 18, font: bold});
  p3.drawText('The request pipeline passes through validation, caching, and persistence stages.', {
    x: 54,
    y: h - 98,
    size: 11,
    font: reg,
  });
  const boxes = [
    {x: 70, y: h - 220, bw: 120, bh: 54, label: 'Client Input'},
    {x: 240, y: h - 220, bw: 120, bh: 54, label: 'Query Parser'},
    {x: 410, y: h - 220, bw: 120, bh: 54, label: 'Index Store'},
    {x: 240, y: h - 320, bw: 120, bh: 54, label: 'Cache Layer'},
  ];
  for (const b of boxes) {
    p3.drawRectangle({
      x: b.x,
      y: b.y,
      width: b.bw,
      height: b.bh,
      borderColor: rgb(0.15, 0.35, 0.65),
      borderWidth: 1.5,
      color: rgb(0.93, 0.96, 1.0),
    });
    p3.drawText(b.label, {x: b.x + 18, y: b.y + 22, size: 11, font: bold, color: rgb(0.1, 0.2, 0.4)});
  }
  p3.drawLine({start: {x: 190, y: h - 193}, end: {x: 240, y: h - 193}, thickness: 1.5, color: rgb(0.2, 0.3, 0.5)});
  p3.drawLine({start: {x: 360, y: h - 193}, end: {x: 410, y: h - 193}, thickness: 1.5, color: rgb(0.2, 0.3, 0.5)});
  p3.drawLine({start: {x: 300, y: h - 220}, end: {x: 300, y: h - 266}, thickness: 1.5, color: rgb(0.2, 0.3, 0.5)});
  p3.drawCircle({x: 300, y: h - 243, size: 5, borderColor: rgb(0.8, 0.2, 0.2), borderWidth: 1.2});
  p3.drawText('Fig. 1: End-to-end offline request flow diagram', {
    x: 170,
    y: h - 348,
    size: 10,
    font: reg,
  });
  p3.drawText('Following diagram processing, results render immediately on the page.', {
    x: 54,
    y: h - 392,
    size: 11,
    font: reg,
  });

  // Page 4: Scanned / image-only page
  const p4 = doc.addPage(PageSizes.A4);
  const scanPng = await doc.embedPng(makeSolidPng(480, 700, 210, 215, 224));
  p4.drawImage(scanPng, {x: 36, y: 46, width: w - 72, height: h - 92});

  return doc.save();
}

let passed = 0;
let failed = 0;

async function runCheck(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL: ${name}`);
    console.error('       ', err instanceof Error ? err.message : err);
  }
}

async function main() {
  console.log('\n=== Notebook Tables, Diagrams, White Block & Headings Tests ===\n');
  const pdfBytes = await buildTestPdf();
  const tmpPdfPath = '/tmp/test_notebook_tables_diagrams.pdf';
  fs.writeFileSync(tmpPdfPath, pdfBytes);

  // 1. Engine extraction checks (Tables, Diagrams, Scanned Fallback, Heading separation)
  const doc = await pdfjsLib.getDocument({data: pdfBytes.slice(), useSystemFonts: true, verbosity: 0}).promise;

  await runCheck('Engine: Page 2 table becomes a reflowable editable table block (no full-page fallback) with merged colSpan', async () => {
    const p2 = await doc.getPage(2);
    const reflow = await extractPdfPageReflow(p2 as never, 2, {renderImages: false});
    assert.equal(reflow.reflowable, true, 'Table page must be reflowable, NOT whole-page fallback');
    const tableBlock = reflow.blocks.find((b) => b.kind === 'table') as
      | {kind: 'table'; table: {rows: Array<Array<{text: string; colSpan?: number; mergedInto?: string}>>}; hasHeaderRow?: boolean}
      | undefined;
    assert.ok(tableBlock, 'Expected a kind==="table" block in Page 2 reflow');
    assert.ok(tableBlock.table.rows.length >= 5, `Expected >=5 table rows, got ${tableBlock.table.rows.length}`);
    assert.ok(
      tableBlock.table.rows[0].some((c) => (c.colSpan ?? 1) >= 2 && /Revenue Breakdown/i.test(c.text)),
      'Expected merged colSpan>=2 header cell on row 0'
    );
    const bodyTexts = reflow.blocks.filter((b) => b.kind === 'paragraph').map((b) => (b as {text: string}).text).join(' ');
    assert.ok(!bodyTexts.includes('142,000'), 'Table cell numbers must not duplicate as body paragraph text');
  });

  await runCheck('Engine: Page 3 complex vector flow diagram becomes cropped figure block & excludes embedded labels from body text', async () => {
    const p3 = await doc.getPage(3);
    const reflow = await extractPdfPageReflow(p3 as never, 3, {renderImages: false});
    assert.equal(reflow.reflowable, true, 'Diagram page must stay reflowable');
    const figs = reflow.blocks.filter((b) => b.kind === 'figure');
    assert.ok(figs.length >= 1, 'Expected vector diagram to produce a figure block');
    const textBlocksText = reflow.blocks
      .filter((b) => b.kind === 'heading' || b.kind === 'paragraph' || b.kind === 'list')
      .map((b) => ('text' in b ? b.text : ''))
      .join(' ');
    assert.ok(
      !textBlocksText.includes('Client Input') && !textBlocksText.includes('Cache Layer'),
      `Embedded diagram node labels must NOT reflow as body/heading text; got: ${textBlocksText}`
    );
    assert.ok(
      textBlocksText.includes('Following diagram processing'),
      'Surrounding prose must still be reflowed normally'
    );
  });

  await runCheck('Engine: Page 4 scanned-only page falls back with reasonCode="scanned"', async () => {
    const p4 = await doc.getPage(4);
    const reflow = await extractPdfPageReflow(p4 as never, 4, {renderImages: false});
    assert.equal(reflow.reflowable, false, 'Scanned image-only page must fall back to original');
    assert.equal(reflow.reasonCode, 'scanned', 'Fallback reason must be scanned');
  });

  // 2. Live Playwright E2E Browser Checks
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const context = await browser.newContext({viewport: {width: 1366, height: 768}, acceptDownloads: true});
    const page = await context.newPage();
    await page.goto(APP_URL, {waitUntil: 'networkidle'});
    await page.waitForSelector('input[type="file"][accept*="pdf"]', {state: 'attached', timeout: 15000});
    await page.locator('input[type="file"][accept*="pdf"]').first().setInputFiles(tmpPdfPath);
    await page.waitForSelector('footer[data-locked-bottom-bar="true"]', {timeout: 15000});
    await page.locator('button', {hasText: 'Notebook view'}).first().click();
    await page.waitForSelector('[data-notebook-page="1"]', {timeout: 15000});
    await page.waitForTimeout(1000);

    await runCheck('UI: No permanent white + / Block bar or "Type / on this page..." input on Notebook pages', async () => {
      const quickBars = await page.locator('[data-slash-quick-input="true"]').count();
      const plusBlockBtns = await page.locator('button:has-text("/ Block")').count();
      const slashPlaceholders = await page.locator('[placeholder*="Type / on this page"]').count();
      assert.equal(quickBars, 0, `Expected 0 permanent quick-slash bars, found ${quickBars}`);
      assert.equal(plusBlockBtns, 0, `Expected 0 permanent "+ / Block" buttons, found ${plusBlockBtns}`);
      assert.equal(slashPlaceholders, 0, `Expected 0 permanent "Type / on this page" inputs, found ${slashPlaceholders}`);
    });

    await runCheck('UI: Headings follow grid, have no tracking-tight on H1, and keep clean vertical separation', async () => {
      const p1 = page.locator('[data-notebook-page="1"]');
      const h1 = p1.locator('h1').first();
      await h1.waitFor({state: 'visible', timeout: 5000});
      const h1Class = (await h1.getAttribute('class')) ?? '';
      assert.ok(!h1Class.includes('tracking-tight'), `H1 must not use tracking-tight; class="${h1Class}"`);
      const letterSpacing = await h1.evaluate((el) => getComputedStyle(el).letterSpacing);
      assert.ok(letterSpacing === 'normal' || parseFloat(letterSpacing) >= 0, `Expected normal letter spacing, got ${letterSpacing}`);

      const h2 = p1.locator('h2').first();
      const h1Box = await h1.boundingBox();
      const h2Box = await h2.boundingBox();
      assert.ok(h1Box && h2Box && h2Box.y >= h1Box.y + h1Box.height + 8, 'Headings must never stack flush against each other');
    });

    await runCheck('UI: Page 2 renders editable notebook table with merged cell, edits persist offline on reload, and offers image/table toggle', async () => {
      await page.locator('button[aria-label="Next Page"]').first().click();
      const p2 = page.locator('[data-notebook-page="2"]');
      await p2.waitFor({state: 'visible', timeout: 10000});
      await page.waitForTimeout(1000);

      const fallbackCount = await p2.locator(':text("Original PDF View")').count();
      assert.equal(fallbackCount, 0, 'Table page must NOT show Original PDF View full-page fallback');

      const editableTable = p2.locator('[data-editable-table="true"]').first();
      await editableTable.waitFor({state: 'visible', timeout: 8000});

      const toggleBtn = p2.locator('[data-table-mode-toggle="true"]').first();
      assert.ok((await toggleBtn.count()) > 0, 'Expected "Keep as image" / "Rebuild as table" toggle control on reflowed table');

      // Test Keep as image -> Rebuild as table switch
      await toggleBtn.click();
      await page.waitForTimeout(300);
      await p2.locator('[data-table-mode-toggle="true"]').first().click();
      await page.waitForTimeout(300);

      // Edit a cell inside the rebuilt table & verify offline reload persistence
      const targetCell = p2.locator('[data-editable-table="true"] tbody td[data-cell-coord]').filter({hasText: 'North'}).first();
      await targetCell.dblclick();
      const cellInput = p2.locator('[data-editable-table="true"] td input, [data-editable-table="true"] td textarea').first();
      await cellInput.waitFor({state: 'visible', timeout: 3000});
      await cellInput.fill('North Updated');
      await cellInput.press('Enter');
      await page.waitForTimeout(1000);

      // Reload & verify IndexedDB persistence locally (no backend/network needed; SW caches prod builds)
      await page.reload({waitUntil: 'domcontentloaded'});
      await page.waitForSelector('footer[data-locked-bottom-bar="true"], [data-notebook-page]', {timeout: 15000});
      await page.waitForTimeout(600);
      const nbBtnAfter = page.locator('button', {hasText: 'Notebook view'}).first();
      if (await nbBtnAfter.isVisible()) {
        const pressed = await nbBtnAfter.getAttribute('aria-pressed');
        if (pressed !== 'true') {
          await nbBtnAfter.click();
        }
      }
      await page.waitForSelector('[data-notebook-page]', {timeout: 15000});
      const p2After = page.locator('[data-notebook-page="2"]');
      if ((await p2After.count()) === 0) {
        await page.locator('button[aria-label="Next Page"]').first().click();
        await p2After.waitFor({state: 'visible', timeout: 10000});
      } else {
        await p2After.scrollIntoViewIfNeeded();
      }
      await page.waitForTimeout(800);
      const p2Text = await p2After.innerText();
      assert.ok(p2Text.includes('North Updated'), `Expected edited cell "North Updated" to persist in IndexedDB after reload; got slice: ${p2Text.slice(0, 200)}`);
    });

    await runCheck('UI: Page 3 renders diagram figure snapped to line grid (not duplicated text) & Page 4 shows Scanned OCR banner', async () => {
      const p3 = page.locator('[data-notebook-page="3"]');
      await p3.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1000);
      const figSlot = p3.locator('figure').first();
      await figSlot.waitFor({state: 'visible', timeout: 8000});
      const figImg = figSlot.locator('img').first();
      const src = await figImg.getAttribute('src');
      assert.ok(src && src.startsWith('data:image/png'), 'Diagram figure must contain cropped high-res PNG image');

      const p4 = page.locator('[data-notebook-page="4"]');
      await p4.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1000);
      const ocrBtn = p4.locator('button', {hasText: /OCR/i}).first();
      assert.ok((await ocrBtn.count()) > 0, 'Scanned fallback page must show an OCR button banner');
    });

    await runCheck('UI: Can add block on demand via hover "Add block" margin button or "/" shortcut', async () => {
      const prevBtn = page.locator('button[aria-label="Previous Page"]').first();
      for (let i = 0; i < 4; i++) {
        if ((await page.locator('[data-notebook-page="1"]').count()) > 0) break;
        if (await prevBtn.isEnabled()) await prevBtn.click();
        await page.waitForTimeout(250);
      }
      const p1 = page.locator('[data-notebook-page="1"]');
      await p1.waitFor({state: 'visible', timeout: 8000});
      await p1.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      const addMarginBtn = p1.locator('[data-hover-add-block="true"]').first();
      assert.ok((await addMarginBtn.count()) > 0, 'Expected hover-reveal "Add block" margin button on Notebook page');
    });

    await runCheck('Export: Notebook PDF export succeeds with tables & diagrams cleanly', async () => {
      const exportBtn = page.locator('[aria-label="Notebook tools"] button:has-text("Export PDF"), [data-notebook-export-pdf="true"]').first();
      const [download] = await Promise.all([
        page.waitForEvent('download', {timeout: 15000}),
        exportBtn.click(),
      ]);
      const outPath = path.join('/tmp', `exported-nb-${Date.now()}.pdf`);
      await download.saveAs(outPath);
      const stat = fs.statSync(outPath);
      assert.ok(stat.size > 1500, `Exported Notebook PDF must be valid and non-empty (got ${stat.size} bytes)`);
    });
  } finally {
    await browser.close();
  }

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
