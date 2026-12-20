import {chromium} from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = 'http://localhost:3000';
const CHROME_PATH =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT_DIR =
  '/.aistudio/artifacts/brain/f1ff98ca-21ed-4bc2-94dc-fec8fe780957';

async function main() {
  fs.mkdirSync(OUT_DIR, {recursive: true});

  // Use a real bundled woff2 font file copied to /tmp as a user-selected font
  const sourceFont = path.join(
    process.cwd(),
    'public/fonts/bundled/caveat-latin-400-normal.woff2'
  );
  const tmpFont = '/tmp/MyHandwritingTest.woff2';
  const tmpBadFont = '/tmp/CorruptSample.ttf';
  fs.copyFileSync(sourceFont, tmpFont);
  fs.writeFileSync(tmpBadFont, Buffer.from('NOT_A_REAL_FONT_FILE_123456'));

  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    viewport: {width: 1440, height: 900},
  });
  const page = await context.newPage();

  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('WebSocket') && !txt.includes('ws://')) {
        consoleErrors.push(`console.error: ${txt}`);
      }
    }
  });

  await page.goto(URL, {waitUntil: 'domcontentloaded', timeout: 30000});
  await page.waitForTimeout(1500);

  // Open Files / Settings drawer -> Settings tab
  const openDrawer = async () => {
    const filesBtn = page
      .locator('button')
      .filter({hasText: /Files|Library/i})
      .first();
    await filesBtn.click();
    await page.waitForTimeout(400);
    const settingsTab = page.locator('button').filter({hasText: /^Settings$/i}).first();
    await settingsTab.click();
    await page.waitForTimeout(400);
  };

  await openDrawer();

  // Scroll #settings-fonts-section into view
  const manager = page.locator('[data-testid="imported-fonts-manager"]');
  await manager.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);

  // 1. Test corrupt font rejection
  await page
    .locator('[data-testid="settings-import-font-input"]')
    .setInputFiles(tmpBadFont);
  await page.waitForTimeout(700);
  const badStatus = await page
    .locator('[data-testid="imported-fonts-status"]')
    .textContent();
  console.log('BAD_FILE_STATUS:', badStatus);
  if (!badStatus || !/could not load|unsupported|invalid/i.test(badStatus)) {
    throw new Error(`Expected corrupt file error, got: ${badStatus}`);
  }

  // 2. Test importing real font file
  await page
    .locator('[data-testid="settings-import-font-input"]')
    .setInputFiles(tmpFont);
  await page.waitForTimeout(1000);

  const goodStatus = await page
    .locator('[data-testid="imported-fonts-status"]')
    .textContent();
  console.log('IMPORT_STATUS:', goodStatus);

  const rows = page.locator('[data-imported-font-row^="custom:"]');
  const rowCount = await rows.count();
  console.log('IMPORTED_ROW_COUNT:', rowCount);
  if (rowCount !== 1) {
    throw new Error(`Expected 1 imported font row, got ${rowCount}`);
  }

  const fontId = await rows.first().getAttribute('data-imported-font-row');
  console.log('IMPORTED_FONT_ID:', fontId);

  // Check document.fonts registration
  const registeredFaces = await page.evaluate(() => {
    return Array.from(document.fonts)
      .filter((f) => f.family.includes('ff-custom-'))
      .map((f) => ({family: f.family, status: f.status}));
  });
  console.log('DOCUMENT_FONTS_CUSTOM:', JSON.stringify(registeredFaces));
  if (registeredFaces.length === 0 || registeredFaces[0].status !== 'loaded') {
    throw new Error('Custom font was not registered & loaded in document.fonts');
  }

  // 3. Click "Use" to set as app-wide default
  await page.locator(`[data-imported-font-use="${fontId}"]`).click();
  await page.waitForTimeout(400);

  const managerShot = path.join(OUT_DIR, 'custom_font_settings.png');
  await page.locator('#settings-fonts-section').scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({path: managerShot});
  console.log('SAVED:', managerShot);

  // Close drawer (use drawer X button inside the z-50 overlay)
  const closeDrawerBtn = page
    .locator('div.fixed.inset-0.z-50 button[aria-label*="Close" i]')
    .first();
  if (await closeDrawerBtn.isVisible().catch(() => false)) {
    await closeDrawerBtn.click();
    await page.waitForTimeout(300);
  }

  // Open Sample PDF if on home screen so the top Reader toolbar Aa button is visible
  const openSampleIfVisible = async () => {
    const sampleBtn = page
      .locator('button')
      .filter({hasText: /Sample PDF|Try Sample/i})
      .first();
    if (await sampleBtn.isVisible().catch(() => false)) {
      await sampleBtn.click();
      await page.waitForTimeout(1500);
    }
  };
  await openSampleIfVisible();

  // 4. Open top toolbar Font Picker (Aa) and verify Imported tab + row
  const aaBtn = page.locator('button[aria-label="Open Font & Text Style picker"]');
  const hasAa = await aaBtn.isVisible().catch(() => false);
  if (hasAa) {
    const aaTextBefore = await aaBtn.textContent();
    console.log('AA_BTN_BEFORE_RELOAD:', aaTextBefore?.trim());
    if (!aaTextBefore?.includes('Caveat Regular')) {
      throw new Error(`Expected Aa button to show Caveat Regular before reload, got: ${aaTextBefore}`);
    }
    await aaBtn.click();
  } else {
    console.log('AA_BTN_NOT_VISIBLE_OPENING_VIA_SHORTCUT');
    await page.keyboard.press('Alt+Shift+F');
  }
  await page.waitForTimeout(500);

  await page.locator('[data-font-category="custom"]').click();
  await page.waitForTimeout(300);
  const pickerRows = await page
    .locator('[data-font-picker="true"] [data-font-picker-row^="custom:"]')
    .count();
  console.log('PICKER_CUSTOM_ROWS:', pickerRows);
  if (pickerRows !== 1) {
    throw new Error(`Expected 1 custom font row in FontPicker, got ${pickerRows}`);
  }

  const pickerShot = path.join(OUT_DIR, 'custom_font_picker.png');
  await page.screenshot({path: pickerShot});
  console.log('SAVED:', pickerShot);

  // 5. FULL PAGE RELOAD to prove permanent IndexedDB persistence
  await page.reload({waitUntil: 'domcontentloaded', timeout: 30000});
  await page.waitForTimeout(1800);

  const facesAfterReload = await page.evaluate(() => {
    return Array.from(document.fonts)
      .filter((f) => f.family.includes('ff-custom-'))
      .map((f) => ({family: f.family, status: f.status}));
  });
  console.log('DOCUMENT_FONTS_AFTER_RELOAD:', JSON.stringify(facesAfterReload));
  if (facesAfterReload.length === 0 || facesAfterReload[0].status !== 'loaded') {
    throw new Error('Custom font did NOT persist & re-register after page reload');
  }

  if (await aaBtn.isVisible().catch(() => false)) {
    const aaTextAfter = await aaBtn.textContent();
    console.log('AA_BTN_AFTER_RELOAD:', aaTextAfter?.trim());
    if (!aaTextAfter?.includes('Caveat Regular')) {
      throw new Error(`Expected Aa button to show Caveat Regular after reload, got: ${aaTextAfter}`);
    }
  }

  // Verify Settings -> Fonts still lists it as Default
  await openDrawer();
  await page.locator('[data-testid="imported-fonts-manager"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rowsAfterReload = await page
    .locator('[data-imported-font-row^="custom:"]')
    .count();
  const useBtnText = await page
    .locator(`[data-imported-font-use="${fontId}"]`)
    .textContent();
  console.log('ROWS_AFTER_RELOAD:', rowsAfterReload, 'USE_BTN:', useBtnText?.trim());
  if (rowsAfterReload !== 1 || useBtnText?.trim() !== 'Default') {
    throw new Error('Imported font failed persistence check in Settings -> Fonts');
  }

  // 6. Test Delete
  await page.locator(`[data-imported-font-delete="${fontId}"]`).click();
  await page.waitForTimeout(700);
  const rowsAfterDelete = await page
    .locator('[data-imported-font-row^="custom:"]')
    .count();
  const facesAfterDelete = await page.evaluate(() => {
    return Array.from(document.fonts).filter((f) => f.family.includes('ff-custom-'))
      .length;
  });
  console.log(
    'AFTER_DELETE_ROWS:',
    rowsAfterDelete,
    'AFTER_DELETE_FACES:',
    facesAfterDelete
  );
  if (rowsAfterDelete !== 0 || facesAfterDelete !== 0) {
    throw new Error('Delete did not cleanly remove custom font');
  }

  // Verify console errors
  console.log('CONSOLE_ERRORS:', consoleErrors.length, consoleErrors);

  // Clean up temp files
  try {
    fs.unlinkSync(tmpFont);
    fs.unlinkSync(tmpBadFont);
  } catch {
    // ignore
  }

  await browser.close();

  if (consoleErrors.length > 0) {
    throw new Error(`Console/page errors detected: ${consoleErrors.join('; ')}`);
  }
  console.log('ALL_CUSTOM_FONT_TESTS_PASSED');
}

main().catch((err) => {
  console.error('TEST_FAILED:', err);
  process.exit(1);
});
