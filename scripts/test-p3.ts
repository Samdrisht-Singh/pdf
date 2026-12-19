import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {encodeRgbaToBmp} from '../src/engines/bmpEncoder';
import {buildSearchablePdf, runOcrOnPages, type OcrPageResult} from '../src/engines/ocrEngine';
import {getPdfPageCount, validatePdfBytes} from '../src/engines/pdfEngine';
import {
  applyHomographyPoint,
  applyScanFilter,
  computeHomography,
  detectDocumentQuad,
  rotateRgba90,
  warpPerspectiveRgba,
  type DocumentQuad,
  type RgbaBuffer,
} from '../src/engines/scannerEngine';

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

async function test(name: string, fn: () => Promise<string> | string) {
  try {
    const detail = await fn();
    results.push({name, passed: true, detail});
    console.log(`PASS  ${name} — ${detail}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({name, passed: false, detail: msg});
    console.error(`FAIL  ${name} — ${msg}`);
  }
}

function makeSolidBuffer(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number
): RgbaBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  return {width, height, data};
}

function fillRect(
  buf: RgbaBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  g: number,
  b: number
) {
  for (let y = Math.max(0, y0); y < Math.min(buf.height, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(buf.width, x1); x++) {
      const idx = (y * buf.width + x) * 4;
      buf.data[idx] = r;
      buf.data[idx + 1] = g;
      buf.data[idx + 2] = b;
      buf.data[idx + 3] = 255;
    }
  }
}

/** Tiny 5x7 uppercase bitmap font to synthesize a crisp, OCR-readable BMP without native canvas */
const FONT_5X7: Record<string, string[]> = {
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
};

function renderBitmapTextBmp(text: string): {bmp: Uint8Array; width: number; height: number} {
  const scale = 6;
  const charW = 6 * scale;
  const width = Math.max(240, text.length * charW + 80);
  const height = 140;
  const buf = makeSolidBuffer(width, height, 255, 255, 255);

  let cursorX = 40;
  const startY = 48;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT_5X7[ch] ?? FONT_5X7[' '];
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] === '1') {
          fillRect(
            buf,
            cursorX + col * scale,
            startY + row * scale,
            cursorX + (col + 1) * scale,
            startY + (row + 1) * scale,
            15,
            15,
            15
          );
        }
      }
    }
    cursorX += charW;
  }

  return {bmp: encodeRgbaToBmp(buf, '#ffffff'), width, height};
}

async function main() {
  // 1. Scanner Edge Detection
  await test('Document Scanner: auto edge detection on bright page over dark desk', () => {
    const desk = makeSolidBuffer(400, 300, 30, 35, 42);
    // White page at x: 80..320 (0.2..0.8), y: 45..255 (0.15..0.85)
    fillRect(desk, 80, 45, 320, 255, 245, 244, 240);
    const quad = detectDocumentQuad(desk);

    assert.ok(Math.abs(quad.tl.x - 0.2) < 0.05, `TL.x off: ${quad.tl.x}`);
    assert.ok(Math.abs(quad.tl.y - 0.15) < 0.05, `TL.y off: ${quad.tl.y}`);
    assert.ok(Math.abs(quad.br.x - 0.8) < 0.05, `BR.x off: ${quad.br.x}`);
    assert.ok(Math.abs(quad.br.y - 0.85) < 0.05, `BR.y off: ${quad.br.y}`);
    return `Detected TL(${quad.tl.x.toFixed(2)},${quad.tl.y.toFixed(2)}) BR(${quad.br.x.toFixed(2)},${quad.br.y.toFixed(2)})`;
  });

  // 2. Scanner 3x3 Homography & Perspective Warp
  await test('Document Scanner: 3x3 projective homography & bilinear perspective warp', () => {
    const from = [
      {x: 0, y: 0},
      {x: 200, y: 0},
      {x: 200, y: 300},
      {x: 0, y: 300},
    ];
    const to = [
      {x: 40, y: 30},
      {x: 260, y: 50},
      {x: 290, y: 340},
      {x: 20, y: 310},
    ];
    const H = computeHomography(from, to);
    for (let i = 0; i < 4; i++) {
      const mapped = applyHomographyPoint(H, from[i]);
      assert.ok(Math.abs(mapped.x - to[i].x) < 1e-6);
      assert.ok(Math.abs(mapped.y - to[i].y) < 1e-6);
    }

    // Paint a page with distinct colored quadrants and warp it cleanly
    const src = makeSolidBuffer(300, 200, 20, 20, 20);
    fillRect(src, 60, 40, 150, 100, 220, 30, 30); // TL red
    fillRect(src, 150, 40, 240, 100, 30, 200, 40); // TR green
    fillRect(src, 150, 100, 240, 160, 30, 60, 220); // BR blue
    fillRect(src, 60, 100, 150, 160, 235, 210, 30); // BL yellow

    const quad: DocumentQuad = {
      tl: {x: 60 / 299, y: 40 / 199},
      tr: {x: 239 / 299, y: 40 / 199},
      br: {x: 239 / 299, y: 159 / 199},
      bl: {x: 60 / 299, y: 159 / 199},
    };
    const warped = warpPerspectiveRgba(src, quad, 400);
    assert.ok(warped.width >= 170 && warped.height >= 110);

    const sample = (x: number, y: number) => {
      const idx = (y * warped.width + x) * 4;
      return [warped.data[idx], warped.data[idx + 1], warped.data[idx + 2]];
    };
    const tlPx = sample(10, 10);
    const trPx = sample(warped.width - 10, 10);
    const brPx = sample(warped.width - 10, warped.height - 10);
    const blPx = sample(10, warped.height - 10);

    assert.ok(tlPx[0] > 180 && tlPx[1] < 80, `Expected red TL, got ${tlPx}`);
    assert.ok(trPx[1] > 160 && trPx[0] < 80, `Expected green TR, got ${trPx}`);
    assert.ok(brPx[2] > 180 && brPx[0] < 80, `Expected blue BR, got ${brPx}`);
    assert.ok(blPx[0] > 180 && blPx[1] > 170 && blPx[2] < 80, `Expected yellow BL, got ${blPx}`);

    const rot = rotateRgba90(warped, true);
    assert.equal(rot.width, warped.height);
    assert.equal(rot.height, warped.width);

    return `Exact <1e-6 homography + rectified ${warped.width}x${warped.height}px + 90° rotate verified`;
  });

  // 3. Scanner Enhancement Filters (Magic Color, Grayscale, Adaptive B&W)
  await test('Document Scanner: Magic Color, Grayscale & Bradley-Roth Adaptive B&W filters', () => {
    // Unevenly lit page: left half bright paper (210), right half shadowed paper (140), dark ink stripe across both
    const page = makeSolidBuffer(160, 100, 210, 205, 195);
    fillRect(page, 80, 0, 160, 100, 140, 136, 130); // heavy shadow on right half
    fillRect(page, 20, 46, 140, 52, 25, 25, 25); // dark ink line across bright & shadowed halves

    const magic = applyScanFilter(page, 'magic');
    // Paper background on bright side should lift close to white
    assert.ok(magic.data[(10 * 160 + 10) * 4] >= 240, 'Magic Color did not whiten paper');

    const gray = applyScanFilter(page, 'grayscale');
    for (let i = 0; i < gray.data.length; i += 4) {
      assert.equal(gray.data[i], gray.data[i + 1]);
      assert.equal(gray.data[i + 1], gray.data[i + 2]);
    }

    const bw = applyScanFilter(page, 'bw');
    for (let i = 0; i < bw.data.length; i += 4) {
      assert.ok(bw.data[i] === 0 || bw.data[i] === 255, 'Adaptive B&W produced non-binary pixel');
    }
    // Check ink is black (0) on BOTH bright left and shadowed right, while paper above is white (255)
    assert.equal(bw.data[(48 * 160 + 40) * 4], 0, 'Left ink missing in Adaptive B&W');
    assert.equal(bw.data[(48 * 160 + 120) * 4], 0, 'Shadowed right ink missing in Adaptive B&W');
    assert.equal(bw.data[(12 * 160 + 120) * 4], 255, 'Shadowed paper did not clear to white');

    return 'Verified Magic Color whitening, exact Grayscale, & shadow-resistant Adaptive B&W';
  });

  // 4. Offline OCR Engine (Self-Hosted English + Hindi Models via tesseract.js)
  await test('Offline OCR: self-hosted eng.traineddata.gz & hin.traineddata.gz execution', async () => {
    const langDir = path.resolve('public/tesseract/lang');
    assert.ok(fs.existsSync(path.join(langDir, 'eng.traineddata.gz')));
    assert.ok(fs.existsSync(path.join(langDir, 'hin.traineddata.gz')));

    // Pick a crisp screenshot if present or fall back to synthesized bitmap text
    const {bmp, width, height} = renderBitmapTextBmp('FOLIOFORGE PDF');
    const engRes = await runOcrOnPages(
      [
        {
          pageNumber: 1,
          width,
          height,
          imageBytes: bmp,
          imageMime: 'image/png', // Node tesseract.js reads raw BMP magic bytes from Buffer automatically
        },
      ],
      'eng',
      {nodeLangPath: langDir}
    );
    assert.equal(engRes.length, 1);
    assert.ok(
      engRes[0].text.toUpperCase().includes('PDF') || engRes[0].text.toUpperCase().includes('FOLIO'),
      `Unexpected English OCR output: "${engRes[0].text}"`
    );

    // Also verify Hindi model (hin.traineddata.gz) initializes & runs locally with zero network calls
    const hinRes = await runOcrOnPages(
      [
        {
          pageNumber: 1,
          width,
          height,
          imageBytes: bmp,
          imageMime: 'image/png',
        },
      ],
      'eng+hin',
      {nodeLangPath: langDir}
    );
    assert.equal(hinRes.length, 1);
    assert.ok(hinRes[0].text.trim().length > 0);

    return `Offline eng -> "${engRes[0].text.replace(/\s+/g, ' ').trim()}" (${engRes[0].confidence}%); eng+hin model loaded & ran locally`;
  });

  // 5. Searchable PDF Generation with Embedded English + Hindi Devanagari Font
  await test('Searchable PDF: builds aligned invisible text layer with embedded Noto Sans Devanagari', async () => {
    const pngBytes = new Uint8Array(fs.readFileSync(path.resolve('public/pwa-512x512.png')));
    const devanagariFontBytes = new Uint8Array(
      fs.readFileSync(path.resolve('public/fonts/noto-sans-devanagari-regular.woff'))
    );

    const mockOcrPage: OcrPageResult = {
      pageNumber: 1,
      width: 512,
      height: 512,
      imageBytes: pngBytes,
      imageMime: 'image/png',
      text: 'FolioForge Offline OCR नमस्ते भारत',
      confidence: 96,
      words: [
        {text: 'FolioForge', confidence: 98, bbox: {x0: 40, y0: 60, x1: 180, y1: 92}},
        {text: 'Offline', confidence: 97, bbox: {x0: 192, y0: 60, x1: 280, y1: 92}},
        {text: 'नमस्ते', confidence: 95, bbox: {x0: 40, y0: 120, x1: 160, y1: 156}},
        {text: 'भारत', confidence: 96, bbox: {x0: 172, y0: 120, x1: 260, y1: 156}},
      ],
      blocks: [],
    };

    const searchablePdf = await buildSearchablePdf([mockOcrPage], {
      title: 'Bilingual OCR Verification',
      devanagariFontBytes,
    });

    assert.equal(validatePdfBytes(searchablePdf).valid, true);
    assert.equal(await getPdfPageCount(searchablePdf), 1);

    // Verify with pdfjs-dist that BOTH English and Hindi Devanagari text extract cleanly from the invisible layer!
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(searchablePdf),
      useSystemFonts: true,
      disableFontFace: true,
    });
    const doc = await loadingTask.promise;
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    const extracted = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    await loadingTask.destroy();

    assert.ok(extracted.includes('FolioForge'), `Missing English text in searchable PDF: "${extracted}"`);
    assert.ok(extracted.includes('Offline'), `Missing English word in searchable PDF: "${extracted}"`);
    assert.ok(
      /[\u0900-\u097F]/.test(extracted),
      `Missing Devanagari Unicode text in searchable PDF: "${extracted}"`
    );

    return `Searchable PDF (${searchablePdf.byteLength}B) verified via PDF.js extraction: "${extracted.trim()}"`;
  });

  // 6. Workbox Offline Precache Verification for ALL P3 Self-Hosted Assets
  await test('Offline PWA Workbox precache: Tesseract worker, 3 WASM cores, eng+hin models & Devanagari font', () => {
    const swPath = path.resolve('dist/sw.js');
    assert.ok(fs.existsSync(swPath), 'dist/sw.js missing — run build first');
    const sw = fs.readFileSync(swPath, 'utf8');

    const requiredAssets = [
      'tesseract/worker.min.js',
      'tesseract/core/tesseract-core-lstm.wasm.js',
      'tesseract/core/tesseract-core-simd-lstm.wasm.js',
      'tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js',
      'tesseract/lang/eng.traineddata.gz',
      'tesseract/lang/hin.traineddata.gz',
      'fonts/noto-sans-devanagari-regular.woff',
    ];

    for (const asset of requiredAssets) {
      assert.ok(sw.includes(asset), `Missing from dist/sw.js precache manifest: ${asset}`);
    }

    return `All ${requiredAssets.length} P3 offline OCR/Devanagari assets precached in dist/sw.js`;
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} P3 tests passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

void main();
