import {chromium} from 'playwright-core';

const URL = 'http://localhost:3000';
const CHROME_PATH =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

interface StrokePt {x: number; y: number; t: number; pressure: number}
interface TestStroke {
  id: string;
  tool: 'pen';
  color: string;
  width: number;
  opacity: number;
  points: StrokePt[];
}

function makeStroke(
  id: string,
  pts: Array<[number, number]>,
  w = 800,
  h = 1000,
  strokeWidth = 2.8
): TestStroke {
  return {
    id,
    tool: 'pen',
    color: '#111827',
    width: strokeWidth,
    opacity: 1,
    points: pts.map(([x, y], i) => ({
      x: x / w,
      y: y / h,
      t: i * 16,
      pressure: 0.6,
    })),
  };
}

function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 16): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

function letterP(ox: number, oy: number, H: number): TestStroke[] {
  const W = H * 0.52;
  return [
    makeStroke(`p-stem-${ox}-${oy}`, [[ox, oy + H], [ox, oy]]),
    makeStroke(`p-bowl-${ox}-${oy}`, [[ox, oy], [ox + W * 0.45, oy], ...arcPts(ox + W * 0.45, oy + H * 0.25, W * 0.5, H * 0.25, -Math.PI / 2, Math.PI / 2), [ox, oy + H * 0.5]]),
  ];
}

function letterS(ox: number, oy: number, H: number): TestStroke[] {
  const W = H * 0.55;
  return [
    makeStroke(`s-${ox}-${oy}`, [
      ...arcPts(ox + W * 0.5, oy + H * 0.25, W * 0.45, H * 0.25, -0.35, -Math.PI * 1.45, 16),
      ...arcPts(ox + W * 0.5, oy + H * 0.75, W * 0.45, H * 0.25, -Math.PI * 0.55, Math.PI * 0.85, 16),
    ]),
  ];
}

function letterA(ox: number, oy: number, H: number): TestStroke[] {
  const W = H * 0.62;
  return [
    makeStroke(`a1-${ox}-${oy}`, [[ox, oy + H], [ox + W * 0.5, oy]]),
    makeStroke(`a2-${ox}-${oy}`, [[ox + W * 0.5, oy], [ox + W, oy + H]]),
    makeStroke(`a3-${ox}-${oy}`, [[ox + W * 0.18, oy + H * 0.62], [ox + W * 0.82, oy + H * 0.62]]),
  ];
}

function wordCAT(ox: number, oy: number, H: number): TestStroke[] {
  const W = H * 0.55;
  const g = H * 0.28;
  return [
    makeStroke('c', arcPts(ox + W * 0.55, oy + H * 0.5, W * 0.45, H * 0.48, -0.6, -Math.PI * 1.4 - 0.6, 20)),
    ...letterA(ox + W + g, oy, H),
    makeStroke('t1', [[ox + (W + g) * 2, oy], [ox + (W + g) * 2 + W, oy]]),
    makeStroke('t2', [[ox + (W + g) * 2 + W * 0.5, oy], [ox + (W + g) * 2 + W * 0.5, oy + H]]),
  ];
}

function wordDOG(ox: number, oy: number, H: number): TestStroke[] {
  const W = H * 0.55;
  const g = H * 0.28;
  const x1 = ox + W + g;
  const x2 = ox + (W + g) * 2;
  return [
    makeStroke('d1', [[ox, oy], [ox, oy + H]]),
    makeStroke('d2', [[ox, oy], ...arcPts(ox + W * 0.2, oy + H * 0.5, W * 0.65, H * 0.5, -Math.PI / 2, Math.PI / 2), [ox, oy + H]]),
    makeStroke('o', arcPts(x1 + W * 0.5, oy + H * 0.5, W * 0.46, H * 0.48, 0, Math.PI * 2, 24)),
    makeStroke('g', [...arcPts(x2 + W * 0.5, oy + H * 0.5, W * 0.46, H * 0.48, -0.4, -Math.PI * 2.05, 22), [x2 + W * 0.92, oy + H * 0.52], [x2 + W * 0.5, oy + H * 0.52]]),
  ];
}

// Hindi word "कल" stylized minimal strokes / actually draw Devanagari "र" or "$"
async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const page = await browser.newPage({viewport: {width: 1280, height: 800}});
  await page.goto(URL, {waitUntil: 'domcontentloaded', timeout: 30000});
  await page.waitForTimeout(1000);

  const cases = [
    {name: 'Single giant thin P (H=220, w=2.8)', lang: 'eng', strokes: letterP(200, 100, 220)},
    {name: 'Single giant thin S (H=220, w=2.8)', lang: 'eng', strokes: letterS(200, 100, 220)},
    {name: 'Single giant thin A (H=220, w=2.8)', lang: 'eng', strokes: letterA(200, 100, 220)},
    {name: 'Normal CAT (H=60, w=2.8)', lang: 'eng', strokes: wordCAT(100, 100, 60)},
    {name: 'Giant thin CAT (H=200, w=2.8)', lang: 'eng', strokes: wordCAT(80, 100, 200)},
    {name: 'Two far lines CAT + DOG (gap=400px, H=110, w=2.8)', lang: 'eng', strokes: [...wordCAT(150, 80, 110), ...wordDOG(150, 580, 110)]},
    {name: 'Giant thin P + P (top) + S (bottom, gap=300px)', lang: 'eng', strokes: [...letterP(200, 60, 180), ...letterP(400, 60, 180), ...letterS(300, 520, 180)]},
    {name: 'Single P (normal H=70, w=3.2)', lang: 'eng', strokes: letterP(200, 100, 70).map((s) => ({...s, width: 3.2}))},
  ];

  const results = await page.evaluate(async (testCases) => {
    const modUrl = '/src/engines/handwritingRecognitionEngine.ts';
    const mod = await import(/* @vite-ignore */ modUrl);
    const out: Array<{name: string; lang: string; text: string; conf: number; engine: string; ms: number; err?: string}> = [];
    for (const tc of testCases) {
      try {
        const res = await mod.recognizeStrokes(tc.strokes, {
          language: tc.lang,
          preferredEngine: 'auto',
          surfaceWidth: 800,
          surfaceHeight: 1000,
        });
        out.push({
          name: tc.name,
          lang: tc.lang,
          text: res.text,
          conf: Math.round(res.overallConfidence * 100),
          engine: res.engineUsed,
          ms: res.latencyMs,
        });
      } catch (e: unknown) {
        out.push({
          name: tc.name,
          lang: tc.lang,
          text: '',
          conf: 0,
          engine: 'error',
          ms: 0,
          err: e instanceof Error ? e.message : String(e),
        });
      }
    }
    return out;
  }, cases);

  for (const r of results) {
    console.log(`${r.name.padEnd(50)} => ${JSON.stringify(r.text)} (${r.conf}%, ${r.ms}ms)${r.err ? ' ERR=' + r.err : ''}`);
  }

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
