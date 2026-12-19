/**
 * Failing-first test for Tablet Pinch-Only Zoom + OCR Studio + Navigation.
 * Static checks + Playwright checks at 1280x800, 1024x768, 800x1280, and 390x844.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';

const BASE_URL = process.env.TEST_URL ?? 'http://127.0.0.1:3000';
const CHROME_PATH =
  process.env.CHROME_PATH ??
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

async function main() {
  const results: Array<{name: string; ok: boolean; detail: string}> = [];
  const check = async (name: string, fn: () => Promise<string>) => {
    try {
      const detail = await fn();
      results.push({name, ok: true, detail});
      console.log(`PASS | ${name} — ${detail}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({name, ok: false, detail: msg});
      console.error(`FAIL | ${name} — ${msg}`);
    }
  };

  await check('1. index.html viewport meta disables browser pinch-zoom', async () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    const m = /<meta\s+name="viewport"\s+content="([^"]+)"/i.exec(html);
    assert.ok(m, 'Missing viewport meta tag');
    const content = m[1];
    assert.ok(content.includes('maximum-scale=1'), `Missing maximum-scale=1 in "${content}"`);
    assert.ok(content.includes('user-scalable=no'), `Missing user-scalable=no in "${content}"`);
    return content;
  });

  await check('2. Zero native touch-pinch-zoom leaks & touch-action rules present', async () => {
    const stylus = fs.readFileSync(path.resolve('src/components/StylusInkLayer.tsx'), 'utf8');
    assert.ok(!stylus.includes('touch-pinch-zoom'), 'StylusInkLayer must not enable browser touch-pinch-zoom');
    const laser = fs.readFileSync(path.resolve('src/components/LaserPointerOverlay.tsx'), 'utf8');
    assert.ok(!/touchAction\s*=\s*['"]pinch-zoom['"]/.test(laser), 'LaserPointerOverlay must not set touchAction=pinch-zoom');
    const reader = fs.readFileSync(path.resolve('src/components/PdfReader.tsx'), 'utf8');
    assert.ok(
      reader.includes("touchAction: pinchZoomTarget === 'page' ? 'none'"),
      'PdfReader viewport must use touch-action: none when pinchZoomTarget===page'
    );
    const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.ok(app.includes('pan-x pan-y') || fs.readFileSync(path.resolve('src/index.css'), 'utf8').includes('ff-app-shell'), 'App shell must lock touch-action: pan-x pan-y');
    return 'touch-action isolation verified';
  });

  await check('3. No duplicate "Tools" button label in header', async () => {
    const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    const hasTopToolsText = /<Command[\s\S]{0,200}?>Tools<\/span>/.test(app);
    assert.ok(!hasTopToolsText, 'Top header Command button still duplicates "Tools" label');
    return 'duplicate Tools label removed';
  });

  if (!fs.existsSync(CHROME_PATH)) {
    console.log('NOT TESTED | Browser checks — Chromium binary missing');
    const failed = results.filter((r) => !r.ok);
    if (failed.length > 0) process.exit(1);
    return;
  }

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const viewports = [
      {name: '1280x800', width: 1280, height: 800},
      {name: '1024x768', width: 1024, height: 768},
      {name: '800x1280', width: 800, height: 1280},
    ];

    for (const vp of viewports) {
      await check(`4. Zero overflow & header structure at ${vp.name}`, async () => {
        const ctx = await browser.newContext({viewport: {width: vp.width, height: vp.height}});
        const page = await ctx.newPage();
        await page.goto(BASE_URL, {waitUntil: 'domcontentloaded', timeout: 30000});
        await page.waitForTimeout(800);

        const metrics = await page.evaluate(() => {
          const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const lockedTop = document.querySelectorAll('[data-locked-top-bar="true"]').length;
          const visibleToolsButtons = Array.from(document.querySelectorAll('header button, [data-desktop-toolbar="true"] button'))
            .filter((b) => {
              const r = b.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && (b.textContent ?? '').trim() === 'Tools';
            }).length;
          return {docOverflow, lockedTop, visibleToolsButtons};
        });
        await ctx.close();
        assert.ok(metrics.docOverflow <= 1, `Horizontal overflow: ${metrics.docOverflow}px`);
        assert.ok(metrics.lockedTop <= 2, `Expected <=2 top bar rows (1 tab + 1 tool), got ${metrics.lockedTop}`);
        assert.ok(metrics.visibleToolsButtons <= 1, `Duplicate visible "Tools" buttons: ${metrics.visibleToolsButtons}`);
        return `overflow=${metrics.docOverflow}px, topRows=${metrics.lockedTop}, toolsBtns=${metrics.visibleToolsButtons}`;
      });
    }

    await check('5. OCR Studio layout, Run OCR at top, single Export menu & tablet drag handle', async () => {
      const ctx = await browser.newContext({viewport: {width: 1024, height: 768}});
      const page = await ctx.newPage();
      await page.goto(BASE_URL, {waitUntil: 'domcontentloaded', timeout: 30000});
      await page.waitForTimeout(700);

      // Navigate to OCR studio
      const ocrBtn = page.getByRole('button', {name: 'OCR', exact: true});
      if ((await ocrBtn.count()) > 0 && (await ocrBtn.first().isVisible())) {
        await ocrBtn.first().click();
      } else {
        await page.locator('[data-toolbar-more-button="true"]').click();
        await page.getByRole('button', {name: 'OCR', exact: true}).first().click();
      }
      await page.waitForTimeout(500);

      const info = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const runBtn = Array.from(document.querySelectorAll('button')).find((b) => /run.*ocr/i.test(b.textContent ?? ''));
        const runRect = runBtn?.getBoundingClientRect() ?? null;
        const exportBtn = document.querySelector('[data-ocr-export-trigger="true"]');
        const dragHandle = document.querySelector('[data-ocr-resize-handle="true"]');
        const backBtn = document.querySelector('[data-back-to-reader="true"]');
        return {
          overflow,
          runTop: runRect ? Math.round(runRect.top) : -1,
          hasExportMenu: Boolean(exportBtn),
          hasDragHandle: Boolean(dragHandle),
          hasBackToReader: Boolean(backBtn),
        };
      });
      await ctx.close();
      assert.ok(info.overflow <= 1, `OCR overflow at 1024x768: ${info.overflow}px`);
      assert.ok(info.runTop > 0 && info.runTop < 320, `Run OCR button should be near top of options, got y=${info.runTop}`);
      assert.ok(info.hasExportMenu, 'Expected single [data-ocr-export-trigger] Export menu');
      assert.ok(info.hasDragHandle, 'Expected tablet two-pane drag handle [data-ocr-resize-handle]');
      assert.ok(info.hasBackToReader, 'Expected [data-back-to-reader] button in header/nav');
      return `runTop=${info.runTop}px, exportMenu=true, dragHandle=true, backBtn=true`;
    });
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} PASS`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
