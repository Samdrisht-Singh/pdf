import type {RecentDocumentRecord} from './sessionRestoreEngine';

/**
 * Display-only short filename formatter & near-duplicate grouping helpers.
 * Real filenames stored in Vault / IndexedDB / PDF tabs are NEVER mutated.
 */

const EXTENSION_RE = /^(.*?)(\.[a-zA-Z0-9]{1,6})$/;

/**
 * Formats a clean, short display label for tabs, Recent lists, and File Library
 * by stripping ChatGPT prefixes, copy counters like `-(1)` / ` (1)`, and timestamps,
 * while preserving meaningful numbered chapters/parts such as `EVS-1.pdf` or `EVS-2.pdf`.
 */
export function formatShortFileName(rawName: string): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return 'Untitled';

  const extMatch = EXTENSION_RE.exec(trimmed);
  let stem = extMatch ? extMatch[1] : trimmed;
  const ext = extMatch ? extMatch[2] : '';

  const originalStem = stem;

  // Strip ChatGPT export prefixes (repeatable)
  while (/^chatgpt[\s_-]+/i.test(stem)) {
    stem = stem.replace(/^chatgpt[\s_-]+/i, '');
  }

  // Iteratively strip trailing timestamps and copy counters without touching `-1` / ` 2` chapter numbers
  let prev = '';
  while (stem !== prev) {
    prev = stem;
    // Copy suffixes: `-(1)`, ` (1)`, `(2)`, `_copy`, ` copy`, `_copy (1)`
    stem = stem
      .replace(/[\s_-]*\(\d+\)\s*$/g, '')
      .replace(/(?:[\s_-]+)copy(?:\s*\(\d+\))?\s*$/i, '')
      // ISO dates / datetimes: `_2025-12-15`, `-2025-12-15_14-30-05`, ` 2025-12-15T14:30:05`
      .replace(/[\s_-]*\d{4}-\d{2}-\d{2}(?:[T\s_-]+\d{2}[-:]\d{2}(?:[-:]\d{2})?)?\s*$/i, '')
      // Compact date / datetime stamps: `_20251215`, `_20251215_143005`, `-20251215T1430`
      .replace(/[\s_-]+20\d{6}(?:[T\s_-]?\d{4,6})?\s*$/i, '')
      // Unix epoch timestamps (10-13 digits) preceded by separator
      .replace(/[\s_-]+\d{10,13}\s*$/g, '')
      .replace(/[\s_-]+$/g, '');
  }

  // Collapse repeated separators/spaces inside stem
  stem = stem.replace(/[_-]{2,}/g, '-').replace(/\s{2,}/g, ' ').trim();

  if (!stem) {
    stem = originalStem;
  }

  return `${stem}${ext}`;
}

/**
 * Canonical grouping key for collapsing near-duplicate versions of the same file
 * (e.g., `Notes.pdf`, `ChatGPT_Notes-(1).pdf`, `Notes_2025-12-15.pdf`) under one entry,
 * while keeping distinct files like `EVS-1.pdf` and `EVS-2.pdf` completely separate.
 */
export function getNearDuplicateGroupKey(rawName: string): string {
  const shortName = formatShortFileName(rawName);
  return shortName.trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface NearDuplicateGroup<T> {
  key: string;
  displayName: string;
  primary: T;
  versions: T[];
}

export function groupNearDuplicateItems<
  T extends {id: string; name: string; updatedAt?: number}
>(items: T[]): NearDuplicateGroup<T>[] {
  const groups = new Map<string, NearDuplicateGroup<T>>();
  for (const item of items) {
    const key = getNearDuplicateGroupKey(item.name);
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        key,
        displayName: formatShortFileName(item.name),
        primary: item,
        versions: [item],
      });
    } else {
      existing.versions.push(item);
      // Prefer the newest version as primary if caller didn't already put newest first
      if (
        typeof item.updatedAt === 'number' &&
        typeof existing.primary.updatedAt === 'number' &&
        item.updatedAt > existing.primary.updatedAt
      ) {
        existing.primary = item;
      }
    }
  }
  return Array.from(groups.values());
}

/**
 * Computes which RecentDocumentRecord contentHashes should also be removed when
 * files are deleted from the File Library so Recent and Library counts stay consistent.
 */
export function findOrphanedRecentHashesAfterVaultDelete<
  TVault extends {id: string; contentHash?: string; name?: string}
>(
  deletedVaultFiles: TVault[],
  remainingVaultFiles: TVault[],
  recentDocs: RecentDocumentRecord[]
): string[] {
  if (deletedVaultFiles.length === 0 || recentDocs.length === 0) return [];

  const remainingHashes = new Set<string>();
  const remainingIds = new Set<string>();
  const remainingNames = new Set<string>();

  for (const vf of remainingVaultFiles) {
    remainingIds.add(vf.id);
    if (vf.contentHash) remainingHashes.add(vf.contentHash);
    if (vf.name) remainingNames.add(vf.name);
  }

  const deletedHashes = new Set<string>();
  const deletedIds = new Set<string>();
  for (const vf of deletedVaultFiles) {
    deletedIds.add(vf.id);
    if (vf.contentHash) deletedHashes.add(vf.contentHash);
  }

  const orphanedHashes: string[] = [];
  for (const rec of recentDocs) {
    const matchesDeletedHash = deletedHashes.has(rec.contentHash);
    const matchesDeletedId = Boolean(rec.vaultFileId && deletedIds.has(rec.vaultFileId));
    if (!matchesDeletedHash && !matchesDeletedId) continue;

    const stillHasHash = remainingHashes.has(rec.contentHash);
    const stillHasId = Boolean(rec.vaultFileId && remainingIds.has(rec.vaultFileId));
    if (!stillHasHash && !stillHasId) {
      orphanedHashes.push(rec.contentHash);
    }
  }

  return orphanedHashes;
}

/**
 * Returns recent documents deduplicated cleanly against grouped library entries
 * so Recent count matches real active documents without stale ghosts.
 */
export function reconcileRecentDocumentsList<
  TVault extends {id: string; contentHash?: string; extension?: string}
>(
  recentDocs: RecentDocumentRecord[],
  vaultFiles: TVault[]
): RecentDocumentRecord[] {
  if (recentDocs.length === 0) return [];
  const pdfVault = vaultFiles.filter((f) => !f.extension || f.extension === 'pdf');
  const vaultIds = new Set(pdfVault.map((f) => f.id));
  const vaultHashes = new Set(
    pdfVault.map((f) => f.contentHash).filter((h): h is string => Boolean(h))
  );

  // Deduplicate by contentHash, keeping most recently opened
  const seen = new Map<string, RecentDocumentRecord>();
  for (const doc of recentDocs) {
    if (!doc.contentHash) continue;
    // If vault explicitly had a vaultFileId that was deleted and hash is absent from vault, drop ghost
    if (
      doc.vaultFileId &&
      pdfVault.length > 0 &&
      !vaultIds.has(doc.vaultFileId) &&
      !vaultHashes.has(doc.contentHash)
    ) {
      continue;
    }
    const prev = seen.get(doc.contentHash);
    if (!prev || doc.lastOpenedAt > prev.lastOpenedAt) {
      seen.set(doc.contentHash, doc);
    }
  }
  return Array.from(seen.values()).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
}
