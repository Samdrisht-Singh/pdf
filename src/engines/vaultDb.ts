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
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<FolioForgeDB>> | null = null;

function getDb(): Promise<IDBPDatabase<FolioForgeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FolioForgeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('files')) {
          const store = db.createObjectStore('files', {keyPath: 'id'});
          store.createIndex('by-folder', 'folderId');
          store.createIndex('by-updated', 'updatedAt');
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
  const db = await getDb();
  const all = await db.getAll('files');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveVaultFile(
  input: Omit<VaultFile, 'id' | 'createdAt' | 'updatedAt'> & {id?: string}
): Promise<VaultFile> {
  const db = await getDb();
  const now = Date.now();
  const existing = input.id ? await db.get('files', input.id) : undefined;
  const record: VaultFile = {
    id: input.id ?? `file-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name,
    mimeType: input.mimeType,
    extension: input.extension,
    size: input.bytes.byteLength,
    folderId: input.folderId,
    isFavorite: input.isFavorite,
    source: input.source,
    bytes: input.bytes.slice(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.put('files', record);
  return record;
}

export async function renameVaultFile(id: string, newName: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get('files', id);
  if (!existing) return;
  const trimmed = newName.trim();
  if (!trimmed) return;
  const extMatch = trimmed.match(/\.([a-zA-Z0-9]+)$/);
  await db.put('files', {
    ...existing,
    name: trimmed,
    extension: extMatch ? extMatch[1].toLowerCase() : existing.extension,
    updatedAt: Date.now(),
  });
}

export async function toggleFavoriteVaultFile(id: string): Promise<boolean> {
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
  const db = await getDb();
  const existing = await db.get('files', id);
  if (!existing) return;
  await db.put('files', {...existing, folderId, updatedAt: Date.now()});
}

export async function deleteVaultFiles(ids: string[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('files', 'readwrite');
  for (const id of ids) {
    await tx.store.delete(id);
  }
  await tx.done;
}

export async function clearVaultFiles(): Promise<void> {
  const db = await getDb();
  await db.clear('files');
}

// --- Folders ---

export async function listFolders(): Promise<VaultFolder[]> {
  const db = await getDb();
  const all = await db.getAll('folders');
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createFolder(name: string): Promise<VaultFolder> {
  const db = await getDb();
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Folder name cannot be empty.');
  const folder: VaultFolder = {
    id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    createdAt: Date.now(),
  };
  await db.put('folders', folder);
  return folder;
}

export async function deleteFolder(folderId: string): Promise<void> {
  const db = await getDb();
  const files = await db.getAll('files');
  const tx = db.transaction(['files', 'folders'], 'readwrite');
  for (const f of files) {
    if (f.folderId === folderId) {
      await tx.objectStore('files').put({...f, folderId: null});
    }
  }
  await tx.objectStore('folders').delete(folderId);
  await tx.done;
}

// --- History ---

export async function listHistory(): Promise<HistoryEntry[]> {
  const db = await getDb();
  const all = await db.getAll('history');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addHistoryEntry(
  entry: Omit<HistoryEntry, 'id' | 'createdAt'>
): Promise<HistoryEntry> {
  const db = await getDb();
  const record: HistoryEntry = {
    ...entry,
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  };
  await db.put('history', record);
  return record;
}

export async function clearHistory(): Promise<void> {
  const db = await getDb();
  await db.clear('history');
}

// --- Signatures ---

export async function listSignatures(): Promise<SavedSignature[]> {
  const db = await getDb();
  const all = await db.getAll('signatures');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveSignature(
  label: string,
  dataUrl: string
): Promise<SavedSignature> {
  const db = await getDb();
  const sig: SavedSignature = {
    id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: label.trim() || 'Signature',
    dataUrl,
    createdAt: Date.now(),
  };
  await db.put('signatures', sig);
  return sig;
}

export async function deleteSignature(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('signatures', id);
}

// --- Study Notes ---

export async function listStudyNotesFromDb(): Promise<StudyNotebook[]> {
  const db = await getDb();
  const all = await db.getAll('studyNotes');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveStudyNoteToDb(notebook: StudyNotebook): Promise<void> {
  const db = await getDb();
  await db.put('studyNotes', notebook);
}

export async function deleteStudyNoteFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('studyNotes', id);
}

export async function bulkPutStudyNotesToDb(
  notebooks: StudyNotebook[]
): Promise<void> {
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
