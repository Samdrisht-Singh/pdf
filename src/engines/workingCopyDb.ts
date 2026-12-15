import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  NotebookCustomTheme,
  NotebookDocState,
  OriginalPageReflowShift,
  OriginalPdfRecord,
  PdfAnnotation,
  SnapshotItemCounts,
  StorageQuotaStatus,
  StudyNotebook,
  StylusStroke,
  TextEditHistoryEntry,
  WorkingCopyBackupBundle,
  WorkingCopyRecord,
  WorkingCopySnapshot,
  WorkingCopySnapshotPayload,
  WorkingCopyStudyProgress,
} from '../types/document';
import {EMPTY_NOTEBOOK_DOC_STATE} from '../utils/notebookTheme';
import {computeSha256InWorker} from './computeWorkerClient';
import {
  exportVaultFoldersSnapshot,
  importVaultFoldersSnapshot,
} from './vaultDb';

interface WorkingCopyDBSchema extends DBSchema {
  originals: {
    key: string;
    value: OriginalPdfRecord;
  };
  copies: {
    key: string;
    value: WorkingCopyRecord;
    indexes: {
      'by-hash': string;
      'by-updated': number;
    };
  };
  snapshots: {
    key: string;
    value: WorkingCopySnapshot;
    indexes: {
      'by-copy': string;
      'by-hash': string;
      'by-created': number;
    };
  };
}

const DB_NAME = 'folioforge_working_copies_v1';
const DB_VERSION = 1;
const MAX_SNAPSHOTS_PER_COPY = 40;

// In-memory fallback strictly for headless Node tests where global indexedDB does not exist
const hasIndexedDb = () =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

const memOriginals = new Map<string, OriginalPdfRecord>();
const memCopies = new Map<string, WorkingCopyRecord>();
const memSnapshots = new Map<string, WorkingCopySnapshot>();

let dbPromise: Promise<IDBPDatabase<WorkingCopyDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<WorkingCopyDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<WorkingCopyDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('originals')) {
          db.createObjectStore('originals', {keyPath: 'contentHash'});
        }
        if (!db.objectStoreNames.contains('copies')) {
          const store = db.createObjectStore('copies', {keyPath: 'id'});
          store.createIndex('by-hash', 'contentHash');
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          const store = db.createObjectStore('snapshots', {keyPath: 'id'});
          store.createIndex('by-copy', 'copyId');
          store.createIndex('by-hash', 'contentHash');
          store.createIndex('by-created', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

export function __resetInMemoryWorkingCopiesForTests(): void {
  memOriginals.clear();
  memCopies.clear();
  memSnapshots.clear();
}

// ============================================================================
// SHA-256 CONTENT HASHING (Web Crypto + Pure-JS Offline Fallback)
// ============================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256PureJs(bytes: Uint8Array): string {
  const bitLen = bytes.length * 8;
  const withOne = bytes.length + 1;
  const padZeroBytes = (56 - (withOne % 64) + 64) % 64;
  const totalLen = withOne + padZeroBytes + 8;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  view.setUint32(totalLen - 8, hi, false);
  view.setUint32(totalLen - 4, lo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Computes exact SHA-256 hex digest of PDF bytes to match returning documents
 * reliably even if the file was renamed on disk.
 */
export async function computePdfSha256(bytes: Uint8Array): Promise<string> {
  // Offload large PDF hashing (>= 256 KB) to the offline Web Worker so the main thread never stalls
  if (bytes.byteLength >= 256 * 1024) {
    const workerDigest = await computeSha256InWorker(bytes);
    if (workerDigest) return workerDigest;
  }

  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.subtle.digest === 'function'
  ) {
    try {
      const digest = await crypto.subtle.digest(
        'SHA-256',
        bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
          ? (bytes.buffer as ArrayBuffer)
          : bytes.slice().buffer
      );
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback to pure JS implementation
    }
  }
  return sha256PureJs(bytes);
}

// ============================================================================
// CLONING & DEFAULT PAYLOAD HELPERS
// ============================================================================

export function createEmptyStudyProgress(): WorkingCopyStudyProgress {
  return {
    lastPage: 1,
    bookmarks: [],
    pagesVisited: [1],
    totalStudySeconds: 0,
  };
}

function cloneJson<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function extractSnapshotPayload(
  copy: WorkingCopySnapshotPayload
): WorkingCopySnapshotPayload {
  return {
    annotations: cloneJson(copy.annotations ?? []),
    stylusStrokes: cloneJson(copy.stylusStrokes ?? []),
    notebookDocState: cloneJson(
      copy.notebookDocState ?? {...EMPTY_NOTEBOOK_DOC_STATE}
    ),
    notebookTheme: copy.notebookTheme ? cloneJson(copy.notebookTheme) : undefined,
    studyNotebooks: cloneJson(copy.studyNotebooks ?? []),
    studyProgress: cloneJson(copy.studyProgress ?? createEmptyStudyProgress()),
    textEditHistory: cloneJson(copy.textEditHistory ?? []),
    ...(copy.pageReflowShifts
      ? {pageReflowShifts: cloneJson(copy.pageReflowShifts)}
      : {}),
    ...(copy.pageIds ? {pageIds: copy.pageIds.slice()} : {}),
  };
}

export function computePayloadItemCounts(
  payload: Partial<WorkingCopySnapshotPayload> | null | undefined
): SnapshotItemCounts {
  const annotations = payload?.annotations ?? [];
  const stylusStrokes = payload?.stylusStrokes ?? [];
  const nb = payload?.notebookDocState;
  const studyNotebooks = payload?.studyNotebooks ?? [];
  const textEditHistory = payload?.textEditHistory ?? [];

  const pdfAnnotations = annotations.length;
  const highlights = annotations.filter(
    (a) => a.tool === 'highlight' || a.tool === 'underline' || a.tool === 'strikethrough'
  ).length;
  const pdfTextEdits = annotations.filter(
    (a) => a.tool === 'textEdit' || a.tool === 'text' || a.tool === 'table'
  ).length;
  const notebookInlineEdits = Object.values(nb?.notebookTextEdits ?? {}).filter(
    (v) => typeof v === 'string' && v.trim().length > 0
  ).length;
  const notebookTableCount =
    Object.values(nb?.notebookTables ?? {}).reduce(
      (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
      0
    ) +
    Object.values(nb?.notebookPageTables ?? {}).reduce(
      (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
      0
    );
  const inlineTextEdits =
    pdfTextEdits +
    notebookInlineEdits +
    notebookTableCount +
    (pdfTextEdits === 0 && notebookInlineEdits === 0 && notebookTableCount === 0
      ? textEditHistory.filter(
          (h) => h.action !== 'reset-line' && h.action !== 'reset-page'
        ).length
      : 0);

  const notebookInkCount = (nb?.inkStrokes ?? []).length;
  const totalStylus = stylusStrokes.length + notebookInkCount;

  const pdfNoteAnnotations = annotations.filter((a) => a.tool === 'note').length;
  const nbStickyCount = (nb?.stickyNotes ?? []).length;
  const stickyNotes = nbStickyCount + pdfNoteAnnotations;

  const marginNotes = Object.values(nb?.marginNotes ?? {}).filter(
    (v) => typeof v === 'string' && v.trim().length > 0
  ).length;

  const cornellCues =
    Object.values(nb?.cornellCues ?? {}).filter(
      (v) => typeof v === 'string' && v.trim().length > 0
    ).length +
    Object.values(nb?.cornellSummaries ?? {}).filter(
      (v) => typeof v === 'string' && v.trim().length > 0
    ).length;

  const notebookPageBlockCount = Object.values(
    nb?.notebookPageBlocks ?? {}
  ).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);

  const notebookPageDiagramCount = Object.values(
    nb?.notebookPageDiagrams ?? {}
  ).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);

  const studyNotebookItems = studyNotebooks.reduce((sum, snb) => {
    const entries = snb.entries?.length ?? 0;
    const blocks = snb.blocks?.length ?? 0;
    const canvasCount =
      (snb.canvasState?.items?.length ?? 0) +
      (snb.canvasState?.strokes?.length ?? 0);
    const postIts = snb.cornellPostIts?.length ?? 0;
    const cornellInk = snb.cornellStrokes?.length ?? 0;
    const sketchContent = (snb.sketchPages ?? []).reduce(
      (s, p) => s + p.strokes.length + p.textBoxes.length + p.images.length,
      0
    );
    const hasSummary = snb.summary?.trim().length ? 1 : 0;
    const itemSum =
      entries + blocks + canvasCount + postIts + cornellInk + sketchContent + hasSummary;
    return sum + Math.max(itemSum, 0);
  }, 0);

  // Non-overlapping summary buckets
  const markups = pdfAnnotations + notebookInlineEdits + notebookTableCount + notebookPageDiagramCount;
  const ink = totalStylus;
  const notes =
    marginNotes +
    nbStickyCount +
    cornellCues +
    notebookPageBlockCount +
    studyNotebookItems;
  const total =
    markups +
    ink +
    notes +
    (pdfTextEdits === 0 && notebookInlineEdits === 0 && notebookTableCount === 0
      ? inlineTextEdits
      : 0);

  return {
    pdfAnnotations,
    highlights,
    inlineTextEdits,
    stylusStrokes: totalStylus,
    stickyNotes,
    marginNotes,
    cornellCues,
    studyNotebooks: studyNotebookItems,
    markups,
    ink,
    notes,
    total,
  };
}

function countNotesInPayload(payload: WorkingCopySnapshotPayload): number {
  return computePayloadItemCounts(payload).notes;
}

// ============================================================================
// IMMUTABLE ORIGINAL PDF STORE
// ============================================================================

/**
 * Ensures the original uploaded PDF bytes are stored read-only/immutable by
 * SHA-256 content hash. Never overwrites existing original bytes.
 */
export async function ensureImmutableOriginalPdf(
  bytes: Uint8Array,
  originalName: string
): Promise<{record: OriginalPdfRecord; isReturning: boolean}> {
  const contentHash = await computePdfSha256(bytes);

  if (!hasIndexedDb()) {
    const existing = memOriginals.get(contentHash);
    if (existing) {
      return {
        record: {...existing, bytes: existing.bytes.slice()},
        isReturning: true,
      };
    }
    const created: OriginalPdfRecord = {
      contentHash,
      originalName,
      byteLength: bytes.byteLength,
      bytes: bytes.slice(), // immutable copy
      createdAt: Date.now(),
    };
    memOriginals.set(contentHash, created);
    return {record: {...created, bytes: created.bytes.slice()}, isReturning: false};
  }

  const db = await getDb();
  const existing = await db.get('originals', contentHash);
  if (existing) {
    return {
      record: {...existing, bytes: existing.bytes.slice()},
      isReturning: true,
    };
  }
  const created: OriginalPdfRecord = {
    contentHash,
    originalName,
    byteLength: bytes.byteLength,
    bytes: bytes.slice(),
    createdAt: Date.now(),
  };
  await db.put('originals', created);
  return {record: {...created, bytes: created.bytes.slice()}, isReturning: false};
}

export async function getOriginalPdfByHash(
  contentHash: string
): Promise<OriginalPdfRecord | null> {
  if (!hasIndexedDb()) {
    const found = memOriginals.get(contentHash);
    return found ? {...found, bytes: found.bytes.slice()} : null;
  }
  const db = await getDb();
  const found = await db.get('originals', contentHash);
  return found ? {...found, bytes: found.bytes.slice()} : null;
}

// ============================================================================
// WORKING COPIES CRUD (Create, List, Autosave, Duplicate, Rename, Delete)
// ============================================================================

export async function listWorkingCopiesForHash(
  contentHash: string
): Promise<WorkingCopyRecord[]> {
  if (!hasIndexedDb()) {
    return Array.from(memCopies.values())
      .filter((c) => c.contentHash === contentHash)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const db = await getDb();
  const list = await db.getAllFromIndex('copies', 'by-hash', contentHash);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function listAllWorkingCopies(): Promise<WorkingCopyRecord[]> {
  if (!hasIndexedDb()) {
    return Array.from(memCopies.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const db = await getDb();
  const list = await db.getAll('copies');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getWorkingCopyById(
  id: string
): Promise<WorkingCopyRecord | null> {
  if (!hasIndexedDb()) {
    return memCopies.get(id) ?? null;
  }
  const db = await getDb();
  return (await db.get('copies', id)) ?? null;
}

export async function createWorkingCopy(opts: {
  contentHash: string;
  fileName: string;
  name?: string;
  initialPayload?: Partial<WorkingCopySnapshotPayload>;
  mutatedPdfBytes?: Uint8Array;
}): Promise<WorkingCopyRecord> {
  const now = Date.now();
  const existing = await listWorkingCopiesForHash(opts.contentHash);
  const defaultName =
    opts.name?.trim() ||
    (existing.length === 0 ? 'My Copy' : `Copy ${existing.length + 1}`);

  const record: WorkingCopyRecord = {
    id: `wcopy-${now}-${Math.random().toString(36).slice(2, 7)}`,
    contentHash: opts.contentHash,
    name: defaultName,
    fileName: opts.fileName,
    createdAt: now,
    updatedAt: now,
    annotations: cloneJson(opts.initialPayload?.annotations ?? []),
    stylusStrokes: cloneJson(opts.initialPayload?.stylusStrokes ?? []),
    notebookDocState: cloneJson(
      opts.initialPayload?.notebookDocState ?? {...EMPTY_NOTEBOOK_DOC_STATE}
    ),
    notebookTheme: opts.initialPayload?.notebookTheme
      ? cloneJson(opts.initialPayload.notebookTheme)
      : undefined,
    studyNotebooks: cloneJson(opts.initialPayload?.studyNotebooks ?? []),
    studyProgress: cloneJson(
      opts.initialPayload?.studyProgress ?? createEmptyStudyProgress()
    ),
    textEditHistory: cloneJson(opts.initialPayload?.textEditHistory ?? []),
    ...(opts.initialPayload?.pageReflowShifts
      ? {pageReflowShifts: cloneJson(opts.initialPayload.pageReflowShifts)}
      : {}),
    ...(opts.initialPayload?.pageIds
      ? {pageIds: opts.initialPayload.pageIds.slice()}
      : {}),
    ...(opts.mutatedPdfBytes
      ? {mutatedPdfBytes: opts.mutatedPdfBytes.slice()}
      : {}),
  };

  if (!hasIndexedDb()) {
    memCopies.set(record.id, record);
    return record;
  }

  const db = await getDb();
  await db.put('copies', record);
  return record;
}

/**
 * Resolves a PDF upload/open: preserves immutable original bytes by SHA-256,
 * matches any returning copies, or creates the initial "My Copy" automatically.
 */
export async function resolveWorkingCopyForPdf(
  bytes: Uint8Array,
  fileName: string,
  seed?: Partial<WorkingCopySnapshotPayload>
): Promise<{
  contentHash: string;
  originalBytes: Uint8Array;
  activeCopy: WorkingCopyRecord;
  allCopies: WorkingCopyRecord[];
  matchedExisting: boolean;
}> {
  const {record: orig} = await ensureImmutableOriginalPdf(bytes, fileName);
  const existingCopies = await listWorkingCopiesForHash(orig.contentHash);

  if (existingCopies.length > 0) {
    return {
      contentHash: orig.contentHash,
      originalBytes: orig.bytes,
      activeCopy: existingCopies[0],
      allCopies: existingCopies,
      matchedExisting: true,
    };
  }

  const fresh = await createWorkingCopy({
    contentHash: orig.contentHash,
    fileName,
    name: 'My Copy',
    initialPayload: seed,
  });

  return {
    contentHash: orig.contentHash,
    originalBytes: orig.bytes,
    activeCopy: fresh,
    allCopies: [fresh],
    matchedExisting: false,
  };
}

/**
 * Autosaves editable working copy state into IndexedDB without touching the
 * immutable original PDF bytes.
 */
export async function saveWorkingCopyPatch(
  copyId: string,
  patch: Partial<{
    name: string;
    annotations: PdfAnnotation[];
    stylusStrokes: StylusStroke[];
    notebookDocState: NotebookDocState;
    notebookTheme?: NotebookCustomTheme;
    studyNotebooks: StudyNotebook[];
    studyProgress: WorkingCopyStudyProgress;
    textEditHistory: TextEditHistoryEntry[];
    pageReflowShifts?: Record<number, OriginalPageReflowShift[]>;
    pageIds?: string[];
    mutatedPdfBytes?: Uint8Array;
  }>
): Promise<WorkingCopyRecord | null> {
  const existing = await getWorkingCopyById(copyId);
  if (!existing) return null;

  const useIdb = hasIndexedDb();
  const updated: WorkingCopyRecord = {
    ...existing,
    ...(patch.name !== undefined ? {name: patch.name.trim() || existing.name} : {}),
    ...(patch.annotations !== undefined
      ? {annotations: useIdb ? patch.annotations : patch.annotations.slice()}
      : {}),
    ...(patch.stylusStrokes !== undefined
      ? {stylusStrokes: useIdb ? patch.stylusStrokes : patch.stylusStrokes.slice()}
      : {}),
    ...(patch.notebookDocState !== undefined
      ? {
          notebookDocState: useIdb
            ? patch.notebookDocState
            : {...patch.notebookDocState},
        }
      : {}),
    ...(patch.notebookTheme !== undefined
      ? {
          notebookTheme: useIdb
            ? patch.notebookTheme
            : patch.notebookTheme
              ? {...patch.notebookTheme}
              : undefined,
        }
      : {}),
    ...(patch.studyNotebooks !== undefined
      ? {
          studyNotebooks: useIdb
            ? patch.studyNotebooks
            : patch.studyNotebooks.slice(),
        }
      : {}),
    ...(patch.studyProgress !== undefined
      ? {
          studyProgress: useIdb
            ? patch.studyProgress
            : {...patch.studyProgress},
        }
      : {}),
    ...(patch.textEditHistory !== undefined
      ? {
          textEditHistory: useIdb
            ? patch.textEditHistory
            : patch.textEditHistory.slice(),
        }
      : {}),
    ...(patch.pageReflowShifts !== undefined
      ? {
          pageReflowShifts: useIdb
            ? patch.pageReflowShifts
            : cloneJson(patch.pageReflowShifts),
        }
      : {}),
    ...(patch.pageIds !== undefined ? {pageIds: patch.pageIds.slice()} : {}),
    ...(patch.mutatedPdfBytes !== undefined
      ? {mutatedPdfBytes: patch.mutatedPdfBytes?.slice()}
      : {}),
    updatedAt: Date.now(),
  };

  if (!useIdb) {
    memCopies.set(updated.id, updated);
    return updated;
  }

  const db = await getDb();
  await db.put('copies', updated);
  return updated;
}

export async function duplicateWorkingCopy(
  copyId: string,
  newName?: string
): Promise<WorkingCopyRecord | null> {
  const src = await getWorkingCopyById(copyId);
  if (!src) return null;
  return createWorkingCopy({
    contentHash: src.contentHash,
    fileName: src.fileName,
    name: newName?.trim() || `${src.name} (Copy)`,
    initialPayload: extractSnapshotPayload(src),
    mutatedPdfBytes: src.mutatedPdfBytes,
  });
}

export async function renameWorkingCopy(
  copyId: string,
  newName: string
): Promise<WorkingCopyRecord | null> {
  const trimmed = newName.trim();
  if (!trimmed) return null;
  return saveWorkingCopyPatch(copyId, {name: trimmed});
}

export async function deleteWorkingCopy(copyId: string): Promise<void> {
  if (!hasIndexedDb()) {
    memCopies.delete(copyId);
    for (const [sid, snap] of memSnapshots.entries()) {
      if (snap.copyId === copyId) memSnapshots.delete(sid);
    }
    return;
  }
  const db = await getDb();
  const snaps = await db.getAllFromIndex('snapshots', 'by-copy', copyId);
  const tx = db.transaction(['copies', 'snapshots'], 'readwrite');
  await tx.objectStore('copies').delete(copyId);
  for (const s of snaps) {
    await tx.objectStore('snapshots').delete(s.id);
  }
  await tx.done;
}

// ============================================================================
// SNAPSHOT VERSION HISTORY & RESTORE
// ============================================================================

export async function listSnapshotsForCopy(
  copyId: string
): Promise<WorkingCopySnapshot[]> {
  if (!hasIndexedDb()) {
    return Array.from(memSnapshots.values())
      .filter((s) => s.copyId === copyId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  const db = await getDb();
  const list = await db.getAllFromIndex('snapshots', 'by-copy', copyId);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function createWorkingCopySnapshot(
  copyId: string,
  label?: string
): Promise<WorkingCopySnapshot | null> {
  const copy = await getWorkingCopyById(copyId);
  if (!copy) return null;

  const now = Date.now();
  const payload = extractSnapshotPayload(copy);
  const counts = computePayloadItemCounts(payload);
  const snap: WorkingCopySnapshot = {
    id: `snap-${now}-${Math.random().toString(36).slice(2, 7)}`,
    copyId: copy.id,
    contentHash: copy.contentHash,
    label:
      label?.trim() ||
      `Snapshot ${new Date(now).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`,
    createdAt: now,
    annotationCount: counts.markups,
    strokeCount: counts.ink,
    noteCount: counts.notes,
    textEditCount: counts.inlineTextEdits,
    payload,
  };

  if (!hasIndexedDb()) {
    memSnapshots.set(snap.id, snap);
    const existing = await listSnapshotsForCopy(copyId);
    if (existing.length > MAX_SNAPSHOTS_PER_COPY) {
      for (const old of existing.slice(MAX_SNAPSHOTS_PER_COPY)) {
        memSnapshots.delete(old.id);
      }
    }
    return snap;
  }

  const db = await getDb();
  await db.put('snapshots', snap);

  // Prune oldest snapshots beyond retention cap to save storage
  const existing = await listSnapshotsForCopy(copyId);
  if (existing.length > MAX_SNAPSHOTS_PER_COPY) {
    const tx = db.transaction('snapshots', 'readwrite');
    for (const old of existing.slice(MAX_SNAPSHOTS_PER_COPY)) {
      await tx.store.delete(old.id);
    }
    await tx.done;
  }

  return snap;
}

export async function deleteWorkingCopySnapshot(snapshotId: string): Promise<void> {
  if (!hasIndexedDb()) {
    memSnapshots.delete(snapshotId);
    return;
  }
  const db = await getDb();
  await db.delete('snapshots', snapshotId);
}

export async function getWorkingCopySnapshotById(
  snapshotId: string
): Promise<WorkingCopySnapshot | null> {
  if (!hasIndexedDb()) {
    return memSnapshots.get(snapshotId) ?? null;
  }
  const db = await getDb();
  return (await db.get('snapshots', snapshotId)) ?? null;
}

/**
 * Restores a snapshot onto its working copy. Optionally flushes live state
 * first, then automatically saves a safety snapshot of the pre-restore state
 * so restoration is always reversible and never drops live edits.
 */
export async function restoreWorkingCopySnapshot(
  snapshotId: string,
  liveStateBeforeRestore?: Partial<WorkingCopySnapshotPayload>
): Promise<WorkingCopyRecord | null> {
  const snap = await getWorkingCopySnapshotById(snapshotId);
  if (!snap) return null;

  // Flush live state into the working copy BEFORE creating the auto-backup
  if (liveStateBeforeRestore) {
    await saveWorkingCopyPatch(snap.copyId, liveStateBeforeRestore);
  }

  // Automatic pre-restore safety snapshot capturing live state accurately
  await createWorkingCopySnapshot(
    snap.copyId,
    `Auto-backup before restoring "${snap.label}"`
  );

  return saveWorkingCopyPatch(snap.copyId, extractSnapshotPayload(snap.payload));
}

// ============================================================================
// JSON BACKUP & RESTORE
// ============================================================================

export async function exportWorkingCopiesBackupJson(
  contentHashFilter?: string
): Promise<string> {
  const allCopies = contentHashFilter
    ? await listWorkingCopiesForHash(contentHashFilter)
    : await listAllWorkingCopies();

  const snapshots: WorkingCopySnapshot[] = [];
  for (const c of allCopies) {
    const copySnaps = await listSnapshotsForCopy(c.id);
    snapshots.push(...copySnaps);
  }

  const strippedCopies = allCopies.map((c) => {
    const {mutatedPdfBytes: _omit, ...rest} = c;
    return rest;
  });

  const {vaultFolders, fileFolderMap} = await exportVaultFoldersSnapshot();

  const bundle: WorkingCopyBackupBundle = {
    schemaVersion: 1,
    app: 'FolioForge',
    exportedAt: Date.now(),
    copies: strippedCopies,
    snapshots,
    ...(vaultFolders.length > 0 ? {vaultFolders} : {}),
    ...(Object.keys(fileFolderMap).length > 0 ? {fileFolderMap} : {}),
  };
  return JSON.stringify(bundle, null, 2);
}

export async function importWorkingCopiesBackupJson(
  jsonText: string
): Promise<{importedCopies: number; importedSnapshots: number}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON backup file.');
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as Partial<WorkingCopyBackupBundle>).app !== 'FolioForge' ||
    !Array.isArray((parsed as Partial<WorkingCopyBackupBundle>).copies)
  ) {
    throw new Error('Unrecognized FolioForge working copy backup format.');
  }

  const bundle = parsed as WorkingCopyBackupBundle;
  let importedCopies = 0;
  let importedSnapshots = 0;

  if (!hasIndexedDb()) {
    for (const copy of bundle.copies) {
      if (!copy?.id || !copy?.contentHash) continue;
      memCopies.set(copy.id, {
        ...copy,
        updatedAt: copy.updatedAt || Date.now(),
        createdAt: copy.createdAt || Date.now(),
        annotations: copy.annotations ?? [],
        stylusStrokes: copy.stylusStrokes ?? [],
        notebookDocState: copy.notebookDocState ?? {...EMPTY_NOTEBOOK_DOC_STATE},
        studyNotebooks: copy.studyNotebooks ?? [],
        studyProgress: copy.studyProgress ?? createEmptyStudyProgress(),
        textEditHistory: copy.textEditHistory ?? [],
      });
      importedCopies++;
    }
    for (const snap of bundle.snapshots ?? []) {
      if (!snap?.id || !snap?.copyId) continue;
      memSnapshots.set(snap.id, snap);
      importedSnapshots++;
    }
    await importVaultFoldersSnapshot(bundle.vaultFolders, bundle.fileFolderMap);
    return {importedCopies, importedSnapshots};
  }

  const db = await getDb();
  const tx = db.transaction(['copies', 'snapshots'], 'readwrite');
  for (const copy of bundle.copies) {
    if (!copy?.id || !copy?.contentHash) continue;
    await tx.objectStore('copies').put({
      ...copy,
      updatedAt: copy.updatedAt || Date.now(),
      createdAt: copy.createdAt || Date.now(),
      annotations: copy.annotations ?? [],
      stylusStrokes: copy.stylusStrokes ?? [],
      notebookDocState: copy.notebookDocState ?? {...EMPTY_NOTEBOOK_DOC_STATE},
      studyNotebooks: copy.studyNotebooks ?? [],
      studyProgress: copy.studyProgress ?? createEmptyStudyProgress(),
      textEditHistory: copy.textEditHistory ?? [],
    });
    importedCopies++;
  }
  for (const snap of bundle.snapshots ?? []) {
    if (!snap?.id || !snap?.copyId) continue;
    await tx.objectStore('snapshots').put(snap);
    importedSnapshots++;
  }
  await tx.done;

  await importVaultFoldersSnapshot(bundle.vaultFolders, bundle.fileFolderMap);

  return {importedCopies, importedSnapshots};
}

// ============================================================================
// PERSISTENT STORAGE & QUOTA MONITORING
// ============================================================================

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    const already =
      typeof navigator.storage.persisted === 'function'
        ? await navigator.storage.persisted()
        : false;
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getWorkingCopyStorageStatus(): Promise<StorageQuotaStatus> {
  let originalCount = 0;
  let copyCount = 0;
  let snapshotCount = 0;
  let estimatedLocalBytes = 0;

  if (!hasIndexedDb()) {
    originalCount = memOriginals.size;
    copyCount = memCopies.size;
    snapshotCount = memSnapshots.size;
    for (const o of memOriginals.values()) estimatedLocalBytes += o.byteLength;
  } else {
    const db = await getDb();
    const [origs, copies, snaps] = await Promise.all([
      db.getAll('originals'),
      db.getAll('copies'),
      db.getAll('snapshots'),
    ]);
    originalCount = origs.length;
    copyCount = copies.length;
    snapshotCount = snaps.length;
    estimatedLocalBytes = origs.reduce((acc, o) => acc + o.byteLength, 0);
  }

  let usageBytes = estimatedLocalBytes;
  let quotaBytes = 0;
  let persisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === 'number') usageBytes = est.usage;
        if (typeof est.quota === 'number') quotaBytes = est.quota;
      }
      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore storage estimate errors in restricted contexts
    }
  }

  const usageRatio = quotaBytes > 0 ? Math.min(1, usageBytes / quotaBytes) : 0;
  return {
    usageBytes,
    quotaBytes,
    usageRatio,
    isNearLimit: usageRatio >= 0.75,
    isCritical: usageRatio >= 0.9,
    persisted,
    originalCount,
    copyCount,
    snapshotCount,
  };
}
