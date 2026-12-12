import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';
import {encodeRgbaToBmp, inspectBmpHeader} from '../src/engines/bmpEncoder';
import {imagesToPdf} from '../src/engines/imageEngine';
import {
  createBlankPdf,
  createSamplePdf,
  deletePages,
  extractPages,
  getPdfPageCount,
  insertBlankPage,
  insertExternalPdf,
  mergePdfs,
  parsePageRange,
  reorderPages,
  resizePages,
  rotatePages,
  splitPdfByRanges,
  validatePdfBytes,
} from '../src/engines/pdfEngine';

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

async function main() {
  // 1. Sample & Blank PDF creation
  let sampleBytes!: Uint8Array;
  await test('Sample PDF generation & header validation', async () => {
    sampleBytes = await createSamplePdf();
    assert.equal(validatePdfBytes(sampleBytes).valid, true);
    const count = await getPdfPageCount(sampleBytes);
    assert.equal(count, 4);
    return `4 pages, ${sampleBytes.byteLength} bytes, valid %PDF- header`;
  });

  let blankBytes!: Uint8Array;
  await test('Blank PDF creation (Letter, 2 pages)', async () => {
    blankBytes = await createBlankPdf('Letter', 2);
    const doc = await PDFDocument.load(blankBytes);
    assert.equal(doc.getPageCount(), 2);
    const {width, height} = doc.getPage(0).getSize();
    assert.equal(Math.round(width), 612);
    assert.equal(Math.round(height), 792);
    return `2 pages at ${Math.round(width)}x${Math.round(height)}pt`;
  });

  // 2. Merge & Split
  let mergedBytes!: Uint8Array;
  await test('Merge multiple PDFs', async () => {
    const res = await mergePdfs([
      {name: 'sample.pdf', bytes: sampleBytes},
      {name: 'blank.pdf', bytes: blankBytes},
    ]);
    assert.equal(res.pageCount, 6);
    mergedBytes = res.bytes;
    return `4 + 2 = ${res.pageCount} pages`;
  });

  await test('Split PDF by custom ranges', async () => {
    const parts = await splitPdfByRanges(mergedBytes, ['1-2', '3, 5-6']);
    assert.equal(parts.length, 2);
    assert.equal(parts[0].pageCount, 2);
    assert.equal(parts[1].pageCount, 3);
    return `2 parts (${parts[0].pageCount}p + ${parts[1].pageCount}p)`;
  });

  // 3. Extract, Delete, Reorder, Rotate, Insert, Resize
  await test('Extract selected pages', async () => {
    const out = await extractPages(mergedBytes, [1, 4, 6]);
    assert.equal(await getPdfPageCount(out), 3);
    return 'Extracted 3 pages from 6-page PDF';
  });

  await test('Delete pages + guard against 0-page PDF', async () => {
    const out = await deletePages(mergedBytes, [2, 5]);
    assert.equal(await getPdfPageCount(out), 4);
    await assert.rejects(
      () => deletePages(blankBytes, [1, 2]),
      /At least one page must remain/
    );
    return 'Deleted 2 pages (6 -> 4) & blocked deleting all pages';
  });

  await test('Reorder pages', async () => {
    const out = await reorderPages(sampleBytes, [4, 3, 2, 1]);
    assert.equal(await getPdfPageCount(out), 4);
    return 'Reordered 4 pages cleanly ([4,3,2,1])';
  });

  await test('Rotate pages (+90° and -90°)', async () => {
    const r1 = await rotatePages(sampleBytes, [1, 3], 90);
    const d1 = await PDFDocument.load(r1);
    assert.equal(d1.getPage(0).getRotation().angle, 90);
    assert.equal(d1.getPage(1).getRotation().angle, 0);
    assert.equal(d1.getPage(2).getRotation().angle, 90);
    const r2 = await rotatePages(r1, [1], -90);
    const d2 = await PDFDocument.load(r2);
    assert.equal(d2.getPage(0).getRotation().angle, 0);
    return 'Verified exact 90° and -90° page rotations';
  });

  await test('Insert blank page & external PDF', async () => {
    const withBlank = await insertBlankPage(sampleBytes, 2, 'A4');
    assert.equal(await getPdfPageCount(withBlank), 5);
    const withExt = await insertExternalPdf(withBlank, blankBytes, 5);
    assert.equal(await getPdfPageCount(withExt), 7);
    return '4 -> 5 (+blank) -> 7 (+2-page PDF)';
  });

  await test('Resize pages to US Letter', async () => {
    const resized = await resizePages(sampleBytes, [1, 2], 'Letter');
    const doc = await PDFDocument.load(resized);
    const p1 = doc.getPage(0).getSize();
    const p3 = doc.getPage(2).getSize();
    assert.equal(Math.round(p1.width), 612);
    assert.equal(Math.round(p1.height), 792);
    assert.equal(Math.round(p3.width), 595); // unchanged A4
    return 'Pages 1-2 resized to 612x792pt; page 3 preserved at A4';
  });

  // 4. Page range parser & corrupted file validation
  await test('Page range parser & invalid/corrupt PDF rejection', () => {
    const parsed = parsePageRange('1, 3-5, 3', 6);
    assert.deepEqual(parsed.pages, [1, 3, 4, 5]);
    assert.ok(parsePageRange('1-9', 6).error);
    assert.ok(parsePageRange('abc', 6).error);
    assert.equal(validatePdfBytes(new Uint8Array([1, 2, 3, 4])).valid, false);
    assert.equal(
      validatePdfBytes(new TextEncoder().encode('Hello not a PDF file!')).valid,
      false
    );
    return 'Parsed ranges, deduplicated pages, rejected out-of-bounds & corrupt files';
  });

  // 5. Real 24-bit BMP Encoder Verification
  await test('Real 24-bit Windows DIB BMP encoder (padding + BGR + alpha blend)', () => {
    // 5x3 image -> row bytes = 5*3 = 15 -> padded stride = 16 -> total = 54 + 48 = 102 bytes
    const width = 5;
    const height = 3;
    const rgba = new Uint8ClampedArray(width * height * 4);
    // Top-left pixel (0,0): pure red opaque (255, 0, 0, 255)
    rgba[0] = 255;
    rgba[1] = 0;
    rgba[2] = 0;
    rgba[3] = 255;
    // Bottom-left pixel (0,2): 50% transparent blue over white (#ffffff) -> ~(128, 128, 255)
    const bl = (2 * width + 0) * 4;
    rgba[bl] = 0;
    rgba[bl + 1] = 0;
    rgba[bl + 2] = 255;
    rgba[bl + 3] = 128;

    const bmp = encodeRgbaToBmp({width, height, data: rgba}, '#ffffff');
    const info = inspectBmpHeader(bmp);
    assert.equal(info.valid, true);
    assert.equal(info.width, 5);
    assert.equal(info.height, 3);
    assert.equal(info.bitsPerPixel, 24);
    assert.equal(info.fileSize, 102);

    // Bottom-up layout: row 0 in BMP data is image bottom row (y=2) -> BGR at offset 54
    assert.equal(bmp[54], 255); // B
    assert.ok(bmp[55] >= 126 && bmp[55] <= 129); // G blended
    assert.ok(bmp[56] >= 126 && bmp[56] <= 129); // R blended

    // Image top row (y=0) is row 2 in BMP data -> offset 54 + 2*16 = 86 -> BGR for pure red = (0,0,255)
    assert.equal(bmp[86], 0);
    assert.equal(bmp[87], 0);
    assert.equal(bmp[88], 255);

    return `Valid BM header, 24-bit, 5x3 stride-padded (${bmp.byteLength} bytes), verified BGR & alpha`;
  });

  // 6. Images to PDF
  await test('Images to PDF (multi-PNG into Fit & A4 PDFs)', async () => {
    const png1 = new Uint8Array(fs.readFileSync(path.resolve('public/pwa-192x192.png')));
    const png2 = new Uint8Array(fs.readFileSync(path.resolve('public/pwa-512x512.png')));
    const fitPdf = await imagesToPdf(
      [
        {name: 'icon192.png', bytes: png1, mimeType: 'image/png'},
        {name: 'icon512.png', bytes: png2, mimeType: 'image/png'},
      ],
      {pageSize: 'Fit', orientation: 'auto', marginPt: 0}
    );
    const fitDoc = await PDFDocument.load(fitPdf);
    assert.equal(fitDoc.getPageCount(), 2);
    assert.equal(Math.round(fitDoc.getPage(0).getSize().width), 192);
    assert.equal(Math.round(fitDoc.getPage(1).getSize().width), 512);

    const a4Pdf = await imagesToPdf(
      [{name: 'icon192.png', bytes: png1, mimeType: 'image/png'}],
      {pageSize: 'A4', orientation: 'portrait', marginPt: 24}
    );
    assert.equal(await getPdfPageCount(a4Pdf), 1);
    return 'Verified 2-page Fit PDF (192px & 512px) and 1-page A4 PDF';
  });

  // 7. Static Build & Offline Workbox Precache Verification
  await test('Offline PWA Workbox precache completeness (worker, 168 cMaps, 14 fonts, @fontsource, icons)', () => {
    const swPath = path.resolve('dist/sw.js');
    assert.ok(fs.existsSync(swPath), 'dist/sw.js missing — run build first');
    const sw = fs.readFileSync(swPath, 'utf8');

    assert.ok(sw.includes('pdfjs/pdf.worker.min.mjs'), 'PDF.js worker missing from SW precache');
    const bcmapMatches = sw.match(/pdfjs\/cmaps\/[^"']+\.bcmap/g) ?? [];
    assert.equal(bcmapMatches.length, 168, `Expected 168 cMaps in SW precache, got ${bcmapMatches.length}`);
    const stdFontMatches = sw.match(/pdfjs\/standard_fonts\/[^"']+\.(pfb|ttf)/g) ?? [];
    assert.equal(stdFontMatches.length, 14, `Expected 14 standard fonts in SW precache, got ${stdFontMatches.length}`);
    const woff2Matches = sw.match(/\.woff2/g) ?? [];
    assert.ok(woff2Matches.length >= 8, `Expected self-hosted woff2 fonts in SW precache, got ${woff2Matches.length}`);
    assert.ok(sw.includes('pwa-192x192.png'), 'pwa-192x192.png missing from SW precache');
    assert.ok(sw.includes('pwa-512x512.png'), 'pwa-512x512.png missing from SW precache');
    assert.ok(sw.includes('pwa-maskable-512x512.png'), 'pwa-maskable-512x512.png missing from SW precache');
    assert.ok(sw.includes('apple-touch-icon.png'), 'apple-touch-icon.png missing from SW precache');

    return `SW precaches worker + ${bcmapMatches.length} cMaps + ${stdFontMatches.length} std fonts + ${woff2Matches.length} woff2 fonts + all icons`;
  });

  await test('Zero external CDN URLs in static dist/ bundle', () => {
    const forbidden = [
      'fonts.googleapis.com',
      'fonts.gstatic.com',
      'unpkg.com',
      'cdnjs.cloudflare.com',
      'cdn.jsdelivr.net',
    ];
    const html = fs.readFileSync(path.resolve('dist/index.html'), 'utf8');
    const assetsDir = path.resolve('dist/assets');
    const assetFiles = fs
      .readdirSync(assetsDir)
      .filter((f) => f.endsWith('.js') || f.endsWith('.css'));

    for (const host of forbidden) {
      assert.equal(html.includes(host), false, `Found external CDN ${host} in dist/index.html`);
      for (const file of assetFiles) {
        const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
        assert.equal(content.includes(host), false, `Found external CDN ${host} in dist/assets/${file}`);
      }
    }
    return `Audited dist/index.html + ${assetFiles.length} JS/CSS bundles — 0 external CDN hosts`;
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} tests passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

void main();
