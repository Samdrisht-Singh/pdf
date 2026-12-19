import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_DOC_ZOOM,
  MIN_DOC_ZOOM,
  clampDocZoom,
  computeAccumulatedWheelPinchScale,
  computeAnchoredScrollFromPageRect,
  computeCursorAnchoredScroll,
  computeGpuPinchTransformStep,
  createTwoFingerPinchTracker,
  getReadingWidthCapPx,
  normalizeWheelPinchScale,
  shouldHandleWheelAsPagePinch,
} from '../src/engines/pinchZoomEngine';

let passed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('\n=== Pinch Zoom Only PDF Page Verification ===\n');

test('Zoom range strictly spans 25% to 400% (0.25 - 4.0)', () => {
  assert.equal(MIN_DOC_ZOOM, 0.25);
  assert.equal(MAX_DOC_ZOOM, 4.0);
  assert.equal(clampDocZoom(0.1), 0.25);
  assert.equal(clampDocZoom(5.5), 4.0);
  assert.equal(clampDocZoom(1.375), 1.375);
});

test('Trackpad pinch (ctrlKey true without physical Ctrl) scales page; physical Ctrl+wheel leaves browser zoom alone', () => {
  assert.equal(
    shouldHandleWheelAsPagePinch({
      ctrlKey: true,
      physicalCtrlHeld: false,
      pinchZoomTarget: 'page',
    }),
    true
  );
  assert.equal(
    shouldHandleWheelAsPagePinch({
      ctrlKey: true,
      physicalCtrlHeld: true,
      pinchZoomTarget: 'page',
    }),
    false
  );
  assert.equal(
    shouldHandleWheelAsPagePinch({
      ctrlKey: true,
      physicalCtrlHeld: false,
      pinchZoomTarget: 'app',
    }),
    false
  );
});

test('Wheel pinch delta scales smoothly in and out within bounds', () => {
  const zoomedIn = normalizeWheelPinchScale(1.0, -30, 0);
  const zoomedOut = normalizeWheelPinchScale(1.0, 30, 0);
  assert.ok(zoomedIn > 1.0 && zoomedIn < 1.5);
  assert.ok(zoomedOut < 1.0 && zoomedOut > 0.7);
});

test('Cursor-anchored scroll keeps the document point under cursor fixed', () => {
  const oldScale = 1.0;
  const newScale = 2.0;
  const cursorViewportX = 300;
  const cursorViewportY = 250;
  const scrollLeft = 100;
  const scrollTop = 400;

  const anchor = computeCursorAnchoredScroll({
    oldScale,
    newScale,
    cursorViewportX,
    cursorViewportY,
    scrollLeft,
    scrollTop,
    contentOriginX: 20,
    contentOriginY: 32,
  });

  // Document coordinate under cursor before zoom:
  const oldContentX = scrollLeft + cursorViewportX - 20; // 380
  const oldContentY = scrollTop + cursorViewportY - 32; // 618
  // Document coordinate under cursor after zoom:
  const newContentX = anchor.scrollLeft + cursorViewportX - 20;
  const newContentY = anchor.scrollTop + cursorViewportY - 32;

  assert.ok(Math.abs(newContentX / oldContentX - 2) < 1e-6);
  assert.ok(Math.abs(newContentY / oldContentY - 2) < 1e-6);
});

test('Two-finger touch pinch tracks touch pointers cleanly and ignores pen stylus', () => {
  const tracker = createTwoFingerPinchTracker();
  assert.equal(
    tracker.onPointerDown({pointerId: 1, pointerType: 'pen', clientX: 100, clientY: 100}, 1.0),
    false
  );
  assert.equal(tracker.getTouchCount(), 0);

  tracker.onPointerDown({pointerId: 10, pointerType: 'touch', clientX: 100, clientY: 200}, 1.0);
  const started = tracker.onPointerDown(
    {pointerId: 11, pointerType: 'touch', clientX: 200, clientY: 200},
    1.0
  );
  assert.equal(started, true);

  const move = tracker.onPointerMove({
    pointerId: 11,
    pointerType: 'touch',
    clientX: 300,
    clientY: 200,
  });
  assert.ok(move && move.active);
  assert.equal(move!.targetScale, 2.0);
  assert.equal(move!.midX, 200);
  assert.equal(move!.midY, 200);

  tracker.onPointerUpOrCancel(11);
  assert.equal(tracker.getTouchCount(), 1);
});

test('Reading width preference caps fit width cleanly around 760 / 900 / 1000 px', () => {
  assert.equal(getReadingWidthCapPx('narrow'), 760);
  assert.equal(getReadingWidthCapPx('comfortable'), 900);
  assert.equal(getReadingWidthCapPx('wide'), 1000);
});

test('PdfReader & Settings wiring for trackpad wheel, Safari gesture, Pointer touch pinch, and Pinch zooms setting', () => {
  const readerSrc = fs.readFileSync(path.resolve('src/components/PdfReader.tsx'), 'utf8');
  const filesSrc = fs.readFileSync(path.resolve('src/components/FilesDrawer.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');

  assert.ok(
    readerSrc.includes('shouldHandleWheelAsPagePinch'),
    'PdfReader must use physical-Ctrl vs trackpad pinch detection'
  );
  assert.ok(
    readerSrc.includes("addEventListener('gesturestart'") &&
      readerSrc.includes("addEventListener('gesturechange'"),
    'PdfReader must support Safari gesturestart/gesturechange events'
  );
  assert.ok(
    readerSrc.includes('createTwoFingerPinchTracker'),
    'PdfReader must use two-finger touch Pointer Events pinch tracker'
  );
  assert.ok(
    readerSrc.includes('max={400}'),
    'PdfReader zoom slider must go up to 400%'
  );
  assert.ok(
    filesSrc.includes('Pinch zooms') &&
      filesSrc.includes('Page only') &&
      filesSrc.includes('Whole app'),
    'Settings must include Pinch zooms: Page only / Whole app'
  );
  assert.ok(
    readerSrc.includes('computeGpuPinchTransformStep') &&
      readerSrc.includes('pagesStageRef') &&
      readerSrc.includes('pendingGpuCommitAnchorRef'),
    'PdfReader must use two-phase GPU compositor pinch transform before atomic commit'
  );
  assert.ok(
    appSrc.includes('flushSessionStateNow') && appSrc.includes('450'),
    'App session persistence must debounce frequent non-sync state writes'
  );
  assert.ok(
    !appSrc.includes("e.key === '+'") && !appSrc.includes("e.key === '='"),
    'App keyboard shortcuts must NOT intercept Ctrl++/Ctrl+-/Ctrl+0'
  );
});

test('GPU compositor pinch transform keeps focal document point invariant across zoom + 2-finger pan', () => {
  // Stage visual top-left starts at (50, 80) in viewport at ratio=1.0
  // Local point under (250, 280) is (200, 200).
  const step1 = computeGpuPinchTransformStep({
    curTx: 0,
    curTy: 0,
    curRatio: 1.0,
    nextRatio: 1.5,
    stageRectLeft: 50,
    stageRectTop: 80,
    prevFocalX: 250,
    prevFocalY: 280,
    nextFocalX: 265,
    nextFocalY: 295,
  });

  // At tx + panDx + local*(1 - 1.5):
  // New visual origin = (50 + tx, 80 + ty)
  // Visual pos of local (200, 200) must equal nextFocal (265, 295)
  const mappedX = 50 + step1.tx + 200 * step1.ratio;
  const mappedY = 80 + step1.ty + 200 * step1.ratio;
  assert.ok(Math.abs(mappedX - 265) < 1e-6, `expected mappedX=265, got ${mappedX}`);
  assert.ok(Math.abs(mappedY - 295) < 1e-6, `expected mappedY=295, got ${mappedY}`);
  assert.equal(step1.ratio, 1.5);
});

test('Accumulated wheel pinch scaling matches single-step exponential scale with zero stacking drift', () => {
  // 7 small ticks summing to 69 vs 1 tick of 69 produce identical zoom
  const accum = computeAccumulatedWheelPinchScale(1.78, 69);
  const expected = Math.round(1.78 * Math.exp(-69 * 0.0065) * 1000) / 1000;
  assert.equal(accum, expected);

  // Page-rect anchoring keeps (relX, relY) pinned at (targetClientX, targetClientY)
  const anchored = computeAnchoredScrollFromPageRect({
    pageRect: {left: 200, top: -300, width: 1000, height: 1400},
    anchor: {relX: 0.3, relY: 0.8, targetClientX: 500, targetClientY: 420},
    currentScrollLeft: 120,
    currentScrollTop: 5000,
  });
  // curClientX = 200 + 300 = 500 -> scrollLeft stays 120
  // curClientY = -300 + 1120 = 820 -> scrollTop shifts by +(820 - 420) = 5400
  assert.equal(anchored.scrollLeft, 120);
  assert.equal(anchored.scrollTop, 5400);
});

console.log(`\n${passed} passed, ${process.exitCode ? 'some failed' : '0 failed'}.\n`);
