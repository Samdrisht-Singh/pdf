/**
 * Offline Customizable Keyboard Shortcuts Engine (₹0, local-only).
 *
 * Manages:
 *   - Canonical registry of every customizable shortcut action in FolioForge
 *   - Presets: Default, Word / Office style, and Minimal (distraction-free)
 *   - KeyboardEvent -> canonical combo string serialization (e.g. "Ctrl+Shift+Z", "Alt+W", "?")
 *   - Exact matching against user-customized bindings (honors disabled list & input-focus safety)
 *   - Conflict detection across enabled actions
 *   - Human-readable key token formatting for kbd chips
 */

export type ShortcutCategory =
  | 'Tabs & Windows'
  | 'Navigation & View'
  | 'Editing & History'
  | 'Insert & Tools'
  | 'Study & Active Recall';

export type ShortcutPresetId = 'default' | 'office' | 'minimal';

export interface ShortcutDefinition {
  id: string;
  label: string;
  category: ShortcutCategory;
  defaultCombo: string;
  /** Safe to trigger even when an input/textarea is focused (e.g. Ctrl+S, Ctrl+K, Alt+W). */
  allowInInput?: boolean;
  /** Optional hint shown beneath the action label. */
  hint?: string;
}

export interface StaticShortcutNote {
  keys: string[];
  label: string;
  category: ShortcutCategory;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  // Tabs & Windows
  {
    id: 'close-tab',
    label: 'Close current PDF tab',
    category: 'Tabs & Windows',
    defaultCombo: 'Alt+W',
    allowInInput: true,
    hint: 'Always works in regular browser tabs (Ctrl+W is browser-reserved unless fullscreen/PWA).',
  },
  {
    id: 'reopen-tab',
    label: 'Reopen last closed PDF tab',
    category: 'Tabs & Windows',
    defaultCombo: 'Alt+Shift+T',
    allowInInput: true,
  },
  {
    id: 'open-settings',
    label: 'Open Settings & Preferences',
    category: 'Tabs & Windows',
    defaultCombo: 'Ctrl+,',
    allowInInput: true,
  },
  {
    id: 'save-pdf',
    label: 'Save / Download active edited PDF',
    category: 'Tabs & Windows',
    defaultCombo: 'Ctrl+S',
    allowInInput: true,
  },

  // Navigation & View
  {
    id: 'tool-finder',
    label: 'Find a tool (English + Hinglish)',
    category: 'Navigation & View',
    defaultCombo: 'Ctrl+K',
    allowInInput: true,
  },
  {
    id: 'open-shortcuts',
    label: 'Open Keyboard Shortcuts dialog',
    category: 'Navigation & View',
    defaultCombo: '?',
    allowInInput: false,
  },
  {
    id: 'find-text',
    label: 'Find text in active PDF',
    category: 'Navigation & View',
    defaultCombo: 'Ctrl+F',
    allowInInput: true,
  },
  {
    id: 'focus-mode',
    label: 'Toggle distraction-free Focus Mode',
    category: 'Navigation & View',
    defaultCombo: 'Shift+F',
    allowInInput: false,
  },
  {
    id: 'toggle-notebook-view',
    label: 'Toggle Page view / Notebook view',
    category: 'Navigation & View',
    defaultCombo: 'Alt+B',
    allowInInput: false,
  },
  {
    id: 'zoom-in',
    label: 'Zoom in page',
    category: 'Navigation & View',
    defaultCombo: 'Ctrl+=',
    allowInInput: false,
  },
  {
    id: 'zoom-out',
    label: 'Zoom out page',
    category: 'Navigation & View',
    defaultCombo: 'Ctrl+-',
    allowInInput: false,
  },
  {
    id: 'zoom-reset',
    label: 'Reset zoom to Fit Width',
    category: 'Navigation & View',
    defaultCombo: 'Ctrl+0',
    allowInInput: false,
  },
  {
    id: 'prev-page',
    label: 'Previous page',
    category: 'Navigation & View',
    defaultCombo: 'ArrowLeft',
    allowInInput: false,
  },
  {
    id: 'next-page',
    label: 'Next page',
    category: 'Navigation & View',
    defaultCombo: 'ArrowRight',
    allowInInput: false,
  },

  // Editing & History
  {
    id: 'undo',
    label: 'Undo last edit / ink / table change',
    category: 'Editing & History',
    defaultCombo: 'Ctrl+Z',
    allowInInput: false,
  },
  {
    id: 'redo',
    label: 'Redo edit (primary)',
    category: 'Editing & History',
    defaultCombo: 'Ctrl+Shift+Z',
    allowInInput: false,
  },
  {
    id: 'redo-alt',
    label: 'Redo edit (alternate)',
    category: 'Editing & History',
    defaultCombo: 'Ctrl+Y',
    allowInInput: false,
  },
  {
    id: 'font-picker',
    label: 'Open Font & Text Style dialog',
    category: 'Editing & History',
    defaultCombo: 'Alt+Shift+F',
    allowInInput: true,
  },

  // Insert & Tools
  {
    id: 'tool-select',
    label: 'Select / Pointer tool',
    category: 'Insert & Tools',
    defaultCombo: 'V',
    allowInInput: false,
  },
  {
    id: 'tool-highlight',
    label: 'Highlighter tool',
    category: 'Insert & Tools',
    defaultCombo: 'H',
    allowInInput: false,
  },
  {
    id: 'tool-text',
    label: 'Add / Edit Text tool',
    category: 'Insert & Tools',
    defaultCombo: 'T',
    allowInInput: false,
  },
  {
    id: 'tool-stylus',
    label: 'Stylus & Pen ink mode',
    category: 'Insert & Tools',
    defaultCombo: 'P',
    allowInInput: false,
  },
  {
    id: 'insert-picture',
    label: 'Insert Picture dialog',
    category: 'Insert & Tools',
    defaultCombo: 'Alt+I',
    allowInInput: false,
  },
  {
    id: 'insert-table',
    label: 'Insert Table picker',
    category: 'Insert & Tools',
    defaultCombo: 'Alt+T',
    allowInInput: false,
  },

  // Study & Active Recall
  {
    id: 'dictionary-lookup',
    label: 'Look up word in Dictionary (Meaning)',
    category: 'Study & Active Recall',
    defaultCombo: 'Alt+D',
    allowInInput: true,
  },
  {
    id: 'quick-capture',
    label: 'Quick Capture note or doubt',
    category: 'Study & Active Recall',
    defaultCombo: 'Alt+N',
    allowInInput: true,
  },
  {
    id: 'park-doubt',
    label: 'Park a Doubt on current page',
    category: 'Study & Active Recall',
    defaultCombo: 'D',
    allowInInput: false,
  },
  {
    id: 'laser-pointer',
    label: 'Toggle Laser Pointer',
    category: 'Study & Active Recall',
    defaultCombo: 'L',
    allowInInput: false,
  },
];

export const STATIC_SHORTCUT_NOTES: StaticShortcutNote[] = [
  {keys: ['Esc'], label: 'Close modal, exit tool, or cancel snip', category: 'Navigation & View'},
  {keys: ['Middle-Click'], label: 'Close a tab directly from the tab strip', category: 'Tabs & Windows'},
  {keys: ['Ctrl', 'A'], label: 'Select all text on page (Edit Text) or all table cells', category: 'Editing & History'},
  {keys: ['Shift', 'Arrows'], label: 'Extend multi-cell selection in tables or multi-line text', category: 'Editing & History'},
  {keys: ['Delete'], label: 'Remove selected sticky note, sticker, arrow, unlocked image, or text', category: 'Editing & History'},
  {keys: ['Ctrl', 'C'], label: 'Copy selected sticker, sticky note, shape, or image', category: 'Editing & History'},
  {keys: ['Ctrl', 'V'], label: 'Paste copied element, image, Excel/Word table, or text onto page', category: 'Editing & History'},
  {keys: ['Ctrl', 'D'], label: 'Duplicate selected sticker, sticky note, shape, or image', category: 'Editing & History'},
  {keys: ['Arrows'], label: 'Fine-tune position of selected element (hold Shift for larger nudge)', category: 'Editing & History'},
  {keys: ['Space'], label: 'Next slide inside Revision Slides', category: 'Study & Active Recall'},
  {keys: ['/'], label: 'Open Slash block menu inside Study Notes', category: 'Study & Active Recall'},
];

export const SHORTCUT_PRESETS: Record<
  ShortcutPresetId,
  {label: string; description: string; overrides: Record<string, string>; disabled: string[]}
> = {
  default: {
    label: 'FolioForge Default',
    description: 'Balanced study, ink, and PDF editing bindings.',
    overrides: {},
    disabled: [],
  },
  office: {
    label: 'Word / Office Style',
    description: 'Ctrl+Shift+P for Font dialog, Ctrl+P/H style defaults, Ctrl+Y redo.',
    overrides: {
      'font-picker': 'Ctrl+Shift+F',
      'redo': 'Ctrl+Y',
      'redo-alt': 'Ctrl+Shift+Z',
      'open-settings': 'Ctrl+,',
      'focus-mode': 'Alt+Shift+Z',
      'insert-picture': 'Alt+Shift+I',
    },
    disabled: [],
  },
  minimal: {
    label: 'Minimal (Safe Typing)',
    description: 'Disables bare single-letter shortcuts so only Ctrl/Alt combos fire.',
    overrides: {},
    disabled: ['tool-select', 'tool-highlight', 'tool-text', 'tool-stylus', 'park-doubt', 'laser-pointer', 'open-shortcuts'],
  },
};

export const SHORTCUT_CATEGORIES: ShortcutCategory[] = [
  'Tabs & Windows',
  'Navigation & View',
  'Editing & History',
  'Insert & Tools',
  'Study & Active Recall',
];

function normalizeKeyName(rawKey: string): string {
  if (!rawKey) return '';
  if (rawKey === ' ') return 'Space';
  if (rawKey === '+') return '+';
  if (rawKey === 'Escape') return 'Esc';
  if (rawKey.length === 1) return rawKey.toUpperCase();
  const known: Record<string, string> = {
    arrowleft: 'ArrowLeft',
    arrowright: 'ArrowRight',
    arrowup: 'ArrowUp',
    arrowdown: 'ArrowDown',
    enter: 'Enter',
    tab: 'Tab',
    backspace: 'Backspace',
    delete: 'Delete',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
  };
  return known[rawKey.toLowerCase()] ?? rawKey;
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'OS']);

/** Convert a KeyboardEvent into a canonical shortcut combo string, or null if modifier-only. */
export function eventToShortcutCombo(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  // Avoid adding "Shift" for punctuation produced by shift like "?"
  const isShiftedSymbol =
    e.shiftKey &&
    e.key.length === 1 &&
    !/[a-zA-Z0-9]/.test(e.key);
  if (e.shiftKey && !isShiftedSymbol) parts.push('Shift');

  const keyName = normalizeKeyName(e.key);
  if (!keyName) return null;
  parts.push(keyName);
  return parts.join('+');
}

/** Normalize a saved or typed combo string into canonical order (Ctrl+Alt+Shift+Key). */
export function normalizeShortcutCombo(combo: string): string {
  if (!combo || typeof combo !== 'string') return '';
  // Preserve standalone '+' key
  if (combo.trim() === '+') return '+';
  const rawTokens = combo
    .split('+')
    .map((t) => t.trim())
    .filter(Boolean);
  let ctrl = false;
  let alt = false;
  let shift = false;
  let main = '';
  for (const t of rawTokens) {
    const low = t.toLowerCase();
    if (low === 'ctrl' || low === 'cmd' || low === 'meta' || low === 'mod') ctrl = true;
    else if (low === 'alt' || low === 'option') alt = true;
    else if (low === 'shift') shift = true;
    else main = normalizeKeyName(t);
  }
  if (!main) return '';
  const parts: string[] = [];
  if (ctrl) parts.push('Ctrl');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  parts.push(main);
  return parts.join('+');
}

/** Format combo into friendly display tokens for <kbd> chips. */
export function formatShortcutTokens(combo: string): string[] {
  const norm = normalizeShortcutCombo(combo);
  if (!norm) return [];
  return norm.split('+').map((tok) => {
    if (tok === 'ArrowLeft') return '←';
    if (tok === 'ArrowRight') return '→';
    if (tok === 'ArrowUp') return '↑';
    if (tok === 'ArrowDown') return '↓';
    return tok;
  });
}

/** Resolve the effective combo string for a given action ID. */
export function getEffectiveShortcutCombo(
  id: string,
  customShortcuts?: Record<string, string>
): string {
  const def = SHORTCUT_DEFINITIONS.find((s) => s.id === id);
  if (!def) return '';
  const override = customShortcuts?.[id];
  return override ? normalizeShortcutCombo(override) : normalizeShortcutCombo(def.defaultCombo);
}

/** Check whether a KeyboardEvent matches a shortcut action's effective binding. */
export function matchesShortcutAction(
  e: KeyboardEvent,
  id: string,
  customShortcuts?: Record<string, string>,
  disabledShortcuts?: string[],
  inInput = false
): boolean {
  if (disabledShortcuts?.includes(id)) return false;
  const def = SHORTCUT_DEFINITIONS.find((s) => s.id === id);
  if (!def) return false;
  if (inInput && !def.allowInInput) return false;

  const target = getEffectiveShortcutCombo(id, customShortcuts);
  if (!target) return false;

  const pressed = eventToShortcutCombo(e);
  if (!pressed) return false;

  // Treat Ctrl+= and Ctrl++ equivalently for US keyboards
  if (target === 'Ctrl+=' && pressed === 'Ctrl++') return true;
  if (target === 'Ctrl+=' && pressed === 'Ctrl+Shift+=') return true;
  return pressed === target;
}

/** Find all shortcut action IDs sharing the exact same enabled combo. */
export function findShortcutConflicts(
  candidateCombo: string,
  excludeId: string,
  customShortcuts?: Record<string, string>,
  disabledShortcuts?: string[]
): ShortcutDefinition[] {
  const norm = normalizeShortcutCombo(candidateCombo);
  if (!norm) return [];
  return SHORTCUT_DEFINITIONS.filter((def) => {
    if (def.id === excludeId) return false;
    if (disabledShortcuts?.includes(def.id)) return false;
    return getEffectiveShortcutCombo(def.id, customShortcuts) === norm;
  });
}

/** Count how many shortcuts are currently customized or disabled relative to defaults. */
export function countShortcutCustomizations(
  customShortcuts?: Record<string, string>,
  disabledShortcuts?: string[]
): number {
  let n = 0;
  for (const def of SHORTCUT_DEFINITIONS) {
    const custom = customShortcuts?.[def.id];
    if (custom && normalizeShortcutCombo(custom) !== normalizeShortcutCombo(def.defaultCombo)) {
      n++;
    }
    if (disabledShortcuts?.includes(def.id)) n++;
  }
  return n;
}
