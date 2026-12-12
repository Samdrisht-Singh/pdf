import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeReadingLineBand,
  computeTrailPointAlpha,
  DEFAULT_LASER_SETTINGS,
  loadLaserSettings,
  pruneLaserTrail,
  renderLaserFrame,
  resolveLaserPointerPosition,
  sanitizeLaserSettings,
  saveLaserSettings,
  TOUCH_LASER_OFFSET_Y_PX,
  type LaserTrailPoint,
} from '../src/engines/laserPointerEngine';
import {computeDesktopToolbarLayout} from '../src/utils/toolbarLayout';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function createMockCanvasContext() {
  const ops: string[] = [];
  const ctx = {
    clearRect: () => ops.push('clearRect'),
    save: () => ops.push('save'),
    restore: () => ops.push('restore'),
    beginPath: () => ops.push('beginPath'),
    moveTo: () => ops.push('moveTo'),
    lineTo: () => ops.push('lineTo'),
    arc: () => ops.push('arc'),
    fill: () => ops.push('fill'),
    stroke: () => ops.push('stroke'),
    fillRect: () => ops.push('fillRect'),
    createRadialGradient: () => ({addColorStop: () => {}}),
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    shadowColor: '',
    shadowBlur: 0,
  } as unknown as CanvasRenderingContext2D;
  return {ctx, ops};
}

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Running Step 5 — Laser Pointer tests...');

test('1. Sanitization clamps radius, glow, opacity, fadeTimeMs and validates color/mode', () => {
  const clean = sanitizeLaserSettings({
    mode: 'invalid' as never,
    color: 'not-a-hex',
    radius: 200,
    glow: -10,
    opacity: 5,
    fadeTimeMs: 50,
  });
  assert.equal(clean.mode, DEFAULT_LASER_SETTINGS.mode);
  assert.equal(clean.color, DEFAULT_LASER_SETTINGS.color);
  assert.equal(clean.radius, 28);
  assert.equal(clean.glow, 0);
  assert.equal(clean.opacity, 1);
  assert.equal(clean.fadeTimeMs, 250);
});

test('2. Preferences persist to localStorage cleanly (settings only)', () => {
  const mem = createMemoryStorage();
  (globalThis as {localStorage?: Storage}).localStorage = mem;

  saveLaserSettings({
    mode: 'reading-line',
    color: '#2563EB',
    radius: 14,
    glow: 20,
    opacity: 0.75,
    fadeTimeMs: 1200,
  });
  const loaded = loadLaserSettings();
  assert.equal(loaded.mode, 'reading-line');
  assert.equal(loaded.color, '#2563eb');
  assert.equal(loaded.radius, 14);
  assert.equal(loaded.glow, 20);
  assert.equal(loaded.opacity, 0.75);
  assert.equal(loaded.fadeTimeMs, 1200);
});

test('3. Trail pruning removes expired points and alpha decays smoothly to 0', () => {
  const now = 5000;
  const pts: LaserTrailPoint[] = [
    {x: 10, y: 10, t: 3500, strokeId: 1}, // expired (age 1500 > 1000)
    {x: 20, y: 20, t: 4500, strokeId: 1}, // half-aged
    {x: 30, y: 30, t: 5000, strokeId: 1}, // fresh
  ];
  const kept = pruneLaserTrail(pts, now, 1000);
  assert.equal(kept.length, 2);
  const freshAlpha = computeTrailPointAlpha(0, 1000, 0.9);
  const midAlpha = computeTrailPointAlpha(500, 1000, 0.9);
  const expiredAlpha = computeTrailPointAlpha(1100, 1000, 0.9);
  assert.ok(Math.abs(freshAlpha - 0.9) < 0.001);
  assert.ok(midAlpha > 0 && midAlpha < freshAlpha);
  assert.equal(expiredAlpha, 0);
});

test('4. Reading-line band geometry clamps cleanly inside viewport height', () => {
  const topClamped = computeReadingLineBand(2, 600, 10);
  assert.ok(topClamped.top >= 0);
  assert.ok(topClamped.height >= 16);

  const botClamped = computeReadingLineBand(598, 600, 10);
  assert.ok(botClamped.top + botClamped.height <= 600);
});

test('5. Canvas renderer executes all 3 modes cleanly without throwing', () => {
  const modes = ['dot', 'trail', 'reading-line'] as const;
  const now = 2000;
  const trail: LaserTrailPoint[] = [
    {x: 100, y: 100, t: 1800, strokeId: 1},
    {x: 140, y: 120, t: 1900, strokeId: 1},
    {x: 180, y: 135, t: 1980, strokeId: 1},
  ];
  for (const mode of modes) {
    const {ctx, ops} = createMockCanvasContext();
    renderLaserFrame(ctx, 800, 600, {
      nowMs: now,
      settings: {...DEFAULT_LASER_SETTINGS, mode},
      cursor: {x: 180, y: 135, active: true},
      trail,
    });
    assert.ok(ops.includes('clearRect'), `Mode ${mode} must clear canvas`);
    assert.ok(ops.length > 2, `Mode ${mode} must issue draw operations`);
  }
});

test('6. Laser is NEVER persisted into PDF export or Working Copy schemas', () => {
  const exportFiles = [
    path.resolve('src/engines/pdfAnnotateEngine.ts'),
    path.resolve('src/engines/notebookExportEngine.ts'),
    path.resolve('src/engines/workingCopyDb.ts'),
  ];
  for (const f of exportFiles) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/laser/i.test(src), `Laser state must never enter ${f}`);
  }
});

test('7. Desktop toolbar layout includes laser & study with zero clipping 768–1920px', () => {
  for (let w = 768; w <= 1920; w += 64) {
    const layout = computeDesktopToolbarLayout(w, {
      mode: 'reader',
      activeStudio: 'home',
      highlightActive: true,
      hasPendingAnnotations: true,
      hasActiveTab: true,
    });
    assert.ok(
      layout.totalUsedWidthPx <= layout.availableWidthPx,
      `Toolbar overflow at ${w}px: used ${layout.totalUsedWidthPx} > avail ${layout.availableWidthPx}`
    );
    assert.ok(layout.visibleIds.has('highlight'), `Highlight must stay visible at ${w}px`);
    assert.ok(
      layout.visibleIds.has('laser') || layout.overflowIds.includes('laser'),
      `Laser item must be accessible at ${w}px`
    );
    assert.ok(
      layout.visibleIds.has('study') || layout.overflowIds.includes('study'),
      `Study item must be accessible at ${w}px`
    );
  }
});

test('8. Zero external URLs, AI calls, or network dependencies in Step 5 modules', () => {
  const files = [
    path.resolve('src/engines/laserPointerEngine.ts'),
    path.resolve('src/components/LaserPointerOverlay.tsx'),
    path.resolve('src/components/LaserToolbar.tsx'),
  ];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/https?:\/\//i.test(src), `External URL found in ${f}`);
    assert.ok(!/\bfetch\s*\(/i.test(src), `Network fetch found in ${f}`);
    assert.ok(!/@google\/genai|openai|anthropic/i.test(src), `AI SDK found in ${f}`);
  }
});

test('9. Mobile & tablet touch laser floats cleanly above fingertip and stays pressed without scroll hijack', () => {
  assert.ok(
    TOUCH_LASER_OFFSET_Y_PX >= 32 && TOUCH_LASER_OFFSET_Y_PX <= 60,
    `Expected comfortable touch upward offset (32–60px), got ${TOUCH_LASER_OFFSET_Y_PX}`
  );

  // Touch shifts laser cleanly ABOVE finger so fingertip never covers beam
  const touchMid = resolveLaserPointerPosition(220, 340, 'touch', 800);
  assert.equal(touchMid.x, 220);
  assert.equal(touchMid.y, 340 - TOUCH_LASER_OFFSET_Y_PX);

  // Touch near top edge clamps cleanly inside viewport
  const touchTop = resolveLaserPointerPosition(220, 12, 'touch', 800);
  assert.ok(touchTop.y >= 6 && touchTop.y < 20);

  // Mouse & stylus keep exact 0-offset pinpoint accuracy
  const mousePt = resolveLaserPointerPosition(220, 340, 'mouse', 800);
  assert.deepEqual(mousePt, {x: 220, y: 340});
  const penPt = resolveLaserPointerPosition(220, 340, 'pen', 800);
  assert.deepEqual(penPt, {x: 220, y: 340});

  const overlaySrc = fs.readFileSync(
    path.resolve('src/components/LaserPointerOverlay.tsx'),
    'utf8'
  );
  assert.ok(
    overlaySrc.includes('resolveLaserPointerPosition'),
    'LaserPointerOverlay must route coordinates through resolveLaserPointerPosition'
  );
  assert.ok(
    overlaySrc.includes("container.style.touchAction = 'pinch-zoom'"),
    'LaserPointerOverlay must prevent 1-finger browser scroll hijack while preserving 2-finger pinch-zoom'
  );
  assert.ok(
    overlaySrc.includes("container.addEventListener('touchmove', onTouchMove, {passive: false})"),
    'LaserPointerOverlay must preventDefault on single-finger touchmove so laser stays pressed while sliding'
  );
  assert.ok(
    overlaySrc.includes("container.dataset.laserActive = 'true'"),
    'LaserPointerOverlay must mark container with data-laser-active while active'
  );
});

console.log(`\nStep 5 Laser Pointer: ${passed} tests passed.`);
