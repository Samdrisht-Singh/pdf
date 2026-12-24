import {openDB} from 'idb';
import {safeJsonReviver} from '../utils/safeUrl';
import type {
  AppPreferences,
  NotebookStickyNote,
  PdfAnnotation,
  StudyNotebook,
  StylusStroke,
  VaultFolder,
  WorkingCopyRecord,
} from '../types/document';
import type {HighlighterPaletteSettings} from './highlighterPaletteEngine';

export type SyncBackendKind = 'file';

export interface SyncDeviceInfo {
  deviceId: string;
  deviceName: string;
  lastSeenAt: number;
  platform: string;
}

export interface SyncConflictItem {
  id: string;
  itemType: 'annotation' | 'sticky' | 'stylus' | 'studyNotebook' | 'template';
  copyId: string;
  itemId: string;
  summary: string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  localItem: unknown;
  remoteItem: unknown;
  resolvedChoice?: 'local' | 'remote' | 'both';
}

export interface SyncWorkingCopyBundle {
  id: string;
  contentHash: string;
  fileName: string;
  copyName: string;
  updatedAt: number;
  annotations: PdfAnnotation[];
  stylusStrokes: StylusStroke[];
  stickyNotes: NotebookStickyNote[];
  studyNotebooks: StudyNotebook[];
  bookmarks: number[];
  lastPage: number;
  /** Optional embedded PDF base64 only when user opts in */
  pdfBase64?: string;
}

export interface SyncPayload {
  schemaVersion: 1;
  updatedAt: number;
  devices: SyncDeviceInfo[];
  workingCopies: SyncWorkingCopyBundle[];
  customTemplates: Array<{id: string; name?: string; updatedAt?: number; createdAt?: number; [k: string]: unknown}>;
  preferences?: Partial<AppPreferences>;
  highlighterSettings?: HighlighterPaletteSettings;
  vaultFolders?: VaultFolder[];
  fileFolderMap?: Record<string, string | null>;
}

export interface EncryptedSyncEnvelope {
  magic: 'FOLIO_SYNC_E2E_V1';
  saltB64: string;
  ivB64: string;
  cipherB64: string;
  updatedAt: number;
  deviceId: string;
  byteSize: number;
}

export interface SyncSettingsState {
  enabled: boolean;
  paused: boolean;
  backend: SyncBackendKind;
  deviceId: string;
  deviceName: string;
  includePdfs: boolean;
  lastSyncedAt: number | null;
  devices: SyncDeviceInfo[];
  limitHitReason?: string;
}

const SYNC_SETTINGS_KEY = 'folioforge_sync_settings_v1';
const SYNC_HISTORY_KEY = 'folioforge_sync_version_history_v1';
const SYNC_CONFLICTS_KEY = 'folioforge_sync_conflicts_v1';
const HANDLE_DB_NAME = 'folioforge_sync_handles_v1';

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem('folioforge_device_id_v1');
    if (existing) return existing;
    const id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem('folioforge_device_id_v1', id);
    return id;
  } catch {
    return `dev-ephemeral-${Date.now().toString(36)}`;
  }
}

export function loadSyncSettings(): SyncSettingsState {
  const defaultDeviceId =
    typeof localStorage !== 'undefined' ? getOrCreateDeviceId() : 'dev-local';
  const defaults: SyncSettingsState = {
    enabled: false,
    paused: false,
    backend: 'file',
    deviceId: defaultDeviceId,
    deviceName:
      typeof navigator !== 'undefined'
        ? navigator.platform || 'My Device'
        : 'My Device',
    includePdfs: false,
    lastSyncedAt: null,
    devices: [],
  };
  try {
    const raw = localStorage.getItem(SYNC_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SyncSettingsState>;
    return {...defaults, ...parsed, backend: 'file'};
  } catch {
    return defaults;
  }
}

export function saveSyncSettings(settings: SyncSettingsState): void {
  try {
    localStorage.setItem(SYNC_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function forgetThisDevice(): void {
  try {
    localStorage.removeItem(SYNC_SETTINGS_KEY);
    localStorage.removeItem('folioforge_device_id_v1');
    localStorage.removeItem(SYNC_CONFLICTS_KEY);
  } catch {
    // ignore
  }
}

export function hasFileSystemAccessApi(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return (
    typeof w.showSaveFilePicker === 'function' &&
    typeof w.showOpenFilePicker === 'function'
  );
}

// ============================================================
// End-to-End Encryption (PBKDF2-SHA256 + AES-GCM, ₹0 WebCrypto)
// ============================================================

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const enc = new TextEncoder().encode(passphrase);
  const baseKey = await subtle.importKey('raw', enc, 'PBKDF2', false, [
    'deriveKey',
  ]);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptSyncPayload(
  payload: SyncPayload,
  passphrase: string,
  deviceId: string
): Promise<EncryptedSyncEnvelope> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    {name: 'AES-GCM', iv: iv as unknown as BufferSource},
    key,
    plainBytes as unknown as BufferSource
  );
  const cipherBytes = new Uint8Array(cipherBuf);
  return {
    magic: 'FOLIO_SYNC_E2E_V1',
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    cipherB64: bytesToBase64(cipherBytes),
    updatedAt: payload.updatedAt,
    deviceId,
    byteSize: cipherBytes.byteLength,
  };
}

export async function decryptSyncPayload(
  envelope: EncryptedSyncEnvelope,
  passphrase: string
): Promise<SyncPayload> {
  if (envelope?.magic !== 'FOLIO_SYNC_E2E_V1') {
    throw new Error('Invalid .folio sync file format');
  }
  if (!passphrase) {
    throw new Error('Passphrase is required to decrypt sync data');
  }
  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const cipherBytes = base64ToBytes(envelope.cipherB64);
  const key = await deriveAesKey(passphrase, salt);
  try {
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: iv as unknown as BufferSource},
      key,
      cipherBytes as unknown as BufferSource
    );
    const json = new TextDecoder().decode(plainBuf);
    return JSON.parse(json, safeJsonReviver) as SyncPayload;
  } catch {
    throw new Error('Wrong passphrase or corrupted sync file');
  }
}

// ============================================================
// Per-Item Merge Engine (never whole-file overwrite, keeps both on conflict)
// ============================================================

function itemTime(item: {updatedAt?: number; createdAt?: number}): number {
  return item.updatedAt ?? item.createdAt ?? 0;
}

function mergeById<T extends {id: string; updatedAt?: number; createdAt?: number}>(
  localItems: T[],
  remoteItems: T[],
  copyId: string,
  itemType: SyncConflictItem['itemType'],
  lastSyncedAt: number | null,
  conflicts: SyncConflictItem[]
): T[] {
  const map = new Map<string, T>();
  for (const l of localItems) {
    map.set(l.id, l);
  }
  for (const r of remoteItems) {
    const l = map.get(r.id);
    if (!l) {
      map.set(r.id, r);
      continue;
    }
    const lJson = JSON.stringify(l);
    const rJson = JSON.stringify(r);
    if (lJson === rJson) continue;

    const lt = itemTime(l);
    const rt = itemTime(r);

    // If BOTH were modified after lastSyncedAt, keep both & record conflict!
    if (lastSyncedAt && lt > lastSyncedAt && rt > lastSyncedAt) {
      conflicts.push({
        id: `conf-${copyId}-${r.id}-${Date.now()}`,
        itemType,
        copyId,
        itemId: r.id,
        summary: `${itemType} edited on two devices`,
        localUpdatedAt: lt,
        remoteUpdatedAt: rt,
        localItem: l,
        remoteItem: r,
      });
      // Keep local under original id AND keep remote copy with conflict suffix so zero data is lost
      const remoteCopy = {
        ...r,
        id: `${r.id}-conflict-${rt}`,
      };
      map.set(remoteCopy.id, remoteCopy);
    } else if (rt > lt) {
      map.set(r.id, r);
    }
  }
  return Array.from(map.values());
}

export function mergeSyncPayloads(
  local: SyncPayload,
  remote: SyncPayload,
  lastSyncedAt: number | null
): {merged: SyncPayload; conflicts: SyncConflictItem[]} {
  const conflicts: SyncConflictItem[] = [];

  // Merge devices
  const deviceMap = new Map<string, SyncDeviceInfo>();
  for (const d of [...local.devices, ...remote.devices]) {
    const prev = deviceMap.get(d.deviceId);
    if (!prev || d.lastSeenAt > prev.lastSeenAt) {
      deviceMap.set(d.deviceId, d);
    }
  }

  // Merge working copies
  const copyMap = new Map<string, SyncWorkingCopyBundle>();
  for (const lc of local.workingCopies) {
    copyMap.set(lc.id, lc);
  }
  for (const rc of remote.workingCopies) {
    const lc = copyMap.get(rc.id);
    if (!lc) {
      copyMap.set(rc.id, rc);
      continue;
    }
    copyMap.set(rc.id, {
      ...lc,
      copyName: rc.updatedAt > lc.updatedAt ? rc.copyName : lc.copyName,
      updatedAt: Math.max(lc.updatedAt, rc.updatedAt),
      lastPage: rc.updatedAt > lc.updatedAt ? rc.lastPage : lc.lastPage,
      bookmarks: Array.from(new Set([...lc.bookmarks, ...rc.bookmarks])).sort(
        (a, b) => a - b
      ),
      annotations: mergeById(
        lc.annotations,
        rc.annotations,
        lc.id,
        'annotation',
        lastSyncedAt,
        conflicts
      ),
      stylusStrokes: mergeById(
        lc.stylusStrokes,
        rc.stylusStrokes,
        lc.id,
        'stylus',
        lastSyncedAt,
        conflicts
      ),
      stickyNotes: mergeById(
        lc.stickyNotes,
        rc.stickyNotes,
        lc.id,
        'sticky',
        lastSyncedAt,
        conflicts
      ),
      studyNotebooks: mergeById(
        lc.studyNotebooks,
        rc.studyNotebooks,
        lc.id,
        'studyNotebook',
        lastSyncedAt,
        conflicts
      ),
      pdfBase64: lc.pdfBase64 || rc.pdfBase64,
    });
  }

  const mergedTemplates = mergeById(
    local.customTemplates,
    remote.customTemplates,
    'global',
    'template',
    lastSyncedAt,
    conflicts
  );

  const mergedPrefs =
    remote.updatedAt > local.updatedAt
      ? {...local.preferences, ...remote.preferences}
      : {...remote.preferences, ...local.preferences};

  const mergedHighlighterSettings =
    remote.updatedAt > local.updatedAt
      ? remote.highlighterSettings ?? local.highlighterSettings
      : local.highlighterSettings ?? remote.highlighterSettings;

  // Merge vault folders by stable ID (never drop folders)
  const folderMap = new Map<string, VaultFolder>();
  for (const fld of [...(local.vaultFolders ?? []), ...(remote.vaultFolders ?? [])]) {
    if (!fld?.id) continue;
    const prev = folderMap.get(fld.id);
    if (!prev || remote.updatedAt > local.updatedAt) {
      folderMap.set(fld.id, fld);
    }
  }
  const mergedVaultFolders = Array.from(folderMap.values());

  // Merge contentHash -> folderId map without resetting assigned folders to null accidentally
  const mergedFileFolderMap: Record<string, string | null> = {};
  const allHashes = new Set([
    ...Object.keys(local.fileFolderMap ?? {}),
    ...Object.keys(remote.fileFolderMap ?? {}),
  ]);
  for (const h of allHashes) {
    const lf = local.fileFolderMap?.[h] ?? null;
    const rf = remote.fileFolderMap?.[h] ?? null;
    if (lf && rf) {
      mergedFileFolderMap[h] = remote.updatedAt > local.updatedAt ? rf : lf;
    } else {
      mergedFileFolderMap[h] = lf ?? rf ?? null;
    }
  }

  return {
    merged: {
      schemaVersion: 1,
      updatedAt: Math.max(local.updatedAt, remote.updatedAt, Date.now()),
      devices: Array.from(deviceMap.values()),
      workingCopies: Array.from(copyMap.values()),
      customTemplates: mergedTemplates,
      preferences: mergedPrefs,
      ...(mergedHighlighterSettings ? {highlighterSettings: mergedHighlighterSettings} : {}),
      ...(mergedVaultFolders.length > 0 ? {vaultFolders: mergedVaultFolders} : {}),
      ...(Object.keys(mergedFileFolderMap).length > 0
        ? {fileFolderMap: mergedFileFolderMap}
        : {}),
    },
    conflicts,
  };
}

export function workingCopyToSyncBundle(
  copy: WorkingCopyRecord,
  includePdfBytes = false
): SyncWorkingCopyBundle {
  return {
    id: copy.id,
    contentHash: copy.contentHash,
    fileName: copy.fileName,
    copyName: copy.name,
    updatedAt: copy.updatedAt,
    annotations: copy.annotations ?? [],
    stylusStrokes: copy.stylusStrokes ?? [],
    stickyNotes: copy.notebookDocState?.stickyNotes ?? [],
    studyNotebooks: copy.studyNotebooks ?? [],
    bookmarks: copy.studyProgress?.bookmarks ?? [],
    lastPage: copy.studyProgress?.lastPage ?? 1,
    ...(includePdfBytes && copy.mutatedPdfBytes
      ? {pdfBase64: bytesToBase64(copy.mutatedPdfBytes)}
      : {}),
  };
}

// ============================================================
// Version History & Conflicts Persistence
// ============================================================

export function recordSyncVersionHistory(
  payload: SyncPayload
): void {
  try {
    const raw = localStorage.getItem(SYNC_HISTORY_KEY);
    const list: Array<{savedAt: number; copyCount: number; summary: string}> = raw
      ? JSON.parse(raw)
      : [];
    const next = [
      {
        savedAt: Date.now(),
        copyCount: payload.workingCopies.length,
        summary: `${payload.workingCopies.length} copies, ${payload.customTemplates.length} templates`,
      },
      ...list,
    ].slice(0, 10);
    localStorage.setItem(SYNC_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function readSyncVersionHistory(): Array<{
  savedAt: number;
  copyCount: number;
  summary: string;
}> {
  try {
    const raw = localStorage.getItem(SYNC_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSyncConflicts(conflicts: SyncConflictItem[]): void {
  try {
    localStorage.setItem(SYNC_CONFLICTS_KEY, JSON.stringify(conflicts));
  } catch {
    // ignore
  }
}

export function loadSyncConflicts(): SyncConflictItem[] {
  try {
    const raw = localStorage.getItem(SYNC_CONFLICTS_KEY);
    return raw ? (JSON.parse(raw) as SyncConflictItem[]) : [];
  } catch {
    return [];
  }
}

// ============================================================
// Option A: File System Access API Handle Persistence
// ============================================================

async function getHandleDb() {
  return openDB(HANDLE_DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('handles')) {
        db.createObjectStore('handles');
      }
    },
  });
}

export async function saveSyncFileHandle(
  handle: FileSystemFileHandle
): Promise<void> {
  const db = await getHandleDb();
  await db.put('handles', handle, 'primarySyncFile');
}

export async function loadSyncFileHandle(): Promise<FileSystemFileHandle | null> {
  try {
    const db = await getHandleDb();
    return (await db.get('handles', 'primarySyncFile')) ?? null;
  } catch {
    return null;
  }
}

export async function pickSyncFileViaPicker(): Promise<FileSystemFileHandle> {
  const picker = (
    window as unknown as {
      showSaveFilePicker: (opts?: unknown) => Promise<FileSystemFileHandle>;
    }
  ).showSaveFilePicker;
  const handle = await picker({
    suggestedName: 'folioforge-sync.folio',
    types: [
      {
        description: 'FolioForge Encrypted Sync File',
        accept: {'application/json': ['.folio']},
      },
    ],
  });
  await saveSyncFileHandle(handle);
  return handle;
}

export async function readEnvelopeFromHandle(
  handle: FileSystemFileHandle
): Promise<EncryptedSyncEnvelope | null> {
  const file = await handle.getFile();
  if (!file || file.size === 0) return null;
  const text = await file.text();
  if (!text.trim()) return null;
  return JSON.parse(text, safeJsonReviver) as EncryptedSyncEnvelope;
}

export async function writeEnvelopeToHandle(
  handle: FileSystemFileHandle,
  envelope: EncryptedSyncEnvelope
): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(envelope));
  await writable.close();
}
