/**
 * Focused regression test for the two Android tablet bugs:
 *  1) Whole UI pinch-zooming & top toolbar getting hidden when zooming text/PDF
 *  2) File import crashing/closing app on tablet due to OOM / full-vault getAll / FileList reset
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

  await check('1. CSS never uses touch-action: manipulation (which enables pinch-zoom)', async () => {
    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    assert.ok(!/touch-action\s*:\s*manipulation/i.test(css), 'Found touch-action: manipulation in src/index.css');
    assert.ok(css.includes('data-page-pinch-only="true"'), 'Missing [data-page-pinch-only="true"] CSS descendant touch-action: none rule');
    return 'Zero manipulation leaks; page pinch descendant lock present';
  });

  await check('2. Global Android touch/gesture zoom lock helper exists and is wired in main.tsx', async () => {
    const helperPath = path.resolve('src/utils/tabletViewportLock.ts');
    assert.ok(fs.existsSync(helperPath), 'Missing src/utils/tabletViewportLock.ts');
    const helper = fs.readFileSync(helperPath, 'utf8');
    assert.ok(helper.includes("addEventListener('touchmove'"), 'Missing global touchmove listener');
    assert.ok(helper.includes('passive: false'), 'Missing passive: false option');
    assert.ok(helper.includes("addEventListener('gesturestart'"), 'Missing gesturestart guard');
    const mainTsx = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
    assert.ok(mainTsx.includes('installTabletViewportLock'), 'main.tsx must install tablet viewport lock');
    assert.ok(mainTsx.includes('AppErrorBoundary'), 'main.tsx must wrap App in AppErrorBoundary');
    return 'Global touchmove/gesture lock + ErrorBoundary wired';
  });

  await check('3. App shell is viewport-locked (fixed inset-0 h-dvh, not h-screen)', async () => {
    const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.ok(
      /className="ff-app-shell fixed inset-0 h-dvh/.test(app),
      'Root .ff-app-shell should use fixed inset-0 h-dvh to prevent top toolbar from hiding'
    );
    return 'App shell locked to fixed inset-0 h-dvh';
  });

  await check('4. vaultDb avoids loading all PDF bytes into RAM during save/register', async () => {
    const db = fs.readFileSync(path.resolve('src/engines/vaultDb.ts'), 'utf8');
    assert.ok(db.includes("'by-hash'"), 'Missing IndexedDB by-hash index');
    const regMatch = db.match(/export async function registerPdfInVault[\s\S]*?\n\}/);
    assert.ok(regMatch, 'Missing registerPdfInVault');
    assert.ok(
      !regMatch[0].includes('listVaultFiles()'),
      'registerPdfInVault must NOT call listVaultFiles() (loads every PDF blob into RAM)'
    );
    const saveMatch = db.match(/export async function saveVaultFile[\s\S]*?\n\}/);
    assert.ok(saveMatch, 'Missing saveVaultFile');
    assert.ok(
      !saveMatch[0].includes("db.getAll('files')"),
      "saveVaultFile must NOT call db.getAll('files') (loads every PDF blob into RAM)"
    );
    return 'Indexed by-hash lookups; zero full-vault RAM spikes';
  });

  await check('5. File inputs snapshot File[] before clearing value & handle errors safely', async () => {
    const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    const openMatch = app.match(/const handleOpenPdfFiles = useCallback\([\s\S]*?\n  \);/);
    assert.ok(openMatch, 'Missing handleOpenPdfFiles');
    assert.ok(openMatch[0].includes('try {'), 'handleOpenPdfFiles needs try/catch error handling');
    const drawer = fs.readFileSync(path.resolve('src/components/FilesDrawer.tsx'), 'utf8');
    const impMatch = drawer.match(/const handleImportToVault = async[\s\S]*?\n  \};/);
    assert.ok(impMatch, 'Missing handleImportToVault');
    assert.ok(impMatch[0].includes('try {'), 'handleImportToVault needs try/catch error handling');
    assert.ok(
      /const picked = e\.target\.files \? Array\.from\(e\.target\.files\) : \[\];/.test(app),
      'App.tsx file inputs must snapshot Array.from(e.target.files) before e.target.value = ""'
    );
    assert.ok(
      /const picked = e\.target\.files \? Array\.from\(e\.target\.files\) : \[\];/.test(drawer),
      'FilesDrawer.tsx file inputs must snapshot Array.from(e.target.files) before e.target.value = ""'
    );
    return 'FileList snapshot + try/catch verified in App.tsx & FilesDrawer.tsx';
  });

  const browser = await chromium.launch({
    headless: true,
    executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    await check('6. Browser (1024x768): toolbar forbids pinch-zoom, shell locked, PDF page owns pinch', async () => {
      const ctx = await browser.newContext({
        viewport: {width: 1024, height: 768},
        hasTouch: true,
      });
      const page = await ctx.newPage();
      await page.goto(BASE_URL, {waitUntil: 'domcontentloaded', timeout: 30000});
      await page.waitForTimeout(1200);

      const m = await page.evaluate(() => {
        const shell = document.querySelector('.ff-app-shell');
        const header = document.querySelector('header[data-locked-top-bar="true"]');
        const vp = document.querySelector('[data-pdf-viewport="true"]');
        const textLayer = document.querySelector('.ff-text-layer');
        return {
          shellPos: shell ? getComputedStyle(shell).position : 'missing',
          headerTouch: header ? getComputedStyle(header).touchAction : 'missing',
          vpPinchOnly: vp?.getAttribute('data-page-pinch-only') ?? 'missing',
          vpTouch: vp ? getComputedStyle(vp).touchAction : 'missing',
          textTouch: textLayer ? getComputedStyle(textLayer).touchAction : 'none-rendered',
          headerTop: header ? Math.round(header.getBoundingClientRect().top) : -1,
        };
      });
      await ctx.close();
      assert.equal(m.shellPos, 'fixed', `Expected fixed app shell, got ${m.shellPos}`);
      assert.ok(m.headerTouch !== 'manipulation' && m.headerTouch !== 'auto', `Header touch-action allows pinch-zoom: ${m.headerTouch}`);
      assert.equal(m.vpPinchOnly, 'true', `Expected data-page-pinch-only="true", got ${m.vpPinchOnly}`);
      assert.equal(m.vpTouch, 'none', `Expected viewport touch-action: none, got ${m.vpTouch}`);
      assert.equal(m.headerTop, 0, `Expected header pinned at top=0, got ${m.headerTop}`);
      return `shell=${m.shellPos}, header=${m.headerTouch}@y${m.headerTop}, vp=${m.vpTouch}, text=${m.textTouch}`;
    });

    await check('7. Browser (800x1280): importing a valid PDF succeeds with zero errors or reloads', async () => {
      const ctx = await browser.newContext({
        viewport: {width: 800, height: 1280},
        hasTouch: true,
      });
      const page = await ctx.newPage();
      const pageErrors: string[] = [];
      let navigations = 0;
      page.on('pageerror', (e) => pageErrors.push(e.message));
      page.on('framenavigated', (f) => {
        if (f === page.mainFrame()) navigations++;
      });

      await page.goto(BASE_URL, {waitUntil: 'domcontentloaded', timeout: 30000});
      await page.waitForTimeout(1000);
      const navsBefore = navigations;

      // Create a tiny valid 1-page PDF buffer via pdf-lib
      const {PDFDocument} = await import('@cantoo/pdf-lib');
      const pdfDoc = await PDFDocument.create();
      const p = pdfDoc.addPage([400, 600]);
      p.drawText('Tablet Import Test', {x: 50, y: 500, size: 18});
      const pdfBytes = Buffer.from(await pdfDoc.save());

      const input = page.locator('input[type="file"][accept=".pdf,application/pdf"]').first();
      await input.setInputFiles({
        name: 'tablet-import-check.pdf',
        mimeType: 'application/pdf',
        buffer: pdfBytes,
      });
      await page.waitForTimeout(1500);

      const opened = await page.evaluate(() => document.body.innerText.includes('tablet-import-check.pdf'));
      await ctx.close();
      assert.equal(navigations, navsBefore, `Page unexpectedly navigated/reloaded (${navigations - navsBefore}x)`);
      assert.equal(pageErrors.length, 0, `Page errors on import: ${pageErrors.join(' | ')}`);
      assert.ok(opened, 'Imported PDF did not appear as open tab');
      return `opened=true, reloads=0, pageErrors=0`;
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
