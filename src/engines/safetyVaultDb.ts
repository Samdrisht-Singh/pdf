import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  SnapshotItemCounts,
  WorkingCopySnapshotPayload,
} from '../types/document';
import {
  computePayloadItemCounts,
  extractSnapshotPayload,
} from './workingCopyDb';

export type SafetyVaultReason =
  | 'periodic'
  | 'before-restore'
  | 'before-reset-page'
  | 'before-delete-copy'
  | 'before-delete-pages'
  | 'before-clear-annotations'
  | 'before-repair-layout'
  | 'before-remove-template'
  | 'before-tab-close'
  | 'before-update'
  | 'pagehide'
  | 'manual';

export interface SafetyVaultCheckpoint {
  id: string;
  contentHash: string;
  copyId: string;
  fileName: string;
  copyName: string;
  reason: SafetyVaultReason;
  label: string;
  createdAt: number;
  counts: SnapshotItemCounts;
  /** Lightweight fingerprint so identical consecutive states aren't duplicated */
  fingerprint: string;
  payload: WorkingCopySnapshotPayload;
}

export interface AutoMirrorSettings {
  enabled: boolean;
  folderName: string | null;
  lastMirroredAt: number | null;
  lastBackupReminderAt: number | null;
  mirrorCount: number;
}

interface SafetyVaultDBSchema extends DBSchema {
  checkpoints: {
    key: string;
    value: SafetyVaultCheckpoint;
    indexes: {
      'by-hash': string;
      'by-created': number;
    };
  };
  mirrorHandles: {
    key: string;
    value: FileSystemDirectoryHandle;
  };
}

export const SAFETY_VAULT_DB_NAME = 'folioforge_safety_vault';
const SAFETY_VAULT_DB_VERSION = 1;
export const MAX_NON_EMPTY_CHECKPOINTS_PER_PDF = 50;
const AUTO_MIRROR_SETTINGS_KEY = 'folioforge_auto_mirror_settings_v1';

const hasIndexedDb = () =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

const memCheckpoints = new Map<string, SafetyVaultCheckpoint>();

let vaultDbPromise: Promise<IDBPDatabase<SafetyVaultDBSchema>> | null = null;

function getSafetyVaultDb(): Promise<IDBPDatabase<SafetyVaultDBSchema>> {
  if (!vaultDbPromise) {
    vaultDbPromise = openDB<SafetyVaultDBSchema>(
      SAFETY_VAULT_DB_NAME,
      SAFETY_VAULT_DB_VERSION,
      {
        upgrade(db) {
          if (!db.objectStoreNames.contains('checkpoints')) {
            const store = db.createObjectStore('checkpoints', {keyPath: 'id'});
            store.createIndex('by-hash', 'contentHash');
            store.createIndex('by-created', 'createdAt');
          }
          if (!db.objectStoreNames.contains('mirrorHandles')) {
            db.createObjectStore('mirrorHandles');
          }
        },
      }
    );
  }
  return vaultDbPromise;
}

export function __resetInMemorySafetyVaultForTests(): void {
  memCheckpoints.clear();
}

export function computePayloadFingerprint(
  payload: WorkingCopySnapshotPayload
): string {
  // Fast deterministic FNV-1a 32-bit hash over canonical JSON
  const json = JSON.stringify({
    a: payload.annotations,
    s: payload.stylusStrokes,
    n: payload.notebookDocState,
    t: payload.notebookTheme ?? null,
    sn: payload.studyNotebooks,
    e: payload.textEditHistory,
  });
  let h = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${json.length}:${(h >>> 0).toString(16)}`;
}

export function formatSafetyReasonLabel(reason: SafetyVaultReason): string {
  switch (reason) {
    case 'periodic':
      return 'Auto checkpoint';
    case 'before-restore':
      return 'Before Restore';
    case 'before-reset-page':
      return 'Before Reset Page';
    case 'before-delete-copy':
      return 'Before Delete Copy';
    case 'before-delete-pages':
      return 'Before Delete Pages';
    case 'before-clear-annotations':
      return 'Before Clear Markups';
    case 'before-repair-layout':
      return 'Before Repair Layout';
    case 'before-remove-template':
      return 'Before Remove Template';
    case 'before-tab-close':
      return 'Before Tab Close';
    case 'before-update':
      return 'Before App Update';
    case 'pagehide':
      return 'Before Page Hide';
    case 'manual':
      return 'Manual Vault Backup';
  }
}

export async function listSafetyVaultCheckpoints(
  contentHash: string
): Promise<SafetyVaultCheckpoint[]> {
  if (!contentHash) return [];
  if (!hasIndexedDb()) {
    return Array.from(memCheckpoints.values())
      .filter((c) => c.contentHash === contentHash)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  const db = await getSafetyVaultDb();
  const list = await db.getAllFromIndex('checkpoints', 'by-hash', contentHash);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function listAllSafetyVaultCheckpoints(): Promise<
  SafetyVaultCheckpoint[]
> {
  if (!hasIndexedDb()) {
    return Array.from(memCheckpoints.values()).sort(
      (a, b) => b.createdAt - a.createdAt
    );
  }
  const db = await getSafetyVaultDb();
  const list = await db.getAll('checkpoints');
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getSafetyVaultCheckpointById(
  id: string
): Promise<SafetyVaultCheckpoint | null> {
  if (!hasIndexedDb()) {
    return memCheckpoints.get(id) ?? null;
  }
  const db = await getSafetyVaultDb();
  return (await db.get('checkpoints', id)) ?? null;
}

/**
 * Append-only Safety Vault checkpoint recorder.
 * Rules:
 * - Never lets an empty checkpoint replace or crowd out non-empty checkpoints.
 * - For periodic checkpoints, skips writing if nothing changed since the latest checkpoint.
 * - Retains up to 50 rolling non-empty checkpoints per PDF (keyed by SHA-256).
 */
export async function recordSafetyVaultCheckpoint(opts: {
  contentHash: string;
  copyId: string;
  fileName: string;
  copyName: string;
  reason: SafetyVaultReason;
  payload: WorkingCopySnapshotPayload;
  label?: string;
  /** Skip writing if identical to most recent checkpoint (default true for periodic/pagehide) */
  dedupe?: boolean;
}): Promise<SafetyVaultCheckpoint | null> {
  if (!opts.contentHash) return null;
  const cleanPayload = extractSnapshotPayload(opts.payload);
  const counts = computePayloadItemCounts(cleanPayload);
  const existing = await listSafetyVaultCheckpoints(opts.contentHash);
  const existingNonEmpty = existing.filter((c) => c.counts.total > 0);

  // CRITICAL: Never let an empty checkpoint replace or crowd out non-empty ones
  if (counts.total === 0) {
    if (existingNonEmpty.length > 0) {
      return null;
    }
    // Even if there are no non-empty checkpoints yet, avoid spamming empty checkpoints
    if (opts.reason === 'periodic' || existing.length > 0) {
      return null;
    }
  }

  const fingerprint = computePayloadFingerprint(cleanPayload);
  const shouldDedupe =
    opts.dedupe ?? (opts.reason === 'periodic' || opts.reason === 'pagehide');
  if (shouldDedupe && existing.length > 0 && existing[0].fingerprint === fingerprint) {
    return null;
  }

  const now = Date.now();
  const checkpoint: SafetyVaultCheckpoint = {
    id: `sv-${now}-${Math.random().toString(36).slice(2, 7)}`,
    contentHash: opts.contentHash,
    copyId: opts.copyId,
    fileName: opts.fileName,
    copyName: opts.copyName,
    reason: opts.reason,
    label:
      opts.label?.trim() ||
      `${formatSafetyReasonLabel(opts.reason)} · ${new Date(now).toLocaleTimeString(
        [],
        {hour: '2-digit', minute: '2-digit'}
      )}`,
    createdAt: now,
    counts,
    fingerprint,
    payload: cleanPayload,
  };

  if (!hasIndexedDb()) {
    memCheckpoints.set(checkpoint.id, checkpoint);
    const updated = await listSafetyVaultCheckpoints(opts.contentHash);
    // Remove any obsolete empty checkpoints once non-empty exists
    const nonEmpty = updated.filter((c) => c.counts.total > 0);
    if (nonEmpty.length > 0) {
      for (const empty of updated.filter((c) => c.counts.total === 0)) {
        memCheckpoints.delete(empty.id);
      }
    }
    if (nonEmpty.length > MAX_NON_EMPTY_CHECKPOINTS_PER_PDF) {
      for (const old of nonEmpty.slice(MAX_NON_EMPTY_CHECKPOINTS_PER_PDF)) {
        memCheckpoints.delete(old.id);
      }
    }
    return checkpoint;
  }

  const db = await getSafetyVaultDb();
  await db.put('checkpoints', checkpoint);

  const updated = await listSafetyVaultCheckpoints(opts.contentHash);
  const nonEmpty = updated.filter((c) => c.counts.total > 0);
  const toDelete: string[] = [];
  if (nonEmpty.length > 0) {
    for (const empty of updated.filter((c) => c.counts.total === 0)) {
      toDelete.push(empty.id);
    }
  }
  if (nonEmpty.length > MAX_NON_EMPTY_CHECKPOINTS_PER_PDF) {
    for (const old of nonEmpty.slice(MAX_NON_EMPTY_CHECKPOINTS_PER_PDF)) {
      toDelete.push(old.id);
    }
  }
  if (toDelete.length > 0) {
    const tx = db.transaction('checkpoints', 'readwrite');
    for (const id of toDelete) {
      await tx.store.delete(id);
    }
    await tx.done;
  }

  return checkpoint;
}

export async function getSafetyVaultStats(): Promise<{
  totalCheckpoints: number;
  pdfCount: number;
  latestAt: number | null;
}> {
  const all = await listAllSafetyVaultCheckpoints();
  const hashes = new Set(all.map((c) => c.contentHash));
  return {
    totalCheckpoints: all.length,
    pdfCount: hashes.size,
    latestAt: all[0]?.createdAt ?? null,
  };
}

/**
 * Explicitly deletes the entire Safety Vault (only invoked from Settings
 * with user confirmation for privacy).
 */
export async function deleteEntireSafetyVault(): Promise<void> {
  if (!hasIndexedDb()) {
    memCheckpoints.clear();
    return;
  }
  const db = await getSafetyVaultDb();
  await db.clear('checkpoints');
}

// ============================================================================
// AUTO-MIRROR BACKUPS TO LOCAL FOLDER (File System Access API, ₹0 Offline)
// ============================================================================

export function hasDirectoryPickerSupport(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return typeof w.showDirectoryPicker === 'function';
}

export function loadAutoMirrorSettings(): AutoMirrorSettings {
  const defaults: AutoMirrorSettings = {
    enabled: false,
    folderName: null,
    lastMirroredAt: null,
    lastBackupReminderAt: null,
    mirrorCount: 0,
  };
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(AUTO_MIRROR_SETTINGS_KEY);
    if (!raw) return defaults;
    return {...defaults, ...(JSON.parse(raw) as Partial<AutoMirrorSettings>)};
  } catch {
    return defaults;
  }
}

export function saveAutoMirrorSettings(
  patch: Partial<AutoMirrorSettings>
): AutoMirrorSettings {
  const next = {...loadAutoMirrorSettings(), ...patch};
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(AUTO_MIRROR_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export async function saveMirrorDirectoryHandle(
  handle: FileSystemDirectoryHandle
): Promise<void> {
  if (!hasIndexedDb()) return;
  const db = await getSafetyVaultDb();
  await db.put('mirrorHandles', handle, 'primaryMirrorDir');
}

export async function loadMirrorDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (!hasIndexedDb()) return null;
  try {
    const db = await getSafetyVaultDb();
    return (await db.get('mirrorHandles', 'primaryMirrorDir')) ?? null;
  } catch {
    return null;
  }
}

export async function clearMirrorDirectoryHandle(): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    const db = await getSafetyVaultDb();
    await db.delete('mirrorHandles', 'primaryMirrorDir');
  } catch {
    // ignore
  }
}

export async function pickAutoMirrorFolder(): Promise<{
  handle: FileSystemDirectoryHandle;
  settings: AutoMirrorSettings;
}> {
  if (!hasDirectoryPickerSupport()) {
    throw new Error(
      'Folder auto-mirror requires Chrome or Edge (File System Access API).'
    );
  }
  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: {
        id?: string;
        mode?: 'read' | 'readwrite';
      }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;
  const handle = await picker({id: 'folioforge-backups', mode: 'readwrite'});
  await saveMirrorDirectoryHandle(handle);
  const settings = saveAutoMirrorSettings({
    enabled: true,
    folderName: handle.name || 'Selected Folder',
  });
  return {handle, settings};
}

export interface SafetyVaultFolioBundle {
  magic: 'FOLIO_SAFETY_BACKUP_V1';
  app: 'FolioForge';
  exportedAt: number;
  fileName: string;
  contentHash: string;
  copyName: string;
  counts: SnapshotItemCounts;
  payload: WorkingCopySnapshotPayload;
}

export function buildSafetyBackupFolioJson(
  checkpoint: Pick<
    SafetyVaultCheckpoint,
    'fileName' | 'contentHash' | 'copyName' | 'counts' | 'payload'
  >
): string {
  const bundle: SafetyVaultFolioBundle = {
    magic: 'FOLIO_SAFETY_BACKUP_V1',
    app: 'FolioForge',
    exportedAt: Date.now(),
    fileName: checkpoint.fileName,
    contentHash: checkpoint.contentHash,
    copyName: checkpoint.copyName,
    counts: checkpoint.counts,
    payload: checkpoint.payload,
  };
  return JSON.stringify(bundle, null, 2);
}

/**
 * Writes a rolling `.folio` backup file to the user's chosen local folder.
 * Uses a rolling slot (1..5 per document hash) so disk space stays clean.
 */
export async function writeRollingMirrorBackup(
  checkpoint: SafetyVaultCheckpoint
): Promise<{writtenFileName: string; settings: AutoMirrorSettings} | null> {
  const currentSettings = loadAutoMirrorSettings();
  if (!currentSettings.enabled || !hasDirectoryPickerSupport()) return null;

  const dirHandle = await loadMirrorDirectoryHandle();
  if (!dirHandle) return null;

  try {
    // Verify write permission without prompting if not already granted
    const permHandle = dirHandle as FileSystemDirectoryHandle & {
      queryPermission?: (opts: {mode: 'readwrite'}) => Promise<string>;
      requestPermission?: (opts: {mode: 'readwrite'}) => Promise<string>;
    };
    if (typeof permHandle.queryPermission === 'function') {
      const state = await permHandle.queryPermission({mode: 'readwrite'});
      if (state !== 'granted') {
        return null;
      }
    }

    const safeSlug = checkpoint.fileName
      .replace(/\.pdf$/i, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'document';
    const slot = (currentSettings.mirrorCount % 5) + 1;
    const writtenFileName = `folioforge-${safeSlug}-${checkpoint.contentHash.slice(0, 8)}-slot${slot}.folio`;
    const fileHandle = await dirHandle.getFileHandle(writtenFileName, {
      create: true,
    });
    const writable = await fileHandle.createWritable();
    await writable.write(buildSafetyBackupFolioJson(checkpoint));
    await writable.close();

    const settings = saveAutoMirrorSettings({
      lastMirroredAt: Date.now(),
      mirrorCount: currentSettings.mirrorCount + 1,
    });
    return {writtenFileName, settings};
  } catch {
    return null;
  }
}

export function needsBackupReminder(
  settings: AutoMirrorSettings,
  vaultStats: {totalCheckpoints: number; latestAt: number | null}
): boolean {
  if (vaultStats.totalCheckpoints === 0) return false;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const lastBackup = Math.max(
    settings.lastMirroredAt ?? 0,
    settings.lastBackupReminderAt ?? 0
  );
  return Date.now() - lastBackup > sevenDaysMs;
}
