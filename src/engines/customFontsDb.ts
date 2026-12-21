import * as fontkit from 'fontkit';
import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {CustomFontFamilyId} from '../types/document';
import {
  CUSTOM_FONTS_CHANGED_EVENT,
  buildCustomFontCssFamily,
  setCustomFontBytesLoader,
  setCustomFontCatalogEntries,
  type BundledFontCatalogEntry,
} from './handwritingFontsEngine';

export type CustomFontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';

export interface StoredCustomFont {
  id: string;
  fontFamilyId: CustomFontFamilyId;
  name: string;
  fileName: string;
  cssFamily: string;
  format: CustomFontFormat;
  sizeBytes: number;
  bytes: ArrayBuffer;
  supportsDevanagari: boolean;
  supportsGurmukhi: boolean;
  ascentRatio: number;
  descentRatio: number;
  createdAt: number;
}

export interface StoredCustomFontSummary {
  id: string;
  fontFamilyId: CustomFontFamilyId;
  name: string;
  fileName: string;
  cssFamily: string;
  format: CustomFontFormat;
  sizeBytes: number;
  supportsDevanagari: boolean;
  supportsGurmukhi: boolean;
  ascentRatio: number;
  descentRatio: number;
  createdAt: number;
}

export interface BulkFontImportProgress {
  processed: number;
  total: number;
  imported: number;
  skippedDuplicate: number;
  failed: number;
  currentFile: string;
}

export interface BulkFontImportResult {
  imported: StoredCustomFontSummary[];
  skippedDuplicate: number;
  skippedUnsupported: number;
  failed: number;
  cancelled: boolean;
  lastError: string | null;
}

interface CustomFontsDBSchema extends DBSchema {
  fonts: {
    key: string;
    value: StoredCustomFont;
    indexes: {
      'by-created': number;
    };
  };
}

const DB_NAME = 'folioforge_custom_fonts_v1';
const DB_VERSION = 1;
const MAX_FONT_BYTES = 25 * 1024 * 1024; // 25 MB safety limit per font file

const hasIndexedDb = (): boolean =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

let dbPromise: Promise<IDBPDatabase<CustomFontsDBSchema>> | null = null;
const registeredFaces = new Map<string, FontFace>();
let cachedSummaries: StoredCustomFontSummary[] | null = null;
let bootPromise: Promise<StoredCustomFontSummary[]> | null = null;
let loaderWired = false;

function getDb(): Promise<IDBPDatabase<CustomFontsDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<CustomFontsDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('fonts')) {
          const store = db.createObjectStore('fonts', {keyPath: 'id'});
          store.createIndex('by-created', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

function normalizeCustomFontId(idOrFamilyId: string): string {
  const trimmed = idOrFamilyId.trim();
  if (trimmed.toLowerCase().startsWith('custom:')) {
    return trimmed.slice('custom:'.length);
  }
  return trimmed;
}

function toSummary(record: StoredCustomFont): StoredCustomFontSummary {
  return {
    id: record.id,
    fontFamilyId: record.fontFamilyId,
    name: record.name,
    fileName: record.fileName,
    cssFamily: record.cssFamily,
    format: record.format,
    sizeBytes: record.sizeBytes,
    supportsDevanagari: record.supportsDevanagari,
    supportsGurmukhi: record.supportsGurmukhi,
    ascentRatio: record.ascentRatio,
    descentRatio: record.descentRatio,
    createdAt: record.createdAt,
  };
}

function toCatalogEntry(
  record: StoredCustomFontSummary
): BundledFontCatalogEntry {
  const scripts: string[] = ['Latin'];
  if (record.supportsDevanagari) scripts.push('Devanagari (Hindi)');
  if (record.supportsGurmukhi) scripts.push('Gurmukhi (Punjabi)');

  const fallbackParts: string[] = [];
  if (!record.supportsDevanagari) {
    fallbackParts.push('Hindi falls back to Kalam / Noto Sans Devanagari');
  }
  if (!record.supportsGurmukhi) {
    fallbackParts.push('Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi');
  }

  return {
    id: record.fontFamilyId,
    label: record.name,
    shortLabel:
      record.name.length > 18 ? `${record.name.slice(0, 16).trim()}…` : record.name,
    category: 'custom',
    cssFamily: buildCustomFontCssFamily(record.cssFamily),
    canvasFontName: record.cssFamily,
    previewSample: `Imported ${record.format.toUpperCase()} font · Stored offline`,
    scriptCoverage: `${scripts.join(' + ')} · ${record.format.toUpperCase()}`,
    fallbackNote:
      fallbackParts.length > 0
        ? `${fallbackParts.join('; ')}.`
        : 'Covers Latin, Devanagari, and Gurmukhi.',
    ascentRatio: record.ascentRatio || 0.95,
    descentRatio: record.descentRatio || 0.25,
    recommendedSizeRatio: 0.62,
    packageName: `imported/${record.fileName}`,
    version: record.format.toUpperCase(),
    license: 'User-Imported',
    attribution: 'Imported by you and stored permanently offline in this browser.',
    supportsRealBold: true,
    supportsDevanagari: record.supportsDevanagari,
    supportsGurmukhi: record.supportsGurmukhi,
    latinWoff2: '',
    isCustom: true,
    customFontId: record.id,
    format: record.format,
    fileName: record.fileName,
    sizeBytes: record.sizeBytes,
    createdAt: record.createdAt,
  };
}

function emitCustomFontsChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(CUSTOM_FONTS_CHANGED_EVENT));
  }
}

function publishSummaries(
  summaries: StoredCustomFontSummary[],
  emit = true
): void {
  cachedSummaries = summaries;
  setCustomFontCatalogEntries(summaries.map(toCatalogEntry));
  if (emit) {
    emitCustomFontsChanged();
  }
}

export function isSupportedFontFileName(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.trim().toLowerCase();
  return ext === 'ttf' || ext === 'otf' || ext === 'woff' || ext === 'woff2';
}

export function detectFontFormat(
  fileName: string,
  bytes: Uint8Array
): CustomFontFormat | null {
  if (bytes.byteLength >= 4) {
    const b0 = bytes[0];
    const b1 = bytes[1];
    const b2 = bytes[2];
    const b3 = bytes[3];
    const tag = String.fromCharCode(b0, b1, b2, b3);
    if (tag === 'wOF2') return 'woff2';
    if (tag === 'wOFF') return 'woff';
    if (tag === 'OTTO') return 'otf';
    if (
      (b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00) ||
      tag === 'true' ||
      tag === 'typ1'
    ) {
      return 'ttf';
    }
  }
  const ext = fileName.split('.').pop()?.trim().toLowerCase();
  if (ext === 'ttf' || ext === 'otf' || ext === 'woff' || ext === 'woff2') {
    return ext;
  }
  return null;
}

function cleanDisplayNameFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.(ttf|otf|woff2?)$/i, '');
  const spaced = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return 'Imported Font';
  return spaced.slice(0, 64);
}

interface ParsedFontMetadata {
  name?: string;
  supportsDevanagari: boolean;
  supportsGurmukhi: boolean;
  ascentRatio: number;
  descentRatio: number;
}

function inspectFontMetadata(bytes: Uint8Array): ParsedFontMetadata {
  const fallback: ParsedFontMetadata = {
    supportsDevanagari: false,
    supportsGurmukhi: false,
    ascentRatio: 0.95,
    descentRatio: 0.25,
  };
  try {
    const fk = fontkit as unknown as {
      create?: (buf: Uint8Array) => {
        fullName?: string;
        familyName?: string;
        unitsPerEm?: number;
        ascent?: number;
        descent?: number;
        hasGlyphForCodePoint?: (cp: number) => boolean;
      };
    };
    if (typeof fk?.create !== 'function') return fallback;
    const parsed = fk.create(bytes);
    if (!parsed) return fallback;

    const upm =
      typeof parsed.unitsPerEm === 'number' && parsed.unitsPerEm > 0
        ? parsed.unitsPerEm
        : 1000;
    const rawAscent =
      typeof parsed.ascent === 'number' && parsed.ascent > 0
        ? parsed.ascent / upm
        : 0.95;
    const rawDescent =
      typeof parsed.descent === 'number'
        ? Math.abs(parsed.descent) / upm
        : 0.25;

    const hasDevanagari =
      typeof parsed.hasGlyphForCodePoint === 'function'
        ? parsed.hasGlyphForCodePoint(0x0915) &&
          parsed.hasGlyphForCodePoint(0x0928)
        : false;
    const hasGurmukhi =
      typeof parsed.hasGlyphForCodePoint === 'function'
        ? parsed.hasGlyphForCodePoint(0x0a15) &&
          parsed.hasGlyphForCodePoint(0x0a38)
        : false;

    const metaName = (parsed.fullName || parsed.familyName || '').trim();
    const usableName =
      metaName && metaName.length >= 2 && metaName.length <= 64
        ? metaName
        : undefined;

    return {
      name: usableName,
      supportsDevanagari: Boolean(hasDevanagari),
      supportsGurmukhi: Boolean(hasGurmukhi),
      ascentRatio: Math.max(0.5, Math.min(1.6, Number(rawAscent.toFixed(3)))),
      descentRatio: Math.max(0.1, Math.min(1.0, Number(rawDescent.toFixed(3)))),
    };
  } catch {
    return fallback;
  }
}

/**
 * Adds a FontFace to document.fonts. When `eagerLoad` is false (used on startup
 * when hundreds of fonts are stored), the browser lazily decodes each font only
 * when text actually uses it — keeping startup instant even with 550+ fonts.
 */
async function registerFontFaceInBrowser(
  cssFamily: string,
  bytes: ArrayBuffer,
  eagerLoad = true
): Promise<FontFace> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
    throw new Error('Browser FontFace API is unavailable.');
  }
  const existing = registeredFaces.get(cssFamily);
  if (existing) {
    if (eagerLoad && existing.status !== 'loaded') {
      await existing.load();
    }
    return existing;
  }
  // Pass a slice copy so IndexedDB / caller retains detached-safe bytes
  const face = new FontFace(cssFamily, bytes.slice(0));
  if (eagerLoad) {
    const loaded = await face.load();
    document.fonts.add(loaded);
    registeredFaces.set(cssFamily, loaded);
    return loaded;
  }
  document.fonts.add(face);
  registeredFaces.set(cssFamily, face);
  return face;
}

function unregisterFontFaceFromBrowser(cssFamily: string): void {
  const face = registeredFaces.get(cssFamily);
  if (!face) return;
  try {
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.delete(face);
    }
  } catch {
    // ignore
  }
  registeredFaces.delete(cssFamily);
}

function ensureBytesLoaderWired(): void {
  if (loaderWired) return;
  loaderWired = true;
  setCustomFontBytesLoader(async (customFontId) => {
    return getCustomFontBytes(customFontId);
  });
}

async function syncRegistryFromDb(): Promise<StoredCustomFontSummary[]> {
  if (!hasIndexedDb()) return [];
  ensureBytesLoaderWired();
  const db = await getDb();
  const summaries: StoredCustomFontSummary[] = [];

  // Stream records via cursor so we don't hold 550+ giant ArrayBuffers in RAM simultaneously
  const tx = db.transaction('fonts', 'readonly');
  let cursor = await tx.store.index('by-created').openCursor(null, 'prev');
  while (cursor) {
    const rec = cursor.value;
    try {
      if (rec.bytes && !registeredFaces.has(rec.cssFamily)) {
        // Lazy registration keeps app boot instantaneous even with 550+ fonts
        await registerFontFaceInBrowser(rec.cssFamily, rec.bytes, false);
      }
    } catch {
      // Skip registering a corrupted record without crashing app boot
    }
    summaries.push(toSummary(rec));
    cursor = await cursor.continue();
  }
  await tx.done;

  publishSummaries(summaries, true);
  return summaries;
}

export function loadAndRegisterAllCustomFonts(): Promise<StoredCustomFontSummary[]> {
  if (!bootPromise) {
    bootPromise = syncRegistryFromDb().catch(() => {
      bootPromise = null;
      return [];
    });
  }
  return bootPromise;
}

export async function listCustomFonts(): Promise<StoredCustomFontSummary[]> {
  if (!hasIndexedDb()) return [];
  if (cachedSummaries) {
    return [...cachedSummaries];
  }
  return loadAndRegisterAllCustomFonts();
}

export async function getCustomFontBytes(
  idOrFamilyId: string
): Promise<Uint8Array | null> {
  if (!hasIndexedDb()) return null;
  const id = normalizeCustomFontId(idOrFamilyId);
  const db = await getDb();
  const rec = await db.get('fonts', id);
  if (!rec || !rec.bytes) return null;
  return new Uint8Array(rec.bytes.slice(0));
}

function generateCustomFontId(name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'font';
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `${slug}-${ts}${rand}`;
}

async function prepareAndSaveSingleFont(
  file: File,
  opts?: {displayName?: string; eagerValidate?: boolean}
): Promise<StoredCustomFontSummary> {
  if (!file || file.size === 0) {
    throw new Error('The selected font file is empty.');
  }
  if (file.size > MAX_FONT_BYTES) {
    throw new Error('Font file is larger than 25 MB. Choose a smaller font file.');
  }

  const rawBuffer = await file.arrayBuffer();
  const u8 = new Uint8Array(rawBuffer);
  const format = detectFontFormat(file.name, u8);
  if (!format) {
    throw new Error(
      `Unsupported font format for "${file.name}". Please import a .ttf, .otf, .woff, or .woff2 file.`
    );
  }

  const meta = inspectFontMetadata(u8);
  const resolvedName = (
    opts?.displayName?.trim() ||
    meta.name ||
    cleanDisplayNameFromFileName(file.name)
  ).slice(0, 64);

  const id = generateCustomFontId(resolvedName);
  const fontFamilyId: CustomFontFamilyId = `custom:${id}`;
  const cssFamily = `ff-custom-${id}`;

  // Single imports validate eagerly; bulk imports register lazily so 550 files import fast
  const eager = opts?.eagerValidate !== false;
  try {
    await registerFontFaceInBrowser(cssFamily, rawBuffer, eager);
  } catch (err) {
    unregisterFontFaceFromBrowser(cssFamily);
    throw new Error(
      `Could not load "${file.name}" as a valid font (${err instanceof Error ? err.message : 'invalid binary'}).`
    );
  }

  const record: StoredCustomFont = {
    id,
    fontFamilyId,
    name: resolvedName,
    fileName: file.name,
    cssFamily,
    format,
    sizeBytes: rawBuffer.byteLength,
    bytes: rawBuffer.slice(0),
    supportsDevanagari: meta.supportsDevanagari,
    supportsGurmukhi: meta.supportsGurmukhi,
    ascentRatio: meta.ascentRatio,
    descentRatio: meta.descentRatio,
    createdAt: Date.now(),
  };

  try {
    ensureBytesLoaderWired();
    const db = await getDb();
    await db.put('fonts', record);
  } catch (err) {
    unregisterFontFaceFromBrowser(cssFamily);
    throw new Error(
      `Failed to save "${resolvedName}" permanently (${err instanceof Error ? err.message : 'storage error'}).`
    );
  }

  return toSummary(record);
}

export async function importCustomFontFile(
  file: File,
  opts?: {displayName?: string}
): Promise<StoredCustomFontSummary> {
  if (!hasIndexedDb()) {
    throw new Error('Offline storage (IndexedDB) is not available in this browser.');
  }
  const summary = await prepareAndSaveSingleFont(file, {
    ...opts,
    eagerValidate: true,
  });

  // Incremental O(1) cache update — never rescans all stored fonts
  const base = cachedSummaries ? [...cachedSummaries] : await loadAndRegisterAllCustomFonts();
  const next = [summary, ...base.filter((item) => item.id !== summary.id)];
  bootPromise = Promise.resolve(next);
  publishSummaries(next, true);
  return summary;
}

/**
 * Bulk imports hundreds of font files (e.g. 550 files or an entire Fonts folder)
 * with duplicate skipping, lazy FontFace registration, UI-yielding batches, and
 * a single batched registry refresh instead of O(N^2) IndexedDB rescans.
 */
export async function importCustomFontFilesBulk(
  files: File[],
  opts?: {
    signal?: AbortSignal;
    onProgress?: (progress: BulkFontImportProgress) => void;
  }
): Promise<BulkFontImportResult> {
  if (!hasIndexedDb()) {
    throw new Error('Offline storage (IndexedDB) is not available in this browser.');
  }

  const fontFiles = files.filter((f) => isSupportedFontFileName(f.name));
  const skippedUnsupported = files.length - fontFiles.length;

  const existing = cachedSummaries
    ? [...cachedSummaries]
    : await loadAndRegisterAllCustomFonts();
  const seenKey = new Set<string>(
    existing.map((f) => `${f.fileName.toLowerCase()}::${f.sizeBytes}`)
  );

  const imported: StoredCustomFontSummary[] = [];
  let skippedDuplicate = 0;
  let failed = 0;
  let lastError: string | null = null;
  let cancelled = false;

  const workingList = [...existing];
  const EMIT_EVERY = 25;

  for (let i = 0; i < fontFiles.length; i += 1) {
    if (opts?.signal?.aborted) {
      cancelled = true;
      break;
    }

    const file = fontFiles[i];
    const dedupeKey = `${file.name.toLowerCase()}::${file.size}`;
    if (seenKey.has(dedupeKey)) {
      skippedDuplicate += 1;
    } else {
      try {
        const saved = await prepareAndSaveSingleFont(file, {
          eagerValidate: false,
        });
        seenKey.add(dedupeKey);
        imported.push(saved);
        workingList.unshift(saved);
      } catch (err) {
        failed += 1;
        lastError =
          err instanceof Error
            ? err.message
            : `Could not import "${file.name}".`;
      }
    }

    opts?.onProgress?.({
      processed: i + 1,
      total: fontFiles.length,
      imported: imported.length,
      skippedDuplicate,
      failed,
      currentFile: file.name,
    });

    if ((i + 1) % EMIT_EVERY === 0) {
      bootPromise = Promise.resolve([...workingList]);
      publishSummaries([...workingList], true);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    } else if ((i + 1) % 5 === 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }

  bootPromise = Promise.resolve([...workingList]);
  publishSummaries([...workingList], true);

  return {
    imported,
    skippedDuplicate,
    skippedUnsupported,
    failed,
    cancelled,
    lastError,
  };
}

export async function deleteCustomFont(idOrFamilyId: string): Promise<void> {
  if (!hasIndexedDb()) return;
  const id = normalizeCustomFontId(idOrFamilyId);
  const db = await getDb();
  const existing = await db.get('fonts', id);
  await db.delete('fonts', id);
  if (existing) {
    unregisterFontFaceFromBrowser(existing.cssFamily);
  }
  const base = cachedSummaries ?? (await loadAndRegisterAllCustomFonts());
  const next = base.filter((item) => item.id !== id);
  bootPromise = Promise.resolve(next);
  publishSummaries(next, true);
}

export async function clearAllCustomFonts(): Promise<void> {
  if (!hasIndexedDb()) return;
  const db = await getDb();
  if (cachedSummaries) {
    for (const item of cachedSummaries) {
      unregisterFontFaceFromBrowser(item.cssFamily);
    }
  }
  await db.clear('fonts');
  registeredFaces.clear();
  bootPromise = Promise.resolve([]);
  publishSummaries([], true);
}

export function subscribeCustomFonts(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  window.addEventListener(CUSTOM_FONTS_CHANGED_EVENT, listener);
  return () => {
    window.removeEventListener(CUSTOM_FONTS_CHANGED_EVENT, listener);
  };
}
