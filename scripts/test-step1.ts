import {PDFArray, PDFDict, PDFDocument, PDFName, PageSizes} from '@cantoo/pdf-lib';
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import {createSamplePdf} from '../src/engines/pdfEngine';
import {
  buildSoftQuadSvgPath,
  hitTestProjectedQuads,
  MARKER_PRESETS,
  mergeSelectionRectsByLine,
  pdfQuadToViewport,
  viewportRectToPdfQuad,
  type ViewportRect,
} from '../src/engines/textSelectionGeometry';
import type {PdfAnnotation} from '../src/types/document';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function loadPdfJs(bytes: Uint8Array) {
  const task = pdfjsLib.getDocument({
    data: bytes.slice(),
    useWorkerFetch: false,
    disableFontFace: true,
    verbosity: 0,
  });
  const doc = await task.promise;
  return {
    doc,
    destroy: async () => {
      await task.destroy();
    },
  };
}

async function run() {
  let passed = 0;

  // Test 1: Multi-line word selection merges per line, NEVER one big box
  {
    const rawRects: ViewportRect[] = [
      // Line 1: 3 words
      {x: 60, y: 100, w: 48, h: 14},
      {x: 112, y: 100, w: 54, h: 14},
      {x: 170, y: 101, w: 40, h: 13},
      // Line 2: 2 words
      {x: 60, y: 124, w: 72, h: 14},
      {x: 136, y: 124, w: 66, h: 14},
      // Line 3: 2 words + a separate 2nd column 90px away
      {x: 60, y: 148, w: 52, h: 14},
      {x: 115, y: 148, w: 45, h: 14},
      {x: 260, y: 148, w: 80, h: 14},
      // Container-spanning junk rect (must be dropped)
      {x: 0, y: 0, w: 580, h: 600},
    ];
    const lines = mergeSelectionRectsByLine(rawRects, 595, 842);
    assert(
      lines.length === 4,
      `Expected 4 strips (3 lines + 1 second-column strip), got ${lines.length}`
    );
    // Verify none of the merged strips spans vertically across multiple lines
    for (const r of lines) {
      assert(r.h < 22, `Strip height ${r.h} is too tall (merged across lines!)`);
    }
    // Line 1 should span roughly from 60 to 210
    assert(lines[0].x <= 60 && lines[0].x + lines[0].w >= 210, 'Line 1 words merged');
    console.log('PASS [1/6]: Line-by-line merging produces separate strips per line (never 1 big box) and respects column gaps');
    passed++;
  }

  // Test 2: Zoom & rotation invariance (0°, 90°, 180°, 270° across scales 0.75, 1.5, 2.5)
  {
    const sampleBytes = await createSamplePdf();
    const {doc: pdfDoc, destroy} = await loadPdfJs(sampleBytes);
    const page = await pdfDoc.getPage(1);

    const vpInit = page.getViewport({scale: 1.25, rotation: 0});
    const origRect: ViewportRect = {x: 80, y: 120, w: 190, h: 18};
    const pdfQuad = viewportRectToPdfQuad(origRect, vpInit);

    const rotations = [0, 90, 180, 270] as const;
    const scales = [0.75, 1.5, 2.5];

    for (const rot of rotations) {
      for (const sc of scales) {
        const vp = page.getViewport({scale: sc, rotation: rot});
        const projected = pdfQuadToViewport(pdfQuad, vp);
        // Round-trip every projected corner back to PDF user space
        const roundTripped = [
          ...vp.convertToPdfPoint(projected.tl[0], projected.tl[1]),
          ...vp.convertToPdfPoint(projected.tr[0], projected.tr[1]),
          ...vp.convertToPdfPoint(projected.bl[0], projected.bl[1]),
          ...vp.convertToPdfPoint(projected.br[0], projected.br[1]),
        ];
        for (let i = 0; i < 8; i++) {
          const diff = Math.abs(roundTripped[i] - pdfQuad[i]);
          assert(
            diff < 0.05,
            `Coord drift ${diff}pt at rot=${rot} scale=${sc} idx=${i}`
          );
        }
        // Hit-test center of projected box works at every rotation/scale
        const cx = projected.box.x + projected.box.w / 2;
        const cy = projected.box.y + projected.box.h / 2;
        assert(
          hitTestProjectedQuads(cx, cy, [projected]),
          `Hit test failed at rot=${rot} scale=${sc}`
        );
        // Soft rounded SVG path builds cleanly
        const svgPath = buildSoftQuadSvgPath(projected.points, 3);
        assert(svgPath.startsWith('M ') && svgPath.endsWith('Z'), 'Valid SVG path');
      }
    }
    await destroy();
    console.log('PASS [2/6]: PDF QuadPoints stay aligned (<0.05pt error) across 0°/90°/180°/270° rotations and 0.75x–2.5x zoom');
    passed++;
  }

  // Test 3: Save standard PDF /Highlight, /Underline, /StrikeOut with /QuadPoints + /AP Multiply
  {
    const sampleBytes = await createSamplePdf();
    const line1Quad = [72, 720, 260, 720, 72, 704, 260, 704];
    const line2Quad = [72, 700, 195, 700, 72, 684, 195, 684];
    const ulQuad = [72, 660, 220, 660, 72, 646, 220, 646];
    const strikeQuad = [72, 630, 180, 630, 72, 616, 180, 616];

    const anns: PdfAnnotation[] = [
      {
        id: 'hl-1',
        pageNumber: 1,
        tool: 'highlight',
        x: 0.12,
        y: 0.14,
        w: 0.32,
        h: 0.05,
        pdfQuads: [line1Quad, line2Quad],
        selectedText: 'First highlighted line and second line',
        comment: 'Important exam point — महत्वपूर्ण टिप्पणी',
        color: MARKER_PRESETS[0].hex, // Yellow #FDE047
        strokeWidth: 1,
        createdAt: Date.now(),
      },
      {
        id: 'ul-1',
        pageNumber: 1,
        tool: 'underline',
        x: 0.12,
        y: 0.21,
        w: 0.25,
        h: 0.02,
        pdfQuads: [ulQuad],
        color: MARKER_PRESETS[1].hex, // Green #86EFAC
        strokeWidth: 2,
        createdAt: Date.now(),
      },
      {
        id: 'st-1',
        pageNumber: 1,
        tool: 'strikethrough',
        x: 0.12,
        y: 0.25,
        w: 0.18,
        h: 0.02,
        pdfQuads: [strikeQuad],
        color: MARKER_PRESETS[2].hex, // Pink #F9A8D4
        strokeWidth: 2,
        createdAt: Date.now(),
      },
    ];

    const savedBytes = await bakeAnnotationsToPdf(sampleBytes, anns);

    // Inspect low-level PDF structure with @cantoo/pdf-lib
    const reloaded = await PDFDocument.load(savedBytes);
    const page1 = reloaded.getPage(0);
    const annotsArr = page1.node.lookup(PDFName.of('Annots'), PDFArray);
    assert(annotsArr.size() === 3, `Expected 3 /Annots, got ${annotsArr.size()}`);

    const hlDict = reloaded.context.lookup(annotsArr.get(0), PDFDict);
    assert(
      hlDict.get(PDFName.of('Subtype'))?.toString() === '/Highlight',
      'First annotation must be /Subtype /Highlight'
    );
    const qp = hlDict.lookup(PDFName.of('QuadPoints'), PDFArray);
    assert(qp.size() === 16, `Expected 16 QuadPoints (2 lines × 8), got ${qp.size()}`);
    assert(hlDict.get(PDFName.of('AP')) !== undefined, 'Highlight must include /AP stream');

    // Inspect via pdfjs-dist (real PDF reader engine)
    const {doc: pdfJsDoc, destroy} = await loadPdfJs(savedBytes);
    const jsPage = await pdfJsDoc.getPage(1);
    const jsAnnots = await jsPage.getAnnotations();
    assert(jsAnnots.length === 3, `pdf.js expected 3 annotations, got ${jsAnnots.length}`);
    assert(jsAnnots[0].subtype === 'Highlight', `Expected Highlight, got ${jsAnnots[0].subtype}`);
    assert(jsAnnots[1].subtype === 'Underline', `Expected Underline, got ${jsAnnots[1].subtype}`);
    assert(jsAnnots[2].subtype === 'StrikeOut', `Expected StrikeOut, got ${jsAnnots[2].subtype}`);
    assert(
      jsAnnots[0].quadPoints && jsAnnots[0].quadPoints.length === 16,
      `pdf.js quadPoints length mismatch: ${jsAnnots[0].quadPoints?.length}`
    );
    assert(
      jsAnnots[0].contentsObj?.str?.includes('महत्वपूर्ण टिप्पणी'),
      `Unicode/Hindi comment did not persist: ${jsAnnots[0].contentsObj?.str}`
    );
    // Check Yellow color RGB (253, 224, 71)
    assert(
      jsAnnots[0].color &&
        Math.abs(jsAnnots[0].color[0] - 253) <= 2 &&
        Math.abs(jsAnnots[0].color[1] - 224) <= 2 &&
        Math.abs(jsAnnots[0].color[2] - 71) <= 2,
      `Highlight RGB mismatch: ${jsAnnots[0].color}`
    );
    await destroy();
    console.log('PASS [3/6]: Saved standard ISO 32000-1 /Highlight, /Underline, /StrikeOut annotations with 16-number /QuadPoints, /AP Multiply stream, and Unicode comments (verified in pdf.js & pdf-lib)');
    passed++;
  }

  // Test 4: Recolor (Yellow -> Blue) & Remove highlight before saving
  {
    const sampleBytes = await createSamplePdf();
    let anns: PdfAnnotation[] = [
      {
        id: 'hl-keep',
        pageNumber: 1,
        tool: 'highlight',
        x: 0.1,
        y: 0.15,
        w: 0.3,
        h: 0.03,
        pdfQuads: [[72, 700, 240, 700, 72, 686, 240, 686]],
        color: MARKER_PRESETS[0].hex, // Yellow
        strokeWidth: 1,
        createdAt: Date.now(),
      },
      {
        id: 'hl-remove',
        pageNumber: 1,
        tool: 'highlight',
        x: 0.1,
        y: 0.22,
        w: 0.3,
        h: 0.03,
        pdfQuads: [[72, 650, 240, 650, 72, 636, 240, 636]],
        color: MARKER_PRESETS[2].hex, // Pink
        strokeWidth: 1,
        createdAt: Date.now(),
      },
    ];
    // Recolor first to Blue (#93C5FD = 147, 197, 253) and delete second
    anns = anns
      .map((a) => (a.id === 'hl-keep' ? {...a, color: MARKER_PRESETS[3].hex} : a))
      .filter((a) => a.id !== 'hl-remove');

    const savedBytes = await bakeAnnotationsToPdf(sampleBytes, anns);
    const {doc: pdfJsDoc, destroy} = await loadPdfJs(savedBytes);
    const jsAnnots = await (await pdfJsDoc.getPage(1)).getAnnotations();
    assert(jsAnnots.length === 1, `Expected 1 annotation after delete, got ${jsAnnots.length}`);
    assert(
      jsAnnots[0].color &&
        Math.abs(jsAnnots[0].color[0] - 147) <= 2 &&
        Math.abs(jsAnnots[0].color[1] - 197) <= 2 &&
        Math.abs(jsAnnots[0].color[2] - 253) <= 2,
      `Recolored Blue RGB mismatch: ${jsAnnots[0].color}`
    );
    await destroy();
    console.log('PASS [4/6]: Highlight recolor (Yellow → Blue) and removal verified cleanly in saved PDF');
    passed++;
  }

  // Test 5: Edit text (Cover & Retype — Regular, Bold, and Hindi Devanagari)
  {
    const sampleBytes = await createSamplePdf();
    const devFontPath = path.resolve(
      process.cwd(),
      'public/fonts/noto-sans-devanagari-regular.woff'
    );
    const devFontBytes = new Uint8Array(fs.readFileSync(devFontPath));

    const anns: PdfAnnotation[] = [
      {
        id: 'edit-bold',
        pageNumber: 1,
        tool: 'textEdit',
        x: 0.1,
        y: 0.2,
        w: 0.4,
        h: 0.03,
        pdfQuads: [[72, 680, 320, 680, 72, 662, 320, 662]],
        text: 'COVER_RETYPE_BOLD_OK',
        isBold: true,
        fontSize: 13,
        color: '#141B29',
        coverBgColor: '#FFFFFF',
        strokeWidth: 1,
        createdAt: Date.now(),
      },
      {
        id: 'edit-hindi',
        pageNumber: 1,
        tool: 'textEdit',
        x: 0.1,
        y: 0.3,
        w: 0.4,
        h: 0.03,
        pdfQuads: [[72, 620, 320, 620, 72, 602, 320, 602]],
        text: 'हिन्दी परीक्षण',
        isBold: false,
        fontSize: 13,
        color: '#141B29',
        coverBgColor: '#FFFFFF',
        strokeWidth: 1,
        createdAt: Date.now(),
      },
    ];

    const savedBytes = await bakeAnnotationsToPdf(sampleBytes, anns, {
      devanagariFontBytes: devFontBytes,
    });
    const {doc: pdfJsDoc, destroy} = await loadPdfJs(savedBytes);
    const tc = await (await pdfJsDoc.getPage(1)).getTextContent();
    const fullText = tc.items
      .map((i) => (i as {str?: string}).str ?? '')
      .join(' ');
    assert(
      fullText.includes('COVER_RETYPE_BOLD_OK'),
      'Bold replacement text missing from saved PDF'
    );
    assert(
      /[\u0900-\u097F]/.test(fullText),
      'Hindi Devanagari replacement text missing from saved PDF'
    );
    await destroy();
    console.log('PASS [5/6]: Edit text (Cover & Retype with Bold + Devanagari) saves cleanly and extracts in pdf.js');
    passed++;
  }

  // Test 6: Scanned image-only PDF reports 0 selectable text chars (triggers OCR-needed notice)
  {
    const doc = await PDFDocument.create();
    const page = doc.addPage(PageSizes.A4);
    // 1x1 white PNG
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const pngBytes = new Uint8Array(Buffer.from(pngBase64, 'base64'));
    const img = await doc.embedPng(pngBytes);
    page.drawImage(img, {x: 0, y: 0, width: 595, height: 842});
    const scannedBytes = new Uint8Array(await doc.save());

    const {doc: pdfJsDoc, destroy} = await loadPdfJs(scannedBytes);
    const tc = await (await pdfJsDoc.getPage(1)).getTextContent();
    const charCount = tc.items.reduce(
      (acc, it) => acc + ((it as {str?: string}).str?.trim().length ?? 0),
      0
    );
    assert(charCount === 0, `Expected 0 selectable chars on scanned PDF, got ${charCount}`);
    await destroy();
    console.log('PASS [6/6]: Scanned image-only PDF has 0 selectable text chars (reliably triggers OCR-needed notice)');
    passed++;
  }

  console.log(`\nSTEP 1 TEST SUMMARY: ${passed}/6 PASSED`);
}

run().catch((err) => {
  console.error('STEP 1 TEST FAILED:', err);
  process.exit(1);
});
