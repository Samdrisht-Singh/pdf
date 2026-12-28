/**
 * User-customizable order and visibility for the Document Copy Bar
 * (Original copy, My copy, Saved copy, Copy menu) and White Top Toolbar
 * (Files, Import PDF, Download, Save to Library, Print, Undo, Redo, Customize).
 *
 * Persisted locally in localStorage so preferences survive reloads without
 * requiring a backend round-trip.
 */

export type CopyBarItemId = 'original' | 'myCopy' | 'savedStatus' | 'copyMenu';

export type FileBarItemId =
  | 'files'
  | 'notebooks'
  | 'import'
  | 'download'
  | 'saveVault'
  | 'print'
  | 'undo'
  | 'redo'
  | 'customize';

export interface TopBarItemMeta<T extends string> {
  id: T;
  label: string;
  description: string;
}

export const COPY_BAR_ITEMS: TopBarItemMeta<CopyBarItemId>[] = [
  {
    id: 'original',
    label: 'Original copy',
    description: 'Switch to the untouched read-only source file',
  },
  {
    id: 'myCopy',
    label: 'My copy',
    description: 'Switch to your editable autosaved working copy',
  },
  {
    id: 'savedStatus',
    label: 'Saved copy',
    description: 'Shows Read-only, Saving…, Retry, or Saved status',
  },
  {
    id: 'copyMenu',
    label: 'Copy menu',
    description: 'Working copies, snapshots, sync, backup, and exports',
  },
];

export const FILE_BAR_ITEMS: TopBarItemMeta<FileBarItemId>[] = [
  {
    id: 'files',
    label: 'Files',
    description: 'Return to library, notebooks shelf, and folders',
  },
  {
    id: 'notebooks',
    label: 'Notebooks & Bundles',
    description: 'Jump directly to your notebooks shelf and workbook bundles',
  },
  {
    id: 'import',
    label: 'Import PDF',
    description: 'Open a PDF from your device directly into a tab',
  },
  {
    id: 'download',
    label: 'Download',
    description: 'Save or export the current annotated PDF',
  },
  {
    id: 'saveVault',
    label: 'Save to Library',
    description: 'Persist the current file and edits to local Library',
  },
  {
    id: 'print',
    label: 'Print',
    description: 'Open print dialog for the current document',
  },
  {
    id: 'undo',
    label: 'Undo',
    description: 'Undo the last annotation or stroke action',
  },
  {
    id: 'redo',
    label: 'Redo',
    description: 'Redo the last undone action',
  },
  {
    id: 'customize',
    label: 'Customize button',
    description: 'Quick shortcut to open this toolbar customizer',
  },
];

export interface TopBarPrefs {
  copyBarOrder: CopyBarItemId[];
  copyBarHidden: CopyBarItemId[];
  fileBarOrder: FileBarItemId[];
  fileBarHidden: FileBarItemId[];
}

export const TOP_BAR_PREFS_STORAGE_KEY = 'ff_topbar_prefs_v1';

const DEFAULT_COPY_ORDER: CopyBarItemId[] = [
  'original',
  'myCopy',
  'savedStatus',
  'copyMenu',
];

const DEFAULT_FILE_ORDER: FileBarItemId[] = [
  'files',
  'notebooks',
  'import',
  'download',
  'saveVault',
  'print',
  'undo',
  'redo',
  'customize',
];

export function getDefaultTopBarPrefs(): TopBarPrefs {
  return {
    copyBarOrder: [...DEFAULT_COPY_ORDER],
    copyBarHidden: [],
    fileBarOrder: [...DEFAULT_FILE_ORDER],
    fileBarHidden: [],
  };
}

function sanitizeOrder<T extends string>(raw: unknown, defaults: readonly T[]): T[] {
  const valid = new Set<string>(defaults);
  const out: T[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && valid.has(item) && !out.includes(item as T)) {
        out.push(item as T);
      }
    }
  }
  for (const d of defaults) {
    if (!out.includes(d)) out.push(d);
  }
  return out;
}

function sanitizeHidden<T extends string>(raw: unknown, defaults: readonly T[]): T[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<string>(defaults);
  const out: T[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && valid.has(item) && !out.includes(item as T)) {
      out.push(item as T);
    }
  }
  return out;
}

export function normalizeTopBarPrefs(raw: unknown): TopBarPrefs {
  if (!raw || typeof raw !== 'object') {
    return getDefaultTopBarPrefs();
  }
  const obj = raw as Record<string, unknown>;
  return {
    copyBarOrder: sanitizeOrder(obj.copyBarOrder, DEFAULT_COPY_ORDER),
    copyBarHidden: sanitizeHidden(obj.copyBarHidden, DEFAULT_COPY_ORDER),
    fileBarOrder: sanitizeOrder(obj.fileBarOrder, DEFAULT_FILE_ORDER),
    fileBarHidden: sanitizeHidden(obj.fileBarHidden, DEFAULT_FILE_ORDER),
  };
}

export function loadTopBarPrefs(): TopBarPrefs {
  if (typeof window === 'undefined') return getDefaultTopBarPrefs();
  try {
    const raw = window.localStorage.getItem(TOP_BAR_PREFS_STORAGE_KEY);
    if (!raw) return getDefaultTopBarPrefs();
    return normalizeTopBarPrefs(JSON.parse(raw));
  } catch {
    return getDefaultTopBarPrefs();
  }
}

export function saveTopBarPrefs(prefs: TopBarPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      TOP_BAR_PREFS_STORAGE_KEY,
      JSON.stringify(normalizeTopBarPrefs(prefs))
    );
  } catch {
    // Ignore quota or private-mode errors
  }
}

export function reorderIds<T extends string>(
  list: readonly T[],
  fromId: T,
  toId: T
): T[] {
  if (fromId === toId) return [...list];
  const next = [...list];
  const fromIdx = next.indexOf(fromId);
  const toIdx = next.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1) return next;
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function moveIdByDelta<T extends string>(
  list: readonly T[],
  id: T,
  delta: -1 | 1
): T[] {
  const idx = list.indexOf(id);
  if (idx === -1) return [...list];
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= list.length) return [...list];
  const next = [...list];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

export function toggleHiddenId<T extends string>(
  hidden: readonly T[],
  id: T
): T[] {
  if (hidden.includes(id)) {
    return hidden.filter((item) => item !== id);
  }
  return [...hidden, id];
}
