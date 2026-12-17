/**
 * Offline Dictionary Build Pipeline (`npx tsx scripts/build-dictionary.ts`)
 *
 * Reads permissively licensed source files:
 *  - Princeton WordNet 3.0/3.1 (`wordnet-db`, Princeton WordNet License)
 *  - FolioForge English Morphology (`english-morphology.json`, MIT)
 *  - FolioForge Open Hindi & Punjabi Study Lexicons (`hindi-punjabi-lexicon.json`, CC BY-SA 4.0)
 *  - English, Hindi & Punjabi Wiktionary Translation Tables (`wiktionary-hi-en.json.gz`, `wiktionary-pa-en.json.gz`, CC BY-SA 4.0 / GFDL)
 *
 * Outputs compact gzipped JSON packs + manifest.json to `public/dictionary/`
 * so the browser loads them lazily into IndexedDB and caches them in Service Worker.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export type SynsetPos = 'n' | 'v' | 'a' | 'r';

/** Compact tuple: [pos, words, definition, examples, antonyms, derivedForms] */
export type CompactSynsetTuple = [
  SynsetPos,
  string[],
  string,
  string[],
  string[],
  string[],
];

export interface EnglishCorePackPayload {
  packId: 'en-core';
  version: string;
  synsets: CompactSynsetTuple[];
  irregularForms: Record<string, string>;
}

export interface BilingualSenseItem {
  pos: string;
  gloss: string;
  target: string;
  translit: string;
}

export interface BilingualLexiconEntry {
  en: string;
  pos: string;
  target: string;
  translit: string;
  senses?: BilingualSenseItem[];
}

export interface BilingualPackPayload {
  packId: 'hi' | 'pa';
  version: string;
  languageLabel: string;
  scriptLabel: string;
  entries: BilingualLexiconEntry[];
}

export interface DictionarySourceMetadata {
  id: string;
  name: string;
  language: string;
  version: string;
  license: string;
  redistributionAllowed: boolean;
  nonCommercialOnly?: boolean;
  attribution: string;
  notes: string;
}

export interface DictionaryPackManifestEntry {
  id: 'en-core' | 'hi' | 'pa';
  label: string;
  nativeLabel: string;
  version: string;
  fileName: string;
  compressedBytes: number;
  uncompressedBytes: number;
  entryCount: number;
  lemmaCount: number;
  sourceId: string;
}

export interface DictionaryManifest {
  version: string;
  builtAt: string;
  packs: DictionaryPackManifestEntry[];
  sources: DictionarySourceMetadata[];
}

interface ParsedRawSynset {
  key: string;
  pos: SynsetPos;
  words: string[];
  pointers: Array<{
    symbol: string;
    targetKey: string;
    srcIdx: number;
    tgtIdx: number;
  }>;
  def: string;
  examples: string[];
}

const ROOT = process.cwd();
const WORDNET_DIR = path.join(ROOT, 'node_modules/wordnet-db/dict');
const SOURCES_DIR = path.join(ROOT, 'scripts/dictionary-sources');
const OUT_DIR = path.join(ROOT, 'public/dictionary');

function normalizeWord(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\([^)]*\)$/, '')
    .trim();
}

function splitGloss(rawGloss: string): {def: string; examples: string[]} {
  const examples: string[] = [];
  const defParts: string[] = [];
  const segments = rawGloss.split(';');
  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
      examples.push(trimmed.slice(1, -1).trim());
    } else if (trimmed.startsWith('"') && trimmed.includes('"')) {
      const m = trimmed.match(/^"([^"]+)"/);
      if (m) examples.push(m[1].trim());
    } else {
      defParts.push(trimmed);
    }
  }
  const def = defParts.join('; ').trim() || rawGloss.trim();
  return {def, examples: examples.slice(0, 3)};
}

function parseWordNetFile(
  filePath: string,
  filePos: SynsetPos
): ParsedRawSynset[] {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split('\n');
  const result: ParsedRawSynset[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(' ')) continue;
    const pipeIdx = line.indexOf(' | ');
    if (pipeIdx === -1) continue;
    const header = line.slice(0, pipeIdx).trim();
    const glossRaw = line.slice(pipeIdx + 3).trim();

    const tokens = header.split(/\s+/);
    if (tokens.length < 6) continue;
    const offset = tokens[0];
    const ssType = tokens[2];
    const pos: SynsetPos =
      ssType === 's' || ssType === 'a'
        ? 'a'
        : ssType === 'v'
          ? 'v'
          : ssType === 'r'
            ? 'r'
            : filePos;

    const wCnt = parseInt(tokens[3], 16);
    if (!Number.isFinite(wCnt) || wCnt <= 0) continue;

    const words: string[] = [];
    let cursor = 4;
    for (let i = 0; i < wCnt && cursor + 1 < tokens.length; i++) {
      words.push(normalizeWord(tokens[cursor]));
      cursor += 2;
    }

    const pCnt = parseInt(tokens[cursor], 10);
    cursor++;
    const pointers: ParsedRawSynset['pointers'] = [];
    if (Number.isFinite(pCnt) && pCnt > 0) {
      for (let i = 0; i < pCnt && cursor + 3 < tokens.length; i++) {
        const symbol = tokens[cursor];
        const targetOffset = tokens[cursor + 1];
        const targetPosRaw = tokens[cursor + 2];
        const targetPos: SynsetPos =
          targetPosRaw === 's' || targetPosRaw === 'a'
            ? 'a'
            : targetPosRaw === 'v'
              ? 'v'
              : targetPosRaw === 'r'
                ? 'r'
                : 'n';
        const srcTgt = tokens[cursor + 3] || '0000';
        const srcIdx = parseInt(srcTgt.slice(0, 2), 16) || 0;
        const tgtIdx = parseInt(srcTgt.slice(2, 4), 16) || 0;
        if (symbol === '!' || symbol === '+') {
          pointers.push({
            symbol,
            targetKey: `${targetPos}:${targetOffset}`,
            srcIdx,
            tgtIdx,
          });
        }
        cursor += 4;
      }
    }

    const {def, examples} = splitGloss(glossRaw);
    result.push({
      key: `${filePos}:${offset}`,
      pos,
      words,
      pointers,
      def,
      examples,
    });
  }

  return result;
}

export function buildAllDictionaryPacks(): DictionaryManifest {
  if (!fs.existsSync(WORDNET_DIR)) {
    throw new Error(`wordnet-db directory not found at ${WORDNET_DIR}`);
  }

  const wnLicenseText = fs.readFileSync(
    path.join(ROOT, 'node_modules/wordnet-db/LICENSE'),
    'utf8'
  );
  if (/LDC\s+Hindi|Linguistic\s+Data\s+Consortium/i.test(wnLicenseText)) {
    throw new Error('Blocked: restrictive LDC licence detected.');
  }

  const morphRaw = JSON.parse(
    fs.readFileSync(path.join(SOURCES_DIR, 'english-morphology.json'), 'utf8')
  ) as {
    license: string;
    version: string;
    irregularForms: Record<string, string>;
  };

  const bilingualRaw = JSON.parse(
    fs.readFileSync(path.join(SOURCES_DIR, 'hindi-punjabi-lexicon.json'), 'utf8')
  ) as {
    license: string;
    version: string;
    entries: Array<{
      en: string;
      pos: string;
      hi: string;
      hiT: string;
      pa: string;
      paT: string;
    }>;
  };

  // Parse all 4 WordNet POS files
  const allRaw: ParsedRawSynset[] = [
    ...parseWordNetFile(path.join(WORDNET_DIR, 'data.noun'), 'n'),
    ...parseWordNetFile(path.join(WORDNET_DIR, 'data.verb'), 'v'),
    ...parseWordNetFile(path.join(WORDNET_DIR, 'data.adj'), 'a'),
    ...parseWordNetFile(path.join(WORDNET_DIR, 'data.adv'), 'r'),
  ];

  const byKey = new Map<string, ParsedRawSynset>();
  for (const s of allRaw) {
    byKey.set(s.key, s);
    // WordNet 's' (satellite adj) references 'a' files
    if (s.pos === 'a') {
      byKey.set(`a:${s.key.split(':')[1]}`, s);
    }
  }

  const uniqueEnLemmas = new Set<string>();
  const synsets: CompactSynsetTuple[] = allRaw.map((s) => {
    for (const w of s.words) {
      uniqueEnLemmas.add(w.toLowerCase());
    }
    const antSet = new Set<string>();
    const formSet = new Set<string>();
    const ownSet = new Set(s.words.map((w) => w.toLowerCase()));

    for (const ptr of s.pointers) {
      const target = byKey.get(ptr.targetKey);
      if (!target) continue;
      if (ptr.symbol === '!') {
        if (ptr.tgtIdx > 0 && target.words[ptr.tgtIdx - 1]) {
          antSet.add(target.words[ptr.tgtIdx - 1]);
        } else {
          for (const tw of target.words.slice(0, 3)) antSet.add(tw);
        }
      } else if (ptr.symbol === '+') {
        if (ptr.tgtIdx > 0 && target.words[ptr.tgtIdx - 1]) {
          const fw = target.words[ptr.tgtIdx - 1];
          if (!ownSet.has(fw.toLowerCase())) formSet.add(fw);
        } else {
          for (const tw of target.words.slice(0, 2)) {
            if (!ownSet.has(tw.toLowerCase())) formSet.add(tw);
          }
        }
      }
    }

    return [
      s.pos,
      s.words,
      s.def,
      s.examples,
      Array.from(antSet).slice(0, 8),
      Array.from(formSet).slice(0, 8),
    ];
  });

  fs.mkdirSync(OUT_DIR, {recursive: true});

  const enPayload: EnglishCorePackPayload = {
    packId: 'en-core',
    version: '3.1.14',
    synsets,
    irregularForms: morphRaw.irregularForms,
  };
  const enJson = JSON.stringify(enPayload);
  const enGz = zlib.gzipSync(Buffer.from(enJson, 'utf8'), {level: 9});
  fs.writeFileSync(path.join(OUT_DIR, 'en-core.pack.json.gz'), enGz);

  interface WiktionaryRawDump {
    license: string;
    version: string;
    source: string;
    entries: Record<string, Array<[string, string, string, string]>>;
  }

  function loadOptionalWiktSource(fileName: string): WiktionaryRawDump | null {
    const p = path.join(SOURCES_DIR, fileName);
    if (!fs.existsSync(p)) return null;
    const rawJson = zlib.gunzipSync(fs.readFileSync(p)).toString('utf8');
    const parsed = JSON.parse(rawJson) as WiktionaryRawDump;
    if (/LDC\s+Hindi|Linguistic\s+Data\s+Consortium/i.test(parsed.license)) {
      throw new Error(`Blocked: restrictive LDC licence detected in ${fileName}.`);
    }
    return parsed;
  }

  const wiktHi = loadOptionalWiktSource('wiktionary-hi-en.json.gz');
  const wiktPa = loadOptionalWiktSource('wiktionary-pa-en.json.gz');

  function buildMergedBilingualEntries(
    lang: 'hi' | 'pa',
    wikt: WiktionaryRawDump | null
  ): {entries: BilingualLexiconEntry[]; uniqueEnCount: number} {
    const curatedMap = new Map<string, BilingualLexiconEntry>();
    for (const e of bilingualRaw.entries) {
      const k = e.en.toLowerCase().trim();
      const target = lang === 'hi' ? e.hi : e.pa;
      const translit = lang === 'hi' ? e.hiT : e.paT;
      if (!k || !target) continue;
      curatedMap.set(k, {
        en: e.en.trim(),
        pos: e.pos,
        target,
        translit,
      });
    }

    const wiktEntries = wikt?.entries ?? {};
    const allKeys = new Set<string>([
      ...curatedMap.keys(),
      ...Object.keys(wiktEntries),
    ]);

    const out: BilingualLexiconEntry[] = [];
    for (const key of Array.from(allKeys).sort()) {
      const cur = curatedMap.get(key);
      const wItems = wiktEntries[key] ?? [];

      const senses: BilingualSenseItem[] = [];
      const seenSenseKey = new Set<string>();
      const topTargets: string[] = [];
      const topTranslits: string[] = [];

      if (cur) {
        for (const part of cur.target.split(/\s*\/\s*/)) {
          const clean = part.trim();
          if (clean && !topTargets.includes(clean)) topTargets.push(clean);
        }
        for (const part of cur.translit.split(/\s*\/\s*/)) {
          const clean = part.trim();
          if (clean && !topTranslits.includes(clean)) topTranslits.push(clean);
        }
      }

      const posSet = new Set<string>();
      if (cur?.pos) {
        for (const p of cur.pos.split('/')) {
          if (p.trim()) posSet.add(p.trim());
        }
      }

      for (const [tw, posRaw, translit, gloss] of wItems) {
        let cleanTw = tw.replace(/\s+-\s+[A-Za-z].*$/, '').trim();
        if (!cleanTw || /[a-zA-Z]{5,}/.test(cleanTw)) continue;
        const posShort =
          posRaw === 'noun'
            ? 'n'
            : posRaw === 'verb'
              ? 'v'
              : posRaw === 'adj'
                ? 'adj'
                : posRaw === 'adv'
                  ? 'adv'
                  : posRaw || 'word';
        posSet.add(posShort);

        if (topTargets.length < 4 && !topTargets.includes(cleanTw)) {
          topTargets.push(cleanTw);
          if (translit && !topTranslits.includes(translit)) {
            topTranslits.push(translit);
          }
        }

        const senseSig = `${posShort}|${gloss.toLowerCase()}|${cleanTw}`;
        if (senses.length < 6 && (gloss || cur)) {
          if (!seenSenseKey.has(senseSig)) {
            seenSenseKey.add(senseSig);
            senses.push({
              pos: posRaw || 'word',
              gloss: gloss || '',
              target: cleanTw,
              translit: translit || '',
            });
          }
        }
      }

      if (topTargets.length === 0) continue;

      const entry: BilingualLexiconEntry = {
        en: cur?.en ?? key,
        pos: Array.from(posSet).slice(0, 3).join('/') || 'word',
        target: topTargets.slice(0, 4).join(' / '),
        translit: topTranslits.slice(0, 4).join(' / '),
      };
      if (senses.length > 0) {
        entry.senses = senses;
      }
      out.push(entry);
    }

    return {entries: out, uniqueEnCount: out.length};
  }

  const hiBuilt = buildMergedBilingualEntries('hi', wiktHi);
  const paBuilt = buildMergedBilingualEntries('pa', wiktPa);

  const packVersion = wiktHi?.version ? `2.0.0-${wiktHi.version}` : bilingualRaw.version;

  // Hindi Pack
  const hiPayload: BilingualPackPayload = {
    packId: 'hi',
    version: packVersion,
    languageLabel: 'Hindi',
    scriptLabel: 'हिन्दी (Devanagari)',
    entries: hiBuilt.entries,
  };
  const hiJson = JSON.stringify(hiPayload);
  const hiGz = zlib.gzipSync(Buffer.from(hiJson, 'utf8'), {level: 9});
  fs.writeFileSync(path.join(OUT_DIR, 'hi.pack.json.gz'), hiGz);

  // Punjabi Pack
  const paPayload: BilingualPackPayload = {
    packId: 'pa',
    version: packVersion,
    languageLabel: 'Punjabi',
    scriptLabel: 'ਪੰਜਾਬੀ (Gurmukhi)',
    entries: paBuilt.entries,
  };
  const paJson = JSON.stringify(paPayload);
  const paGz = zlib.gzipSync(Buffer.from(paJson, 'utf8'), {level: 9});
  fs.writeFileSync(path.join(OUT_DIR, 'pa.pack.json.gz'), paGz);

  const sources: DictionarySourceMetadata[] = [
    {
      id: 'princeton-wordnet-3',
      name: 'Princeton WordNet (wordnet-db)',
      language: 'English (en)',
      version: '3.0 / 3.1 (npm wordnet-db v3.1.14)',
      license: 'Princeton WordNet License (permissive free redistribution)',
      redistributionAllowed: true,
      nonCommercialOnly: false,
      attribution:
        'WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved. Redistributed with copyright notice and warranty disclaimer preserved.',
      notes:
        'Provides English synsets, parts of speech, definitions, example sentences, synonyms, antonyms, and derivational word forms.',
    },
    {
      id: 'folioforge-morph-mit',
      name: 'FolioForge English Morphology Table',
      language: 'English (en)',
      version: morphRaw.version,
      license: morphRaw.license,
      redistributionAllowed: true,
      nonCommercialOnly: false,
      attribution: 'FolioForge Contributors (MIT License).',
      notes:
        'Irregular English verbs, plurals, comparatives, and superlatives for fast offline lemmatisation.',
    },
    {
      id: 'folioforge-hi-cc-bysa',
      name: 'FolioForge Open Hindi–English Study Lexicon',
      language: 'Hindi (hi · Devanagari + Transliteration)',
      version: bilingualRaw.version,
      license: bilingualRaw.license,
      redistributionAllowed: true,
      nonCommercialOnly: false,
      attribution:
        'FolioForge Open Study Lexicon Contributors (CC BY-SA 4.0). Zero LDC Hindi WordNet or non-redistributable data bundled.',
      notes:
        'Curated core English ↔ Hindi Devanagari & Hinglish academic, scientific, and everyday vocabulary.',
    },
    {
      id: 'folioforge-pa-cc-bysa',
      name: 'FolioForge Open Punjabi–English Study Lexicon',
      language: 'Punjabi (pa · Gurmukhi + Transliteration)',
      version: bilingualRaw.version,
      license: bilingualRaw.license,
      redistributionAllowed: true,
      nonCommercialOnly: false,
      attribution:
        'FolioForge Open Study Lexicon Contributors (CC BY-SA 4.0). Zero restrictive or proprietary corpora bundled.',
      notes:
        'Curated core English ↔ Punjabi Gurmukhi & Roman transliteration academic, scientific, and everyday vocabulary.',
    },
  ];

  if (wiktHi) {
    sources.push({
      id: 'wiktionary-hi-cc-bysa',
      name: 'Wiktionary English–Hindi Lexicon (Wiktextract / Kaikki.org)',
      language: 'Hindi (hi · Devanagari + Romanization)',
      version: wiktHi.version,
      license: 'CC BY-SA 4.0 / GFDL',
      redistributionAllowed: true,
      nonCommercialOnly: false,
      attribution:
        'Wiktionary contributors (CC BY-SA 4.0) via Kaikki.org / Wiktextract by Tatu Ylonen (extracted from enwiktionary & hiwiktionary dumps).',
      notes: `Sense-mapped English ↔ Hindi translation tables and Wiktionary entries (${hiBuilt.entries.length.toLocaleString()} English headwords merged). Zero LDC or NonCommercial data bundled.`,
    });
  }

  if (wiktPa) {
    sources.push({
      id: 'wiktionary-pa-cc-bysa',
      name: 'Wiktionary English–Punjabi Lexicon (Wiktextract / pa.wiktionary.org)',
      language: 'Punjabi (pa · Gurmukhi + Romanization)',
      version: wiktPa.version,
      license: 'CC BY-SA 4.0 / GFDL',
      redistributionAllowed: true,
      nonCommercialOnly: false,
      attribution:
        'Wiktionary contributors (CC BY-SA 4.0) via Kaikki.org / Wiktextract & Punjabi Wiktionary (pa.wiktionary.org).',
      notes: `Sense-mapped English ↔ Punjabi Gurmukhi translation tables and Wiktionary entries (${paBuilt.entries.length.toLocaleString()} English headwords merged). PanLex skipped (website lists CC BY-NC-SA 4.0 without verified CC0 snapshot terms).`,
    });
  }

  const manifest: DictionaryManifest = {
    version: '2.0.0',
    builtAt: new Date().toISOString(),
    packs: [
      {
        id: 'en-core',
        label: 'English Core (WordNet)',
        nativeLabel: 'English',
        version: '3.1.14',
        fileName: 'en-core.pack.json.gz',
        compressedBytes: enGz.byteLength,
        uncompressedBytes: Buffer.byteLength(enJson, 'utf8'),
        entryCount: synsets.length,
        lemmaCount: uniqueEnLemmas.size,
        sourceId: 'princeton-wordnet-3',
      },
      {
        id: 'hi',
        label: 'Hindi Dictionary & Translator',
        nativeLabel: 'हिन्दी (Devanagari)',
        version: packVersion,
        fileName: 'hi.pack.json.gz',
        compressedBytes: hiGz.byteLength,
        uncompressedBytes: Buffer.byteLength(hiJson, 'utf8'),
        entryCount: hiBuilt.entries.length,
        lemmaCount: hiBuilt.uniqueEnCount,
        sourceId: wiktHi ? 'wiktionary-hi-cc-bysa' : 'folioforge-hi-cc-bysa',
      },
      {
        id: 'pa',
        label: 'Punjabi Dictionary & Translator',
        nativeLabel: 'ਪੰਜਾਬੀ (Gurmukhi)',
        version: packVersion,
        fileName: 'pa.pack.json.gz',
        compressedBytes: paGz.byteLength,
        uncompressedBytes: Buffer.byteLength(paJson, 'utf8'),
        entryCount: paBuilt.entries.length,
        lemmaCount: paBuilt.uniqueEnCount,
        sourceId: wiktPa ? 'wiktionary-pa-cc-bysa' : 'folioforge-pa-cc-bysa',
      },
    ],
    sources,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );
  return manifest;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('build-dictionary');

if (isDirectRun) {
  const t0 = performance.now();
  const manifest = buildAllDictionaryPacks();
  const elapsed = Math.round(performance.now() - t0);
  console.log(`Built offline dictionary packs in ${elapsed} ms:`);
  for (const p of manifest.packs) {
    console.log(
      `  - ${p.id}: ${p.entryCount} entries, ${p.lemmaCount} lemmas, ${(p.compressedBytes / 1024).toFixed(1)} KB gz (${(p.uncompressedBytes / 1024 / 1024).toFixed(2)} MB JSON)`
    );
  }
}
