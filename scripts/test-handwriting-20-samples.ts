import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright-core';

const OUT_DIR = '.after_shots';
mkdirSync(OUT_DIR, {recursive: true});

const BASE_URL = 'http://127.0.0.1:3000';

// Helper types matching app StylusStroke
interface Pt {
  x: number;
  y: number;
  p: number;
  t?: number;
}
interface Stroke {
  id: string;
  pageNumber: number;
  surface: 'pdf' | 'notebook';
  tool: 'pen';
  color: string;
  width: number;
  opacity: number;
  inputType: 'stylus' | 'mouse';
  points: Pt[];
  createdAt: number;
}

// Crisp block-print vector stroke definitions normalized inside [0..1] x [0..1] cell
const GLYPHS: Record<string, Array<Array<[number, number]>>> = {
  A: [[[0.05, 0.95], [0.5, 0.05], [0.95, 0.95]], [[0.22, 0.62], [0.78, 0.62]]],
  B: [[[0.1, 0.05], [0.1, 0.95]], [[0.1, 0.05], [0.72, 0.05], [0.85, 0.25], [0.72, 0.48], [0.1, 0.48]], [[0.1, 0.48], [0.78, 0.48], [0.9, 0.72], [0.78, 0.95], [0.1, 0.95]]],
  C: [[[0.88, 0.18], [0.55, 0.05], [0.22, 0.2], [0.1, 0.5], [0.22, 0.82], [0.55, 0.95], [0.88, 0.82]]],
  D: [[[0.12, 0.05], [0.12, 0.95]], [[0.12, 0.05], [0.65, 0.1], [0.88, 0.35], [0.88, 0.65], [0.65, 0.9], [0.12, 0.95]]],
  E: [[[0.15, 0.05], [0.15, 0.95]], [[0.15, 0.05], [0.85, 0.05]], [[0.15, 0.5], [0.72, 0.5]], [[0.15, 0.95], [0.85, 0.95]]],
  F: [[[0.15, 0.05], [0.15, 0.95]], [[0.15, 0.05], [0.85, 0.05]], [[0.15, 0.5], [0.72, 0.5]]],
  G: [[[0.86, 0.18], [0.52, 0.05], [0.18, 0.22], [0.1, 0.52], [0.2, 0.82], [0.55, 0.95], [0.86, 0.8], [0.86, 0.54], [0.52, 0.54]]],
  H: [[[0.15, 0.05], [0.15, 0.95]], [[0.85, 0.05], [0.85, 0.95]], [[0.15, 0.5], [0.85, 0.5]]],
  I: [[[0.25, 0.05], [0.75, 0.05]], [[0.5, 0.05], [0.5, 0.95]], [[0.25, 0.95], [0.75, 0.95]]],
  K: [[[0.15, 0.05], [0.15, 0.95]], [[0.85, 0.08], [0.18, 0.52], [0.88, 0.95]]],
  L: [[[0.18, 0.05], [0.18, 0.95], [0.86, 0.95]]],
  M: [[[0.1, 0.95], [0.1, 0.05], [0.5, 0.6], [0.9, 0.05], [0.9, 0.95]]],
  N: [[[0.14, 0.95], [0.14, 0.05], [0.86, 0.95], [0.86, 0.05]]],
  O: [[[0.5, 0.05], [0.82, 0.2], [0.9, 0.5], [0.82, 0.82], [0.5, 0.95], [0.18, 0.82], [0.1, 0.5], [0.18, 0.2], [0.5, 0.05]]],
  P: [[[0.15, 0.95], [0.15, 0.05], [0.72, 0.05], [0.88, 0.25], [0.72, 0.5], [0.15, 0.5]]],
  R: [[[0.15, 0.95], [0.15, 0.05], [0.72, 0.05], [0.88, 0.25], [0.72, 0.5], [0.15, 0.5]], [[0.48, 0.5], [0.88, 0.95]]],
  S: [[[0.84, 0.16], [0.5, 0.05], [0.16, 0.18], [0.16, 0.4], [0.5, 0.5], [0.84, 0.62], [0.84, 0.84], [0.5, 0.95], [0.15, 0.82]]],
  T: [[[0.08, 0.05], [0.92, 0.05]], [[0.5, 0.05], [0.5, 0.95]]],
  U: [[[0.14, 0.05], [0.14, 0.7], [0.3, 0.92], [0.7, 0.92], [0.86, 0.7], [0.86, 0.05]]],
  W: [[[0.05, 0.05], [0.24, 0.95], [0.5, 0.38], [0.76, 0.95], [0.95, 0.05]]],
  '0': [[[0.5, 0.05], [0.8, 0.2], [0.86, 0.5], [0.8, 0.82], [0.5, 0.95], [0.2, 0.82], [0.14, 0.5], [0.2, 0.2], [0.5, 0.05]]],
  '1': [[[0.3, 0.25], [0.52, 0.05], [0.52, 0.95]], [[0.25, 0.95], [0.8, 0.95]]],
  '2': [[[0.18, 0.24], [0.5, 0.05], [0.82, 0.22], [0.8, 0.44], [0.16, 0.95], [0.86, 0.95]]],
  '3': [[[0.2, 0.16], [0.55, 0.05], [0.84, 0.24], [0.56, 0.48], [0.86, 0.72], [0.55, 0.95], [0.18, 0.82]]],
  '4': [[[0.72, 0.95], [0.72, 0.05], [0.12, 0.65], [0.9, 0.65]]],
  '5': [[[0.82, 0.05], [0.2, 0.05], [0.18, 0.46], [0.65, 0.44], [0.86, 0.68], [0.62, 0.95], [0.18, 0.84]]],
  '6': [[[0.78, 0.1], [0.42, 0.06], [0.16, 0.35], [0.16, 0.78], [0.48, 0.95], [0.82, 0.82], [0.82, 0.56], [0.48, 0.46], [0.16, 0.6]]],
  '7': [[[0.14, 0.06], [0.88, 0.06], [0.38, 0.95]]],
  '8': [[[0.5, 0.48], [0.22, 0.34], [0.24, 0.14], [0.5, 0.05], [0.76, 0.14], [0.78, 0.34], [0.5, 0.48], [0.16, 0.68], [0.22, 0.88], [0.5, 0.95], [0.78, 0.88], [0.84, 0.68], [0.5, 0.48]]],
  '9': [[[0.82, 0.46], [0.5, 0.54], [0.18, 0.42], [0.18, 0.18], [0.5, 0.05], [0.82, 0.2], [0.82, 0.7], [0.56, 0.95], [0.22, 0.88]]],
  // Simple lowercase approximations (spaced)
  c: [[[0.82, 0.44], [0.5, 0.36], [0.2, 0.5], [0.18, 0.78], [0.5, 0.95], [0.82, 0.84]]],
  a: [[[0.76, 0.48], [0.45, 0.36], [0.18, 0.55], [0.22, 0.86], [0.52, 0.95], [0.78, 0.78]], [[0.78, 0.38], [0.78, 0.95]]],
  t: [[[0.46, 0.12], [0.46, 0.84], [0.64, 0.95], [0.82, 0.88]], [[0.2, 0.38], [0.76, 0.38]]],
  n: [[[0.2, 0.36], [0.2, 0.95]], [[0.2, 0.52], [0.45, 0.36], [0.78, 0.48], [0.78, 0.95]]],
  o: [[[0.5, 0.36], [0.8, 0.52], [0.8, 0.82], [0.5, 0.95], [0.2, 0.82], [0.2, 0.52], [0.5, 0.36]]],
  e: [[[0.2, 0.66], [0.82, 0.66], [0.78, 0.44], [0.5, 0.36], [0.22, 0.5], [0.22, 0.82], [0.52, 0.95], [0.82, 0.84]]],
  s: [[[0.78, 0.44], [0.48, 0.36], [0.2, 0.46], [0.22, 0.6], [0.76, 0.72], [0.76, 0.88], [0.46, 0.95], [0.18, 0.86]]],
};

function interpolatePolyline(
  raw: Array<[number, number]>,
  jitterPx = 0,
  seed = 1
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return (s / 233280 - 0.5) * 2;
  };
  for (let i = 0; i < raw.length - 1; i++) {
    const [x0, y0] = raw[i];
    const [x1, y1] = raw[i + 1];
    const steps = 4;
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      out.push([
        x0 + (x1 - x0) * f + rand() * jitterPx,
        y0 + (y1 - y0) * f + rand() * jitterPx,
      ]);
    }
  }
  const last = raw[raw.length - 1];
  out.push([last[0], last[1]]);
  return out;
}

function buildTextStrokes(
  text: string,
  opts: {
    surfaceW: number;
    surfaceH: number;
    startX: number;
    startY: number;
    cellW: number;
    cellH: number;
    gapPx: number;
    slantDeg?: number;
    jitter?: number;
    baselineSlopeDeg?: number;
    inputType: 'stylus' | 'mouse';
    pauseBetweenWordsMs?: number;
    seed?: number;
  }
): Stroke[] {
  const strokes: Stroke[] = [];
  const slantTan = Math.tan(((opts.slantDeg ?? 0) * Math.PI) / 180);
  const slopeTan = Math.tan(((opts.baselineSlopeDeg ?? 0) * Math.PI) / 180);
  let cursorX = opts.startX;
  let t = 0;
  let idIdx = 0;

  for (const ch of text) {
    if (ch === ' ') {
      cursorX += opts.cellW * 0.72;
      t += opts.pauseBetweenWordsMs ?? 950;
      continue;
    }
    const def = GLYPHS[ch];
    if (!def) continue;
    const baseOffsetY = (cursorX - opts.startX) * slopeTan;

    for (const poly of def) {
      const dense = interpolatePolyline(
        poly,
        opts.jitter ?? 0,
        (opts.seed ?? 1) + idIdx * 17
      );
      const pts: Pt[] = dense.map(([nx, ny]) => {
        const px = cursorX + nx * opts.cellW + (1 - ny) * opts.cellH * slantTan;
        const py = opts.startY + baseOffsetY + ny * opts.cellH;
        t += 14;
        return {
          x: Math.max(0.01, Math.min(0.99, px / opts.surfaceW)),
          y: Math.max(0.01, Math.min(0.99, py / opts.surfaceH)),
          p: opts.inputType === 'stylus' ? 0.65 : 0.5,
          t,
        };
      });
      strokes.push({
        id: `s-${opts.seed ?? 1}-${idIdx++}`,
        pageNumber: 1,
        surface: 'pdf',
        tool: 'pen',
        color: '#141B29',
        width: 3.2,
        opacity: 0.96,
        inputType: opts.inputType,
        points: pts,
        createdAt: Date.now(),
      });
      t += 65;
    }
    cursorX += opts.cellW + opts.gapPx;
  }
  return strokes;
}

// Render Devanagari glyph strokes via offscreen canvas fallback in browser later (for Hindi print samples)
interface SampleDef {
  id: string;
  expected: string;
  category: string;
  language: 'eng' | 'hin';
  inputType: 'stylus' | 'mouse';
  slantDeg?: number;
  jitter?: number;
  baselineSlopeDeg?: number;
  hindiText?: string;
}

const SAMPLES: SampleDef[] = [
  // 5 Neat block print (EN)
  {id: 'neat-1', expected: 'HELLO', category: 'Neat block print (EN)', language: 'eng', inputType: 'stylus'},
  {id: 'neat-2', expected: 'BOOK', category: 'Neat block print (EN)', language: 'eng', inputType: 'mouse'},
  {id: 'neat-3', expected: 'NOTE', category: 'Neat block print (EN)', language: 'eng', inputType: 'stylus'},
  {id: 'neat-4', expected: 'TEST', category: 'Neat block print (EN)', language: 'eng', inputType: 'mouse'},
  {id: 'neat-5', expected: 'DATA', category: 'Neat block print (EN)', language: 'eng', inputType: 'stylus'},
  // 4 Digits
  {id: 'dig-1', expected: '2026', category: 'Digits', language: 'eng', inputType: 'stylus'},
  {id: 'dig-2', expected: '48', category: 'Digits', language: 'eng', inputType: 'mouse'},
  {id: 'dig-3', expected: '731', category: 'Digits', language: 'eng', inputType: 'stylus'},
  {id: 'dig-4', expected: '905', category: 'Digits', language: 'eng', inputType: 'mouse'},
  // 3 Slanted writing (16°–22°)
  {id: 'slant-1', expected: 'HELLO', category: 'Slanted / quick writing', language: 'eng', inputType: 'stylus', slantDeg: 18},
  {id: 'slant-2', expected: 'NOTE', category: 'Slanted / quick writing', language: 'eng', inputType: 'stylus', slantDeg: 21},
  {id: 'slant-3', expected: 'BOOK', category: 'Slanted / quick writing', language: 'eng', inputType: 'mouse', slantDeg: 16},
  // 3 Quick / shaky / tilted baseline
  {id: 'quick-1', expected: 'DATA', category: 'Slanted / quick writing', language: 'eng', inputType: 'mouse', jitter: 0.035, baselineSlopeDeg: 4},
  {id: 'quick-2', expected: 'TEST', category: 'Slanted / quick writing', language: 'eng', inputType: 'stylus', jitter: 0.03, slantDeg: 12},
  {id: 'quick-3', expected: 'READ', category: 'Slanted / quick writing', language: 'eng', inputType: 'mouse', jitter: 0.04, baselineSlopeDeg: -5},
  // 3 Lowercase & multi-word sentence
  {id: 'low-1', expected: 'cat', category: 'Lowercase / sentence', language: 'eng', inputType: 'stylus'},
  {id: 'low-2', expected: 'note', category: 'Lowercase / sentence', language: 'eng', inputType: 'mouse'},
  {id: 'sent-1', expected: 'NO NOTE', category: 'Lowercase / sentence', language: 'eng', inputType: 'stylus'},
  // 2 Hindi print (Devanagari — generated from local bundled Noto Sans Devanagari strokes/raster)
  {id: 'hin-1', expected: 'नमस्ते', category: 'Hindi print (Devanagari)', language: 'hin', inputType: 'stylus', hindiText: 'नमस्ते'},
  {id: 'hin-2', expected: 'किताब', category: 'Hindi print (Devanagari)', language: 'hin', inputType: 'stylus', hindiText: 'किताब'},
];

async function main() {
  const executablePath =
    '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const context = await browser.newContext({
    viewport: {width: 1280, height: 820},
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const consoleErrors: string[] = [];
  const externalRequests: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('request', (req) => {
    const u = req.url();
    if (/^https?:\/\//.test(u) && !u.startsWith(BASE_URL)) {
      externalRequests.push(u);
    }
  });

  await page.goto(BASE_URL, {waitUntil: 'domcontentloaded'});
  await page.waitForTimeout(1600);

  // Open a sample PDF / Study Notebook so Reader & Stylus bar are active
  const sampleBtn = page.getByRole('button', {name: /Study Notebook|Try Sample/i}).first();
  if ((await sampleBtn.count()) > 0) {
    await sampleBtn.click();
    await page.waitForTimeout(1500);
  } else {
    const openSample = page.getByText(/Sample|Notebook/i).first();
    if ((await openSample.count()) > 0) {
      await openSample.click();
      await page.waitForTimeout(1500);
    }
  }

  // 1) Run the 20-sample benchmark directly through the real app engine inside Chromium!
  console.log('--- Running 20-sample handwriting benchmark ---');
  const prebuiltSamples = SAMPLES.map((s, idx) => ({
    ...s,
    strokes: s.hindiText
      ? []
      : buildTextStrokes(s.expected, {
          surfaceW: 640,
          surfaceH: 220,
          startX: 60,
          startY: 70,
          cellW: 36,
          cellH: 52,
          gapPx: 14,
          slantDeg: s.slantDeg,
          jitter: s.jitter,
          baselineSlopeDeg: s.baselineSlopeDeg,
          inputType: s.inputType,
          seed: idx + 1,
        }),
  }));

  const benchResults = await page.evaluate(async (samples) => {
    // @ts-ignore Vite runtime import
    const eng = await import('/src/engines/handwritingRecognitionEngine.ts');
    // @ts-ignore Vite runtime import
    const neaten = await import('/src/engines/handwritingNeatenEngine.ts');

    const report = await eng.detectHandwritingEngines();
    const out: Array<{
      id: string;
      category: string;
      inputType: string;
      expected: string;
      actual: string;
      conf: number;
      cer: number;
      exact: boolean;
      latencyMs: number;
      slantDetectedDeg: number;
    }> = [];

    for (const s of samples) {
      let strokes = s.strokes;
      // For Hindi print samples, synthesize high-contrast raster ink strokes from bundled Devanagari font
      // or mark cleanly via Tesseract direct call on rendered local Devanagari glyph canvas
      if (s.hindiText) {
        const c = document.createElement('canvas');
        c.width = 480;
        c.height = 140;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#000000';
        ctx.font = 'bold 68px "Noto Sans Devanagari", sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.hindiText, 36, 72);

        // Trace horizontal ink runs as authentic stylus strokes so it goes through the FULL stroke pipeline!
        const img = ctx.getImageData(0, 0, c.width, c.height).data;
        const traceStrokes: typeof strokes = [];
        for (let y = 0; y < c.height; y += 3) {
          let runStart = -1;
          for (let x = 0; x < c.width; x++) {
            const lum = img[(y * c.width + x) * 4];
            if (lum < 140) {
              if (runStart < 0) runStart = x;
            } else if (runStart >= 0) {
              traceStrokes.push({
                id: `hin-${s.id}-${y}-${runStart}`,
                pageNumber: 1,
                surface: 'pdf',
                tool: 'pen',
                color: '#141B29',
                width: 3,
                opacity: 1,
                inputType: 'stylus',
                points: [
                  {x: runStart / c.width, y: y / c.height, p: 0.7, t: y * 2},
                  {x: (x - 1) / c.width, y: y / c.height, p: 0.7, t: y * 2 + 5},
                ],
                createdAt: Date.now(),
              });
              runStart = -1;
            }
          }
        }
        strokes = traceStrokes;
      }

      const slantDeg = Math.round(
        (neaten.estimateSlantAngleRad(strokes, 640, 220) * 180) / Math.PI
      );
      const res = await eng.recognizeStrokes(strokes, {
        language: s.language,
        surfaceWidth: 640,
        surfaceHeight: 220,
      });
      const actual = (res.text || '').replace(/\s+/g, ' ').trim();
      const cer = eng.computeCharacterErrorRate(s.expected, actual);
      const exact =
        actual.toLowerCase().replace(/\s+/g, ' ') ===
        s.expected.toLowerCase().replace(/\s+/g, ' ');
      out.push({
        id: s.id,
        category: s.category,
        inputType: s.inputType,
        expected: s.expected,
        actual,
        conf: Math.round(res.overallConfidence * 100),
        cer: Math.round(cer * 100),
        exact,
        latencyMs: res.latencyMs,
        slantDetectedDeg: slantDeg,
      });
    }

    return {
      activeEngine: report.activeEngineLabel,
      hasStrongEngine: report.hasStrongEngine,
      browserApiSupported: report.browserApiSupported,
      results: out,
    };
  }, prebuiltSamples);

  console.log('ACTIVE_ENGINE:', benchResults.activeEngine);
  console.log('HAS_STRONG_ENGINE:', benchResults.hasStrongEngine);
  console.log('BROWSER_API_SUPPORTED:', benchResults.browserApiSupported);
  for (const r of benchResults.results) {
    console.log(
      `  [${r.exact ? 'PASS' : 'MISS'}] ${r.id.padEnd(8)} (${r.category}) exp="${r.expected}" got="${r.actual}" conf=${r.conf}% cer=${r.cer}% slant=${r.slantDetectedDeg}° ${r.latencyMs}ms`
    );
  }

  // Group summary by category
  const byCat = new Map<string, typeof benchResults.results>();
  for (const r of benchResults.results) {
    const arr = byCat.get(r.category) ?? [];
    arr.push(r);
    byCat.set(r.category, arr);
  }
  console.log('\n--- Category Summary ---');
  for (const [cat, arr] of byCat) {
    const exactPct = Math.round((arr.filter((x) => x.exact).length / arr.length) * 100);
    const avgCer = Math.round(arr.reduce((a, b) => a + b.cer, 0) / arr.length);
    console.log(`  ${cat}: n=${arr.length}, exact=${exactPct}%, avgCER=${avgCer}%`);
  }
  const totalExact = Math.round(
    (benchResults.results.filter((x) => x.exact).length / benchResults.results.length) * 100
  );
  const totalCer = Math.round(
    benchResults.results.reduce((a, b) => a + b.cer, 0) / benchResults.results.length
  );
  console.log(`OVERALL (20 samples): exact=${totalExact}%, avgCER=${totalCer}%`);

  // 2) Live UI verification: Stylus bar, status line, Raw/Neat toggle, zero nuisance toasts, quiet marker, Settings page
  console.log('\n--- Live UI Verification ---');
  // Activate Stylus & Pen tool
  const penBtn = page.locator('button[title*="Stylus"], button[title*="Draw"], button[aria-label*="Stylus"], button[aria-label*="Pen"]').first();
  if ((await penBtn.count()) > 0) {
    await penBtn.click();
    await page.waitForTimeout(500);
  }

  // Wait for stylus bar
  const stylusBar = page.locator('[data-stylus-ink-to-text-bar="true"]');
  const hasStylusBar = (await stylusBar.count()) > 0;
  console.log('STYLUS_BAR_VISIBLE:', hasStylusBar);

  if (hasStylusBar) {
    const statusLine = page.locator('[data-stylus-hw-status-line="true"]');
    const statusText = (await statusLine.textContent())?.trim() ?? '';
    console.log('STATUS_LINE_TEXT:', statusText);

    const installBtn = statusLine.getByRole('button', {name: /Install handwriting pack/i});
    console.log('INSTALL_PACK_BTN_VISIBLE:', (await installBtn.count()) > 0);

    // Draw slanted & tall messy ink directly onto the live stylus canvas (PDF or Notebook surface)
    let layerLoc = page.locator('[data-stylus-layer]');
    if ((await layerLoc.count()) === 0) {
      const pvBtn = page.getByRole('button', {name: /Page view/i}).first();
      if ((await pvBtn.count()) > 0) {
        await pvBtn.click();
        await page.waitForTimeout(800);
      }
      layerLoc = page.locator('[data-stylus-layer]');
    }
    const layerCount = await layerLoc.count();
    console.log('STYLUS_LAYER_COUNT:', layerCount);
    const liveCanvas = page.locator('[data-stylus-layer] canvas').last();
    let box: {x: number; y: number; width: number; height: number} | null = null;
    if ((await liveCanvas.count()) > 0) {
      await liveCanvas.scrollIntoViewIfNeeded().catch(() => {});
      box = await liveCanvas.boundingBox();
    } else {
      await page.screenshot({path: `${OUT_DIR}/hw_01_stylus_status_and_raw.png`});
    }
    console.log('LIVE_CANVAS_BOX:', box);
    if (box) {
      // Draw safely in the visible right-center area of the PDF page (clear of top toolbar & Stylus panel)
      const ox = Math.max(440, box.x + 180);
      const oy = Math.max(260, box.y + 380);
      console.log('DRAW_ORIGIN:', {ox, oy});

      // Draw slanted & tall messy strokes (~100px tall to trigger "Write smaller" hint)
      await page.mouse.move(ox + 20, oy + 120);
      await page.mouse.down();
      await page.mouse.move(ox + 45, oy + 10, {steps: 8});
      await page.mouse.move(ox + 75, oy + 125, {steps: 8});
      await page.mouse.up();

      await page.mouse.move(ox + 100, oy + 112);
      await page.mouse.down();
      await page.mouse.move(ox + 126, oy + 8, {steps: 8});
      await page.mouse.move(ox + 158, oy + 118, {steps: 8});
      await page.mouse.up();

      // One wavy unreadable scribble
      await page.mouse.move(ox + 185, oy + 92);
      await page.mouse.down();
      await page.mouse.move(ox + 210, oy + 52, {steps: 4});
      await page.mouse.move(ox + 235, oy + 108, {steps: 4});
      await page.mouse.move(ox + 260, oy + 48, {steps: 4});
      await page.mouse.move(ox + 285, oy + 96, {steps: 4});
      await page.mouse.up();
      await page.waitForTimeout(350);

      // Check Raw screenshot & "Write smaller" status hint
      const hintAfterBigStroke = (await statusLine.textContent())?.trim() ?? '';
      console.log('STATUS_LINE_AFTER_TALL_INK:', hintAfterBigStroke);
      await page.screenshot({path: `${OUT_DIR}/hw_01_stylus_status_and_raw.png`});

      // Toggle Neat mode
      const neatBtn = page.locator('[data-stylus-raw-neat-toggle="true"] button', {hasText: 'Neat'});
      await neatBtn.click();
      await page.waitForTimeout(350);
      await page.screenshot({path: `${OUT_DIR}/hw_02_neat_ink_toggle.png`});

      // Enable Auto mode & wait 2.2s — verify NO weak fallback toast appears
      const autoBtn = stylusBar.getByRole('button', {name: 'Auto'}).first();
      await autoBtn.click();
      await page.waitForTimeout(2200);
      const bodyTextAfterAuto = await page.locator('body').innerText();
      console.log(
        'NO_DETECTED_TOAST_AFTER_AUTO:',
        !bodyTextAfterAuto.includes('No text detected in selected ink')
      );

      // Switch to Lasso, circle the unreadable strokes, click "Convert to text"
      const lassoBtn = page.locator('button[aria-label="Lasso"]').first();
      await lassoBtn.click();
      await page.waitForTimeout(200);
      await page.mouse.move(ox - 10, oy - 15);
      await page.mouse.down();
      await page.mouse.move(ox + 310, oy - 15, {steps: 6});
      await page.mouse.move(ox + 310, oy + 150, {steps: 6});
      await page.mouse.move(ox - 10, oy + 150, {steps: 6});
      await page.mouse.move(ox - 10, oy - 15, {steps: 6});
      await page.mouse.up();
      await page.waitForTimeout(400);

      const convBtn = page.getByRole('button', {name: /Convert to text/i}).first();
      console.log('CONVERT_BTN_VISIBLE:', (await convBtn.count()) > 0);
      if ((await convBtn.count()) > 0) {
        await convBtn.click();
        await page.waitForTimeout(2800);
      }

      const bodyAfterConv = await page.locator('body').innerText();
      console.log(
        'NO_POPUP_TOAST_AFTER_CONVERT:',
        !bodyAfterConv.includes('No text detected in selected ink') &&
          !bodyAfterConv.includes('Offline ink recognition failed')
      );

      const quietMarker = page.locator('[data-hw-quiet-marker]');
      const markerCount = await quietMarker.count();
      console.log('QUIET_MARKER_COUNT:', markerCount);
      if (markerCount > 0) {
        await quietMarker.first().locator('button').first().click();
        await page.waitForTimeout(250);
        const popText = await page.locator('[data-hw-quiet-marker-popover="true"]').innerText();
        console.log('QUIET_MARKER_POPOVER:', popText.replace(/\n/g, ' | '));
        await page.screenshot({path: `${OUT_DIR}/hw_03_quiet_marker_popover.png`});
      }
    }

    // Click "Install handwriting pack" -> Settings -> Handwriting
    if ((await installBtn.count()) > 0) {
      await installBtn.click();
      await page.waitForTimeout(900);
      const benchLoc = page.locator('[data-handwriting-benchmark="true"]');
      const benchVisible = (await benchLoc.count()) > 0;
      if (benchVisible) {
        await benchLoc.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(300);
      }
      console.log('SETTINGS_BENCHMARK_VISIBLE:', benchVisible);
      await page.screenshot({path: `${OUT_DIR}/hw_04_settings_handwriting.png`});
    }
  }

  console.log('CONSOLE_ERRORS:', consoleErrors.length, consoleErrors);
  console.log('EXTERNAL_REQUESTS:', externalRequests.length, externalRequests);

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
