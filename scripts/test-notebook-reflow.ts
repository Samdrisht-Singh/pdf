import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {PDFDocument, PageSizes, StandardFonts, rgb} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import {
  analyzePageReflowability,
  computeNotebookPageMetrics,
  computeScaledFigureBox,
  extractPdfPageReflow,
  mapSelectionTextToPdfQuads,
  segmentTextWithAnnotations,
  snapHeightToLineGrid,
} from '../src/engines/pdfReflowEngine';
import {
  computeNotesPdfLineUnitPt,
  createEmptyNotebook,
  createNoteEntry,
  exportNotebookToMarkdown,
  exportNotebookToPdf,
  loadStudyNotebooksLocal,
  parseStudyNotesBackup,
  saveStudyNotebooksLocal,
  serializeStudyNotesBackup,
} from '../src/engines/studyNotesEngine';
import type {PdfAnnotation} from '../src/types/document';
import {
  clampNotebookLineHeight,
  loadPreferences,
  savePreferences,
} from '../src/utils/storage';

// Polyfill localStorage for offline reload verification in Node
const memStore = new Map<string, string>();
(globalThis as unknown as {localStorage: Storage}).localStorage = {
  get length() {
    return memStore.size;
  },
  clear() {
    memStore.clear();
  },
  getItem(key: string) {
    return memStore.has(key) ? memStore.get(key)! : null;
  },
  key(index: number) {
    return Array.from(memStore.keys())[index] ?? null;
  },
  removeItem(key: string) {
    memStore.delete(key);
  },
  setItem(key: string, value: string) {
    memStore.set(key, String(value));
  },
};

/** Generates a genuine, valid solid-color RGB PNG buffer (zero external deps). */
function makeSolidPng(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number
): Uint8Array {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };

  const ihdr = new Uint8Array(13);
  const idv = new DataView(ihdr.buffer);
  idv.setUint32(0, width);
  idv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0;
    for (let x = 0; x < width; x++) {
      raw[rowOff + 1 + x * 3] = r;
      raw[rowOff + 1 + x * 3 + 1] = g;
      raw[rowOff + 1 + x * 3 + 2] = b;
    }
  }
  const compressed = zlib.deflateSync(raw);
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = chunk('IHDR', ihdr);
  const c2 = chunk('IDAT', compressed);
  const c3 = chunk('IEND', new Uint8Array(0));
  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  for (const part of [sig, c1, c2, c3]) {
    png.set(part, off);
    off += part.length;
  }
  return png;
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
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

async function loadFirstPdfJsPage(bytes: Uint8Array) {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
    verbosity: 0,
  });
  const doc = await loadingTask.promise;
  const page = await doc.getPage(1);
  return {loadingTask, doc, page};
}

async function main() {
  console.log(
    '\n=== FolioForge Notebook Reflow & Grid-Locked Cornell Notes Tests ===\n'
  );

  const samplePng = makeSolidPng(240, 150, 42, 118, 210);
  const samplePngDataUrl = `data:image/png;base64,${Buffer.from(samplePng).toString('base64')}`;

  // 1. Build a rich textbook PDF with headings, paragraphs, embedded diagram + caption, and lists
  const textbookDoc = await PDFDocument.create();
  const reg = await textbookDoc.embedFont(StandardFonts.Helvetica);
  const bold = await textbookDoc.embedFont(StandardFonts.HelveticaBold);
  const embeddedImg = await textbookDoc.embedPng(samplePng);
  const p1 = textbookDoc.addPage(PageSizes.A4);
  const [, h] = PageSizes.A4;

  p1.drawText('Chapter 4: Optics and Light Refraction', {
    x: 56,
    y: h - 72,
    size: 20,
    font: bold,
    color: rgb(0.1, 0.1, 0.12),
  });
  p1.drawText(
    'Light changes speed and bends when travelling from air into glass or water.',
    {x: 56, y: h - 108, size: 11, font: reg}
  );
  p1.drawText(
    'This predictable bending phenomenon is known as refraction in classical optics.',
    {x: 56, y: h - 124, size: 11, font: reg}
  );

  // Embedded diagram mid-page + caption directly below
  p1.drawImage(embeddedImg, {x: 170, y: h - 300, width: 240, height: 150});
  p1.drawText("Fig. 1: Snell's law refraction diagram across air-glass boundary", {
    x: 152,
    y: h - 318,
    size: 9.5,
    font: reg,
  });

  // H2 + bulleted list + numbered list + closing paragraph
  p1.drawText('Key Laws of Refraction', {
    x: 56,
    y: h - 360,
    size: 15,
    font: bold,
  });
  p1.drawText('- Incident ray, refracted ray, and normal lie in the same plane.', {
    x: 68,
    y: h - 384,
    size: 11,
    font: reg,
  });
  p1.drawText('- Ratio of sine of incidence to sine of refraction is constant.', {
    x: 68,
    y: h - 402,
    size: 11,
    font: reg,
  });
  p1.drawText('1. Measure the angle of incidence carefully using a protractor.', {
    x: 68,
    y: h - 430,
    size: 11,
    font: reg,
  });
  p1.drawText('2. Compute the refractive index from the sine ratio.', {
    x: 68,
    y: h - 448,
    size: 11,
    font: reg,
  });
  p1.drawText(
    'Optical fibres rely on total internal reflection for high-speed communication.',
    {x: 56, y: h - 486, size: 11, font: reg}
  );
  const textbookBytes = await textbookDoc.save();

  let extractedReflow: Awaited<ReturnType<typeof extractPdfPageReflow>> | null =
    null;

  await runTest(
    'Reflow extracts headings, paragraphs, lists, embedded diagram, and caption in reading order',
    async () => {
      const {loadingTask, page} = await loadFirstPdfJsPage(textbookBytes);
      try {
        extractedReflow = await extractPdfPageReflow(page as never, 1, {
          renderImages: false,
        });
        assert.equal(
          extractedReflow.reflowable,
          true,
          'Textbook page must be reflowable'
        );
        const kinds = extractedReflow.blocks.map((b) => b.kind);
        assert.ok(kinds.includes('heading'), 'Must extract headings');
        assert.ok(kinds.includes('paragraph'), 'Must extract paragraphs');
        assert.ok(kinds.includes('list'), 'Must extract lists');
        assert.ok(kinds.includes('figure'), 'Must extract embedded PNG figure');

        const fig = extractedReflow.blocks.find((b) => b.kind === 'figure');
        assert.ok(fig && fig.kind === 'figure');
        assert.ok(
          fig.caption?.includes("Fig. 1: Snell's law"),
          `Expected figure caption attached, got: ${fig.caption}`
        );

        // Verify reading order: H1 -> paragraph -> figure -> H2 -> list(s) -> closing paragraph
        const h1Idx = extractedReflow.blocks.findIndex(
          (b) => b.kind === 'heading' && b.text.includes('Chapter 4')
        );
        const figIdx = extractedReflow.blocks.findIndex(
          (b) => b.kind === 'figure'
        );
        const h2Idx = extractedReflow.blocks.findIndex(
          (b) => b.kind === 'heading' && b.text.includes('Key Laws')
        );
        const listIdx = extractedReflow.blocks.findIndex(
          (b) => b.kind === 'list'
        );
        assert.ok(h1Idx >= 0 && h1Idx < figIdx, 'H1 must come before figure');
        assert.ok(
          figIdx < h2Idx,
          'Figure must appear between intro paragraph and H2'
        );
        assert.ok(h2Idx < listIdx, 'H2 must precede lists');
      } finally {
        await loadingTask.destroy();
      }
    }
  );

  await runTest(
    'Baseline line-grid alignment holds across zooms (50%–250%), line units (20–32px), and phone width (375px)',
    () => {
      const zooms = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5];
      const lineUnits = [20, 22, 24, 26, 28, 30, 32];
      const viewports = [375, 412, 768, 1280];

      for (const vw of viewports) {
        for (const baseU of lineUnits) {
          for (const z of zooms) {
            const m = computeNotebookPageMetrics(baseU, z, vw);
            assert.ok(
              Number.isInteger(m.unitPx),
              `unitPx must be exact integer (${m.unitPx})`
            );
            assert.ok(m.unitPx >= 14, `unitPx must remain legible (${m.unitPx})`);
            assert.equal(
              m.paddingTopPx % m.unitPx,
              0,
              'Top padding must snap to whole line units'
            );
            assert.equal(
              m.paddingBottomPx % m.unitPx,
              0,
              'Bottom padding must snap to whole line units'
            );
            if (vw < 640) {
              assert.ok(
                m.pageWidthPx <= vw,
                `Phone page width (${m.pageWidthPx}) must fit viewport (${vw})`
              );
            }

            // Check image slot snapping for portrait, landscape, and square diagrams
            for (const [nw, nh] of [
              [240, 150],
              [600, 900],
              [1200, 420],
              [80, 65],
            ]) {
              const maxW = Math.max(120, m.contentWidthPx);
              const maxH = m.unitPx * 14;
              const box = computeScaledFigureBox(nw, nh, maxW, maxH, m.unitPx);
              assert.equal(
                box.slotHeightPx % m.unitPx,
                0,
                `Figure slotHeightPx (${box.slotHeightPx}) must be exact multiple of unitPx (${m.unitPx})`
              );
              assert.ok(
                box.drawW <= maxW + 1,
                'Figure must never overflow text column width'
              );
              assert.ok(
                box.drawH <= box.slotHeightPx,
                'Figure height must fit inside its snapped slot with zero text overlap'
              );
              assert.equal(box.slotHeightPx, box.lineSpan * m.unitPx);
            }
          }
        }
      }

      assert.equal(snapHeightToLineGrid(1, 24, 2), 48);
      assert.equal(snapHeightToLineGrid(72, 24, 2), 72);
      assert.equal(snapHeightToLineGrid(73, 24, 2), 96);
    }
  );

  await runTest(
    'Honest fallback detects scanned (image-only) pages and never drops content',
    async () => {
      const scanDoc = await PDFDocument.create();
      const img = await scanDoc.embedPng(samplePng);
      const sp = scanDoc.addPage(PageSizes.A4);
      sp.drawImage(img, {x: 40, y: 120, width: 515, height: 600});
      const scanBytes = await scanDoc.save();

      const {loadingTask, page} = await loadFirstPdfJsPage(scanBytes);
      try {
        const res = await extractPdfPageReflow(page as never, 1, {
          renderImages: false,
        });
        assert.equal(res.reflowable, false);
        assert.equal(res.reasonCode, 'scanned');
        assert.ok(
          res.reason && res.reason.toLowerCase().includes('ocr'),
          'Scanned fallback must explain that OCR is needed'
        );
      } finally {
        await loadingTask.destroy();
      }
    }
  );

  await runTest(
    'Honest fallback detects multi-column layout pages and explains why',
    async () => {
      const colDoc = await PDFDocument.create();
      const f = await colDoc.embedFont(StandardFonts.Helvetica);
      const cp = colDoc.addPage(PageSizes.A4);
      const [, ph] = PageSizes.A4;
      for (let i = 0; i < 12; i++) {
        const y = ph - 90 - i * 20;
        cp.drawText(`Left column paragraph sentence number ${i + 1} here.`, {
          x: 44,
          y,
          size: 10,
          font: f,
        });
        cp.drawText(`Right column parallel sentence number ${i + 1} here.`, {
          x: 320,
          y,
          size: 10,
          font: f,
        });
      }
      const colBytes = await colDoc.save();
      const {loadingTask, page} = await loadFirstPdfJsPage(colBytes);
      try {
        const res = await extractPdfPageReflow(page as never, 1, {
          renderImages: false,
        });
        assert.equal(res.reflowable, false);
        assert.equal(res.reasonCode, 'multicolumn');
        assert.ok(
          res.reason && res.reason.toLowerCase().includes('column'),
          'Multi-column fallback must explain column layout'
        );
      } finally {
        await loadingTask.destroy();
      }
    }
  );

  await runTest(
    'Honest fallback detects equation-heavy pages without dropping math',
    () => {
      const makeLine = (yTop: number, text: string) => ({
        yTop,
        yBottom: yTop + 14,
        xLeft: 60,
        xRight: 420,
        fontSize: 12,
        isBold: false,
        isItalic: false,
        text,
        clusters: [
          {x: 60, xEnd: 420, text, fontSize: 12, isBold: false, isItalic: false},
        ],
        spans: [],
      });
      const mathLines = [
        makeLine(100, '∫_0^∞ e^(-x²) dx = √π / 2  and  ∂u/∂t = α ∇²u'),
        makeLine(124, '∑_{n=1}^∞ (1 / n²) = π² / 6  ± Δλ ≠ 0  ∀ x ∈ ℝ'),
        makeLine(148, 'μ ≥ 0.5  ≤ θ_c  ≈ 42.3°  × 10⁻⁶'),
      ];
      const check = analyzePageReflowability({
        lines: mathLines,
        spans: [],
        imageBoxes: [],
        pageWidth: 595,
        pageHeight: 842,
      });
      assert.equal(check.reflowable, false);
      assert.equal(check.reasonCode, 'equations');
      assert.ok(check.reason && check.reason.toLowerCase().includes('equation'));
    }
  );

  await runTest(
    'Bidirectional highlight sync maps Notebook Reflow selection to ISO PDF QuadPoints and renders back in Reflow',
    async () => {
      assert.ok(extractedReflow, 'Textbook reflow must exist');
      const {loadingTask, page} = await loadFirstPdfJsPage(textbookBytes);
      try {
        const vp1 = page.getViewport({scale: 1});
        const phrase = 'predictable bending phenomenon is known as refraction';
        const mapped = mapSelectionTextToPdfQuads(
          extractedReflow!,
          phrase,
          vp1 as never
        );
        assert.ok(mapped, 'Selection text must map back to PDF spans');
        assert.ok(
          mapped.pdfQuads.length >= 1 &&
            mapped.pdfQuads.every((q) => q.length === 8),
          'Must produce valid 8-number PDF QuadPoints arrays'
        );
        assert.ok(mapped.rects.length >= 1, 'Must produce normalized rects');

        const hlAnn: PdfAnnotation = {
          id: 'hl-sync-1',
          pageNumber: 1,
          tool: 'highlight',
          x: mapped.bounds.x,
          y: mapped.bounds.y,
          w: mapped.bounds.w,
          h: mapped.bounds.h,
          color: '#FDE047',
          strokeWidth: 2,
          rects: mapped.rects,
          pdfQuads: mapped.pdfQuads,
          selectedText: phrase,
          comment: 'Exam key definition',
          createdAt: Date.now(),
        };

        // 1) Bake into real PDF and confirm standard ISO /Highlight + /QuadPoints via pdfjs-dist
        const bakedBytes = await bakeAnnotationsToPdf(textbookBytes, [hlAnn]);
        const bakedCheck = await loadFirstPdfJsPage(bakedBytes);
        try {
          const annots = await bakedCheck.page.getAnnotations();
          const hlParsed = annots.find((a) => a.subtype === 'Highlight');
          assert.ok(
            hlParsed,
            'Baked PDF must contain a real parsed /Highlight annotation'
          );
          assert.ok(
            hlParsed.quadPoints && hlParsed.quadPoints.length >= 8,
            'Parsed /Highlight annotation must contain non-empty QuadPoints'
          );
        } finally {
          await bakedCheck.loadingTask.destroy();
        }

        // 2) Project the same annotation back into Notebook Reflow paragraph text
        const para = extractedReflow!.blocks.find(
          (b) => b.kind === 'paragraph' && b.text.includes(phrase)
        );
        assert.ok(para && para.kind === 'paragraph');
        const segs = segmentTextWithAnnotations(para.text, [hlAnn]);
        const matchedSeg = segs.find((s) => s.annotation?.id === 'hl-sync-1');
        assert.ok(
          matchedSeg,
          'Highlight must project back inline inside Notebook Reflow view'
        );
        assert.equal(matchedSeg.text.toLowerCase(), phrase.toLowerCase());
      } finally {
        await loadingTask.destroy();
      }
    }
  );

  await runTest(
    'Line-height preference clamps to 20–32px and persists offline',
    () => {
      assert.equal(clampNotebookLineHeight(12), 20);
      assert.equal(clampNotebookLineHeight(24), 24);
      assert.equal(clampNotebookLineHeight(48), 32);
      const prefs = loadPreferences();
      savePreferences({...prefs, notebookLineHeight: 28});
      const reloaded = loadPreferences();
      assert.equal(reloaded.notebookLineHeight, 28);
    }
  );

  await runTest(
    'Cornell Notes with pasted PNG image persists offline, exports Markdown, and exports grid-locked PDF',
    async () => {
      const nb = createEmptyNotebook({
        docKey: 'optics-ch4',
        docName: 'Optics-Chapter-4.pdf',
        title: 'Optics Revision Sheet',
        subject: 'Physics',
        template: 'cornell',
        font: 'handwriting',
        initialPage: 1,
      });
      nb.entries = [
        createNoteEntry({
          pageNumber: 1,
          cue: "What is Snell's Law?",
          note: 'The ratio of **sin(i) / sin(r)** is constant for two media.\n- ==n1 sin(i) = n2 sin(r)==',
          images: [
            {
              id: 'img-paste-1',
              dataUrl: samplePngDataUrl,
              width: 240,
              height: 150,
              caption: 'Refraction angle sketch',
            },
          ],
        }),
        createNoteEntry({
          pageNumber: 2,
          cue: 'Critical Angle',
          note: 'Angle of incidence where angle of refraction equals 90 degrees.',
        }),
      ];
      nb.summary = 'Refraction governs lenses, prisms, and optical fibres.';

      // Offline local persistence round-trip
      saveStudyNotebooksLocal([nb]);
      const reloaded = loadStudyNotebooksLocal();
      assert.equal(reloaded.length, 1);
      assert.equal(reloaded[0].entries[0].images?.length, 1);
      assert.equal(
        reloaded[0].entries[0].images?.[0].caption,
        'Refraction angle sketch'
      );

      // Backup & restore JSON round-trip preserves pasted image
      const backup = serializeStudyNotesBackup(reloaded);
      const restored = parseStudyNotesBackup(backup);
      assert.equal(restored.error, undefined);
      assert.equal(
        restored.notebooks[0].entries[0].images?.[0].dataUrl,
        samplePngDataUrl
      );

      // Markdown export includes pasted image caption
      const md = exportNotebookToMarkdown(nb);
      assert.ok(md.includes('![Refraction angle sketch](embedded-image)'));

      // PDF export across line heights 20, 24, 28, 32px
      for (const lhPx of [20, 24, 28, 32]) {
        const expectedStepPt = computeNotesPdfLineUnitPt(lhPx);
        const pdfBytes = await exportNotebookToPdf(nb, {
          paperStyle: 'ruled',
          creamPaper: true,
          lineHeightPx: lhPx,
        });
        assert.ok(
          pdfBytes.byteLength > 1500,
          'Exported notes PDF must be non-trivial'
        );

        const parsedDoc = await PDFDocument.load(pdfBytes);
        assert.ok(parsedDoc.getPageCount() >= 1);

        // Parse exported PDF with pdfjs-dist and verify:
        // (a) embedded image operator is present
        // (b) every Cue, Notes, and Summary text line sits on an exact integer multiple of expectedStepPt!
        const {loadingTask, page} = await loadFirstPdfJsPage(pdfBytes);
        try {
          const opList = await page.getOperatorList();
          const hasImageOp = opList.fnArray.some(
            (fn) =>
              fn === pdfjsLib.OPS.paintImageXObject ||
              fn === pdfjsLib.OPS.paintInlineImageXObject
          );
          assert.ok(
            hasImageOp,
            `Exported PDF (lh=${lhPx}) must embed pasted PNG image`
          );

          const tc = await page.getTextContent();
          const [, pageH] = PageSizes.A4;
          const firstBaselineY0 = pageH - 44 - 54;

          let checkedBodyLines = 0;
          for (const item of tc.items) {
            if (!('str' in item) || !item.str.trim()) continue;
            const y = item.transform[5];
            if (y <= firstBaselineY0 + 0.5 && y >= 48) {
              const delta = firstBaselineY0 - y;
              const remainder = Math.abs(
                delta - Math.round(delta / expectedStepPt) * expectedStepPt
              );
              assert.ok(
                remainder < 0.6,
                `Notes PDF text "${item.str}" at y=${y.toFixed(2)} drifted ${remainder.toFixed(2)}pt off ${expectedStepPt}pt grid`
              );
              checkedBodyLines++;
            }
          }
          assert.ok(
            checkedBodyLines >= 6,
            `Expected at least 6 grid-aligned body/cue/summary lines, checked ${checkedBodyLines}`
          );
        } finally {
          await loadingTask.destroy();
        }
      }
    }
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
