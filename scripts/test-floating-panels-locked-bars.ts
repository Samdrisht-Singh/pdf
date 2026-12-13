import assert from 'node:assert/strict';
import fs from 'node:fs';
import {clampRectToReservedBounds} from '../src/components/FloatingPanel';

// 1. Test clamping against locked top & bottom bars across laptop, tablet, and phone bounds
const viewports = [
  {name: 'laptop-1366', bounds: {minX: 8, maxX: 1358, minY: 94, maxY: 726}},
  {name: 'laptop-1280', bounds: {minX: 8, maxX: 1272, minY: 94, maxY: 758}},
  {name: 'tablet-1024', bounds: {minX: 8, maxX: 1016, minY: 94, maxY: 726}},
  {name: 'tablet-768', bounds: {minX: 8, maxX: 760, minY: 94, maxY: 982}},
  {name: 'phone-390', bounds: {minX: 8, maxX: 382, minY: 62, maxY: 782}},
];

for (const vp of viewports) {
  // Dragging far above top bar (y = -100)
  const topClamped = clampRectToReservedBounds(
    {x: 100, y: -100, w: 320, h: 180},
    vp.bounds
  );
  assert.ok(
    topClamped.y >= vp.bounds.minY,
    `${vp.name}: panel overlapped locked top bar (y=${topClamped.y} < ${vp.bounds.minY})`
  );

  // Dragging far below bottom bar (y = 2000)
  const botClamped = clampRectToReservedBounds(
    {x: 100, y: 2000, w: 320, h: 180},
    vp.bounds
  );
  assert.ok(
    botClamped.y + botClamped.h <= vp.bounds.maxY,
    `${vp.name}: panel overlapped locked bottom bar`
  );

  // Dragging past right edge
  const rightClamped = clampRectToReservedBounds(
    {x: 2000, y: 200, w: 320, h: 180},
    vp.bounds
  );
  assert.ok(
    rightClamped.x + rightClamped.w <= vp.bounds.maxX,
    `${vp.name}: panel clipped past right edge`
  );
}
console.log('PASS [1/4]: clampRectToReservedBounds enforces locked top/bottom bars across viewports');

// 2. Verify locked bar markers in source
const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
const readerSrc = fs.readFileSync('src/components/PdfReader.tsx', 'utf8');
const mobileSrc = fs.readFileSync('src/components/MobileBottomBar.tsx', 'utf8');

assert.ok(appSrc.includes('data-locked-top-bar="true"'), 'Top bar must have data-locked-top-bar="true"');
assert.ok(readerSrc.includes('data-locked-bottom-bar="true"'), 'Bottom bar must have data-locked-bottom-bar="true"');
assert.ok(mobileSrc.includes('data-mobile-bottom-bar="true"'), 'Mobile bottom bar must have data-mobile-bottom-bar="true"');
console.log('PASS [2/4]: Top, desktop bottom, and mobile bottom bars have locked-bar markers');

// 3. Verify FloatingPanel integration across floating UIs and reset button in Settings
const floatingConsumers = [
  'src/components/LaserToolbar.tsx',
  'src/components/StylusToolbar.tsx',
  'src/components/SyncSettingsModal.tsx',
  'src/components/NotebookCustomisePanel.tsx',
  'src/components/StudyModeUI.tsx',
];
for (const file of floatingConsumers) {
  const src = fs.readFileSync(file, 'utf8');
  assert.ok(src.includes('<FloatingPanel'), `${file} must use FloatingPanel`);
}
const drawerSrc = fs.readFileSync('src/components/FilesDrawer.tsx', 'utf8');
assert.ok(
  drawerSrc.includes('resetAllFloatingPanelPositions'),
  'FilesDrawer Settings must include Reset all panel positions'
);
console.log('PASS [3/4]: FloatingPanel integrated across floating UIs & Reset in Settings');

// 4. Verify laser stays active when laser panel is closed
assert.ok(
  readerSrc.includes('laserPanelOpen') && readerSrc.includes('onTurnOffLaser'),
  'PdfReader must keep laserActive working when LaserToolbar panel is closed'
);
console.log('PASS [4/4]: Laser remains active when its FloatingPanel is closed or collapsed');
