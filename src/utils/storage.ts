import type {
  AppPreferences,
  HandwritingSettings,
  LeftPanelMode,
} from '../types/document';

const PREFS_KEY = 'folioforge_prefs_v1';
const LEFT_PANEL_KEY = 'folioforge_left_panel_v1';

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
    autoPauseMs: 1100,
    keepOriginalInkVisible: true,
    preferredEngine: 'auto',
    autoDetectScribbleErase: true,
    splitJoinEnabled: false,
    displayMode: 'raw',
  },
};

export const DEFAULT_HANDWRITING_SETTINGS: HandwritingSettings = {
  enabled: false,
  mode: 'manual',
  language: 'eng',
  autoPauseMs: 1100,
  keepOriginalInkVisible: true,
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
          autoPauseMs:
            typeof rawHw.autoPauseMs === 'number' &&
            Number.isFinite(rawHw.autoPauseMs)
              ? Math.max(500, Math.min(3000, Math.round(rawHw.autoPauseMs)))
              : 1100,
          keepOriginalInkVisible:
            rawHw.keepOriginalInkVisible === undefined
              ? true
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
        };
      })(),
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

export function loadLeftPanelMode(): LeftPanelMode {
  try {
    const raw = localStorage.getItem(LEFT_PANEL_KEY);
    if (
      raw === 'none' ||
      raw === 'thumbnails' ||
      raw === 'bookmarks' ||
      raw === 'comments' ||
      raw === 'changes' ||
      raw === 'signatures'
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
