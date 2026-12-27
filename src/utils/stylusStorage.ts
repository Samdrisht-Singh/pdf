import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  NotebookInkStroke,
  StylusSettings,
  StylusStroke,
  StylusTool,
} from '../types/document';
import {sanitizeHexColor} from './notebookTheme';

const STYLUS_SETTINGS_KEY = 'folioforge_stylus_settings_v1';
const STYLUS_DOC_PREFIX = 'folioforge_stylus_ink_v1::';
const STYLUS_DB_NAME = 'folioforge_stylus_ink_db_v1';
const STYLUS_DB_VERSION = 1;
const STYLUS_STORE_NAME = 'doc_strokes';

interface StylusDocRecord {
  docKey: string;
  strokes: StylusStroke[];
  updatedAt: number;
}

interface StylusInkDBSchema extends DBSchema {
  [STYLUS_STORE_NAME]: {
    key: string;
    value: StylusDocRecord;
  };
}

export interface StylusSaveResult {
  ok: boolean;
  error?: string;
}

export interface StylusSaveError {
  scope: 'ink' | 'settings' | 'migration';
  docKey?: string;
  message: string;
  rawError: unknown;
  at: number;
}

type StylusSaveErrorListener = (error: StylusSaveError) => void;

const saveErrorListeners = new Set<StylusSaveErrorListener>();
const memDocCache = new Map<string, StylusStroke[]>();
const hydratedDocKeys = new Set<string>();
const migratedDocKeys = new Set<string>();
const writeQueues = new Map<string, Promise<StylusSaveResult>>();
let dbPromise: Promise<IDBPDatabase<StylusInkDBSchema>> | null = null;
let allKeysMigrationPromise: Promise<void> | null = null;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';
}

function getLocalStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : typeof globalThis !== 'undefined'
        ? (globalThis as {localStorage?: Storage}).localStorage
        : undefined;
  } catch {
    return undefined;
  }
}

function formatStorageErrorMessage(
  err: unknown,
  scope: 'ink' | 'settings' | 'migration'
): string {
  const errName = err instanceof Error ? err.name : '';
  const errMsg = err instanceof Error ? err.message : String(err ?? '');
  const isQuota =
    errName === 'QuotaExceededError' ||
    errName === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    /quota|storage.*full|disk.*full/i.test(errMsg);
  const isBlocked =
    errName === 'SecurityError' ||
    errName === 'InvalidStateError' ||
    /blocked|denied|private|restricted/i.test(errMsg);

  if (scope === 'migration') {
    if (isQuota) {
      return 'Storage is full — older ink strokes were kept in legacy storage and could not be migrated yet.';
    }
    if (isBlocked) {
      return 'Browser storage is blocked — older ink strokes remain in legacy storage.';
    }
    return `Could not migrate older ink strokes to IndexedDB (${errMsg || 'unknown error'}). Legacy data was kept safe.`;
  }

  if (scope === 'settings') {
    if (isQuota) return 'Storage is full — pen settings could not be saved.';
    if (isBlocked) return 'Browser storage is blocked — pen settings could not be saved.';
    return `Could not save pen settings (${errMsg || 'unknown error'}).`;
  }

  if (isQuota) {
    return 'Storage is full — your ink could not be saved. Free up device storage or export a backup PDF.';
  }
  if (isBlocked) {
    return 'Browser storage is unavailable (private mode or blocked) — your ink may be lost when closing this tab.';
  }
  return `Ink could not be saved (${errMsg || 'unknown storage error'}). Export a backup PDF to avoid losing work.`;
}

function emitSaveError(
  scope: 'ink' | 'settings' | 'migration',
  rawError: unknown,
  docKey?: string
): string {
  const message = formatStorageErrorMessage(rawError, scope);
  const payload: StylusSaveError = {
    scope,
    docKey,
    message,
    rawError,
    at: Date.now(),
  };
  for (const listener of saveErrorListeners) {
    try {
      listener(payload);
    } catch {
      // Never break storage flow because a UI subscriber threw
    }
  }
  return message;
}

export function subscribeStylusSaveError(
  listener: StylusSaveErrorListener
): () => void {
  saveErrorListeners.add(listener);
  return () => {
    saveErrorListeners.delete(listener);
  };
}

function getInkDb(): Promise<IDBPDatabase<StylusInkDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<StylusInkDBSchema>(STYLUS_DB_NAME, STYLUS_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STYLUS_STORE_NAME)) {
          db.createObjectStore(STYLUS_STORE_NAME, {keyPath: 'docKey'});
        }
      },
      blocked() {
        emitSaveError(
          'ink',
          new Error('IndexedDB upgrade blocked by another open tab.')
        );
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export const DEFAULT_STYLUS_SETTINGS: StylusSettings = {
  tool: 'pen',
  color: '#141b29',
  highlighterColor: '#fde047',
  width: 2.8,
  highlighterWidth: 18,
  eraserRadius: 16,
  palmRejection: true,
  fingerDraws: false,
  shapeStraighten: true,
  autoActivateOnPen: false,
};

const VALID_STYLUS_TOOLS: StylusTool[] = [
  'pen',
  'pencil',
  'highlighter',
  'eraser-stroke',
  'eraser-area',
  'lasso',
  'laser',
];

function safeStorageGet(key: string): string | null {
  try {
    const store = getLocalStorage();
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): StylusSaveResult {
  try {
    const store = getLocalStorage();
    if (!store) {
      return {ok: false, error: 'Browser storage is unavailable.'};
    }
    store.setItem(key, value);
    return {ok: true};
  } catch (err) {
    const error = formatStorageErrorMessage(err, 'settings');
    return {ok: false, error};
  }
}

function safeStorageRemove(key: string): void {
  try {
    const store = getLocalStorage();
    if (store) store.removeItem(key);
  } catch {
    // Removal after confirmed IDB write is best-effort
  }
}

export function sanitizeStylusSettings(
  raw: Partial<StylusSettings> | null | undefined
): StylusSettings {
  const src = raw ?? {};
  return {
    tool: VALID_STYLUS_TOOLS.includes(src.tool as StylusTool)
      ? (src.tool as StylusTool)
      : DEFAULT_STYLUS_SETTINGS.tool,
    color: sanitizeHexColor(src.color, DEFAULT_STYLUS_SETTINGS.color),
    highlighterColor: sanitizeHexColor(
      src.highlighterColor,
      DEFAULT_STYLUS_SETTINGS.highlighterColor
    ),
    width:
      typeof src.width === 'number' && Number.isFinite(src.width)
        ? Math.max(1, Math.min(20, Number(src.width.toFixed(1))))
        : DEFAULT_STYLUS_SETTINGS.width,
    highlighterWidth:
      typeof src.highlighterWidth === 'number' &&
      Number.isFinite(src.highlighterWidth)
        ? Math.max(8, Math.min(36, Math.round(src.highlighterWidth)))
        : DEFAULT_STYLUS_SETTINGS.highlighterWidth,
    eraserRadius:
      typeof src.eraserRadius === 'number' && Number.isFinite(src.eraserRadius)
        ? Math.max(8, Math.min(40, Math.round(src.eraserRadius)))
        : DEFAULT_STYLUS_SETTINGS.eraserRadius,
    palmRejection:
      typeof src.palmRejection === 'boolean'
        ? src.palmRejection
        : DEFAULT_STYLUS_SETTINGS.palmRejection,
    fingerDraws:
      typeof src.fingerDraws === 'boolean'
        ? src.fingerDraws
        : DEFAULT_STYLUS_SETTINGS.fingerDraws,
    shapeStraighten:
      typeof src.shapeStraighten === 'boolean'
        ? src.shapeStraighten
        : DEFAULT_STYLUS_SETTINGS.shapeStraighten,
    selectionMode:
      src.selectionMode === 'rect' || src.selectionMode === 'lasso'
        ? src.selectionMode
        : 'lasso',
    mouseSmoothing:
      typeof src.mouseSmoothing === 'boolean' ? src.mouseSmoothing : false,
    autoActivateOnPen:
      typeof src.autoActivateOnPen === 'boolean'
        ? src.autoActivateOnPen
        : DEFAULT_STYLUS_SETTINGS.autoActivateOnPen,
  };
}

export function loadStylusSettings(): StylusSettings {
  const raw = safeStorageGet(STYLUS_SETTINGS_KEY);
  if (!raw) return {...DEFAULT_STYLUS_SETTINGS};
  try {
    return sanitizeStylusSettings(JSON.parse(raw) as Partial<StylusSettings>);
  } catch {
    return {...DEFAULT_STYLUS_SETTINGS};
  }
}

export function saveStylusSettings(settings: StylusSettings): StylusSaveResult {
  const res = safeStorageSet(
    STYLUS_SETTINGS_KEY,
    JSON.stringify(sanitizeStylusSettings(settings))
  );
  if (!res.ok) {
    emitSaveError('settings', new Error(res.error || 'Settings save failed'));
  }
  return res;
}

function sanitizeStroke(raw: unknown): StylusStroke | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<StylusStroke>;
  if (
    typeof s.id !== 'string' ||
    typeof s.pageNumber !== 'number' ||
    !Array.isArray(s.points) ||
    s.points.length === 0
  ) {
    return null;
  }
  const tool =
    s.tool === 'pencil' || s.tool === 'highlighter' ? s.tool : 'pen';
  const surface = s.surface === 'notebook' ? 'notebook' : 'pdf';
  const points = (s.points as unknown[])
    .filter(
      (pt): pt is {x: number; y: number; p?: number; t?: number} =>
        Boolean(pt) &&
        typeof pt === 'object' &&
        typeof (pt as {x?: unknown}).x === 'number' &&
        typeof (pt as {y?: unknown}).y === 'number' &&
        Number.isFinite((pt as {x: number}).x) &&
        Number.isFinite((pt as {y: number}).y)
    )
    .map((pt) => ({
      x: pt.x,
      y: pt.y,
      p:
        typeof pt.p === 'number' && Number.isFinite(pt.p)
          ? Math.max(0.05, Math.min(1, pt.p))
          : 0.5,
      ...(typeof pt.t === 'number' ? {t: pt.t} : {}),
    }));
  if (points.length === 0) return null;

  return {
    id: s.id,
    pageNumber: Math.max(1, Math.round(s.pageNumber)),
    surface,
    tool,
    color: sanitizeHexColor(s.color, '#141b29'),
    width:
      typeof s.width === 'number' && Number.isFinite(s.width)
        ? Math.max(0.8, Math.min(40, s.width))
        : tool === 'highlighter'
          ? 18
          : 2.8,
    opacity:
      typeof s.opacity === 'number' && Number.isFinite(s.opacity)
        ? Math.max(0.1, Math.min(1, s.opacity))
        : tool === 'highlighter'
          ? 0.46
          : tool === 'pencil'
            ? 0.68
            : 0.96,
    points,
    anchor:
      s.anchor &&
      typeof s.anchor.blockId === 'string' &&
      typeof s.anchor.refBlockW === 'number' &&
      typeof s.anchor.refBlockH === 'number'
        ? {
            blockId: s.anchor.blockId,
            textSnippet:
              typeof s.anchor.textSnippet === 'string'
                ? s.anchor.textSnippet
                : undefined,
            refBlockW: s.anchor.refBlockW,
            refBlockH: s.anchor.refBlockH,
          }
        : undefined,
    shapeKind: s.shapeKind,
    hiddenByConversionId:
      typeof s.hiddenByConversionId === 'string'
        ? s.hiddenByConversionId
        : undefined,
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
  };
}

function parseLegacyLocalStorageStrokes(docKey: string): StylusStroke[] {
  const raw = safeStorageGet(`${STYLUS_DOC_PREFIX}${docKey}`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeStroke)
      .filter((s): s is StylusStroke => s !== null);
  } catch {
    return [];
  }
}

function mergeStrokesById(
  primary: StylusStroke[],
  secondary: StylusStroke[]
): {merged: StylusStroke[]; addedFromSecondary: boolean} {
  if (secondary.length === 0) {
    return {merged: primary, addedFromSecondary: false};
  }
  const seen = new Set(primary.map((s) => s.id));
  const next = primary.slice();
  let added = false;
  for (const s of secondary) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    next.push(s);
    added = true;
  }
  return {merged: next, addedFromSecondary: added};
}

function mergeLegacyNotebookStrokes(
  loaded: StylusStroke[],
  legacyNotebookStrokes?: NotebookInkStroke[]
): {merged: StylusStroke[]; added: boolean} {
  if (!legacyNotebookStrokes || legacyNotebookStrokes.length === 0) {
    return {merged: loaded, added: false};
  }
  const existingIds = new Set(loaded.map((s) => s.id));
  const next = loaded.slice();
  let added = false;
  for (const legacy of legacyNotebookStrokes) {
    if (existingIds.has(legacy.id) || legacy.points.length < 2) continue;
    existingIds.add(legacy.id);
    next.push({
      id: legacy.id,
      pageNumber: legacy.pageNumber,
      surface: 'notebook',
      tool: 'pen',
      color: sanitizeHexColor(legacy.color, '#1d4ed8'),
      width: Math.max(1.5, legacy.width || 2.2),
      opacity: 0.96,
      points: legacy.points.map((pt) => ({x: pt.x, y: pt.y, p: 0.55})),
      createdAt: Date.now(),
    });
    added = true;
  }
  return {merged: next, added};
}

function enqueueDocWrite(
  docKey: string,
  task: () => Promise<StylusSaveResult>
): Promise<StylusSaveResult> {
  const prev = writeQueues.get(docKey) ?? Promise.resolve({ok: true});
  const next = prev.catch(() => ({ok: true})).then(task);
  writeQueues.set(docKey, next);
  return next.finally(() => {
    if (writeQueues.get(docKey) === next) {
      writeQueues.delete(docKey);
    }
  });
}

async function putDocRecordInIdb(
  docKey: string,
  strokes: StylusStroke[]
): Promise<void> {
  const db = await getInkDb();
  const tx = db.transaction(STYLUS_STORE_NAME, 'readwrite');
  await tx.store.put({
    docKey,
    strokes,
    updatedAt: Date.now(),
  });
  await tx.done;
}

async function migrateSingleLegacyKeyToIdb(docKey: string): Promise<void> {
  if (!docKey || !hasIndexedDb() || migratedDocKeys.has(docKey)) return;
  const lsKey = `${STYLUS_DOC_PREFIX}${docKey}`;
  const raw = safeStorageGet(lsKey);
  if (raw === null) {
    migratedDocKeys.add(docKey);
    return;
  }

  let legacyStrokes: StylusStroke[];
  try {
    const parsed = JSON.parse(raw);
    legacyStrokes = Array.isArray(parsed)
      ? parsed.map(sanitizeStroke).filter((s): s is StylusStroke => s !== null)
      : [];
  } catch {
    // Do not wipe unparseable legacy data silently; warn user and leave it untouched
    emitSaveError(
      'migration',
      new Error('Legacy ink entry was unreadable JSON and was left untouched.'),
      docKey
    );
    return;
  }

  try {
    const db = await getInkDb();
    const existingRec = await db.get(STYLUS_STORE_NAME, docKey);
    const existingStrokes = Array.isArray(existingRec?.strokes)
      ? existingRec.strokes
          .map(sanitizeStroke)
          .filter((s): s is StylusStroke => s !== null)
      : [];

    const {merged} = mergeStrokesById(existingStrokes, legacyStrokes);
    // Write to IndexedDB and wait for full transaction commit BEFORE deleting localStorage key
    await putDocRecordInIdb(docKey, merged);
    memDocCache.set(docKey, merged);
    hydratedDocKeys.add(docKey);
    migratedDocKeys.add(docKey);
    safeStorageRemove(lsKey);
  } catch (err) {
    emitSaveError('migration', err, docKey);
  }
}

/**
 * One-shot lossless migration of every legacy `localStorage` stylus ink entry
 * into IndexedDB. Each legacy key is only removed after its IDB write commits.
 */
export function migrateLegacyLocalStorageInkToIdb(
  docKey?: string
): Promise<void> {
  if (!hasIndexedDb()) return Promise.resolve();
  if (docKey) {
    return migrateSingleLegacyKeyToIdb(docKey);
  }
  if (allKeysMigrationPromise) return allKeysMigrationPromise;

  allKeysMigrationPromise = (async () => {
    const store = getLocalStorage();
    if (!store) return;
    const keys: string[] = [];
    try {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k && k.startsWith(STYLUS_DOC_PREFIX)) {
          keys.push(k.slice(STYLUS_DOC_PREFIX.length));
        }
      }
    } catch {
      return;
    }
    for (const key of keys) {
      await migrateSingleLegacyKeyToIdb(key);
    }
  })().finally(() => {
    allKeysMigrationPromise = null;
  });

  return allKeysMigrationPromise;
}

/**
 * Loads autosaved stylus strokes asynchronously from IndexedDB, first running
 * lossless migration from any legacy localStorage key and merging any legacy
 * NotebookInkStroke entries without duplication.
 */
export async function loadDocumentStylusStrokesAsync(
  docKey: string,
  legacyNotebookStrokes?: NotebookInkStroke[]
): Promise<StylusStroke[]> {
  if (!docKey) return [];

  if (!hasIndexedDb()) {
    const syncLoaded = loadDocumentStylusStrokes(docKey, legacyNotebookStrokes);
    return syncLoaded;
  }

  await migrateSingleLegacyKeyToIdb(docKey);

  let loaded: StylusStroke[] = [];
  try {
    const db = await getInkDb();
    const rec = await db.get(STYLUS_STORE_NAME, docKey);
    if (rec && Array.isArray(rec.strokes)) {
      loaded = rec.strokes
        .map(sanitizeStroke)
        .filter((s): s is StylusStroke => s !== null);
    }
  } catch (err) {
    emitSaveError('ink', err, docKey);
    // Fall back to any cached or still-present legacy strokes so nothing looks deleted
    const cached = memDocCache.get(docKey) ?? [];
    const legacyLs = parseLegacyLocalStorageStrokes(docKey);
    loaded = mergeStrokesById(cached, legacyLs).merged;
  }

  const {merged, added} = mergeLegacyNotebookStrokes(
    loaded,
    legacyNotebookStrokes
  );
  memDocCache.set(docKey, merged);
  hydratedDocKeys.add(docKey);

  if (added) {
    void saveDocumentStylusStrokes(docKey, merged);
  }

  return merged;
}

/**
 * Synchronous read helper for in-memory hydrated state, legacy localStorage fallback,
 * and headless Node test suites where IndexedDB is unavailable.
 */
export function loadDocumentStylusStrokes(
  docKey: string,
  legacyNotebookStrokes?: NotebookInkStroke[]
): StylusStroke[] {
  if (!docKey) return [];

  let base: StylusStroke[] = [];
  if (!hasIndexedDb()) {
    base = parseLegacyLocalStorageStrokes(docKey);
  } else if (hydratedDocKeys.has(docKey)) {
    base = (memDocCache.get(docKey) ?? []).slice();
  } else {
    const cached = memDocCache.get(docKey) ?? [];
    const legacyLs = parseLegacyLocalStorageStrokes(docKey);
    base = mergeStrokesById(cached, legacyLs).merged;
  }

  const {merged} = mergeLegacyNotebookStrokes(base, legacyNotebookStrokes);
  return merged;
}

/**
 * Persists stylus strokes for a document to IndexedDB (with serialized per-document
 * writes). Emits save errors to subscribers and returns `{ok, error}` instead of
 * silently swallowing failures. Falls back to localStorage strictly when IndexedDB
 * is unavailable (e.g., headless Node tests).
 */
export function saveDocumentStylusStrokes(
  docKey: string,
  strokes: StylusStroke[]
): Promise<StylusSaveResult> {
  if (!docKey) return Promise.resolve({ok: true});

  const snapshot = strokes.slice();
  memDocCache.set(docKey, snapshot);
  hydratedDocKeys.add(docKey);

  if (!hasIndexedDb()) {
    try {
      const store = getLocalStorage();
      if (!store) {
        const msg = emitSaveError(
          'ink',
          new Error('Browser storage is unavailable.'),
          docKey
        );
        return Promise.resolve({ok: false, error: msg});
      }
      store.setItem(`${STYLUS_DOC_PREFIX}${docKey}`, JSON.stringify(snapshot));
      return Promise.resolve({ok: true});
    } catch (err) {
      const msg = emitSaveError('ink', err, docKey);
      return Promise.resolve({ok: false, error: msg});
    }
  }

  return enqueueDocWrite(docKey, async () => {
    try {
      // Ensure any unmigrated localStorage data for this docKey is preserved first
      if (!migratedDocKeys.has(docKey)) {
        const legacyLs = parseLegacyLocalStorageStrokes(docKey);
        if (legacyLs.length > 0) {
          await migrateSingleLegacyKeyToIdb(docKey);
        } else {
          migratedDocKeys.add(docKey);
        }
      }
      await putDocRecordInIdb(docKey, snapshot);
      return {ok: true};
    } catch (err) {
      const msg = emitSaveError('ink', err, docKey);
      return {ok: false, error: msg};
    }
  });
}

export function __resetStylusMemoryCacheForTests(): void {
  memDocCache.clear();
  hydratedDocKeys.clear();
  migratedDocKeys.clear();
  writeQueues.clear();
}

export interface StylusHistoryState {
  strokes: StylusStroke[];
  undoStack: StylusStroke[][];
  redoStack: StylusStroke[][];
}

export const EMPTY_STYLUS_HISTORY: StylusHistoryState = {
  strokes: [],
  undoStack: [],
  redoStack: [],
};

const MAX_UNDO_DEPTH = 60;

export function commitStylusChange(
  history: StylusHistoryState,
  nextStrokes: StylusStroke[]
): StylusHistoryState {
  return {
    strokes: nextStrokes,
    undoStack: [...history.undoStack.slice(-(MAX_UNDO_DEPTH - 1)), history.strokes],
    redoStack: [],
  };
}

export function undoStylusHistory(
  history: StylusHistoryState
): StylusHistoryState {
  if (history.undoStack.length === 0) return history;
  const previous = history.undoStack[history.undoStack.length - 1];
  return {
    strokes: previous,
    undoStack: history.undoStack.slice(0, -1),
    redoStack: [...history.redoStack.slice(-(MAX_UNDO_DEPTH - 1)), history.strokes],
  };
}

export function redoStylusHistory(
  history: StylusHistoryState
): StylusHistoryState {
  if (history.redoStack.length === 0) return history;
  const next = history.redoStack[history.redoStack.length - 1];
  return {
    strokes: next,
    undoStack: [...history.undoStack.slice(-(MAX_UNDO_DEPTH - 1)), history.strokes],
    redoStack: history.redoStack.slice(0, -1),
  };
}
