/**
 * Automated verification for FolioForge UI Improvement Pass:
 * 1. Selection popup placement & viewport clamping across 7 zoom levels (50%–250%)
 *    + top-edge flip-below + scrolled viewport + 375px mobile viewport.
 * 2. Line-by-line highlight quad accuracy across all 7 zoom levels × 4 rotations (28 configs)
 *    using real pdfjs-dist page viewports.
 * 3. Standard ISO PDF /Highlight QuadPoints + Multiply /AP bake round-trip check.
 * 4. UI contract & ₹0 offline static guarantee checks.
 */
import {PDFArray, PDFDict, PDFDocument, PDFName} from '@cantoo/pdf-lib';
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import {createSamplePdf} from '../src/engines/pdfEngine';
import {
  computeSelectionPopupPosition,
  DEFAULT_MARKER_HEX,
  mergeSelectionRectsByLine,
  pdfQuadToViewport,
  viewportRectToPdfQuad,
  type ViewportRect,
} from '../src/engines/textSelectionGeometry';
import type {PdfAnnotation} from '../src/types/document';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: string) {
  if (cond) {
    console.log(`  PASS  ${label}${detail ? ` (${detail})` : ''}`);
    passed++;
  } else {
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

async function run() {
  console.log('\n=== FolioForge UI & Multi-Zoom Selection Verification ===\n');

  const ZOOM_LEVELS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5];
  const PAGE_W_PT = 595.28; // A4 width
  const PAGE_H_PT = 841.89; // A4 height
  const POPUP_W = 204;
  const POPUP_H = 36;
  const GAP = 8;
  const MARGIN = 8;

  // -------------------------------------------------------------------------
  // 1. Multi-zoom selection popup placement (never covers text, never clips)
  // -------------------------------------------------------------------------
  console.log('1) Selection pop-up placement across 7 zoom levels (50%–250%)');
  let allAboveOk = true;
  let allFlipBelowOk = true;
  let allEdgeClampOk = true;

  for (const zoom of ZOOM_LEVELS) {
    const pageW = PAGE_W_PT * zoom;
    const pageH = PAGE_H_PT * zoom;

    const visLeft = pageW > 980 ? Math.round((pageW - 980) / 2) : 0;
    const visRight = pageW > 980 ? visLeft + 980 : pageW;
    const visTop = pageH > 600 ? Math.round(pageH * 0.15) : 0;
    const visBottom = pageH > 600 ? Math.min(pageH, visTop + 600) : pageH;
    const visibleBounds = {
      left: visLeft,
      top: visTop,
      right: visRight,
      bottom: visBottom,
    };

    // Case A: Mid-viewport multi-line selection -> MUST place above, never cover text, never clip
    const midTop = visTop + 140;
    const midBottom = midTop + 26 * zoom;
    const midCenter = (visLeft + visRight) / 2;
    const posAbove = computeSelectionPopupPosition({
      anchorCenterX: midCenter,
      selectionTopY: midTop,
      selectionBottomY: midBottom,
      popupWidth: POPUP_W,
      popupHeight: POPUP_H,
      pageWidth: pageW,
      pageHeight: pageH,
      visibleBounds,
      gap: GAP,
      margin: MARGIN,
    });

    const aboveClearOfText = posAbove.top + POPUP_H <= midTop;
    const aboveInsideScreen =
      posAbove.left >= visLeft + MARGIN - 0.5 &&
      posAbove.left + POPUP_W <= visRight - MARGIN + 0.5 &&
      posAbove.top >= visTop + MARGIN - 0.5 &&
      posAbove.top + POPUP_H <= visBottom - MARGIN + 0.5;
    if (posAbove.placement !== 'above' || !aboveClearOfText || !aboveInsideScreen) {
      allAboveOk = false;
      console.error(`    Zoom ${zoom * 100}% mid-page failed:`, posAbove, {
        midTop,
        midBottom,
        visibleBounds,
      });
    }

    // Case B: Selection right at top of visible viewport (no room above) -> MUST flip below, never cover text
    const topLineY = visTop + 10;
    const topLineBottom = topLineY + Math.max(12, 14 * zoom);
    const posBelow = computeSelectionPopupPosition({
      anchorCenterX: midCenter,
      selectionTopY: topLineY,
      selectionBottomY: topLineBottom,
      popupWidth: POPUP_W,
      popupHeight: POPUP_H,
      pageWidth: pageW,
      pageHeight: pageH,
      visibleBounds,
      gap: GAP,
      margin: MARGIN,
    });

    const belowClearOfText = posBelow.top >= topLineBottom;
    const belowInsideScreen =
      posBelow.left >= visLeft + MARGIN - 0.5 &&
      posBelow.left + POPUP_W <= visRight - MARGIN + 0.5 &&
      posBelow.top >= visTop + MARGIN - 0.5 &&
      posBelow.top + POPUP_H <= visBottom - MARGIN + 0.5;
    if (posBelow.placement !== 'below' || !belowClearOfText || !belowInsideScreen) {
      allFlipBelowOk = false;
      console.error(`    Zoom ${zoom * 100}% top-edge flip failed:`, posBelow, {
        topLineY,
        topLineBottom,
        visibleBounds,
      });
    }

    // Case C: Extreme left & right edge selections -> MUST clamp horizontally within visibleBounds
    const posLeftEdge = computeSelectionPopupPosition({
      anchorCenterX: visLeft + 4,
      selectionTopY: midTop,
      selectionBottomY: midBottom,
      popupWidth: POPUP_W,
      popupHeight: POPUP_H,
      pageWidth: pageW,
      pageHeight: pageH,
      visibleBounds,
      gap: GAP,
      margin: MARGIN,
    });
    const posRightEdge = computeSelectionPopupPosition({
      anchorCenterX: visRight - 4,
      selectionTopY: midTop,
      selectionBottomY: midBottom,
      popupWidth: POPUP_W,
      popupHeight: POPUP_H,
      pageWidth: pageW,
      pageHeight: pageH,
      visibleBounds,
      gap: GAP,
      margin: MARGIN,
    });

    if (
      posLeftEdge.left < visLeft + MARGIN - 0.5 ||
      posRightEdge.left + POPUP_W > visRight - MARGIN + 0.5
    ) {
      allEdgeClampOk = false;
      console.error(`    Zoom ${zoom * 100}% edge clamp failed:`, {
        posLeftEdge,
        posRightEdge,
        visibleBounds,
      });
    }
  }

  assert(
    allAboveOk,
    'Mid-page selection places popup above without covering text at 50%–250% zoom',
    `${ZOOM_LEVELS.length} zoom levels`
  );
  assert(
    allFlipBelowOk,
    'Top-edge selection flips popup cleanly below without covering text at 50%–250% zoom',
    `${ZOOM_LEVELS.length} zoom levels`
  );
  assert(
    allEdgeClampOk,
    'Left/right edge selections clamp strictly inside screen bounds at 50%–250% zoom',
    `${ZOOM_LEVELS.length} zoom levels`
  );

  // Case D: 375px Phone Viewport with expanded color dots bar (292px wide, 44px touch height)
  const phoneBounds = {left: 0, top: 0, right: 351, bottom: 540};
  const phonePos = computeSelectionPopupPosition({
    anchorCenterX: 340,
    selectionTopY: 160,
    selectionBottomY: 180,
    popupWidth: 292,
    popupHeight: 44,
    pageWidth: 351,
    pageHeight: 496,
    visibleBounds: phoneBounds,
    gap: 8,
    margin: 8,
  });
  assert(
    phonePos.left >= 8 &&
      phonePos.left + 292 <= 351 - 8 + 0.5 &&
      phonePos.top + 44 <= 160,
    '375px mobile viewport clamps 44px touch popup inside screen without covering words',
    `left=${phonePos.left.toFixed(1)}, top=${phonePos.top.toFixed(1)}`
  );

  // -------------------------------------------------------------------------
  // 2. Multi-zoom + 4-rotation line-by-line highlight quad alignment
  // -------------------------------------------------------------------------
  console.log('\n2) Line-by-line highlight alignment across 7 zoom levels × 4 rotations');
  const sampleBytes = await createSamplePdf();
  const task = pdfjsLib.getDocument({
    data: sampleBytes.slice(),
    useWorkerFetch: false,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdfDoc = await task.promise;
  const page = await pdfDoc.getPage(1);

  const rawLineFragments: ViewportRect[] = [
    {x: 120, y: 200, w: 85, h: 14},
    {x: 207, y: 200, w: 110, h: 14},
    {x: 72, y: 222, w: 180, h: 14},
    {x: 254, y: 222, w: 95, h: 14},
    {x: 72, y: 244, w: 130, h: 14},
  ];
  const merged = mergeSelectionRectsByLine(rawLineFragments, PAGE_W_PT, PAGE_H_PT);
  assert(
    merged.length === 3,
    'Wrapped 3-line selection merges fragments per line into 3 distinct line bands (never 1 box)',
    `lines=${merged.length}`
  );

  const vp100 = page.getViewport({scale: 1.0, rotation: 0});
  const pdfQuads = merged.map((r) => viewportRectToPdfQuad(r, vp100));

  const ROTATIONS = [0, 90, 180, 270] as const;
  let maxErrPt = 0;

  for (const rot of ROTATIONS) {
    for (const zoom of ZOOM_LEVELS) {
      const vp = page.getViewport({scale: zoom, rotation: rot});
      for (let i = 0; i < pdfQuads.length; i++) {
        const projected = pdfQuadToViewport(pdfQuads[i], vp);
        const rt = [
          ...vp.convertToPdfPoint(projected.tl[0], projected.tl[1]),
          ...vp.convertToPdfPoint(projected.tr[0], projected.tr[1]),
          ...vp.convertToPdfPoint(projected.bl[0], projected.bl[1]),
          ...vp.convertToPdfPoint(projected.br[0], projected.br[1]),
        ];
        for (let k = 0; k < 8; k++) {
          const diff = Math.abs(rt[k] - pdfQuads[i][k]);
          if (diff > maxErrPt) maxErrPt = diff;
        }
      }
    }
  }
  await task.destroy();

  assert(
    maxErrPt < 0.05,
    'Line-by-line highlights stay aligned across all 7 zoom levels × 4 rotations (28 configs)',
    `maxErr=${maxErrPt.toFixed(4)}pt`
  );

  // -------------------------------------------------------------------------
  // 3. PDF /Highlight QuadPoints + Multiply /AP bake verification
  // -------------------------------------------------------------------------
  console.log('\n3) Standard PDF /Highlight QuadPoints save check');
  const ann: PdfAnnotation = {
    id: 'ui-zoom-hl-1',
    tool: 'highlight',
    pageNumber: 1,
    x: 0.12,
    y: 0.23,
    w: 0.48,
    h: 0.07,
    color: DEFAULT_MARKER_HEX,
    strokeWidth: 2,
    pdfQuads,
    selectedText: 'Wrapped three-line highlight test',
    createdAt: Date.now(),
  };
  const savedBytes = await bakeAnnotationsToPdf(sampleBytes, [ann]);
  const reloaded = await PDFDocument.load(savedBytes);
  const page1 = reloaded.getPage(0);
  const annotsArr = page1.node.Annots();
  let foundQuadHighlight = false;
  if (annotsArr instanceof PDFArray) {
    for (let i = 0; i < annotsArr.size(); i++) {
      const dict = reloaded.context.lookup(annotsArr.get(i));
      if (dict instanceof PDFDict) {
        const subtype = dict.get(PDFName.of('Subtype'))?.toString();
        const qp = dict.get(PDFName.of('QuadPoints'));
        if (subtype === '/Highlight' && qp instanceof PDFArray && qp.size() === 24) {
          foundQuadHighlight = true;
        }
      }
    }
  }
  assert(
    foundQuadHighlight,
    'Saved PDF contains ISO /Highlight annotation with 24 QuadPoints (3 lines × 8 coords)'
  );

  // -------------------------------------------------------------------------
  // 4. UI Contract & Offline / ₹0 Rule Verification
  // -------------------------------------------------------------------------
  console.log('\n4) UI design rules & ₹0 offline static constraints');
  const popupSrc = fs.readFileSync(
    path.resolve('src/components/TextSelectionPopup.tsx'),
    'utf8'
  );
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const readerSrc = fs.readFileSync(path.resolve('src/components/PdfReader.tsx'), 'utf8');
  const mobileSrc = fs.readFileSync(
    path.resolve('src/components/MobileBottomBar.tsx'),
    'utf8'
  );

  assert(
    popupSrc.includes('backdrop-blur-md') &&
      popupSrc.includes('bg-white/[0.84]') &&
      popupSrc.includes('hover:bg-white') &&
      popupSrc.includes('sm:h-9'),
    'Selection popup is 36px (h-9) on desktop with 84% opacity, backdrop blur, and solid hover'
  );
  assert(
    popupSrc.includes("panel === 'colors'") &&
      popupSrc.includes("panel === 'more'") &&
      popupSrc.includes("e.key === 'Escape'") &&
      popupSrc.includes("'scroll'"),
    'Color dots open only after tapping Highlight; extra actions under ⋯; closes on Esc/scroll/outside click'
  );
  assert(
    !appSrc.includes('ZoomIn') &&
      !appSrc.includes('ZoomOut') &&
      !appSrc.includes('SunMoon') &&
      appSrc.includes('Focus Mode') &&
      appSrc.includes('MobileBottomBar') &&
      appSrc.includes('StartScreen'),
    'Top toolbar removes duplicate zoom/filter controls and wires Focus mode, Start screen & MobileBottomBar'
  );
  assert(
    readerSrc.includes('Exit Focus') &&
      readerSrc.includes('data-pdf-viewport="true"') &&
      readerSrc.includes('Math.min(availW, 900)') &&
      mobileSrc.includes('md:hidden h-14'),
    'Reader enforces ~900px centered comfortable reading width, Focus mode exit, and mobile bottom bar'
  );

  // Check zero external CDN URLs in src/
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  const srcFiles = walk(path.resolve('src'));
  const externalUrls: string[] = [];
  for (const file of srcFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    // Strip block comments and standalone // line comments while preserving URLs inside code/strings
    const content = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/.*$/gm, '');
    const matches = content.match(/https?:\/\/[^\s'"`)]+/g) ?? [];
    for (const url of matches) {
      if (
        !url.includes('localhost') &&
        !url.includes('127.0.0.1') &&
        !url.includes('w3.org/2000/svg') &&
        !url.includes('example.com')
      ) {
        externalUrls.push(`${path.relative(process.cwd(), file)}: ${url}`);
      }
    }
  }
  assert(
    externalUrls.length === 0,
    'Zero external CDN or paid API URLs in src/ (₹0 + 100% offline rule)',
    externalUrls.length ? externalUrls.join('; ') : 'clean'
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
