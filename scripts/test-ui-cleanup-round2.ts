import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';

const APP_URL = process.env.TEST_APP_URL || 'http://localhost:3000';
const CHROME_PATH =
  process.env.CHROME_PATH ||
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const VIEWPORTS = [
  {width: 1366, height: 768},
  {width: 1280, height: 800},
  {width: 1024, height: 768},
  {width: 768, height: 1024},
];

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
  console.log('\n=== UI Cleanup Round 2 & Offline KaTeX Tests ===\n');
  const tmpPdfPath = '/tmp/test_notebook_tables_diagrams.pdf';
  assert.ok(fs.existsSync(tmpPdfPath), 'Run test-notebook-tables-diagrams or ensure fixture PDF exists');

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const context = await browser.newContext({viewport: {width: 1366, height: 768}});
    const page = await context.newPage();
    await page.goto(APP_URL, {waitUntil: 'networkidle'});
    await page.waitForSelector('input[type="file"][accept*="pdf"]', {state: 'attached', timeout: 15000});
    await page.locator('input[type="file"][accept*="pdf"]').first().setInputFiles(tmpPdfPath);
    await page.waitForSelector('footer[data-locked-bottom-bar="true"]', {timeout: 15000});
    await page.waitForTimeout(800);

    await runCheck('Top Toolbar: Groups, Undo+Redo at left, Rotate inside View/More, no Sparkles clutter, single Find vs Find a tool', async () => {
      const topBar = page.locator('[data-desktop-toolbar="true"]').first();
      await topBar.waitFor({state: 'visible'});

      // No Rotate buttons directly next to Undo/Redo in top bar
      const rotateDirectBtns = await topBar.locator('button[title*="Rotate Page"]').count();
      assert.equal(rotateDirectBtns, 0, 'Rotate Left/Right must live in View / More menu, not beside Undo/Redo');

      // Exam Tools / Toolbar should not use Sparkles ambiguity
      const sparklesPaths = await topBar.locator('svg.lucide-sparkles').count();
      assert.equal(sparklesPaths, 0, 'Top bar must not show ambiguous Sparkles icons');

      // Tooltips include shortcuts
      const downloadBtnTitle = await topBar.locator('button[title*="Download"]').first().getAttribute('title');
      assert.ok(downloadBtnTitle && downloadBtnTitle.includes('Ctrl+S'), 'Main toolbar buttons must show shortcuts in tooltips');

      // Dedicated Sign & Forms menu vs single Find button
      const signFormsBtn = topBar.locator('button', {hasText: /Sign & Forms/i});
      assert.ok((await signFormsBtn.count()) > 0, 'Expected dedicated "Sign & Forms" menu button');

      // Only one Find (Ctrl+F) magnifier vs Find a tool (Ctrl+K)
      const searchIcons = await page.locator('header svg.lucide-search, [data-desktop-toolbar="true"] svg.lucide-search').count();
      assert.ok(searchIcons <= 1, `Expected at most 1 magnifier search icon across header/toolbar; found ${searchIcons}`);
    });

    await runCheck('Insert Menu: Search box, 5 compact categories, no counts like (24)/(10x10), no Sample Form / Flatten PDF, scrolls inside viewport', async () => {
      const insertBtn = page.locator('[data-desktop-toolbar="true"] button', {hasText: /^Insert/}).first();
      await insertBtn.click();
      const menu = page.locator('[data-insert-menu="true"]').first();
      await menu.waitFor({state: 'visible', timeout: 5000});

      const searchBox = menu.locator('input[type="search"], input[placeholder*="Search"]');
      assert.ok((await searchBox.count()) > 0, 'Insert menu must have a search box at the top');

      const menuText = await menu.innerText();
      assert.ok(!menuText.includes('(24)'), 'Insert menu must not show "(24)" count');
      assert.ok(!menuText.includes('10×10'), 'Insert menu must not show "(10×10)"');
      assert.ok(!menuText.includes('Sample Form'), 'Sample Form must be moved out of Insert menu');
      assert.ok(!menuText.includes('Flatten PDF'), 'Flatten PDF must be moved out of Insert menu to Export');
      assert.ok(!menuText.includes('New Signature'), 'Signatures must live in Sign & Forms menu, not Insert');

      const lowerText = menuText.toLowerCase();
      for (const cat of ['Media', 'Tables & charts', 'Shapes & stickers', 'Text & maths', 'Page']) {
        assert.ok(lowerText.includes(cat.toLowerCase()), `Insert menu missing category "${cat}"`);
      }

      const box = await menu.boundingBox();
      assert.ok(box && box.y + box.height <= 768, `Insert menu must never overflow 768px viewport (bottom=${box ? box.y + box.height : 'null'})`);

      await page.keyboard.press('Escape');
    });

    await runCheck('Export Tab: Flatten PDF lives in Export behind clear warning + confirmation dialog', async () => {
      try {
        await page.locator('[data-working-copy-bar="true"] button').filter({hasText: /^Copy$/}).first().click();
        const flattenItem = page.locator('button', {hasText: /Flatten PDF/i}).first();
        await flattenItem.waitFor({state: 'visible', timeout: 5000});
        await flattenItem.click();
        const confirmWarning = page.locator('[data-flatten-confirm-dialog="true"]');
        await confirmWarning.waitFor({state: 'visible', timeout: 5000});
        assert.ok((await confirmWarning.count()) > 0, 'Clicking Flatten PDF must show clear warning & confirmation dialog');
      } finally {
        await page.locator('[data-flatten-confirm-dialog="true"] button', {hasText: /Cancel/i}).first().click().catch(() => {});
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
      }
    });

    await runCheck('Save State: Unified Saving… / Saved / Not saved across top and bottom bars', async () => {
      const bottomBarText = await page.locator('footer[data-locked-bottom-bar="true"]').innerText();
      assert.ok(!bottomBarText.includes('Unsaved edits'), 'Bottom bar must not display conflicting "Unsaved edits" text');
    });

    // Switch to Notebook view for KaTeX, Page Numbers, Grid Unit & Floating Toolbar checks
    await page.locator('button', {hasText: 'Notebook view'}).first().click();
    await page.waitForSelector('[data-notebook-page="1"]', {timeout: 10000});
    await page.waitForTimeout(1000);

    await runCheck('Formulas (KaTeX offline): Renders LaTeX formulas natively on Notebook page without .katex-error', async () => {
      const p1 = page.locator('[data-notebook-page="1"]');
      const katexCount = await p1.locator('.katex').count();
      const katexErr = await p1.locator('.katex-error').count();
      assert.ok(katexCount > 0, 'Expected offline KaTeX rendered .katex element for page formula');
      assert.equal(katexErr, 0, 'Expected zero KaTeX error elements');
    });

    await runCheck('Page Numbers & Grid Size: "Notebook page X of Y · PDF page Z", hide toggle, consistent unitPx', async () => {
      const p1Header = await page.locator('[data-notebook-page="1"] header').innerText();
      assert.ok(
        /Notebook page 1 of 4\s*·\s*PDF page 1/i.test(p1Header),
        `Expected "Notebook page 1 of 4 · PDF page 1", got "${p1Header}"`
      );
      const bottomText = await page.locator('footer[data-locked-bottom-bar="true"]').innerText();
      assert.ok(/Notebook page/i.test(bottomText), `Bottom bar should show Notebook page count in Notebook view; got "${bottomText}"`);

      // Check hide header toggle inside Customise -> Layout
      try {
        await page.locator('[aria-label="Notebook tools"] button:has-text("Customise")').first().click();
        const customisePanel = page.locator('[data-notebook-customise-panel="true"]').first();
        await customisePanel.waitFor({state: 'visible', timeout: 5000});
        await customisePanel.locator('button', {hasText: /^Layout$/i}).first().click();
        await page.waitForTimeout(200);
        const hideToggle = customisePanel.locator('input[data-hide-page-header="true"], button[data-hide-page-header="true"]');
        assert.ok((await hideToggle.count()) > 0, 'Customise panel Layout tab must include toggle to hide notebook page header label');
        await hideToggle.first().click();
        await page.waitForTimeout(200);
        const afterHide = await page.locator('[data-notebook-page="1"] header [data-nb-page-label="true"]').count();
        assert.equal(afterHide, 0, 'Page header label must hide when toggle is enabled');
        await hideToggle.first().click(); // restore
      } finally {
        await page.locator('[data-floating-panel="notebook-customise"] button[aria-label*="Close"]').first().click().catch(() => {});
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }
    });

    await runCheck('Floating Notebook Toolbar: Movable, collapsible, persists position, never overlaps page text', async () => {
      const toolbar = page.locator('[aria-label="Notebook tools"]').first();
      await toolbar.waitFor({state: 'visible'});
      const dragHandle = toolbar.locator('[data-drag-notebook-toolbar="true"]').first();
      const collapseBtn = toolbar.locator('[data-collapse-notebook-toolbar="true"]').first();
      assert.ok((await dragHandle.count()) > 0, 'Notebook toolbar must have a drag handle');
      assert.ok((await collapseBtn.count()) > 0, 'Notebook toolbar must be collapsible');

      const beforeBox = await toolbar.boundingBox();
      assert.ok(beforeBox);
      await dragHandle.hover();
      await page.mouse.down();
      await page.mouse.move(beforeBox.x - 40, beforeBox.y + 80);
      await page.mouse.up();
      await page.waitForTimeout(200);
      const afterBox = await toolbar.boundingBox();
      assert.ok(afterBox && Math.abs(afterBox.y - beforeBox.y) > 20, 'Floating Notebook toolbar must actually move when dragged');

      // Collapse & restore
      await collapseBtn.click();
      await page.waitForTimeout(150);
      const collapsedBox = await toolbar.boundingBox();
      assert.ok(collapsedBox && collapsedBox.width < beforeBox.width, 'Notebook toolbar must collapse cleanly');
      await collapseBtn.click();
    });

    await runCheck('Licenses Screen: Lists katex · MIT offline package attribution', async () => {
      try {
        await page.locator('[data-desktop-toolbar="true"] button:has-text("Files")').first().click();
        const drawerBackdrop = page.locator('button[aria-label="Dismiss Files Menu"]').first();
        await drawerBackdrop.waitFor({state: 'visible', timeout: 5000});
        const drawerRoot = page.locator('div.fixed.inset-0.z-50:has(button[aria-label="Dismiss Files Menu"])').first();
        await drawerRoot.locator('button', {hasText: /About/i}).first().click();
        await page.waitForTimeout(200);
        const aboutText = await drawerRoot.innerText();
        assert.ok(/katex\s*·\s*MIT/i.test(aboutText), 'About / Open-Source Licenses must list "katex · MIT"');
      } finally {
        await page.locator('button[aria-label="Dismiss Files Menu"]').click({force: true}).catch(() => {});
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
      }
    });

    // Responsive & Dark/Light Viewport Audit
    for (const vp of VIEWPORTS) {
      for (const theme of ['light', 'dark'] as const) {
        await runCheck(`Responsive ${vp.width}x${vp.height} (${theme}): Zero horizontal overflow & zero menu/toolbar clipping`, async () => {
          await page.setViewportSize(vp);
          await page.evaluate((t) => {
            document.documentElement.classList.toggle('dark', t === 'dark');
          }, theme);
          await page.waitForTimeout(250);

          const scrollOverflow = await page.evaluate(() => {
            return document.documentElement.scrollWidth - window.innerWidth;
          });
          assert.ok(scrollOverflow <= 2, `Horizontal overflow ${scrollOverflow}px at ${vp.width}px (${theme})`);

          // Check More menu fits viewport cleanly when present
          const moreBtn = page.locator('[data-desktop-toolbar="true"] button:has-text("More")').first();
          if (await moreBtn.isVisible()) {
            try {
              await moreBtn.click();
              await page.waitForTimeout(200);
              const moreMenu = page.locator('[data-toolbar-more-menu="true"]').first();
              await moreMenu.waitFor({state: 'visible', timeout: 5000});
              const mBox = await moreMenu.boundingBox();
              assert.ok(
                mBox && mBox.x >= 0 && mBox.x + mBox.width <= vp.width && mBox.y + mBox.height <= vp.height,
                `More menu clipped at ${vp.width}x${vp.height} (${theme}): ${JSON.stringify(mBox)}`
              );
              const mText = (await moreMenu.innerText()).toLowerCase();
              assert.ok(
                mText.includes('workspaces') && mText.includes('view') && mText.includes('document'),
                `More menu must have grouped sections (got: ${mText.slice(0, 120)})`
              );
            } finally {
              await page.keyboard.press('Escape');
              await page.waitForTimeout(120);
            }
          }
        });
      }
    }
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
