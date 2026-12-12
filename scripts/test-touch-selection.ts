import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {computeSelectionPopupPosition} from '../src/engines/textSelectionGeometry';
import {
  HOLD_CANCEL_MOVE_PX,
  HOLD_TO_HIGHLIGHT_MS,
  buildCustomSelectionFromIndices,
  classifySelectionInput,
  computeCustomTextSelection,
  computeProportionalWordRect,
  detectPlatform,
  findHitBoxIndex,
  resolveSelectionUiPolicy,
  shouldUseTouchHoldHighlight,
  splitTextIntoWordSlices,
  updateCustomSelectionHandle,
  type CustomSelectableBox,
} from '../src/engines/touchSelectionEngine';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from '../src/utils/storage';

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// 1. Platform & pointer detection
check('1. Detects iOS Safari (iPhone + iPadOS MacIntel), Android Chrome, and Desktop', () => {
  assert.equal(
    detectPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      5,
      'iPhone'
    ),
    'ios'
  );
  assert.equal(
    detectPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
      5,
      'MacIntel'
    ),
    'ios',
    'iPadOS reports MacIntel with maxTouchPoints > 1'
  );
  assert.equal(
    detectPlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      5,
      'Linux armv8l'
    ),
    'android'
  );
  assert.equal(
    detectPlatform(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      0,
      'Linux x86_64'
    ),
    'desktop'
  );
});

check('2. Classifies touch vs stylus (pen) vs mouse accurately on coarse & fine displays', () => {
  assert.equal(classifySelectionInput('touch', true), 'touch');
  assert.equal(classifySelectionInput('pen', true), 'pen', 'Stylus on coarse tablet MUST stay pen');
  assert.equal(classifySelectionInput('pen', false), 'pen');
  assert.equal(classifySelectionInput('mouse', true), 'mouse');
  assert.equal(classifySelectionInput('mouse', false), 'mouse');
  assert.equal(classifySelectionInput(null, true), 'touch');
  assert.equal(classifySelectionInput(null, false), 'mouse');
});

// 2. Policy matrix across Auto / App / Browser & Touch / Stylus / Desktop
check('3. Auto mode on Android Chrome & iOS Safari touch places popup BELOW with safe gap and dedupes actions', () => {
  for (const platform of ['android', 'ios'] as const) {
    const policy = resolveSelectionUiPolicy({
      selectionMode: 'auto',
      inputKind: 'touch',
      platform,
      isCoarse: true,
    });
    assert.equal(policy.showAppPopup, true);
    assert.equal(policy.useCustomHandles, false);
    assert.equal(policy.suppressNativeCallout, true);
    assert.equal(policy.nativeMenuLikely, true);
    assert.equal(policy.preferredPlacement, 'below');
    assert.ok(policy.safeGapPx >= 24, `Expected >=24px gap for teardrop handles, got ${policy.safeGapPx}`);
    assert.ok(policy.nativeTopReservePx >= 50, 'Must reserve top space for native bar');
    assert.equal(policy.useTouchLayout, true);
    assert.equal(policy.dedupeNativeActions, true);
  }
});

check('4. Stylus (pen) NEVER triggers finger-touch layout or touch-below offset (even on iPad/Android tablet)', () => {
  for (const platform of ['ios', 'android', 'desktop'] as const) {
    const policy = resolveSelectionUiPolicy({
      selectionMode: 'auto',
      inputKind: 'pen',
      platform,
      isCoarse: platform !== 'desktop',
    });
    assert.equal(policy.showAppPopup, true);
    assert.equal(policy.useTouchLayout, false, `Stylus on ${platform} must NOT use finger-touch layout`);
    assert.equal(policy.nativeMenuLikely, false);
    assert.equal(policy.preferredPlacement, 'above');
    assert.equal(policy.safeGapPx, 10);
  }
});

check('5. Desktop mouse places cleanly ABOVE in compact precision layout', () => {
  const policy = resolveSelectionUiPolicy({
    selectionMode: 'auto',
    inputKind: 'mouse',
    platform: 'desktop',
    isCoarse: false,
  });
  assert.equal(policy.showAppPopup, true);
  assert.equal(policy.useTouchLayout, false);
  assert.equal(policy.nativeMenuLikely, false);
  assert.equal(policy.preferredPlacement, 'above');
  assert.equal(policy.dedupeNativeActions, false);
});

check('6. App menu only mode uses custom handles, suppresses native callout, and never overlaps native bar', () => {
  const touchApp = resolveSelectionUiPolicy({
    selectionMode: 'app',
    inputKind: 'touch',
    platform: 'android',
    isCoarse: true,
  });
  assert.equal(touchApp.showAppPopup, true);
  assert.equal(touchApp.useCustomHandles, true);
  assert.equal(touchApp.suppressNativeCallout, true);
  assert.equal(touchApp.nativeMenuLikely, false);
  assert.equal(touchApp.preferredPlacement, 'above');
  assert.equal(touchApp.useTouchLayout, true);

  const penApp = resolveSelectionUiPolicy({
    selectionMode: 'app',
    inputKind: 'pen',
    platform: 'ios',
    isCoarse: true,
  });
  assert.equal(penApp.useCustomHandles, true);
  assert.equal(penApp.useTouchLayout, false, 'Stylus in app mode must still avoid touch layout');
});

check('7. Browser menu only mode hides app popup and disables callout suppression', () => {
  const policy = resolveSelectionUiPolicy({
    selectionMode: 'browser',
    inputKind: 'touch',
    platform: 'ios',
    isCoarse: true,
  });
  assert.equal(policy.showAppPopup, false);
  assert.equal(policy.useCustomHandles, false);
  assert.equal(policy.suppressNativeCallout, false);
});

// 3. Opposite-side positioning & scroll / handle-drag non-overlap verification
check('8. Opposite-side positioning places BELOW selection on touch and repositions on scroll & handle drag without overlapping native menu', () => {
  const touchPolicy = resolveSelectionUiPolicy({
    selectionMode: 'auto',
    inputKind: 'touch',
    platform: 'android',
    isCoarse: true,
  });

  // Initial selection in mid-page
  const initialPos = computeSelectionPopupPosition({
    anchorCenterX: 200,
    selectionTopY: 220,
    selectionBottomY: 242,
    popupWidth: 224,
    popupHeight: 44,
    pageWidth: 420,
    pageHeight: 900,
    visibleBounds: {left: 0, top: 80, right: 420, bottom: 720},
    gap: touchPolicy.safeGapPx,
    margin: 8,
    preferredPlacement: touchPolicy.preferredPlacement,
    nativeTopReservePx: touchPolicy.nativeTopReservePx,
  });
  assert.equal(initialPos.placement, 'below');
  assert.ok(
    initialPos.top >= 242 + touchPolicy.safeGapPx,
    `Popup must sit cleanly below selection + safeGap (${initialPos.top} >= ${242 + touchPolicy.safeGapPx})`
  );

  // User drags bottom handle down to expand selection to y=340
  const expandedPos = computeSelectionPopupPosition({
    anchorCenterX: 200,
    selectionTopY: 220,
    selectionBottomY: 340,
    popupWidth: 224,
    popupHeight: 44,
    pageWidth: 420,
    pageHeight: 900,
    visibleBounds: {left: 0, top: 80, right: 420, bottom: 720},
    gap: touchPolicy.safeGapPx,
    margin: 8,
    preferredPlacement: touchPolicy.preferredPlacement,
    nativeTopReservePx: touchPolicy.nativeTopReservePx,
  });
  assert.equal(expandedPos.placement, 'below');
  assert.ok(expandedPos.top > initialPos.top, 'Popup must shift down when end handle is dragged lower');
  assert.ok(expandedPos.top >= 340 + touchPolicy.safeGapPx);

  // User scrolls so selection is near bottom of viewport -> must flip ABOVE with full nativeTopReservePx clearance
  const nearBottomPos = computeSelectionPopupPosition({
    anchorCenterX: 200,
    selectionTopY: 660,
    selectionBottomY: 690,
    popupWidth: 224,
    popupHeight: 44,
    pageWidth: 420,
    pageHeight: 900,
    visibleBounds: {left: 0, top: 200, right: 420, bottom: 720},
    gap: touchPolicy.safeGapPx,
    margin: 8,
    preferredPlacement: touchPolicy.preferredPlacement,
    nativeTopReservePx: touchPolicy.nativeTopReservePx,
  });
  assert.equal(nearBottomPos.placement, 'above');
  const nativeMenuTop = 660 - touchPolicy.nativeTopReservePx;
  assert.ok(
    nearBottomPos.top + 44 <= nativeMenuTop,
    `Fallback above must STILL stay clear of native menu zone (${nearBottomPos.top + 44} <= ${nativeMenuTop})`
  );
});

// 4. Custom App Selection & Draggable Handle Geometry
check('9. Custom App Selection builds accurate line rects and updates cleanly when dragging start/end handles (including crossover)', () => {
  const boxes: CustomSelectableBox[] = [
    {index: 0, text: 'FolioForge', left: 40, top: 100, right: 120, bottom: 118},
    {index: 1, text: 'works', left: 126, top: 100, right: 170, bottom: 118},
    {index: 2, text: 'offline', left: 176, top: 100, right: 225, bottom: 118},
    {index: 3, text: 'on', left: 40, top: 126, right: 60, bottom: 144},
    {index: 4, text: 'tablets', left: 66, top: 126, right: 122, bottom: 144},
  ];

  const sel = computeCustomTextSelection(boxes, 45, 108, 190, 108, 600, 800);
  assert.ok(sel);
  assert.equal(sel.text, 'FolioForge works offline');
  assert.equal(sel.lineRects.length, 1);
  assert.equal(sel.startHandle.x, 40);
  assert.equal(sel.endHandle.x, 225);

  // Drag end handle onto second line
  const expanded = updateCustomSelectionHandle(
    boxes,
    sel.startIdx,
    sel.endIdx,
    'end',
    95,
    134,
    600,
    800
  );
  assert.ok(expanded);
  assert.equal(expanded.text, 'FolioForge works offline\non tablets');
  assert.equal(expanded.lineRects.length, 2);

  // Drag start handle past end handle (crossover)
  const crossed = updateCustomSelectionHandle(
    boxes,
    expanded.startIdx,
    expanded.endIdx,
    'start',
    185,
    108,
    600,
    800
  );
  assert.ok(crossed);
  assert.equal(crossed.text, 'offline\non tablets');
});

// 5. Preferences persistence & sanitization
check('10. Selection mode preference defaults to auto, persists cleanly, and sanitizes invalid values', () => {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };

  assert.equal(DEFAULT_PREFERENCES.selectionMode, 'auto');
  assert.equal(loadPreferences().selectionMode, 'auto');

  savePreferences({...DEFAULT_PREFERENCES, selectionMode: 'app'});
  assert.equal(loadPreferences().selectionMode, 'app');

  savePreferences({...DEFAULT_PREFERENCES, selectionMode: 'browser'});
  assert.equal(loadPreferences().selectionMode, 'browser');

  store.set(
    'folioforge_prefs_v1',
    JSON.stringify({...DEFAULT_PREFERENCES, selectionMode: 'bogus'})
  );
  assert.equal(loadPreferences().selectionMode, 'auto');
});

// 6. CSS suppression, deduplication, and offline ₹0 invariants
check('11. CSS & components enforce native callout suppression, action deduplication, and zero external URLs', () => {
  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  assert.ok(css.includes('-webkit-touch-callout: none;'));
  assert.ok(css.includes('.ff-text-layer[data-selection-mode="app"]'));
  assert.ok(css.includes('.ff-text-layer[data-selection-mode="browser"]'));
  assert.ok(css.includes('.ff-nb-text-surface[data-selection-mode="app"]'));
  assert.ok(css.includes('.ff-nb-text-surface[data-selection-mode="browser"]'));

  const popupSrc = fs.readFileSync(
    path.resolve('src/components/TextSelectionPopup.tsx'),
    'utf8'
  );
  assert.ok(popupSrc.includes('aria-label="Copy"'), 'Copy icon must exist');
  assert.ok(!popupSrc.includes('Web search'), 'Must not duplicate native Web search');
  assert.ok(!popupSrc.includes('Share'), 'Must not duplicate native Share');
  assert.ok(
    popupSrc.includes('policy.useTouchLayout'),
    'Popup layout must be driven by policy.useTouchLayout (never window.innerWidth)'
  );
  assert.ok(
    !popupSrc.includes('window.innerWidth < 640'),
    'Must not use viewport width heuristic that breaks stylus on phones/tablets'
  );

  for (const rel of [
    'src/engines/touchSelectionEngine.ts',
    'src/components/CustomSelectionOverlay.tsx',
    'src/components/TextSelectionPopup.tsx',
  ]) {
    const content = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.ok(!/https?:\/\//.test(content), `${rel} must remain 100% offline with zero remote URLs`);
  }
});

// 7. Mobile & Tablet Hold-to-Highlight (ONLY when Highlighter/markup tool is selected first)
check('12. Hold-to-highlight activates ONLY on touch when Highlighter/Underline/Strike is selected first', () => {
  assert.ok(HOLD_TO_HIGHLIGHT_MS >= 250 && HOLD_TO_HIGHLIGHT_MS <= 500);
  assert.ok(HOLD_CANCEL_MOVE_PX >= 6 && HOLD_CANCEL_MOVE_PX <= 16);

  // Allowed: finger touch + text markup tool
  assert.equal(
    shouldUseTouchHoldHighlight({activeTool: 'highlight', pointerType: 'touch'}),
    true
  );
  assert.equal(
    shouldUseTouchHoldHighlight({activeTool: 'underline', pointerType: 'touch'}),
    true
  );
  assert.equal(
    shouldUseTouchHoldHighlight({activeTool: 'strikethrough', pointerType: 'touch'}),
    true
  );

  // Forbidden: Select tool, drawing tools, mouse, stylus, or active stylus ink mode
  assert.equal(
    shouldUseTouchHoldHighlight({activeTool: 'select', pointerType: 'touch'}),
    false,
    'Select tool MUST NOT auto-highlight on hold'
  );
  assert.equal(
    shouldUseTouchHoldHighlight({activeTool: 'note', pointerType: 'touch'}),
    false
  );
  assert.equal(
    shouldUseTouchHoldHighlight({activeTool: 'highlight', pointerType: 'mouse'}),
    false
  );
  assert.equal(
    shouldUseTouchHoldHighlight({activeTool: 'highlight', pointerType: 'pen'}),
    false
  );
  assert.equal(
    shouldUseTouchHoldHighlight({
      activeTool: 'highlight',
      pointerType: 'touch',
      stylusActive: true,
    }),
    false
  );
});

check('13. findHitBoxIndex hits text directly and ignores blank margins; hold-to-highlight wired in PDF & Notebook with zero popups', () => {
  const boxes: CustomSelectableBox[] = [
    {index: 0, text: 'Quantum', left: 80, top: 120, right: 150, bottom: 138},
    {index: 1, text: 'mechanics', left: 156, top: 120, right: 240, bottom: 138},
  ];
  assert.equal(findHitBoxIndex(boxes, 100, 128, 18), 0);
  assert.equal(findHitBoxIndex(boxes, 175, 130, 18), 1);
  // Touching near edge within 18px still hits cleanly
  assert.equal(findHitBoxIndex(boxes, 70, 128, 18), 0);
  // Touching blank page margin far from text returns -1 (never highlights distant text)
  assert.equal(findHitBoxIndex(boxes, 12, 420, 18), -1);

  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  assert.ok(css.includes('@media (pointer: coarse)'));
  assert.ok(css.includes('.ff-text-layer[data-markup-tool]'));
  assert.ok(css.includes('.ff-nb-text-surface[data-markup-tool]'));

  const pdfCanvasSrc = fs.readFileSync(
    path.resolve('src/components/PdfPageCanvas.tsx'),
    'utf8'
  );
  const nbPageSrc = fs.readFileSync(
    path.resolve('src/components/NotebookReflowPage.tsx'),
    'utf8'
  );
  for (const [name, src] of [
    ['PdfPageCanvas.tsx', pdfCanvasSrc],
    ['NotebookReflowPage.tsx', nbPageSrc],
  ]) {
    assert.ok(
      src.includes('shouldUseTouchHoldHighlight'),
      `${name} must guard touch hold-to-highlight via shouldUseTouchHoldHighlight`
    );
    assert.ok(
      src.includes('HOLD_TO_HIGHLIGHT_MS'),
      `${name} must use HOLD_TO_HIGHLIGHT_MS timer`
    );
    assert.ok(
      src.includes('data-markup-tool={isTextMarkupTool ? activeTool : undefined}'),
      `${name} must expose data-markup-tool for coarse-pointer native callout suppression`
    );
    assert.ok(
      !src.toLowerCase().includes('done highlighting'),
      `${name} must NOT show any "done highlighting" popup/toast`
    );
  }
});

check('14. Anti-blink & anti-continuous-refresh guards active across PWA config, SW bootstrap, and PDF canvas', () => {
  const viteCfg = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  assert.ok(
    viteCfg.includes("registerType: 'prompt'"),
    'VitePWA must use registerType: prompt so SW updates never force mid-session reloads'
  );
  assert.ok(
    /devOptions:\s*\{\s*enabled:\s*false/.test(viteCfg),
    'VitePWA devOptions.enabled must be false so dev preview never loops/refreshes'
  );

  const mainTsx = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
  assert.ok(
    mainTsx.includes('import.meta.env.PROD'),
    'src/main.tsx must only register Service Worker in production builds'
  );
  assert.ok(
    mainTsx.includes('unregister'),
    'src/main.tsx must clean up any stale dev service workers'
  );

  const pdfCanvasSrc = fs.readFileSync(
    path.resolve('src/components/PdfPageCanvas.tsx'),
    'utf8'
  );
  assert.ok(
    !pdfCanvasSrc.includes('animate-pulse'),
    'PdfPageCanvas loading placeholder must be calm/static with zero blinking pulse'
  );
  assert.ok(
    pdfCanvasSrc.includes('lastRenderedKeyRef'),
    'PdfPageCanvas must deduplicate redundant canvas renders'
  );
});

check('15. Word-level extraction splits multi-word PDF line spans so holding one word highlights ONLY that word (never the whole line)', () => {
  const lineText = 'The mitochondria is the powerhouse of the cell.';
  const slices = splitTextIntoWordSlices(lineText);
  assert.equal(slices.length, 8);
  assert.equal(slices[1].text, 'mitochondria');

  const spanRect = {left: 40, top: 200, right: 440, bottom: 218};
  const boxes: CustomSelectableBox[] = slices.map((s, idx) => {
    const r = computeProportionalWordRect(spanRect, lineText.length, s.start, s.end);
    return {
      index: idx,
      text: s.text,
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
    };
  });

  // Pressing on the 2nd word ("mitochondria") hits ONLY index 1
  const mitoBox = boxes[1];
  const hitIdx = findHitBoxIndex(
    boxes,
    (mitoBox.left + mitoBox.right) / 2,
    (mitoBox.top + mitoBox.bottom) / 2,
    18
  );
  assert.equal(hitIdx, 1);

  const singleWordSel = buildCustomSelectionFromIndices(boxes, hitIdx, hitIdx, 600, 800);
  assert.ok(singleWordSel);
  assert.equal(singleWordSel.text, 'mitochondria', 'Holding one word must highlight ONLY that single word');
  assert.equal(singleWordSel.lineRects.length, 1);
  assert.ok(
    singleWordSel.lineRects[0].w < 0.3,
    `Single-word rect width must be tight, not full line width (got ${singleWordSel.lineRects[0].w})`
  );

  // Verify both PDF and Notebook layers wire extractWordBoxesFromContainer & single-word lock
  for (const rel of [
    'src/components/PdfPageCanvas.tsx',
    'src/components/NotebookReflowPage.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.ok(
      src.includes('extractWordBoxesFromContainer'),
      `${rel} must extract individual word boxes (not whole line spans)`
    );
    assert.ok(
      src.includes('hasDraggedAfterLock'),
      `${rel} must lock single-word selection unless the finger intentionally drags across words`
    );
    assert.ok(
      src.includes('data-laser-active="true"'),
      `${rel} must ignore selection/markup gestures while Laser Pointer is active`
    );
  }
});

console.log(`\nALL ${passed}/${passed} TOUCH SELECTION TESTS PASSED.`);
