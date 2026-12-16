import type {AppPreferences} from '../types/document';

const PREFS_KEY = 'folioforge_prefs_v1';

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'light',
  notebookMode: false,
  notebookPaper: 'ruled',
  notebookLineHeight: 24,
  notesFont: 'handwriting',
  defaultPageSize: 'A4',
  defaultImageQuality: 0.85,
  lastPositions: {},
  includeExportAttribution: false,
  performanceMode: false,
  selectionMode: 'auto',
  templateSpellcheck: false,
};

export function clampNotebookLineHeight(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 24;
  return Math.max(20, Math.min(32, Math.round(val)));
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {...DEFAULT_PREFERENCES};
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      theme:
        parsed.theme === 'dark' ||
        parsed.theme === 'light' ||
        parsed.theme === 'system'
          ? parsed.theme
          : DEFAULT_PREFERENCES.theme,
      notebookMode: Boolean(parsed.notebookMode),
      notebookPaper:
        parsed.notebookPaper === 'ruled' ||
        parsed.notebookPaper === 'grid' ||
        parsed.notebookPaper === 'dotted' ||
        parsed.notebookPaper === 'plain' ||
        parsed.notebookPaper === 'cornell' ||
        parsed.notebookPaper === 'twocolumn'
          ? parsed.notebookPaper
          : DEFAULT_PREFERENCES.notebookPaper,
      notebookLineHeight: clampNotebookLineHeight(parsed.notebookLineHeight),
      notesFont:
        parsed.notesFont === 'handwriting' || parsed.notesFont === 'normal'
          ? parsed.notesFont
          : DEFAULT_PREFERENCES.notesFont,
      defaultPageSize:
        parsed.defaultPageSize === 'A4' ||
        parsed.defaultPageSize === 'Letter' ||
        parsed.defaultPageSize === 'Legal'
          ? parsed.defaultPageSize
          : DEFAULT_PREFERENCES.defaultPageSize,
      defaultImageQuality:
        typeof parsed.defaultImageQuality === 'number' &&
        parsed.defaultImageQuality >= 0.1 &&
        parsed.defaultImageQuality <= 1
          ? parsed.defaultImageQuality
          : DEFAULT_PREFERENCES.defaultImageQuality,
      lastPositions:
        parsed.lastPositions && typeof parsed.lastPositions === 'object'
          ? parsed.lastPositions
          : {},
      includeExportAttribution: Boolean(parsed.includeExportAttribution),
      performanceMode: Boolean(parsed.performanceMode),
      selectionMode:
        parsed.selectionMode === 'auto' ||
        parsed.selectionMode === 'app' ||
        parsed.selectionMode === 'browser'
          ? parsed.selectionMode
          : 'auto',
      templateSpellcheck: Boolean(parsed.templateSpellcheck),
    };
  } catch {
    return {...DEFAULT_PREFERENCES};
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function clearPreferences(): AppPreferences {
  try {
    localStorage.removeItem(PREFS_KEY);
  } catch {
    // ignore
  }
  return {...DEFAULT_PREFERENCES};
}

export function docPositionKey(name: string, byteLength: number): string {
  return `${name}::${byteLength}`;
}
