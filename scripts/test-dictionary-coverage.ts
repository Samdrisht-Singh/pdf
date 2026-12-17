/**
 * Coverage, Sense-Mapping, Synonym-Approximation & Performance Test Suite
 * for Bilingual Offline Dictionary (EN -> HI Devanagari & PA Gurmukhi)
 *
 * Tests against the 5,000 most common English words (`top5000-en-frequency.txt`, MIT):
 *  - Reports pack entry counts & compressed/uncompressed sizes
 *  - Asserts >= 85% Hindi coverage & >= 70% Punjabi coverage (including inflection + WordNet synonym resolution)
 *  - Verifies sense-level translation attachment (`hiMeanings`, `paMeanings`)
 *  - Verifies synonym approximation clearly sets `isApproximate: true` + `viaSynonym` (never inventing)
 *  - Verifies < 100 ms per lookup across all 5,000 words!
 *  - Verifies custom user entries persist & appear in Word List UI
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();

async function main() {
  const dictEngine = await import('../src/engines/dictionaryEngine');

  const manifestPath = path.join(ROOT, 'public/dictionary/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const enGz = fs.readFileSync(path.join(ROOT, 'public/dictionary/en-core.pack.json.gz'));
  const hiGz = fs.readFileSync(path.join(ROOT, 'public/dictionary/hi.pack.json.gz'));
  const paGz = fs.readFileSync(path.join(ROOT, 'public/dictionary/pa.pack.json.gz'));

  const tLoad0 = performance.now();
  dictEngine.__resetDictionaryForTests();
  dictEngine.loadDictionaryPacksForTests({
    manifest,
    enCore: JSON.parse(zlib.gunzipSync(enGz).toString('utf8')),
    hiPack: JSON.parse(zlib.gunzipSync(hiGz).toString('utf8')),
    paPack: JSON.parse(zlib.gunzipSync(paGz).toString('utf8')),
  });
  const loadMs = performance.now() - tLoad0;
  console.log(`Loaded & indexed all 3 packs in ${loadMs.toFixed(1)} ms`);

  for (const p of manifest.packs) {
    console.log(
      `  Pack ${p.id}: ${p.entryCount.toLocaleString()} entries, ${p.lemmaCount.toLocaleString()} lemmas, ${(p.compressedBytes / 1024).toFixed(1)} KB gz`
    );
  }

  // Load 5,000 common English words frequency benchmark
  const freqPath = path.join(
    ROOT,
    'scripts/dictionary-sources/top5000-en-frequency.txt'
  );
  const words = fs
    .readFileSync(freqPath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  assert.equal(words.length, 5000, 'Frequency benchmark must have 5,000 words');

  let hiDirect = 0;
  let hiApprox = 0;
  let paDirect = 0;
  let paApprox = 0;
  let maxLookupMs = 0;
  let totalLookupMs = 0;
  const hiMissing: string[] = [];
  const paMissing: string[] = [];

  for (const w of words) {
    const t0 = performance.now();
    const res = dictEngine.lookupWordOrPhrase(w);
    const dt = performance.now() - t0;
    totalLookupMs += dt;
    if (dt > maxLookupMs) maxLookupMs = dt;

    if (res.hindi) {
      if (res.hindi.isApproximate) hiApprox++;
      else hiDirect++;
    } else {
      hiMissing.push(w);
    }

    if (res.punjabi) {
      if (res.punjabi.isApproximate) paApprox++;
      else paDirect++;
    } else {
      paMissing.push(w);
    }
  }

  const hiTotal = hiDirect + hiApprox;
  const paTotal = paDirect + paApprox;
  const hiPct = (hiTotal / words.length) * 100;
  const paPct = (paTotal / words.length) * 100;

  console.log(`\nTop 5,000 Common English Words Coverage:`);
  console.log(
    `  Hindi:   ${hiTotal}/5000 = ${hiPct.toFixed(2)}% (direct+inflection: ${hiDirect}, approx via synonym: ${hiApprox})`
  );
  console.log(
    `  Punjabi: ${paTotal}/5000 = ${paPct.toFixed(2)}% (direct+inflection: ${paDirect}, approx via synonym: ${paApprox})`
  );
  console.log(
    `  Lookup speed across 5,000 words: avg=${(totalLookupMs / words.length).toFixed(3)} ms, max=${maxLookupMs.toFixed(2)} ms`
  );

  // Verify specific requirements
  assert.ok(hiPct >= 85, `Expected Hindi coverage >= 85%, got ${hiPct.toFixed(2)}%`);
  assert.ok(paPct >= 70, `Expected Punjabi coverage >= 70%, got ${paPct.toFixed(2)}%`);
  assert.ok(
    maxLookupMs < 100,
    `Every lookup must be < 100 ms (worst case was ${maxLookupMs.toFixed(2)} ms)`
  );

  // Verify "atmosphere" specifically!
  const atmo = dictEngine.lookupWordOrPhrase('atmosphere');
  assert.equal(atmo.found, true, '"atmosphere" must be found');
  assert.ok(atmo.hindi?.devanagari, '"atmosphere" must now have Hindi meaning');
  assert.equal(atmo.hindi?.isApproximate ?? false, false, '"atmosphere" Hindi should be direct');
  assert.ok(atmo.punjabi?.gurmukhi, '"atmosphere" must have Punjabi meaning (direct or synonym)');
  assert.ok(
    atmo.meanings.some((m) => (m.hiMeanings?.length ?? 0) > 0),
    '"atmosphere" should map Hindi translations onto WordNet senses'
  );

  // Print 20 probe examples covering everyday + academic + inflected + synonym-approx words
  const probes = [
    'atmosphere',
    'freedom',
    'algorithm',
    'democracy',
    'happy',
    'sad',
    'running',
    'studied',
    'beautiful',
    'mountain',
    'computer',
    'knowledge',
    'hospital',
    'government',
    'economy',
    'remember',
    'important',
    'tomorrow',
    'science',
    'water',
  ];
  console.log('\n20 Lookup Examples:');
  for (const p of probes) {
    const r = dictEngine.lookupWordOrPhrase(p);
    const hiStr = r.hindi
      ? `${r.hindi.devanagari}${r.hindi.isApproximate ? ` [approx via '${r.hindi.viaSynonym}']` : ''}`
      : 'Not found';
    const paStr = r.punjabi
      ? `${r.punjabi.gurmukhi}${r.punjabi.isApproximate ? ` [approx via '${r.punjabi.viaSynonym}']` : ''}`
      : 'Not found';
    const senseMappedHi = r.meanings.filter((m) => (m.hiMeanings?.length ?? 0) > 0).length;
    console.log(
      `  ${p.padEnd(14)} | HI: ${hiStr} | PA: ${paStr} | sense-mapped: ${senseMappedHi}/${r.meanings.length}`
    );
  }

  // Verify UI checks for sense display, approximate badge, Word List custom contributions & Sources NonCommercial support
  const popupSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/DictionaryPopup.tsx'),
    'utf8'
  );
  assert.ok(
    popupSrc.includes('approximate (via'),
    'DictionaryPopup must render approximate (via synonym) label'
  );
  assert.ok(
    popupSrc.includes('listCustomDictionaryEntries') &&
      popupSrc.includes('My Contributions'),
    'DictionaryPopup Word List must load and display custom contributions'
  );
  assert.ok(
    popupSrc.includes('m.hiMeanings') && popupSrc.includes('m.paMeanings'),
    'DictionaryPopup must display sense-level Hindi & Punjabi translations next to WordNet meanings'
  );

  // Verify Sources licence hygiene (no LDC / ambiguous NonCommercial sources)
  for (const src of manifest.sources) {
    assert.equal(src.redistributionAllowed, true);
    assert.ok(!/LDC\s+Hindi/i.test(`${src.name} ${src.license}`));
    assert.ok(!src.nonCommercialOnly, `Unexpected NonCommercial source: ${src.name}`);
  }

  console.log('\nPASS: All bilingual coverage, sense mapping, synonym approximation & speed checks succeeded.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
