/**
 * Dedicated Web Worker running the self-hosted MIT-licensed
 * TrOCR Small Handwritten (INT8 ONNX) model via pre-built same-origin
 * /handwriting/ort/transformers.web.min.js (zero external CDNs).
 */
interface TrocrInitMessage {
  type: 'init';
  requestId: string;
  localModelBase: string;
  wasmBase: string;
  modelDir: string;
}

interface TrocrRecognizeMessage {
  type: 'recognize';
  requestId: string;
  localModelBase: string;
  wasmBase: string;
  modelDir: string;
  imageBytes: Uint8Array;
  imageMime: string;
}

type IncomingMessage = TrocrInitMessage | TrocrRecognizeMessage;

interface TransformersModule {
  env: {
    allowRemoteModels: boolean;
    allowLocalModels: boolean;
    localModelPath: string;
    useBrowserCache: boolean;
    backends?: {
      onnx?: {
        wasm?: {
          wasmPaths?: string;
          numThreads?: number;
          proxy?: boolean;
        };
      };
    };
  };
  pipeline: (
    task: string,
    model: string,
    options?: Record<string, unknown>
  ) => Promise<(input: unknown, options?: Record<string, unknown>) => Promise<Array<{generated_text?: string}>>>;
  RawImage: {
    fromBlob: (blob: Blob) => Promise<unknown>;
  };
}

let tfModulePromise: Promise<TransformersModule> | null = null;
let ocrPipelinePromise: Promise<
  (input: unknown, options?: Record<string, unknown>) => Promise<Array<{generated_text?: string}>>
> | null = null;
let loadedKey = '';

async function loadTransformersRuntime(wasmBase: string): Promise<TransformersModule> {
  if (!tfModulePromise) {
    const cleanBase = wasmBase.endsWith('/') ? wasmBase : `${wasmBase}/`;
    const runtimeUrl = `${cleanBase}transformers.web.min.js`;
    tfModulePromise = import(/* @vite-ignore */ runtimeUrl).then((m) => m as unknown as TransformersModule);
    tfModulePromise.catch(() => {
      tfModulePromise = null;
    });
  }
  return tfModulePromise;
}

async function ensurePipeline(
  localModelBase: string,
  wasmBase: string,
  modelDir: string
) {
  const key = `${localModelBase}|${modelDir}`;
  if (ocrPipelinePromise && loadedKey === key) {
    return ocrPipelinePromise;
  }

  const tf = await loadTransformersRuntime(wasmBase);
  const {env, pipeline} = tf;
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = localModelBase.endsWith('/') ? localModelBase : `${localModelBase}/`;
  env.useBrowserCache = true;
  if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.wasmPaths = wasmBase.endsWith('/') ? wasmBase : `${wasmBase}/`;
    env.backends.onnx.wasm.numThreads = 1;
    env.backends.onnx.wasm.proxy = false;
  }

  loadedKey = key;
  ocrPipelinePromise = pipeline('image-to-text', modelDir, {
    dtype: 'q8',
    device: 'wasm',
  });
  ocrPipelinePromise.catch(() => {
    ocrPipelinePromise = null;
    loadedKey = '';
  });

  return ocrPipelinePromise;
}

self.onmessage = async (ev: MessageEvent<IncomingMessage>) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === 'init') {
    const start = performance.now();
    try {
      await ensurePipeline(msg.localModelBase, msg.wasmBase, msg.modelDir);
      self.postMessage({
        type: 'init-result',
        requestId: msg.requestId,
        ok: true,
        latencyMs: Math.round(performance.now() - start),
      });
    } catch (err) {
      self.postMessage({
        type: 'init-result',
        requestId: msg.requestId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        latencyMs: Math.round(performance.now() - start),
      });
    }
    return;
  }

  if (msg.type === 'recognize') {
    const start = performance.now();
    try {
      const tf = await loadTransformersRuntime(msg.wasmBase);
      const transcriber = await ensurePipeline(
        msg.localModelBase,
        msg.wasmBase,
        msg.modelDir
      );
      const blob = new Blob([new Uint8Array(msg.imageBytes)], {
        type: msg.imageMime || 'image/png',
      });
      const rawImg = await tf.RawImage.fromBlob(blob);
      const out = await transcriber(rawImg, {
        max_new_tokens: 64,
      });
      const text = Array.isArray(out)
        ? String(out[0]?.generated_text ?? '').trim()
        : '';
      self.postMessage({
        type: 'result',
        requestId: msg.requestId,
        ok: true,
        text,
        latencyMs: Math.round(performance.now() - start),
      });
    } catch (err) {
      self.postMessage({
        type: 'result',
        requestId: msg.requestId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        latencyMs: Math.round(performance.now() - start),
      });
    }
  }
};
