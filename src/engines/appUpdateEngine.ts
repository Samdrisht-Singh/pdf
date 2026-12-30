import {registerSW} from 'virtual:pwa-register';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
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

export interface CheckForUpdateOptions {
  /** Skip the background cooldown when triggered manually by the user. */
  force?: boolean;
}

const UPDATE_POLL_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes while app stays open
const AUTO_CHECK_COOLDOWN_MS = 20 * 1000; // Avoid hammering reg.update() on rapid tab switches
const GET_REG_TIMEOUT_MS = 4000;
const UPDATE_FETCH_TIMEOUT_MS = 10000;
const SW_UPDATE_TIMEOUT_MS = 12000;
const RETRY_BACKOFF_MS = 600;
const MAX_SILENT_RETRIES = 2;
const SILENT_RETRY_DELAYS_MS = [4000, 12000];
const INSTALL_SETTLE_FAST_MS = 250;
const APPLY_UPDATE_TIMEOUT_MS = 1200;
const FORCE_REFRESH_CLEAR_TIMEOUT_MS = 2500;
const HTML_PRIME_TIMEOUT_MS = 4000;

declare const __APP_VERSION__: string | undefined;

function getAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
}

const UNREACHABLE_UPDATE_MESSAGE = "Couldn't reach update server — try again later";

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = UPDATE_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: init.cache ?? 'no-store',
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

/** Caches preserved across "Force refresh (keep my data)" so offline packs and static vendor assets don't re-download. */
export const PRESERVED_CACHE_NAMES = new Set([
  'folioforge-handwriting-packs-v1',
  'transformers-cache',
  'folioforge-vendor-assets-v1',
]);

let currentState: AppUpdateState = {
  status: 'idle',
  lastCheckedAt: null,
  updateDetectedAt: null,
  errorMessage: null,
  swActive: false,
};

const listeners = new Set<(state: AppUpdateState) => void>();
const watchedRegistrations = new WeakSet<ServiceWorkerRegistration>();
const watchedWorkers = new WeakSet<ServiceWorker>();
let initialized = false;
let registrationRef: ServiceWorkerRegistration | null = null;
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let pollTimer: number | null = null;
let silentRetryTimer: number | null = null;
let silentRetryCount = 0;
let checkingPromise: Promise<AppUpdateState> | null = null;
let hadControllerOnInit = false;
let pendingReloadOnNextController = false;

function clearSilentRetryTimer(): void {
  if (silentRetryTimer !== null) {
    window.clearTimeout(silentRetryTimer);
    silentRetryTimer = null;
  }
}

function scheduleSilentRetry(): void {
  if (silentRetryCount >= MAX_SILENT_RETRIES || !navigator.onLine) return;
  clearSilentRetryTimer();
  const delay = SILENT_RETRY_DELAYS_MS[silentRetryCount] ?? 12000;
  silentRetryCount += 1;
  silentRetryTimer = window.setTimeout(() => {
    silentRetryTimer = null;
    if (navigator.onLine) {
      void checkForAppUpdate();
    }
  }, delay);
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withCacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_cb=${Date.now()}`;
}

function resolveAppProbeUrls(reg: ServiceWorkerRegistration | null): string[] {
  const urls: string[] = [];
  const baseHref =
    typeof window !== 'undefined' ? window.location.href.split('#')[0].split('?')[0] : '/';
  if (reg?.scope) {
    urls.push(new URL('sw.js', reg.scope).href);
    urls.push(new URL('index.html', reg.scope).href);
    urls.push(reg.scope);
  }
  if (!urls.includes(baseHref)) {
    urls.push(baseHref);
  }
  return urls;
}

/**
 * Reliable GET reachability probe (avoids HEAD failures on static CDNs, proxies,
 * and Edge/Windows installed PWAs) with a single retry on transient errors.
 */
async function probeServerReachable(
  urls: string[],
  timeoutMs = UPDATE_FETCH_TIMEOUT_MS
): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    for (const rawUrl of urls) {
      try {
        const res = await fetchWithTimeout(
          withCacheBust(rawUrl),
          {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
          },
          timeoutMs
        );
        if (res.status < 500 || res.type === 'opaque') {
          return true;
        }
      } catch {
        // Try next candidate URL
      }
    }
    if (attempt === 0 && navigator.onLine) {
      await delayMs(RETRY_BACKOFF_MS);
    }
  }
  return false;
}

function withTimeout<T>(promise: Promise<T>, ms: number, errorMessage: string): Promise<T> {
  let timer: number | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = window.setTimeout(() => {
      reject(new Error(errorMessage));
    }, ms);
    promise.then(
      (value) => {
        if (timer !== undefined) window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        if (timer !== undefined) window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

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

function attachWorkerWatcher(worker: ServiceWorker): void {
  if (watchedWorkers.has(worker)) return;
  watchedWorkers.add(worker);
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      emit({
        status: 'update-ready',
        updateDetectedAt: Date.now(),
        lastCheckedAt: Date.now(),
        errorMessage: null,
        swActive: true,
      });
    } else if (worker.state === 'activated') {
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
    } else if (worker.state === 'redundant' && currentState.status === 'downloading') {
      emit({
        status: 'up-to-date',
        lastCheckedAt: Date.now(),
        errorMessage: null,
        swActive: Boolean(registrationRef?.active || navigator.serviceWorker.controller),
      });
    }
  });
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
  if (reg.installing) {
    attachWorkerWatcher(reg.installing);
  }
  if (watchedRegistrations.has(reg)) return;
  watchedRegistrations.add(reg);

  reg.addEventListener('updatefound', () => {
    if (reg.installing) {
      attachWorkerWatcher(reg.installing);
    }
  });
}

/**
 * Checks for a new Service Worker version using `registration.update()` without
 * blocking the UI while a new bundle downloads in the background.
 * Safe when offline (sets status to 'offline' without throwing).
 */
export async function checkForAppUpdate(
  options?: CheckForUpdateOptions
): Promise<AppUpdateState> {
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

  // Fast path: if an update is already staged and ready, report immediately.
  if (registrationRef?.waiting && navigator.serviceWorker.controller) {
    emit({
      status: 'update-ready',
      updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
      lastCheckedAt: Date.now(),
      swActive: true,
      errorMessage: null,
    });
    return currentState;
  }

  // Skip repeated automatic background checks within the cooldown window.
  if (
    !options?.force &&
    currentState.lastCheckedAt !== null &&
    (currentState.status === 'up-to-date' || currentState.status === 'downloading') &&
    Date.now() - currentState.lastCheckedAt < AUTO_CHECK_COOLDOWN_MS
  ) {
    return currentState;
  }

  const isManual = Boolean(options?.force);
  if (isManual) {
    clearSilentRetryTimer();
    silentRetryCount = 0;
  }

  emit({status: 'checking', errorMessage: null});

  checkingPromise = (async () => {
    try {
      const reg =
        registrationRef ??
        (await withTimeout(
          navigator.serviceWorker.getRegistration(),
          GET_REG_TIMEOUT_MS,
          'Service worker lookup timed out.'
        ).catch(() => null)) ??
        null;

      if (!reg) {
        silentRetryCount = 0;
        clearSilentRetryTimer();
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

      attachRegistrationWatcher(reg);

      // Call reg.update() directly (canonical browser SW check for sw.js) with
      // 1 automatic retry instead of blocking on a brittle HEAD window.location.href probe.
      let updateSucceeded = false;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (!navigator.onLine) {
          emit({
            status: currentState.status === 'update-ready' ? 'update-ready' : 'offline',
            lastCheckedAt: Date.now(),
            errorMessage: null,
          });
          return currentState;
        }
        try {
          await withTimeout(
            reg.update(),
            SW_UPDATE_TIMEOUT_MS,
            UNREACHABLE_UPDATE_MESSAGE
          );
          updateSucceeded = true;
          break;
        } catch {
          if (attempt === 0 && navigator.onLine) {
            await delayMs(RETRY_BACKOFF_MS);
          }
        }
      }

      if (!updateSucceeded) {
        if (!navigator.onLine) {
          emit({
            status: currentState.status === 'update-ready' ? 'update-ready' : 'offline',
            lastCheckedAt: Date.now(),
            errorMessage: null,
          });
          return currentState;
        }

        // Verify true reachability with a GET probe against sw.js / index.html before
        // claiming the update server is unreachable (handles SW/CDN quirks gracefully).
        const reachable = await probeServerReachable(resolveAppProbeUrls(reg));
        const hasActiveSw = Boolean(reg.active || navigator.serviceWorker.controller);

        if (reachable) {
          silentRetryCount = 0;
          clearSilentRetryTimer();
          emit({
            status: currentState.status === 'update-ready' ? 'update-ready' : 'up-to-date',
            lastCheckedAt: Date.now(),
            swActive: hasActiveSw,
            errorMessage: null,
          });
          return currentState;
        }

        if (!isManual && hasActiveSw) {
          // Transient wake-up blip while already running a valid offline PWA:
          // retry silently instead of alarming the user.
          scheduleSilentRetry();
          emit({
            status: currentState.status === 'update-ready' ? 'update-ready' : 'idle',
            lastCheckedAt: currentState.lastCheckedAt,
            swActive: true,
            errorMessage: null,
          });
          return currentState;
        }

        emit({
          status: 'error',
          lastCheckedAt: Date.now(),
          swActive: hasActiveSw,
          errorMessage: UNREACHABLE_UPDATE_MESSAGE,
        });
        return currentState;
      }

      silentRetryCount = 0;
      clearSilentRetryTimer();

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
        attachWorkerWatcher(sw);
        // Wait only briefly for already-cached/tiny updates to settle.
        // Larger downloads continue in the background and flip to 'update-ready' via statechange.
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(resolve, INSTALL_SETTLE_FAST_MS);
          const onChange = () => {
            if (
              sw.state === 'installed' ||
              sw.state === 'activated' ||
              sw.state === 'redundant'
            ) {
              window.clearTimeout(timeout);
              sw.removeEventListener('statechange', onChange);
              resolve();
            }
          };
          sw.addEventListener('statechange', onChange);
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
        } else if (
          sw.state === 'installing' ||
          (sw.state === 'installed' && !navigator.serviceWorker.controller)
        ) {
          emit({
            status: 'downloading',
            lastCheckedAt: Date.now(),
            swActive: Boolean(reg.active || navigator.serviceWorker.controller),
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
    } catch {
      const hasActiveSw = Boolean(
        registrationRef?.active || navigator.serviceWorker.controller
      );
      if (!navigator.onLine) {
        emit({
          status: 'offline',
          lastCheckedAt: Date.now(),
          swActive: hasActiveSw,
          errorMessage: null,
        });
      } else if (!isManual && hasActiveSw) {
        scheduleSilentRetry();
        emit({
          status: currentState.status === 'update-ready' ? 'update-ready' : 'idle',
          swActive: true,
          errorMessage: null,
        });
      } else {
        emit({
          status: 'error',
          lastCheckedAt: Date.now(),
          swActive: hasActiveSw,
          errorMessage: UNREACHABLE_UPDATE_MESSAGE,
        });
      }
      return currentState;
    } finally {
      checkingPromise = null;
    }
  })();

  return checkingPromise;
}

/**
 * Activates any waiting SW (if present) and reloads the page cleanly.
 * Bounds the controller swap wait so the reload never stalls indefinitely.
 * Callers MUST flush autosave and record a Safety Vault checkpoint first.
 */
export async function applyPendingUpdateAndReload(): Promise<void> {
  pendingReloadOnNextController = true;
  try {
    const waiting = registrationRef?.waiting;
    if (waiting && 'serviceWorker' in navigator) {
      const controllerSwapped = new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, APPLY_UPDATE_TIMEOUT_MS);
        const onSwap = () => {
          window.clearTimeout(timer);
          navigator.serviceWorker.removeEventListener('controllerchange', onSwap);
          resolve();
        };
        navigator.serviceWorker.addEventListener('controllerchange', onSwap);
      });
      waiting.postMessage({type: 'SKIP_WAITING'});
      await controllerSwapped;
    } else if (updateSwFn) {
      await withTimeout(updateSwFn(true), APPLY_UPDATE_TIMEOUT_MS, 'Update apply timed out.').catch(
        () => undefined
      );
    }
  } catch {
    // Fall back to direct reload below
  }
  window.location.reload();
}

export interface ForceRefreshResult {
  refreshed: boolean;
  reason?: 'offline' | 'unreachable';
}

/**
 * Safely unregisters service workers and clears ONLY app-shell Cache Storage entries in parallel.
 * Refuses to wipe offline caches when offline or when the server cannot be reached.
 * Preserves immutable offline vendor packs (Tesseract/dictionary/cMaps/subsets), handwriting packs,
 * and NEVER touches IndexedDB (notes, PDFs, working copies, Safety Vault) or localStorage.
 */
export async function forceRefreshKeepData(): Promise<ForceRefreshResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emit({
      status: currentState.status === 'update-ready' ? 'update-ready' : 'offline',
      lastCheckedAt: Date.now(),
      errorMessage: null,
    });
    return {refreshed: false, reason: 'offline'};
  }

  const cleanHref = window.location.href.split('#')[0];
  const reg =
    registrationRef ??
    ('serviceWorker' in navigator
      ? await withTimeout(
          navigator.serviceWorker.getRegistration(),
          GET_REG_TIMEOUT_MS,
          'Service worker lookup timed out.'
        ).catch(() => null)
      : null);

  const reachable = await probeServerReachable(resolveAppProbeUrls(reg ?? null));
  if (!reachable) {
    return {refreshed: false, reason: navigator.onLine ? 'unreachable' : 'offline'};
  }

  try {
    const tasks: Promise<unknown>[] = [];
    if ('serviceWorker' in navigator) {
      tasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister().catch(() => false))))
          .catch(() => undefined)
      );
    }
    if ('caches' in window) {
      tasks.push(
        caches
          .keys()
          .then((cacheNames) =>
            Promise.all(
              cacheNames
                .filter(
                  (name) =>
                    !PRESERVED_CACHE_NAMES.has(name) && !name.startsWith('folioforge-dict-')
                )
                .map((name) => caches.delete(name).catch(() => false))
            )
          )
          .catch(() => undefined)
      );
    }

    await withTimeout(
      Promise.all(tasks),
      FORCE_REFRESH_CLEAR_TIMEOUT_MS,
      'Cache cleanup timed out.'
    ).catch(() => undefined);

    // Prime the HTTP cache for the current HTML after SW unregister so stale disk cache isn't reused.
    if (navigator.onLine) {
      await fetchWithTimeout(
        cleanHref,
        {cache: 'no-store', credentials: 'same-origin'},
        HTML_PRIME_TIMEOUT_MS
      ).catch(() => undefined);
    }
  } finally {
    window.location.reload();
  }
  return {refreshed: true};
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
  clearSilentRetryTimer();
  silentRetryCount = 0;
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
    case 'downloading':
      return 'Update found — downloading in background…';
    case 'update-ready':
      return 'Update ready — reload to apply latest version';
    case 'up-to-date':
      return timeStr ? `Up to date (checked ${timeStr})` : 'Up to date';
    case 'offline':
      return `You're offline — using cached v${getAppVersion()}`;
    case 'unsupported':
      return 'Automatic updates unavailable in this browser';
    case 'error':
      return state.errorMessage || UNREACHABLE_UPDATE_MESSAGE;
    default:
      return state.swActive
        ? 'Installed & ready for offline use'
        : 'Ready (auto-checks when installed)';
  }
}
