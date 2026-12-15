import type {PDFDocumentProxy} from 'pdfjs-dist';
import {loadPdfDocument, destroyPdfDocument} from './pdfjsLoader';
import {PdfRenderQueue} from './pdfViewportLayout';

export const WATCHDOG_INITIAL_DELAY_MS = 1500;
export const WATCHDOG_MAX_RETRIES = 3;

export function computeWatchdogBackoffMs(attemptIndex: number): number {
  const clamped = Math.max(0, Math.floor(attemptIndex));
  if (clamped === 0) return WATCHDOG_INITIAL_DELAY_MS;
  if (clamped === 1) return 2200;
  return 3200;
}

export function shouldTriggerWatchdogRetry(
  attemptCount: number,
  isVisibleInViewport: boolean,
  canvasReady: boolean
): boolean {
  if (!isVisibleInViewport || canvasReady) return false;
  return attemptCount < WATCHDOG_MAX_RETRIES;
}

export interface RenderDiagnosticEntry {
  id: string;
  timestamp: number;
  tabId: string;
  tabName: string;
  pageNumber: number;
  reason: string;
  attempt: number;
}

const MAX_DIAGNOSTIC_ENTRIES = 120;

export class RenderDiagnosticsStore {
  private entries: RenderDiagnosticEntry[] = [];
  private listeners = new Set<() => void>();
  private seq = 0;

  log(entry: Omit<RenderDiagnosticEntry, 'id' | 'timestamp'> & {timestamp?: number}): void {
    const record: RenderDiagnosticEntry = {
      id: `diag-${Date.now()}-${++this.seq}`,
      timestamp: entry.timestamp ?? Date.now(),
      tabId: entry.tabId,
      tabName: entry.tabName,
      pageNumber: entry.pageNumber,
      reason: entry.reason,
      attempt: entry.attempt,
    };
    this.entries = [record, ...this.entries].slice(0, MAX_DIAGNOSTIC_ENTRIES);
    this.emit();
  }

  getEntries(): RenderDiagnosticEntry[] {
    return this.entries;
  }

  clear(): void {
    if (this.entries.length === 0) return;
    this.entries = [];
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    }
  }
}

export const renderDiagnostics = new RenderDiagnosticsStore();

/** Minimal structural interface so unit tests can inject fake PDFDocumentProxy instances */
export interface ManagedPdfDocLike {
  numPages: number;
  cleanup?: () => Promise<void> | void;
  destroy?: () => Promise<void> | void;
}

export interface TabPdfResource<TDoc extends ManagedPdfDocLike = PDFDocumentProxy> {
  tabId: string;
  tabName: string;
  pdfDoc: TDoc;
  renderQueue: PdfRenderQueue;
  bytesRef: Uint8Array;
  byteLength: number;
  bytesSignature: string;
  loadedAt: number;
  lastActiveAt: number;
}

function computeBytesSignature(bytes: Uint8Array): string {
  const len = bytes.byteLength;
  if (len === 0) return '0';
  let h = len >>> 0;
  const step = Math.max(1, Math.floor(len / 32));
  for (let i = 0; i < len; i += step) {
    h = (Math.imul(h, 31) + bytes[i]) >>> 0;
  }
  h = (Math.imul(h, 31) + bytes[len - 1]) >>> 0;
  return `${len}:${h.toString(36)}`;
}

const docIdentityMap = new WeakMap<object, number>();
let docIdentitySeq = 0;

/** Returns a collision-free unique ID per loaded PDFDocumentProxy instance */
export function getUniquePdfDocId(doc: object | null | undefined): string {
  if (!doc) return 'none';
  let id = docIdentityMap.get(doc);
  if (id === undefined) {
    id = ++docIdentitySeq;
    docIdentityMap.set(doc, id);
  }
  return `doc-${id}`;
}

export type PdfDocLoader<TDoc extends ManagedPdfDocLike> = (
  bytes: Uint8Array,
  tabId: string
) => Promise<TDoc>;

/**
 * Per-tab PDFDocumentProxy + PdfRenderQueue owner.
 *
 * Guarantees:
 * - Each open tab owns its own PDFDocumentProxy and its own PdfRenderQueue.
 * - Switching tabs NEVER destroys another tab's document or worker; hidden tabs
 *   call `cleanup()` to free decoded canvas/font memory and resume cleanly on return.
 * - Closing a tab destroys ONLY that tab's document and clears ONLY its queue.
 * - Updating a tab's bytes (e.g., Working Copy reload / snapshot restore) safely swaps
 *   only that tab's document without disturbing any other open tab.
 */
export class PdfTabDocumentManager<TDoc extends ManagedPdfDocLike = PDFDocumentProxy> {
  private entries = new Map<string, TabPdfResource<TDoc>>();
  private inflightLoads = new Map<string, Promise<TabPdfResource<TDoc>>>();
  private activeTabId: string | null = null;
  private readonly loader: PdfDocLoader<TDoc>;
  private readonly maxConcurrency: number;

  constructor(
    loader?: PdfDocLoader<TDoc>,
    maxConcurrency = 2
  ) {
    this.loader =
      loader ??
      ((async (bytes: Uint8Array) =>
        (await loadPdfDocument(bytes)) as unknown as TDoc) as PdfDocLoader<TDoc>);
    this.maxConcurrency = Math.max(1, maxConcurrency);
  }

  getTabEntry(tabId: string): TabPdfResource<TDoc> | undefined {
    return this.entries.get(tabId);
  }

  getActiveTabId(): string | null {
    return this.activeTabId;
  }

  getTabCount(): number {
    return this.entries.size;
  }

  async acquireTab(
    tabId: string,
    bytes: Uint8Array,
    tabName: string,
    options?: {forceReload?: boolean}
  ): Promise<TabPdfResource<TDoc>> {
    const signature = computeBytesSignature(bytes);
    const existing = this.entries.get(tabId);
    const sameBytes =
      existing &&
      !options?.forceReload &&
      (existing.bytesRef === bytes || existing.bytesSignature === signature);

    if (sameBytes && existing) {
      existing.tabName = tabName;
      existing.lastActiveAt = Date.now();
      this.activateTab(tabId);
      return existing;
    }

    // Deduplicate concurrent identical load for the same tab
    const inflightKey = `${tabId}::${signature}::${options?.forceReload ? 'force' : 'norm'}`;
    const pending = this.inflightLoads.get(inflightKey);
    if (pending) {
      return pending;
    }

    const loadPromise = (async () => {
      const pdfDoc = await this.loader(bytes, tabId);
      const prev = this.entries.get(tabId);
      if (prev) {
        prev.renderQueue.clear();
        void this.safeDestroy(prev.pdfDoc);
      }

      const resource: TabPdfResource<TDoc> = {
        tabId,
        tabName,
        pdfDoc,
        renderQueue: new PdfRenderQueue(this.maxConcurrency),
        bytesRef: bytes,
        byteLength: bytes.byteLength,
        bytesSignature: signature,
        loadedAt: Date.now(),
        lastActiveAt: Date.now(),
      };
      this.entries.set(tabId, resource);
      this.activateTab(tabId);
      return resource;
    })().finally(() => {
      this.inflightLoads.delete(inflightKey);
    });

    this.inflightLoads.set(inflightKey, loadPromise);
    return loadPromise;
  }

  /**
   * Marks `tabId` as active and calls `cleanup()` (NOT `destroy()`) on hidden tabs
   * to release cached decoded page/font/canvas memory while keeping every tab's
   * document and worker intact.
   */
  activateTab(tabId: string): void {
    const prevActive = this.activeTabId;
    this.activeTabId = tabId;
    const now = Date.now();

    for (const [id, entry] of this.entries.entries()) {
      if (id === tabId) {
        entry.lastActiveAt = now;
      } else if (id === prevActive || prevActive === null) {
        entry.renderQueue.clear();
        try {
          void Promise.resolve(entry.pdfDoc.cleanup?.()).catch(() => {});
        } catch {
          // Ignore cleanup errors on hidden tab
        }
      }
    }
  }

  /** Forcefully reloads a single tab's PDFDocumentProxy (used by Settings -> Diagnostics -> Reload document) */
  async reloadTab(
    tabId: string,
    bytes: Uint8Array,
    tabName: string
  ): Promise<TabPdfResource<TDoc>> {
    return this.acquireTab(tabId, bytes, tabName, {forceReload: true});
  }

  /** Releases and destroys ONLY the closed tab's document and render queue */
  async releaseTab(tabId: string): Promise<void> {
    const entry = this.entries.get(tabId);
    if (!entry) return;
    this.entries.delete(tabId);
    if (this.activeTabId === tabId) {
      this.activeTabId = null;
    }
    entry.renderQueue.clear();
    await this.safeDestroy(entry.pdfDoc);
  }

  /** Reconciles open tab IDs so closed tabs are cleaned up without touching still-open tabs */
  async pruneClosedTabs(openTabIds: ReadonlySet<string>): Promise<void> {
    const toClose: string[] = [];
    for (const id of this.entries.keys()) {
      if (!openTabIds.has(id)) {
        toClose.push(id);
      }
    }
    for (const id of toClose) {
      await this.releaseTab(id);
    }
  }

  async releaseAll(): Promise<void> {
    const ids = Array.from(this.entries.keys());
    for (const id of ids) {
      await this.releaseTab(id);
    }
  }

  private async safeDestroy(doc: TDoc): Promise<void> {
    try {
      if (typeof doc.destroy === 'function') {
        await doc.destroy();
      } else {
        await destroyPdfDocument(doc as unknown as PDFDocumentProxy);
      }
    } catch {
      // Ignore already-destroyed doc
    }
  }
}

export const pdfTabDocumentManager = new PdfTabDocumentManager<PDFDocumentProxy>(
  undefined,
  2
);
