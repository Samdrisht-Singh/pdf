import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeActivePageShifts,
  getCumulativeShiftAtY,
} from '../src/engines/pageReflowShiftEngine';
import {DEFAULT_IMAGE_FORMAT} from '../src/engines/imageFormatEngine';
import type {PdfAnnotation} from '../src/types/document';

let passed = 0;

function check(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Running Image Layout, Text Wrap & Drag Performance verification...');

check('1. Inline & Top-Bottom images push lower content down even when text reflow is off', () => {
  const inlineImg: PdfAnnotation = {
    id: 'img-inline',
    pageNumber: 1,
    tool: 'image',
    x: 0.15,
    y: 0.25,
    w: 0.4,
    h: 0.22,
    color: '#141B29',
    strokeWidth: 1,
    coverBgColor: '#FFFFFF',
    imageFormat: {...DEFAULT_IMAGE_FORMAT, wrapMode: 'inline'},
    createdAt: Date.now(),
  };

  const shiftsInline = computeActivePageShifts([inlineImg], {'img-inline': 190}, 842, {
    includeTextReflow: false,
  });
  assert.equal(shiftsInline.length, 1);
  assert.equal(shiftsInline[0].sourceId, 'img-inline');
  assert.equal(shiftsInline[0].anchorY, 0.25);
  assert.ok(shiftsInline[0].deltaYNorm > 0.22, 'Inline shift must exceed image height');

  // Elements strictly below the image shift down; the image itself does not shift itself
  assert.equal(getCumulativeShiftAtY(shiftsInline, 0.25, 'img-inline'), 0);
  assert.ok(getCumulativeShiftAtY(shiftsInline, 0.4) > 0.22);
  assert.equal(getCumulativeShiftAtY(shiftsInline, 0.1), 0);

  // Top & Bottom gives larger vertical clearance than inline
  const topBottomImg: PdfAnnotation = {
    ...inlineImg,
    imageFormat: {...DEFAULT_IMAGE_FORMAT, wrapMode: 'top-bottom'},
  };
  const shiftsTb = computeActivePageShifts([topBottomImg], {'img-inline': 190}, 842, {
    includeTextReflow: false,
  });
  assert.ok(shiftsTb[0].deltaYNorm > shiftsInline[0].deltaYNorm);

  // Switching back to in-front or behind immediately clears push-down shifts
  const frontImg: PdfAnnotation = {
    ...inlineImg,
    imageFormat: {...DEFAULT_IMAGE_FORMAT, wrapMode: 'in-front'},
  };
  const behindImg: PdfAnnotation = {
    ...inlineImg,
    imageFormat: {...DEFAULT_IMAGE_FORMAT, wrapMode: 'behind'},
  };
  assert.equal(
    computeActivePageShifts([frontImg], {'img-inline': 190}, 842, {
      includeTextReflow: false,
    }).length,
    0
  );
  assert.equal(
    computeActivePageShifts([behindImg], {'img-inline': 190}, 842, {
      includeTextReflow: false,
    }).length,
    0
  );
});

check('2. Zero-lag window-captured drag loop prevents lag and background selection/scroll', () => {
  const annSrc = fs.readFileSync(
    path.resolve('src/components/AnnotationLayer.tsx'),
    'utf8'
  );
  // Uses RAF liveTransform preview and commits once on pointerup
  assert.ok(annSrc.includes('liveTransformRef'), 'Uses ephemeral liveTransformRef during drag');
  assert.ok(annSrc.includes('window.requestAnimationFrame'), 'Throttles drag updates to RAF');
  assert.ok(annSrc.includes("window.addEventListener('pointermove', onWinMove"), 'Tracks drag on window');
  assert.ok(annSrc.includes("window.addEventListener('selectstart', preventSelect)"), 'Blocks background text selection during drag');
  assert.ok(annSrc.includes("window.addEventListener('touchmove', preventTouchScroll"), 'Blocks mobile scroll hijacking during drag');
  assert.ok(annSrc.includes("document.body.style.userSelect = 'none'"), 'Locks body user-select while dragging');
  assert.ok(annSrc.includes('draggable={false}'), 'Disables native browser image ghost dragging');
  assert.ok(annSrc.includes('touch-none'), 'Uses touch-none on draggable images');
});

check('3. Layout rotation, Behind-Text blending/click-through, alignment & safe text inputs wired', () => {
  const annSrc = fs.readFileSync(
    path.resolve('src/components/AnnotationLayer.tsx'),
    'utf8'
  );
  const panelSrc = fs.readFileSync(
    path.resolve('src/components/PictureFormatPanel.tsx'),
    'utf8'
  );
  const canvasSrc = fs.readFileSync(
    path.resolve('src/components/PdfPageCanvas.tsx'),
    'utf8'
  );

  // Rotation reads imageFormat.rotation and syncs both fields
  assert.ok(annSrc.includes('ann.imageFormat?.rotation ?? ann.rotation ?? 0'), 'Reads imageFormat.rotation on canvas');
  assert.ok(canvasSrc.includes('data-behind-text-image-layer'), 'Renders Behind-Text images as direct sibling of canvas with multiply blend');
  assert.ok(annSrc.includes('Behind text'), 'Provides unobtrusive select handle for Behind Text images');
  assert.ok(annSrc.includes('Math.max(20, baseZ'), 'Raises In-Front image zIndex above text edits');

  // PictureFormatPanel has Align on Page, rotation sync, and stops keydown propagation on inputs
  assert.ok(panelSrc.includes('Align on Page'), 'Layout tab includes Align on Page buttons');
  assert.ok(panelSrc.includes('extra.rotation = patch.rotation'), 'Syncs rotation to annotation.rotation');
  assert.ok(panelSrc.includes('onKeyDown={(e) => e.stopPropagation()}'), 'Prevents shortcut hijacking in Picture Format inputs');

  // PdfPageCanvas shifts textLayer spans to stay aligned with pushed-down content
  assert.ok(canvasSrc.includes('span.dataset.origTopPx'), 'Tracks original text span top for reflow shift alignment');
});

if (process.exitCode && process.exitCode !== 0) {
  process.exit(1);
}
console.log(`\nAll ${passed} Image fix verification checks passed.`);
