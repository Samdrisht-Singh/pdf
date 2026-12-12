/**
 * Client wrapper for FolioForge's offline Compute Web Worker.
 * Lazily boots one reusable Worker in browser environments and gracefully returns
 * `null` in Node/SSR/restricted environments so callers fall back cleanly.
 */
import type {
  ReflowStructureInput,
  ReflowStructureResult,
} from './pdfReflowEngine';
import type {
  ComputeWorkerRequest,
  ComputeWorkerResponse,
} from '../workers/folioCompute.worker';

interface PendingJob {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextJobId = 1;
const pendingJobs = new Map<number, PendingJob>();

function getComputeWorker(): Worker | null {
  if (workerFailed) return null;
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(
        new URL('../workers/folioCompute.worker.ts', import.meta.url),
        {type: 'module'}
      );
      workerInstance.onmessage = (ev: MessageEvent<ComputeWorkerResponse>) => {
        const msg = ev.data;
        const job = pendingJobs.get(msg.id);
        if (!job) return;
        pendingJobs.delete(msg.id);
        if (msg.ok) {
          job.resolve(msg.result);
        } else {
          job.reject(new Error(msg.error));
        }
      };
      workerInstance.onerror = (err) => {
        workerFailed = true;
        for (const [, job] of pendingJobs) {
          job.reject(
            new Error(err.message || 'Compute worker encountered an error')
          );
        }
        pendingJobs.clear();
        workerInstance?.terminate();
        workerInstance = null;
      };
    } catch {
      workerFailed = true;
      workerInstance = null;
      return null;
    }
  }
  return workerInstance;
}

function postWorkerJob<T>(
  req: ComputeWorkerRequest,
  transfer?: Transferable[]
): Promise<T | null> {
  const worker = getComputeWorker();
  if (!worker) return Promise.resolve(null);
  return new Promise<T | null>((resolve) => {
    pendingJobs.set(req.id, {
      resolve: (val) => resolve(val as T),
      reject: () => resolve(null),
    });
    try {
      worker.postMessage(req, transfer ?? []);
    } catch {
      pendingJobs.delete(req.id);
      resolve(null);
    }
  });
}

/**
 * Offloads SHA-256 hashing of PDF bytes to the Web Worker (zero main-thread jank).
 * Returns null if Web Workers are unavailable so caller can run its local fallback.
 */
export async function computeSha256InWorker(
  bytes: Uint8Array
): Promise<string | null> {
  if (!getComputeWorker()) return null;
  // Clone slice into a transferable ArrayBuffer so the caller's original bytes stay intact
  const copy = bytes.slice().buffer;
  return postWorkerJob<string>(
    {
      id: nextJobId++,
      type: 'sha256',
      buffer: copy,
    },
    [copy]
  );
}

/**
 * Offloads Notebook reflow line grouping, reflowability analysis & block classification
 * to the Web Worker so opening/scrolling dense textbook pages stays under 16ms/frame.
 */
export async function computeReflowStructureInWorker(
  input: ReflowStructureInput
): Promise<ReflowStructureResult | null> {
  if (!getComputeWorker()) return null;
  return postWorkerJob<ReflowStructureResult>({
    id: nextJobId++,
    type: 'reflowStructure',
    payload: {
      pageNumber: input.pageNumber,
      spans: input.spans,
      imageBoxes: input.imageBoxes,
      figures: input.figures,
      pageWidth: input.pageWidth,
      pageHeight: input.pageHeight,
      repeatedChromeSignatures: input.repeatedChromeSignatures
        ? Array.from(input.repeatedChromeSignatures)
        : undefined,
    },
  });
}
