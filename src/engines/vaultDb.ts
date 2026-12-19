import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  HistoryEntry,
  SavedSignature,
  StudyNotebook,
  VaultFile,
  VaultFolder,
} from '../types/document';

interface FolioForgeDB extends DBSchema {
  files: {
    key: string;
    value: VaultFile;
    indexes: {
      'by-folder': string;
      'by-updated': number;
      'by-hash': string;
    };
  };
  folders: {
    key: string;
    value: VaultFolder;
  };
  history: {
    key: string;
    value: HistoryEntry;
    indexes: {
      'by-created': number;
    };
  };
  signatures: {
    key: string;
    value: SavedSignature;
  };
  studyNotes: {
    key: string;
    value: StudyNotebook;
    indexes: {
      'by-doc': string;
      'by-updated': number;
    };
  };
}

const DB_NAME = 'folioforge_vault_v1';
const DB_VERSION = 3;

export const FOLDER_COLOR_PRESETS = [
  {id: 'red', label: 'Crimson', hex: '#D93025'},
  {id: 'blue', label: 'Cobalt', hex: '#2563EB'},
  {id: 'green', label: 'Emerald', hex: '#16A34A'},
  {id: 'amber', label: 'Amber', hex: '#D97706'},
  {id: 'purple', label: 'Violet', hex: '#7C3AED'},
  {id: 'teal', label: 'Teal', hex: '#0891B2'},
  {id: 'slate', label: 'Slate', hex: '#64748B'},
] as const;

const hasIndexedDb = () =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

const memFiles = new Map<string, VaultFile>();
const memFolders = new Map<string, VaultFolder>();
const memHistory = new Map<string, HistoryEntry>();
const memSignatures = new Map<string, SavedSignature>();
const memStudyNotes = new Map<string, StudyNotebook>();

export function __resetInMemoryVaultForTests(): void {
  memFiles.clear();
  memFolders.clear();
  memHistory.clear();
  memSignatures.clear();
  memStudyNotes.clear();
}

let dbPromise: Promise<IDBPDatabase<FolioForgeDB>> | null = null;

function getDb(): Promise<IDBPDatabase<FolioForgeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FolioForgeDB>(DB_NAME, DB_VERSION, {
      upgrade(db, _oldVersion, _newVersion, transaction) {
        if (!db.objectStoreNames.contains('files')) {
          const store = db.createObjectStore('files', {keyPath: 'id'});
          store.createIndex('by-folder', 'folderId');
          store.createIndex('by-updated', 'updatedAt');
          store.createIndex('by-hash', 'contentHash');
        } else {
          const store = transaction.objectStore('files');
          if (!store.indexNames.contains('by-hash')) {
            store.createIndex('by-hash', 'contentHash');
          }
        }
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('history')) {
          const store = db.createObjectStore('history', {keyPath: 'id'});
          store.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('signatures')) {
          db.createObjectStore('signatures', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('studyNotes')) {
          const store = db.createObjectStore('studyNotes', {keyPath: 'id'});
          store.createIndex('by-doc', 'docKey');
          store.createIndex('by-updated', 'updatedAt');
        }
      },
    });
  }
  return dbPromise;
}

// --- Files ---

export async function listVaultFiles(): Promise<VaultFile[]> {
  if (!hasIndexedDb()) {
    return Array.from(memFiles.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const db = await getDb();
  const all = await db.getAll('files');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

async function findExistingVaultFileMeta(
  db: IDBPDatabase<FolioForgeDB>,
  opts: {
    id?: string;
    contentHash?: string;
    name?: string;
    size?: number;
    extension?: string;
  }
): Promise<Omit<VaultFile, 'bytes'> | undefined> {
  if (opts.id) {
    const byId = await db.get('files', opts.id);
    if (byId) {
      const {bytes: _b, ...meta} = byId;
      void _b;
      return meta;
    }
  }
  if (opts.contentHash) {
    const byHash = await db.getFromIndex('files', 'by-hash', opts.contentHash);
    if (byHash) {
      const {bytes: _b, ...meta} = byHash;
      void _b;
      return meta;
    }
  }
  if (opts.name && typeof opts.size === 'number') {
    const tx = db.transaction('files', 'readonly');
    let cursor = await tx.store.openCursor();
    while (cursor) {
      const val = cursor.value;
      if (
        val.name === opts.name &&
        val.size === opts.size &&
        (!opts.extension || val.extension === opts.extension)
      ) {
        const {bytes: _b, ...meta} = val;
        void _b;
        await tx.done;
        return meta;
      }
      cursor = await cursor.continue();
    }
    await tx.done;
  }
  return undefined;
}

export async function saveVaultFile(
  input: Omit<VaultFile, 'id' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    /** Only explicitly reset an existing file's folderId when true (used by move operations). */
    explicitFolderUpdate?: boolean;
  }
): Promise<VaultFile> {
  const now = Date.now();
  const findExistingByHash = (list: VaultFile[]): VaultFile | undefined => {
    if (!input.contentHash) return undefined;
    return list.find((f) => f.contentHash && f.contentHash === input.contentHash);
  };

  if (!hasIndexedDb()) {
    const existing =
      (input.id ? memFiles.get(input.id) : undefined) ??
      findExistingByHash(Array.from(memFiles.values()));
    const resolvedFolderId = existing
      ? input.explicitFolderUpdate
        ? input.folderId
        : existing.folderId ?? input.folderId ?? null
      : input.folderId ?? null;
    const record: VaultFile = {
      id: existing?.id ?? input.id ?? `file-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: input.name,
      mimeType: input.mimeType,
      extension: input.extension,
      size: input.bytes.byteLength,
      folderId: resolvedFolderId,
      isFavorite: existing ? existing.isFavorite || input.isFavorite : input.isFavorite,
      source: input.source,
      contentHash: input.contentHash ?? existing?.contentHash,
      bytes: input.bytes.slice(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    memFiles.set(record.id, record);
    return record;
  }

  const db = await getDb();
  const existing = await findExistingVaultFileMeta(db, {
    id: input.id,
    contentHash: input.contentHash,
  });
  const resolvedFolderId = existing
    ? input.explicitFolderUpdate
      ? input.folderId
      : existing.folderId ?? input.folderId ?? null
    : input.folderId ?? null;
  const record: VaultFile = {
    id: existing?.id ?? input.id ?? `file-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name,
    mimeType: input.mimeType,
    extension: input.extension,
    size: input.bytes.byteLength,
    folderId: resolvedFolderId,
    isFavorite: existing ? existing.isFavorite || input.isFavorite : input.isFavorite,
    source: input.source,
    contentHash: input.contentHash ?? existing?.contentHash,
    bytes: input.bytes.slice(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.put('files', record);
  return record;
}

/**
 * Registers any uploaded, dragged-in, opened, or newly created PDF in vaultDb
 * immediately so it appears on both the Start screen and Files → Library.
 * Deduplicates by vaultFileId, indexed contentHash, or streaming cursor name+size
 * WITHOUT loading every PDF blob in the vault into RAM (prevents tablet OOM crashes).
 */
export async function registerPdfInVault(opts: {
  name: string;
  bytes: Uint8Array;
  contentHash?: string;
  source?: VaultFile['source'];
  folderId?: string | null;
  vaultFileId?: string;
}): Promise<VaultFile> {
  let matched: Omit<VaultFile, 'bytes'> | undefined;
  if (!hasIndexedDb()) {
    const existingList = Array.from(memFiles.values());
    matched =
      (opts.vaultFileId
        ? existingList.find((f) => f.id === opts.vaultFileId)
        : undefined) ??
      (opts.contentHash
        ? existingList.find(
            (f) => f.contentHash && f.contentHash === opts.contentHash
          )
        : undefined) ??
      existingList.find(
        (f) =>
          f.extension === 'pdf' &&
          f.name === opts.name &&
          f.size === opts.bytes.byteLength
      );
  } else {
    const db = await getDb();
    matched = await findExistingVaultFileMeta(db, {
      id: opts.vaultFileId,
      contentHash: opts.contentHash,
      name: opts.name,
      size: opts.bytes.byteLength,
      extension: 'pdf',
    });
  }

  if (matched) {
    // Never overwrite a file's existing folder assignment when re-registering/re-opening/autosaving!
    const preservedFolderId =
      matched.folderId !== null && matched.folderId !== undefined
        ? matched.folderId
        : opts.folderId ?? null;
    return saveVaultFile({
      id: matched.id,
      name: opts.name || matched.name,
      mimeType: 'application/pdf',
      extension: 'pdf',
      size: opts.bytes.byteLength,
      folderId: preservedFolderId,
      explicitFolderUpdate: false,
      isFavorite: matched.isFavorite,
      source: opts.source ?? matched.source,
      contentHash: opts.contentHash ?? matched.contentHash,
      bytes: opts.bytes,
    });
  }

  return saveVaultFile({
    name: opts.name,
    mimeType: 'application/pdf',
    extension: 'pdf',
    size: opts.bytes.byteLength,
    folderId: opts.folderId ?? null,
    isFavorite: false,
    source: opts.source ?? 'imported',
    contentHash: opts.contentHash,
    bytes: opts.bytes,
  });
}

export async function renameVaultFile(id: string, newName: string): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const extMatch = trimmed.match(/\.([a-zA-Z0-9]+)$/);
  if (!hasIndexedDb()) {
    const existing = memFiles.get(id);
    if (!existing) return;
    memFiles.set(id, {
      ...existing,
      name: trimmed,
      extension: extMatch ? extMatch[1].toLowerCase() : existing.extension,
      updatedAt: Date.now(),
    });
    return;
  }
  const db = await getDb();
  const existing = await db.get('files', id);
  if (!existing) return;
  await db.put('files', {
    ...existing,
    name: trimmed,
    extension: extMatch ? extMatch[1].toLowerCase() : existing.extension,
    updatedAt: Date.now(),
  });
}

export async function toggleFavoriteVaultFile(id: string): Promise<boolean> {
  if (!hasIndexedDb()) {
    const existing = memFiles.get(id);
    if (!existing) return false;
    const nextFav = !existing.isFavorite;
    memFiles.set(id, {...existing, isFavorite: nextFav});
    return nextFav;
  }
  const db = await getDb();
  const existing = await db.get('files', id);
  if (!existing) return false;
  const nextFav = !existing.isFavorite;
  await db.put('files', {...existing, isFavorite: nextFav});
  return nextFav;
}

export async function moveVaultFile(
  id: string,
  folderId: string | null
): Promise<void> {
  if (!hasIndexedDb()) {
    const existing = memFiles.get(id);
    if (!existing) return;
    memFiles.set(id, {...existing, folderId, updatedAt: Date.now()});
    return;
  }
  const db = await getDb();
  const existing = await db.get('files', id);
  if (!existing) return;
  await db.put('files', {...existing, folderId, updatedAt: Date.now()});
}

export async function moveVaultFiles(
  ids: string[],
  folderId: string | null
): Promise<number> {
  if (ids.length === 0) return 0;
  const now = Date.now();
  let moved = 0;
  if (!hasIndexedDb()) {
    for (const id of ids) {
      const existing = memFiles.get(id);
      if (!existing) continue;
      memFiles.set(id, {...existing, folderId, updatedAt: now});
      moved++;
    }
    return moved;
  }
  const db = await getDb();
  const tx = db.transaction('files', 'readwrite');
  for (const id of ids) {
    const existing = await tx.store.get(id);
    if (!existing) continue;
    await tx.store.put({...existing, folderId, updatedAt: now});
    moved++;
  }
  await tx.done;
  return moved;
}

export async function deleteVaultFiles(ids: string[]): Promise<void> {
  if (!hasIndexedDb()) {
    for (const id of ids) memFiles.delete(id);
    return;
  }
  const db = await getDb();
  const tx = db.transaction('files', 'readwrite');
  for (const id of ids) {
    await tx.store.delete(id);
  }
  await tx.done;
}

export async function clearVaultFiles(): Promise<void> {
  if (!hasIndexedDb()) {
    memFiles.clear();
    return;
  }
  const db = await getDb();
  await db.clear('files');
}

// --- Folders ---

function sortVaultFolders(list: VaultFolder[]): VaultFolder[] {
  return list.slice().sort((a, b) => {
    const ao = typeof a.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
    const bo = typeof b.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return a.name.localeCompare(b.name);
  });
}

export async function listFolders(): Promise<VaultFolder[]> {
  if (!hasIndexedDb()) {
    return sortVaultFolders(Array.from(memFolders.values()));
  }
  const db = await getDb();
  const all = await db.getAll('folders');
  return sortVaultFolders(all);
}

export async function createFolder(
  name: string,
  color?: string,
  parentId?: string | null
): Promise<VaultFolder> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Folder name cannot be empty.');
  const existing = await listFolders();
  const maxOrder = existing.reduce(
    (max, f, idx) => Math.max(max, typeof f.sortOrder === 'number' ? f.sortOrder : idx),
    -1
  );
  // Enforce max 1-level nesting cleanly (if parentId already has a parent, attach to its root)
  let resolvedParentId: string | null = parentId ?? null;
  if (resolvedParentId) {
    const parent = existing.find((f) => f.id === resolvedParentId);
    if (!parent) resolvedParentId = null;
    else if (parent.parentId) resolvedParentId = parent.parentId;
  }
  const folder: VaultFolder = {
    id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    ...(color ? {color} : {}),
    parentId: resolvedParentId,
    sortOrder: maxOrder + 1,
    createdAt: Date.now(),
  };
  if (!hasIndexedDb()) {
    memFolders.set(folder.id, folder);
    return folder;
  }
  const db = await getDb();
  await db.put('folders', folder);
  return folder;
}

export async function reorderFolders(orderedIds: string[]): Promise<void> {
  if (orderedIds.length === 0) return;
  const orderIndex = new Map<string, number>();
  orderedIds.forEach((id, idx) => orderIndex.set(id, idx));

  if (!hasIndexedDb()) {
    let fallbackIdx = orderedIds.length;
    for (const [id, fld] of memFolders.entries()) {
      const nextOrder = orderIndex.has(id) ? orderIndex.get(id)! : fallbackIdx++;
      memFolders.set(id, {...fld, sortOrder: nextOrder});
    }
    return;
  }
  const db = await getDb();
  const all = await db.getAll('folders');
  const tx = db.transaction('folders', 'readwrite');
  let fallbackIdx = orderedIds.length;
  for (const fld of all) {
    const nextOrder = orderIndex.has(fld.id)
      ? orderIndex.get(fld.id)!
      : fallbackIdx++;
    await tx.store.put({...fld, sortOrder: nextOrder});
  }
  await tx.done;
}

export async function renameFolder(
  folderId: string,
  newName: string,
  color?: string
): Promise<VaultFolder | null> {
  const trimmed = newName.trim();
  if (!trimmed) return null;
  if (!hasIndexedDb()) {
    const existing = memFolders.get(folderId);
    if (!existing) return null;
    const updated: VaultFolder = {
      ...existing,
      name: trimmed,
      ...(color !== undefined ? {color} : {}),
    };
    memFolders.set(folderId, updated);
    return updated;
  }
  const db = await getDb();
  const existing = await db.get('folders', folderId);
  if (!existing) return null;
  const updated: VaultFolder = {
    ...existing,
    name: trimmed,
    ...(color !== undefined ? {color} : {}),
  };
  await db.put('folders', updated);
  return updated;
}

/**
 * Deletes a folder while moving all its files/notes safely to its parent folder
 * (or "Not in a folder", folderId = null). Files are NEVER deleted when a folder is removed.
 */
export async function deleteFolder(folderId: string): Promise<void> {
  if (!hasIndexedDb()) {
    const targetFolder = memFolders.get(folderId);
    const fallbackId = targetFolder?.parentId ?? null;
    for (const [fid, f] of memFiles.entries()) {
      if (f.folderId === folderId) {
        memFiles.set(fid, {...f, folderId: fallbackId});
      }
    }
    for (const [nid, n] of memStudyNotes.entries()) {
      if (n.folderId === folderId) {
        memStudyNotes.set(nid, {...n, folderId: fallbackId});
      }
    }
    for (const [childId, fld] of memFolders.entries()) {
      if (fld.parentId === folderId) {
        memFolders.set(childId, {...fld, parentId: fallbackId});
      }
    }
    memFolders.delete(folderId);
    return;
  }
  const db = await getDb();
  const [targetFolder, allFolders, files, studyNotes] = await Promise.all([
    db.get('folders', folderId),
    db.getAll('folders'),
    db.getAll('files'),
    db.getAll('studyNotes'),
  ]);
  const fallbackId = targetFolder?.parentId ?? null;
  const tx = db.transaction(['files', 'folders', 'studyNotes'], 'readwrite');
  for (const f of files) {
    if (f.folderId === folderId) {
      await tx.objectStore('files').put({...f, folderId: fallbackId});
    }
  }
  for (const n of studyNotes) {
    if (n.folderId === folderId) {
      await tx.objectStore('studyNotes').put({...n, folderId: fallbackId});
    }
  }
  for (const fld of allFolders) {
    if (fld.parentId === folderId) {
      await tx.objectStore('folders').put({...fld, parentId: fallbackId});
    }
  }
  await tx.objectStore('folders').delete(folderId);
  await tx.done;
}

/**
 * Exports all folders and a contentHash -> folderId assignment map for JSON backups,
 * .folio study packs, and cross-device sync.
 */
export async function exportVaultFoldersSnapshot(): Promise<{
  vaultFolders: VaultFolder[];
  fileFolderMap: Record<string, string | null>;
}> {
  const [vaultFolders, files] = await Promise.all([
    listFolders(),
    listVaultFiles(),
  ]);
  const fileFolderMap: Record<string, string | null> = {};
  for (const f of files) {
    if (f.contentHash) {
      fileFolderMap[f.contentHash] = f.folderId ?? null;
    }
  }
  return {vaultFolders, fileFolderMap};
}

/**
 * Restores folders (by stable ID) and re-applies contentHash -> folderId assignments
 * onto matching local vault files without losing existing folders.
 */
export async function importVaultFoldersSnapshot(
  vaultFolders?: VaultFolder[],
  fileFolderMap?: Record<string, string | null>
): Promise<void> {
  const foldersToRestore = Array.isArray(vaultFolders) ? vaultFolders : [];
  const mapToRestore = fileFolderMap && typeof fileFolderMap === 'object' ? fileFolderMap : {};

  if (!hasIndexedDb()) {
    for (const fld of foldersToRestore) {
      if (!fld?.id || !fld?.name) continue;
      if (!memFolders.has(fld.id)) {
        memFolders.set(fld.id, {...fld});
      }
    }
    for (const [id, f] of memFiles.entries()) {
      if (!f.contentHash) continue;
      const targetFolder = mapToRestore[f.contentHash];
      if (targetFolder && (!f.folderId || f.folderId !== targetFolder)) {
        memFiles.set(id, {...f, folderId: targetFolder});
      }
    }
    return;
  }

  const db = await getDb();
  const existingFolders = await db.getAll('folders');
  const existingFolderIds = new Set(existingFolders.map((f) => f.id));
  const files = await db.getAll('files');
  const tx = db.transaction(['folders', 'files'], 'readwrite');
  for (const fld of foldersToRestore) {
    if (!fld?.id || !fld?.name) continue;
    if (!existingFolderIds.has(fld.id)) {
      await tx.objectStore('folders').put({...fld});
      existingFolderIds.add(fld.id);
    }
  }
  for (const f of files) {
    if (!f.contentHash) continue;
    const targetFolder = mapToRestore[f.contentHash];
    if (targetFolder && (!f.folderId || f.folderId !== targetFolder)) {
      await tx.objectStore('files').put({...f, folderId: targetFolder});
    }
  }
  await tx.done;
}

// --- History ---

export async function listHistory(): Promise<HistoryEntry[]> {
  if (!hasIndexedDb()) {
    return Array.from(memHistory.values()).sort(
      (a, b) => b.createdAt - a.createdAt
    );
  }
  const db = await getDb();
  const all = await db.getAll('history');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addHistoryEntry(
  entry: Omit<HistoryEntry, 'id' | 'createdAt'>
): Promise<HistoryEntry> {
  const record: HistoryEntry = {
    ...entry,
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  };
  if (!hasIndexedDb()) {
    memHistory.set(record.id, record);
    return record;
  }
  const db = await getDb();
  await db.put('history', record);
  return record;
}

export async function clearHistory(): Promise<void> {
  if (!hasIndexedDb()) {
    memHistory.clear();
    return;
  }
  const db = await getDb();
  await db.clear('history');
}

// --- Signatures ---

export async function listSignatures(): Promise<SavedSignature[]> {
  if (!hasIndexedDb()) {
    return Array.from(memSignatures.values()).sort(
      (a, b) => b.createdAt - a.createdAt
    );
  }
  const db = await getDb();
  const all = await db.getAll('signatures');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveSignature(
  label: string,
  dataUrl: string
): Promise<SavedSignature> {
  const sig: SavedSignature = {
    id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: label.trim() || 'Signature',
    dataUrl,
    createdAt: Date.now(),
  };
  if (!hasIndexedDb()) {
    memSignatures.set(sig.id, sig);
    return sig;
  }
  const db = await getDb();
  await db.put('signatures', sig);
  return sig;
}

export async function deleteSignature(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memSignatures.delete(id);
    return;
  }
  const db = await getDb();
  await db.delete('signatures', id);
}

// --- Study Notes ---

export async function listStudyNotesFromDb(): Promise<StudyNotebook[]> {
  if (!hasIndexedDb()) {
    return Array.from(memStudyNotes.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt
    );
  }
  const db = await getDb();
  const all = await db.getAll('studyNotes');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveStudyNoteToDb(notebook: StudyNotebook): Promise<void> {
  if (!hasIndexedDb()) {
    memStudyNotes.set(notebook.id, notebook);
    return;
  }
  const db = await getDb();
  await db.put('studyNotes', notebook);
}

export async function deleteStudyNoteFromDb(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memStudyNotes.delete(id);
    return;
  }
  const db = await getDb();
  await db.delete('studyNotes', id);
}

export async function moveStudyNoteToFolder(
  id: string,
  folderId: string | null
): Promise<void> {
  if (!hasIndexedDb()) {
    const existing = memStudyNotes.get(id);
    if (!existing) return;
    memStudyNotes.set(id, {...existing, folderId, updatedAt: Date.now()});
    return;
  }
  const db = await getDb();
  const existing = await db.get('studyNotes', id);
  if (!existing) return;
  await db.put('studyNotes', {...existing, folderId, updatedAt: Date.now()});
}

export async function bulkPutStudyNotesToDb(
  notebooks: StudyNotebook[]
): Promise<void> {
  if (!hasIndexedDb()) {
    for (const nb of notebooks) memStudyNotes.set(nb.id, nb);
    return;
  }
  const db = await getDb();
  const tx = db.transaction('studyNotes', 'readwrite');
  for (const nb of notebooks) {
    await tx.store.put(nb);
  }
  await tx.done;
}

// --- Storage Stats ---

export async function getVaultStorageStats(): Promise<{
  fileCount: number;
  totalBytes: number;
  historyCount: number;
  signatureCount: number;
  studyNoteCount: number;
  quotaBytes: number | null;
}> {
  if (!hasIndexedDb()) {
    const files = Array.from(memFiles.values());
    return {
      fileCount: files.length,
      totalBytes: files.reduce((sum, f) => sum + f.size, 0),
      historyCount: memHistory.size,
      signatureCount: memSignatures.size,
      studyNoteCount: memStudyNotes.size,
      quotaBytes: null,
    };
  }
  const db = await getDb();
  const [files, history, signatures, studyNotes] = await Promise.all([
    db.getAll('files'),
    db.getAll('history'),
    db.getAll('signatures'),
    db.getAll('studyNotes'),
  ]);
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  let quotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      quotaBytes = est.quota ?? null;
    } catch {
      quotaBytes = null;
    }
  }
  return {
    fileCount: files.length,
    totalBytes,
    historyCount: history.length,
    signatureCount: signatures.length,
    studyNoteCount: studyNotes.length,
    quotaBytes,
  };
}
