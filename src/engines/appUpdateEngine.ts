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
  remoteVersion?: string | null;
}

export interface CheckForUpdateOptions {
  /** Skip the background cooldown when triggered manually by the user. */
  force?: boolean;
}

interface VersionManifest {
  version: string;
  buildDate: string;
  buildId?: string;
}

const UPDATE_POLL_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes while app stays open
const AUTO_CHECK_COOLDOWN_MS = 20 * 1000; // Avoid hammering network on rapid tab switches
const GET_REG_TIMEOUT_MS = 4000;
const UPDATE_FETCH_TIMEOUT_MS = 10000;
const VERSION_FETCH_TIMEOUT_MS = 8000;
const SW_UPDATE_TIMEOUT_MS = 12000;
const RETRY_BACKOFF_MS = 600;
const MAX_SILENT_RETRIES = 2;
const SILENT_RETRY_DELAYS_MS = [4000, 12000];
const INSTALL_SETTLE_FAST_MS = 250;
const APPLY_UPDATE_TIMEOUT_MS = 1500;
const FORCE_REFRESH_CLEAR_TIMEOUT_MS = 2500;
const HTML_PRIME_TIMEOUT_MS = 4000;

declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD_DATE__: string | undefined;
declare const __APP_BUILD_ID__: string | undefined;

function getAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
}

function getAppBuildDate(): string {
  return typeof __APP_BUILD_DATE__ !== 'undefined' ? __APP_BUILD_DATE__ : '';
}

function getAppBuildId(): string {
  return typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '';
}

const UNREACHABLE_UPDATE_MESSAGE = "Couldn't reach update server — try again later";
const DEV_MODE_MESSAGE = 'Automatic updates run in production and installed builds.';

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
  remoteVersion: null,
};

const listeners = new Set<(state: AppUpdateState) => void>();
const watchedRegistrations = new WeakSet<ServiceWorkerRegistration>();
const watchedWorkers = new WeakSet<ServiceWorker>();
let initialized = false;
let registrationRef: ServiceWorkerRegistration | null = null;
let pollTimer: number | null = null;
let silentRetryTimer: number | null = null;
let silentRetryCount = 0;
let checkingPromise: Promise<AppUpdateState> | null = null;
let hadControllerOnInit = false;
let pendingReloadOnNextController = false;
let remoteUpdateDetected = false;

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

function getAppBaseUrl(): URL {
  const fallback = typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
  const baseEnv = import.meta.env?.BASE_URL || './';
  if (baseEnv === './' || baseEnv === '.' || baseEnv === '') {
    const clean = fallback.split('#')[0].split('?')[0];
    return new URL('./', clean);
  }
  const normalized = baseEnv.endsWith('/') ? baseEnv : `${baseEnv}/`;
  return new URL(normalized, fallback);
}

function resolveAppProbeUrls(reg: ServiceWorkerRegistration | null): string[] {
  const urls: string[] = [];
  const baseUrl = getAppBaseUrl();
  const scopeHref = reg?.scope || baseUrl.href;
  urls.push(new URL('version.json', scopeHref).href);
  urls.push(new URL('sw.js', scopeHref).href);
  urls.push(new URL('index.html', scopeHref).href);
  if (!urls.includes(scopeHref)) {
    urls.push(scopeHref);
  }
  return urls;
}

function isInvalidStateError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as {name?: unknown}).name;
  const msg = String((err as {message?: unknown}).message ?? '');
  return name === 'InvalidStateError' || /invalid state|unregistered/i.test(msg);
}

function describeUpdateError(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return String(err ?? 'Unknown error');
}

function isRemoteBuildNewer(remote: VersionManifest): boolean {
  const localBuildId = getAppBuildId();
  const localBuildDate = getAppBuildDate();
  const localVersion = getAppVersion();
  if (remote.buildId && localBuildId) {
    return remote.buildId !== localBuildId;
  }
  if (remote.buildDate && localBuildDate) {
    return remote.buildDate !== localBuildDate;
  }
  return remote.version !== localVersion;
}

/**
 * Fetches `version.json` bypassing HTTP cache and Service Worker cache.
 * Returns:
 * - `{ reachable: true, manifest }` when a valid manifest was fetched
 * - `{ reachable: true, manifest: null }` when server answered (<500) without a valid manifest
 * - `{ reachable: false, manifest: null }` when network request failed or returned 5xx
 */
async function fetchVersionManifest(
  reg: ServiceWorkerRegistration | null
): Promise<{reachable: boolean; manifest: VersionManifest | null}> {
  const baseUrl = reg?.scope || getAppBaseUrl().href;
  const versionUrl = new URL('version.json', baseUrl).href;
  try {
    const res = await fetchWithTimeout(
      withCacheBust(versionUrl),
      {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {Accept: 'application/json'},
      },
      VERSION_FETCH_TIMEOUT_MS
    );
    if (res.status >= 500) {
      return {reachable: false, manifest: null};
    }
    if (!res.ok) {
      // Server responded (e.g. 404 on an older deploy without version.json)
      return {reachable: true, manifest: null};
    }
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!contentType.includes('json') && text.trimStart().startsWith('<')) {
      // SPA HTML fallback returned instead of version.json
      return {reachable: true, manifest: null};
    }
    const parsed = JSON.parse(text) as Partial<VersionManifest>;
    if (typeof parsed.version === 'string' && typeof parsed.buildDate === 'string') {
      return {
        reachable: true,
        manifest: {
          version: parsed.version,
          buildDate: parsed.buildDate,
          buildId: typeof parsed.buildId === 'string' ? parsed.buildId : undefined,
        },
      };
    }
    return {reachable: true, manifest: null};
  } catch (err) {
    console.warn('[AppUpdate] version.json check failed:', describeUpdateError(err));
    return {reachable: false, manifest: null};
  }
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
      } catch (err) {
        console.warn('[AppUpdate] reachability probe failed for', rawUrl, describeUpdateError(err));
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
        status: remoteUpdateDetected ? 'update-ready' : 'up-to-date',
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
  if (reg.waiting && (hadControllerOnInit || navigator.serviceWorker.controller)) {
    emit({
      status: 'update-ready',
      updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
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

async function getCurrentRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const baseUrl = getAppBaseUrl();
  const scoped = await withTimeout(
    navigator.serviceWorker.getRegistration(baseUrl.href),
    GET_REG_TIMEOUT_MS,
    'Service worker lookup timed out.'
  ).catch(() => undefined);
  if (scoped) return scoped;
  const fallback = await withTimeout(
    navigator.serviceWorker.getRegistration(),
    GET_REG_TIMEOUT_MS,
    'Service worker lookup timed out.'
  ).catch(() => undefined);
  return fallback ?? null;
}

async function registerServiceWorkerFresh(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return null;
  const baseUrl = getAppBaseUrl();
  const swUrl = new URL('sw.js', baseUrl).href;
  try {
    const reg = await navigator.serviceWorker.register(swUrl, {
      scope: baseUrl.href,
      updateViaCache: 'none',
    });
    attachRegistrationWatcher(reg);
    return reg;
  } catch (err) {
    console.warn('[AppUpdate] Service worker registration failed:', describeUpdateError(err));
    return null;
  }
}

async function clearAppShellCachesAndUnregister(): Promise<void> {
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
}

/**
 * Checks for a new app version using BOTH:
 * 1. Cache-busted `version.json` comparison against the running build's `__APP_BUILD_ID__`
 *    (works reliably even on GitHub Pages / CDNs that ignore `_headers`).
 * 2. Service Worker `registration.update()` (with `updateViaCache: 'none'`).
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

  if (!import.meta.env.PROD) {
    emit({
      status: 'idle',
      lastCheckedAt: Date.now(),
      swActive: false,
      errorMessage: DEV_MODE_MESSAGE,
    });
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
      let reg = await getCurrentRegistration();
      if (!reg) {
        registrationRef = null;
        reg = await registerServiceWorkerFresh();
      } else {
        attachRegistrationWatcher(reg);
      }

      // Fast path: if a new SW is already waiting to activate, surface immediately.
      if (reg?.waiting && navigator.serviceWorker.controller) {
        emit({
          status: 'update-ready',
          updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
          lastCheckedAt: Date.now(),
          swActive: true,
          errorMessage: null,
        });
        return currentState;
      }

      // 1. Authoritative cache-busted version.json check (fast, bypasses GitHub Pages max-age=600).
      const versionCheck = await fetchVersionManifest(reg);
      if (versionCheck.manifest && isRemoteBuildNewer(versionCheck.manifest)) {
        remoteUpdateDetected = true;
        silentRetryCount = 0;
        clearSilentRetryTimer();
        // Kick off SW update in the background so it downloads cleanly if available.
        if (reg) {
          void reg.update().catch((err) => {
            console.warn('[AppUpdate] Background reg.update() failed:', describeUpdateError(err));
          });
        }
        emit({
          status: 'update-ready',
          updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
          lastCheckedAt: Date.now(),
          swActive: Boolean(reg?.active || navigator.serviceWorker.controller),
          errorMessage: null,
          remoteVersion: versionCheck.manifest.version,
        });
        return currentState;
      }

      // 2. Canonical browser Service Worker update check (with recovery from stale registration).
      let updateSucceeded = false;
      let lastUpdateErr: unknown = null;
      if (reg) {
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
          } catch (err) {
            lastUpdateErr = err;
            console.warn(
              `[AppUpdate] reg.update() attempt ${attempt + 1} failed:`,
              describeUpdateError(err)
            );
            if (isInvalidStateError(err)) {
              // Stale/unregistered SW reference — re-register fresh once.
              registrationRef = null;
              reg = await registerServiceWorkerFresh();
              if (!reg) break;
              continue;
            }
            if (attempt === 0 && navigator.onLine) {
              await delayMs(RETRY_BACKOFF_MS);
            }
          }
        }
      }

      const hasActiveSw = Boolean(reg?.active || navigator.serviceWorker.controller);

      if (!updateSucceeded) {
        if (!navigator.onLine) {
          emit({
            status: currentState.status === 'update-ready' ? 'update-ready' : 'offline',
            lastCheckedAt: Date.now(),
            errorMessage: null,
          });
          return currentState;
        }

        // If version.json answered cleanly and matched the current build, we ARE up to date.
        if (versionCheck.reachable && versionCheck.manifest) {
          silentRetryCount = 0;
          clearSilentRetryTimer();
          emit({
            status: currentState.status === 'update-ready' ? 'update-ready' : 'up-to-date',
            lastCheckedAt: Date.now(),
            swActive: hasActiveSw,
            errorMessage: null,
            remoteVersion: versionCheck.manifest.version,
          });
          return currentState;
        }

        // Verify true reachability with a GET probe before reporting unreachable.
        const reachable =
          versionCheck.reachable || (await probeServerReachable(resolveAppProbeUrls(reg)));

        if (reachable) {
          silentRetryCount = 0;
          clearSilentRetryTimer();
          if (hasActiveSw) {
            emit({
              status: currentState.status === 'update-ready' ? 'update-ready' : 'up-to-date',
              lastCheckedAt: Date.now(),
              swActive: true,
              errorMessage: null,
            });
          } else {
            const detail = lastUpdateErr
              ? `Update check failed (${describeUpdateError(lastUpdateErr)})`
              : 'Service worker is not active — try Force refresh.';
            emit({
              status: 'error',
              lastCheckedAt: Date.now(),
              swActive: false,
              errorMessage: detail,
            });
          }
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

      if (reg?.waiting && navigator.serviceWorker.controller) {
        emit({
          status: 'update-ready',
          updateDetectedAt: currentState.updateDetectedAt ?? Date.now(),
          lastCheckedAt: Date.now(),
          swActive: true,
          errorMessage: null,
        });
      } else if (reg?.installing) {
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
          swActive: Boolean(reg?.active || navigator.serviceWorker.controller),
          errorMessage: null,
          remoteVersion: versionCheck.manifest?.version ?? currentState.remoteVersion ?? null,
        });
      }
      return currentState;
    } catch (err) {
      console.warn('[AppUpdate] checkForAppUpdate error:', describeUpdateError(err));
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
 * If `version.json` detected a newer release before the waiting SW finished installing,
 * safely clears ONLY app-shell caches and unregisters the old SW (never touching IndexedDB,
 * localStorage, or preserved offline vendor/dictionary/handwriting packs), primes `index.html`,
 * and reloads so the user reliably gets the new version.
 * Callers MUST flush autosave and record a Safety Vault checkpoint first.
 */
export async function applyPendingUpdateAndReload(): Promise<void> {
  pendingReloadOnNextController = true;
  try {
    const reg = registrationRef ?? (await getCurrentRegistration());
    const waiting = reg?.waiting;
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
    } else if (remoteUpdateDetected && navigator.onLine) {
      // Server definitely has a newer build but no waiting SW is staged yet.
      await clearAppShellCachesAndUnregister();
      const cleanHref = window.location.href.split('#')[0];
      await fetchWithTimeout(
        cleanHref,
        {cache: 'no-store', credentials: 'same-origin'},
        HTML_PRIME_TIMEOUT_MS
      ).catch(() => undefined);
    }
  } catch (err) {
    console.warn('[AppUpdate] applyPendingUpdateAndReload warning:', describeUpdateError(err));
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
  const reg = await getCurrentRegistration();
  const versionCheck = await fetchVersionManifest(reg);
  const reachable =
    versionCheck.reachable || (await probeServerReachable(resolveAppProbeUrls(reg)));
  if (!reachable) {
    return {refreshed: false, reason: navigator.onLine ? 'unreachable' : 'offline'};
  }

  try {
    await clearAppShellCachesAndUnregister();
    registrationRef = null;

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
 * - Registers `sw.js` with `updateViaCache: 'none'` (bypasses GitHub Pages max-age=600)
 * - Uses prompt/waiting lifecycle so active writing/ink is NEVER interrupted by a forced reload
 * - Checks `version.json` + `reg.update()` on open, on `visibilitychange`, on `online`, and every 30 min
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

  // When a new SW takes control, notify via banner instead of force-reloading mid-session.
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

  // Register directly with updateViaCache: 'none' so static hosts (e.g. GitHub Pages)
  // never trap users behind HTTP-cached sw.js, and without workbox-window's auto reload.
  void registerServiceWorkerFresh().then(() => {
    // 1. Check right when the app opens
    void checkForAppUpdate();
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
  remoteUpdateDetected = false;
  registrationRef = null;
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
      return state.remoteVersion && state.remoteVersion !== getAppVersion()
        ? `Update ready — v${state.remoteVersion} available, reload to apply`
        : 'Update ready — reload to apply latest version';
    case 'up-to-date':
      return timeStr
        ? `Up to date (v${getAppVersion()} · checked ${timeStr})`
        : `Up to date (v${getAppVersion()})`;
    case 'offline':
      return `You're offline — using cached v${getAppVersion()}`;
    case 'unsupported':
      return 'Automatic updates unavailable in this browser';
    case 'error':
      return state.errorMessage || UNREACHABLE_UPDATE_MESSAGE;
    default:
      if (state.errorMessage) return state.errorMessage;
      return state.swActive
        ? 'Installed & ready for offline use'
        : 'Ready (auto-checks when installed)';
  }
}
