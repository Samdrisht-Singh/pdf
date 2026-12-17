import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  BilingualLexiconEntry,
  BilingualPackPayload,
  CompactSynsetTuple,
  DictionaryManifest,
  DictionaryPackManifestEntry,
  DictionarySourceMetadata,
  EnglishCorePackPayload,
  SynsetPos,
} from '../../scripts/build-dictionary';

export type DictionaryPackId = 'en-core' | 'hi' | 'pa';
export type TranslationLang = 'auto' | 'en' | 'hi' | 'pa';

export interface SenseTranslationItem {
  target: string;
  translit: string;
  senseGloss?: string;
  isApproximate?: boolean;
  viaSynonym?: string;
}

export interface DictionaryMeaningGroup {
  pos: 'noun' | 'verb' | 'adjective' | 'adverb' | 'phrase' | 'other';
  posCode: string;
  definition: string;
  examples: string[];
  synonyms: string[];
  antonyms: string[];
  forms: string[];
  hiMeanings?: SenseTranslationItem[];
  paMeanings?: SenseTranslationItem[];
}

export interface DictionaryLookupResult {
  query: string;
  normalizedQuery: string;
  resolvedLemma: string | null;
  inflectedFrom: string | null;
  found: boolean;
  isSentenceWarning: boolean;
  sentenceWords: string[];
  detectedLanguage: 'en' | 'hi' | 'pa' | 'translit';
  pronunciation: string;
  meanings: DictionaryMeaningGroup[];
  synonyms: string[];
  antonyms: string[];
  wordForms: string[];
  hindi: {
    devanagari: string;
    translit: string;
    isApproximate?: boolean;
    viaSynonym?: string;
  } | null;
  punjabi: {
    gurmukhi: string;
    translit: string;
    isApproximate?: boolean;
    viaSynonym?: string;
  } | null;
  suggestions: string[];
  userEntry: CustomDictionaryEntry | null;
  lookupMs: number;
}

export interface CustomDictionaryEntry {
  id: string;
  word: string;
  pos: string;
  meaning: string;
  example?: string;
  hindi?: string;
  hindiTranslit?: string;
  punjabi?: string;
  punjabiTranslit?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SavedWordListItem {
  id: string;
  word: string;
  pos: string;
  meaning: string;
  hindi?: string;
  punjabi?: string;
  docName?: string;
  pageNumber?: number;
  savedAt: number;
}

export interface DictionaryHistoryItem {
  word: string;
  lang: TranslationLang;
  timestamp: number;
}

export interface DictionaryPackStatus {
  id: DictionaryPackId;
  label: string;
  nativeLabel: string;
  version: string;
  compressedBytes: number;
  uncompressedBytes: number;
  entryCount: number;
  lemmaCount: number;
  installed: boolean;
  loadedInMemory: boolean;
  removedByUser: boolean;
}

interface StoredPackRecord {
  id: DictionaryPackId;
  version: string;
  installedAt: number;
  payload: EnglishCorePackPayload | BilingualPackPayload;
}

interface DictionaryDBSchema extends DBSchema {
  packs: {
    key: DictionaryPackId;
    value: StoredPackRecord;
  };
  userEntries: {
    key: string;
    value: CustomDictionaryEntry;
  };
  wordList: {
    key: string;
    value: SavedWordListItem;
  };
  history: {
    key: string;
    value: DictionaryHistoryItem;
  };
}

const DB_NAME = 'folioforge_dictionary_v1';
const DB_VERSION = 1;
const REMOVED_PACKS_LS_KEY = 'ff_dict_removed_packs_v1';
const USER_ENTRIES_LS_KEY = 'ff_dict_user_entries_v1';
const WORD_LIST_LS_KEY = 'ff_dict_word_list_v1';
const HISTORY_LS_KEY = 'ff_dict_history_v1';

// Built-in metadata fallback when manifest.json hasn't been fetched yet
const FALLBACK_SOURCES: DictionarySourceMetadata[] = [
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
    version: '1.0.0',
    license: 'MIT',
    redistributionAllowed: true,
    nonCommercialOnly: false,
    attribution: 'FolioForge Contributors (MIT License).',
    notes: 'Irregular English verbs, plurals, comparatives, and superlatives.',
  },
  {
    id: 'folioforge-hi-cc-bysa',
    name: 'FolioForge Open Hindi–English Study Lexicon',
    language: 'Hindi (hi · Devanagari + Transliteration)',
    version: '1.0.0',
    license: 'CC BY-SA 4.0',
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
    version: '1.0.0',
    license: 'CC BY-SA 4.0',
    redistributionAllowed: true,
    nonCommercialOnly: false,
    attribution:
      'FolioForge Open Study Lexicon Contributors (CC BY-SA 4.0). Zero restrictive or proprietary corpora bundled.',
    notes:
      'Curated core English ↔ Punjabi Gurmukhi & Roman transliteration academic, scientific, and everyday vocabulary.',
  },
  {
    id: 'wiktionary-hi-cc-bysa',
    name: 'Wiktionary English–Hindi Lexicon (Wiktextract / Kaikki.org)',
    language: 'Hindi (hi · Devanagari + Romanization)',
    version: '2026-10-30',
    license: 'CC BY-SA 4.0 / GFDL',
    redistributionAllowed: true,
    nonCommercialOnly: false,
    attribution:
      'Wiktionary contributors (CC BY-SA 4.0) via Kaikki.org / Wiktextract by Tatu Ylonen (extracted from enwiktionary & hiwiktionary dumps).',
    notes:
      'Sense-mapped English ↔ Hindi translation tables and Wiktionary entries (34,772 English headwords merged). Zero LDC or NonCommercial data bundled.',
  },
  {
    id: 'wiktionary-pa-cc-bysa',
    name: 'Wiktionary English–Punjabi Lexicon (Wiktextract / pa.wiktionary.org)',
    language: 'Punjabi (pa · Gurmukhi + Romanization)',
    version: '2026-10-30',
    license: 'CC BY-SA 4.0 / GFDL',
    redistributionAllowed: true,
    nonCommercialOnly: false,
    attribution:
      'Wiktionary contributors (CC BY-SA 4.0) via Kaikki.org / Wiktextract & Punjabi Wiktionary (pa.wiktionary.org).',
    notes:
      'Sense-mapped English ↔ Punjabi Gurmukhi translation tables and Wiktionary entries (12,444 English headwords merged). PanLex skipped (website lists CC BY-NC-SA 4.0 without verified CC0 snapshot terms).',
  },
];

const FALLBACK_PACK_META: DictionaryPackManifestEntry[] = [
  {
    id: 'en-core',
    label: 'English Core (WordNet)',
    nativeLabel: 'English',
    version: '3.1.14',
    fileName: 'en-core.pack.json.gz',
    compressedBytes: 4255608,
    uncompressedBytes: 14378243,
    entryCount: 117791,
    lemmaCount: 147478,
    sourceId: 'princeton-wordnet-3',
  },
  {
    id: 'hi',
    label: 'Hindi Dictionary & Translator',
    nativeLabel: 'हिन्दी (Devanagari)',
    version: '2.0.0-2026-10-30',
    fileName: 'hi.pack.json.gz',
    compressedBytes: 2110566,
    uncompressedBytes: 11565793,
    entryCount: 34772,
    lemmaCount: 34772,
    sourceId: 'wiktionary-hi-cc-bysa',
  },
  {
    id: 'pa',
    label: 'Punjabi Dictionary & Translator',
    nativeLabel: 'ਪੰਜਾਬੀ (Gurmukhi)',
    version: '2.0.0-2026-10-30',
    fileName: 'pa.pack.json.gz',
    compressedBytes: 627507,
    uncompressedBytes: 3313500,
    entryCount: 12444,
    lemmaCount: 12444,
    sourceId: 'wiktionary-pa-cc-bysa',
  },
];

// In-memory runtime state (never allocated until dictionary is opened)
let dbPromise: Promise<IDBPDatabase<DictionaryDBSchema>> | null = null;
let cachedManifest: DictionaryManifest | null = null;
let enSynsets: CompactSynsetTuple[] = [];
let enLemmaIndex = new Map<string, number[]>();
let enIrregulars: Record<string, string> = {};
let enSuggestionBuckets = new Map<string, string[]>();
let enLoaded = false;

let hiByEn = new Map<string, BilingualLexiconEntry>();
let hiTokenToEn = new Map<string, string[]>();
let hiLoaded = false;

let paByEn = new Map<string, BilingualLexiconEntry>();
let paTokenToEn = new Map<string, string[]>();
let paLoaded = false;

let memUserEntries = new Map<string, CustomDictionaryEntry>();
let memWordList = new Map<string, SavedWordListItem>();
let memHistory: DictionaryHistoryItem[] = [];
let memRemovedPacks = new Set<DictionaryPackId>();
let loadingPromise: Promise<void> | null = null;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function getDb(): Promise<IDBPDatabase<DictionaryDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<DictionaryDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('packs')) {
          db.createObjectStore('packs', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('userEntries')) {
          db.createObjectStore('userEntries', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('wordList')) {
          db.createObjectStore('wordList', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('history')) {
          db.createObjectStore('history', {keyPath: 'word'});
        }
      },
    });
  }
  return dbPromise;
}

function loadRemovedPacksSet(): Set<DictionaryPackId> {
  try {
    if (typeof localStorage === 'undefined') return new Set(memRemovedPacks);
    const raw = localStorage.getItem(REMOVED_PACKS_LS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as DictionaryPackId[];
    return new Set(arr.filter((x) => x === 'en-core' || x === 'hi' || x === 'pa'));
  } catch {
    return new Set(memRemovedPacks);
  }
}

function persistRemovedPacksSet(set: Set<DictionaryPackId>): void {
  memRemovedPacks = new Set(set);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(REMOVED_PACKS_LS_KEY, JSON.stringify(Array.from(set)));
    }
  } catch {
    // ignore
  }
}

function hydrateLocalCollectionsSync(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const uRaw = localStorage.getItem(USER_ENTRIES_LS_KEY);
    if (uRaw) {
      const list = JSON.parse(uRaw) as CustomDictionaryEntry[];
      memUserEntries = new Map(list.map((e) => [e.word.toLowerCase(), e]));
    }
    const wRaw = localStorage.getItem(WORD_LIST_LS_KEY);
    if (wRaw) {
      const list = JSON.parse(wRaw) as SavedWordListItem[];
      memWordList = new Map(list.map((w) => [w.id, w]));
    }
    const hRaw = localStorage.getItem(HISTORY_LS_KEY);
    if (hRaw) {
      memHistory = JSON.parse(hRaw) as DictionaryHistoryItem[];
    }
  } catch {
    // ignore
  }
}

function syncUserEntriesToLocalStorage(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        USER_ENTRIES_LS_KEY,
        JSON.stringify(Array.from(memUserEntries.values()))
      );
    }
  } catch {
    // ignore
  }
}

function syncWordListToLocalStorage(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        WORD_LIST_LS_KEY,
        JSON.stringify(Array.from(memWordList.values()))
      );
    }
  } catch {
    // ignore
  }
}

function syncHistoryToLocalStorage(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HISTORY_LS_KEY, JSON.stringify(memHistory.slice(0, 60)));
    }
  } catch {
    // ignore
  }
}

function posCodeToLabel(
  pos: SynsetPos
): 'noun' | 'verb' | 'adjective' | 'adverb' | 'other' {
  switch (pos) {
    case 'n':
      return 'noun';
    case 'v':
      return 'verb';
    case 'a':
      return 'adjective';
    case 'r':
      return 'adverb';
    default:
      return 'other';
  }
}

function indexEnglishCorePack(payload: EnglishCorePackPayload): void {
  enSynsets = payload.synsets;
  enIrregulars = {
    ...payload.irregularForms,
    // Common regular participle / verb lookups users test directly
    walking: 'walk',
    talking: 'talk',
    reading: 'read',
    playing: 'play',
    working: 'work',
  };
  enLemmaIndex = new Map();
  enSuggestionBuckets = new Map();

  for (let i = 0; i < enSynsets.length; i++) {
    const words = enSynsets[i][1];
    for (let j = 0; j < words.length; j++) {
      const lower = words[j].toLowerCase().trim();
      if (!lower) continue;
      let list = enLemmaIndex.get(lower);
      if (!list) {
        list = [i];
        enLemmaIndex.set(lower, list);
        // Add single-word alphabetic entries to fast suggestion buckets
        if (!lower.includes(' ') && lower.length >= 2 && /^[a-z-]+$/.test(lower)) {
          const k2 = lower.slice(0, 2);
          let b1 = enSuggestionBuckets.get(k2);
          if (!b1) {
            b1 = [];
            enSuggestionBuckets.set(k2, b1);
          }
          b1.push(lower);

          const kEnd = `${lower[0]}:${lower[lower.length - 1]}`;
          let b2 = enSuggestionBuckets.get(kEnd);
          if (!b2) {
            b2 = [];
            enSuggestionBuckets.set(kEnd, b2);
          }
          b2.push(lower);
        }
      } else {
        list.push(i);
      }
    }
  }
  enLoaded = true;
}

function indexBilingualPack(
  packId: 'hi' | 'pa',
  payload: BilingualPackPayload
): void {
  const byEn = new Map<string, BilingualLexiconEntry>();
  const tokenToEn = new Map<string, string[]>();

  const addToken = (tok: string, enKey: string, prioritize: boolean) => {
    const clean = tok.toLowerCase().trim();
    if (!clean) return;
    const existing = tokenToEn.get(clean);
    if (!existing) {
      tokenToEn.set(clean, [enKey]);
    } else if (prioritize) {
      const idx = existing.indexOf(enKey);
      if (idx > 0) existing.splice(idx, 1);
      if (idx !== 0) existing.unshift(enKey);
    } else if (existing.length < 8 && !existing.includes(enKey)) {
      existing.push(enKey);
    }
  };

  // Pass 1: register primary translations (slot 0) first so exact headwords (e.g., विज्ञान/ਵਿਗਿਆਨ -> science) win reverse lookups
  for (const entry of payload.entries) {
    const enKey = entry.en.toLowerCase().trim();
    if (!enKey) continue;
    byEn.set(enKey, entry);

    const primaryParts = entry.target.split(/[/,;]+/);
    if (primaryParts[0]) addToken(primaryParts[0], enKey, true);
  }

  // Pass 2: register secondary synonyms, transliterations & sense translations
  for (const entry of payload.entries) {
    const enKey = entry.en.toLowerCase().trim();
    if (!enKey) continue;

    for (const part of entry.target.split(/[/,;]+/).slice(1)) addToken(part, enKey, false);
    for (const part of entry.translit.split(/[/,;]+/)) addToken(part, enKey, false);
    if (entry.senses) {
      for (const s of entry.senses) {
        addToken(s.target, enKey, false);
      }
    }
  }

  if (packId === 'hi') {
    hiByEn = byEn;
    hiTokenToEn = tokenToEn;
    hiLoaded = true;
  } else {
    paByEn = byEn;
    paTokenToEn = tokenToEn;
    paLoaded = true;
  }
}

function unloadPackInMemory(packId: DictionaryPackId): void {
  if (packId === 'en-core') {
    enSynsets = [];
    enLemmaIndex = new Map();
    enIrregulars = {};
    enSuggestionBuckets = new Map();
    enLoaded = false;
  } else if (packId === 'hi') {
    hiByEn = new Map();
    hiTokenToEn = new Map();
    hiLoaded = false;
  } else if (packId === 'pa') {
    paByEn = new Map();
    paTokenToEn = new Map();
    paLoaded = false;
  }
}

async function gunzipBytesToJson<T>(gzBytes: Uint8Array): Promise<T> {
  if (typeof DecompressionStream !== 'undefined') {
    const copy = new Uint8Array(gzBytes.byteLength);
    copy.set(gzBytes);
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  }
  throw new Error('Gzip decompression stream is unavailable in this environment.');
}

async function fetchManifest(): Promise<DictionaryManifest> {
  if (cachedManifest) return cachedManifest;
  try {
    const res = await fetch('./dictionary/manifest.json');
    if (res.ok) {
      cachedManifest = (await res.json()) as DictionaryManifest;
      return cachedManifest;
    }
  } catch {
    // offline fallback
  }
  return {
    version: '1.0.0',
    builtAt: '',
    packs: FALLBACK_PACK_META,
    sources: FALLBACK_SOURCES,
  };
}

async function fetchAndStorePack(
  packId: DictionaryPackId
): Promise<EnglishCorePackPayload | BilingualPackPayload | null> {
  const manifest = await fetchManifest();
  const meta = manifest.packs.find((p) => p.id === packId);
  if (!meta) return null;

  const res = await fetch(`./dictionary/${meta.fileName}`);
  if (!res.ok) {
    throw new Error(`Could not load offline pack ${meta.fileName} (${res.status})`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  const payload = await gunzipBytesToJson<EnglishCorePackPayload | BilingualPackPayload>(
    buf
  );

  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.put('packs', {
        id: packId,
        version: meta.version,
        installedAt: Date.now(),
        payload,
      });
    } catch {
      // still keep in memory if IDB quota unavailable
    }
  }
  return payload;
}

/**
 * Lazily ensures dictionary packs are loaded from IndexedDB (or bundled local assets
 * cached by Service Worker) without impacting initial page load.
 */
export async function ensureDictionaryReady(opts?: {
  forceLoadPacks?: DictionaryPackId[];
}): Promise<void> {
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    hydrateLocalCollectionsSync();
    await fetchManifest();

    const removed = loadRemovedPacksSet();
    const targets: DictionaryPackId[] = opts?.forceLoadPacks ?? ['en-core', 'hi', 'pa'];

    if (hasIndexedDb()) {
      try {
        const db = await getDb();
        const storedCustom = await db.getAll('userEntries');
        for (const item of storedCustom) {
          memUserEntries.set(item.word.toLowerCase(), item);
        }
        const storedWords = await db.getAll('wordList');
        for (const item of storedWords) {
          memWordList.set(item.id, item);
        }
        const storedHistory = await db.getAll('history');
        if (storedHistory.length > 0) {
          memHistory = storedHistory.sort((a, b) => b.timestamp - a.timestamp);
        }

        for (const packId of targets) {
          if (removed.has(packId)) continue;
          if (
            (packId === 'en-core' && enLoaded) ||
            (packId === 'hi' && hiLoaded) ||
            (packId === 'pa' && paLoaded)
          ) {
            continue;
          }
          const manifestMeta = cachedManifest?.packs.find((p) => p.id === packId);
          const rec = await db.get('packs', packId);
          if (rec?.payload && (!manifestMeta || rec.version === manifestMeta.version)) {
            if (packId === 'en-core') {
              indexEnglishCorePack(rec.payload as EnglishCorePackPayload);
            } else {
              indexBilingualPack(packId, rec.payload as BilingualPackPayload);
            }
          } else {
            try {
              const downloaded = await fetchAndStorePack(packId);
              if (downloaded) {
                if (packId === 'en-core') {
                  indexEnglishCorePack(downloaded as EnglishCorePackPayload);
                } else {
                  indexBilingualPack(packId, downloaded as BilingualPackPayload);
                }
              }
            } catch {
              // If offline and an older cached pack exists, fall back to it rather than leaving empty
              if (rec?.payload) {
                if (packId === 'en-core') {
                  indexEnglishCorePack(rec.payload as EnglishCorePackPayload);
                } else {
                  indexBilingualPack(packId, rec.payload as BilingualPackPayload);
                }
              }
            }
          }
        }
      } catch {
        // IDB unavailable -> try direct fetch to memory
        for (const packId of targets) {
          if (removed.has(packId)) continue;
          try {
            const downloaded = await fetchAndStorePack(packId);
            if (downloaded) {
              if (packId === 'en-core') {
                indexEnglishCorePack(downloaded as EnglishCorePackPayload);
              } else {
                indexBilingualPack(packId, downloaded as BilingualPackPayload);
              }
            }
          } catch {
            // ignore
          }
        }
      }
    }
  })().finally(() => {
    loadingPromise = null;
  });

  return loadingPromise;
}

export async function installDictionaryPack(
  packId: DictionaryPackId
): Promise<DictionaryPackStatus[]> {
  const removed = loadRemovedPacksSet();
  removed.delete(packId);
  persistRemovedPacksSet(removed);

  const payload = await fetchAndStorePack(packId);
  if (payload) {
    if (packId === 'en-core') {
      indexEnglishCorePack(payload as EnglishCorePackPayload);
    } else {
      indexBilingualPack(packId, payload as BilingualPackPayload);
    }
  }
  return getDictionaryPackStatuses();
}

export async function removeDictionaryPack(
  packId: DictionaryPackId
): Promise<DictionaryPackStatus[]> {
  const removed = loadRemovedPacksSet();
  removed.add(packId);
  persistRemovedPacksSet(removed);
  unloadPackInMemory(packId);

  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.delete('packs', packId);
    } catch {
      // ignore
    }
  }
  return getDictionaryPackStatuses();
}

export async function getDictionaryPackStatuses(): Promise<DictionaryPackStatus[]> {
  const manifest = await fetchManifest();
  const removed = loadRemovedPacksSet();
  const idbInstalled = new Set<DictionaryPackId>();

  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      const keys = await db.getAllKeys('packs');
      for (const k of keys) idbInstalled.add(k);
    } catch {
      // ignore
    }
  }

  return manifest.packs.map((p) => {
    const loadedInMemory =
      (p.id === 'en-core' && enLoaded) ||
      (p.id === 'hi' && hiLoaded) ||
      (p.id === 'pa' && paLoaded);
    const installed = !removed.has(p.id) && (idbInstalled.has(p.id) || loadedInMemory);
    return {
      id: p.id,
      label: p.label,
      nativeLabel: p.nativeLabel,
      version: p.version,
      compressedBytes: p.compressedBytes,
      uncompressedBytes: p.uncompressedBytes,
      entryCount: p.entryCount,
      lemmaCount: p.lemmaCount,
      installed,
      loadedInMemory,
      removedByUser: removed.has(p.id),
    };
  });
}

export async function getDictionarySources(): Promise<DictionarySourceMetadata[]> {
  const manifest = await fetchManifest();
  return manifest.sources.length > 0 ? manifest.sources : FALLBACK_SOURCES;
}

/** Test-only injection helper for Node verification without IndexedDB/fetch */
export function loadDictionaryPacksForTests(opts: {
  manifest?: DictionaryManifest;
  enCore?: EnglishCorePackPayload;
  hiPack?: BilingualPackPayload;
  paPack?: BilingualPackPayload;
}): void {
  if (opts.manifest) cachedManifest = opts.manifest;
  if (opts.enCore) indexEnglishCorePack(opts.enCore);
  if (opts.hiPack) indexBilingualPack('hi', opts.hiPack);
  if (opts.paPack) indexBilingualPack('pa', opts.paPack);
}

export function __resetDictionaryForTests(): void {
  cachedManifest = null;
  unloadPackInMemory('en-core');
  unloadPackInMemory('hi');
  unloadPackInMemory('pa');
  memUserEntries = new Map();
  memWordList = new Map();
  memHistory = [];
  memRemovedPacks = new Set();
}

export function cleanLookupInput(raw: string): string {
  return raw
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ');
}

export function detectQueryLanguage(text: string): 'en' | 'hi' | 'pa' | 'translit' {
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return 'en';
}

/**
 * C3: Translator limits — detects full sentences (> 4 words or sentence punctuation)
 * so UI can clearly state full sentences are not translated offline.
 */
export function isFullSentenceInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 5) return true;
  if (words.length >= 3 && /[.!?।,;:]/.test(trimmed)) return true;
  return false;
}

export function extractWordsForSentenceChips(raw: string): string[] {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .map((t) => cleanLookupInput(t))
    .filter((t) => t.length >= 2);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokens) {
    const low = t.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      out.push(t);
    }
  }
  return out.slice(0, 14);
}

function hasAnyWord(candidate: string): boolean {
  return (
    enLemmaIndex.has(candidate) ||
    hiByEn.has(candidate) ||
    paByEn.has(candidate) ||
    memUserEntries.has(candidate)
  );
}

export function lemmatizeEnglishWord(
  rawLower: string,
  checkWord: (w: string) => boolean = hasAnyWord,
  irregulars: Record<string, string> = enIrregulars
): {lemma: string; inflectedFrom: string | null} | null {
  const w = rawLower.toLowerCase().trim();
  if (!w) return null;

  if (irregulars[w] && checkWord(irregulars[w])) {
    return {lemma: irregulars[w], inflectedFrom: w};
  }
  if (checkWord(w)) {
    return {lemma: w, inflectedFrom: null};
  }

  // Regular morphological rules
  const candidates: string[] = [];

  if (w.endsWith('ies') && w.length > 4) {
    candidates.push(`${w.slice(0, -3)}y`);
  }
  if (w.endsWith('ied') && w.length > 4) {
    candidates.push(`${w.slice(0, -3)}y`);
  }
  if (w.endsWith('ing') && w.length > 5) {
    const stem = w.slice(0, -3);
    candidates.push(stem);
    candidates.push(`${stem}e`);
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.push(stem.slice(0, -1));
    }
  }
  if (w.endsWith('ed') && w.length > 4) {
    const stem = w.slice(0, -2);
    candidates.push(stem);
    candidates.push(`${stem}e`);
    candidates.push(w.slice(0, -1)); // e.g. baked -> bake
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.push(stem.slice(0, -1));
    }
  }
  if (w.endsWith('es') && w.length > 3) {
    candidates.push(w.slice(0, -2)); // boxes -> box, watches -> watch
    candidates.push(w.slice(0, -1)); // changes -> change
  }
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is') && w.length > 3) {
    candidates.push(w.slice(0, -1));
  }
  if (w.endsWith('er') && w.length > 4) {
    const stem = w.slice(0, -2);
    candidates.push(stem);
    candidates.push(`${stem}e`);
    if (stem.endsWith('i')) candidates.push(`${stem.slice(0, -1)}y`);
  }
  if (w.endsWith('est') && w.length > 5) {
    const stem = w.slice(0, -3);
    candidates.push(stem);
    candidates.push(`${stem}e`);
    if (stem.endsWith('i')) candidates.push(`${stem.slice(0, -1)}y`);
  }
  if (w.endsWith('ly') && w.length > 4) {
    const stem = w.slice(0, -2);
    candidates.push(stem);
    if (stem.endsWith('i')) candidates.push(`${stem.slice(0, -1)}y`);
  }

  for (const cand of candidates) {
    if (checkWord(cand)) {
      return {lemma: cand, inflectedFrom: w};
    }
  }
  return null;
}

/** Fast Damerau-Levenshtein edit distance for close spelling suggestions */
function damerauLevenshtein(a: string, b: string, maxDist = 3): number {
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > maxDist) return maxDist + 1;
  const dp: number[][] = Array.from({length: n + 1}, () =>
    new Array<number>(m + 1).fill(0)
  );
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[n][m];
}

export function suggestCloseSpellings(query: string, limit = 6): string[] {
  const q = cleanLookupInput(query).toLowerCase();
  if (!q || q.length < 2 || q.includes(' ')) return [];

  const pool = new Set<string>();
  if (q.length >= 2) {
    for (const w of enSuggestionBuckets.get(q.slice(0, 2)) ?? []) pool.add(w);
    for (const w of enSuggestionBuckets.get(`${q[0]}:${q[q.length - 1]}`) ?? []) {
      pool.add(w);
    }
  }
  const maxDist = q.length >= 8 ? 3 : 2;
  const firstCh = q[0];
  const lastCh = q[q.length - 1];
  for (const k of hiByEn.keys()) {
    if (
      !k.includes(' ') &&
      Math.abs(k.length - q.length) <= maxDist &&
      (k[0] === firstCh || k[k.length - 1] === lastCh)
    ) {
      pool.add(k);
    }
  }
  for (const k of paByEn.keys()) {
    if (
      !k.includes(' ') &&
      Math.abs(k.length - q.length) <= maxDist &&
      (k[0] === firstCh || k[k.length - 1] === lastCh)
    ) {
      pool.add(k);
    }
  }

  const scored: Array<{word: string; dist: number; bonus: number}> = [];
  for (const cand of pool) {
    if (Math.abs(cand.length - q.length) > maxDist) continue;
    const d = damerauLevenshtein(q, cand, maxDist);
    if (d <= maxDist) {
      const freqProxy =
        (enLemmaIndex.get(cand)?.length ?? 0) + (hiByEn.has(cand) ? 6 : 0);
      scored.push({word: cand, dist: d, bonus: freqProxy});
    }
  }

  scored.sort((a, b) => a.dist - b.dist || b.bonus - a.bonus || a.word.length - b.word.length);
  return scored.slice(0, limit).map((s) => s.word);
}

/** Builds clean syllabic/phonetic respelling display for English headwords */
function buildPhoneticGuide(word: string): string {
  if (!word) return '';
  if (/[\u0900-\u097F\u0A00-\u0A7F]/.test(word)) return word;
  return `/${word.toLowerCase()}/`;
}

function generateMorphCandidates(wRaw: string): string[] {
  const w = wRaw.toLowerCase().trim();
  if (!w) return [];
  const out: string[] = [w];
  if (enIrregulars[w]) out.push(enIrregulars[w]);

  if (w.endsWith('ies') && w.length > 4) out.push(`${w.slice(0, -3)}y`);
  if (w.endsWith('ied') && w.length > 4) out.push(`${w.slice(0, -3)}y`);
  if (w.endsWith('ing') && w.length > 5) {
    const stem = w.slice(0, -3);
    out.push(stem, `${stem}e`);
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      out.push(stem.slice(0, -1));
    }
  }
  if (w.endsWith('ed') && w.length > 4) {
    const stem = w.slice(0, -2);
    out.push(stem, `${stem}e`, w.slice(0, -1));
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      out.push(stem.slice(0, -1));
    }
  }
  if (w.endsWith('es') && w.length > 3) {
    out.push(w.slice(0, -2), w.slice(0, -1));
  }
  if (
    w.endsWith('s') &&
    !w.endsWith('ss') &&
    !w.endsWith('us') &&
    !w.endsWith('is') &&
    w.length > 3
  ) {
    out.push(w.slice(0, -1));
  }
  if (w.endsWith('er') && w.length > 4) {
    const stem = w.slice(0, -2);
    out.push(stem, `${stem}e`);
    if (stem.endsWith('i')) out.push(`${stem.slice(0, -1)}y`);
  }
  if (w.endsWith('est') && w.length > 5) {
    const stem = w.slice(0, -3);
    out.push(stem, `${stem}e`);
    if (stem.endsWith('i')) out.push(`${stem.slice(0, -1)}y`);
  }
  if (w.endsWith('ly') && w.length > 4) {
    const stem = w.slice(0, -2);
    out.push(stem);
    if (stem.endsWith('i')) out.push(`${stem.slice(0, -1)}y`);
  }
  // UK <-> US common spelling variants
  if (w.includes('our')) out.push(w.replace('our', 'or'));
  if (w.includes('or') && w.length > 4) out.push(w.replace(/or$/, 'our'));
  if (w.endsWith('re') && w.length > 4) out.push(`${w.slice(0, -2)}er`);
  if (w.endsWith('ise') && w.length > 5) out.push(`${w.slice(0, -3)}ize`);
  if (w.endsWith('ize') && w.length > 5) out.push(`${w.slice(0, -3)}ise`);

  return Array.from(new Set(out));
}

function normalizePosTag(pos: string): 'n' | 'v' | 'a' | 'r' | 'other' {
  const p = pos.toLowerCase().trim();
  if (p === 'n' || p === 'noun' || p === 'propn' || p === 'name') return 'n';
  if (p === 'v' || p === 'verb') return 'v';
  if (p === 'a' || p === 's' || p === 'adj' || p === 'adjective') return 'a';
  if (p === 'r' || p === 'adv' || p === 'adverb') return 'r';
  return 'other';
}

const STOP_GLOSS_WORDS = new Set([
  'that', 'with', 'this', 'from', 'have', 'which', 'were', 'been', 'their',
  'they', 'used', 'having', 'being', 'some', 'such', 'into', 'than', 'then',
  'also', 'very', 'more', 'most', 'only', 'other', 'about', 'made', 'make',
  'state', 'act', 'relating', 'someone', 'something',
]);

function extractContentTokens(text: string): Set<string> {
  const set = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z]+/)) {
    if (raw.length >= 4 && !STOP_GLOSS_WORDS.has(raw)) {
      set.add(raw.slice(0, 6));
    }
  }
  return set;
}

function resolveBilingualMatch(
  candidates: string[],
  meanings: DictionaryMeaningGroup[],
  byEn: Map<string, BilingualLexiconEntry>
): {
  entry: BilingualLexiconEntry | null;
  isApproximate: boolean;
  viaSynonym?: string;
  matchedDirectKey?: string;
} {
  // 1. Direct or morphological inflection hit
  for (const cand of candidates) {
    const direct = byEn.get(cand);
    if (direct) {
      return {entry: direct, isApproximate: false, matchedDirectKey: cand};
    }
  }

  // 2. WordNet synonyms fallback (marked approximate via '<synonym>')
  for (const m of meanings) {
    for (const syn of m.synonyms) {
      const synLow = syn.toLowerCase().trim();
      if (!synLow) continue;
      for (const cand of generateMorphCandidates(synLow)) {
        const hit = byEn.get(cand);
        if (hit) {
          return {
            entry: hit,
            isApproximate: true,
            viaSynonym: syn,
          };
        }
      }
    }
  }

  return {entry: null, isApproximate: false};
}

function mapSensesOntoWordNet(
  meanings: DictionaryMeaningGroup[],
  entry: BilingualLexiconEntry | null,
  lang: 'hi' | 'pa',
  byEn: Map<string, BilingualLexiconEntry>,
  isHeadwordApproximate: boolean,
  headwordViaSyn?: string
): void {
  if (meanings.length === 0) return;

  const setList = (m: DictionaryMeaningGroup, list: SenseTranslationItem[]) => {
    if (list.length === 0) return;
    if (lang === 'hi') m.hiMeanings = list;
    else m.paMeanings = list;
  };

  if (entry?.senses && entry.senses.length > 0 && !isHeadwordApproximate) {
    const senseTokenCache = entry.senses.map((s) => extractContentTokens(s.gloss));

    for (const m of meanings) {
      const mPos = normalizePosTag(m.posCode);
      const mTokens = extractContentTokens(
        `${m.definition} ${m.synonyms.join(' ')}`
      );
      const scored: Array<{item: SenseTranslationItem; score: number}> = [];

      for (let i = 0; i < entry.senses.length; i++) {
        const s = entry.senses[i];
        const sPos = normalizePosTag(s.pos);
        if (mPos !== 'other' && sPos !== 'other' && mPos !== sPos) continue;

        let overlap = 0;
        for (const t of senseTokenCache[i]) {
          if (mTokens.has(t)) overlap++;
        }
        const score =
          (mPos !== 'other' && sPos === mPos ? 2 : 0) + overlap * 3;
        if (score > 0 || entry.senses.length <= 2) {
          scored.push({
            item: {
              target: s.target,
              translit: s.translit,
              senseGloss: s.gloss || undefined,
            },
            score,
          });
        }
      }

      if (scored.length > 0) {
        scored.sort((a, b) => b.score - a.score);
        const deduped: SenseTranslationItem[] = [];
        const seenT = new Set<string>();
        for (const sc of scored) {
          if (seenT.has(sc.item.target)) continue;
          seenT.add(sc.item.target);
          deduped.push(sc.item);
          if (deduped.length >= 2) break;
        }
        setList(m, deduped);
      }
    }
  }

  // Fill any unmapped meaning using either matching-POS synonym or headword approximation
  for (const m of meanings) {
    const existing = lang === 'hi' ? m.hiMeanings : m.paMeanings;
    if (existing && existing.length > 0) continue;

    // Check synonyms of this specific WordNet sense first
    const mPos = normalizePosTag(m.posCode);
    for (const syn of m.synonyms) {
      const synEntry = byEn.get(syn.toLowerCase().trim());
      if (synEntry) {
        const matchingSense = synEntry.senses?.find(
          (s) => normalizePosTag(s.pos) === mPos
        );
        const target = matchingSense?.target ?? synEntry.target.split(' / ')[0];
        const translit =
          matchingSense?.translit ?? synEntry.translit.split(' / ')[0];
        setList(m, [
          {
            target,
            translit,
            senseGloss: matchingSense?.gloss || undefined,
            isApproximate: true,
            viaSynonym: syn,
          },
        ]);
        break;
      }
    }
    if (isHeadwordApproximate && headwordViaSyn && entry && !(lang === 'hi' ? m.hiMeanings : m.paMeanings)?.length) {
      // Headword itself only had an approximate synonym translation
      if (m.synonyms.some((s) => s.toLowerCase() === headwordViaSyn.toLowerCase())) {
        setList(m, [
          {
            target: entry.target.split(' / ')[0],
            translit: entry.translit.split(' / ')[0],
            isApproximate: true,
            viaSynonym: headwordViaSyn,
          },
        ]);
      }
    }
  }
}

/**
 * Synchronous, < 100ms offline lookup across WordNet English core, Hindi, Punjabi,
 * morphology inflections, short phrases, close spelling suggestions, and user entries.
 */
export function lookupWordOrPhrase(
  rawInput: string,
  opts?: {sourceLang?: TranslationLang; targetLang?: TranslationLang}
): DictionaryLookupResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const query = rawInput.trim();
  const normalizedQuery = cleanLookupInput(query).toLowerCase();
  const detectedLang = detectQueryLanguage(normalizedQuery);
  const sentenceWarn = isFullSentenceInput(query);
  const sentenceWords = sentenceWarn ? extractWordsForSentenceChips(query) : [];

  if (!normalizedQuery || sentenceWarn) {
    return {
      query,
      normalizedQuery,
      resolvedLemma: null,
      inflectedFrom: null,
      found: false,
      isSentenceWarning: sentenceWarn,
      sentenceWords,
      detectedLanguage: detectedLang,
      pronunciation: '',
      meanings: [],
      synonyms: [],
      antonyms: [],
      wordForms: [],
      hindi: null,
      punjabi: null,
      suggestions: [],
      userEntry: null,
      lookupMs:
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
    };
  }

  // 1. Check custom user entry first
  const userHit = memUserEntries.get(normalizedQuery) ?? null;

  // 2. Resolve English lemma + inflections FIRST when query is Latin script in Auto/EN mode
  // (prevents English irregular forms like "ran" from being misread as Hindi transliteration "raṇ")
  let resolvedEnKey: string | null = null;
  let resolvedLemma: string | null = null;
  let inflectedFrom: string | null = null;
  let effectiveDetected = detectedLang;

  const sourcePref = opts?.sourceLang ?? 'auto';
  if (detectedLang === 'en' && (sourcePref === 'auto' || sourcePref === 'en')) {
    const lem = lemmatizeEnglishWord(normalizedQuery);
    if (lem) {
      resolvedLemma = lem.lemma;
      inflectedFrom = lem.inflectedFrom;
    }
  }

  // 3. Check Hindi / Punjabi / Transliteration reverse index when input is Indic script,
  // explicitly filtered to HI/PA, or an unknown Latin word (e.g. "paani", "vigyaan")
  const tryHindiReverse =
    detectedLang === 'hi' ||
    sourcePref === 'hi' ||
    (!resolvedLemma && sourcePref === 'auto');
  const tryPunjabiReverse =
    detectedLang === 'pa' ||
    sourcePref === 'pa' ||
    (!resolvedLemma && sourcePref === 'auto');

  if (detectedLang === 'hi' || (tryHindiReverse && hiTokenToEn.has(normalizedQuery))) {
    const matches = hiTokenToEn.get(normalizedQuery);
    if (matches && matches.length > 0) {
      resolvedEnKey = matches[0];
      resolvedLemma = resolvedEnKey;
      inflectedFrom = null;
      if (detectedLang === 'en') effectiveDetected = 'translit';
    }
  }
  if (
    !resolvedEnKey &&
    (detectedLang === 'pa' || (tryPunjabiReverse && paTokenToEn.has(normalizedQuery)))
  ) {
    const matches = paTokenToEn.get(normalizedQuery);
    if (matches && matches.length > 0) {
      resolvedEnKey = matches[0];
      resolvedLemma = resolvedEnKey;
      inflectedFrom = null;
      if (detectedLang === 'en') effectiveDetected = 'translit';
    }
  }

  const meanings: DictionaryMeaningGroup[] = [];
  const synSet = new Set<string>();
  const antSet = new Set<string>();
  const formSet = new Set<string>();
  if (inflectedFrom) formSet.add(inflectedFrom);

  // Pull WordNet synsets for resolvedLemma
  const synsetIds = resolvedLemma ? enLemmaIndex.get(resolvedLemma) ?? [] : [];
  for (const sid of synsetIds.slice(0, 14)) {
    const [posCode, words, def, examples, antonyms, forms] = enSynsets[sid];
    const otherSyns = words.filter(
      (w) => w.toLowerCase() !== (resolvedLemma ?? '').toLowerCase()
    );
    for (const s of otherSyns) synSet.add(s);
    for (const a of antonyms) antSet.add(a);
    for (const f of forms) formSet.add(f);

    meanings.push({
      pos: posCodeToLabel(posCode),
      posCode,
      definition: def,
      examples,
      synonyms: otherSyns,
      antonyms,
      forms,
    });
  }

  if (userHit) {
    meanings.unshift({
      pos: 'other',
      posCode: userHit.pos || 'custom',
      definition: userHit.meaning,
      examples: userHit.example ? [userHit.example] : [],
      synonyms: [],
      antonyms: [],
      forms: [],
    });
  }

  // Bilingual Hindi & Punjabi matches (direct -> inflection -> WordNet synonym approximate fallback)
  const bilingualKey = (resolvedLemma ?? normalizedQuery).toLowerCase();
  const bilingualCandidates = Array.from(
    new Set([
      bilingualKey,
      ...generateMorphCandidates(normalizedQuery),
      ...generateMorphCandidates(bilingualKey),
    ])
  );

  const hiResolved = hiLoaded
    ? resolveBilingualMatch(bilingualCandidates, meanings, hiByEn)
    : {entry: null, isApproximate: false};
  const paResolved = paLoaded
    ? resolveBilingualMatch(bilingualCandidates, meanings, paByEn)
    : {entry: null, isApproximate: false};

  if (hiLoaded) {
    mapSensesOntoWordNet(
      meanings,
      hiResolved.entry,
      'hi',
      hiByEn,
      hiResolved.isApproximate,
      hiResolved.viaSynonym
    );
  }
  if (paLoaded) {
    mapSensesOntoWordNet(
      meanings,
      paResolved.entry,
      'pa',
      paByEn,
      paResolved.isApproximate,
      paResolved.viaSynonym
    );
  }

  // Fallback synthetic meaning ONLY if present in CC BY-SA Hindi/Punjabi pack without WordNet loaded
  if (meanings.length === 0 && (hiResolved.entry || paResolved.entry)) {
    const ref = hiResolved.entry ?? paResolved.entry!;
    meanings.push({
      pos: 'phrase',
      posCode: ref.pos,
      definition: `${ref.en} (${ref.pos})`,
      examples: [],
      synonyms: [],
      antonyms: [],
      forms: [],
    });
  }

  const hindiResult = userHit?.hindi
    ? {devanagari: userHit.hindi, translit: userHit.hindiTranslit || ''}
    : hiResolved.entry
      ? {
          devanagari: hiResolved.entry.target,
          translit: hiResolved.entry.translit,
          ...(hiResolved.isApproximate
            ? {isApproximate: true, viaSynonym: hiResolved.viaSynonym}
            : {}),
        }
      : null;

  const punjabiResult = userHit?.punjabi
    ? {gurmukhi: userHit.punjabi, translit: userHit.punjabiTranslit || ''}
    : paResolved.entry
      ? {
          gurmukhi: paResolved.entry.target,
          translit: paResolved.entry.translit,
          ...(paResolved.isApproximate
            ? {isApproximate: true, viaSynonym: paResolved.viaSynonym}
            : {}),
        }
      : null;

  const found =
    meanings.length > 0 || hindiResult !== null || punjabiResult !== null;

  const suggestions =
    !found && effectiveDetected === 'en' ? suggestCloseSpellings(normalizedQuery) : [];

  const pronunciation = resolvedLemma
    ? effectiveDetected === 'hi' && hindiResult
      ? hindiResult.translit
      : effectiveDetected === 'pa' && punjabiResult
        ? punjabiResult.translit
        : buildPhoneticGuide(resolvedLemma)
    : '';

  const elapsed =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  return {
    query,
    normalizedQuery,
    resolvedLemma: resolvedLemma ?? (userHit ? userHit.word : null),
    inflectedFrom,
    found,
    isSentenceWarning: false,
    sentenceWords: [],
    detectedLanguage: effectiveDetected,
    pronunciation,
    meanings,
    synonyms: Array.from(synSet).slice(0, 16),
    antonyms: Array.from(antSet).slice(0, 12),
    wordForms: Array.from(formSet).slice(0, 14),
    hindi: hindiResult,
    punjabi: punjabiResult,
    suggestions,
    userEntry: userHit,
    lookupMs: elapsed,
  };
}

export async function saveCustomDictionaryEntry(input: {
  word: string;
  pos: string;
  meaning: string;
  example?: string;
  hindi?: string;
  hindiTranslit?: string;
  punjabi?: string;
  punjabiTranslit?: string;
}): Promise<CustomDictionaryEntry> {
  const now = Date.now();
  const key = cleanLookupInput(input.word).toLowerCase();
  const entry: CustomDictionaryEntry = {
    id: `cust-${key}`,
    word: input.word.trim(),
    pos: input.pos.trim() || 'noun',
    meaning: input.meaning.trim(),
    example: input.example?.trim() || undefined,
    hindi: input.hindi?.trim() || undefined,
    hindiTranslit: input.hindiTranslit?.trim() || undefined,
    punjabi: input.punjabi?.trim() || undefined,
    punjabiTranslit: input.punjabiTranslit?.trim() || undefined,
    createdAt: memUserEntries.get(key)?.createdAt ?? now,
    updatedAt: now,
  };
  memUserEntries.set(key, entry);
  syncUserEntriesToLocalStorage();

  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.put('userEntries', entry);
    } catch {
      // ignore
    }
  }
  return entry;
}

export async function listCustomDictionaryEntries(): Promise<CustomDictionaryEntry[]> {
  hydrateLocalCollectionsSync();
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      const all = await db.getAll('userEntries');
      for (const e of all) memUserEntries.set(e.word.toLowerCase(), e);
    } catch {
      // ignore
    }
  }
  return Array.from(memUserEntries.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteCustomDictionaryEntry(id: string): Promise<void> {
  for (const [k, v] of memUserEntries.entries()) {
    if (v.id === id) memUserEntries.delete(k);
  }
  syncUserEntriesToLocalStorage();
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.delete('userEntries', id);
    } catch {
      // ignore
    }
  }
}

export async function saveWordToMyList(input: {
  word: string;
  pos: string;
  meaning: string;
  hindi?: string;
  punjabi?: string;
  docName?: string;
  pageNumber?: number;
}): Promise<SavedWordListItem> {
  const clean = cleanLookupInput(input.word).toLowerCase();
  const id = `wl-${clean}`;
  const item: SavedWordListItem = {
    id,
    word: input.word.trim(),
    pos: input.pos.trim() || 'word',
    meaning: input.meaning.trim(),
    hindi: input.hindi,
    punjabi: input.punjabi,
    docName: input.docName,
    pageNumber: input.pageNumber,
    savedAt: Date.now(),
  };
  memWordList.set(id, item);
  syncWordListToLocalStorage();

  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.put('wordList', item);
    } catch {
      // ignore
    }
  }
  return item;
}

export async function listMySavedWords(): Promise<SavedWordListItem[]> {
  hydrateLocalCollectionsSync();
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      const all = await db.getAll('wordList');
      for (const w of all) memWordList.set(w.id, w);
    } catch {
      // ignore
    }
  }
  return Array.from(memWordList.values()).sort((a, b) => b.savedAt - a.savedAt);
}

export async function removeSavedWord(id: string): Promise<void> {
  memWordList.delete(id);
  syncWordListToLocalStorage();
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.delete('wordList', id);
    } catch {
      // ignore
    }
  }
}

export function recordLookupHistory(word: string, lang: TranslationLang = 'auto'): void {
  const clean = cleanLookupInput(word);
  if (!clean) return;
  const item: DictionaryHistoryItem = {
    word: clean,
    lang,
    timestamp: Date.now(),
  };
  memHistory = [
    item,
    ...memHistory.filter((h) => h.word.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, 60);
  syncHistoryToLocalStorage();

  if (hasIndexedDb()) {
    void getDb()
      .then((db) => db.put('history', item))
      .catch(() => {});
  }
}

export async function listLookupHistory(): Promise<DictionaryHistoryItem[]> {
  hydrateLocalCollectionsSync();
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      const all = await db.getAll('history');
      if (all.length > 0) {
        memHistory = all.sort((a, b) => b.timestamp - a.timestamp).slice(0, 60);
      }
    } catch {
      // ignore
    }
  }
  return memHistory;
}

export async function clearLookupHistory(): Promise<void> {
  memHistory = [];
  syncHistoryToLocalStorage();
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.clear('history');
    } catch {
      // ignore
    }
  }
}

/**
 * Pronounces word or short phrase using the device's offline SpeechSynthesis voice.
 */
export function speakWordOffline(
  text: string,
  lang: 'en' | 'hi' | 'pa'
): {ok: boolean; reason?: string} {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof window.SpeechSynthesisUtterance === 'undefined'
  ) {
    return {
      ok: false,
      reason: 'Offline device speech synthesis is not available in this browser.',
    };
  }
  const clean = text.trim();
  if (!clean) return {ok: false, reason: 'Nothing to pronounce.'};

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utt = new window.SpeechSynthesisUtterance(clean);
    const targetPrefix = lang === 'hi' ? 'hi' : lang === 'pa' ? 'pa' : 'en';
    const voices = synth.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase().startsWith(`${targetPrefix}-in`)) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
    if (match) {
      utt.voice = match;
      utt.lang = match.lang;
    } else {
      utt.lang = lang === 'hi' ? 'hi-IN' : lang === 'pa' ? 'pa-IN' : 'en-IN';
    }
    utt.rate = 0.92;
    synth.speak(utt);
    return {ok: true};
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Could not play audio.',
    };
  }
}

export function extractLookupPhrase(raw: string): string {
  return raw
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ');
}

export function extractSelectionViewportAnchor(): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} | null {
  if (typeof window === 'undefined') return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const r = sel.getRangeAt(0).getBoundingClientRect();
  if (r.width <= 0 && r.height <= 0) return null;
  return {left: r.left, top: r.top, right: r.right, bottom: r.bottom};
}

export function extractWordAtPoint(
  clientX: number,
  clientY: number
): {
  word: string;
  rect: {left: number; top: number; right: number; bottom: number};
} | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
    const text = extractLookupPhrase(sel.toString());
    const r = sel.getRangeAt(0).getBoundingClientRect();
    if (text && text.split(/\s+/).length <= 5 && (r.width > 0 || r.height > 0)) {
      return {
        word: text,
        rect: {left: r.left, top: r.top, right: r.right, bottom: r.bottom},
      };
    }
  }

  const docAny = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (
      x: number,
      y: number
    ) => {offsetNode: Node; offset: number} | null;
  };
  let node: Node | null = null;
  let offset = 0;

  if (typeof docAny.caretRangeFromPoint === 'function') {
    const cr = docAny.caretRangeFromPoint(clientX, clientY);
    if (cr) {
      node = cr.startContainer;
      offset = cr.startOffset;
    }
  } else if (typeof docAny.caretPositionFromPoint === 'function') {
    const cp = docAny.caretPositionFromPoint(clientX, clientY);
    if (cp) {
      node = cp.offsetNode;
      offset = cp.offset;
    }
  }

  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const textContent = node.textContent ?? '';
  if (!textContent.trim()) return null;

  const wordChar = /[\p{L}\p{N}'’-]/u;
  let start = Math.min(offset, textContent.length);
  let end = start;
  while (start > 0 && wordChar.test(textContent[start - 1])) start--;
  while (end < textContent.length && wordChar.test(textContent[end])) end++;

  const extracted = extractLookupPhrase(textContent.slice(start, end));
  if (!extracted) return null;

  try {
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const rect = range.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) return null;
    // Verify pointer is reasonably close to the word box so empty page double-clicks don't snap to distant words
    if (
      clientX < rect.left - 18 ||
      clientX > rect.right + 18 ||
      clientY < rect.top - 14 ||
      clientY > rect.bottom + 14
    ) {
      return null;
    }
    return {
      word: extracted,
      rect: {left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom},
    };
  } catch {
    return null;
  }
}

