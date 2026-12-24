/**
 * Study Asset Vault IndexedDB Persistence & Offline Fuzzy Search Engine.
 *
 * Stores user-uploaded/custom diagrams and imported bulk `.json` asset packs
 * (scales cleanly to 500+ assets without bloating initial bundle size).
 */
import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {VaultAssetPin, VaultAssetRecord, VaultSubjectId} from '../types/document';

interface StudyVaultDB extends DBSchema {
  assets: {
    key: string;
    value: VaultAssetRecord;
    indexes: {'by-subject': string};
  };
}

const DB_NAME = 'folioforge_study_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'assets';
export const VAULT_CHANGED_EVENT = 'ff-study-vault-changed';

let dbPromise: Promise<IDBPDatabase<StudyVaultDB>> | null = null;

function getDb(): Promise<IDBPDatabase<StudyVaultDB>> {
  if (!dbPromise) {
    dbPromise = openDB<StudyVaultDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {keyPath: 'id'});
          store.createIndex('by-subject', 'subject');
        }
      },
    });
  }
  return dbPromise;
}

function notifyVaultChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VAULT_CHANGED_EVENT));
  }
}

export async function listCustomVaultAssets(): Promise<VaultAssetRecord[]> {
  try {
    const db = await getDb();
    const all = await db.getAll(STORE_NAME);
    return all.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  } catch {
    return [];
  }
}

export async function saveCustomVaultAsset(asset: VaultAssetRecord): Promise<VaultAssetRecord> {
  const clean: VaultAssetRecord = {
    ...asset,
    id: asset.id || `va-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    builtIn: false,
    createdAt: asset.createdAt ?? Date.now(),
  };
  const db = await getDb();
  await db.put(STORE_NAME, clean);
  notifyVaultChanged();
  return clean;
}

export async function deleteCustomVaultAsset(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(STORE_NAME, id);
    notifyVaultChanged();
  } catch {
    // ignore
  }
}

export async function importVaultPackJson(jsonText: string): Promise<{added: number; skipped: number}> {
  const parsed = JSON.parse(jsonText) as
    | VaultAssetRecord[]
    | {assets?: VaultAssetRecord[]; packName?: string};
  const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.assets) ? parsed.assets : [];
  if (items.length === 0) {
    throw new Error('No valid assets found in JSON pack.');
  }
  const db = await getDb();
  let added = 0;
  let skipped = 0;
  const tx = db.transaction(STORE_NAME, 'readwrite');
  for (const raw of items) {
    if (!raw || typeof raw.title !== 'string' || typeof raw.artSrc !== 'string') {
      skipped += 1;
      continue;
    }
    const labelMap: VaultAssetPin[] = Array.isArray(raw.labelMap) ? raw.labelMap : [];
    const safeAsset: VaultAssetRecord = {
      id: raw.id || `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: raw.title.slice(0, 120),
      subject: (raw.subject || 'custom') as VaultSubjectId,
      subCategory: raw.subCategory || 'Imported',
      viewType: raw.viewType || 'schematic',
      keywords: Array.isArray(raw.keywords) ? raw.keywords.map(String) : [],
      synonyms: Array.isArray(raw.synonyms) ? raw.synonyms.map(String) : [],
      artSrc: raw.artSrc,
      isInlineSvg: Boolean(raw.isInlineSvg),
      width: Number(raw.width) || 400,
      height: Number(raw.height) || 300,
      labelMap,
      builtIn: false,
      createdAt: raw.createdAt ?? Date.now(),
    };
    await tx.store.put(safeAsset);
    added += 1;
  }
  await tx.done;
  notifyVaultChanged();
  return {added, skipped};
}

export function exportVaultPackJson(assets: VaultAssetRecord[], packName = 'FolioForge Custom Vault Pack'): string {
  return JSON.stringify(
    {
      schema: 'folioforge-vault-pack-v1',
      packName,
      exportedAt: new Date().toISOString(),
      assets: assets.map((a) => ({...a, builtIn: false})),
    },
    null,
    2
  );
}

export function subscribeVaultChanges(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(VAULT_CHANGED_EVENT, cb);
  return () => window.removeEventListener(VAULT_CHANGED_EVENT, cb);
}

/**
 * Lightweight bounded Levenshtein distance for typo-tolerant offline search.
 */
function levenshtein(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 4;
  const m = a.length;
  const n = b.length;
  const dp: number[] = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}

function tokenMatches(queryToken: string, haystack: string[]): boolean {
  for (const term of haystack) {
    if (term.includes(queryToken) || queryToken.includes(term)) return true;
    if (queryToken.length >= 4) {
      const words = term.split(/[\s\-_/]+/);
      for (const w of words) {
        if (w.length >= 4 && levenshtein(queryToken, w) <= (queryToken.length >= 7 ? 2 : 1)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Offline fuzzy keyword + synonym + label search across 500+ assets.
 */
export function searchVaultAssets(
  assets: VaultAssetRecord[],
  query: string,
  subject: VaultSubjectId | 'all' = 'all',
  subCategory = 'All'
): VaultAssetRecord[] {
  const filteredByCat = assets.filter((a) => {
    if (subject === 'custom') {
      if (a.subject !== 'custom' && a.builtIn !== false) return false;
    } else if (subject !== 'all' && a.subject !== subject) {
      return false;
    }
    if (subCategory !== 'All' && a.subCategory !== subCategory) return false;
    return true;
  });

  const q = query.trim().toLowerCase();
  if (!q) return filteredByCat;

  const qTokens = q.split(/\s+/).filter(Boolean);
  const scored: Array<{asset: VaultAssetRecord; score: number}> = [];

  for (const asset of filteredByCat) {
    const titleLow = asset.title.toLowerCase();
    const subLow = asset.subCategory.toLowerCase();
    const kws = asset.keywords.map((k) => k.toLowerCase());
    const syns = asset.synonyms.map((s) => s.toLowerCase());
    const pinLabels = asset.labelMap.map((p) => p.label.toLowerCase());
    const fullHay = [titleLow, subLow, asset.viewType.toLowerCase(), ...kws, ...syns, ...pinLabels];

    let allMatch = true;
    let score = 0;

    for (const tok of qTokens) {
      if (!tokenMatches(tok, fullHay)) {
        allMatch = false;
        break;
      }
      if (titleLow.includes(tok)) score += 10;
      if (kws.some((k) => k.includes(tok))) score += 6;
      if (syns.some((s) => s.includes(tok))) score += 5;
      if (pinLabels.some((l) => l.includes(tok))) score += 4;
      if (subLow.includes(tok)) score += 2;
    }

    if (allMatch) {
      scored.push({asset, score});
    }
  }

  return scored.sort((a, b) => b.score - a.score).map((s) => s.asset);
}
