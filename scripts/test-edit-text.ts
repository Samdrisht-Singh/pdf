import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {exportNotebookViewToPdf} from '../src/engines/notebookExportEngine';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import type {ReflowPageData} from '../src/engines/pdfReflowEngine';
import {
  applyFormatToAnnotationPatch,
  computeNonOverlappingTextOffsets,
  estimateWrappedTextHeight,
  extractFormatFromAnnotation,
  extractGroupedLinesFromPdfPage,
  findAndReplaceTextEdits,
  groupLinesIntoParagraphBlocks,
  groupPdfTextItemsIntoLines,
  inferFontFamily,
  TEXT_EDIT_FONTS,
  type PdfImageBox,
  type RawPdfTextItem,
} from '../src/engines/pdfTextEditEngine';
import {computeSafeCanvasDimensions} from '../src/engines/pdfViewportLayout';
import type {PdfAnnotation} from '../src/types/document';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
} from '../src/utils/notebookTheme';

// Valid 1x1 solid red PNG for real PDF image embedding test
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function runTests() {
  let passed = 0;
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`  PASS: ${name}`);
  };

  console.log('Running Step 2 (Edit Text Fix + Upgrade) verification...');

  await check(
    '1. Baseline grouping merges fragmented PDF spans into tight single lines with metadata',
    () => {
      const pageW = 595;
      const pageH = 842;
      const items: RawPdfTextItem[] = [
        // Fragmented line 1 on baseline y=760 (bold blue centered heading)
        {
          str: 'Chapter',
          transform: [18, 0, 0, 18, 220, 760],
          width: 72,
          height: 18,
          fontName: 'Helvetica-Bold',
          colorHex: '#1d4ed8',
        },
        {
          str: 'Four:',
          transform: [18, 0, 0, 18, 297, 760.4],
          width: 46,
          height: 18,
          fontName: 'Helvetica-Bold',
          colorHex: '#1d4ed8',
        },
        {
          str: 'Optics',
          transform: [18, 0, 0, 18, 348, 759.8],
          width: 56,
          height: 18,
          fontName: 'Helvetica-Bold',
          colorHex: '#1d4ed8',
        },
        // Line 2 on baseline y=720 (italic serif body)
        {
          str: 'Light bends',
          transform: [12, 0, 0, 12, 54, 720],
          width: 68,
          height: 12,
          fontName: 'Times-Italic',
          colorHex: '#141b29',
        },
        {
          str: 'across glass.',
          transform: [12, 0, 0, 12, 126, 720],
          width: 74,
          height: 12,
          fontName: 'Times-Italic',
          colorHex: '#141b29',
        },
        // Line 3 Devanagari script
        {
          str: 'प्रकाश का अपवर्तन',
          transform: [13, 0, 0, 13, 54, 680],
          width: 110,
          height: 13,
          fontName: 'NotoSansDevanagari',
          colorHex: '#141b29',
        },
      ];

      const lines = groupPdfTextItemsIntoLines(items, pageW, pageH, 1, []);
      assert.equal(lines.length, 3, 'Should group into 3 distinct baseline lines');

      assert.equal(lines[0].text, 'Chapter Four: Optics');
      assert.equal(lines[0].isBold, true);
      assert.equal(lines[0].color, '#1d4ed8');
      assert.equal(lines[0].textAlign, 'center');
      assert.equal(lines[0].itemCount, 3);

      assert.equal(lines[1].text, 'Light bends across glass.');
      assert.equal(lines[1].fontFamily, 'serif');
      assert.equal(lines[1].isItalic, true);
      assert.equal(lines[1].textAlign, 'left');

      assert.equal(lines[2].fontFamily, 'devanagari');
    }
  );

  await check(
    '2. Image exclusion prevents cover boxes from spanning across or overlapping adjacent images',
    () => {
      const pageW = 595;
      const pageH = 842;
      // An image sitting between left text (x=50..180) and right caption (x=320..440) at topY=100..220
      const imageBoxes: PdfImageBox[] = [{x: 185, y: 95, w: 130, h: 125}];
      const items: RawPdfTextItem[] = [
        {
          str: 'Left text near image',
          transform: [12, 0, 0, 12, 50, pageH - 130],
          width: 136, // reaches x=186, slightly touching image at 185
          height: 12,
          fontName: 'Helvetica',
        },
        {
          str: 'Right column text',
          transform: [12, 0, 0, 12, 320, pageH - 130],
          width: 110,
          height: 12,
          fontName: 'Helvetica',
        },
      ];

      const lines = groupPdfTextItemsIntoLines(
        items,
        pageW,
        pageH,
        1,
        imageBoxes
      );
      assert.equal(
        lines.length,
        2,
        'Must split left and right text around intervening image'
      );

      for (const ln of lines) {
        const img = imageBoxes[0];
        const overlapX =
          Math.min(ln.box.x + ln.box.w, img.x + img.w) -
          Math.max(ln.box.x, img.x);
        const overlapY =
          Math.min(ln.box.y + ln.box.h, img.y + img.h) -
          Math.max(ln.box.y, img.y);
        assert.ok(
          overlapX <= 0 || overlapY <= 0,
          `Line "${ln.text}" box must NOT overlap image (overlapX=${overlapX}, overlapY=${overlapY})`
        );
      }
    }
  );

  await check(
    '3. Real PDF extraction via extractGroupedLinesFromPdfPage detects image boxes, colors & lines',
    async () => {
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595, 842]);
      const helvBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const times = await pdfDoc.embedFont(StandardFonts.TimesRoman);
      const png = await pdfDoc.embedPng(Buffer.from(TINY_PNG_BASE64, 'base64'));

      page.drawText('Physics Notes', {
        x: 72,
        y: 760,
        size: 18,
        font: helvBold,
        color: rgb(0.85, 0.19, 0.15),
      });
      page.drawImage(png, {x: 340, y: 660, width: 140, height: 110});
      page.drawText('Refraction obeys Snell law.', {
        x: 72,
        y: 700,
        size: 12,
        font: times,
        color: rgb(0.08, 0.11, 0.16),
      });

      const pdfBytes = new Uint8Array(await pdfDoc.save());
      const loadingTask = pdfjsLib.getDocument({
        data: pdfBytes.slice(),
        useWorkerFetch: false,
      });
      const jsDoc = await loadingTask.promise;
      try {
        const jsPage = await jsDoc.getPage(1);
        const {lines, imageBoxes} = await extractGroupedLinesFromPdfPage(
          jsPage,
          1
        );
        assert.ok(lines.length >= 2, 'Should extract at least 2 grouped lines');
        assert.ok(
          imageBoxes.length >= 1,
          'Should detect embedded image footprint'
        );
        const heading = lines.find((l) => l.text.includes('Physics Notes'));
        assert.ok(heading, 'Heading line should be extracted intact');
        assert.ok(heading.fontSize >= 16, 'Heading font size preserved');
      } finally {
        await loadingTask.destroy();
      }
    }
  );

  await check(
    '4. Rich textEdit + text baking via pdf-lib preserves original bytes immutably',
    async () => {
      const doc = await PDFDocument.create();
      const page = doc.addPage([595, 842]);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      page.drawText('Original line to replace', {x: 60, y: 740, size: 12, font});
      const originalBytes = new Uint8Array(await doc.save());
      const snapshotOriginal = originalBytes.slice();

      const anns: PdfAnnotation[] = [
        {
          id: 'te-1',
          pageNumber: 1,
          tool: 'textEdit',
          x: 0.1,
          y: 0.1,
          w: 0.45,
          h: 0.03,
          pdfQuads: [[60, 756, 260, 756, 60, 738, 260, 738]],
          text: 'Updated Bold Italic Line\nSecond line',
          fontFamily: 'serif',
          fontSize: 13,
          isBold: true,
          isItalic: true,
          isUnderline: true,
          highlightBgColor: '#fde047',
          textAlign: 'center',
          lineHeight: 1.35,
          rotation: 0,
          color: '#1d4ed8',
          coverBgColor: '#faf7f0',
          strokeWidth: 1,
          createdAt: Date.now(),
        },
        {
          id: 'txt-hi',
          pageNumber: 1,
          tool: 'text',
          x: 0.12,
          y: 0.35,
          w: 0.4,
          h: 0.06,
          text: 'अध्याय 1: प्रकाशिकी',
          fontFamily: 'devanagari',
          fontSize: 14,
          isBold: false,
          color: '#141b29',
          rotation: 5,
          strokeWidth: 1,
          createdAt: Date.now(),
        },
      ];

      const baked = await bakeAnnotationsToPdf(originalBytes, anns);
      assert.ok(baked.byteLength > originalBytes.byteLength);
      assert.deepEqual(
        originalBytes,
        snapshotOriginal,
        'Original PDF bytes must remain strictly untouched'
      );

      // Verify baked PDF loads cleanly
      const reloaded = await PDFDocument.load(baked);
      assert.equal(reloaded.getPageCount(), 1);
    }
  );

  await check(
    '5. Notebook-only inline edits export to Notebook PDF without mutating original PDF',
    async () => {
      const reflowPages: ReflowPageData[] = [
        {
          pageNumber: 1,
          pageWidth: 595,
          pageHeight: 842,
          reflowable: true,
          blocks: [
            {
              id: 'h-1',
              kind: 'heading',
              level: 1,
              text: 'Original Title',
              isBold: true,
              lang: 'en',
              yTop: 60,
            },
            {
              id: 'p-1',
              kind: 'paragraph',
              text: 'Original body paragraph text.',
              lang: 'en',
              yTop: 110,
            },
          ],
          hiddenChrome: [],
          spans: [],
          flattenedText: 'Original Title Original body paragraph text.',
          imageCount: 0,
          charCount: 44,
        },
      ];

      const nbPdf = await exportNotebookViewToPdf({
        docName: 'Test-Chapter.pdf',
        pages: reflowPages,
        theme: DEFAULT_NOTEBOOK_THEME,
        docState: {
          ...EMPTY_NOTEBOOK_DOC_STATE,
          notebookTextEdits: {
            '1::h-1': 'Edited Notebook Heading',
            '1::p-1': 'Edited Notebook paragraph content saved locally.',
          },
        },
      });

      const nbTask = pdfjsLib.getDocument({
        data: nbPdf.slice(),
        useWorkerFetch: false,
      });
      const jsDoc = await nbTask.promise;
      try {
        const p1 = await jsDoc.getPage(1);
        const tc = await p1.getTextContent();
        const combined = tc.items
          .map((i) => ('str' in i ? i.str : ''))
          .join(' ');
        assert.ok(
          combined.includes('Edited Notebook Heading'),
          'Exported Notebook PDF should contain edited heading'
        );
        assert.ok(
          combined.includes('Edited Notebook paragraph'),
          'Exported Notebook PDF should contain edited paragraph'
        );
      } finally {
        await nbTask.destroy();
      }
    }
  );

  await check(
    '6. Format Painter round-trip & Find/Replace (existing edits + original PDF lines)',
    () => {
      const styledAnn: PdfAnnotation = {
        id: 'a1',
        pageNumber: 1,
        tool: 'text',
        x: 0.1,
        y: 0.1,
        w: 0.3,
        h: 0.05,
        text: 'Hello World',
        fontFamily: 'mono',
        fontSize: 16,
        isBold: true,
        isItalic: true,
        isUnderline: true,
        color: '#d93025',
        highlightBgColor: '#bbf7d0',
        textAlign: 'right',
        lineHeight: 1.5,
        letterSpacing: 1.5,
        strokeWidth: 1,
        createdAt: 1,
      };
      const fmt = extractFormatFromAnnotation(styledAnn);
      const patch = applyFormatToAnnotationPatch(fmt);
      assert.equal(patch.fontFamily, 'mono');
      assert.equal(patch.isBold, true);
      assert.equal(patch.isItalic, true);
      assert.equal(patch.isUnderline, true);
      assert.equal(patch.highlightBgColor, '#bbf7d0');
      assert.equal(patch.textAlign, 'right');
      assert.equal(patch.lineHeight, 1.5);
      assert.equal(patch.letterSpacing, 1.5);

      const originalLines = groupPdfTextItemsIntoLines(
        [
          {
            str: 'The world turns fast',
            transform: [12, 0, 0, 12, 50, 700],
            width: 120,
            height: 12,
          },
        ],
        595,
        842,
        1
      );

      // Case-insensitive replace updates both existing annotation AND creates textEdit for original line
      const resInsensitive = findAndReplaceTextEdits({
        annotations: [styledAnn],
        pageLines: originalLines,
        query: 'world',
        replacement: 'Earth',
        caseSensitive: false,
        pageFilter: 1,
      });
      assert.equal(resInsensitive.replacedCount, 2);
      assert.equal(resInsensitive.nextAnnotations[0].text, 'Hello Earth');
      assert.equal(resInsensitive.nextAnnotations.length, 2);
      assert.equal(
        resInsensitive.nextAnnotations[1].text,
        'The Earth turns fast'
      );

      // Case-sensitive replace only matches lowercase "world" in original line
      const resSensitive = findAndReplaceTextEdits({
        annotations: [styledAnn],
        pageLines: originalLines,
        query: 'world',
        replacement: 'Earth',
        caseSensitive: true,
        pageFilter: 1,
      });
      assert.equal(resSensitive.replacedCount, 1);
      assert.equal(resSensitive.nextAnnotations[0].text, 'Hello World');
    }
  );

  await check(
    '7. Zero external URLs / Google Fonts / network dependencies in Step 2 modules',
    () => {
      assert.ok(TEXT_EDIT_FONTS.length >= 5);
      for (const relPath of [
        'src/engines/pdfTextEditEngine.ts',
        'src/components/TextEditStudioBar.tsx',
      ]) {
        const src = fs.readFileSync(relPath, 'utf8');
        assert.ok(
          !/https?:\/\//i.test(src),
          `${relPath} must not contain external URLs`
        );
        assert.ok(
          !/fonts\.googleapis|gstatic/i.test(src),
          `${relPath} must not reference Google Fonts`
        );
      }
    }
  );

  await check(
    '8. inferFontFamily classifies PDF.js "sans-serif" as sans (never misclassified as serif)',
    () => {
      assert.equal(inferFontFamily('g_d0_f1 sans-serif', 'Hello world'), 'sans');
      assert.equal(inferFontFamily('Helvetica sans-serif', 'Body copy'), 'sans');
      assert.equal(inferFontFamily('ArialMT sans-serif', 'Body copy'), 'sans');
      assert.equal(inferFontFamily('g_d0_f2 serif', 'Classic book'), 'serif');
      assert.equal(inferFontFamily('TimesNewRomanPSMT serif', 'Classic book'), 'serif');
      assert.equal(inferFontFamily('Times-Roman sans-serif', 'Classic book'), 'serif');
      assert.equal(inferFontFamily('CourierNewPSMT monospace', 'const x = 1;'), 'mono');
      assert.equal(inferFontFamily('g_d0_f1 sans-serif', 'नमस्ते भारत'), 'devanagari');
    }
  );

  await check(
    '9. groupLinesIntoParagraphBlocks merges consecutive paragraph lines while separating headings, gaps, bullets, and columns',
    () => {
      const items: RawPdfTextItem[] = [
        // Bold heading at top
        {
          str: 'Chapter 1: Mechanics',
          transform: [16, 0, 0, 16, 50, 760],
          width: 180,
          height: 16,
          fontName: 'Helvetica-Bold sans-serif',
        },
        // Paragraph 1 (3 closely spaced body lines in left column)
        {
          str: 'Force equals mass times acceleration in',
          transform: [12, 0, 0, 12, 50, 730],
          width: 220,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        {
          str: 'classical Newtonian mechanics across all',
          transform: [12, 0, 0, 12, 50, 714],
          width: 220,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        {
          str: 'inertial frames of reference.',
          transform: [12, 0, 0, 12, 50, 698],
          width: 145,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        // Paragraph 2 after wider vertical gap
        {
          str: 'Energy is conserved in closed systems.',
          transform: [12, 0, 0, 12, 50, 660],
          width: 210,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        // Bullet item immediately below
        {
          str: '• First bullet point wraps onto',
          transform: [12, 0, 0, 12, 50, 644],
          width: 190,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        {
          str: 'the continuation line cleanly.',
          transform: [12, 0, 0, 12, 58, 628],
          width: 170,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        // Independent right-hand column line at same Y as paragraph 1
        {
          str: 'Sidebar note text',
          transform: [12, 0, 0, 12, 360, 730],
          width: 120,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
      ];

      const lines = groupPdfTextItemsIntoLines(items, 595, 842, 1);
      const blocks = groupLinesIntoParagraphBlocks(lines, 595, 842);

      // Expected 5 blocks: Heading, Paragraph 1 (3 lines), Sidebar, Paragraph 2 (1 line), Bullet (2 lines)
      assert.equal(blocks.length, 5);

      const para1 = blocks.find((b) => b.text.startsWith('Force equals mass'));
      assert.ok(para1, 'Paragraph 1 block should exist');
      assert.equal(para1.lines.length, 3);
      assert.equal(para1.pdfQuads.length, 3);
      assert.equal(para1.fontFamily, 'sans');
      assert.equal(
        para1.text,
        'Force equals mass times acceleration in classical Newtonian mechanics across all inertial frames of reference.'
      );
      assert.ok(
        para1.lineHeight >= 1.2 && para1.lineHeight <= 1.5,
        `Paragraph lineHeight should reflect actual spacing, got ${para1.lineHeight}`
      );

      const bullet = blocks.find((b) => b.text.startsWith('• First bullet'));
      assert.ok(bullet, 'Bullet block should exist');
      assert.equal(bullet.lines.length, 2);
      assert.equal(
        bullet.text,
        '• First bullet point wraps onto the continuation line cleanly.'
      );
    }
  );

  await check(
    '10. computeNonOverlappingTextOffsets shifts lower blocks down when upper edited text grows taller',
    () => {
      const expandedH = estimateWrappedTextHeight({
        text: 'This edited paragraph has grown much longer and wraps cleanly across multiple lines inside the column container without clipping.',
        containerWidthPx: 180,
        fontSizePx: 14,
        lineHeight: 1.28,
        minHeightPx: 20,
      });
      assert.ok(expandedH >= 70, `Expected wrapped height >= 70px, got ${expandedH}`);

      const offsets = computeNonOverlappingTextOffsets(
        [
          {id: 'top-left', left: 40, top: 100, width: 180, height: expandedH},
          {id: 'below-left', left: 40, top: 124, width: 180, height: 24},
          {id: 'bottom-left', left: 40, top: 152, width: 180, height: 24},
          {id: 'right-col', left: 320, top: 124, width: 160, height: 24},
        ],
        4
      );

      assert.equal(offsets['top-left'], 0);
      assert.equal(
        offsets['right-col'],
        0,
        'Independent right column must not shift'
      );
      const belowTop = 124 + offsets['below-left'];
      assert.ok(
        belowTop >= 100 + expandedH + 4,
        `Lower block top (${belowTop}) must clear expanded upper block bottom (${100 + expandedH})`
      );
      const bottomTop = 152 + offsets['bottom-left'];
      assert.ok(
        bottomTop >= belowTop + 24 + 4,
        `Third block top (${bottomTop}) must cascade below second block (${belowTop + 24})`
      );
    }
  );

  await check(
    '11. AnnotationLayer enforces opaque textEdit masking and unified display/edit typography',
    () => {
      const src = fs.readFileSync('src/components/AnnotationLayer.tsx', 'utf8');
      assert.ok(
        src.includes('const containerBg = hasHighlightBg ? ann.highlightBgColor! : coverBg;'),
        'textEdit container must use solid opaque coverBg to eliminate ghosting'
      );
      assert.ok(
        src.includes("overflowWrap: 'break-word'"),
        'textEdit/text blocks must set overflowWrap: break-word'
      );
      assert.ok(
        src.includes("whiteSpace: 'pre-wrap'"),
        'textEdit/text blocks must set whiteSpace: pre-wrap'
      );
      assert.ok(
        src.includes('computeNonOverlappingTextOffsets'),
        'AnnotationLayer must compute non-overlapping Y offsets for text blocks'
      );
      assert.ok(
        src.includes('groupLinesIntoParagraphBlocks'),
        'AnnotationLayer must group adjacent PDF lines into editable paragraph blocks'
      );
    }
  );

  await check(
    '12. Overlapping/duplicate PDF text runs deduplicate cleanly (no "A. TextA. Text Files" repeats) and drag threshold protects clicks',
    () => {
      const dupItems: RawPdfTextItem[] = [
        // Overlapping prefix + full span (faux-bold / dual PDF layer)
        {
          str: 'A. Text',
          transform: [14, 0, 0, 14, 60, 760],
          width: 48,
          height: 14,
          fontName: 'Helvetica-Bold sans-serif',
        },
        {
          str: 'A. Text Files',
          transform: [14, 0, 0, 14, 60.2, 760],
          width: 85,
          height: 14,
          fontName: 'Helvetica-Bold sans-serif',
        },
        // Overlapping repeated sentence with trailing extension
        {
          str: "For example, the number 123 is stored as the characters '1', '2'",
          transform: [12, 0, 0, 12, 60, 730],
          width: 280,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        {
          str: "For example, the number 123 is stored as the characters '1', '2' and '3'.",
          transform: [12, 0, 0, 12, 60.4, 730],
          width: 320,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
      ];

      const lines = groupPdfTextItemsIntoLines(dupItems, 595, 842, 1);
      assert.equal(lines.length, 2);
      assert.equal(lines[0].text, 'A. Text Files');
      assert.equal(
        lines[1].text,
        "For example, the number 123 is stored as the characters '1', '2' and '3'."
      );

      const src = fs.readFileSync('src/components/AnnotationLayer.tsx', 'utf8');
      assert.ok(
        src.includes('Math.hypot(dxPx, dyPx) < 6'),
        'AnnotationLayer must enforce 6px drag threshold'
      );
      assert.ok(
        src.includes('freshTextEditIdRef'),
        'AnnotationLayer must auto-discard untouched freshly clicked PDF text blocks'
      );
    }
  );

  await check(
    '13. Union-bbox solid mask, seamless empty delete mask, zero "Type text overlay..." popup, and Ctrl+Click multi-select bulk delete',
    () => {
      const src = fs.readFileSync('src/components/AnnotationLayer.tsx', 'utf8');
      assert.ok(
        !src.includes('Type text overlay'),
        'Stray "Type text overlay..." popup placeholder must be completely removed'
      );
      assert.ok(
        src.includes('data-text-union-mask') && src.includes('data-text-mask-only'),
        'AnnotationLayer must render a single union-bbox solid mask and seamless borderless mask when text is cleared'
      );
      assert.ok(
        src.includes("height: 'auto'") && src.includes('minHeight:'),
        'Editable text container must grow vertically with height: auto and minHeight'
      );
      assert.ok(
        src.includes('toggleMultiSelect') &&
          src.includes('deleteSelectedItems') &&
          src.includes('data-bulk-selection-bar'),
        'AnnotationLayer must support Ctrl+Click / Cmd+Click multi-select and bulk deletion'
      );
      assert.ok(
        src.includes("e.key === 'Delete' || e.key === 'Backspace'"),
        'Keyboard Delete/Backspace handler must bulk-delete selected overlays'
      );

      // Paragraph grouping must keep 1.5x spaced paragraphs and inline bold continuation lines intact
      const paraItems: RawPdfTextItem[] = [
        {
          str: 'Unlike ordinary text files, binary files store data in an',
          transform: [12, 0, 0, 12, 50, 740],
          width: 310,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
        {
          str: 'internal binary representation that is not readable',
          transform: [12, 0, 0, 12, 50, 721], // 19pt baseline step (~1.58x)
          width: 280,
          height: 12,
          fontName: 'Helvetica-Bold sans-serif', // inline emphasis
        },
        {
          str: 'directly by humans using a text editor.',
          transform: [12, 0, 0, 12, 50, 702],
          width: 210,
          height: 12,
          fontName: 'Helvetica sans-serif',
        },
      ];
      const paraLines = groupPdfTextItemsIntoLines(paraItems, 595, 842, 1);
      const paraBlocks = groupLinesIntoParagraphBlocks(paraLines, 595, 842);
      assert.equal(
        paraBlocks.length,
        1,
        '1.58x spaced paragraph with inline bold continuation must stay grouped as a single block'
      );
      assert.equal(paraBlocks[0].lines.length, 3);
    }
  );

  await check(
    '14. Crisp HiDPI PDF canvas rendering enforces >= 2x outputScale and passes transform to page.render()',
    () => {
      const dims1x = computeSafeCanvasDimensions(595, 842, 1, false);
      assert.ok(
        dims1x.effectiveDpr >= 2,
        `Normal mode on 1x screen must render at >= 2x DPR, got ${dims1x.effectiveDpr}`
      );
      assert.equal(dims1x.pixelW, Math.floor(595 * dims1x.effectiveDpr));
      assert.equal(dims1x.pixelH, Math.floor(842 * dims1x.effectiveDpr));

      const dims2x = computeSafeCanvasDimensions(595, 842, 2, false);
      assert.ok(
        dims2x.effectiveDpr >= 2,
        `Normal mode on 2x screen must render at >= 2x DPR, got ${dims2x.effectiveDpr}`
      );

      const dimsZoomed = computeSafeCanvasDimensions(595 * 1.5, 842 * 1.5, 2, false);
      assert.ok(
        dimsZoomed.effectiveDpr >= 2,
        `Zoomed 150% page must still keep >= 2x DPR without blurry downscaling, got ${dimsZoomed.effectiveDpr}`
      );

      const canvasSrc = fs.readFileSync('src/components/PdfPageCanvas.tsx', 'utf8');
      assert.ok(
        canvasSrc.includes('transform: renderTransform'),
        'PdfPageCanvas must pass outputScale transform matrix directly to page.render()'
      );
    }
  );

  await check(
    '15. Delete permanently hides PDF textEdit blocks as {deleted: true, text: ""} while Reset restores them, user-added text removes cleanly, and mask pads top -3px / bottom +4px',
    async () => {
      const layerSrc = fs.readFileSync('src/components/AnnotationLayer.tsx', 'utf8');
      const appSrc = fs.readFileSync('src/App.tsx', 'utf8');

      // 1. Delete marks PDF textEdit blocks as {deleted: true, text: ''} while removing user-added text overlays
      assert.ok(
        appSrc.includes("if (a.tool === 'textEdit')") &&
          appSrc.includes("return [{...a, deleted: true, text: ''}];"),
        'handleDeleteAnnotations must mark PDF textEdit blocks as {deleted: true, text: ""} instead of removing them'
      );
      assert.ok(
        layerSrc.includes("onUpdateAnnotation(ann.id, {deleted: true, text: ''})") &&
          layerSrc.includes('data-deleted-pdf-block="true"') &&
          layerSrc.includes('resetTextEditBlock'),
        'AnnotationLayer must mark emptied/deleted textEdit blocks as deleted with seamless non-interactive mask and keep Reset separate'
      );

      // 2. Expanded top/bottom mask padding prevents half-sliced descenders at bottom edge
      assert.ok(
        layerSrc.includes('const maskPadTop = 3;') &&
          layerSrc.includes('const maskPadBottom = 4;'),
        'Mask union bounding box must pad top -3px and bottom +4px'
      );

      // 3. Find & Replace skips deleted PDF textEdit blocks
      const deletedAnn: PdfAnnotation = {
        id: 'te-del-1',
        pageNumber: 1,
        tool: 'textEdit',
        x: 0.1,
        y: 0.1,
        w: 0.4,
        h: 0.04,
        pdfQuads: [[60, 756, 260, 756, 60, 738, 260, 738]],
        originalLineId: 'p1-line-0',
        originalLineIds: ['p1-line-0'],
        originalText: 'Secret word to erase',
        text: '',
        deleted: true,
        color: '#141b29',
        coverBgColor: '#FFFFFF',
        strokeWidth: 1,
        createdAt: Date.now(),
      };
      const frRes = findAndReplaceTextEdits({
        annotations: [deletedAnn],
        pageLines: groupPdfTextItemsIntoLines(
          [
            {
              str: 'Secret word to erase',
              transform: [12, 0, 0, 12, 60, 740],
              width: 140,
              height: 12,
            },
          ],
          595,
          842,
          1
        ),
        query: 'Secret',
        replacement: 'Public',
        pageFilter: 1,
      });
      assert.equal(frRes.replacedCount, 0, 'Find & Replace must not resurrect deleted PDF blocks');
      assert.equal(frRes.nextAnnotations[0].deleted, true);

      // 4. Baking a deleted textEdit writes a solid cover mask with zero replacement text
      const doc = await PDFDocument.create();
      const page = doc.addPage([595, 842]);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      page.drawText('Original text to mask', {x: 60, y: 740, size: 12, font});
      const baseBytes = new Uint8Array(await doc.save());
      const bakedBytes = await bakeAnnotationsToPdf(baseBytes, [deletedAnn]);
      assert.ok(
        bakedBytes.byteLength > baseBytes.byteLength,
        'Baked PDF should include the solid cover rectangle for deleted textEdit block'
      );
      const reloaded = await PDFDocument.load(bakedBytes);
      assert.equal(reloaded.getPageCount(), 1);
    }
  );

  console.log(`\nStep 2 Edit Text tests: ${passed}/15 PASSED`);
}

runTests().catch((err) => {
  console.error('Step 2 tests FAILED:', err);
  process.exit(1);
});
