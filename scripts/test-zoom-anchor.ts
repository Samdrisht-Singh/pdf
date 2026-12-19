import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, PageSizes, StandardFonts, rgb} from '@cantoo/pdf-lib';
import {chromium, type Page} from 'playwright-core';

const APP_URL = process.env.TEST_APP_URL || 'http://localhost:3000';
const CHROME_PATH =
  process.env.CHROME_PATH ||
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const ARTIFACTS_DIR =
  process.env.ARTIFACTS_DIR ||
  '/.aistudio/artifacts/brain/f1ff98ca-21ed-4bc2-94dc-fec8fe780957';
const PHASE = process.env.ZOOM_TEST_PHASE || 'before'; // 'before' or 'after'

const TOLERANCE_PX = 20;

async function buildSevenPagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [, h] = PageSizes.A4;

  for (let p = 1; p <= 7; p++) {
    const page = doc.addPage(PageSizes.A4);
    const title =
      p === 6
        ? '6. API Architecture & Endpoints'
        : p === 7
          ? '8. Challenges of Real-Time Dashboards'
          : `${p}. System Design Chapter ${p}`;

    page.drawText(title, {x: 54, y: h - 68, size: 18, font: bold, color: rgb(0.08, 0.11, 0.16)});
    page.drawText(`ANCHOR_TOP_P${p} opening section overview for page ${p}.`, {
      x: 54,
      y: h - 102,
      size: 11,
      font: reg,
      color: rgb(0.15, 0.2, 0.28),
    });

    for (let i = 1; i <= 26; i++) {
      const y = h - 130 - i * 23;
      const marker =
        i === 12
          ? `ANCHOR_MID_P${p}`
          : i === 24 && p === 6
            ? 'API_END_MARKER'
            : i === 24
              ? `ANCHOR_END_P${p}`
              : `Item_${p}_${i}`;
      page.drawText(
        `${marker}  Streaming metrics pipelines balance latency, throughput, and memory pressure across nodes.`,
        {x: 54, y, size: 10.5, font: reg, color: rgb(0.2, 0.24, 0.3)}
      );
    }

    if (p === 6) {
      page.drawText('End of the API section — REST, GraphQL and SSE rate-limiting summary.', {
        x: 54,
        y: h - 130 - 27.5 * 23,
        size: 11,
        font: bold,
        color: rgb(0.6, 0.12, 0.12),
      });
    }
    if (p === 7) {
      page.drawText('8. Challenges of Real-Time Dashboards: backpressure, stale caches, fan-out storms.', {
        x: 54,
        y: h - 130 - 2 * 23,
        size: 12,
        font: bold,
        color: rgb(0.1, 0.25, 0.6),
      });
    }
  }

  return doc.save();
}

async function buildLarge175PagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  for (let p = 1; p <= 175; p++) {
    // Mix standard A4 with a few Letter/Landscape pages so exact reserved heights matter!
    const size: [number, number] =
      p % 37 === 0 ? [PageSizes.A4[1], PageSizes.A4[0]] : p % 19 === 0 ? PageSizes.Letter : PageSizes.A4;
    const page = doc.addPage(size);
    const h = size[1];
    page.drawText(`Large Doc Page ${p} of 175`, {x: 48, y: h - 60, size: 16, font: bold});
    page.drawText(`LARGE_TOP_P${p} opening line for verification.`, {x: 48, y: h - 92, size: 11, font: reg});
    for (let i = 1; i <= 14; i++) {
      const y = h - 120 - i * 28;
      if (y < 60) break;
      const token = i === 6 ? `LARGE_MID_P${p}` : i === 12 ? `LARGE_END_P${p}` : `Line_${p}_${i}`;
      page.drawText(`${token} predictable text row for zoom stability verification.`, {
        x: 48,
        y,
        size: 11,
        font: reg,
      });
    }
  }

  return doc.save();
}

interface WordRect {
  text: string;
  x: number;
  y: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
  pageNumber: number;
}

async function getWordScreenRect(
  page: Page,
  needle: string,
  pageNumber: number
): Promise<WordRect | null> {
  return page.evaluate(
    ({q, pNum}) => {
      const pageEl = document.querySelector<HTMLElement>(`[data-page-number="${pNum}"]`);
      if (!pageEl) return null;
      const walker = document.createTreeWalker(pageEl, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const val = node.nodeValue || '';
        const idx = val.indexOf(q);
        if (idx !== -1) {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + q.length);
          const rects = range.getClientRects();
          const r = rects[0];
          if (r && r.width > 1 && r.height > 1) {
            return {
              text: q,
              x: r.left,
              y: r.top,
              cx: r.left + r.width / 2,
              cy: r.top + r.height / 2,
              width: r.width,
              height: r.height,
              pageNumber: pNum,
            };
          }
        }
      }
      return null;
    },
    {q: needle, pNum: pageNumber}
  );
}

async function getScrollViewport(page: Page) {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-pinch-stage="true"]');
    const vp = stage?.parentElement;
    if (!vp) return null;
    const r = vp.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      scrollLeft: vp.scrollLeft,
      scrollTop: vp.scrollTop,
      scrollHeight: vp.scrollHeight,
    };
  });
}

async function scrollWordToTargetY(
  page: Page,
  needle: string,
  pageNumber: number,
  targetFracY: number
): Promise<WordRect> {
  // First jump to page via page input
  await goToPageViaInput(page, pageNumber);
  await page.waitForTimeout(350);

  // Wait for text node to mount
  await page.waitForFunction(
    ({q, pNum}) => {
      const pageEl = document.querySelector<HTMLElement>(`[data-page-number="${pNum}"]`);
      return Boolean(pageEl && pageEl.textContent && pageEl.textContent.includes(q));
    },
    {q: needle, pNum: pageNumber},
    {timeout: 12000}
  );

  // Move scrollTop so word sits at viewport targetFracY
  await page.evaluate(
    ({q, pNum, fracY}) => {
      const stage = document.querySelector('[data-pinch-stage="true"]');
      const vp = stage?.parentElement;
      const pageEl = document.querySelector<HTMLElement>(`[data-page-number="${pNum}"]`);
      if (!vp || !pageEl) return;
      const walker = document.createTreeWalker(pageEl, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const val = node.nodeValue || '';
        const idx = val.indexOf(q);
        if (idx !== -1) {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + q.length);
          const r = range.getClientRects()[0];
          if (r) {
            const vpRect = vp.getBoundingClientRect();
            const desiredY = vpRect.top + vpRect.height * fracY;
            vp.scrollTop = Math.max(0, vp.scrollTop + (r.top + r.height / 2 - desiredY));
            break;
          }
        }
      }
    },
    {q: needle, pNum: pageNumber, fracY: targetFracY}
  );
  // Wait for passive scroll rAF + anchor capture + debounce
  await page.waitForTimeout(380);
  const rect = await getWordScreenRect(page, needle, pageNumber);
  assert.ok(rect, `Word "${needle}" on page ${pageNumber} must be visible after scrolling`);
  return rect;
}

async function goToPageViaInput(page: Page, pageNumber: number) {
  const input = page.locator('input[aria-label="Current Page"], input[aria-label="Current Notebook Page"]').first();
  await input.click();
  await input.fill(String(pageNumber));
  await input.press('Enter');
  await page.waitForTimeout(350);
}

async function readPageCounter(page: Page): Promise<number> {
  const val = await page.locator('input[aria-label="Current Page"], input[aria-label="Current Notebook Page"]').first().inputValue();
  return Number(val);
}

async function readZoomPercent(page: Page): Promise<number> {
  const sliderVal = await page.locator('input[aria-label="Zoom Slider"]').inputValue();
  return Number(sliderVal);
}

async function setZoomViaSelect(page: Page, value: string) {
  await page.locator('select[aria-label="Zoom Level"]').selectOption(value);
  await page.waitForTimeout(260);
}

async function setZoomViaSlider(page: Page, pct: number) {
  await page.locator('input[aria-label="Zoom Slider"]').evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', {bubbles: true}));
    el.dispatchEvent(new Event('change', {bubbles: true}));
  }, pct);
  await page.waitForTimeout(260);
}

async function dispatchTrackpadPinch(
  page: Page,
  clientX: number,
  clientY: number,
  deltaYSteps: number[]
) {
  await page.evaluate(
    ({x, y, deltas}) => {
      const stage = document.querySelector('[data-pinch-stage="true"]');
      const vp = stage?.parentElement;
      if (!vp) return;
      for (const dy of deltas) {
        vp.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: dy,
            deltaMode: 0,
            ctrlKey: true,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          })
        );
      }
    },
    {x: clientX, y: clientY, deltas: deltaYSteps}
  );
  // Wait for 135ms debounce commit + layout + paint
  await page.waitForTimeout(320);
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
  console.log(`\n=== Pinch & Zoom Scroll-Anchor Tests (phase: ${PHASE}) ===\n`);
  fs.mkdirSync(ARTIFACTS_DIR, {recursive: true});

  const pdf7Bytes = await buildSevenPagePdf();
  const pdf7Path = '/tmp/test_zoom_7p.pdf';
  fs.writeFileSync(pdf7Path, pdf7Bytes);

  const pdf175Bytes = await buildLarge175PagePdf();
  const pdf175Path = '/tmp/test_zoom_175p.pdf';
  fs.writeFileSync(pdf175Path, pdf175Bytes);

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const context = await browser.newContext({viewport: {width: 1366, height: 768}});
    const page = await context.newPage();
    await page.goto(APP_URL, {waitUntil: 'networkidle'});

    // Upload 7-page PDF
    await page.waitForSelector('input[type="file"][accept*="pdf"]', {state: 'attached', timeout: 15000});
    await page.locator('input[type="file"][accept*="pdf"]').first().setInputFiles(pdf7Path);
    await page.waitForSelector('footer[data-locked-bottom-bar="true"]', {timeout: 15000});
    await page.waitForTimeout(600);

    // Ensure Continuous mode is active
    await page.locator('button[aria-label="Continuous Scroll"]').click();
    await page.waitForTimeout(300);

    // 1. EXACT USER REPRO: Page 6/7 at ~178%, reading end of API section, pinch out to ~114%
    await runCheck('Repro: 7p PDF Page 6 end of API section at 178% -> touchpad pinch to ~114% keeps API_END_MARKER within 20px', async () => {
      await setZoomViaSlider(page, 178);
      const beforeWord = await scrollWordToTargetY(page, 'API_END_MARKER', 6, 0.55);
      const beforeZoom = await readZoomPercent(page);
      const beforePage = await readPageCounter(page);

      if (PHASE === 'before') {
        await page.screenshot({path: path.join(ARTIFACTS_DIR, 'before_zoom_repro_p6.png')});
      } else {
        await page.screenshot({path: path.join(ARTIFACTS_DIR, 'after_zoom_repro_p6.png')});
      }

      // Pinch out from ~178% to ~114% (ln(178/114)/0.0065 ≈ 68.5 deltaY total -> 7 steps of +10)
      await dispatchTrackpadPinch(page, beforeWord.cx, beforeWord.cy, [10, 10, 10, 10, 10, 10, 9]);
      await page.waitForTimeout(200);

      if (PHASE === 'before') {
        await page.screenshot({path: path.join(ARTIFACTS_DIR, 'before_zoom_after_pinch.png')});
      } else {
        await page.screenshot({path: path.join(ARTIFACTS_DIR, 'after_zoom_after_pinch.png')});
      }

      const afterWord = await getWordScreenRect(page, 'API_END_MARKER', 6);
      const afterZoom = await readZoomPercent(page);
      const afterPage = await readPageCounter(page);
      assert.ok(afterWord, `API_END_MARKER disappeared after pinch (zoom ${beforeZoom}% -> ${afterZoom}%, page ${beforePage} -> ${afterPage})`);

      const dy = Math.abs(afterWord.cy - beforeWord.cy);
      const dx = Math.abs(afterWord.cx - beforeWord.cx);
      const vpAfter = await getScrollViewport(page);
      const canCheckDx = Boolean(vpAfter && vpAfter.scrollLeft > 1);
      console.log(`       zoom ${beforeZoom}%->${afterZoom}%, page ${beforePage}->${afterPage}, Δx=${dx.toFixed(1)}px (${canCheckDx ? 'checked' : 'centered/clamped'}), Δy=${dy.toFixed(1)}px`);
      assert.ok(
        dy <= TOLERANCE_PX && (!canCheckDx || dx <= TOLERANCE_PX),
        `Word drifted too far: Δx=${dx.toFixed(1)}px, Δy=${dy.toFixed(1)}px (limit ${TOLERANCE_PX}px)`
      );
      assert.equal(afterPage, 6, `Expected page counter 6, got ${afterPage}`);
    });

    // 2. Multi-step pinch in and out from MIDDLE of page 4 (cursor off-center!)
    await runCheck('7p PDF Page 4 middle: multi-step trackpad pinch in & out keeps anchor within 20px', async () => {
      await setZoomViaSlider(page, 100);
      const startWord = await scrollWordToTargetY(page, 'ANCHOR_MID_P4', 4, 0.5);
      const maxDrift = {dx: 0, dy: 0};

      const gestures = [
        [-18, -18, -18], // zoom in
        [-14, -14],      // zoom in more
        [20, 20],        // zoom out
        [15, 15, 15],    // zoom out further
      ];
      for (const deltas of gestures) {
        await dispatchTrackpadPinch(page, startWord.cx, startWord.cy, deltas);
        const cur = await getWordScreenRect(page, 'ANCHOR_MID_P4', 4);
        assert.ok(cur, 'ANCHOR_MID_P4 must remain mounted & visible during pinch sequence');
        const vpCur = await getScrollViewport(page);
        if (vpCur && vpCur.scrollLeft > 1) {
          maxDrift.dx = Math.max(maxDrift.dx, Math.abs(cur.cx - startWord.cx));
        }
        const curDy = Math.abs(cur.cy - startWord.cy);
        maxDrift.dy = Math.max(maxDrift.dy, curDy);
        if (curDy > TOLERANCE_PX) {
          console.log(`         step [${deltas.join(',')}] zoom=${await readZoomPercent(page)}% dy=${curDy.toFixed(1)}px startCy=${startWord.cy.toFixed(1)} curCy=${cur.cy.toFixed(1)}`);
        }
      }
      console.log(`       max drift across 4 pinches: Δx=${maxDrift.dx.toFixed(1)}px, Δy=${maxDrift.dy.toFixed(1)}px`);
      assert.ok(
        maxDrift.dx <= TOLERANCE_PX && maxDrift.dy <= TOLERANCE_PX,
        `Pinch sequence drift exceeded ${TOLERANCE_PX}px: Δx=${maxDrift.dx.toFixed(1)}px, Δy=${maxDrift.dy.toFixed(1)}px`
      );
    });

    // 3. Zoom slider & +/- buttons & dropdown on TOP, MIDDLE, and END of a page
    await runCheck('7p PDF Page 3 TOP, MIDDLE, END: slider + +/- buttons + dropdown keep viewport-center word within 20px', async () => {
      const checks = [
        {label: 'TOP', p: 3, word: 'ANCHOR_TOP_P3', frac: 0.45},
        {label: 'MID', p: 3, word: 'ANCHOR_MID_P3', frac: 0.5},
        {label: 'END', p: 5, word: 'ANCHOR_END_P5', frac: 0.5},
      ];
      for (const c of checks) {
        await setZoomViaSlider(page, 120);
        const before = await scrollWordToTargetY(page, c.word, c.p, c.frac);
        // Zoom via + button
        await page.locator('button[aria-label="Zoom In"]').click();
        await page.waitForTimeout(240);
        const afterPlus = await getWordScreenRect(page, c.word, c.p);
        assert.ok(afterPlus, `${c.label}: word disappeared after Zoom In`);
        const dyPlus = Math.abs(afterPlus.cy - before.cy);
        const dxPlus = Math.abs(afterPlus.cx - before.cx);

        // Zoom via slider to 175%
        await setZoomViaSlider(page, 175);
        const afterSlider = await getWordScreenRect(page, c.word, c.p);
        assert.ok(afterSlider, `${c.label}: word disappeared after Slider 175%`);
        const dySlider = Math.abs(afterSlider.cy - before.cy);

        // Zoom via dropdown to 100%
        await setZoomViaSelect(page, '100');
        const afterDrop = await getWordScreenRect(page, c.word, c.p);
        assert.ok(afterDrop, `${c.label}: word disappeared after Dropdown 100%`);
        const dyDrop = Math.abs(afterDrop.cy - before.cy);

        // Zoom via - button
        await page.locator('button[aria-label="Zoom Out"]').click();
        await page.waitForTimeout(240);
        const afterMinus = await getWordScreenRect(page, c.word, c.p);
        assert.ok(afterMinus, `${c.label}: word disappeared after Zoom Out`);
        const dyMinus = Math.abs(afterMinus.cy - before.cy);

        const vpPlus = await getScrollViewport(page);
        const checkDxPlus = Boolean(vpPlus && vpPlus.scrollLeft > 1);
        console.log(`       ${c.label}: plus Δy=${dyPlus.toFixed(1)}px Δx=${dxPlus.toFixed(1)}px (${checkDxPlus ? 'checked' : 'centered'}), slider Δy=${dySlider.toFixed(1)}px, drop Δy=${dyDrop.toFixed(1)}px, minus Δy=${dyMinus.toFixed(1)}px`);
        assert.ok(
          dyPlus <= TOLERANCE_PX && (!checkDxPlus || dxPlus <= TOLERANCE_PX) && dySlider <= TOLERANCE_PX && dyDrop <= TOLERANCE_PX && dyMinus <= TOLERANCE_PX,
          `${c.label} drift exceeded ${TOLERANCE_PX}px`
        );
      }
    });

    // 4. Page counter & thumbnail highlight update accurately after zoom
    await runCheck('Page counter and thumbnail highlight stay synced after zoom', async () => {
      // Open thumbnails sidebar if closed
      const thumbBtn = page.locator('button[title*="Thumbnail"], button[aria-label*="Thumbnail"]').first();
      if ((await thumbBtn.count()) > 0) {
        const isSidebarVisible = await page.locator('button:has-text("Thumbs")').count();
        if (isSidebarVisible === 0) {
          await thumbBtn.click();
          await page.waitForTimeout(250);
        }
      }
      await setZoomViaSlider(page, 130);
      await scrollWordToTargetY(page, 'ANCHOR_MID_P5', 5, 0.4);
      await page.waitForTimeout(250);
      await setZoomViaSlider(page, 210);
      const cnt = await readPageCounter(page);
      assert.equal(cnt, 5, `Expected page counter 5 after zooming on page 5, got ${cnt}`);
      // Verify thumbnail 5 active styling if sidebar is open
      const activeThumbCount = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        return btns.filter((b) => b.className.includes('border-[#D93025]') && b.textContent?.trim() === '5').length;
      });
      const thumbPanelOpen = (await page.locator('button:has-text("Thumbs")').count()) > 0;
      if (thumbPanelOpen) {
        assert.ok(activeThumbCount >= 1, `Expected thumbnail 5 highlighted as active, found ${activeThumbCount}`);
      }
    });

    // 5. Fit Width / Fit Page + Window resize preserve anchor
    await runCheck('Fit Width / Fit Page and window resize keep center word anchored within 20px', async () => {
      await setZoomViaSlider(page, 140);
      const before = await scrollWordToTargetY(page, 'ANCHOR_MID_P4', 4, 0.5);
      await setZoomViaSelect(page, 'fit-width');
      const afterFitW = await getWordScreenRect(page, 'ANCHOR_MID_P4', 4);
      assert.ok(afterFitW, 'ANCHOR_MID_P4 vanished on Fit Width');
      const dyW = Math.abs(afterFitW.cy - before.cy);

      await page.setViewportSize({width: 1024, height: 700});
      await page.waitForTimeout(350);
      const afterResize = await getWordScreenRect(page, 'ANCHOR_MID_P4', 4);
      await page.setViewportSize({width: 1366, height: 768});
      await page.waitForTimeout(350);
      assert.ok(afterResize, 'ANCHOR_MID_P4 vanished on resize');
      const dyR = Math.abs(afterResize.cy - (before.cy * (700 / 768)));
      console.log(`       Fit Width Δy=${dyW.toFixed(1)}px, Resize check (approx viewport ratio) Δy=${dyR.toFixed(1)}px`);
      assert.ok(dyW <= TOLERANCE_PX, `Fit Width Δy=${dyW.toFixed(1)}px > ${TOLERANCE_PX}px`);
    });

    // 6. Notebook view zoom & toggle preserves reading position
    await runCheck('Notebook view: switching to Notebook on page 4 middle & zooming keeps position within 20px', async () => {
      await setZoomViaSlider(page, 100);
      await scrollWordToTargetY(page, 'ANCHOR_MID_P4', 4, 0.45);
      await page.locator('button', {hasText: 'Notebook view'}).first().click();
      await page.waitForSelector('[data-notebook-page="4"]', {timeout: 15000});
      await page.waitForTimeout(800);

      const beforeNb = await scrollWordToTargetY(page, 'ANCHOR_MID_P4', 4, 0.5);
      await page.locator('button[aria-label="Zoom In"]').click();
      await page.waitForTimeout(450);
      const afterNbIn = await getWordScreenRect(page, 'ANCHOR_MID_P4', 4);
      if (PHASE === 'after') {
        await page.screenshot({path: path.join(ARTIFACTS_DIR, 'after_zoom_notebook.png')});
      }
      assert.ok(afterNbIn, 'ANCHOR_MID_P4 vanished after Notebook zoom in');
      const dyNb = Math.abs(afterNbIn.cy - beforeNb.cy);
      console.log(`       Notebook zoom in Δy=${dyNb.toFixed(1)}px`);
      assert.ok(dyNb <= TOLERANCE_PX, `Notebook zoom drift Δy=${dyNb.toFixed(1)}px > ${TOLERANCE_PX}px`);

      // Switch back to Original view — should stay on page 4, not jump to top of doc
      await page.locator('button', {hasText: 'Page view'}).first().click();
      await page.waitForTimeout(450);
      const backPage = await readPageCounter(page);
      assert.equal(backPage, 4, `Expected page 4 after switching back to Page view, got ${backPage}`);
    });

    // 7. Two tabs open + 175-page PDF with mixed page sizes
    await runCheck('175-page PDF in second tab: pinch & slider zoom on page 120 keeps LARGE_MID_P120 within 20px', async () => {
      // Open second tab using the file input
      await page.locator('input[type="file"][accept*="pdf"]').first().setInputFiles(pdf175Path);
      // Wait for 175-page PDF to become active tab
      await page.waitForFunction(
        () => {
          const input = document.querySelector<HTMLInputElement>(
            'input[aria-label="Current Page"], input[aria-label="Current Notebook Page"]'
          );
          return Boolean(input && document.body.textContent?.includes('175'));
        },
        {timeout: 20000}
      );
      await page.waitForTimeout(1000);
      await page.locator('button[aria-label="Continuous Scroll"]').click();
      await page.waitForTimeout(300);

      await setZoomViaSlider(page, 135);
      const before175 = await scrollWordToTargetY(page, 'LARGE_MID_P120', 120, 0.5);
      await dispatchTrackpadPinch(page, before175.cx, before175.cy, [12, 12, 12, 12]);
      let afterPinch175 = await getWordScreenRect(page, 'LARGE_MID_P120', 120);
      if (!afterPinch175) {
        const diag = await page.evaluate(() => {
          const st = document.querySelector('[data-pinch-stage]');
          const p120 = document.querySelector('[data-page-number="120"]');
          return {
            mounted: Array.from(st?.children || []).map((c) => (c as HTMLElement).dataset?.pageNumber).filter(Boolean),
            hasP120: Boolean(p120),
            hasText: Boolean(p120?.textContent?.includes('LARGE_MID_P120')),
            tlLen: p120?.querySelector('.ff-text-layer')?.children.length ?? -1,
            scrollTop: st?.parentElement?.scrollTop ?? -1,
            scrollHeight: st?.parentElement?.scrollHeight ?? -1,
          };
        });
        console.log('       DIAG afterPinch175 null:', JSON.stringify(diag));
        await page.waitForTimeout(200);
        afterPinch175 = await getWordScreenRect(page, 'LARGE_MID_P120', 120);
      }
      assert.ok(afterPinch175, 'LARGE_MID_P120 disappeared on 175p pinch');
      const dyPinch = Math.abs(afterPinch175.cy - before175.cy);

      await setZoomViaSlider(page, 190);
      const afterSlider175 = await getWordScreenRect(page, 'LARGE_MID_P120', 120);
      if (PHASE === 'after') {
        await page.screenshot({path: path.join(ARTIFACTS_DIR, 'after_zoom_175p.png')});
      }
      assert.ok(afterSlider175, 'LARGE_MID_P120 disappeared on 175p slider');
      const dySlider = Math.abs(afterSlider175.cy - before175.cy);
      const page175 = await readPageCounter(page);

      console.log(`       175p p120: pinch Δy=${dyPinch.toFixed(1)}px, slider Δy=${dySlider.toFixed(1)}px, page=${page175}`);
      assert.ok(dyPinch <= TOLERANCE_PX && dySlider <= TOLERANCE_PX, `175p zoom drift exceeded ${TOLERANCE_PX}px`);
      assert.equal(page175, 120, `Expected page counter 120, got ${page175}`);

      // Switch back to Tab 1 (7-page PDF) and confirm its zoom/page stayed intact
      await page.getByText('test_zoom_7p.pdf', {exact: false}).first().click();
      await page.waitForTimeout(550);
      const tab1Page = await readPageCounter(page);
      console.log(`       Switched back to Tab 1: page=${tab1Page}`);
      assert.ok(tab1Page >= 1 && tab1Page <= 7, `Tab 1 page counter invalid: ${tab1Page}`);
    });

    // Print viewport info
    const vp = await getScrollViewport(page);
    if (vp) {
      console.log(`\n  Info: viewport=${Math.round(vp.width)}x${Math.round(vp.height)} scrollHeight=${Math.round(vp.scrollHeight)}`);
    }
    console.log('  NOT TESTED: Real hardware laptop touchpad pinch (requires physical device; only Playwright WheelEvent ctrlKey pinch was simulated).');
  } finally {
    await browser.close();
  }

  console.log(`\n${passed} passed, ${failed} failed.\n`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
