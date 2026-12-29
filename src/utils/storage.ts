import type {
  AppPreferences,
  HandwritingSettings,
  LeftPanelMode,
} from '../types/document';
import {
  backupRawBeforeMigration,
  CURRENT_PREFS_SCHEMA_VERSION,
  migratePreferencesData,
} from './storageMigrations';

const PREFS_KEY = 'folioforge_prefs_v1';
const LEFT_PANEL_KEY = 'folioforge_left_panel_v1';

export const DEFAULT_PREFERENCES: AppPreferences = {
  schemaVersion: CURRENT_PREFS_SCHEMA_VERSION,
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
  readingWidth: 'comfortable',
  pinchZoomTarget: 'page',
  openDictionaryOnDoubleClick: false,
  showMeaningInSelectionPopup: true,
  defaultWritingFont: 'kalam',
  defaultFontSizePx: 14,
  handwritingSettings: {
    enabled: false,
    mode: 'manual',
    language: 'eng',
    caseMode: 'preserve',
    autoPauseMs: 1100,
    keepOriginalInkVisible: false,
    preferredEngine: 'auto',
    autoDetectScribbleErase: true,
    splitJoinEnabled: false,
    displayMode: 'raw',
  },
  accentColor: 'red',
  uiScale: 1,
  reducedMotion: false,
  toastDurationMs: 4200,
  confirmBeforeCloseUnsaved: false,
  defaultViewMode: 'continuous',
  defaultZoomPreset: 'fit-width',
  defaultToolOnOpen: 'select',
  startupBehavior: 'restore',
  customShortcuts: {},
  disabledShortcuts: [],
  shortcutPreset: 'default',
};

export const DEFAULT_HANDWRITING_SETTINGS: HandwritingSettings = {
  enabled: false,
  mode: 'manual',
  language: 'eng',
  autoPauseMs: 1100,
  keepOriginalInkVisible: false,
  preferredEngine: 'auto',
  autoDetectScribbleErase: true,
  splitJoinEnabled: false,
  displayMode: 'raw',
};

export function clampNotebookLineHeight(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 24;
  return Math.max(20, Math.min(32, Math.round(val)));
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {...DEFAULT_PREFERENCES};
    const rawParsed = JSON.parse(raw) as unknown;
    const mig = migratePreferencesData(rawParsed);
    if (mig.migrated) {
      backupRawBeforeMigration(localStorage, mig.fromVersion, raw);
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(mig.data));
      } catch {
        // ignore quota errors
      }
    }
    const parsed = mig.data as Partial<AppPreferences>;
    return {
      schemaVersion: CURRENT_PREFS_SCHEMA_VERSION,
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
      readingWidth:
        parsed.readingWidth === 'narrow' ||
        parsed.readingWidth === 'comfortable' ||
        parsed.readingWidth === 'wide'
          ? parsed.readingWidth
          : 'comfortable',
      pinchZoomTarget:
        parsed.pinchZoomTarget === 'page' || parsed.pinchZoomTarget === 'app'
          ? parsed.pinchZoomTarget
          : 'page',
      openDictionaryOnDoubleClick: Boolean(parsed.openDictionaryOnDoubleClick),
      showMeaningInSelectionPopup:
        parsed.showMeaningInSelectionPopup === undefined
          ? true
          : Boolean(parsed.showMeaningInSelectionPopup),
      defaultWritingFont:
        typeof parsed.defaultWritingFont === 'string' && parsed.defaultWritingFont.trim()
          ? (parsed.defaultWritingFont.trim() as AppPreferences['defaultWritingFont'])
          : DEFAULT_PREFERENCES.defaultWritingFont,
      defaultFontSizePx:
        typeof parsed.defaultFontSizePx === 'number' &&
        Number.isFinite(parsed.defaultFontSizePx)
          ? Math.max(8, Math.min(72, Math.round(parsed.defaultFontSizePx)))
          : DEFAULT_PREFERENCES.defaultFontSizePx,
      handwritingSettings: (() => {
        const rawHw = parsed.handwritingSettings;
        if (!rawHw || typeof rawHw !== 'object') {
          return {...DEFAULT_HANDWRITING_SETTINGS};
        }
        return {
          enabled: Boolean(rawHw.enabled),
          mode:
            rawHw.mode === 'manual' ||
            rawHw.mode === 'auto' ||
            rawHw.mode === 'write-box'
              ? rawHw.mode
              : 'manual',
          language:
            rawHw.language === 'eng' ||
            rawHw.language === 'hin' ||
            rawHw.language === 'pan' ||
            rawHw.language === 'auto'
              ? rawHw.language
              : 'eng',
          caseMode:
            rawHw.caseMode === 'preserve' ||
            rawHw.caseMode === 'sentence' ||
            rawHw.caseMode === 'upper'
              ? rawHw.caseMode
              : 'preserve',
          autoPauseMs:
            typeof rawHw.autoPauseMs === 'number' &&
            Number.isFinite(rawHw.autoPauseMs)
              ? Math.max(500, Math.min(3000, Math.round(rawHw.autoPauseMs)))
              : 1100,
          keepOriginalInkVisible:
            rawHw.keepOriginalInkVisible === undefined
              ? false
              : Boolean(rawHw.keepOriginalInkVisible),
          preferredEngine:
            rawHw.preferredEngine === 'auto' ||
            rawHw.preferredEngine === 'browser-api' ||
            rawHw.preferredEngine === 'onnx-pack' ||
            rawHw.preferredEngine === 'tesseract-fallback'
              ? rawHw.preferredEngine
              : 'auto',
          autoDetectScribbleErase:
            rawHw.autoDetectScribbleErase === undefined
              ? true
              : Boolean(rawHw.autoDetectScribbleErase),
          splitJoinEnabled: Boolean(rawHw.splitJoinEnabled),
          displayMode:
            rawHw.displayMode === 'neat' || rawHw.displayMode === 'raw'
              ? rawHw.displayMode
              : 'raw',
        };
      })(),
      accentColor:
        parsed.accentColor === 'red' ||
        parsed.accentColor === 'blue' ||
        parsed.accentColor === 'emerald' ||
        parsed.accentColor === 'violet' ||
        parsed.accentColor === 'amber' ||
        parsed.accentColor === 'slate'
          ? parsed.accentColor
          : 'red',
      uiScale:
        parsed.uiScale === 0.9 ||
        parsed.uiScale === 1 ||
        parsed.uiScale === 1.1 ||
        parsed.uiScale === 1.2
          ? parsed.uiScale
          : 1,
      reducedMotion: Boolean(parsed.reducedMotion),
      toastDurationMs:
        typeof parsed.toastDurationMs === 'number' &&
        Number.isFinite(parsed.toastDurationMs)
          ? Math.max(1500, Math.min(10000, Math.round(parsed.toastDurationMs)))
          : 4200,
      confirmBeforeCloseUnsaved: Boolean(parsed.confirmBeforeCloseUnsaved),
      defaultViewMode:
        parsed.defaultViewMode === 'single' ||
        parsed.defaultViewMode === 'double' ||
        parsed.defaultViewMode === 'continuous'
          ? parsed.defaultViewMode
          : 'continuous',
      defaultZoomPreset:
        parsed.defaultZoomPreset === 'fit-width' ||
        parsed.defaultZoomPreset === 'fit-page' ||
        parsed.defaultZoomPreset === '100' ||
        parsed.defaultZoomPreset === '125' ||
        parsed.defaultZoomPreset === '150'
          ? parsed.defaultZoomPreset
          : 'fit-width',
      defaultToolOnOpen:
        parsed.defaultToolOnOpen === 'select' ||
        parsed.defaultToolOnOpen === 'highlight' ||
        parsed.defaultToolOnOpen === 'text' ||
        parsed.defaultToolOnOpen === 'stylus'
          ? parsed.defaultToolOnOpen
          : 'select',
      startupBehavior:
        parsed.startupBehavior === 'restore' ||
        parsed.startupBehavior === 'start-screen'
          ? parsed.startupBehavior
          : 'restore',
      customShortcuts:
        parsed.customShortcuts && typeof parsed.customShortcuts === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.customShortcuts).filter(
                (entry): entry is [string, string] =>
                  typeof entry[0] === 'string' && typeof entry[1] === 'string'
              )
            )
          : {},
      disabledShortcuts: Array.isArray(parsed.disabledShortcuts)
        ? parsed.disabledShortcuts.filter((x): x is string => typeof x === 'string')
        : [],
      shortcutPreset:
        parsed.shortcutPreset === 'default' ||
        parsed.shortcutPreset === 'office' ||
        parsed.shortcutPreset === 'minimal'
          ? parsed.shortcutPreset
          : 'default',
    };
  } catch {
    return {...DEFAULT_PREFERENCES};
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({...prefs, schemaVersion: CURRENT_PREFS_SCHEMA_VERSION})
    );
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

export function loadLeftPanelMode(): LeftPanelMode {
  try {
    const raw = localStorage.getItem(LEFT_PANEL_KEY);
    if (
      raw === 'none' ||
      raw === 'thumbnails' ||
      raw === 'bookmarks' ||
      raw === 'comments' ||
      raw === 'changes' ||
      raw === 'signatures' ||
      raw === 'studio'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'thumbnails';
}

export function saveLeftPanelMode(mode: LeftPanelMode): void {
  try {
    localStorage.setItem(LEFT_PANEL_KEY, mode);
  } catch {
    // ignore
  }
}

export function docPositionKey(name: string, byteLength: number): string {
  return `${name}::${byteLength}`;
}
