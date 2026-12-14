import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  ReadingFilter,
  ViewMode,
  WorkingCopyViewMode,
} from '../types/document';

export interface PersistedTabEntry {
  tabId: string;
  contentHash: string;
  activeCopyId: string;
  vaultFileId?: string;
  name: string;
  numPages: number;
  currentPage: number;
  scrollTop: number;
  scrollOffsetRatio: number;
  zoom: number;
  fitMode: 'custom' | 'width' | 'page';
  viewMode: ViewMode;
  notebookMode: boolean;
  readingFilter: ReadingFilter;
  copyViewMode: WorkingCopyViewMode;
  lastOpenedAt: number;
  lastModifiedAt: number;
  isNotebookPdf?: boolean;
}

export interface SessionStateRecord {
  id: 'active-session';
  openTabs: PersistedTabEntry[];
  activeTabId: string | null;
  updatedAt: number;
}

export interface RecentDocumentRecord {
  contentHash: string;
  activeCopyId: string;
  vaultFileId?: string;
  name: string;
  numPages: number;
  lastPage: number;
  scrollTop: number;
  scrollOffsetRatio: number;
  zoom: number;
  fitMode: 'custom' | 'width' | 'page';
  viewMode: ViewMode;
  notebookMode: boolean;
  readingFilter: ReadingFilter;
  lastOpenedAt: number;
  lastModifiedAt: number;
  isNotebookPdf?: boolean;
}

interface SessionRestoreDBSchema extends DBSchema {
  session: {
    key: string;
    value: SessionStateRecord;
  };
  recentDocs: {
    key: string; // contentHash
    value: RecentDocumentRecord;
    indexes: {
      'by-opened': number;
    };
  };
}

const DB_NAME = 'folioforge_session_v1';
const DB_VERSION = 1;
const LS_SESSION_KEY = 'folioforge_session_mirror_v1';
const LS_RECENT_KEY = 'folioforge_recent_docs_mirror_v1';

const hasIndexedDb = () =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

const hasLocalStorage = () => {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
};

// In-memory store for headless Node tests where neither IDB nor localStorage exist
let memSession: SessionStateRecord | null = null;
const memRecentDocs = new Map<string, RecentDocumentRecord>();
let dbPromise: Promise<IDBPDatabase<SessionRestoreDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<SessionRestoreDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<SessionRestoreDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('session')) {
          db.createObjectStore('session', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('recentDocs')) {
          const store = db.createObjectStore('recentDocs', {
            keyPath: 'contentHash',
          });
          store.createIndex('by-opened', 'lastOpenedAt');
        }
      },
    });
  }
  return dbPromise;
}

export function __resetSessionStoreForTests(): void {
  memSession = null;
  memRecentDocs.clear();
  if (hasLocalStorage()) {
    try {
      localStorage.removeItem(LS_SESSION_KEY);
      localStorage.removeItem(LS_RECENT_KEY);
    } catch {
      // ignore
    }
  }
}

function readLocalStorageMirror<T>(key: string): T | null {
  if (!hasLocalStorage()) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalStorageMirror(key: string, value: unknown): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Synchronous crash/unload-safe mirror write (ideal inside beforeunload / pagehide / visibilitychange).
 * Also kicks off async IndexedDB persistence in the background.
 */
export function saveSessionSnapshotSync(
  openTabs: PersistedTabEntry[],
  activeTabId: string | null
): SessionStateRecord {
  const record: SessionStateRecord = {
    id: 'active-session',
    openTabs: openTabs.map((t) => ({...t})),
    activeTabId,
    updatedAt: Date.now(),
  };
  memSession = record;
  writeLocalStorageMirror(LS_SESSION_KEY, record);

  if (hasIndexedDb()) {
    void getDb()
      .then((db) => db.put('session', record))
      .catch(() => {
        // ignore if unload aborted IDB transaction — localStorage mirror already holds latest state
      });
  }
  return record;
}

/**
 * Awaited session persistence into IndexedDB + synchronous localStorage mirror.
 */
export async function saveSessionSnapshot(
  openTabs: PersistedTabEntry[],
  activeTabId: string | null
): Promise<SessionStateRecord> {
  const record: SessionStateRecord = {
    id: 'active-session',
    openTabs: openTabs.map((t) => ({...t})),
    activeTabId,
    updatedAt: Date.now(),
  };
  memSession = record;
  writeLocalStorageMirror(LS_SESSION_KEY, record);

  if (hasIndexedDb()) {
    const db = await getDb();
    await db.put('session', record);
  }
  return record;
}

/**
 * Loads the most recent saved session across IndexedDB and synchronous mirror.
 */
export async function loadSessionSnapshot(): Promise<SessionStateRecord | null> {
  const mirror = readLocalStorageMirror<SessionStateRecord>(LS_SESSION_KEY);
  let idbRec: SessionStateRecord | null = null;
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      idbRec = (await db.get('session', 'active-session')) ?? null;
    } catch {
      idbRec = null;
    }
  } else {
    idbRec = memSession;
  }

  if (idbRec && mirror) {
    return mirror.updatedAt > idbRec.updatedAt ? mirror : idbRec;
  }
  return idbRec ?? mirror ?? null;
}

/**
 * Pure helper: removes a closed tab from the open tab list while preserving
 * the document untouched in Recent Documents.
 */
export function removeTabFromSession(
  state: SessionStateRecord,
  closedTabId: string
): SessionStateRecord {
  const idx = state.openTabs.findIndex((t) => t.tabId === closedTabId);
  const nextTabs = state.openTabs.filter((t) => t.tabId !== closedTabId);
  let nextActive = state.activeTabId;
  if (state.activeTabId === closedTabId) {
    const fallback = nextTabs[Math.min(idx, nextTabs.length - 1)] ?? null;
    nextActive = fallback ? fallback.tabId : null;
  }
  return {
    id: 'active-session',
    openTabs: nextTabs,
    activeTabId: nextActive,
    updatedAt: Date.now(),
  };
}

// ============================================================================
// RECENT DOCUMENTS LIBRARY (Never auto-evicted; explicit Delete only)
// ============================================================================

function syncRecentMirrorFromList(list: RecentDocumentRecord[]): void {
  writeLocalStorageMirror(LS_RECENT_KEY, list);
}

export async function listRecentDocuments(): Promise<RecentDocumentRecord[]> {
  if (!hasIndexedDb()) {
    const list = Array.from(memRecentDocs.values());
    if (list.length > 0) {
      return list.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    }
    const mirror = readLocalStorageMirror<RecentDocumentRecord[]>(LS_RECENT_KEY) ?? [];
    for (const r of mirror) memRecentDocs.set(r.contentHash, r);
    return mirror.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
  }

  try {
    const db = await getDb();
    const all = await db.getAll('recentDocs');
    return all.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
  } catch {
    const mirror = readLocalStorageMirror<RecentDocumentRecord[]>(LS_RECENT_KEY) ?? [];
    return mirror.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
  }
}

export async function getRecentDocumentByHash(
  contentHash: string
): Promise<RecentDocumentRecord | null> {
  if (!contentHash) return null;
  if (!hasIndexedDb()) {
    return memRecentDocs.get(contentHash) ?? null;
  }
  try {
    const db = await getDb();
    return (await db.get('recentDocs', contentHash)) ?? null;
  } catch {
    return null;
  }
}

export async function upsertRecentDocument(
  record: RecentDocumentRecord
): Promise<RecentDocumentRecord> {
  if (!record.contentHash) return record;
  const normalized: RecentDocumentRecord = {
    ...record,
    lastPage: Math.max(1, Math.min(Math.max(1, record.numPages), record.lastPage)),
    scrollTop: Math.max(0, Number.isFinite(record.scrollTop) ? record.scrollTop : 0),
    scrollOffsetRatio: Math.max(
      0,
      Math.min(1, Number.isFinite(record.scrollOffsetRatio) ? record.scrollOffsetRatio : 0)
    ),
    zoom: Math.max(0.25, Math.min(4, Number.isFinite(record.zoom) ? record.zoom : 1)),
  };

  memRecentDocs.set(normalized.contentHash, normalized);

  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.put('recentDocs', normalized);
    } catch {
      // mirror handles fallback
    }
  }
  const all = await listRecentDocuments();
  syncRecentMirrorFromList(all);
  return normalized;
}

export async function touchRecentDocument(
  contentHash: string,
  patch: Partial<Omit<RecentDocumentRecord, 'contentHash'>>
): Promise<RecentDocumentRecord | null> {
  const existing = await getRecentDocumentByHash(contentHash);
  if (!existing) return null;
  const merged: RecentDocumentRecord = {
    ...existing,
    ...patch,
    contentHash: existing.contentHash,
  };
  return upsertRecentDocument(merged);
}

/**
 * Explicit user removal from Recent Documents (documents are NEVER auto-deleted).
 */
export async function deleteRecentDocument(contentHash: string): Promise<void> {
  memRecentDocs.delete(contentHash);
  if (hasIndexedDb()) {
    try {
      const db = await getDb();
      await db.delete('recentDocs', contentHash);
    } catch {
      // ignore
    }
  }
  const remaining = await listRecentDocuments();
  syncRecentMirrorFromList(remaining);
}

/**
 * Formats Microsoft-Word-style calm relative date/time strings:
 * e.g. "Today, 5:30 PM", "Yesterday, 2:15 PM", "May 10, 4:05 PM".
 */
export function formatRelativeDateTime(
  timestampMs: number,
  nowMs: number = Date.now()
): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return 'Recently';
  const dt = new Date(timestampMs);
  const now = new Date(nowMs);
  const timeStr = dt.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return `Today, ${timeStr}`;
  if (diffDays === 1) return `Yesterday, ${timeStr}`;

  const sameYear = dt.getFullYear() === now.getFullYear();
  const dateStr = dt.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : {year: 'numeric'}),
  });
  return `${dateStr}, ${timeStr}`;
}
