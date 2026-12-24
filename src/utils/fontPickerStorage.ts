import {
  getAllAvailableFonts,
  isCustomFontId,
  isSystemFontId,
  resolveFontSpec,
  type BundledFontCatalogEntry,
} from '../engines/handwritingFontsEngine';
import type {TextEditFontFamily} from '../types/document';

export const FONT_SAMPLE_LINE = 'The quick brown fox · नमस्ते · ਸਤ ਸ੍ਰੀ ਅਕਾਲ';

export const FONT_SIZE_PRESETS = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48] as const;

export const FONT_COLOR_PRESETS = [
  {label: 'Ink Dark', value: '#141B29'},
  {label: 'Blue Ballpoint', value: '#1E3A8A'},
  {label: 'Black Gel', value: '#0F172A'},
  {label: 'Fountain Blue-Black', value: '#1E293B'},
  {label: 'Pencil Grey', value: '#4B5563'},
  {label: 'Correction Red', value: '#C62828'},
  {label: 'Emerald', value: '#047857'},
  {label: 'Violet', value: '#6D28D9'},
] as const;

export type FontPickerCategory =
  | 'all'
  | 'system'
  | 'custom'
  | 'handwriting'
  | 'sans'
  | 'serif'
  | 'mono'
  | 'hindi'
  | 'punjabi';

export const FONT_PICKER_CATEGORIES: Array<{
  id: FontPickerCategory;
  label: string;
}> = [
  {id: 'all', label: 'All'},
  {id: 'system', label: 'My Laptop'},
  {id: 'custom', label: 'Imported'},
  {id: 'handwriting', label: 'Handwriting'},
  {id: 'sans', label: 'Clean sans'},
  {id: 'serif', label: 'Serif'},
  {id: 'mono', label: 'Mono'},
  {id: 'hindi', label: 'Hindi'},
  {id: 'punjabi', label: 'Punjabi'},
];

const RECENT_FONTS_KEY = 'folioforge_recent_fonts_v1';
const FAVOURITE_FONTS_KEY = 'folioforge_favourite_fonts_v1';
const MAX_RECENT_FONTS = 6;
export const FAVOURITE_FONTS_CHANGED_EVENT = 'folioforge:favourite-fonts-changed';
export const RECENT_FONTS_CHANGED_EVENT = 'folioforge:recent-fonts-changed';

function emitFontPrefEvent(eventName: string): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(eventName));
  }
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const GURMUKHI_RE = /[\u0A00-\u0A7F]/;

function sanitizeFontIdList(raw: unknown): TextEditFontFamily[] {
  if (!Array.isArray(raw)) return [];
  const validIds = new Set<string>(
    getAllAvailableFonts().map((f) => f.id)
  );
  const out: TextEditFontFamily[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const normalized = item === 'handwriting' ? 'kalam' : item;
    if (
      (validIds.has(normalized) ||
        isCustomFontId(normalized) ||
        isSystemFontId(normalized)) &&
      !out.includes(normalized as TextEditFontFamily)
    ) {
      out.push(normalized as TextEditFontFamily);
    }
  }
  return out;
}

export function loadRecentFonts(): TextEditFontFamily[] {
  try {
    const raw = localStorage.getItem(RECENT_FONTS_KEY);
    if (!raw) return [];
    return sanitizeFontIdList(JSON.parse(raw)).slice(0, MAX_RECENT_FONTS);
  } catch {
    return [];
  }
}

export function recordRecentFont(fontId: string): TextEditFontFamily[] {
  const spec = resolveFontSpec(fontId);
  const id = spec.id as TextEditFontFamily;
  const current = loadRecentFonts().filter((item) => item !== id);
  const next = [id, ...current].slice(0, MAX_RECENT_FONTS);
  try {
    localStorage.setItem(RECENT_FONTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  emitFontPrefEvent(RECENT_FONTS_CHANGED_EVENT);
  return next;
}

export function loadFavouriteFonts(): TextEditFontFamily[] {
  try {
    const raw = localStorage.getItem(FAVOURITE_FONTS_KEY);
    if (!raw) return [];
    return sanitizeFontIdList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function isFavouriteFont(fontId: string): boolean {
  const normalized = fontId === 'handwriting' ? 'kalam' : fontId;
  return loadFavouriteFonts().includes(normalized as TextEditFontFamily);
}

export function toggleFavouriteFont(fontId: string): TextEditFontFamily[] {
  const spec = resolveFontSpec(fontId);
  const id = spec.id as TextEditFontFamily;
  const current = loadFavouriteFonts();
  const next = current.includes(id)
    ? current.filter((item) => item !== id)
    : [id, ...current];
  try {
    localStorage.setItem(FAVOURITE_FONTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  emitFontPrefEvent(FAVOURITE_FONTS_CHANGED_EVENT);
  return next;
}

export function subscribeFavouriteFonts(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAVOURITE_FONTS_KEY || e.key === null) listener();
  };
  window.addEventListener(FAVOURITE_FONTS_CHANGED_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(FAVOURITE_FONTS_CHANGED_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function subscribeRecentFonts(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === RECENT_FONTS_KEY || e.key === null) listener();
  };
  window.addEventListener(RECENT_FONTS_CHANGED_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(RECENT_FONTS_CHANGED_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function matchesFontCategory(
  entry: BundledFontCatalogEntry,
  category: FontPickerCategory
): boolean {
  switch (category) {
    case 'all':
      return true;
    case 'system':
      return entry.category === 'system' || Boolean(entry.isSystem);
    case 'custom':
      return entry.category === 'custom' || Boolean(entry.isCustom);
    case 'handwriting':
      return entry.category === 'handwriting';
    case 'sans':
      return entry.id === 'sans' || entry.id === 'display';
    case 'serif':
      return entry.id === 'serif';
    case 'mono':
      return entry.id === 'mono';
    case 'hindi':
      return entry.supportsDevanagari;
    case 'punjabi':
      return entry.supportsGurmukhi;
    default:
      return true;
  }
}

export function clampFontSizePx(val: unknown, fallback = 14): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(6, Math.min(96, Math.round(num)));
}

export interface FontScriptWarningInfo {
  hasDevanagariInText: boolean;
  hasGurmukhiInText: boolean;
  missingHindi: boolean;
  missingPunjabi: boolean;
  hindiFallbackId: 'kalam' | 'devanagari';
  hindiFallbackLabel: string;
  punjabiFallbackId: 'baloo-paaji-2' | 'gurmukhi';
  punjabiFallbackLabel: string;
  warningText: string | null;
}

export function getFontScriptWarnings(
  fontId: string | undefined | null,
  sampleText?: string
): FontScriptWarningInfo {
  const spec = resolveFontSpec(fontId);
  const textToCheck = sampleText ?? '';
  const hasDevanagariInText = DEVANAGARI_RE.test(textToCheck);
  const hasGurmukhiInText = GURMUKHI_RE.test(textToCheck);

  const missingHindi = !spec.supportsDevanagari;
  const missingPunjabi = !spec.supportsGurmukhi;

  const isHandwriting = spec.category === 'handwriting';
  const hindiFallbackId: 'kalam' | 'devanagari' = isHandwriting
    ? 'kalam'
    : 'devanagari';
  const hindiFallbackLabel = isHandwriting ? 'Kalam' : 'Noto Sans Devanagari';
  const punjabiFallbackId: 'baloo-paaji-2' | 'gurmukhi' = isHandwriting
    ? 'baloo-paaji-2'
    : 'gurmukhi';
  const punjabiFallbackLabel = isHandwriting
    ? 'Baloo Paaji 2'
    : 'Noto Sans Gurmukhi';

  const parts: string[] = [];
  if (missingHindi) {
    parts.push(`Hindi uses ${hindiFallbackLabel}`);
  }
  if (missingPunjabi) {
    parts.push(`Punjabi uses ${punjabiFallbackLabel}`);
  }

  return {
    hasDevanagariInText,
    hasGurmukhiInText,
    missingHindi,
    missingPunjabi,
    hindiFallbackId,
    hindiFallbackLabel,
    punjabiFallbackId,
    punjabiFallbackLabel,
    warningText:
      parts.length > 0
        ? `Auto-fallback active: ${parts.join(' · ')}.`
        : null,
  };
}
