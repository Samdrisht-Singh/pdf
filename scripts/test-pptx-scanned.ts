/**
 * Failing-first test for Scanned PDF -> PowerPoint (.pptx) export.
 * Verifies image-only scanned pages:
 *   1. Embed full-slide page image in ppt/media/* (never empty slides)
 *   2. Contain ZERO placeholder text ("No selectable text found")
 *   3. Support OCR speaker notes (ppt/notesSlides/*.xml) / text layer when enabled
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import {PDFDocument} from '@cantoo/pdf-lib';
import {PNG} from 'pngjs';
import {pdfToPptx} from '../src/engines/officeConvertEngine';

function createSamplePngBytes(width: number, height: number): Uint8Array {
  const png = new PNG({width, height});
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (width * y + x) << 2;
      const isBorder = x < 8 || x >= width - 8 || y < 8 || y >= height - 8;
      const isBar = y > 60 && y < 100 && x > 40 && x < width - 40;
      const isLine = y > 140 && y < 260 && y % 24 < 6 && x > 40 && x < width - 80;
      const v = isBorder ? 40 : isBar ? 30 : isLine ? 60 : 250;
      png.data[idx] = v;
      png.data[idx + 1] = v;
      png.data[idx + 2] = isBar ? 120 : v;
      png.data[idx + 3] = 255;
    }
  }
  return new Uint8Array(PNG.sync.write(png));
}

async function buildScannedImageOnlyPdf(): Promise<{pdfBytes: Uint8Array; pngBytes: Uint8Array}> {
  const doc = await PDFDocument.create();
  const pngBytes = createSamplePngBytes(600, 800);
  const img = await doc.embedPng(pngBytes);
  const page = doc.addPage([595, 842]);
  page.drawImage(img, {x: 0, y: 0, width: 595, height: 842});
  return {pdfBytes: new Uint8Array(await doc.save()), pngBytes};
}

async function main() {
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

  const {pdfBytes, pngBytes} = await buildScannedImageOnlyPdf();

  await check('1. Scanned PDF -> PPTX embeds full-slide image & NO placeholder text', async () => {
    const pptxBytes = await (pdfToPptx as unknown as (
      bytes: Uint8Array,
      title?: string,
      opts?: unknown
    ) => Promise<Uint8Array>)(pdfBytes, 'Scanned Deck', {
      runOcr: false,
      renderPageImage: async () => ({
        bytes: pngBytes,
        mime: 'image/png',
        width: 600,
        height: 800,
      }),
    });

    const zip = await JSZip.loadAsync(pptxBytes);
    const mediaFiles = Object.keys(zip.files).filter((k) => k.startsWith('ppt/media/') && !zip.files[k].dir);
    const slideXml = await zip.file('ppt/slides/slide1.xml')?.async('string');
    assert.ok(slideXml, 'slide1.xml must exist');
    assert.ok(
      !/no selectable text found/i.test(slideXml),
      'Slide XML must NOT contain placeholder text "No selectable text found"'
    );
    assert.ok(mediaFiles.length >= 1, `Expected >=1 embedded slide image in ppt/media/, got ${mediaFiles.length}`);
    assert.ok(slideXml.includes('<a:blip'), 'Slide XML must reference embedded image via <a:blip>');
    return `media=${mediaFiles.join(',')}, slideLen=${slideXml.length}`;
  });

  await check('2. Scanned PDF -> PPTX with OCR adds text into speaker notes', async () => {
    const pptxBytes = await (pdfToPptx as unknown as (
      bytes: Uint8Array,
      title?: string,
      opts?: unknown
    ) => Promise<Uint8Array>)(pdfBytes, 'Scanned OCR Deck', {
      runOcr: true,
      ocrTextMode: 'notes',
      renderPageImage: async () => ({
        bytes: pngBytes,
        mime: 'image/png',
        width: 600,
        height: 800,
      }),
      ocrPageRunner: async () => ({
        text: 'Photosynthesis converts light energy into chemical energy.',
        blocks: [],
      }),
    });

    const zip = await JSZip.loadAsync(pptxBytes);
    const slideXml = await zip.file('ppt/slides/slide1.xml')?.async('string');
    assert.ok(slideXml && !/no selectable text found/i.test(slideXml), 'No placeholder text in slide1.xml');
    const notesFiles = Object.keys(zip.files).filter((k) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(k));
    assert.ok(notesFiles.length >= 1, 'Expected speaker notes XML file');
    const notesXml = await zip.file(notesFiles[0])?.async('string');
    assert.ok(notesXml && notesXml.includes('Photosynthesis'), 'Speaker notes must contain OCR text');
    return `notes=${notesFiles[0]}`;
  });

  await check('3. Scanned PDF -> PPTX source code has zero placeholder text literal', async () => {
    const src = fs.readFileSync(path.resolve('src/engines/officeConvertEngine.ts'), 'utf8');
    assert.ok(
      !/No selectable text found on this PDF page/i.test(src),
      'officeConvertEngine.ts must not contain placeholder text literal'
    );
    return 'literal removed';
  });

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} PASS`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
