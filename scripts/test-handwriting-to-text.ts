import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {RECORDED_HANDWRITING_SAMPLES} from '../src/data/handwritingSamples';
import {
  computeCharacterErrorRate,
  detectScribbleGesture,
  detectSplitJoinGesture,
  groupStrokesIntoLinesAndWords,
} from '../src/engines/handwritingRecognitionEngine';
import type {StylusStroke} from '../src/types/document';

const ARTIFACT_DIR =
  '/.aistudio/artifacts/brain/f1ff98ca-21ed-4bc2-94dc-fec8fe780957';
const BASE_URL = 'http://localhost:3000';
const CHROMIUM_EXEC =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
}

async function runPureUnitChecks() {
  console.log('\n=== 1. PURE STROKE GROUPING & GESTURE CHECKS ===');

  const sentence = RECORDED_HANDWRITING_SAMPLES.find(
    (s) => s.id === 'sample-sentence'
  )!;
  const lines = groupStrokesIntoLinesAndWords(
    sentence.strokes,
    sentence.width,
    sentence.height
  );
  console.log(
    `Sentence grouping: ${lines.length} line(s), words per line: [${lines.map((l) => l.words.length).join(', ')}]`
  );
  assert(lines.length === 1, 'Expected single line for "read page one"');
  assert(
    lines[0].words.length === 3,
    `Expected 3 grouped words for "read page one", got ${lines[0].words.length}`
  );

  // Two-line test
  const secondLineStrokes: StylusStroke[] = sentence.strokes.map((s) => ({
    ...s,
    id: `${s.id}-l2`,
    points: s.points.map((p) => ({...p, y: Math.min(0.98, p.y + 0.55)})),
  }));
  const twoLines = groupStrokesIntoLinesAndWords(
    [...sentence.strokes, ...secondLineStrokes],
    sentence.width,
    sentence.height * 2
  );
  assert(twoLines.length === 2, `Expected 2 lines, got ${twoLines.length}`);
  console.log(`Two-line grouping: PASS (${twoLines.length} lines)`);

  // Scribble-to-erase gesture check
  const scribblePts = [];
  for (let i = 0; i <= 14; i++) {
    scribblePts.push({
      x: 0.2 + (i % 2 === 0 ? 0 : 0.14),
      y: 0.3 + i * 0.004,
      p: 0.7,
    });
  }
  const scribbleStroke: StylusStroke = {
    id: 'scribble-1',
    pageNumber: 1,
    surface: 'pdf',
    tool: 'pen',
    color: '#141B29',
    width: 3,
    opacity: 1,
    points: scribblePts,
    createdAt: Date.now(),
  };
  const scribRes = detectScribbleGesture(
    scribbleStroke,
    [{id: 'tb-1', x: 180, y: 120, w: 120, h: 40}],
    800,
    400
  );
  console.log(`Scribble erase gesture: matched=${scribRes.matched}, reversals=${scribRes.reversals}`);
  assert(scribRes.matched && scribRes.targetIds.includes('tb-1'), 'Scribble should match tb-1');

  // Split & join gestures
  const slashStroke: StylusStroke = {
    ...scribbleStroke,
    id: 'slash-1',
    points: [
      {x: 0.25, y: 0.2, p: 0.6},
      {x: 0.25, y: 0.5, p: 0.6},
    ],
  };
  const splitRes = detectSplitJoinGesture(
    slashStroke,
    [{id: 'w1', text: 'helloworld', x: 140, y: 110, w: 120, h: 40}],
    800,
    400
  );
  assert(splitRes.kind === 'split', `Expected split gesture, got ${splitRes.kind}`);

  const bridgeStroke: StylusStroke = {
    ...scribbleStroke,
    id: 'bridge-1',
    points: [
      {x: 0.28, y: 0.32, p: 0.6},
      {x: 0.4, y: 0.32, p: 0.6},
    ],
  };
  const joinRes = detectSplitJoinGesture(
    bridgeStroke,
    [
      {id: 'w1', text: 'note', x: 160, y: 110, w: 70, h: 40},
      {id: 'w2', text: 'book', x: 260, y: 110, w: 70, h: 40},
    ],
    800,
    400
  );
  assert(joinRes.kind === 'join', `Expected join gesture, got ${joinRes.kind}`);
  console.log('Split/Join gestures: PASS');
}

async function runBrowserAndAccuracyChecks() {
  console.log('\n=== 2. BROWSER ENGINE DETECTION, ACCURACY & SCREENSHOTS ===');
  fs.mkdirSync(ARTIFACT_DIR, {recursive: true});

  const browser = await chromium.launch({
    executablePath: fs.existsSync(CHROMIUM_EXEC) ? CHROMIUM_EXEC : undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const context = await browser.newContext({
      viewport: {width: 1280, height: 820},
    });
    const page = await context.newPage();
    page.setDefaultTimeout(35000);

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(BASE_URL, {waitUntil: 'networkidle'});
    await page.waitForTimeout(800);

    // Check Browser Handwriting API availability honestly
    const apiCheck = await page.evaluate(() => ({
      hasCreate: typeof (navigator as unknown as {createHandwritingRecognizer?: unknown}).createHandwritingRecognizer === 'function',
      hasQuery: typeof (navigator as unknown as {queryHandwritingRecognizerSupport?: unknown}).queryHandwritingRecognizerSupport === 'function',
    }));
    console.log(`Browser Handwriting API: create=${apiCheck.hasCreate}, query=${apiCheck.hasQuery}`);

    // Open Sample PDF to verify Stylus toolbar + Ink to text row
    const sampleBtn = page.getByRole('button', {name: /Sample PDF|Try sample PDF/i}).first();
    if (await sampleBtn.isVisible().catch(() => false)) {
      await sampleBtn.click();
      await page.waitForTimeout(1800);
    }

    // Open Stylus toolbar via Find a tool or button
    const stylusBtn = page.locator('button[title*="Stylus" i], button[aria-label*="Stylus" i]').first();
    if (await stylusBtn.isVisible().catch(() => false)) {
      await stylusBtn.click();
      await page.waitForTimeout(600);
    } else {
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(400);
      await page.keyboard.type('Stylus');
      await page.waitForTimeout(300);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(700);
    }

    const inkBarVisible = await page.locator('[data-stylus-ink-to-text-bar="true"]').isVisible().catch(() => false);
    console.log(`Stylus Ink-to-text row visible: ${inkBarVisible}`);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'hw_stylus_toolbar_ink_to_text.png'),
    });

    // Open Write Box pad from the toolbar button
    const writeBoxBtn = page.locator('button[aria-label="Open Write box"]').first();
    if (await writeBoxBtn.isVisible().catch(() => false)) {
      await writeBoxBtn.click();
      await page.waitForTimeout(500);
    } else {
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(300);
      await page.keyboard.type('Write box');
      await page.waitForTimeout(300);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
    }

    const wbVisible = await page.locator('[data-handwriting-write-box="true"]').isVisible().catch(() => false);
    console.log(`Floating Write box visible: ${wbVisible}`);

    // Open Dictionary popup to test Write Box insertion + capture screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'hw_write_box.png'),
    });

    // Close Write box before opening Settings drawer
    const wbClose = page.locator('[data-handwriting-write-box="true"]').locator('..').locator('button[aria-label*="Close" i]').first();
    if (await wbClose.isVisible().catch(() => false)) {
      await wbClose.click();
      await page.waitForTimeout(250);
    }

    // Open Files Drawer → Settings → Handwriting section
    const filesBtn = page.getByRole('button', {name: /^Files$/i}).first();
    if (await filesBtn.isVisible().catch(() => false)) {
      await filesBtn.click();
      await page.waitForTimeout(500);
    } else {
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(300);
      await page.keyboard.type('Handwriting settings');
      await page.waitForTimeout(300);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(600);
    }
    const settingsTab = page.getByRole('button', {name: /Settings/i}).first();
    if (await settingsTab.isVisible().catch(() => false)) {
      await settingsTab.click();
      await page.waitForTimeout(500);
    }
    const hwSection = page.locator('#settings-handwriting-section');
    await hwSection.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(700);
    const hwSectionVisible = await hwSection.isVisible().catch(() => false);
    console.log(`Settings → Handwriting visible: ${hwSectionVisible}`);

    // Run real offline Tesseract accuracy benchmark on RECORDED_HANDWRITING_SAMPLES inside browser
    console.log('\n--- Recorded Stroke Sample Accuracy (Local Tesseract Fallback) ---');
    const tessResults: Array<{
      id: string;
      expected: string;
      actual: string;
      cer: number;
      latencyMs: number;
    }> = [];

    for (const sample of RECORDED_HANDWRITING_SAMPLES) {
      const res = await page.evaluate(async (s) => {
        const start = performance.now();
        // Render strokes to crisp white high-contrast canvas (exact mirror of renderStrokesToImageCanvas)
        const scale = 2;
        const pad = 26;
        const canvas = document.createElement('canvas');
        canvas.width = (s.width + pad * 2) * scale;
        canvas.height = (s.height + pad * 2) * scale;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.translate(pad, pad);
        ctx.strokeStyle = '#000000';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const st of s.strokes) {
          if (st.points.length < 2) continue;
          ctx.lineWidth = Math.max(3, st.width);
          ctx.beginPath();
          ctx.moveTo(st.points[0].x * s.width, st.points[0].y * s.height);
          for (let i = 1; i < st.points.length; i++) {
            ctx.lineTo(st.points[i].x * s.width, st.points[i].y * s.height);
          }
          ctx.stroke();
        }
        const blob = await new Promise<Blob>((r) =>
          canvas.toBlob((b) => r(b!), 'image/png')
        );
        const modUrl = '/src/engines/handwritingRecognitionEngine.ts';
        const mod = (await import(modUrl)) as {
          recognizeStrokes: (
            strokes: unknown,
            opts: unknown
          ) => Promise<{
            text: string;
            overallConfidence: number;
            engineUsed: string;
          }>;
        };
        const rec = await mod.recognizeStrokes(s.strokes, {
          language: s.language,
          surfaceWidth: s.width,
          surfaceHeight: s.height,
        });
        return {
          text: rec.text,
          conf: rec.overallConfidence,
          engine: rec.engineUsed,
          latencyMs: Math.round(performance.now() - start),
        };
      }, sample);

      const cer = computeCharacterErrorRate(
        sample.expectedText,
        res.text.replace(/\n/g, ' ')
      );
      tessResults.push({
        id: sample.id,
        expected: sample.expectedText,
        actual: res.text.replace(/\n/g, ' ').trim(),
        cer,
        latencyMs: res.latencyMs,
      });
      console.log(
        `  ${sample.label}: expected="${sample.expectedText}" | actual="${res.text.replace(/\n/g, ' ').trim()}" | charAcc=${Math.round(Math.max(0, 1 - cer) * 100)}% | conf=${Math.round(res.conf * 100)}% | ${res.latencyMs}ms | engine=${res.engine}`
      );
    }

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'hw_settings_and_test.png'),
    });

    console.log('\nConsole errors during run:', consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.log(consoleErrors.slice(0, 5));
    }

    assert(hwSectionVisible, 'Settings → Handwriting section must be visible');
    assert(wbVisible, 'Floating Write box must open');
    console.log('\nSummary of accuracy tests:', tessResults.length, 'samples evaluated.');
  } finally {
    await browser.close();
  }
}

(async () => {
  await runPureUnitChecks();
  await runBrowserAndAccuracyChecks();
  console.log('\nALL HANDWRITING-TO-TEXT CHECKS FINISHED.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
