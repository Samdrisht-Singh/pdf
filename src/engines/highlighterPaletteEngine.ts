import {MARKER_PRESETS} from './textSelectionGeometry';

export type HighlighterIntensity = 'soft' | 'normal' | 'vivid';
export type ToolbarDotCount = 4 | 5 | 6;

export interface CustomHighlighterSwatch {
  id: string;
  label: string;
  hex: string;
  meaning?: string;
}

export interface ToolbarHighlighterDot {
  id: string;
  hex: string;
  label?: string;
  pinned?: boolean;
  lastUsedAt: number;
}

export interface HighlighterPaletteSettings {
  intensity: HighlighterIntensity;
  customSwatches: CustomHighlighterSwatch[];
  /** Optional custom meaning overrides keyed by preset id (e.g. 'yellow') */
  customMeanings: Record<string, string>;
  /** Recently picked hexes (up to 6) for 1-click reuse */
  recentHexes: string[];
  /** Dynamic toolbar dots (4 / 5 / 6) synced across desktop toolbar, selection popup, mobile bar & cloud sync */
  toolbarDotCount: ToolbarDotCount;
  toolbarDots: ToolbarHighlighterDot[];
}

const STORAGE_KEY = 'ff_highlighter_palette_v1';

export const HIGHLIGHT_INTENSITY_OPACITY: Record<HighlighterIntensity, number> = {
  soft: 0.28,
  normal: 0.44,
  vivid: 0.64,
};

export const DEFAULT_TOOLBAR_DOTS: ToolbarHighlighterDot[] = [
  {id: 'dot-yellow', hex: '#FDE047', label: 'Yellow', pinned: false, lastUsedAt: 4},
  {id: 'dot-green', hex: '#86EFAC', label: 'Green', pinned: false, lastUsedAt: 3},
  {id: 'dot-pink', hex: '#F9A8D4', label: 'Pink', pinned: false, lastUsedAt: 2},
  {id: 'dot-blue', hex: '#93C5FD', label: 'Blue', pinned: false, lastUsedAt: 1},
];

export const DEFAULT_HIGHLIGHTER_SETTINGS: HighlighterPaletteSettings = {
  intensity: 'normal',
  customSwatches: [],
  customMeanings: {},
  recentHexes: [],
  toolbarDotCount: 4,
  toolbarDots: DEFAULT_TOOLBAR_DOTS.map((d) => ({...d})),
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

function resolveColorLabel(
  hex: string,
  customSwatches: CustomHighlighterSwatch[]
): string {
  const norm = normalizeHexColor(hex).toLowerCase();
  const preset = MARKER_PRESETS.find((p) => p.hex.toLowerCase() === norm);
  if (preset) return preset.label;
  const custom = customSwatches.find((s) => s.hex.toLowerCase() === norm);
  if (custom) return custom.label;
  return normalizeHexColor(hex);
}

function sanitizeToolbarDotCount(val: unknown): ToolbarDotCount {
  return val === 5 || val === 6 ? val : 4;
}

function sanitizeToolbarDots(
  raw: unknown,
  desiredCount: ToolbarDotCount
): ToolbarHighlighterDot[] {
  const parsed: ToolbarHighlighterDot[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<ToolbarHighlighterDot>;
      if (typeof rec.hex !== 'string') continue;
      const norm = normalizeHexColor(rec.hex);
      if (parsed.some((p) => p.hex.toLowerCase() === norm.toLowerCase())) continue;
      parsed.push({
        id:
          typeof rec.id === 'string' && rec.id.trim().length > 0
            ? rec.id
            : `dot-${norm.slice(1).toLowerCase()}-${parsed.length}`,
        hex: norm,
        label: typeof rec.label === 'string' ? rec.label : undefined,
        pinned: Boolean(rec.pinned),
        lastUsedAt: typeof rec.lastUsedAt === 'number' ? rec.lastUsedAt : 0,
      });
    }
  }
  if (parsed.length === 0) {
    return DEFAULT_TOOLBAR_DOTS.slice(0, desiredCount).map((d) => ({...d}));
  }
  return parsed.slice(0, Math.max(1, desiredCount));
}

export function loadHighlighterSettings(): HighlighterPaletteSettings {
  try {
    if (typeof localStorage === 'undefined') {
      return {
        ...DEFAULT_HIGHLIGHTER_SETTINGS,
        toolbarDots: DEFAULT_TOOLBAR_DOTS.map((d) => ({...d})),
      };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_HIGHLIGHTER_SETTINGS,
        toolbarDots: DEFAULT_TOOLBAR_DOTS.map((d) => ({...d})),
      };
    }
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
    const toolbarDotCount = sanitizeToolbarDotCount(parsed.toolbarDotCount);
    const toolbarDots = sanitizeToolbarDots(parsed.toolbarDots, toolbarDotCount);
    return {
      intensity,
      customSwatches,
      customMeanings,
      recentHexes,
      toolbarDotCount,
      toolbarDots,
    };
  } catch {
    return {
      ...DEFAULT_HIGHLIGHTER_SETTINGS,
      toolbarDots: DEFAULT_TOOLBAR_DOTS.map((d) => ({...d})),
    };
  }
}

export function saveHighlighterSettings(
  next: HighlighterPaletteSettings
): HighlighterPaletteSettings {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ff-highlighter-settings-changed'));
      }
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

/**
 * Selects any palette or custom colour into the toolbar dot row immediately:
 * - If already present in `toolbarDots`, updates its `lastUsedAt`.
 * - Otherwise, if below `toolbarDotCount`, appends it.
 * - Otherwise replaces the least recently used (LRU) UNPINNED dot (never replacing a pinned dot unless all are pinned, and never replacing the just-picked dot).
 */
export function selectHighlighterColorIntoToolbar(
  settings: HighlighterPaletteSettings,
  hex: string,
  now = Date.now()
): HighlighterPaletteSettings {
  const norm = normalizeHexColor(hex);
  const label = resolveColorLabel(norm, settings.customSwatches);
  const count = sanitizeToolbarDotCount(settings.toolbarDotCount);
  const dots = (
    settings.toolbarDots && settings.toolbarDots.length > 0
      ? settings.toolbarDots
      : DEFAULT_TOOLBAR_DOTS
  ).map((d) => ({...d}));

  const existingIdx = dots.findIndex(
    (d) => d.hex.toLowerCase() === norm.toLowerCase()
  );
  let nextDots: ToolbarHighlighterDot[];

  if (existingIdx >= 0) {
    nextDots = dots.map((d, idx) =>
      idx === existingIdx ? {...d, label: d.label || label, lastUsedAt: now} : d
    );
  } else if (dots.length < count) {
    nextDots = [
      ...dots,
      {
        id: `dot-${norm.slice(1).toLowerCase()}-${now.toString(36)}`,
        hex: norm,
        label,
        pinned: false,
        lastUsedAt: now,
      },
    ];
  } else {
    // Find LRU unpinned dot index
    let victimIdx = -1;
    let oldestTime = Infinity;
    for (let i = 0; i < dots.length; i++) {
      if (dots[i].pinned) continue;
      if (dots[i].lastUsedAt < oldestTime) {
        oldestTime = dots[i].lastUsedAt;
        victimIdx = i;
      }
    }
    // If every single dot is pinned, fall back to the oldest dot so the chosen colour still appears
    if (victimIdx < 0) {
      victimIdx = 0;
      for (let i = 1; i < dots.length; i++) {
        if (dots[i].lastUsedAt < dots[victimIdx].lastUsedAt) victimIdx = i;
      }
    }
    nextDots = dots.map((d, idx) =>
      idx === victimIdx
        ? {
            id: `dot-${norm.slice(1).toLowerCase()}-${now.toString(36)}`,
            hex: norm,
            label,
            pinned: false,
            lastUsedAt: now,
          }
        : d
    );
  }

  return saveHighlighterSettings({
    ...settings,
    toolbarDotCount: count,
    toolbarDots: nextDots,
    recentHexes: [
      norm,
      ...settings.recentHexes.filter((h) => h.toLowerCase() !== norm.toLowerCase()),
    ].slice(0, 6),
  });
}

export function togglePinToolbarDot(
  settings: HighlighterPaletteSettings,
  dotId: string
): HighlighterPaletteSettings {
  return saveHighlighterSettings({
    ...settings,
    toolbarDots: settings.toolbarDots.map((d) =>
      d.id === dotId ? {...d, pinned: !d.pinned} : d
    ),
  });
}

export function replaceToolbarDotColor(
  settings: HighlighterPaletteSettings,
  dotId: string,
  hex: string,
  now = Date.now()
): HighlighterPaletteSettings {
  const norm = normalizeHexColor(hex);
  const label = resolveColorLabel(norm, settings.customSwatches);
  return saveHighlighterSettings({
    ...settings,
    toolbarDots: settings.toolbarDots.map((d) =>
      d.id === dotId ? {...d, hex: norm, label, lastUsedAt: now} : d
    ),
    recentHexes: [
      norm,
      ...settings.recentHexes.filter((h) => h.toLowerCase() !== norm.toLowerCase()),
    ].slice(0, 6),
  });
}

export function removeToolbarDot(
  settings: HighlighterPaletteSettings,
  dotId: string
): HighlighterPaletteSettings {
  if (settings.toolbarDots.length <= 1) return settings;
  return saveHighlighterSettings({
    ...settings,
    toolbarDots: settings.toolbarDots.filter((d) => d.id !== dotId),
  });
}

export function reorderToolbarDots(
  settings: HighlighterPaletteSettings,
  fromIndex: number,
  toIndex: number
): HighlighterPaletteSettings {
  const dots = settings.toolbarDots.slice();
  if (
    fromIndex < 0 ||
    fromIndex >= dots.length ||
    toIndex < 0 ||
    toIndex >= dots.length ||
    fromIndex === toIndex
  ) {
    return settings;
  }
  const [moved] = dots.splice(fromIndex, 1);
  dots.splice(toIndex, 0, moved);
  return saveHighlighterSettings({
    ...settings,
    toolbarDots: dots,
  });
}

export function setToolbarDotCount(
  settings: HighlighterPaletteSettings,
  count: ToolbarDotCount
): HighlighterPaletteSettings {
  const nextCount = sanitizeToolbarDotCount(count);
  const dots = settings.toolbarDots.map((d) => ({...d}));

  // If growing, fill with unused preset colours
  if (dots.length < nextCount) {
    for (const preset of MARKER_PRESETS) {
      if (dots.length >= nextCount) break;
      if (dots.some((d) => d.hex.toLowerCase() === preset.hex.toLowerCase())) {
        continue;
      }
      dots.push({
        id: `dot-${preset.id}`,
        hex: preset.hex,
        label: preset.label,
        pinned: false,
        lastUsedAt: 0,
      });
    }
  } else if (dots.length > nextCount) {
    // Trim LRU unpinned dots first
    while (dots.length > nextCount) {
      let victimIdx = -1;
      let oldest = Infinity;
      for (let i = 0; i < dots.length; i++) {
        if (dots[i].pinned) continue;
        if (dots[i].lastUsedAt < oldest) {
          oldest = dots[i].lastUsedAt;
          victimIdx = i;
        }
      }
      if (victimIdx < 0) victimIdx = dots.length - 1;
      dots.splice(victimIdx, 1);
    }
  }

  return saveHighlighterSettings({
    ...settings,
    toolbarDotCount: nextCount,
    toolbarDots: dots,
  });
}

export function resetToolbarDotsToDefaults(
  settings: HighlighterPaletteSettings
): HighlighterPaletteSettings {
  return saveHighlighterSettings({
    ...settings,
    toolbarDotCount: 4,
    toolbarDots: DEFAULT_TOOLBAR_DOTS.map((d) => ({...d})),
  });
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
  return selectHighlighterColorIntoToolbar(
    {
      ...settings,
      customSwatches: nextSwatches,
    },
    norm
  );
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
  return selectHighlighterColorIntoToolbar(settings, hex);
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
