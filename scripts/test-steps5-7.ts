import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  MARKER_PRESETS,
  PRIMARY_MARKER_PRESETS,
} from '../src/engines/textSelectionGeometry';
import {
  DEFAULT_HIGHLIGHTER_SETTINGS,
  addCustomHighlighterSwatch,
  removeCustomHighlighterSwatch,
  recordRecentHighlighterHex,
  resolveHighlighterMeaning,
  intensityToOpacity,
  normalizeHexColor,
} from '../src/engines/highlighterPaletteEngine';
import {
  BOOKMARK_RIBBON_COLORS,
  BOOKMARK_CATEGORIES,
  reconcileBookmarkItems,
  extractBookmarkPageNumbers,
  upsertNotebookBookmark,
  removeNotebookBookmark,
  filterAndSortBookmarks,
  exportBookmarksToMarkdown,
} from '../src/engines/notebookBookmarksEngine';
import {
  cleanTextForReadAloud,
  computeEffectiveSpeechPitch,
  splitTextIntoSentences,
  detectTextLanguage,
  pickBestVoice,
  formatReadAloudRemaining,
  READ_ALOUD_SPEED_PRESETS,
  type LocalVoiceOption,
} from '../src/engines/readAloudEngine';
import {collectWorkingCopyChanges} from '../src/engines/changesEngine';
import {searchTools} from '../src/engines/toolFinderEngine';

function readProjectFile(rel: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
}

// =========================================================================
// STEP 5: MORE HIGHLIGHTER COLOURS
// =========================================================================
function testStep5HighlighterColours() {
  // 1. 12 curated presets, first 4 strictly backwards compatible
  assert.equal(MARKER_PRESETS.length, 12, 'Expected 12 curated highlighter presets');
  assert.equal(PRIMARY_MARKER_PRESETS.length, 4, 'Expected 4 primary inline presets');
  assert.deepEqual(
    MARKER_PRESETS.slice(0, 4).map((p) => p.id),
    ['yellow', 'green', 'pink', 'blue'],
    'First 4 presets must remain yellow/green/pink/blue for backwards compatibility'
  );
  for (const preset of MARKER_PRESETS) {
    assert.ok(preset.hex.startsWith('#') && preset.hex.length === 7, `Valid hex for ${preset.id}`);
    assert.ok(preset.meaning && preset.meaning.length > 0, `Meaning tag present for ${preset.id}`);
  }

  // 2. Custom swatch creation, deduping, meaning resolution, deletion, recents
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  let settings = {...DEFAULT_HIGHLIGHTER_SETTINGS};
  settings = addCustomHighlighterSwatch(settings, '#ff66aa', 'Neon Berry', 'Super Important');
  assert.equal(settings.customSwatches.length, 1);
  assert.equal(settings.customSwatches[0].hex, '#FF66AA');
  assert.equal(settings.recentHexes[0], '#FF66AA');

  const resolvedCustom = resolveHighlighterMeaning('#ff66aa', settings);
  assert.equal(resolvedCustom.label, 'Neon Berry');
  assert.equal(resolvedCustom.meaning, 'Super Important');

  // Preset meaning override
  const resolvedPreset = resolveHighlighterMeaning(MARKER_PRESETS[0].hex, {
    ...settings,
    customMeanings: {yellow: 'Main Concept'},
  });
  assert.equal(resolvedPreset.meaning, 'Main Concept');

  // Recent hex ordering
  settings = recordRecentHighlighterHex(settings, '#6EE7B7');
  assert.equal(settings.recentHexes[0], '#6EE7B7');
  assert.equal(settings.recentHexes[1], '#FF66AA');

  // Removal
  const swatchId = settings.customSwatches[0].id;
  settings = removeCustomHighlighterSwatch(settings, swatchId);
  assert.equal(settings.customSwatches.length, 0);

  // 3. Soft / Normal / Vivid intensity opacities strictly ascending
  const soft = intensityToOpacity('soft');
  const normal = intensityToOpacity('normal');
  const vivid = intensityToOpacity('vivid');
  assert.ok(soft < normal && normal < vivid, 'Opacity must scale soft < normal < vivid');

  // 4. Wiring checks across UI layers
  const appSrc = readProjectFile('src/App.tsx');
  assert.ok(appSrc.includes('HighlighterPalettePopover'), 'App wires HighlighterPalettePopover');
  assert.ok(
    appSrc.includes('HighlighterDotBar') || appSrc.includes('PRIMARY_MARKER_PRESETS'),
    'Desktop toolbar stays compact via HighlighterDotBar'
  );
  const pdfCanvasSrc = readProjectFile('src/components/PdfPageCanvas.tsx');
  assert.ok(pdfCanvasSrc.includes('highlightOpacity'), 'PdfPageCanvas accepts & applies highlightOpacity');
  const popupSrc = readProjectFile('src/components/TextSelectionPopup.tsx');
  assert.ok(popupSrc.includes('MARKER_PRESETS'), 'TextSelectionPopup exposes expanded palette');
  const annotSrc = readProjectFile('src/components/AnnotationLayer.tsx');
  assert.ok(annotSrc.includes('type="color"'), 'AnnotationLayer supports custom colour recolouring');
  const wcBarSrc = readProjectFile('src/components/WorkingCopyBar.tsx');
  assert.ok(
    wcBarSrc.includes('relative z-10') && !wcBarSrc.includes('z-20'),
    'WorkingCopyBar stays at z-10 below top toolbar dropdowns'
  );
  const hlPopSrc = readProjectFile('src/components/HighlighterPalettePopover.tsx');
  assert.ok(
    hlPopSrc.includes('createPortal') && hlPopSrc.includes('z-[95]'),
    'HighlighterPalettePopover renders via high-z portal above WorkingCopyBar'
  );

  console.log('✓ Step 5 (More Highlighter Colours): PASS');
}

// =========================================================================
// STEP 6: NOTEBOOK-STYLE BOOKMARKS
// =========================================================================
function testStep6NotebookBookmarks() {
  assert.equal(BOOKMARK_RIBBON_COLORS.length, 8, 'Expected 8 ribbon colours');
  assert.equal(BOOKMARK_CATEGORIES.length, 7, 'Expected 7 bookmark categories');

  // 1. Reconcile legacy page numbers into rich NotebookBookmark[]
  let items = reconcileBookmarkItems([5, 2, 5]);
  assert.deepEqual(extractBookmarkPageNumbers(items), [2, 5]);
  assert.equal(items[0].title, 'Page 2');

  // 2. Upsert updates existing bookmark without duplicating page
  items = upsertNotebookBookmark(items, {
    pageNumber: 2,
    title: 'Organic Chemistry Formulas',
    color: '#16A34A',
    category: 'formula',
    note: 'Revise aldehydes & ketones before mock test',
    starred: true,
  });
  assert.equal(items.length, 2);
  const p2 = items.find((b) => b.pageNumber === 2)!;
  assert.equal(p2.title, 'Organic Chemistry Formulas');
  assert.equal(p2.category, 'formula');
  assert.equal(p2.starred, true);

  // Add new page 9 bookmark
  items = upsertNotebookBookmark(items, {
    pageNumber: 9,
    title: 'Chapter 3 Exam Questions',
    color: '#7C3AED',
    category: 'exam',
    starred: false,
  });
  assert.deepEqual(extractBookmarkPageNumbers(items), [2, 5, 9]);

  // 3. Reconciling again preserves custom metadata
  const reconciledAgain = reconcileBookmarkItems([2, 5, 9], items);
  assert.equal(
    reconciledAgain.find((b) => b.pageNumber === 2)?.title,
    'Organic Chemistry Formulas'
  );

  // 4. Filter & sort
  const starredOnly = filterAndSortBookmarks(items, {
    search: '',
    category: 'all',
    color: 'all',
    onlyStarred: true,
    sortBy: 'page',
  });
  assert.equal(starredOnly.length, 1);
  assert.equal(starredOnly[0].pageNumber, 2);

  const searchHit = filterAndSortBookmarks(items, {
    search: 'aldehydes',
    category: 'formula',
    color: 'all',
    onlyStarred: false,
    sortBy: 'page',
  });
  assert.equal(searchHit.length, 1);
  assert.equal(searchHit[0].pageNumber, 2);

  // 5. Markdown TOC export
  const md = exportBookmarksToMarkdown('Chemistry Notes.pdf', items);
  assert.ok(md.includes('# Bookmarks — Chemistry Notes.pdf'));
  assert.ok(md.includes('Organic Chemistry Formulas'));
  assert.ok(md.includes('Revise aldehydes & ketones before mock test'));

  // 6. ChangesPanel integration reflects rich bookmark titles & colours
  const changes = collectWorkingCopyChanges({
    annotations: [],
    notebookStickies: [],
    stylusStrokes: [],
    bookmarks: extractBookmarkPageNumbers(items),
    bookmarkItems: items,
  });
  const bmChange = changes.find((c) => c.section === 'bookmarksFlags' && c.pageNumber === 2);
  assert.ok(bmChange, 'Changes engine includes bookmark on page 2');
  assert.ok(
    (bmChange.title ?? bmChange.preview).includes('Organic Chemistry Formulas'),
    'Changes item uses custom title'
  );
  assert.equal(bmChange.color, '#16A34A');

  // 7. Remove bookmark
  items = removeNotebookBookmark(items, 5);
  assert.deepEqual(extractBookmarkPageNumbers(items), [2, 9]);

  // 8. Page-edge ribbon tabs in both PDF and Notebook views
  const pdfCanvasSrc = readProjectFile('src/components/PdfPageCanvas.tsx');
  const nbPageSrc = readProjectFile('src/components/NotebookReflowPage.tsx');
  assert.ok(
    pdfCanvasSrc.includes('data-bookmark-ribbon="true"'),
    'PdfPageCanvas renders notched page-edge bookmark ribbon'
  );
  assert.ok(
    nbPageSrc.includes('data-bookmark-ribbon="true"'),
    'NotebookReflowPage renders notched page-edge bookmark ribbon'
  );

  console.log('✓ Step 6 (Notebook-Style Bookmarks): PASS');
}

// =========================================================================
// STEP 7: READ ALOUD (₹0, 100% OFFLINE WEB SPEECH API)
// =========================================================================
function testStep7ReadAloud() {
  assert.ok(READ_ALOUD_SPEED_PRESETS.includes(1.0) && READ_ALOUD_SPEED_PRESETS.includes(1.5));

  // 1. English sentence splitting: de-hyphenation, abbreviations, decimals
  const engSample =
    'Dr. Sharma explained photo-\nsynthesis in Fig. 3.2 today! The value is 3.14 units. Can students recall it?';
  const engSentences = splitTextIntoSentences(engSample);
  assert.equal(engSentences.length, 3, `Expected 3 English sentences, got ${engSentences.length}`);
  assert.ok(
    engSentences[0].includes('photosynthesis'),
    'Hyphenated line wrap rejoined cleanly'
  );
  assert.ok(
    engSentences[0].includes('Dr. Sharma') && engSentences[0].includes('Fig. 3.2'),
    'Abbreviations not falsely split'
  );
  assert.ok(engSentences[1].includes('3.14'), 'Decimal number preserved');

  // 2. Hindi Devanagari purna viram (।) sentence splitting + language detection
  const hindiSample =
    'प्रकाश संश्लेषण एक महत्वपूर्ण जैविक प्रक्रिया है। इसके द्वारा पौधे अपना भोजन बनाते हैं।';
  const hindiSentences = splitTextIntoSentences(hindiSample);
  assert.equal(hindiSentences.length, 2, 'Splits Hindi sentences on purna viram (।)');
  assert.equal(detectTextLanguage(hindiSample), 'hi-IN');
  assert.equal(detectTextLanguage(engSample), 'en');

  // 3. Offline local voice preference
  const mockVoices: LocalVoiceOption[] = [
    {voiceURI: 'cloud-en', name: 'Cloud English', lang: 'en-US', localService: false},
    {voiceURI: 'local-en-in', name: 'Rishi', lang: 'en-IN', localService: true},
    {voiceURI: 'local-hi-in', name: 'Lekha', lang: 'hi-IN', localService: true},
  ];
  assert.equal(pickBestVoice(mockVoices, '', engSample)?.voiceURI, 'local-en-in');
  assert.equal(pickBestVoice(mockVoices, '', hindiSample)?.voiceURI, 'local-hi-in');
  assert.equal(pickBestVoice(mockVoices, 'cloud-en', engSample)?.voiceURI, 'cloud-en');

  // 4. Time remaining estimator
  assert.equal(formatReadAloudRemaining(10, 10, 1.0), 'Done');
  assert.ok(formatReadAloudRemaining(0, 5, 1.0).includes('left'));

  // 5. Tool Finder integration (English & Hindi/Hinglish queries)
  const hitEn = searchTools('read aloud', true);
  assert.equal(hitEn[0]?.tool.id, 'tool-read-aloud', '"read aloud" surfaces Read Aloud tool first');
  const hitHi = searchTools('bolkar padho', true);
  assert.equal(hitHi[0]?.tool.id, 'tool-read-aloud', '"bolkar padho" surfaces Read Aloud tool first');

  // 6. Clean reading strips "page #1", "1.1" prefixes & decorative separators while keeping prose decimals
  const noisyPdf = [
    'page #1',
    '1.1 Binary Files Overview',
    '2.3.4 Important Notes: The value is 3.14 units.',
    'Page 1 of 12',
    '-----',
    '• Always close files safely.',
  ].join('\n');
  const cleanedPdf = cleanTextForReadAloud(noisyPdf);
  assert.ok(!/page\s*#1/i.test(cleanedPdf), 'Strips standalone "page #1"');
  assert.ok(!/Page 1 of 12/i.test(cleanedPdf), 'Strips "Page 1 of 12" footer');
  assert.ok(!/\b1\.1\b/.test(cleanedPdf), 'Strips "1.1" heading prefix');
  assert.ok(!/\b2\.3\.4\b/.test(cleanedPdf), 'Strips "2.3.4" sub-section prefix');
  assert.ok(cleanedPdf.includes('Binary Files Overview'), 'Preserves heading words');
  assert.ok(cleanedPdf.includes('3.14 units'), 'Preserves decimals inside sentences');
  assert.ok(cleanedPdf.includes('Always close files safely.'), 'Preserves bullet sentence text');

  // 7. Pitch + Frequency (Hz) effective pitch calculation
  assert.equal(computeEffectiveSpeechPitch(1.0, 150), 1.0);
  assert.ok(computeEffectiveSpeechPitch(1.0, 90) < 0.7);
  assert.ok(computeEffectiveSpeechPitch(1.0, 210) > 1.3);

  // 8. FloatingPanel + direct Speed/Pitch/Frequency sliders + zero paid/cloud TTS APIs check
  const barSrc = readProjectFile('src/components/ReadAloudBar.tsx');
  assert.ok(barSrc.includes('FloatingPanel'), 'ReadAloudBar uses movable FloatingPanel');
  assert.ok(barSrc.includes('speechSynthesis'), 'ReadAloudBar uses browser Web Speech API');
  assert.ok(barSrc.includes('aria-label="Speech speed"'), 'Direct Speed slider present');
  assert.ok(barSrc.includes('aria-label="Voice pitch"'), 'Direct Pitch slider present');
  assert.ok(barSrc.includes('aria-label="Voice frequency in Hz"'), 'Direct Frequency (Hz) slider present');
  assert.ok(
    !/elevenlabs|openai|google.*tts|polly|azure/i.test(barSrc),
    'Zero paid/cloud TTS APIs referenced'
  );
  const popupSrc = readProjectFile('src/components/TextSelectionPopup.tsx');
  assert.ok(popupSrc.includes('onReadAloud'), 'TextSelectionPopup includes Read Aloud action');

  console.log('✓ Step 7 (Read Aloud — Offline Web Speech): PASS');
}

testStep5HighlighterColours();
testStep6NotebookBookmarks();
testStep7ReadAloud();
console.log('All Run 2 (Steps 5-7) checks passed!');
