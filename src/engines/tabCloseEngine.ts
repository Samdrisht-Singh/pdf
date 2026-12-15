export type KeyboardLockMode =
  | 'locked-fullscreen'
  | 'standalone-pwa'
  | 'browser-reserved';

export interface KeyboardLockEnv {
  hasKeyboardLockApi: boolean;
  isFullscreen: boolean;
  isStandalonePwa: boolean;
}

export interface KeyboardLockCapability {
  mode: KeyboardLockMode;
  ctrlWInterceptable: boolean;
  notice: string;
}

export function readBrowserKeyboardLockEnv(): KeyboardLockEnv {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      hasKeyboardLockApi: false,
      isFullscreen: false,
      isStandalonePwa: false,
    };
  }
  const nav = navigator as Navigator & {
    keyboard?: {lock?: (keys?: string[]) => Promise<void>; unlock?: () => void};
  };
  const hasKeyboardLockApi = typeof nav.keyboard?.lock === 'function';
  const isFullscreen = Boolean(document.fullscreenElement);
  const isStandalonePwa = Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)').matches
  );
  return {hasKeyboardLockApi, isFullscreen, isStandalonePwa};
}

/**
 * Honestly reports whether Ctrl+W can be intercepted in the current browser context.
 * Browsers reserve Ctrl+W in normal tabs (and Firefox/Safari do not implement Keyboard Lock).
 * Only Chromium fullscreen (with Keyboard Lock API) or an installed PWA window can intercept it.
 */
export function detectKeyboardLockSupport(
  env: KeyboardLockEnv = readBrowserKeyboardLockEnv()
): KeyboardLockCapability {
  if (env.hasKeyboardLockApi && env.isFullscreen) {
    return {
      mode: 'locked-fullscreen',
      ctrlWInterceptable: true,
      notice:
        'Fullscreen Keyboard Lock active: Ctrl+W closes only the current PDF tab (Alt+W and Ctrl+Alt+W also work anytime).',
    };
  }
  if (env.hasKeyboardLockApi && env.isStandalonePwa) {
    return {
      mode: 'standalone-pwa',
      ctrlWInterceptable: true,
      notice:
        'Installed app window detected: Ctrl+W can close only the active PDF tab when Keyboard Lock is granted; Alt+W and Ctrl+Alt+W always work.',
    };
  }
  return {
    mode: 'browser-reserved',
    ctrlWInterceptable: false,
    notice:
      'Your browser reserves Ctrl+W in normal tabs and does not allow websites to override it. Use Alt+W, Ctrl+Alt+W, middle-click on a tab, or enter fullscreen (Chrome/Edge) to close just the current PDF tab.',
  };
}

/**
 * Attempts to lock KeyW via the W3C Keyboard Lock API when supported (Chrome/Edge in fullscreen).
 * Returns true ONLY if the browser actually granted the lock.
 */
export async function tryAcquireCtrlWKeyboardLock(): Promise<boolean> {
  const env = readBrowserKeyboardLockEnv();
  if (!env.hasKeyboardLockApi || (!env.isFullscreen && !env.isStandalonePwa)) {
    return false;
  }
  try {
    const nav = navigator as Navigator & {
      keyboard?: {lock?: (keys?: string[]) => Promise<void>};
    };
    await nav.keyboard?.lock?.(['KeyW']);
    return true;
  } catch {
    return false;
  }
}

export function releaseCtrlWKeyboardLock(): void {
  try {
    const nav = navigator as Navigator & {
      keyboard?: {unlock?: () => void};
    };
    nav.keyboard?.unlock?.();
  } catch {
    // ignore
  }
}

export interface KeyEventLike {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/**
 * Matches reliable in-app close-current-tab shortcuts:
 * - Alt+W
 * - Ctrl+Alt+W (or Cmd+Alt+W)
 * - Ctrl+W ONLY when Keyboard Lock / standalone PWA interception is genuinely active
 */
export function isTabCloseShortcut(
  e: KeyEventLike,
  ctrlWInterceptable: boolean
): boolean {
  const k = e.key.toLowerCase();
  if (k !== 'w' || e.shiftKey) return false;
  if (e.altKey && !e.ctrlKey && !e.metaKey) return true; // Alt+W
  if (e.altKey && (e.ctrlKey || e.metaKey)) return true; // Ctrl+Alt+W
  if (ctrlWInterceptable && (e.ctrlKey || e.metaKey) && !e.altKey) return true;
  return false;
}

/** Matches Alt+Shift+T to reopen the most recently closed PDF tab */
export function isReopenClosedTabShortcut(e: KeyEventLike): boolean {
  return (
    e.altKey &&
    e.shiftKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    e.key.toLowerCase() === 't'
  );
}

export interface RecentlyClosedTabEntry {
  id: string;
  name: string;
  currentPage: number;
  zoom: number;
  closedAt: number;
  byteLength: number;
  contentHash?: string;
  vaultFileId?: string;
  /** In-memory copy of closed tab bytes for instant offline reopen (LRU capped) */
  bytes?: Uint8Array;
}

export function pushRecentlyClosedTab(
  list: readonly RecentlyClosedTabEntry[],
  entry: RecentlyClosedTabEntry,
  maxItems = 15
): RecentlyClosedTabEntry[] {
  const deduped = list.filter(
    (item) =>
      !(
        item.name === entry.name &&
        item.byteLength === entry.byteLength &&
        item.contentHash === entry.contentHash
      )
  );
  return [entry, ...deduped].slice(0, maxItems);
}

export function popRecentlyClosedTab(
  list: readonly RecentlyClosedTabEntry[]
): {
  entry: RecentlyClosedTabEntry | null;
  remaining: RecentlyClosedTabEntry[];
} {
  if (list.length === 0) return {entry: null, remaining: []};
  return {
    entry: list[0],
    remaining: list.slice(1),
  };
}

export type TabCloseDecision = 'close-now' | 'prompt-save-or-discard';

/**
 * Closing a PDF tab asks nothing if everything is saved;
 * otherwise flushes autosave first and prompts Save / Don't save ONLY if saving fails.
 */
export async function decideTabCloseAction(
  hasUnsavedChanges: boolean,
  flushAutosave: () => Promise<boolean> | boolean
): Promise<TabCloseDecision> {
  if (!hasUnsavedChanges) {
    return 'close-now';
  }
  try {
    const saved = await flushAutosave();
    return saved ? 'close-now' : 'prompt-save-or-discard';
  } catch {
    return 'prompt-save-or-discard';
  }
}

export function shouldWarnBeforeUnload(
  tabs: ReadonlyArray<{isDirty?: boolean; hasUnsavedEdits?: boolean}>
): boolean {
  return tabs.some((t) => Boolean(t.isDirty || t.hasUnsavedEdits));
}
