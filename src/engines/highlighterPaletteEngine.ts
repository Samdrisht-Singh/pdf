import {MARKER_PRESETS} from './textSelectionGeometry';

export type HighlighterIntensity = 'soft' | 'normal' | 'vivid';

export interface CustomHighlighterSwatch {
  id: string;
  label: string;
  hex: string;
  meaning?: string;
}

export interface HighlighterPaletteSettings {
  intensity: HighlighterIntensity;
  customSwatches: CustomHighlighterSwatch[];
  /** Optional custom meaning overrides keyed by preset id (e.g. 'yellow') */
  customMeanings: Record<string, string>;
  /** Recently picked hexes (up to 6) for 1-click reuse */
  recentHexes: string[];
}

const STORAGE_KEY = 'ff_highlighter_palette_v1';

export const HIGHLIGHT_INTENSITY_OPACITY: Record<HighlighterIntensity, number> = {
  soft: 0.28,
  normal: 0.44,
  vivid: 0.64,
};

export const DEFAULT_HIGHLIGHTER_SETTINGS: HighlighterPaletteSettings = {
  intensity: 'normal',
  customSwatches: [],
  customMeanings: {},
  recentHexes: [],
};

export function normalizeHexColor(hex: string): string {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[0] + clean[0];
    const g = clean[1] + clean[1];
    const b = clean[2] + clean[2];
    return `#${(r + g + b).toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return '#FDE047';
}

export function loadHighlighterSettings(): HighlighterPaletteSettings {
  try {
    if (typeof localStorage === 'undefined') return {...DEFAULT_HIGHLIGHTER_SETTINGS};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_HIGHLIGHTER_SETTINGS};
    const parsed = JSON.parse(raw) as Partial<HighlighterPaletteSettings>;
    const intensity: HighlighterIntensity =
      parsed.intensity === 'soft' ||
      parsed.intensity === 'normal' ||
      parsed.intensity === 'vivid'
        ? parsed.intensity
        : 'normal';
    const customSwatches = Array.isArray(parsed.customSwatches)
      ? parsed.customSwatches
          .filter(
            (s): s is CustomHighlighterSwatch =>
              Boolean(s && typeof s.id === 'string' && typeof s.hex === 'string')
          )
          .slice(0, 12)
      : [];
    const customMeanings =
      parsed.customMeanings && typeof parsed.customMeanings === 'object'
        ? parsed.customMeanings
        : {};
    const recentHexes = Array.isArray(parsed.recentHexes)
      ? parsed.recentHexes.filter((h): h is string => typeof h === 'string').slice(0, 6)
      : [];
    return {intensity, customSwatches, customMeanings, recentHexes};
  } catch {
    return {...DEFAULT_HIGHLIGHTER_SETTINGS};
  }
}

export function saveHighlighterSettings(
  next: HighlighterPaletteSettings
): HighlighterPaletteSettings {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function addCustomHighlighterSwatch(
  settings: HighlighterPaletteSettings,
  hex: string,
  label?: string,
  meaning?: string
): HighlighterPaletteSettings {
  const norm = normalizeHexColor(hex);
  const existingIdx = settings.customSwatches.findIndex(
    (s) => s.hex.toLowerCase() === norm.toLowerCase()
  );
  const swatch: CustomHighlighterSwatch = {
    id:
      existingIdx >= 0
        ? settings.customSwatches[existingIdx].id
        : `hl-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    hex: norm,
    label: (label || '').trim() || `Custom ${norm}`,
    meaning: (meaning || '').trim() || undefined,
  };
  const nextSwatches =
    existingIdx >= 0
      ? settings.customSwatches.map((s, idx) => (idx === existingIdx ? swatch : s))
      : [...settings.customSwatches, swatch].slice(-12);
  return saveHighlighterSettings({
    ...settings,
    customSwatches: nextSwatches,
    recentHexes: [
      norm,
      ...settings.recentHexes.filter((h) => h.toLowerCase() !== norm.toLowerCase()),
    ].slice(0, 6),
  });
}

export function removeCustomHighlighterSwatch(
  settings: HighlighterPaletteSettings,
  swatchId: string
): HighlighterPaletteSettings {
  return saveHighlighterSettings({
    ...settings,
    customSwatches: settings.customSwatches.filter((s) => s.id !== swatchId),
  });
}

export function recordRecentHighlighterHex(
  settings: HighlighterPaletteSettings,
  hex: string
): HighlighterPaletteSettings {
  const norm = normalizeHexColor(hex);
  return saveHighlighterSettings({
    ...settings,
    recentHexes: [
      norm,
      ...settings.recentHexes.filter((h) => h.toLowerCase() !== norm.toLowerCase()),
    ].slice(0, 6),
  });
}

export function resolveHighlighterMeaning(
  hex: string,
  settings: HighlighterPaletteSettings = loadHighlighterSettings()
): {label: string; meaning?: string} {
  const norm = normalizeHexColor(hex).toLowerCase();
  const preset = MARKER_PRESETS.find((p) => p.hex.toLowerCase() === norm);
  if (preset) {
    return {
      label: preset.label,
      meaning: settings.customMeanings[preset.id] || preset.meaning,
    };
  }
  const custom = settings.customSwatches.find((s) => s.hex.toLowerCase() === norm);
  if (custom) {
    return {label: custom.label, meaning: custom.meaning};
  }
  return {label: hex.toUpperCase()};
}

export function intensityToOpacity(intensity: HighlighterIntensity): number {
  return HIGHLIGHT_INTENSITY_OPACITY[intensity] ?? 0.44;
}
