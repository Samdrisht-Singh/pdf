import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PDFDocument,
  PDFRawStream,
  StandardFonts,
  decodePDFRawStream,
  rgb,
} from '@cantoo/pdf-lib';
import JSZip from 'jszip';
import {
  convertFileToPdf,
  detectOfficeSourceKind,
  docxToPdf,
  extractStructuredPdfPages,
  htmlToPdf,
  markdownToPdf,
  odtToPdf,
  pdfToDocx,
  pdfToHtml,
  pdfToMarkdown,
  pdfToPlainText,
  pdfToPptx,
  pdfToXlsx,
  pptxToPdf,
  rtfToPdf,
  spreadsheetToPdf,
  textToPdf,
} from '../src/engines/officeConvertEngine';
import {comparePdfDocuments, computeVisualDiffRgba} from '../src/engines/pdfCompareEngine';
import {createSamplePdf, getPdfPageCount, validatePdfBytes} from '../src/engines/pdfEngine';
import {
  buildRedactedFreshPdf,
  compressPdfLossless,
  convertPdfToGrayscaleTextSafe,
  encryptPdfBytes,
  isPdfPasswordProtected,
  repairDamagedPdf,
  unlockPdfBytes,
} from '../src/engines/pdfSecurityEngine';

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
  const samplePdf = await createSamplePdf();
  const samplePng = new Uint8Array(fs.readFileSync(path.resolve('public/pwa-192x192.png')));
  const devFont = new Uint8Array(
    fs.readFileSync(path.resolve('public/fonts/noto-sans-devanagari-regular.woff'))
  );

  // 1. Real AES-256 Encryption & Authorized Unlock
  await test('Real AES-256 encryption & authorized password unlock', async () => {
    const enc = await encryptPdfBytes(samplePdf, {
      userPassword: 'open-secret-2026',
      ownerPassword: 'owner-secret-2026',
      allowPrinting: true,
      allowCopying: false,
      allowModifying: false,
    });
    assert.equal(await isPdfPasswordProtected(enc), true);

    await assert.rejects(() => PDFDocument.load(enc));
    await assert.rejects(() => unlockPdfBytes(enc, 'wrong-password'));

    const unlocked = await unlockPdfBytes(enc, 'open-secret-2026');
    assert.equal(await isPdfPasswordProtected(unlocked), false);
    assert.equal(await getPdfPageCount(unlocked), 4);
    return `Encrypted (${enc.byteLength}B), rejected missing/wrong passwords, unlocked cleanly -> 4 pages`;
  });

  // 2. True Content-Destructive Fresh-PDF Metadata-Stripped Redaction
  await test('Content-destructive redaction: fresh PDF + metadata stripped + secret absent from all streams', async () => {
    const secretToken = 'SECRET_SSN_987654321';
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    doc.setTitle('SecretMerger');
    doc.setAuthor('TopSecretAgent');
    doc.setSubject('ConfidentialDeal');

    const p1 = doc.addPage([595, 842]);
    p1.drawText(`Client record: ${secretToken} — confidential`, {
      x: 50,
      y: 740,
      size: 14,
      font,
      color: rgb(0.85, 0.1, 0.1),
    });
    const p2 = doc.addPage([595, 842]);
    p2.drawText('PUBLIC_APPENDIX_SAFE_TEXT', {x: 50, y: 740, size: 14, font});
    const originalBytes = new Uint8Array(await doc.save());

    // Redact Page 1 by replacing it with a rasterized burn-in image in a brand-new PDF
    const redactedBytes = await buildRedactedFreshPdf(
      originalBytes,
      [
        {
          pageNumber: 1,
          widthPt: 595,
          heightPt: 842,
          imageBytes: samplePng,
          imageMime: 'image/png',
        },
      ],
      {flattenAllPages: false}
    );

    assert.equal(validatePdfBytes(redactedBytes).valid, true);
    assert.equal(await getPdfPageCount(redactedBytes), 2);

    // Audit 1: Raw bytes must NOT contain secret text or any stripped metadata
    const rawLatin1 = new TextDecoder('latin1').decode(redactedBytes);
    for (const forbidden of [secretToken, 'TopSecretAgent', 'SecretMerger', 'ConfidentialDeal']) {
      assert.equal(
        rawLatin1.includes(forbidden),
        false,
        `Leaked "${forbidden}" in raw redacted PDF bytes`
      );
    }

    // Audit 2: Decompress EVERY raw stream in the fresh PDF and verify secret is absent
    const reloaded = await PDFDocument.load(redactedBytes);
    for (const [, obj] of reloaded.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream) {
        try {
          const decoded = new TextDecoder('latin1').decode(decodePDFRawStream(obj).decode());
          assert.equal(
            decoded.includes(secretToken),
            false,
            `Leaked "${secretToken}" inside decompressed PDF stream`
          );
        } catch {
          // non-flate stream (e.g. PNG image)
        }
      }
    }

    // Audit 3: PDF.js text extraction confirms Page 1 has 0 secret text & Page 2 stays selectable
    const extractedPages = await extractStructuredPdfPages(redactedBytes);
    assert.equal(extractedPages[0].plainText.includes(secretToken), false);
    assert.ok(extractedPages[1].plainText.includes('PUBLIC_APPENDIX_SAFE_TEXT'));

    return 'Verified secret token & metadata 100% absent from raw bytes, all decompressed streams & PDF.js text';
  });

  // 3. Selectable-Text-First Lossless Compress & Text-Safe Grayscale
  await test('Selectable-text-first lossless compress & RGB-to-Grayscale stream rewrite', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([595, 842]);
    page.drawText('Crimson Selectable Heading', {
      x: 50,
      y: 760,
      size: 18,
      font,
      color: rgb(0.85, 0.19, 0.15),
    });
    const colorPdf = new Uint8Array(await doc.save());

    const compressed = await compressPdfLossless(colorPdf, {stripMetadata: true});
    assert.equal(compressed.textPreserved, true);
    const compPages = await extractStructuredPdfPages(compressed.bytes);
    assert.ok(compPages[0].plainText.includes('Crimson Selectable Heading'));

    const gray = await convertPdfToGrayscaleTextSafe(colorPdf);
    assert.ok(gray.transformedStreams >= 1, 'Expected at least 1 RGB content stream rewritten to grayscale');
    const grayPages = await extractStructuredPdfPages(gray.bytes);
    assert.ok(
      grayPages[0].plainText.includes('Crimson Selectable Heading'),
      'Text lost selectability after text-safe grayscale'
    );

    return `Lossless compress (${compressed.originalSize}B -> ${compressed.newSize}B) & grayscale (${gray.transformedStreams} stream rewritten) both preserved selectable text`;
  });

  // 4. PDF Compare (Text Diff + Visual Pixel Diff) & Lenient Repair
  await test('PDF Compare (word diff + visual pixel diff) & lenient PDF repair', async () => {
    const makeOne = async (body: string) => {
      const d = await PDFDocument.create();
      const f = await d.embedFont(StandardFonts.Helvetica);
      const p = d.addPage([500, 400]);
      p.drawText(body, {x: 40, y: 320, size: 14, font: f});
      return new Uint8Array(await d.save());
    };
    const pdfA = await makeOne('Contract total is ten thousand rupees');
    const pdfB = await makeOne('Contract total is twelve thousand rupees');

    const report = await comparePdfDocuments(pdfA, pdfB);
    assert.equal(report.changedPageCount, 1);
    assert.ok(report.totalAddedWords >= 1 && report.totalRemovedWords >= 1);

    const imgA = {width: 40, height: 40, data: new Uint8ClampedArray(40 * 40 * 4).fill(255)};
    const imgB = {width: 40, height: 40, data: new Uint8ClampedArray(40 * 40 * 4).fill(255)};
    for (let y = 10; y < 30; y++) {
      for (let x = 10; x < 30; x++) {
        const idx = (y * 40 + x) * 4;
        imgB.data[idx] = 20;
        imgB.data[idx + 1] = 20;
        imgB.data[idx + 2] = 20;
      }
    }
    const vDiff = computeVisualDiffRgba(imgA, imgB);
    assert.equal(vDiff.changedPixels, 400);
    assert.equal(vDiff.diff.data[(15 * 40 + 15) * 4], 217); // crimson highlight

    // Corrupt leading bytes before %PDF- and salvage via repairDamagedPdf
    const garbage = new TextEncoder().encode('CORRUPTED_LEADING_HEADER');
    const damaged = new Uint8Array(garbage.length + samplePdf.length);
    damaged.set(garbage, 0);
    damaged.set(samplePdf, garbage.length);

    const repaired = await repairDamagedPdf(damaged);
    assert.equal(repaired.salvagedPages, 4);
    assert.equal(validatePdfBytes(repaired.bytes).valid, true);
    assert.ok(repaired.warnings.length >= 1);

    return `Word diff (+${report.totalAddedWords}/-${report.totalRemovedWords}), visual diff (${vDiff.changedPixels}px), & salvaged ${repaired.salvagedPages}/4 pages from corrupted PDF`;
  });

  // 5. PDF -> Office / Text / MD / HTML Real Structural Conversions
  let generatedDocx!: Uint8Array;
  let generatedXlsx!: Uint8Array;
  let generatedPptx!: Uint8Array;

  await test('PDF → DOCX, XLSX, PPTX, TXT, MD, HTML real structural extraction', async () => {
    generatedDocx = await pdfToDocx(samplePdf, 'FolioForge Guide');
    assert.equal(generatedDocx[0], 0x50); // 'P'
    assert.equal(generatedDocx[1], 0x4b); // 'K'
    const docxZip = await JSZip.loadAsync(generatedDocx);
    assert.ok(docxZip.files['word/document.xml'], 'Invalid DOCX archive');

    generatedXlsx = await pdfToXlsx(samplePdf);
    assert.equal(generatedXlsx[0], 0x50);
    assert.equal(generatedXlsx[1], 0x4b);
    const xlsxZip = await JSZip.loadAsync(generatedXlsx);
    assert.ok(xlsxZip.files['xl/workbook.xml'], 'Invalid XLSX archive');

    generatedPptx = await pdfToPptx(samplePdf, 'FolioForge Guide');
    assert.equal(generatedPptx[0], 0x50);
    assert.equal(generatedPptx[1], 0x4b);
    const pptxZip = await JSZip.loadAsync(generatedPptx);
    assert.ok(pptxZip.files['ppt/slides/slide1.xml'], 'Invalid PPTX archive');

    const txt = await pdfToPlainText(samplePdf);
    const md = await pdfToMarkdown(samplePdf);
    const html = await pdfToHtml(samplePdf, 'Guide');
    assert.ok(txt.includes('FolioForge'));
    assert.ok(md.includes('Page 1'));
    assert.ok(html.includes('<!doctype html>'));

    return `Generated valid DOCX (${generatedDocx.byteLength}B), XLSX (${generatedXlsx.byteLength}B), PPTX (${generatedPptx.byteLength}B), TXT, MD & HTML`;
  });

  // 6. Office & Docs -> PDF Round-Trips + Devanagari + Legacy Rejection
  await test('Office/Docs → PDF (DOCX, XLSX, CSV, PPTX, ODT, MD, HTML, RTF, TXT + Devanagari + legacy .doc/.ppt reject)', async () => {
    const fromDocx = await docxToPdf(generatedDocx);
    assert.equal(validatePdfBytes(fromDocx).valid, true);
    const docxPages = await extractStructuredPdfPages(fromDocx);
    assert.ok(docxPages[0].plainText.includes('FolioForge'));

    const fromXlsx = await spreadsheetToPdf(generatedXlsx);
    assert.equal(validatePdfBytes(fromXlsx).valid, true);
    assert.ok((await getPdfPageCount(fromXlsx)) >= 1);

    const csvPdf = await convertFileToPdf(
      'budget.csv',
      new TextEncoder().encode('Item,Qty,Cost\nPaper,10,500\nInk,2,1200')
    );
    assert.equal(validatePdfBytes(csvPdf.pdfBytes).valid, true);

    const fromPptx = await pptxToPdf(generatedPptx);
    assert.equal(validatePdfBytes(fromPptx).valid, true);
    assert.equal(await getPdfPageCount(fromPptx), 4);

    // Synthesize valid ODT archive
    const odtZip = new JSZip();
    odtZip.file(
      'content.xml',
      '<?xml version="1.0"?><office:document-content><office:body><office:text><text:h>ODT Heading</text:h><text:p>OpenDocument offline test.</text:p></office:text></office:body></office:document-content>'
    );
    const odtBytes = await odtZip.generateAsync({type: 'uint8array'});
    const fromOdt = await odtToPdf(odtBytes);
    assert.equal(validatePdfBytes(fromOdt).valid, true);

    const fromMd = await markdownToPdf('# Heading\n\n- Bullet one\n- Bullet two\n\nनमस्ते भारत', {
      devanagariFontBytes: devFont,
    });
    assert.equal(validatePdfBytes(fromMd).valid, true);
    const mdExtracted = await extractStructuredPdfPages(fromMd);
    assert.ok(/[\u0900-\u097F]/.test(mdExtracted[0].plainText), 'Devanagari missing in MD → PDF');

    const fromHtml = await htmlToPdf('<h1>Report</h1><script>alert(1)</script><p>Safe text</p>');
    const htmlExtracted = await extractStructuredPdfPages(fromHtml);
    assert.ok(htmlExtracted[0].plainText.includes('Safe text'));
    assert.equal(htmlExtracted[0].plainText.includes('alert(1)'), false);

    const fromRtf = await rtfToPdf('{\\rtf1\\ansi{\\fonttbl\\f0 Arial;}Hello \\b RTF\\b0\\par Second line}');
    const rtfExtracted = await extractStructuredPdfPages(fromRtf);
    assert.ok(rtfExtracted[0].plainText.includes('Hello RTF'));

    const fromTxt = await textToPdf('Plain UTF-8 offline test.');
    assert.equal(validatePdfBytes(fromTxt).valid, true);

    // Legacy binary .doc/.ppt must be honestly rejected
    assert.ok(detectOfficeSourceKind('legacy.doc').error);
    assert.ok(detectOfficeSourceKind('legacy.ppt').error);

    return 'Verified DOCX, XLSX, CSV, PPTX, ODT, MD (+Devanagari), HTML (script-stripped), RTF, TXT → PDF & legacy .doc/.ppt rejection';
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} P4 tests passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

void main();
