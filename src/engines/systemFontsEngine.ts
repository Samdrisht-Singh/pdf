import type {SystemFontFamilyId} from '../types/document';
import {
  buildCustomFontCssFamily,
  CUSTOM_FONTS_CHANGED_EVENT,
  setSystemFontCatalogEntries,
  SYSTEM_FONTS_PREFIX,
  type BundledFontCatalogEntry,
} from './handwritingFontsEngine';

const SYSTEM_FONTS_STORAGE_KEY = 'folioforge_system_fonts_v1';

export interface SystemFontRecord {
  id: SystemFontFamilyId;
  family: string;
  supportsDevanagari: boolean;
  supportsGurmukhi: boolean;
}

export interface FontFolderLocation {
  osKey: 'windows' | 'macos' | 'linux';
  label: string;
  path: string;
  note: string;
}

export const FONT_FOLDER_LOCATIONS: FontFolderLocation[] = [
  {
    osKey: 'windows',
    label: 'Windows (all users & Microsoft)',
    path: 'C:\\Windows\\Fonts',
    note: 'Calibri, Segoe UI, Cambria, Times New Roman, Consolas, Arial, etc.',
  },
  {
    osKey: 'windows',
    label: 'Windows (installed by you)',
    path: '%LOCALAPPDATA%\\Microsoft\\Windows\\Fonts',
    note: 'Fonts installed only for your Windows account (Press Win+R & paste).',
  },
  {
    osKey: 'macos',
    label: 'macOS (system & user)',
    path: '/Library/Fonts',
    note: 'Also check ~/Library/Fonts for user-installed fonts.',
  },
  {
    osKey: 'linux',
    label: 'Linux (system & user)',
    path: '/usr/share/fonts',
    note: 'Also check ~/.local/share/fonts for user-installed fonts.',
  },
];

export function detectOsKey(): 'windows' | 'macos' | 'linux' {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = `${navigator.userAgent ?? ''} ${navigator.platform ?? ''}`.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  return 'linux';
}

interface LocalFontDataLike {
  family?: string;
  fullName?: string;
  postscriptName?: string;
  style?: string;
}

type QueryLocalFontsFn = () => Promise<LocalFontDataLike[]>;

export function isLocalFontAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as {queryLocalFonts?: QueryLocalFontsFn})
      .queryLocalFonts === 'function'
  );
}

const DEVANAGARI_FAMILY_TOKENS = [
  'mangal',
  'nirmala',
  'aparajita',
  'kokila',
  'utsaah',
  'devanagari',
  'kohinoor devanagari',
  'lohit devanagari',
  'kruti',
  'shruti',
  'noto sans devanagari',
  'noto serif devanagari',
];

const GURMUKHI_FAMILY_TOKENS = [
  'raavi',
  'gurmukhi',
  'nirmala',
  'kohinoor gurmukhi',
  'lohit gurmukhi',
  'noto sans gurmukhi',
  'baloo paaji',
];

function slugifyFamily(family: string): string {
  const cleaned = family
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  if (cleaned) return cleaned;
  let hash = 0;
  for (let i = 0; i < family.length; i += 1) {
    hash = (hash * 31 + family.charCodeAt(i)) | 0;
  }
  return `f-${Math.abs(hash).toString(36)}`;
}

function detectIndicSupport(family: string): {
  supportsDevanagari: boolean;
  supportsGurmukhi: boolean;
} {
  const lower = family.toLowerCase();
  return {
    supportsDevanagari: DEVANAGARI_FAMILY_TOKENS.some((tok) =>
      lower.includes(tok)
    ),
    supportsGurmukhi: GURMUKHI_FAMILY_TOKENS.some((tok) => lower.includes(tok)),
  };
}

function buildSystemCatalogEntry(rec: SystemFontRecord): BundledFontCatalogEntry {
  const scripts: string[] = ['Laptop / System'];
  if (rec.supportsDevanagari) scripts.push('Hindi');
  if (rec.supportsGurmukhi) scripts.push('Punjabi');

  const fallbackParts: string[] = [];
  if (!rec.supportsDevanagari) fallbackParts.push('Hindi falls back to Kalam / Noto Sans Devanagari.');
  if (!rec.supportsGurmukhi) fallbackParts.push('Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.');
  fallbackParts.push('PDF export uses standard text unless you Import the .ttf/.otf file.');

  return {
    id: rec.id,
    label: rec.family,
    shortLabel:
      rec.family.length > 18 ? `${rec.family.slice(0, 16).trim()}…` : rec.family,
    category: 'system',
    cssFamily: buildCustomFontCssFamily(rec.family),
    canvasFontName: rec.family,
    previewSample: `${rec.family} · 0123456789`,
    scriptCoverage: scripts.join(' · '),
    fallbackNote: fallbackParts.join(' '),
    ascentRatio: 0.95,
    descentRatio: 0.25,
    recommendedSizeRatio: 0.62,
    packageName: 'Local Laptop Font',
    version: 'OS Installed',
    license: 'System (Local)',
    attribution: 'Loaded directly from your device via browser Local Font Access.',
    supportsRealBold: true,
    supportsDevanagari: rec.supportsDevanagari,
    supportsGurmukhi: rec.supportsGurmukhi,
    latinWoff2: '',
    isSystem: true,
  };
}

function notifyFontsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CUSTOM_FONTS_CHANGED_EVENT));
  }
}

export function loadSavedSystemFonts(): SystemFontRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SYSTEM_FONTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: SystemFontRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const family =
        typeof (item as {family?: unknown}).family === 'string'
          ? (item as {family: string}).family.trim()
          : '';
      if (!family) continue;
      const lower = family.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      const id =
        typeof (item as {id?: unknown}).id === 'string' &&
        (item as {id: string}).id.startsWith(SYSTEM_FONTS_PREFIX)
          ? ((item as {id: string}).id as SystemFontFamilyId)
          : (`${SYSTEM_FONTS_PREFIX}${slugifyFamily(family)}` as SystemFontFamilyId);
      const detected = detectIndicSupport(family);
      out.push({
        id,
        family,
        supportsDevanagari:
          typeof (item as {supportsDevanagari?: unknown}).supportsDevanagari ===
          'boolean'
            ? Boolean((item as {supportsDevanagari: boolean}).supportsDevanagari)
            : detected.supportsDevanagari,
        supportsGurmukhi:
          typeof (item as {supportsGurmukhi?: unknown}).supportsGurmukhi ===
          'boolean'
            ? Boolean((item as {supportsGurmukhi: boolean}).supportsGurmukhi)
            : detected.supportsGurmukhi,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveSystemFonts(records: SystemFontRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SYSTEM_FONTS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

export function syncSystemFontsRegistry(): SystemFontRecord[] {
  const records = loadSavedSystemFonts();
  setSystemFontCatalogEntries(records.map(buildSystemCatalogEntry));
  return records;
}

export async function scanAndSaveSystemFonts(): Promise<SystemFontRecord[]> {
  if (!isLocalFontAccessSupported()) {
    throw new Error(
      'Your browser does not support automatic laptop font loading. Open in Chrome/Edge on desktop, or click Import to add .ttf/.otf files from your Fonts folder.'
    );
  }
  const fn = (window as unknown as {queryLocalFonts: QueryLocalFontsFn})
    .queryLocalFonts;
  const list = await fn();
  if (!Array.isArray(list)) {
    throw new Error('Could not read fonts from your laptop.');
  }

  const byFamily = new Map<string, SystemFontRecord>();
  const usedIds = new Set<string>();

  for (const font of list) {
    const family = typeof font?.family === 'string' ? font.family.trim() : '';
    if (!family) continue;
    const lowerKey = family.toLowerCase();
    if (byFamily.has(lowerKey)) continue;

    let slug = slugifyFamily(family);
    let candidateId = `${SYSTEM_FONTS_PREFIX}${slug}` as SystemFontFamilyId;
    let suffix = 2;
    while (usedIds.has(candidateId)) {
      candidateId = `${SYSTEM_FONTS_PREFIX}${slug}-${suffix}` as SystemFontFamilyId;
      suffix += 1;
    }
    usedIds.add(candidateId);

    const indic = detectIndicSupport(family);
    byFamily.set(lowerKey, {
      id: candidateId,
      family,
      supportsDevanagari: indic.supportsDevanagari,
      supportsGurmukhi: indic.supportsGurmukhi,
    });
  }

  const records = Array.from(byFamily.values()).sort((a, b) =>
    a.family.localeCompare(b.family, undefined, {sensitivity: 'base'})
  );

  saveSystemFonts(records);
  setSystemFontCatalogEntries(records.map(buildSystemCatalogEntry));
  notifyFontsChanged();
  return records;
}

export function clearSavedSystemFonts(): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(SYSTEM_FONTS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  setSystemFontCatalogEntries([]);
  notifyFontsChanged();
}
