import {registerSW} from 'virtual:pwa-register';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'update-ready'
  | 'offline'
  | 'unsupported'
  | 'error';

export interface AppUpdateState {
  status: AppUpdateStatus;
  lastCheckedAt: number | null;
  updateDetectedAt: number | null;
  errorMessage: string | null;
  swActive: boolean;
}

const UPDATE_POLL_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes while app stays open

let currentState: AppUpdateState = {
  status: 'idle',
  lastCheckedAt: null,
  updateDetectedAt: null,
  errorMessage: null,
  swActive: false,
};

const listeners = new Set<(state: AppUpdateState) => void>();
let initialized = false;
let registrationRef: ServiceWorkerRegistration | null = null;
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let pollTimer: number | null = null;
let checkingPromise: Promise<AppUpdateState> | null = null;
let hadControllerOnInit = false;
let pendingReloadOnNextController = false;

function emit(patch: Partial<AppUpdateState>): void {
  currentState = {...currentState, ...patch};
  for (const listener of listeners) {
    listener(currentState);
  }
}

export function getAppUpdateState(): AppUpdateState {
  return currentState;
}

export function subscribeAppUpdateState(
  listener: (state: AppUpdateState) => void
): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

function attachRegistrationWatcher(reg: ServiceWorkerRegistration): void {
  registrationRef = reg;
  if (reg.active) {
    emit({swActive: true});
  }
  if (reg.waiting && hadControllerOnInit) {
    emit({
      status: 'update-ready',
      updateDetectedAt: Date.now(),
      lastCheckedAt: Date.now(),
      errorMessage: null,
      swActive: true,
    });
  }

  reg.addEventListener('updatefound', () => {
    const installing = reg.installing;
    if (!installing) return;
    installing.addEventListener('statechange', () => {
      if (
        installing.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        emit({
          status: 'update-ready',
          updateDetectedAt: Date.now(),
          lastCheckedAt: Date.now(),
          errorMessage: null,
          swActive: true,
        });
      } else if (installing.state === 'activated') {
        emit({swActive: true});
        if (hadControllerOnInit && !pendingReloadOnNextController) {
          emit({
            status: 'update-ready',
            updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
            lastCheckedAt: Date.now(),
            errorMessage: null,
            swActive: true,
          });
        }
      }
    });
  });
}

/**
 * Checks for a new Service Worker version using `registration.update()`.
 * Safe when offline (sets status to 'offline' without throwing).
 */
export async function checkForAppUpdate(): Promise<AppUpdateState> {
  if (checkingPromise) return checkingPromise;

  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    emit({status: 'unsupported', lastCheckedAt: Date.now(), swActive: false});
    return currentState;
  }

  if (!navigator.onLine) {
    emit({
      status: currentState.status === 'update-ready' ? 'update-ready' : 'offline',
      lastCheckedAt: Date.now(),
      errorMessage: null,
    });
    return currentState;
  }

  emit({status: 'checking', errorMessage: null});

  checkingPromise = (async () => {
    try {
      const reg =
        registrationRef ??
        (await navigator.serviceWorker.getRegistration().catch(() => null)) ??
        null;

      if (!reg) {
        emit({
          status: import.meta.env.PROD ? 'up-to-date' : 'idle',
          lastCheckedAt: Date.now(),
          swActive: Boolean(navigator.serviceWorker.controller),
          errorMessage: import.meta.env.PROD
            ? null
            : 'Service worker runs in installed/production builds.',
        });
        return currentState;
      }

      registrationRef = reg;
      await reg.update();

      // Give a newly discovered installing worker a brief chance to settle to installed/activated
      if (reg.waiting && navigator.serviceWorker.controller) {
        emit({
          status: 'update-ready',
          updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
          lastCheckedAt: Date.now(),
          swActive: true,
          errorMessage: null,
        });
      } else if (reg.installing) {
        const sw = reg.installing;
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(resolve, 6000);
          sw.addEventListener('statechange', () => {
            if (sw.state === 'installed' || sw.state === 'activated' || sw.state === 'redundant') {
              window.clearTimeout(timeout);
              resolve();
            }
          });
        });
        if (
          (reg.waiting || currentState.status === 'update-ready') &&
          navigator.serviceWorker.controller
        ) {
          emit({
            status: 'update-ready',
            updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
            lastCheckedAt: Date.now(),
            swActive: true,
            errorMessage: null,
          });
        } else {
          emit({
            status: 'up-to-date',
            lastCheckedAt: Date.now(),
            swActive: Boolean(reg.active || navigator.serviceWorker.controller),
            errorMessage: null,
          });
        }
      } else {
        emit({
          status: currentState.status === 'update-ready' ? 'update-ready' : 'up-to-date',
          lastCheckedAt: Date.now(),
          swActive: Boolean(reg.active || navigator.serviceWorker.controller),
          errorMessage: null,
        });
      }
      return currentState;
    } catch (err) {
      emit({
        status: navigator.onLine ? 'error' : 'offline',
        lastCheckedAt: Date.now(),
        errorMessage:
          err instanceof Error ? err.message : 'Could not check for updates.',
      });
      return currentState;
    } finally {
      checkingPromise = null;
    }
  })();

  return checkingPromise;
}

/**
 * Activates any waiting SW (if present) and reloads the page cleanly.
 * Callers MUST flush autosave and record a Safety Vault checkpoint first.
 */
export async function applyPendingUpdateAndReload(): Promise<void> {
  pendingReloadOnNextController = true;
  try {
    if (registrationRef?.waiting) {
      registrationRef.waiting.postMessage({type: 'SKIP_WAITING'});
    }
    if (updateSwFn) {
      await updateSwFn(true);
    }
  } catch {
    // Fall back to direct reload below
  }
  window.location.reload();
}

/**
 * Safely unregisters service workers and clears ONLY app code Cache Storage entries.
 * NEVER touches IndexedDB (notes, PDFs, working copies, Safety Vault) or localStorage!
 */
export async function forceRefreshKeepData(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
    if ('caches' in window) {
      const preserved = new Set([
        'folioforge-handwriting-packs-v1',
        'transformers-cache',
      ]);
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter(
            (name) =>
              !preserved.has(name) && !name.startsWith('folioforge-dict-')
          )
          .map((name) => caches.delete(name).catch(() => false))
      );
    }
  } finally {
    window.location.reload();
  }
}

/**
 * Initializes automatic Service Worker updates:
 * - autoUpdate with skipWaiting + clientsClaim
 * - checks on app open, on return to foreground (visibilitychange), and every 30 minutes
 */
export function initAppUpdateManager(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (!('serviceWorker' in navigator)) {
    emit({status: 'unsupported', swActive: false});
    return;
  }

  if (!import.meta.env.PROD) {
    // Unregister stale SWs in dev mode to prevent dev reload loops
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          void reg.unregister();
        }
      })
      .catch(() => {
        // ignore
      });
    emit({status: 'idle', swActive: false});
    return;
  }

  hadControllerOnInit = Boolean(navigator.serviceWorker.controller);

  // When a new SW takes control (skipWaiting + clientsClaim), notify the app with the unobtrusive banner
  // instead of force-reloading mid-writing or mid-ink.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (pendingReloadOnNextController) return;
    if (hadControllerOnInit) {
      emit({
        status: 'update-ready',
        updateDetectedAt: Date.now(),
        lastCheckedAt: Date.now(),
        swActive: true,
        errorMessage: null,
      });
    } else {
      hadControllerOnInit = true;
      emit({swActive: true});
    }
  });

  updateSwFn = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, reg) {
      if (reg) {
        attachRegistrationWatcher(reg);
        // 1. Check right when the app opens
        void checkForAppUpdate();
      }
    },
    onNeedRefresh() {
      emit({
        status: 'update-ready',
        updateDetectedAt: Date.now(),
        lastCheckedAt: Date.now(),
        swActive: true,
        errorMessage: null,
      });
    },
    onOfflineReady() {
      emit({
        swActive: true,
        status: currentState.status === 'update-ready' ? 'update-ready' : 'up-to-date',
        lastCheckedAt: currentState.lastCheckedAt ?? Date.now(),
      });
    },
    onRegisterError(err) {
      emit({
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'Service worker registration failed.',
      });
    },
  });

  // 2. Check when app returns to the foreground
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  });

  // Also check when coming back online
  window.addEventListener('online', () => {
    void checkForAppUpdate();
  });

  window.addEventListener('offline', () => {
    if (currentState.status !== 'update-ready') {
      emit({status: 'offline'});
    }
  });

  // 3. Check every 30 minutes while open
  pollTimer = window.setInterval(() => {
    void checkForAppUpdate();
  }, UPDATE_POLL_INTERVAL_MS);
}

export function disposeAppUpdateManagerForTests(): void {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
  initialized = false;
}

export function formatUpdateStatusLine(state: AppUpdateState): string {
  const timeStr = state.lastCheckedAt
    ? new Date(state.lastCheckedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;
  switch (state.status) {
    case 'checking':
      return 'Checking for updates…';
    case 'update-ready':
      return 'Update ready — reload to apply latest version';
    case 'up-to-date':
      return timeStr ? `Up to date (checked ${timeStr})` : 'Up to date';
    case 'offline':
      return 'Offline — using cached version';
    case 'unsupported':
      return 'Automatic updates unavailable in this browser';
    case 'error':
      return state.errorMessage
        ? `Update check issue: ${state.errorMessage}`
        : 'Could not check for updates';
    default:
      return state.swActive
        ? 'Installed & ready for offline use'
        : 'Ready (auto-checks when installed)';
  }
}
