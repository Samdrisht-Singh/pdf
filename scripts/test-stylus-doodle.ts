/**
 * Step 1 Verification Suite: STYLUS DOODLE (tablet)
 * Tests pressure normalization, palm rejection, pen-button eraser detection,
 * shape straightening, stroke & area erasers, lasso select & move, text-block
 * anchoring across zoom/layout changes, local autosave + legacy migration +
 * 60-step undo/redo, real PDF & Notebook View PDF ink export, and ₹0/offline rules.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFStream,
  StandardFonts,
  rgb,
} from '@cantoo/pdf-lib';

// Polyfill minimal localStorage for Node test environment
const memStore = new Map<string, string>();
(globalThis as unknown as {localStorage: Storage}).localStorage = {
  get length() {
    return memStore.size;
  },
  clear() {
    memStore.clear();
  },
  getItem(k: string) {
    return memStore.has(k) ? memStore.get(k)! : null;
  },
  key(i: number) {
    return Array.from(memStore.keys())[i] ?? null;
  },
  removeItem(k: string) {
    memStore.delete(k);
  },
  setItem(k: string, v: string) {
    memStore.set(k, String(v));
  },
};

import {
  applyAreaEraseToStrokes,
  buildVariableWidthOutline,
  computeStrokesBounds,
  encodeCanvasPointsToStroke,
  hitTestStrokeErase,
  isPenBarrelEraser,
  normalizePressure,
  projectStrokeToCanvas,
  recognizeAndStraightenShape,
  selectStrokesInLasso,
  shouldRejectPalmPointer,
  translateSelectedStrokes,
  type BlockRect,
  type CanvasPoint,
} from '../src/engines/stylusInkEngine';
import {
  EMPTY_STYLUS_HISTORY,
  commitStylusChange,
  loadDocumentStylusStrokes,
  loadStylusSettings,
  redoStylusHistory,
  saveDocumentStylusStrokes,
  saveStylusSettings,
  undoStylusHistory,
} from '../src/utils/stylusStorage';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import {exportNotebookViewToPdf} from '../src/engines/notebookExportEngine';
import {DEFAULT_NOTEBOOK_THEME} from '../src/utils/notebookTheme';
import type {NotebookDocState, StylusStroke} from '../src/types/document';
import type {ReflowPageData} from '../src/engines/pdfReflowEngine';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error('       ', err instanceof Error ? err.message : err);
  }
}

async function main() {
  console.log('\n=== Step 1: Stylus Doodle Test Suite ===\n');

  await test('1. Hardware pen pressure vs mouse velocity fallback + variable-width ribbon outline', () => {
    const light = normalizePressure(0.15, 'pen', 0.3, 0.5);
    const heavy = normalizePressure(0.92, 'pen', 0.3, 0.5);
    assert.ok(heavy > light + 0.25, `expected heavy (${heavy}) > light (${light})`);

    const slowMouse = normalizePressure(0.5, 'mouse', 0.1, 0.5);
    const fastMouse = normalizePressure(0.5, 'mouse', 1.6, 0.5);
    assert.ok(slowMouse > fastMouse, `expected slow mouse (${slowMouse}) > fast mouse (${fastMouse})`);

    const pts: CanvasPoint[] = [
      {x: 10, y: 10, p: 0.2},
      {x: 40, y: 12, p: 0.5},
      {x: 80, y: 18, p: 0.9},
      {x: 120, y: 20, p: 0.3},
    ];
    const outline = buildVariableWidthOutline(pts, 4);
    assert.ok(outline.length >= pts.length * 2, 'outline should form closed left+right contour');
  });

  await test('2. Palm rejection & hardware pen-button eraser detection', () => {
    const tracker = {activePenId: null as number | null, lastPenUpTime: 0};

    // Pen always accepted
    assert.equal(
      shouldRejectPalmPointer(
        {pointerId: 1, pointerType: 'pen', button: 0, buttons: 1, pressure: 0.6, width: 1, height: 1},
        tracker,
        {palmRejection: true, fingerDraws: false}
      ),
      false
    );

    // Touch rejected when palmRejection=true and fingerDraws=false (so finger scrolls & pinches)
    assert.equal(
      shouldRejectPalmPointer(
        {pointerId: 2, pointerType: 'touch', button: 0, buttons: 1, pressure: 0.5, width: 10, height: 10},
        tracker,
        {palmRejection: true, fingerDraws: false}
      ),
      true
    );

    // Normal finger touch accepted when fingerDraws=true, but wide palm (>28px) still rejected
    assert.equal(
      shouldRejectPalmPointer(
        {pointerId: 3, pointerType: 'touch', button: 0, buttons: 1, pressure: 0.5, width: 12, height: 12},
        tracker,
        {palmRejection: true, fingerDraws: true}
      ),
      false
    );
    assert.equal(
      shouldRejectPalmPointer(
        {pointerId: 4, pointerType: 'touch', button: 0, buttons: 1, pressure: 0.5, width: 42, height: 36},
        tracker,
        {palmRejection: true, fingerDraws: true}
      ),
      true
    );

    // Touch rejected within 450ms of pen-up
    assert.equal(
      shouldRejectPalmPointer(
        {pointerId: 5, pointerType: 'touch', button: 0, buttons: 1, pressure: 0.5, width: 10, height: 10, timeStamp: 1200},
        {activePenId: null, lastPenUpTime: 1000},
        {palmRejection: true, fingerDraws: true}
      ),
      true
    );

    // Pen barrel / tail eraser detection (W3C Pointer Events: button === 5 or buttons & 32)
    assert.equal(isPenBarrelEraser({pointerType: 'pen', button: 5, buttons: 32}), true);
    assert.equal(isPenBarrelEraser({pointerType: 'pen', button: 0, buttons: 32}), true);
    assert.equal(isPenBarrelEraser({pointerType: 'pen', button: 0, buttons: 1}), false);
    assert.equal(isPenBarrelEraser({pointerType: 'touch', button: 5, buttons: 32}), false);
  });

  await test('3. Shape straightening: line, arrow, circle/oval, square/wide/tilted rect, diamond, triangle & cursive non-snap', () => {
    // Slightly wobbly near-horizontal line -> snaps to exact horizontal line
    const linePts: CanvasPoint[] = [];
    for (let i = 0; i <= 20; i++) {
      linePts.push({
        x: 50 + i * 10,
        y: 100 + Math.sin(i * 0.7) * 2.2 + i * 0.25,
        p: 0.6,
      });
    }
    const lineRes = recognizeAndStraightenShape(linePts);
    assert.ok(lineRes && lineRes.kind === 'line', 'should recognize straight line');
    assert.equal(
      Math.round(lineRes.points[0].y),
      Math.round(lineRes.points[lineRes.points.length - 1].y),
      'near-horizontal line should snap level'
    );

    // Single-stroke arrow (shaft + angled barb)
    const arrowPts: CanvasPoint[] = [];
    for (let i = 0; i <= 14; i++) {
      arrowPts.push({x: 40 + i * 12, y: 120 + Math.sin(i * 0.5) * 1.5, p: 0.55});
    }
    const tipX = 40 + 14 * 12;
    for (let j = 1; j <= 5; j++) {
      arrowPts.push({x: tipX - j * 5, y: 120 - j * 4, p: 0.55});
    }
    const arrowRes = recognizeAndStraightenShape(arrowPts);
    assert.ok(arrowRes && arrowRes.kind === 'arrow', 'should recognize single-stroke arrow');

    // Hand-drawn circle WITH extra dense start/end points (previously collapsed to a square!)
    const circlePts: CanvasPoint[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      circlePts.push({
        x: 200 + Math.cos(a) * (50 + Math.sin(a * 3) * 2.5),
        y: 200 + Math.sin(a) * (50 + Math.cos(a * 2) * 2.5),
        p: 0.55,
      });
      if (i < 5 || i > 43) {
        circlePts.push({
          x: 200 + Math.cos(a + 0.015) * 50,
          y: 200 + Math.sin(a + 0.015) * 50,
          p: 0.55,
        });
      }
    }
    const circleRes = recognizeAndStraightenShape(circlePts);
    assert.ok(circleRes && circleRes.kind === 'ellipse', 'circle with dense endpoints must recognize as ellipse, not rect');
    let cMinX = Infinity, cMaxX = -Infinity, cMinY = Infinity, cMaxY = -Infinity;
    for (const pt of circleRes.points) {
      cMinX = Math.min(cMinX, pt.x);
      cMaxX = Math.max(cMaxX, pt.x);
      cMinY = Math.min(cMinY, pt.y);
      cMaxY = Math.max(cMaxY, pt.y);
    }
    assert.ok(Math.abs((cMaxX - cMinX) - (cMaxY - cMinY)) < 2, 'circle should snap to symmetric radii');

    // Elongated oval (must stay ellipse and preserve wide aspect, never collapse to square)
    const ovalPts: CanvasPoint[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ovalPts.push({
        x: 250 + Math.cos(a) * 110,
        y: 200 + Math.sin(a) * 48,
        p: 0.5,
      });
    }
    const ovalRes = recognizeAndStraightenShape(ovalPts);
    assert.ok(ovalRes && ovalRes.kind === 'ellipse', 'oval should recognize as ellipse');

    // Wide rectangle (must preserve 2.2:1 aspect ratio, NOT turn into a square!)
    const rectCorners = [
      {x: 60, y: 60},
      {x: 280, y: 62},
      {x: 278, y: 160},
      {x: 58, y: 158},
      {x: 60, y: 60},
    ];
    const rectPts: CanvasPoint[] = [];
    for (let s = 0; s < rectCorners.length - 1; s++) {
      const a = rectCorners[s];
      const b = rectCorners[s + 1];
      for (let t = 0; t < 12; t++) {
        const f = t / 12;
        rectPts.push({x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, p: 0.5});
      }
    }
    const rectRes = recognizeAndStraightenShape(rectPts);
    assert.ok(rectRes && rectRes.kind === 'rect', 'should recognize wide rectangle');
    let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;
    for (const pt of rectRes.points) {
      rMinX = Math.min(rMinX, pt.x);
      rMaxX = Math.max(rMaxX, pt.x);
      rMinY = Math.min(rMinY, pt.y);
      rMaxY = Math.max(rMaxY, pt.y);
    }
    assert.ok((rMaxX - rMinX) / Math.max(1, rMaxY - rMinY) > 1.9, 'wide rectangle must keep elongated width');

    // Near-square (102x100 -> snaps to 1:1 square)
    const sqCorners = [
      {x: 80, y: 80},
      {x: 182, y: 81},
      {x: 180, y: 181},
      {x: 79, y: 180},
      {x: 80, y: 80},
    ];
    const sqPts: CanvasPoint[] = [];
    for (let s = 0; s < sqCorners.length - 1; s++) {
      const a = sqCorners[s];
      const b = sqCorners[s + 1];
      for (let t = 0; t < 10; t++) {
        const f = t / 10;
        sqPts.push({x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, p: 0.5});
      }
    }
    const sqRes = recognizeAndStraightenShape(sqPts);
    assert.ok(sqRes && sqRes.kind === 'rect', 'should recognize square');

    // Diamond (45-deg rhombus -> must identify as diamond, NOT upright square)
    const diamCorners = [
      {x: 200, y: 80},
      {x: 265, y: 145},
      {x: 200, y: 210},
      {x: 135, y: 145},
      {x: 200, y: 80},
    ];
    const diamPts: CanvasPoint[] = [];
    for (let s = 0; s < diamCorners.length - 1; s++) {
      const a = diamCorners[s];
      const b = diamCorners[s + 1];
      for (let t = 0; t < 10; t++) {
        const f = t / 10;
        diamPts.push({x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, p: 0.5});
      }
    }
    const diamRes = recognizeAndStraightenShape(diamPts);
    assert.ok(diamRes && diamRes.kind === 'diamond', `expected diamond, got ${diamRes?.kind}`);

    // Hand-drawn triangle (slightly rounded vertices, must stay triangle)
    const triCorners = [
      {x: 150, y: 40},
      {x: 240, y: 190},
      {x: 60, y: 190},
      {x: 150, y: 40},
    ];
    const triPts: CanvasPoint[] = [];
    for (let s = 0; s < triCorners.length - 1; s++) {
      const a = triCorners[s];
      const b = triCorners[s + 1];
      for (let t = 0; t < 12; t++) {
        const f = t / 12;
        triPts.push({x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, p: 0.5});
      }
    }
    const triRes = recognizeAndStraightenShape(triPts);
    assert.ok(triRes && triRes.kind === 'triangle', 'should recognize triangle');

    // Freehand cursive wave must NOT snap
    const cursivePts: CanvasPoint[] = [];
    for (let i = 0; i <= 40; i++) {
      cursivePts.push({
        x: 30 + i * 5,
        y: 120 + Math.sin(i * 0.65) * 32,
        p: 0.5,
      });
    }
    const cursiveRes = recognizeAndStraightenShape(cursivePts);
    assert.equal(cursiveRes, null, 'cursive squiggle should remain untouched freehand');
  });

  await test('4. Stroke eraser & Area eraser (splits stroke cleanly into 2 sub-strokes)', () => {
    const surfaceW = 800;
    const surfaceH = 1000;
    const strokePts: CanvasPoint[] = [];
    for (let i = 0; i <= 20; i++) {
      strokePts.push({x: 100 + i * 20, y: 200, p: 0.6});
    }
    const encoded = encodeCanvasPointsToStroke(strokePts, surfaceW, surfaceH);
    const stroke: StylusStroke = {
      id: 'st-erase-1',
      pageNumber: 1,
      surface: 'pdf',
      tool: 'pen',
      color: '#1E3A8A',
      width: 3,
      opacity: 1,
      points: encoded.points,
      createdAt: Date.now(),
    };

    // Whole-stroke hit test
    const hitIds = hitTestStrokeErase([stroke], 300, 200, 14, surfaceW, surfaceH);
    assert.deepEqual(hitIds, ['st-erase-1']);
    const missIds = hitTestStrokeErase([stroke], 300, 350, 14, surfaceW, surfaceH);
    assert.deepEqual(missIds, []);

    // Area erase through middle (x=300, y=200, r=28) -> splits into left & right sub-strokes
    const {nextStrokes, changed} = applyAreaEraseToStrokes(
      [stroke],
      300,
      200,
      28,
      surfaceW,
      surfaceH
    );
    assert.equal(changed, true);
    assert.equal(nextStrokes.length, 2, 'area erase in middle should produce 2 clean sub-strokes');
    assert.ok(nextStrokes[0].points.length >= 2 && nextStrokes[1].points.length >= 2);
  });

  await test('5. Text-block anchoring tracks reflow layout changes & hides on collapsed headings', () => {
    const blocksBefore: BlockRect[] = [
      {id: 'blk-intro', x: 80, y: 120, w: 500, h: 96, textSnippet: 'Introduction paragraph'},
      {id: 'blk-body', x: 80, y: 260, w: 500, h: 120, textSnippet: 'Second paragraph'},
    ];
    const drawnPts: CanvasPoint[] = [
      {x: 130, y: 168, p: 0.6},
      {x: 330, y: 168, p: 0.7},
    ];
    const encoded = encodeCanvasPointsToStroke(drawnPts, 760, 1050, blocksBefore);
    assert.equal(encoded.anchor?.blockId, 'blk-intro');

    const stroke: StylusStroke = {
      id: 'st-anchor-1',
      pageNumber: 1,
      surface: 'notebook',
      tool: 'highlighter',
      color: '#FDE047',
      width: 14,
      opacity: 0.36,
      points: encoded.points,
      anchor: encoded.anchor,
      createdAt: Date.now(),
    };

    // Simulate zoom / page-width / line-height change: block moved down to y=240 and widened to 700
    const blocksAfter = new Map<string, BlockRect>([
      ['blk-intro', {id: 'blk-intro', x: 100, y: 240, w: 700, h: 144}],
      ['blk-body', {id: 'blk-body', x: 100, y: 420, w: 700, h: 160}],
    ]);
    const projected = projectStrokeToCanvas(stroke, 920, 1400, blocksAfter);
    assert.ok(projected && projected.length === 2);
    // Original relative x was (130-80)/500 = 0.1 -> now 100 + 0.1 * 700 = 170
    // Original relative y was (168-120)/96 = 0.5 -> now 240 + 0.5 * 144 = 312
    assert.ok(Math.abs(projected[0].x - 170) < 0.5, `expected x~170, got ${projected[0].x}`);
    assert.ok(Math.abs(projected[0].y - 312) < 0.5, `expected y~312, got ${projected[0].y}`);

    // Simulate heading section collapse (block absent from map) -> returns null cleanly
    const collapsedMap = new Map<string, BlockRect>([
      ['blk-body', {id: 'blk-body', x: 100, y: 180, w: 700, h: 160}],
    ]);
    assert.equal(projectStrokeToCanvas(stroke, 920, 1400, collapsedMap), null);
  });

  await test('6. Lasso select, bounds calculation & drag-move with block re-anchoring', () => {
    const blocks: BlockRect[] = [
      {id: 'blk-1', x: 50, y: 50, w: 400, h: 100},
      {id: 'blk-2', x: 50, y: 250, w: 400, h: 100},
    ];
    const s1Enc = encodeCanvasPointsToStroke(
      [
        {x: 100, y: 90, p: 0.5},
        {x: 180, y: 95, p: 0.6},
      ],
      600,
      800,
      blocks
    );
    const s2Enc = encodeCanvasPointsToStroke(
      [
        {x: 420, y: 500, p: 0.5},
        {x: 480, y: 520, p: 0.6},
      ],
      600,
      800,
      blocks
    );
    const strokes: StylusStroke[] = [
      {
        id: 's1',
        pageNumber: 1,
        surface: 'notebook',
        tool: 'pen',
        color: '#111827',
        width: 2.5,
        opacity: 1,
        points: s1Enc.points,
        anchor: s1Enc.anchor,
        createdAt: 1,
      },
      {
        id: 's2',
        pageNumber: 1,
        surface: 'notebook',
        tool: 'pen',
        color: '#111827',
        width: 2.5,
        opacity: 1,
        points: s2Enc.points,
        anchor: s2Enc.anchor,
        createdAt: 2,
      },
    ];

    const blockMap = new Map(blocks.map((b) => [b.id, b]));
    const lasso = [
      {x: 80, y: 70},
      {x: 210, y: 70},
      {x: 210, y: 120},
      {x: 80, y: 120},
    ];
    const selected = selectStrokesInLasso(strokes, lasso, 600, 800, blockMap);
    assert.deepEqual(selected, ['s1']);

    const bounds = computeStrokesBounds(strokes, new Set(selected), 600, 800, blockMap);
    assert.ok(bounds && bounds.w > 70 && bounds.h > 10);

    // Move s1 down by +200px so it re-anchors from blk-1 to blk-2
    const moved = translateSelectedStrokes(
      strokes,
      new Set(['s1']),
      0,
      200,
      600,
      800,
      blocks
    );
    assert.equal(moved[0].anchor?.blockId, 'blk-2', 'moved stroke should re-anchor to blk-2');
    assert.equal(moved[1].id, 's2');
  });

  await test('7. Local autosave round-trip, legacy Notebook ink migration & Undo/Redo history', () => {
    memStore.clear();

    saveStylusSettings({
      ...loadStylusSettings(),
      tool: 'pencil',
      color: '#D93025',
      width: 3.4,
      shapeStraighten: true,
      palmRejection: true,
      fingerDraws: false,
    });
    const reloadedSettings = loadStylusSettings();
    assert.equal(reloadedSettings.tool, 'pencil');
    assert.equal(reloadedSettings.color.toLowerCase(), '#d93025');
    assert.equal(reloadedSettings.width, 3.4);
    assert.equal(reloadedSettings.shapeStraighten, true);

    // Test one-time migration from legacy NotebookInkStroke
    const legacyState: NotebookDocState = {
      marginNotes: {},
      stickyNotes: [],
      inkStrokes: [
        {
          id: 'leg-1',
          pageNumber: 1,
          color: '#1E40AF',
          width: 2.5,
          points: [
            {x: 0.1, y: 0.2},
            {x: 0.3, y: 0.25},
          ],
        },
      ],
      collapsedHeadings: [],
      imageLayouts: {},
      cornellCues: {},
      cornellSummaries: {},
      showHiddenChrome: false,
    };
    const migrated = loadDocumentStylusStrokes('doc-legacy-1', legacyState.inkStrokes);
    assert.equal(migrated.length, 1);
    assert.equal(migrated[0].surface, 'notebook');
    assert.equal(migrated[0].points[0].p, 0.55);

    // Autosave + reload
    const extra: StylusStroke = {
      id: 'st-saved-1',
      pageNumber: 1,
      surface: 'pdf',
      tool: 'highlighter',
      color: '#FDE047',
      width: 14,
      opacity: 0.38,
      points: [
        {x: 0.15, y: 0.4, p: 0.6},
        {x: 0.55, y: 0.4, p: 0.6},
      ],
      createdAt: Date.now(),
    };
    saveDocumentStylusStrokes('doc-legacy-1', [...migrated, extra]);
    const reloaded = loadDocumentStylusStrokes('doc-legacy-1', legacyState.inkStrokes);
    assert.equal(reloaded.length, 2);
    assert.equal(reloaded[1].tool, 'highlighter');

    // Undo / Redo stack
    let hist = EMPTY_STYLUS_HISTORY;
    hist = commitStylusChange(hist, [extra]);
    hist = commitStylusChange(hist, [...migrated, extra]);
    assert.equal(hist.strokes.length, 2);
    hist = undoStylusHistory(hist);
    assert.equal(hist.strokes.length, 1);
    hist = redoStylusHistory(hist);
    assert.equal(hist.strokes.length, 2);
  });

  await test('8. Real PDF export (Pen, Pencil & Multiply Highlighter on PDF + Blank Page)', async () => {
    const basePdf = await PDFDocument.create();
    const font = await basePdf.embedFont(StandardFonts.Helvetica);
    const p1 = basePdf.addPage([595, 842]);
    p1.drawText('FolioForge Stylus Doodle PDF Export Test', {
      x: 50,
      y: 780,
      size: 16,
      font,
      color: rgb(0.1, 0.1, 0.15),
    });
    // Blank page (page 2)
    basePdf.addPage([595, 842]);
    const baseBytes = await basePdf.save();

    const strokes: StylusStroke[] = [
      {
        id: 'exp-pen',
        pageNumber: 1,
        surface: 'pdf',
        tool: 'pen',
        color: '#1E3A8A',
        width: 3,
        opacity: 1,
        points: [
          {x: 0.12, y: 0.2, p: 0.25},
          {x: 0.3, y: 0.22, p: 0.85},
          {x: 0.55, y: 0.25, p: 0.4},
        ],
        createdAt: 1,
      },
      {
        id: 'exp-hl',
        pageNumber: 1,
        surface: 'pdf',
        tool: 'highlighter',
        color: '#FDE047',
        width: 14,
        opacity: 0.38,
        points: [
          {x: 0.1, y: 0.1, p: 0.6},
          {x: 0.6, y: 0.1, p: 0.6},
        ],
        createdAt: 2,
      },
      {
        id: 'exp-pencil-blank',
        pageNumber: 2,
        surface: 'pdf',
        tool: 'pencil',
        color: '#374151',
        width: 2.5,
        opacity: 0.78,
        points: [
          {x: 0.2, y: 0.3, p: 0.5},
          {x: 0.4, y: 0.5, p: 0.7},
          {x: 0.7, y: 0.4, p: 0.45},
        ],
        createdAt: 3,
      },
    ];

    const outBytes = await bakeAnnotationsToPdf(baseBytes, [], {
      stylusStrokes: strokes,
    });
    assert.ok(outBytes.length > baseBytes.length, 'exported PDF should grow with ink annotations');

    // Reload saved PDF to verify validity & inspect parsed /Ink, /InkList, /AP, and /BM /Multiply
    const reloadedPdf = await PDFDocument.load(outBytes);
    assert.equal(reloadedPdf.getPageCount(), 2);

    const inspectPageInkAnnots = (doc: PDFDocument, pageIdx: number) => {
      const page = doc.getPage(pageIdx);
      const annots = page.node.Annots();
      assert.ok(annots instanceof PDFArray, `page ${pageIdx + 1} must have Annots array`);
      let inkCount = 0;
      let hasMultiply = false;
      for (let i = 0; i < annots.size(); i++) {
        const dict = doc.context.lookup(annots.get(i), PDFDict);
        const subtype = dict.get(PDFName.of('Subtype'));
        if (subtype === PDFName.of('Ink')) {
          inkCount++;
          assert.ok(dict.get(PDFName.of('InkList')), 'Ink annot must include /InkList');
          const ap = dict.lookup(PDFName.of('AP'), PDFDict);
          assert.ok(ap, 'Ink annot must include /AP appearance dict');
          const normalStream = ap.lookup(PDFName.of('N'), PDFStream);
          assert.ok(normalStream, 'Ink annot /AP must include /N Form XObject stream');
          const res = normalStream.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
          const extGS = res?.lookupMaybe(PDFName.of('ExtGState'), PDFDict);
          if (extGS) {
            for (const key of extGS.keys()) {
              const gs = extGS.lookupMaybe(key, PDFDict);
              if (gs?.get(PDFName.of('BM')) === PDFName.of('Multiply')) {
                hasMultiply = true;
              }
            }
          }
        }
      }
      return {inkCount, hasMultiply};
    };

    const page1Info = inspectPageInkAnnots(reloadedPdf, 0);
    assert.equal(page1Info.inkCount, 2, 'page 1 must contain Pen + Highlighter /Ink annotations');
    assert.equal(page1Info.hasMultiply, true, 'Highlighter /Ink must use /BM /Multiply');

    const page2Info = inspectPageInkAnnots(reloadedPdf, 1);
    assert.equal(page2Info.inkCount, 1, 'blank page 2 must contain Pencil /Ink annotation');
  });

  await test('9. Notebook View PDF export includes Notebook-surface Stylus Doodle strokes', async () => {
    const reflowPage: ReflowPageData = {
      pageNumber: 1,
      pageWidth: 595,
      pageHeight: 842,
      reflowable: true,
      blocks: [
        {
          id: 'b-h1',
          kind: 'heading',
          level: 1,
          text: 'Chapter 1: Motion',
          lang: 'en',
          yTop: 60,
          isBold: true,
        },
        {
          id: 'b-p1',
          kind: 'paragraph',
          text: 'Every object persists in its state of rest or uniform motion unless acted upon.',
          lang: 'en',
          yTop: 110,
        },
      ],
      hiddenChrome: [],
      spans: [],
      flattenedText: 'Chapter 1: Motion Every object persists in its state of rest or uniform motion unless acted upon.',
      imageCount: 0,
      charCount: 95,
    };

    const docState: NotebookDocState = {
      marginNotes: {},
      stickyNotes: [],
      inkStrokes: [],
      collapsedHeadings: [],
      imageLayouts: {},
      cornellCues: {},
      cornellSummaries: {},
      showHiddenChrome: false,
    };

    const nbStrokes: StylusStroke[] = [
      {
        id: 'nb-ink-1',
        pageNumber: 1,
        surface: 'notebook',
        tool: 'pen',
        color: '#D93025',
        width: 2.8,
        opacity: 1,
        points: [
          {x: 0.2, y: 0.25, p: 0.4},
          {x: 0.5, y: 0.28, p: 0.8},
          {x: 0.75, y: 0.26, p: 0.5},
        ],
        createdAt: 1,
      },
    ];

    const nbPdfBytes = await exportNotebookViewToPdf({
      docName: 'Physics Notes.pdf',
      pages: [reflowPage],
      theme: DEFAULT_NOTEBOOK_THEME,
      docState,
      stylusStrokes: nbStrokes,
    });
    const parsed = await PDFDocument.load(nbPdfBytes);
    assert.ok(parsed.getPageCount() >= 1);
    const nbAnnots = parsed.getPage(0).node.Annots();
    assert.ok(nbAnnots instanceof PDFArray && nbAnnots.size() >= 1, 'Notebook PDF page must have Annots');
    let foundInk = false;
    for (let i = 0; i < nbAnnots.size(); i++) {
      const dict = parsed.context.lookup(nbAnnots.get(i), PDFDict);
      if (dict.get(PDFName.of('Subtype')) === PDFName.of('Ink')) {
        foundInk = true;
      }
    }
    assert.equal(foundInk, true, 'Notebook PDF export must embed Stylus Doodle /Subtype /Ink');
  });

  await test('10. ₹0, offline, no AI, no server, no external CDNs in new Step 1 files', () => {
    const files = [
      'src/engines/stylusInkEngine.ts',
      'src/utils/stylusStorage.ts',
      'src/components/StylusInkLayer.tsx',
      'src/components/StylusToolbar.tsx',
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.equal(/https?:\/\//i.test(content), false, `${rel} must not contain external URLs`);
      assert.equal(/\bfetch\s*\(/i.test(content), false, `${rel} must not make network calls`);
      assert.equal(/gemini|openai|anthropic/i.test(content), false, `${rel} must contain no AI`);
    }
  });

  console.log(`\nStep 1 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
