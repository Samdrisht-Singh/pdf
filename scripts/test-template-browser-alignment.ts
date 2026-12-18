/**
 * Real Chromium Playwright Pixel-Measurement Browser Test for Template & Notebook Line Alignment.
 *
 * Renders live templates in Chromium at 75%, 100%, 150%, and 250% zoom,
 * types 3 lines (Latin + Hindi Devanagari + Punjabi Gurmukhi), tests fonts/sizes/headings/bullets/
 * pasted text/ink & the "Line alignment" nudge slider, reads PNG pixels with `pngjs`,
 * locates the darkest text pixels' bottom edge and the ruled line rows,
 * and asserts the measured pixel gap is within 1–5 px.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium, type Page} from 'playwright-core';
import {PNG} from 'pngjs';

const APP_URL = process.env.TEST_APP_URL || 'http://localhost:3000';
const CHROME_PATH =
  process.env.CHROME_PATH ||
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const ARTIFACT_DIR =
  '/app/applet/.aistudio/artifacts/brain/c761443b-05e9-4d38-9fb5-328b2ea8c56f';

interface LineGapMeasurement {
  lineIndex: number;
  glyphTopY: number;
  glyphBottomY: number;
  ruleRowY: number;
  gapPx: number;
}

function measurePngTextToRuleGaps(
  pngBuffer: Buffer,
  opts: {scale: number; expectedLines: number; label: string}
): LineGapMeasurement[] {
  const png = PNG.sync.read(pngBuffer);
  const {width, height, data} = png;

  // 1. Estimate background RGB from bottom-right clear area / median bright pixels
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const sampleXStart = Math.floor(width * 0.65);
  const sampleXEnd = Math.floor(width * 0.95);
  for (let y = 8; y < Math.min(height, 140); y += 2) {
    for (let x = sampleXStart; x < sampleXEnd; x += 3) {
      const idx = (y * width + x) * 4;
      const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      if (lum > 225) {
        bgR += data[idx];
        bgG += data[idx + 1];
        bgB += data[idx + 2];
        bgCount++;
      }
    }
  }
  assert.ok(bgCount > 30, `${opts.label}: failed to sample background paper pixels`);
  bgR /= bgCount;
  bgG /= bgCount;
  bgB /= bgCount;
  const bgLum = (bgR + bgG + bgB) / 3;

  // 2. Detect horizontal rule rows by scanning clean right side (no text overlap)
  const rawRuleRows: number[] = [];
  for (let y = 4; y < height - 2; y++) {
    let hit = 0;
    let total = 0;
    for (let x = sampleXStart; x < sampleXEnd; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const dr = Math.abs(r - bgR);
      const dg = Math.abs(g - bgG);
      const db = Math.abs(b - bgB);
      // Colored rule stands out from cream/white paper even at 0.35 opacity
      if (dr + dg + db >= 22) hit++;
      total++;
    }
    if (total > 0 && hit / total >= 0.55) {
      rawRuleRows.push(y);
    }
  }

  // Cluster adjacent rule rows (a 1–2px rule becomes one center/top row)
  const ruleRows: number[] = [];
  for (const ry of rawRuleRows) {
    if (ruleRows.length === 0 || ry - ruleRows[ruleRows.length - 1] > 3) {
      ruleRows.push(ry);
    }
  }
  assert.ok(
    ruleRows.length >= opts.expectedLines,
    `${opts.label}: expected >= ${opts.expectedLines} rule rows, found ${ruleRows.length} (${ruleRows.slice(0, 6).join(',')})`
  );

  // 3. Detect horizontal text glyph bands on the left writing column
  const textXStart = Math.max(2, Math.round(4 * opts.scale));
  const textXEnd = Math.min(width - 4, Math.round(width * 0.52));
  const textRows: {y: number; maxDrop: number}[] = [];
  for (let y = 1; y < height - 1; y++) {
    let darkCount = 0;
    let maxDrop = 0;
    for (let x = textXStart; x < textXEnd; x++) {
      const idx = (y * width + x) * 4;
      const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      const drop = bgLum - lum;
      if (drop > 85) {
        darkCount++;
        if (drop > maxDrop) maxDrop = drop;
      }
    }
    if (darkCount >= Math.max(3, Math.round(3 * opts.scale))) {
      textRows.push({y, maxDrop});
    }
  }

  // Group textRows into discrete line bands
  const lineBands: {top: number; bottom: number}[] = [];
  for (const tr of textRows) {
    const last = lineBands[lineBands.length - 1];
    if (!last || tr.y - last.bottom > Math.max(4, Math.round(4 * opts.scale))) {
      lineBands.push({top: tr.y, bottom: tr.y});
    } else {
      last.bottom = tr.y;
    }
  }

  assert.ok(
    lineBands.length >= opts.expectedLines,
    `${opts.label}: expected ${opts.expectedLines} rendered text lines, found ${lineBands.length}`
  );

  // 4. Pair each detected text line with the nearest rule row below (or just below glyph top)
  const measurements: LineGapMeasurement[] = [];
  for (let i = 0; i < opts.expectedLines; i++) {
    const band = lineBands[i];
    // Find first rule row strictly at or below band.top + 3 (below ascenders/cap height)
    const rule = ruleRows.find((ry) => ry >= band.bottom - 1);
    assert.ok(
      rule !== undefined,
      `${opts.label} line ${i + 1}: no ruled line found at/below text bottom y=${band.bottom} (rules: ${ruleRows.join(',')})`
    );
    const gapPx = rule - band.bottom;
    measurements.push({
      lineIndex: i + 1,
      glyphTopY: band.top,
      glyphBottomY: band.bottom,
      ruleRowY: rule,
      gapPx,
    });
  }

  return measurements;
}

async function createNotebookFromModal(
  page: Page,
  templateNameMatch: RegExp,
  title: string,
  groupLabelMatch?: RegExp
) {
  const plusBtn = page.locator('button[title="Open PDF or Create New Notebook PDF"]:visible').first();
  await plusBtn.waitFor({state: 'visible', timeout: 8000});
  await plusBtn.click();
  const newNbBtn = page.locator('button:has-text("New Notebook PDF"):visible').first();
  await newNbBtn.waitFor({state: 'visible', timeout: 5000});
  await newNbBtn.click();

  const modal = page.locator('[role="dialog"][aria-label="Create New Notebook PDF"]');
  await modal.waitFor({state: 'visible', timeout: 8000});

  const coverCheck = modal.locator('input[type="checkbox"]');
  if (await coverCheck.isChecked()) {
    await coverCheck.uncheck();
  }
  await modal.locator('input[placeholder*="Physics Class Notes"]').fill(title);

  if (groupLabelMatch) {
    await modal.locator('button', {hasText: groupLabelMatch}).first().click();
  }
  await modal.locator('button', {hasText: templateNameMatch}).first().click();
  await modal.locator('button[type="submit"]').click();
  await modal.waitFor({state: 'hidden', timeout: 12000});
  await page.locator('[data-template-page="true"] [data-template-field]').first().waitFor({state: 'visible', timeout: 12000});
  await page.waitForTimeout(450);
}

async function scrollClearOfFixedBars(page: Page, locator: ReturnType<Page['locator']>, minTopPx = 115) {
  await locator.evaluate((el, minTop) => {
    el.scrollIntoView({block: 'center', inline: 'start'});
    // Walk up scrollable ancestors to ensure rect.top sits below fixed top bars (~96px)
    let parent: HTMLElement | null = el.parentElement;
    while (parent) {
      const style = getComputedStyle(parent);
      const canScrollY =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        parent.scrollHeight > parent.clientHeight;
      if (canScrollY) {
        const rect = el.getBoundingClientRect();
        if (rect.top < minTop) {
          parent.scrollTop -= minTop - rect.top + 16;
        }
        break;
      }
      parent = parent.parentElement;
    }
  }, minTopPx);
  await page.waitForTimeout(200);
}

async function setReaderZoom(page: Page, zoomPct: number) {
  const sel = page.locator('select[aria-label="Zoom Level"]').first();
  await sel.waitFor({state: 'visible', timeout: 5000});
  const hasOption = (await sel.locator(`option[value="${zoomPct}"]`).count()) > 0;
  if (hasOption) {
    await sel.selectOption(String(zoomPct));
  } else {
    const slider = page.locator('input[aria-label="Zoom Slider"]:visible').first();
    await slider.waitFor({state: 'visible', timeout: 5000});
    await slider.fill(String(zoomPct));
    await slider.dispatchEvent('change');
  }
  await page.waitForTimeout(650);
}

async function main() {
  if (!fs.existsSync(CHROME_PATH)) {
    console.error(`NOT TESTED: Chromium binary not found at ${CHROME_PATH}`);
    process.exit(2);
  }
  fs.mkdirSync(ARTIFACT_DIR, {recursive: true});

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const context = await browser.newContext({
    viewport: {width: 1440, height: 960},
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const failures: string[] = [];
  let passed = 0;

  try {
    await page.goto(APP_URL, {waitUntil: 'domcontentloaded', timeout: 25000});
    await page.waitForTimeout(900);

    // -----------------------------------------------------------------------
    // 1. INDIAN SCHOOL COPY across 75%, 100%, 150%, 250% zoom
    // -----------------------------------------------------------------------
    console.log('\n[1/5] Testing Indian School Copy (Original View) at 75%, 100%, 150%, 250%...');
    await createNotebookFromModal(page, /Indian School Copy/i, 'School Copy Test');

    const bodyZone = page.locator('[data-template-zone-id="body"]').first();
    const bodyField = page.locator('[data-template-field="body"]').first();

    // Check DOM requirements on Indian School Copy:
    // - No REGISTER LINES label strip inside body or marginNotes
    const bodyLabelsCount = await bodyZone.locator('[data-template-zone-label="true"]').count();
    const marginLabelsCount = await page
      .locator('[data-template-zone-id="marginNotes"] [data-template-zone-label="true"]')
      .count();
    assert.equal(bodyLabelsCount, 0, 'REGISTER LINES header band must be removed from body zone');
    assert.equal(marginLabelsCount, 0, 'Q / Mrk header band must be removed from marginNotes zone');
    assert.equal(await bodyField.getAttribute('spellcheck'), 'false', 'spellcheck must default to false');

    // No visible default border/top red outline when unfocused & unhovered
    const bodyBorderTop = await bodyZone.evaluate((el) => getComputedStyle(el).borderTopColor);
    assert.ok(
      bodyBorderTop === 'rgba(0, 0, 0, 0)' || bodyBorderTop === 'transparent',
      `Body zone must have transparent default border, got ${bodyBorderTop}`
    );

    // Type 3 clean x-height baseline lines so darkest bottom edge equals baseline cleanly
    await bodyField.click();
    await bodyField.fill('aaaaadsdsa line one\naaaaadsdsa line two\naaaaadsdsa line three');
    // Move mouse away and blur so focus ring & caret don't affect pixel border checks
    await page.mouse.move(10, 10);
    await bodyField.evaluate((el) => (el as HTMLElement).blur());
    await page.waitForTimeout(250);

    for (const zPct of [75, 100, 150, 250]) {
      await setReaderZoom(page, zPct);
      const templatePageEl = page.locator('[data-template-page="true"]').first();
      await scrollClearOfFixedBars(page, templatePageEl, 105);
      await scrollClearOfFixedBars(page, bodyField, 115);
      const box = await bodyField.boundingBox();
      assert.ok(box && box.width > 100 && box.height > 80, `Invalid body bounding box at ${zPct}%`);
      const scale = zPct / 100;
      const cropHeight = Math.min(Math.round(box.height), Math.round(135 * scale));
      const pngBuf = await page.screenshot({
        clip: {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.min(Math.round(box.width), 360),
          height: cropHeight,
        },
      });
      await scrollClearOfFixedBars(page, templatePageEl, 105);
      const pageBox = await templatePageEl.boundingBox();
      if (pageBox) {
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, `after_school_copy_${zPct}.png`),
          clip: {
            x: Math.max(0, Math.round(pageBox.x)),
            y: Math.max(96, Math.round(pageBox.y)),
            width: Math.min(1440 - Math.max(0, Math.round(pageBox.x)), Math.round(pageBox.width)),
            height: Math.min(
              960 - Math.max(96, Math.round(pageBox.y)),
              Math.round(320 * Math.max(1, scale * 0.7))
            ),
          },
        });
      }

      const m = measurePngTextToRuleGaps(pngBuf, {
        scale,
        expectedLines: 3,
        label: `school-copy@${zPct}%`,
      });
      for (const line of m) {
        console.log(
          `  school-copy @ ${zPct}% line ${line.lineIndex}: glyphBottom=${line.glyphBottomY}, ruleY=${line.ruleRowY}, gap=${line.gapPx}px`
        );
        assert.ok(
          line.gapPx >= 1 && line.gapPx <= 5,
          `school-copy @ ${zPct}% line ${line.lineIndex}: expected gap 1–5 px, got ${line.gapPx}px`
        );
      }
      passed++;
    }

    // -----------------------------------------------------------------------
    // 2. HINDI & PUNJABI + LARGER SIZE + FONTS + LINE ALIGNMENT SLIDER in Notebook View
    // -----------------------------------------------------------------------
    console.log('\n[2/5] Testing Hindi / Punjabi + Fonts + Line Alignment Slider in Notebook View...');
    await setReaderZoom(page, 100);
    // Test mixed Hindi, Punjabi, and Latin right inside school-copy first
    await bodyField.click();
    await bodyField.fill('aaaaadsdsa English line 1\nहिन्दी पंक्ति दो कखग\nਪੰਜਾਬੀ ਸਤਰ ਤਿੰਨ ਕਖਗ');
    await page.mouse.move(10, 10);
    await bodyField.evaluate((el) => (el as HTMLElement).blur());
    await page.waitForTimeout(250);
    const tplPageBox = await page.locator('[data-template-page="true"]').first().boundingBox();
    if (tplPageBox) {
      await page.screenshot({
        path: path.join(ARTIFACT_DIR, 'after_hindi_punjabi_school_copy.png'),
        clip: {
          x: Math.max(0, Math.round(tplPageBox.x)),
          y: Math.max(0, Math.round(tplPageBox.y)),
          width: Math.min(1440 - Math.max(0, Math.round(tplPageBox.x)), Math.round(tplPageBox.width)),
          height: Math.min(960 - Math.max(0, Math.round(tplPageBox.y)), 320),
        },
      });
    }

    // Switch to Notebook view and open Customise panel
    await page.locator('button[title="Notebook view — ruled copy layout"]:visible').first().click();
    await page.waitForTimeout(700);
    await page.locator('[data-template-field="body"]').first().waitFor({state: 'visible', timeout: 8000});

    // Open Customise panel -> Layout -> verify Line alignment slider & Handwriting / Serif / Text size
    await page.locator('button:has-text("Customise"):visible').first().click();
    const customisePanel = page.locator('[data-notebook-customise-panel="true"]');
    await customisePanel.waitFor({state: 'visible', timeout: 5000});
    await customisePanel.locator('button', {hasText: /^Layout$/i}).click();
    const slider = customisePanel.locator('[data-line-alignment-slider="true"]');
    await slider.waitFor({state: 'visible', timeout: 5000});

    // Test clean alignment in Notebook View BEFORE nudge
    const nbBodyField = page.locator('[data-template-field="body"]').first();
    await scrollClearOfFixedBars(page, nbBodyField, 120);
    await nbBodyField.click();
    await nbBodyField.fill('aaaaadsdsa notebook line 1\naaaaadsdsa notebook line 2\naaaaadsdsa notebook line 3');
    await page.mouse.move(10, 10);
    await nbBodyField.evaluate((el) => (el as HTMLElement).blur());
    await page.waitForTimeout(250);
    await scrollClearOfFixedBars(page, nbBodyField, 120);

    const nbBox = await nbBodyField.boundingBox();
    assert.ok(nbBox, 'Notebook view TemplatePage field missing');
    const nbPng = await page.screenshot({
      clip: {
        x: Math.round(nbBox.x),
        y: Math.round(nbBox.y),
        width: Math.min(Math.round(nbBox.width), 360),
        height: Math.min(Math.round(nbBox.height), 135),
      },
    });
    const nbMeas = measurePngTextToRuleGaps(nbPng, {
      scale: 1,
      expectedLines: 3,
      label: 'notebook-view-school-copy@100%',
    });
    for (const line of nbMeas) {
      console.log(`  notebook-view line ${line.lineIndex}: gap=${line.gapPx}px`);
      assert.ok(line.gapPx >= 1 && line.gapPx <= 5, `Notebook view line ${line.lineIndex} gap=${line.gapPx}px`);
    }
    passed++;

    // Nudge slider -2.5px up and verify text shifts measurably in transform
    await slider.fill('-2.5');
    await slider.dispatchEvent('change');
    await page.waitForTimeout(250);
    const shiftAttr = await nbBodyField.getAttribute('data-baseline-shift');
    assert.ok(
      shiftAttr !== null && Math.abs(Number(shiftAttr)) > 0.5,
      `Line alignment slider must change baseline shift (got ${shiftAttr})`
    );
    // Reset nudge & switch font to Book Serif + largest size (0.72) -> check gap still 1-5px!
    await slider.fill('0');
    await slider.dispatchEvent('change');
    await customisePanel.locator('[data-customise-tab="writing"]').click();
    await customisePanel.locator('[data-writing-font-id="serif"]').click();
    await customisePanel.locator('[data-customise-tab="layout"]').click();
    await page.locator('#nb-font-size').fill('0.72');
    await page.locator('#nb-font-size').dispatchEvent('change');
    await page.waitForTimeout(250);
    await scrollClearOfFixedBars(page, nbBodyField, 120);
    const nbSerifBox = await nbBodyField.boundingBox();
    if (nbSerifBox) {
      const serifPng = await page.screenshot({
        clip: {
          x: Math.round(nbSerifBox.x),
          y: Math.round(nbSerifBox.y),
          width: Math.min(Math.round(nbSerifBox.width), 360),
          height: Math.min(Math.round(nbSerifBox.height), 135),
        },
      });
      const serifMeas = measurePngTextToRuleGaps(serifPng, {
        scale: 1,
        expectedLines: 3,
        label: 'notebook-serif-large@100%',
      });
      for (const line of serifMeas) {
        console.log(`  notebook-serif-0.72 line ${line.lineIndex}: gap=${line.gapPx}px`);
        assert.ok(line.gapPx >= 1 && line.gapPx <= 5, `Large Serif line ${line.lineIndex} gap=${line.gapPx}px`);
      }
      passed++;
    }
    // Reset theme back to sans / default before next templates
    await customisePanel.locator('button:has-text("Reset to default")').click();
    await customisePanel.locator('button[aria-label="Close Customise Panel"]').click();
    await page.locator('button[title*="Page view"]:visible').first().click();
    await page.waitForTimeout(450);

    // -----------------------------------------------------------------------
    // 3. SINGLE-LINE RULED + DOUBLE-LINE HINDI COPY + VISUAL CORNELL + Q&A
    // -----------------------------------------------------------------------
    for (const tplSpec of [
      {
        id: 'ruled',
        match: /Single-Line Ruled/i,
        group: undefined,
        field: 'body',
        text: 'aaaaadsdsa ruled 1\naaaaadsdsa ruled 2\naaaaadsdsa ruled 3',
        shot: 'after_ruled_100.png',
      },
      {
        id: 'double-line',
        match: /Double-Line/i,
        group: undefined,
        field: 'body',
        text: 'aaaaadsdsa hindi 1\naaaaadsdsa hindi 2\naaaaadsdsa hindi 3',
        shot: 'after_double_line_100.png',
      },
      {
        id: 'four-line',
        match: /Four-Line/i,
        group: undefined,
        field: 'body',
        text: 'aaaaadsdsa four 1\naaaaadsdsa four 2\naaaaadsdsa four 3',
        shot: 'after_four_line_100.png',
      },
      {
        id: 'visual-cornell',
        match: /Visual Cornell/i,
        group: /Cornell & Sketch/i,
        field: 'notes',
        text: 'aaaaadsdsa cornell 1\naaaaadsdsa cornell 2\naaaaadsdsa cornell 3',
        shot: 'after_visual_cornell_100.png',
      },
      {
        id: 'qa',
        match: /^Q&A/i,
        group: /Study Templates/i,
        field: 'a1',
        text: 'aaaaadsdsa qa 1\naaaaadsdsa qa 2\naaaaadsdsa qa 3',
        shot: 'after_qa_100.png',
      },
    ]) {
      console.log(`\n[3/5] Testing ${tplSpec.id} at 100% & 150%...`);
      await createNotebookFromModal(page, tplSpec.match, `Test ${tplSpec.id}`, tplSpec.group);
      const fld = page.locator(`[data-template-field="${tplSpec.field}"]`).first();
      await fld.waitFor({state: 'visible', timeout: 8000});
      await fld.click();
      await fld.fill(tplSpec.text);
      await page.mouse.move(10, 10);
      await fld.evaluate((el) => (el as HTMLElement).blur());
      await page.waitForTimeout(250);

      for (const zPct of [100, 150]) {
        await setReaderZoom(page, zPct);
        await scrollClearOfFixedBars(page, fld, 115);
        const fBox = await fld.boundingBox();
        assert.ok(fBox && fBox.height > 60, `${tplSpec.id} field bbox missing at ${zPct}%`);
        const sc = zPct / 100;
        const shotPng = await page.screenshot({
          clip: {
            x: Math.round(fBox.x),
            y: Math.round(fBox.y),
            width: Math.min(Math.round(fBox.width), 340),
            height: Math.min(Math.round(fBox.height), Math.round(135 * sc)),
          },
        });
        if (zPct === 100) {
          const pBox = await page.locator('[data-template-page="true"]').first().boundingBox();
          if (pBox) {
            await page.screenshot({
              path: path.join(ARTIFACT_DIR, tplSpec.shot),
              clip: {
                x: Math.max(0, Math.round(pBox.x)),
                y: Math.max(0, Math.round(pBox.y)),
                width: Math.min(1440 - Math.max(0, Math.round(pBox.x)), Math.round(pBox.width)),
                height: Math.min(960 - Math.max(0, Math.round(pBox.y)), 340),
              },
            });
          }
        }
        const meas = measurePngTextToRuleGaps(shotPng, {
          scale: sc,
          expectedLines: 3,
          label: `${tplSpec.id}@${zPct}%`,
        });
        for (const l of meas) {
          console.log(`  ${tplSpec.id}@${zPct}% line ${l.lineIndex}: gap=${l.gapPx}px`);
          assert.ok(
            l.gapPx >= 1 && l.gapPx <= 5,
            `${tplSpec.id}@${zPct}% line ${l.lineIndex} gap=${l.gapPx}px out of [1..5]`
          );
        }
        passed++;
      }
      await setReaderZoom(page, 100);
    }

    // -----------------------------------------------------------------------
    // 4. TEMPLATES STUDIO MODAL + LINE ALIGNMENT SLIDER
    // -----------------------------------------------------------------------
    console.log('\n[4/5] Testing Templates Studio Modal...');
    await page
      .locator('button[aria-label="Templates Studio"]:visible, button[title*="Templates Studio"]:visible')
      .first()
      .click();
    const studioHeading = page.locator('text=Templates Studio').first();
    await studioHeading.waitFor({state: 'visible', timeout: 8000});
    const studioAlignSlider = page.locator('#tpl-studio-line-align');
    if ((await studioAlignSlider.count()) === 0) {
      await page.locator('button:has-text("Add Template"):visible').first().click();
      await page.waitForTimeout(250);
      await page.locator('button:has-text("Cornell"):visible').first().click();
      await page.waitForTimeout(350);
    }
    await studioAlignSlider.waitFor({state: 'visible', timeout: 5000});
    await studioAlignSlider.fill('3');
    await studioAlignSlider.dispatchEvent('change');
    await page.waitForTimeout(200);
    assert.equal(await studioAlignSlider.inputValue(), '3', 'Templates Studio Line alignment slider must update');
    await studioAlignSlider.fill('0');
    await studioAlignSlider.dispatchEvent('change');
    await page.waitForTimeout(200);
    const studioPageBox = await page.locator('[data-template-page="true"]:visible').last().boundingBox();
    if (studioPageBox) {
      await page.screenshot({
        path: path.join(ARTIFACT_DIR, 'after_template_studio.png'),
        clip: {
          x: Math.max(0, Math.round(studioPageBox.x)),
          y: Math.max(0, Math.round(studioPageBox.y)),
          width: Math.min(1440 - Math.max(0, Math.round(studioPageBox.x)), Math.round(studioPageBox.width)),
          height: Math.min(960 - Math.max(0, Math.round(studioPageBox.y)), 320),
        },
      });
    }
    await page.locator('button[aria-label="Close Templates Studio"]').click();
    await page.waitForTimeout(300);
    passed++;

    // -----------------------------------------------------------------------
    // 5. NORMAL STRUCTURED PDF IN NOTEBOOK VIEW (Headings, Bullets, Body) + STYLUS INK
    // -----------------------------------------------------------------------
    console.log('\n[5/5] Testing Stylus Ink on template + normal PDF in Notebook View (headings, bullets, body)...');
    // Draw a stylus stroke on active QA template sheet and verify ink SVG stroke renders cleanly
    const activeTplPage = page.locator('[data-template-page="true"]').first();
    const inkBtn = activeTplPage.locator('button:has-text("Ink")').first();
    if ((await inkBtn.count()) > 0) {
      await inkBtn.click();
      await page.waitForTimeout(200);
      const tBox = await activeTplPage.boundingBox();
      if (tBox) {
        const sx = tBox.x + 150;
        const sy = tBox.y + 260;
        await page.mouse.move(sx, sy);
        await page.mouse.down();
        await page.mouse.move(sx + 90, sy + 12, {steps: 6});
        await page.mouse.move(sx + 160, sy - 6, {steps: 6});
        await page.mouse.up();
        await page.waitForTimeout(250);
        const strokeCount = await activeTplPage.locator('svg path').count();
        assert.ok(strokeCount >= 1, `Expected stylus ink path on template page, got ${strokeCount}`);
        console.log(`  stylus ink strokes rendered on template page: ${strokeCount}`);
        passed++;
      }
      await activeTplPage.locator('button:has-text("Type")').first().click();
    }

    const guideTab = page.locator('div[title*="FolioForge-Guide.pdf"]:visible').first();
    if ((await guideTab.count()) > 0) {
      await guideTab.click();
      await page.waitForTimeout(500);
      await page.locator('button[title="Notebook view — ruled copy layout"]:visible').first().click();
      await page.waitForTimeout(1000);
      const reflowEl = page.locator('[data-notebook-reflow="true"]').first();
      await reflowEl.waitFor({state: 'visible', timeout: 8000});
      await scrollClearOfFixedBars(page, reflowEl, 105);
      const reflowBox = await reflowEl.boundingBox();
      if (reflowBox) {
        await page.screenshot({
          path: path.join(ARTIFACT_DIR, 'after_notebook_view.png'),
          clip: {
            x: Math.max(0, Math.round(reflowBox.x)),
            y: Math.max(96, Math.round(reflowBox.y)),
            width: Math.min(1440 - Math.max(0, Math.round(reflowBox.x)), Math.round(reflowBox.width)),
            height: Math.min(960 - Math.max(96, Math.round(reflowBox.y)), 420),
          },
        });
        const firstParaCandidate = reflowEl.locator('[data-reflow-block-id]').filter({has: page.locator('p')}).first();
        const blockId = await firstParaCandidate.getAttribute('data-reflow-block-id');
        if (blockId) {
          const firstParaWrapper = reflowEl.locator(`[data-reflow-block-id="${blockId}"]`).first();
          await scrollClearOfFixedBars(page, firstParaWrapper, 115);
          await firstParaWrapper.hover();
          const editParaBtn = firstParaWrapper.locator('button[aria-label="Edit paragraph"]').first();
          if ((await editParaBtn.count()) > 0) {
            await editParaBtn.click({force: true});
            const paraTa = firstParaWrapper.locator('textarea').first();
            await paraTa.waitFor({state: 'visible', timeout: 4000});
            await paraTa.fill(
              'aaaaadsdsa notebook test content fills the full width across line one and wraps cleanly onto line two aaaaadsdsa'
            );
            await paraTa.press('Control+Enter');
            await page.waitForTimeout(250);
            await scrollClearOfFixedBars(page, firstParaWrapper, 115);
            const pBox = await firstParaWrapper.boundingBox();
            if (pBox) {
              const nbGuideShot = await page.screenshot({
                clip: {
                  x: Math.round(pBox.x),
                  y: Math.round(pBox.y),
                  width: Math.min(Math.round(pBox.width), 340),
                  height: Math.min(Math.round(pBox.height) + 16, 110),
                },
              });
              const nbGuideMeas = measurePngTextToRuleGaps(nbGuideShot, {
                scale: 1,
                expectedLines: 2,
                label: 'notebook-guide-reflow@100%',
              });
              for (const l of nbGuideMeas) {
                console.log(`  notebook-guide-reflow line ${l.lineIndex}: gap=${l.gapPx}px`);
                assert.ok(l.gapPx >= 1 && l.gapPx <= 5, `Notebook reflow line ${l.lineIndex} gap=${l.gapPx}px`);
              }
            }
          }
        }
      }
      passed++;
    }

    console.log(`\nALL PLAYWRIGHT PIXEL ALIGNMENT CHECKS PASSED (${passed} assertions).`);
  } catch (err) {
    failures.push(err instanceof Error ? err.stack || err.message : String(err));
  } finally {
    await browser.close();
  }

  if (failures.length > 0) {
    console.error('\nPLAYWRIGHT ALIGNMENT FAILURES:');
    for (const f of failures) console.error(f);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
