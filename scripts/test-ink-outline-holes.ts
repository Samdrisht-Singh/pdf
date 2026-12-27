/**
 * Verifies:
 * 1. Old buildVariableWidthOutline() reproduced nonzero-winding holes ("white lines")
 *    on sharp hairpins ("D") and retraced stems ("a").
 * 2. New buildSolidStrokeSubpaths() produces 0 holes and uniform positive winding
 *    across "D", "a", "8", and sharp zigzags.
 * 3. PDF export (bakeAnnotationsToPdf) emits multiple closed `h` subpaths + single `f`
 *    (nonzero fill) for pen strokes.
 * 4. computeViewportCanvasSlice() keeps Android tablet DPR 1.25 crisp at 400% zoom
 *    without exceeding MAX_CANVAS_PIXELS_TABLET (3,600,000 px).
 */
import assert from 'node:assert/strict';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFStream,
} from '@cantoo/pdf-lib';
import {
  buildSolidStrokeSubpaths,
  buildVariableWidthOutline,
  smoothCanvasPoints,
  type CanvasPoint,
} from '../src/engines/stylusInkEngine';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import {
  computeSafeCanvasDimensions,
  computeViewportCanvasSlice,
  MAX_CANVAS_PIXELS_TABLET,
} from '../src/engines/pdfViewportLayout';
import type {StylusStroke} from '../src/types/document';

type Pt = {x: number; y: number};

function polygonSignedArea(poly: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function polygonWinding(px: number, py: number, poly: Pt[]): number {
  let wn = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (a.y <= py) {
      if (b.y > py) {
        const isLeft = (b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y);
        if (isLeft > 0) wn++;
      }
    } else {
      if (b.y <= py) {
        const isLeft = (b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y);
        if (isLeft < 0) wn--;
      }
    }
  }
  return wn;
}

function subpathsWinding(px: number, py: number, subpaths: Pt[][]): number {
  let wn = 0;
  for (const sp of subpaths) {
    wn += polygonWinding(px, py, sp);
  }
  return wn;
}

function countHolesOnStrokeCenterline(
  points: CanvasPoint[],
  baseWidth: number,
  subpaths: Pt[][]
): {holes: number; totalChecked: number; sampleHole: Pt | null} {
  let holes = 0;
  let totalChecked = 0;
  let sampleHole: Pt | null = null;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const rA = Math.max(0.55, (baseWidth * (0.35 + a.p * 0.85)) / 2);
    const rB = Math.max(0.55, (baseWidth * (0.35 + b.p * 0.85)) / 2);
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const cx = a.x + (b.x - a.x) * t;
      const cy = a.y + (b.y - a.y) * t;
      const r = (rA + (rB - rA) * t) * 0.55;
      const probes: Pt[] = [
        {x: cx, y: cy},
        {x: cx + r, y: cy},
        {x: cx - r, y: cy},
        {x: cx, y: cy + r},
        {x: cx, y: cy - r},
      ];
      for (const p of probes) {
        totalChecked++;
        if (subpathsWinding(p.x, p.y, subpaths) === 0) {
          holes++;
          if (!sampleHole) sampleHole = p;
        }
      }
    }
  }
  return {holes, totalChecked, sampleHole};
}

const letterD: CanvasPoint[] = [
  {x: 40, y: 20, p: 0.7},
  {x: 40, y: 40, p: 0.8},
  {x: 40, y: 65, p: 0.85},
  {x: 40, y: 80, p: 0.9},
  {x: 41, y: 74, p: 0.9},
  {x: 40, y: 50, p: 0.8},
  {x: 40, y: 22, p: 0.75},
  {x: 56, y: 22, p: 0.75},
  {x: 72, y: 34, p: 0.8},
  {x: 74, y: 55, p: 0.85},
  {x: 64, y: 74, p: 0.8},
  {x: 40, y: 80, p: 0.75},
];

const letterA: CanvasPoint[] = [
  {x: 70, y: 40, p: 0.65},
  {x: 54, y: 36, p: 0.75},
  {x: 40, y: 46, p: 0.8},
  {x: 38, y: 64, p: 0.85},
  {x: 50, y: 76, p: 0.85},
  {x: 66, y: 68, p: 0.8},
  {x: 72, y: 48, p: 0.8},
  {x: 71, y: 38, p: 0.85},
  {x: 71, y: 56, p: 0.9},
  {x: 72, y: 74, p: 0.85},
  {x: 80, y: 78, p: 0.7},
];

const figure8: CanvasPoint[] = [];
for (let i = 0; i <= 36; i++) {
  const t = (i / 36) * Math.PI * 2;
  figure8.push({
    x: 60 + Math.sin(t) * 20,
    y: 60 + Math.sin(2 * t) * 28,
    p: 0.8,
  });
}

const zigzag: CanvasPoint[] = [
  {x: 20, y: 20, p: 0.8},
  {x: 80, y: 24, p: 0.85},
  {x: 20, y: 30, p: 0.9},
  {x: 80, y: 34, p: 0.85},
  {x: 20, y: 40, p: 0.8},
];

const cases = [
  {name: 'Letter D (sharp hairpin reversal)', pts: letterD, width: 10},
  {name: 'Letter a (stem retraced + loop)', pts: letterA, width: 10},
  {name: 'Figure 8 (self-crossing)', pts: figure8, width: 10},
  {name: 'Tight zigzag', pts: zigzag, width: 10},
];

async function main() {
  console.log('\n=== Ink Outline Holes & Tablet Slice Verification ===\n');

  let oldHolesTotal = 0;
  let newHolesTotal = 0;
  for (const c of cases) {
    const smoothed = smoothCanvasPoints(c.pts);
    const oldOutline = buildVariableWidthOutline(smoothed, c.width);
    const oldRes = countHolesOnStrokeCenterline(smoothed, c.width, [oldOutline]);
    oldHolesTotal += oldRes.holes;

    const newSubpaths = buildSolidStrokeSubpaths(smoothed, c.width);
    for (const sp of newSubpaths) {
      const area = polygonSignedArea(sp);
      assert.ok(area > 0, `Expected strictly positive winding area for ${c.name}, got ${area}`);
    }
    const newRes = countHolesOnStrokeCenterline(smoothed, c.width, newSubpaths);
    newHolesTotal += newRes.holes;
    console.log(
      `  ${c.name}: OLD=${oldRes.holes}/${oldRes.totalChecked} holes  |  NEW=${newRes.holes}/${newRes.totalChecked} holes (${newSubpaths.length} subpaths)`
    );
    assert.equal(newRes.holes, 0, `Expected 0 holes in new subpaths for ${c.name}`);
  }
  assert.ok(oldHolesTotal > 0, 'Expected old outline to reproduce holes');
  assert.equal(newHolesTotal, 0, 'Expected new subpaths to have 0 holes');

  // Verify real PDF export emits multiple same-winding closed subpaths + single `f`
  const blankDoc = await PDFDocument.create();
  blankDoc.addPage([595, 842]);
  const blankBytes = await blankDoc.save();
  const penStroke: StylusStroke = {
    id: 'test-letter-d',
    pageNumber: 1,
    surface: 'pdf',
    tool: 'pen',
    color: '#111827',
    width: 6,
    opacity: 0.96,
    points: letterD.map((pt) => ({x: pt.x / 595, y: pt.y / 842, p: pt.p})),
    createdAt: Date.now(),
  };
  const exported = await bakeAnnotationsToPdf(blankBytes, [], {
    stylusStrokes: [penStroke],
  });
  const loaded = await PDFDocument.load(exported);
  const page = loaded.getPage(0);
  const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  assert.ok(annots && annots.size() >= 1, 'Expected exported PDF pen annotation');
  const firstAnnot = annots.lookup(0, PDFDict);
  const ap = firstAnnot.lookup(PDFName.of('AP'), PDFDict);
  const normalStream = ap.lookup(PDFName.of('N'), PDFStream);
  const streamText = Buffer.from(normalStream.getContents()).toString('utf8');
  const closeCount = (streamText.match(/^h$/gm) ?? []).length;
  assert.ok(closeCount >= 10, `Expected >=10 closed subpaths in PDF stream, got ${closeCount}`);
  assert.ok(/\nf\nQ$/.test(streamText), 'Expected single nonzero fill `f` operator in PDF stream');
  console.log(`  PASS  PDF export emitted ${closeCount} closed subpaths with single nonzero fill 'f'`);

  // Simulate Android tablet: coarse pointer, DPR 1.25, A4 PDF page at 400% zoom (2380x3368 CSS px)
  const prevWindow = (globalThis as {window?: unknown}).window;
  (globalThis as {window?: unknown}).window = {
    matchMedia: (q: string) => ({matches: q === '(pointer: coarse)'}),
  };
  try {
    const fullAt400 = computeSafeCanvasDimensions(2380, 3368, 1.25, false);
    const sliceAt400 = computeViewportCanvasSlice(
      2380,
      3368,
      {left: 400, top: 600, right: 1680, bottom: 1400}, // 1280x800 tablet screen
      1.25,
      false,
      160
    );
    console.log(
      `  Tablet 400% FULL-PAGE: backing=${fullAt400.pixelW}x${fullAt400.pixelH} (${fullAt400.pixelW * fullAt400.pixelH} px) effDPR=${fullAt400.effectiveDpr.toFixed(3)}`
    );
    console.log(
      `  Tablet 400% SLICED:    css=${sliceAt400.w}x${sliceAt400.h} backing=${sliceAt400.pixelW}x${sliceAt400.pixelH} (${sliceAt400.pixelW * sliceAt400.pixelH} px) effDPR=${sliceAt400.effectiveDpr.toFixed(3)} isTiled=${sliceAt400.isTiled}`
    );
    assert.ok(fullAt400.effectiveDpr < 0.75, 'Expected full-page cap to shrink DPR below 0.75 at 400%');
    assert.equal(sliceAt400.isTiled, true, 'Expected tiling at 400% zoom on tablet');
    assert.ok(
      Math.abs(sliceAt400.effectiveDpr - 1.25) < 0.001,
      `Expected full 1.25 DPR on visible slice, got ${sliceAt400.effectiveDpr}`
    );
    assert.ok(
      sliceAt400.pixelW * sliceAt400.pixelH <= MAX_CANVAS_PIXELS_TABLET,
      'Expected sliced canvas backing store <= 3,600,000 px'
    );
  } finally {
    (globalThis as {window?: unknown}).window = prevWindow;
  }

  console.log('\nALL CHECKS PASSED!\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
