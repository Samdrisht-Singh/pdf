/**
 * Failing-first regression & performance test suite for RUN C:
 * Offline Dictionary & Word Translator (EN / HI Devanagari / PA Gurmukhi)
 *
 * Tests:
 * 1. Build pipeline (`scripts/build-dictionary.ts`) produces valid manifest, packs & permissive licences (no LDC)
 * 2. 50 English words lookup accuracy (POS, meanings, examples, synonyms/antonyms/forms)
 * 3. Inflections (running -> run, ran -> run, children -> child, studied -> study, better -> good, boxes -> box)
 * 4. Phrases & typos (close spelling suggestions for misspelled words)
 * 5. Hindi (Devanagari + translit) & Punjabi (Gurmukhi + translit) bidirectional lookup & font bundling
 * 6. Translator limits: full sentence warning, "not found" honesty + custom user entry CRUD
 * 7. Offline reload persistence (word list, history, custom entries, pack add/remove via IDB/memory store)
 * 8. Speed benchmark: 50+ lookups & typo suggestions well under 100 ms each on mid-range laptop
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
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
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  console.log('Running Run C Offline Dictionary & Word Translator test suite...');

  const dictEngine = await import('../src/engines/dictionaryEngine');
  const buildMod = await import('./build-dictionary');

  await test('1. Build pipeline & licences: Princeton WordNet + CC BY-SA Hindi/Punjabi, zero LDC/restrictive data', () => {
    const manifestPath = path.join(ROOT, 'public/dictionary/manifest.json');
    const manifest = fs.existsSync(manifestPath)
      ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      : buildMod.buildAllDictionaryPacks();

    assert.equal(manifest.packs.length, 3, 'Must produce en-core, hi, and pa packs');
    assert.ok(manifest.sources.length >= 3, 'Must document all dictionary sources');
    for (const src of manifest.sources) {
      assert.equal(src.redistributionAllowed, true, `Source ${src.name} must allow redistribution`);
      assert.ok(src.version && src.license && src.attribution, `Source ${src.name} must include version, license, attribution`);
      assert.ok(!/LDC\s+Hindi/i.test(src.name) && !/LDC\s+agreement/i.test(src.license), 'Must NOT use LDC Hindi WordNet');
    }
    for (const p of manifest.packs) {
      const fPath = path.join(ROOT, 'public/dictionary', p.fileName);
      assert.ok(fs.existsSync(fPath), `Pack file ${p.fileName} must exist`);
      assert.ok(p.compressedBytes < 12 * 1024 * 1024, `Pack ${p.id} must be under 12 MiB SW limit`);
    }
  });

  // Load built gzipped packs into engine for tests 2..8
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/dictionary/manifest.json'), 'utf8')
  );
  const enGz = fs.readFileSync(path.join(ROOT, 'public/dictionary/en-core.pack.json.gz'));
  const hiGz = fs.readFileSync(path.join(ROOT, 'public/dictionary/hi.pack.json.gz'));
  const paGz = fs.readFileSync(path.join(ROOT, 'public/dictionary/pa.pack.json.gz'));

  dictEngine.__resetDictionaryForTests();
  dictEngine.loadDictionaryPacksForTests({
    manifest,
    enCore: JSON.parse(zlib.gunzipSync(enGz).toString('utf8')),
    hiPack: JSON.parse(zlib.gunzipSync(hiGz).toString('utf8')),
    paPack: JSON.parse(zlib.gunzipSync(paGz).toString('utf8')),
  });

  await test('2. 50 English words lookup accuracy + < 100ms speed per lookup', () => {
    const fiftyWords = [
      'water', 'breathe', 'acceleration', 'acid', 'algorithm', 'amplitude', 'atom',
      'balance', 'biology', 'book', 'brain', 'catalyst', 'cell', 'chemistry',
      'circle', 'circuit', 'climate', 'code', 'colour', 'computer', 'constitution',
      'covalent', 'democracy', 'density', 'derivative', 'dictionary', 'diffusion',
      'earth', 'ecosystem', 'education', 'electricity', 'electron', 'energy',
      'entropy', 'enzyme', 'equation', 'equilibrium', 'evolution', 'force',
      'formula', 'freedom', 'frequency', 'friction', 'gravity', 'happy',
      'history', 'hypothesis', 'knowledge', 'language', 'photosynthesis',
    ];
    assert.equal(fiftyWords.length, 50);

    const timings: number[] = [];
    for (const word of fiftyWords) {
      const t0 = performance.now();
      const res = dictEngine.lookupWordOrPhrase(word);
      const dt = performance.now() - t0;
      timings.push(dt);
      assert.equal(res.found, true, `Word "${word}" must be found`);
      assert.ok(res.meanings.length >= 1, `Word "${word}" must have meanings`);
      assert.ok(res.meanings[0].pos.length > 0, `Word "${word}" must have part of speech`);
      assert.ok(dt < 100, `Lookup for "${word}" took ${dt.toFixed(2)}ms (must be < 100ms)`);
    }

    // Verify synonyms, antonyms, examples and word forms on rich words
    const happyRes = dictEngine.lookupWordOrPhrase('happy');
    assert.ok(happyRes.antonyms.length > 0, '"happy" should expose antonyms (e.g., unhappy)');
    assert.ok(happyRes.synonyms.length > 0, '"happy" should expose synonyms');

    const breatheRes = dictEngine.lookupWordOrPhrase('breathe');
    assert.ok(
      breatheRes.meanings.some((m) => m.examples.length > 0),
      '"breathe" should include example sentences from WordNet'
    );
    assert.ok(breatheRes.wordForms.length > 0, '"breathe" should expose derived word forms');

    const maxMs = Math.max(...timings);
    const avgMs = timings.reduce((a, b) => a + b, 0) / timings.length;
    console.log(`        (50-word benchmark: avg=${avgMs.toFixed(2)}ms, max=${maxMs.toFixed(2)}ms)`);
  });

  await test('3. Inflections resolve cleanly (running -> run, ran -> run, children -> child, studied -> study, better -> good, boxes -> box)', () => {
    const cases: Array<[string, string]> = [
      ['running', 'run'],
      ['ran', 'run'],
      ['children', 'child'],
      ['studied', 'study'],
      ['better', 'good'],
      ['boxes', 'box'],
      ['leaves', 'leaf'],
      ['walking', 'walk'],
    ];
    for (const [inflected, expectedBase] of cases) {
      const res = dictEngine.lookupWordOrPhrase(inflected);
      assert.equal(res.found, true, `Inflected "${inflected}" must resolve`);
      assert.equal(
        res.resolvedLemma?.toLowerCase(),
        expectedBase,
        `Expected "${inflected}" -> "${expectedBase}", got "${res.resolvedLemma}"`
      );
    }
  });

  await test('4. Phrases & typos: short phrases match and unknown misspelled words return close spelling suggestions under 100ms', () => {
    const phraseRes = dictEngine.lookupWordOrPhrase('take a breath');
    assert.equal(phraseRes.found, true, 'Short phrase "take a breath" should resolve');

    const typoCases: Array<[string, string]> = [
      ['algorthm', 'algorithm'],
      ['accelration', 'acceleration'],
      ['photosynthesiss', 'photosynthesis'],
      ['dictionry', 'dictionary'],
    ];
    for (const [typo, expected] of typoCases) {
      const t0 = performance.now();
      const res = dictEngine.lookupWordOrPhrase(typo);
      const dt = performance.now() - t0;
      assert.ok(dt < 100, `Typo lookup for "${typo}" must be < 100ms (got ${dt.toFixed(2)}ms)`);
      assert.equal(res.found, false);
      assert.ok(
        res.suggestions.some((s) => s.toLowerCase() === expected),
        `Suggestions for "${typo}" (${res.suggestions.join(', ')}) must include "${expected}"`
      );
    }
  });

  await test('5. Hindi (Devanagari + Hinglish) & Punjabi (Gurmukhi + Roman) bidirectional translation + bundled fonts', () => {
    const waterRes = dictEngine.lookupWordOrPhrase('water');
    assert.equal(waterRes.found, true);
    assert.ok(waterRes.hindi?.devanagari.includes('पानी'), 'Water should have Devanagari पानी');
    assert.ok(waterRes.hindi?.translit.includes('paani'), 'Water should have Hindi transliteration');
    assert.ok(waterRes.punjabi?.gurmukhi.includes('ਪਾਣੀ'), 'Water should have Gurmukhi ਪਾਣੀ');
    assert.ok(waterRes.punjabi?.translit.includes('paani'), 'Water should have Punjabi transliteration');

    // Lookup in Devanagari script
    const hiLookup = dictEngine.lookupWordOrPhrase('त्वरण');
    assert.equal(hiLookup.found, true);
    assert.equal(hiLookup.resolvedLemma, 'acceleration');

    // Lookup in Gurmukhi script
    const paLookup = dictEngine.lookupWordOrPhrase('ਵਿਗਿਆਨ');
    assert.equal(paLookup.found, true);
    assert.equal(paLookup.resolvedLemma, 'science');

    // Verify both Devanagari and Gurmukhi fonts are bundled locally in src/index.css & node_modules
    const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
    assert.ok(css.includes('@fontsource/noto-sans-devanagari'), 'Devanagari font must be bundled locally');
    assert.ok(css.includes('@fontsource/noto-sans-gurmukhi'), 'Gurmukhi font must be bundled locally');
    assert.ok(css.includes('Noto Sans Gurmukhi'), 'CSS font stack must include Noto Sans Gurmukhi');
  });

  await test('6. Translator limits: full sentences flagged honestly, unknown words show not-found + custom user entry works', async () => {
    const sentRes = dictEngine.lookupWordOrPhrase(
      'The quick brown fox jumps over the lazy dog in the park.'
    );
    assert.equal(sentRes.isSentenceWarning, true, 'Full sentences must trigger translator limit warning');
    assert.ok(sentRes.sentenceWords.length >= 5, 'Should offer individual clickable words');

    const missingWord = 'zqxwvkubernetes99';
    const missRes = dictEngine.lookupWordOrPhrase(missingWord);
    assert.equal(missRes.found, false);
    assert.equal(missRes.hindi, null, 'Must NEVER invent fake Hindi translation');
    assert.equal(missRes.punjabi, null, 'Must NEVER invent fake Punjabi translation');

    // Add custom user entry -> lookup finds it immediately
    await dictEngine.saveCustomDictionaryEntry({
      word: 'folioforge',
      pos: 'noun',
      meaning: 'An offline-first local PDF reader and study studio.',
      example: 'I read textbooks offline in FolioForge.',
      hindi: 'फ़ोलियोफ़ोर्ज',
      hindiTranslit: 'folioforge',
      punjabi: 'ਫ਼ੋਲੀਓਫ਼ੋਰਜ',
      punjabiTranslit: 'folioforge',
    });
    const customHit = dictEngine.lookupWordOrPhrase('folioforge');
    assert.equal(customHit.found, true);
    assert.equal(customHit.hindi?.devanagari, 'फ़ोलियोफ़ोर्ज');
    assert.equal(customHit.punjabi?.gurmukhi, 'ਫ਼ੋਲੀਓਫ਼ੋਰਜ');
  });

  await test('7. Offline reload, pack add/remove, word list & lookup history persistence', async () => {
    await dictEngine.saveWordToMyList({
      word: 'photosynthesis',
      pos: 'noun',
      meaning: 'Conversion of light energy into chemical energy by plants.',
      hindi: 'प्रकाश संश्लेषण',
      punjabi: 'ਪ੍ਰਕਾਸ਼ ਸੰਸ਼ਲੇਸ਼ਣ',
      docName: 'Biology.pdf',
      pageNumber: 12,
    });
    dictEngine.recordLookupHistory('photosynthesis', 'auto');

    // Simulate pack removal (Hindi pack removed -> Hindi translation no longer returned until re-added)
    await dictEngine.removeDictionaryPack('hi');
    const withoutHi = dictEngine.lookupWordOrPhrase('water');
    assert.equal(withoutHi.hindi, null, 'Removing Hindi pack must unload Hindi pack cleanly');
    assert.ok(withoutHi.punjabi?.gurmukhi.includes('ਪਾਣੀ'), 'Punjabi pack remains active');

    // Re-add Hindi pack from buffer/store
    dictEngine.loadDictionaryPacksForTests({
      manifest,
      hiPack: JSON.parse(zlib.gunzipSync(hiGz).toString('utf8')),
    });
    const withHiAgain = dictEngine.lookupWordOrPhrase('water');
    assert.ok(withHiAgain.hindi?.devanagari.includes('पानी'));

    // Saved word list & history survive
    const savedList = await dictEngine.listMySavedWords();
    assert.ok(savedList.some((w) => w.word === 'photosynthesis'));
    const history = await dictEngine.listLookupHistory();
    assert.ok(history.some((h) => h.word === 'photosynthesis'));
  });

  await test('8. UI & PWA wiring: movable DictionaryPopup, TextSelectionPopup Meaning, Settings packs, Sources screen, SW cache', () => {
    const popupSrc = fs.readFileSync(path.join(ROOT, 'src/components/DictionaryPopup.tsx'), 'utf8');
    const selSrc = fs.readFileSync(path.join(ROOT, 'src/components/TextSelectionPopup.tsx'), 'utf8');
    const drawerSrc = fs.readFileSync(path.join(ROOT, 'src/components/FilesDrawer.tsx'), 'utf8');
    const swConfig = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');

    assert.ok(popupSrc.includes('FloatingPanel'), 'DictionaryPopup must be movable via FloatingPanel');
    assert.ok(popupSrc.includes('Dictionary sources') || popupSrc.includes('Sources'), 'Must expose Dictionary sources screen');
    assert.ok(popupSrc.includes('Save to my word list'), 'Must include Save to my word list button');
    assert.ok(popupSrc.includes('Add to flashcards'), 'Must include Add to flashcards button');
    assert.ok(popupSrc.includes('Add to notes'), 'Must include Add to notes button');
    assert.ok(selSrc.includes('Meaning'), 'TextSelectionPopup must expose Meaning action');
    assert.ok(drawerSrc.includes('Offline Dictionary Packs'), 'Settings in FilesDrawer must manage language packs');
    assert.ok(swConfig.includes('gz') && swConfig.includes('json'), 'Service Worker must cache dictionary packs & manifest');
  });

  console.log(`\nRun C Dictionary Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
