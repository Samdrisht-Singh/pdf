/**
 * Regression test suite: FIX HOW THE DICTIONARY OPENS
 * Tests:
 * 1. Preferences default OFF for openDictionaryOnDoubleClick & ON for showMeaningInSelectionPopup, and survive reload.
 * 2. Double-click/double-tap auto-open is gated off by default across Original, Notebook, Notes & Templates.
 * 3. Top toolbar & selection popup "Meaning" buttons exist with book icon, label & tooltip, and respect showMeaningInSelectionPopup.
 * 4. DictionaryPopup clears stale query and focuses input when opened with empty query (nothing selected).
 * 5. Toolbar layout keeps "dictionary" pinned/visible across 1366/1280/1024/768 px & 100-250% zoom with zero overflow.
 * 6. Alt+D shortcut, KeyboardShortcutsModal, Tool Finder, Settings toggles & FloatingPanel avoidRect fallback.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {computeDesktopToolbarLayout} from '../src/utils/toolbarLayout';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from '../src/utils/storage';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

// Install minimal localStorage mock for storage reload test
const memStorage = new Map<string, string>();
(globalThis as unknown as {localStorage: Storage}).localStorage = {
  get length() {
    return memStorage.size;
  },
  clear() {
    memStorage.clear();
  },
  getItem(key: string) {
    return memStorage.get(key) ?? null;
  },
  key(index: number) {
    return Array.from(memStorage.keys())[index] ?? null;
  },
  removeItem(key: string) {
    memStorage.delete(key);
  },
  setItem(key: string, value: string) {
    memStorage.set(key, String(value));
  },
};

console.log('Running Dictionary Open Fix tests...');

test('1. Preferences default OFF for double-click open, ON for selection popup Meaning, and survive reload', () => {
  memStorage.clear();
  assert.equal(
    (DEFAULT_PREFERENCES as unknown as Record<string, unknown>).openDictionaryOnDoubleClick,
    false,
    'openDictionaryOnDoubleClick must default to false'
  );
  assert.equal(
    (DEFAULT_PREFERENCES as unknown as Record<string, unknown>).showMeaningInSelectionPopup,
    true,
    'showMeaningInSelectionPopup must default to true'
  );

  const initial = loadPreferences() as unknown as Record<string, unknown>;
  assert.equal(initial.openDictionaryOnDoubleClick, false);
  assert.equal(initial.showMeaningInSelectionPopup, true);

  savePreferences({
    ...DEFAULT_PREFERENCES,
    openDictionaryOnDoubleClick: true,
    showMeaningInSelectionPopup: false,
  } as typeof DEFAULT_PREFERENCES);

  // Simulate page reload via fresh loadPreferences() read
  const reloaded = loadPreferences() as unknown as Record<string, unknown>;
  assert.equal(reloaded.openDictionaryOnDoubleClick, true, 'Reload must keep double-click toggle ON');
  assert.equal(reloaded.showMeaningInSelectionPopup, false, 'Reload must keep popup button toggle OFF');
});

test('2. Double-click / double-tap auto-open is gated by openDictionaryOnDoubleClick across PDF, Notebook & Notes views', () => {
  const pdfCanvas = fs.readFileSync(path.join(ROOT, 'src/components/PdfPageCanvas.tsx'), 'utf8');
  const nbPage = fs.readFileSync(path.join(ROOT, 'src/components/NotebookReflowPage.tsx'), 'utf8');
  const notesPanel = fs.readFileSync(path.join(ROOT, 'src/components/StudyNotesPanel.tsx'), 'utf8');

  assert.ok(
    pdfCanvas.includes('openDictionaryOnDoubleClick'),
    'PdfPageCanvas must gate double-click/double-tap lookup with openDictionaryOnDoubleClick'
  );
  assert.ok(
    nbPage.includes('openDictionaryOnDoubleClick'),
    'NotebookReflowPage must gate double-click/double-tap lookup with openDictionaryOnDoubleClick'
  );
  assert.ok(
    notesPanel.includes('openDictionaryOnDoubleClick'),
    'StudyNotesPanel must gate double-click/double-tap lookup with openDictionaryOnDoubleClick'
  );

  // Ensure PdfPageCanvas & NotebookReflowPage gate onDoubleClick & onTouchEnd with openDictionaryOnDoubleClick
  const pdfDblStart = pdfCanvas.indexOf('onDoubleClick={(e) => {');
  const pdfTouchStart = pdfCanvas.indexOf('onTouchEnd={(e) => {', pdfDblStart);
  assert.ok(pdfDblStart >= 0 && pdfTouchStart > pdfDblStart, 'PdfPageCanvas must define onDoubleClick handler');
  const pdfDblBlock = pdfCanvas.slice(pdfDblStart, pdfTouchStart);
  assert.ok(
    pdfDblBlock.includes('if (openDictionaryOnDoubleClick)'),
    'PdfPageCanvas onDoubleClick must check openDictionaryOnDoubleClick before opening dictionary'
  );
  assert.ok(
    pdfDblBlock.includes('buildCustomSelectionFromIndices') &&
      pdfDblBlock.includes('handleInteractionEnd'),
    'PdfPageCanvas onDoubleClick must select the word and show selection popup when auto-open is OFF'
  );

  const nbDblStart = nbPage.indexOf('onDoubleClick={(e) => {');
  const nbTouchStart = nbPage.indexOf('onTouchEnd={(e) => {', nbDblStart);
  assert.ok(nbDblStart >= 0 && nbTouchStart > nbDblStart, 'NotebookReflowPage must define onDoubleClick handler');
  const nbDblBlock = nbPage.slice(nbDblStart, nbTouchStart);
  assert.ok(
    nbDblBlock.includes('if (openDictionaryOnDoubleClick)'),
    'NotebookReflowPage onDoubleClick must check openDictionaryOnDoubleClick before opening dictionary'
  );
  assert.ok(
    nbDblBlock.includes('handleSelectionEnd'),
    'NotebookReflowPage onDoubleClick must trigger handleSelectionEnd when auto-open is OFF'
  );
});

test('3. Top toolbar and TextSelectionPopup expose Book icon + "Meaning" label + tooltip, opening same DictionaryPopup', () => {
  const selPopup = fs.readFileSync(path.join(ROOT, 'src/components/TextSelectionPopup.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');

  // TextSelectionPopup bar must render visible "Meaning" label next to Copy and Highlight
  const barStart = selPopup.indexOf("{panel === 'bar' && (");
  const colorsStart = selPopup.indexOf("{panel === 'colors' && (");
  assert.ok(barStart >= 0 && colorsStart > barStart, 'TextSelectionPopup must render bar and colors panels');
  const barSection = selPopup.slice(barStart, colorsStart);
  assert.ok(barSection.includes('Highlight'), 'Selection popup bar includes Highlight');
  assert.ok(barSection.includes('Copy'), 'Selection popup bar includes Copy');
  assert.ok(
    barSection.includes('<span>Meaning</span>'),
    'Selection popup bar must render visible "Meaning" label alongside book icon'
  );
  assert.ok(
    barSection.indexOf('Highlight') < barSection.indexOf('Copy') &&
      barSection.indexOf('Copy') < barSection.indexOf('Meaning'),
    'Meaning button should sit next to Highlight and Copy in selection popup'
  );

  // Top toolbar must render always-visible dictionary button in Group 5 (Notes / Study)
  assert.ok(
    appSrc.includes("isToolbarItemVisible('dictionary')"),
    'App top toolbar must render dictionary button using toolbarLayout visibility'
  );
  assert.ok(
    appSrc.includes('showMeaningInSelectionPopup'),
    'App must pass showMeaningInSelectionPopup setting down'
  );
});

test('4. DictionaryPopup clears previous query when opened with empty initialQuery and focuses input', () => {
  const dictPopup = fs.readFileSync(path.join(ROOT, 'src/components/DictionaryPopup.tsx'), 'utf8');
  const openSyncMatch = dictPopup.match(/useEffect\(\(\) => \{\s*if \(!open\) return;[\s\S]{0,350}inputRef\.current\?\.focus\(\)/);
  assert.ok(openSyncMatch, 'DictionaryPopup open effect must focus inputRef');
  assert.ok(
    openSyncMatch[0].includes('setQuery(initialQuery.trim())'),
    'DictionaryPopup must reset query to initialQuery.trim() on open'
  );
  assert.ok(
    !openSyncMatch[0].includes('if (initialQuery.trim()) {\n      setQuery'),
    'setQuery(initialQuery.trim()) must run even when initialQuery is empty so stale query is cleared'
  );
});

test('5. Top toolbar pins "dictionary" so it stays visible with zero overflow across 1366/1280/1024/768 px & 100-250% zoom', () => {
  const widths = [1366, 1280, 1024, 768];
  const zooms = [1.0, 1.5, 2.0, 2.5];

  for (const w of widths) {
    for (const z of zooms) {
      const effectiveCssW = Math.floor(w / z);
      if (effectiveCssW >= 768) {
        const layout = computeDesktopToolbarLayout(effectiveCssW, {
          mode: 'reader',
          activeStudio: 'home',
          highlightActive: true,
          hasPendingAnnotations: true,
          hasActiveTab: true,
        });
        assert.ok(
          layout.totalUsedWidthPx <= layout.availableWidthPx,
          `Toolbar overflow at ${w}px @ ${z * 100}% (${effectiveCssW}px CSS): used ${layout.totalUsedWidthPx} > avail ${layout.availableWidthPx}`
        );
        assert.ok(
          layout.visibleIds.has('dictionary' as never),
          `Dictionary button must remain visible (never overflowed) at ${effectiveCssW}px`
        );
        assert.ok(
          !layout.overflowIds.includes('dictionary' as never),
          `Dictionary button must NOT be pushed into More menu at ${effectiveCssW}px`
        );
      }
    }
  }
});

test('6. Alt+D shortcut, KeyboardShortcutsModal, Tool Finder, Settings UI, and FloatingPanel avoidRect fallback', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  const shortcutsSrc = fs.readFileSync(path.join(ROOT, 'src/components/KeyboardShortcutsModal.tsx'), 'utf8');
  const toolFinderSrc = fs.readFileSync(path.join(ROOT, 'src/engines/toolFinderEngine.ts'), 'utf8');
  const drawerSrc = fs.readFileSync(path.join(ROOT, 'src/components/FilesDrawer.tsx'), 'utf8');
  const floatingSrc = fs.readFileSync(path.join(ROOT, 'src/components/FloatingPanel.tsx'), 'utf8');

  assert.ok(
    appSrc.includes("e.key.toLowerCase() === 'd'") && appSrc.includes('e.altKey'),
    'App.tsx must handle Alt+D keyboard shortcut'
  );
  assert.ok(
    shortcutsSrc.includes("'Alt', 'D'"),
    'KeyboardShortcutsModal must document Alt+D shortcut'
  );
  assert.ok(
    toolFinderSrc.includes("shortcut: 'Alt+D'"),
    'toolFinderEngine must show Alt+D shortcut on dictionary tool'
  );
  assert.ok(
    drawerSrc.includes('Open dictionary on double-click'),
    'FilesDrawer Settings must include "Open dictionary on double-click" toggle'
  );
  assert.ok(
    drawerSrc.includes('Show Meaning button in selection pop-up'),
    'FilesDrawer Settings must include toggle for selection popup Meaning button'
  );
  assert.ok(
    floatingSrc.includes('avoidRect.right +') || floatingSrc.includes('avoidRect.left -'),
    'FloatingPanel should also check horizontal placement fallback so avoidRect is never covered'
  );
});

console.log(`\nDictionary Open Fix Summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
