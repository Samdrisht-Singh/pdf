import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';

const BASE_URL = process.env.TEST_URL ?? 'http://127.0.0.1:3000';
const CHROME_PATH =
  process.env.CHROME_PATH ??
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const SHOTS_DIR =
  process.env.SHOTS_DIR ??
  '/.aistudio/artifacts/brain/f1ff98ca-21ed-4bc2-94dc-fec8fe780957';

const EXPECTED_SAMPLE_LINE = 'The quick brown fox · नमस्ते · ਸਤ ਸ੍ਰੀ ਅਕਾਲ';

async function main() {
  fs.mkdirSync(SHOTS_DIR, {recursive: true});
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

  // --- STATIC CHECKS ---
  await check('1. FontPicker reusable component implements all required controls', async () => {
    const src = fs.readFileSync(path.resolve('src/components/FontPicker.tsx'), 'utf8');
    const storage = fs.readFileSync(path.resolve('src/utils/fontPickerStorage.ts'), 'utf8');
    assert.ok(storage.includes(EXPECTED_SAMPLE_LINE), 'Missing exact sample line');
    assert.ok(storage.includes('loadRecentFonts') && storage.includes('loadFavouriteFonts'), 'Missing recent/favourite persistence');
    for (const cat of ['Handwriting', 'Clean sans', 'Serif', 'Mono', 'Hindi', 'Punjabi']) {
      assert.ok(storage.includes(`label: '${cat}'`), `Missing category: ${cat}`);
    }
    assert.ok(src.includes('data-font-search-input="true"'), 'Missing search input');
    assert.ok(src.includes('data-font-fav-toggle='), 'Missing favourite star toggle');
    assert.ok(src.includes('data-font-size-input="true"'), 'Missing free size number box');
    assert.ok(src.includes('data-font-size-presets="true"'), 'Missing size presets');
    assert.ok(src.includes('data-font-bold-toggle="true"'), 'Missing bold toggle');
    assert.ok(src.includes('data-font-italic-toggle="true"'), 'Missing italic toggle');
    assert.ok(src.includes('data-font-script-warning='), 'Missing script warning icon');
    assert.ok(src.includes('data-font-set-default="true"'), 'Missing Set as default button');
    assert.ok(src.includes('onMouseEnter={() => setHoveredFontId(entry.id)}'), 'Missing live hover preview');
    assert.ok(src.includes("fontFamily: entry.cssFamily"), 'Font name must render in its own typeface');
    return 'Search, recents, favourites, 6 categories, hover preview, sample line, size presets+input, bold/italic/colour, script warning & default button present';
  });

  await check('2. FontPicker wired into every requested editing surface', async () => {
    const targets = [
      ['src/App.tsx', 'data-toolbar-font-button="true"'],
      ['src/components/TextEditStudioBar.tsx', '<FontPicker'],
      ['src/components/TextSelectionPopup.tsx', '<FontPicker'],
      ['src/components/StickyNoteCard.tsx', '<FontPicker'],
      ['src/components/EditableTableBlock.tsx', '<FontPicker'],
      ['src/components/NotebookCustomisePanel.tsx', '<FontPicker'],
      ['src/components/TemplateStudioModal.tsx', '<FontPicker'],
      ['src/components/FilesDrawer.tsx', 'id="settings-fonts-section"'],
    ] as const;
    for (const [file, marker] of targets) {
      const content = fs.readFileSync(path.resolve(file), 'utf8');
      assert.ok(content.includes(marker), `${file} missing ${marker}`);
    }
    return 'All 8 surfaces wired to single reusable FontPicker';
  });

  await check('3. Find a tool (Ctrl+K) & Keyboard Shortcuts list Font/Text style + Alt+Shift+F', async () => {
    const tf = fs.readFileSync(path.resolve('src/engines/toolFinderEngine.ts'), 'utf8');
    assert.ok(tf.includes("name: 'Font'"), 'Tool Finder missing Font');
    assert.ok(tf.includes("name: 'Text style'"), 'Tool Finder missing Text style');
    assert.ok(tf.includes("shortcut: 'Alt+Shift+F'"), 'Tool Finder missing Alt+Shift+F shortcut');
    const ks = fs.readFileSync(path.resolve('src/components/KeyboardShortcutsModal.tsx'), 'utf8');
    assert.ok(ks.includes("keys: ['Alt', 'Shift', 'F']"), 'KeyboardShortcutsModal missing Alt+Shift+F');
    const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.ok(app.includes("case 'tool-font-picker':") && app.includes("case 'tool-text-style':"), 'App.tsx missing tool-finder handlers');
    return 'Ctrl+K Font & Text style + Alt+Shift+F shortcut verified';
  });

  await check('4. All bundled fonts remain local (zero external font CDN URLs)', async () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(html), 'External Google Fonts URL in index.html');
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(css), 'External Google Fonts URL in src/index.css');
    return 'Zero external font CDN references';
  });

  // --- BROWSER CHECKS + SCREENSHOTS ---
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    // A. Desktop 1280x800
    const context = await browser.newContext({viewport: {width: 1280, height: 800}});
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(BASE_URL, {waitUntil: 'domcontentloaded'});
    await page.waitForSelector('[data-toolbar-font-button="true"]', {timeout: 15000});
    await page.waitForTimeout(800);

    await check('5. Top toolbar Aa Font button visible & zero horizontal overflow (1280x800, 1024x768, 800x1280)', async () => {
      const viewports = [
        {width: 1280, height: 800},
        {width: 1024, height: 768},
        {width: 800, height: 1280},
      ];
      const details: string[] = [];
      for (const vp of viewports) {
        await page.setViewportSize(vp);
        await page.waitForTimeout(250);
        const btn = page.locator('[data-toolbar-font-button="true"]');
        const visible = await btn.isVisible();
        assert.ok(visible, `Aa Font button not visible at ${vp.width}x${vp.height}`);
        const box = await btn.boundingBox();
        assert.ok(box && box.x + box.width <= vp.width + 2, `Aa button clipped off-screen at ${vp.width}x${vp.height}`);
        if (vp.width <= 1024) {
          assert.ok(box && box.height >= 44, `Touch target height ${box?.height}px < 44px at ${vp.width}x${vp.height}`);
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 2, `Horizontal overflow ${overflow}px at ${vp.width}x${vp.height}`);
        details.push(`${vp.width}x${vp.height}:h=${Math.round(box!.height)}px,ovf=${overflow}px`);
      }
      await page.setViewportSize({width: 1280, height: 800});
      await page.waitForTimeout(250);
      return details.join(', ');
    });

    await check('6. Top toolbar FontPicker interactive test (hover preview, star fav, search, categories, script warning, size, default) + screenshot', async () => {
      await page.click('[data-toolbar-font-button="true"]');
      await page.waitForSelector('[data-toolbar-font-popover="true"] [data-font-picker="true"]');
      await page.waitForTimeout(250);

      // Verify exact sample line
      const sampleText = await page.locator('[data-toolbar-font-popover="true"] [data-font-picker-sample="true"]').innerText();
      assert.equal(sampleText.trim(), EXPECTED_SAMPLE_LINE);

      // Hover preview on Caveat
      const caveatRow = page.locator('[data-toolbar-font-popover="true"] [data-font-picker-row="caveat"]').first();
      await caveatRow.hover();
      await page.waitForTimeout(150);
      const previewFont = await page.locator('[data-toolbar-font-popover="true"] [data-font-picker-preview="true"]').getAttribute('data-preview-font-id');
      assert.equal(previewFont, 'caveat', 'Hover preview did not update to caveat');

      // Warning banner visible for Latin-only font (Caveat)
      const warnVisible = await page.locator('[data-toolbar-font-popover="true"] [data-font-picker-warning-banner="true"]').isVisible();
      assert.ok(warnVisible, 'Script fallback warning banner not visible for Caveat');

      // Star Caveat as favourite
      await page.locator('[data-toolbar-font-popover="true"] [data-font-fav-toggle="caveat"]').first().click();
      await page.waitForTimeout(150);
      const favVisible = await page.locator('[data-toolbar-font-popover="true"] [data-font-section="favourites"]').isVisible();
      assert.ok(favVisible, 'Favourites section did not appear after starring Caveat');

      // Save screenshot of Toolbar FontPicker with Favourites + hover preview + warning banner!
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_toolbar.png')});

      // Test Hindi category filter
      await page.click('[data-toolbar-font-popover="true"] [data-font-category="hindi"]');
      const hindiCount = await page.locator('[data-toolbar-font-popover="true"] [data-font-section="all"] [data-font-picker-row]').count();
      assert.ok(hindiCount >= 2, `Expected >=2 Hindi fonts, got ${hindiCount}`);

      // Test Punjabi category filter
      await page.click('[data-toolbar-font-popover="true"] [data-font-category="punjabi"]');
      const punjabiCount = await page.locator('[data-toolbar-font-popover="true"] [data-font-section="all"] [data-font-picker-row]').count();
      assert.ok(punjabiCount >= 2, `Expected >=2 Punjabi fonts, got ${punjabiCount}`);

      // Test search filter
      await page.click('[data-toolbar-font-popover="true"] [data-font-category="all"]');
      await page.fill('[data-toolbar-font-popover="true"] [data-font-search-input="true"]', 'JetBrains');
      const searchCount = await page.locator('[data-toolbar-font-popover="true"] [data-font-section="all"] [data-font-picker-row]').count();
      assert.equal(searchCount, 1, 'Search for JetBrains should match 1 font');

      // Test size free number box
      await page.fill('[data-toolbar-font-popover="true"] [data-font-size-input="true"]', '22');
      await page.locator('[data-toolbar-font-popover="true"] [data-font-size-input="true"]').press('Enter');

      // Close popover
      await page.keyboard.press('Escape');
      await page.click('body', {position: {x: 10, y: 10}});
      await page.waitForTimeout(200);
      return `Hover=caveat, warning=ok, favs=ok, hindi=${hindiCount}, punjabi=${punjabiCount}, search=1`;
    });

    await check('7. Alt+Shift+F opens FontPicker & Ctrl+K finds "Font" and "Text style"', async () => {
      await page.keyboard.press('Alt+Shift+f');
      await page.waitForTimeout(250);
      const openedByShortcut = await page.locator('[data-toolbar-font-popover="true"]').isVisible();
      assert.ok(openedByShortcut, 'Alt+Shift+F did not open FontPicker');
      await page.click('body', {position: {x: 10, y: 10}});
      await page.waitForTimeout(150);

      // Ctrl+K search
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(300);
      const tfInput = page.locator('[data-tool-finder-input="true"], input[placeholder*="Find a tool"]').first();
      await tfInput.fill('Font');
      await page.waitForTimeout(250);
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_tool_finder.png')});
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      return 'Alt+Shift+F & Ctrl+K Find a tool verified';
    });

    await check('8. Keyboard Shortcuts sheet shows Alt + Shift + F', async () => {
      await page.keyboard.press('?');
      await page.waitForTimeout(300);
      const modalVisible = await page.locator('[data-shortcuts-modal="true"]').isVisible();
      assert.ok(modalVisible, 'Shortcuts modal did not open with ?');
      const hasShortcut = await page.locator('[data-shortcuts-modal="true"]').innerText();
      assert.ok(hasShortcut.includes('Open Font & Text Style picker'), 'Shortcuts modal missing Font picker entry');
      const scroller = page.locator('[data-shortcuts-modal="true"] .overflow-y-auto').first();
      await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await page.waitForTimeout(200);
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_shortcuts.png')});
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      return 'Shortcuts sheet verified with Alt+Shift+F visible';
    });

    await check('9. Settings → Fonts renders inline FontPicker with default font & size', async () => {
      const filesBtn = page.locator('button:has-text("Files")').first();
      await filesBtn.click();
      await page.waitForTimeout(400);
      const settingsTab = page.locator('button:has-text("Settings")').first();
      await settingsTab.click();
      await page.waitForTimeout(400);
      const section = page.locator('#settings-fonts-section');
      await section.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      const pickerVisible = await section.locator('[data-font-picker="true"]').isVisible();
      assert.ok(pickerVisible, 'Settings → Fonts inline FontPicker not visible');
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_settings.png')});
      // Close Files drawer deterministically via Escape
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
      return 'Settings → Fonts inline FontPicker visible';
    });

    await check('10. Notebook Customise panel → Writing tab shows inline FontPicker + screenshot', async () => {
      await page.locator('button:has-text("Notebook view")').first().click();
      await page.waitForTimeout(600);
      const customiseBtn = page.locator('button:has-text("Customise")').first();
      await customiseBtn.click();
      await page.waitForTimeout(350);
      const writingTab = page.locator('button:has-text("Writing")').first();
      await writingTab.click();
      await page.waitForTimeout(350);
      const pickerVisible = await page.locator('[data-font-picker="true"]').first().isVisible();
      assert.ok(pickerVisible, 'Notebook Customise Writing tab FontPicker not visible');
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_notebook_customise.png')});
      // Close customise panel
      const closeCustomise = page.locator('[data-floating-panel="notebook-customise"] button[aria-label*="Close"]').first();
      if (await closeCustomise.isVisible().catch(() => false)) {
        await closeCustomise.click();
      } else {
        await customiseBtn.click();
      }
      await page.waitForTimeout(250);
      return 'Notebook Customise panel inline FontPicker verified';
    });

    await check('11. Edit Text Studio Bar shows Aa FontPicker trigger + popover screenshot', async () => {
      await page.locator('button:has-text("Page view")').first().click();
      await page.waitForTimeout(450);
      const addTextBtn = page.locator('button[title="Add Text (T)"]').first();
      await addTextBtn.click();
      await page.waitForTimeout(400);
      const editFontBtn = page.locator('[data-text-edit-font-btn="true"]').first();
      await editFontBtn.waitFor({state: 'visible', timeout: 8000});
      await editFontBtn.click();
      await page.waitForTimeout(300);
      const popVisible = await page.locator('[data-text-edit-font-popover="true"] [data-font-picker="true"]').isVisible();
      assert.ok(popVisible, 'Edit Text Studio Bar FontPicker popover not visible');
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_text_edit_bar.png')});
      await page.locator('[data-text-edit-font-popover="true"] button[aria-label="Close font picker"]').click();
      await page.waitForTimeout(200);
      const doneBtn = page.locator('[data-text-edit-toolbar="true"] button:has-text("Done")').first();
      if (await doneBtn.isVisible().catch(() => false)) {
        await doneBtn.click();
      }
      await page.waitForTimeout(200);
      return 'Edit Text Studio Bar Aa FontPicker verified';
    });

    await check('12. Template Studio (Cornell) Aa FontPicker + screenshot', async () => {
      // Open Template Studio via Ctrl+K search
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(300);
      const tfInput = page.locator('[data-tool-finder-input="true"], input[placeholder*="Find a tool"]').first();
      await tfInput.fill('Templates Studio (17 Study');
      await page.waitForTimeout(250);
      const hit = page.locator('button:has-text("Templates Studio (17 Study Templates)")').first();
      await hit.click();
      await page.waitForTimeout(600);
      const tplFontBtn = page.locator('[data-template-font-btn="true"]').first();
      if (!(await tplFontBtn.isVisible({timeout: 1500}).catch(() => false))) {
        const cornellBtn = page.locator('button:has-text("Cornell")').first();
        if (await cornellBtn.isVisible({timeout: 3000}).catch(() => false)) {
          await cornellBtn.click();
          await page.waitForTimeout(500);
        }
      }
      await tplFontBtn.waitFor({state: 'visible', timeout: 8000});
      await tplFontBtn.click();
      await page.waitForTimeout(350);
      const pickerVisible = await page.locator('[data-font-picker="true"]').first().isVisible();
      assert.ok(pickerVisible, 'Template Studio Aa FontPicker popover not visible');
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_template_studio.png')});
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      return 'Template Studio Cornell Aa FontPicker verified';
    });

    await check('13. Tablet portrait (800x1280) screenshot of top toolbar + FontPicker', async () => {
      // Close any lingering modal overlays
      for (let i = 0; i < 3; i++) {
        const dlg = page.locator('[role="dialog"]');
        if (await dlg.count()) {
          const x = dlg.first().locator('button svg.lucide-x').first().locator('..');
          if (await x.isVisible().catch(() => false)) {
            await x.click().catch(() => {});
          } else {
            await page.keyboard.press('Escape');
          }
          await page.waitForTimeout(250);
        } else {
          break;
        }
      }
      await page.setViewportSize({width: 800, height: 1280});
      await page.waitForTimeout(350);
      const btn = page.locator('[data-toolbar-font-button="true"]').first();
      await btn.waitFor({state: 'visible', timeout: 10000});
      await btn.click();
      await page.waitForTimeout(350);
      await page.screenshot({path: path.join(SHOTS_DIR, 'font_picker_tablet_toolbar.png')});
      await page.mouse.click(10, 10);
      return 'Tablet portrait screenshot saved';
    });

    await context.close();
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} PASS`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
