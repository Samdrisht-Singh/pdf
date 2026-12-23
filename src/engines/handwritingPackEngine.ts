import {resolveAppAssetUrl} from '../utils/assetUrl';

/**
 * Self-hosted, same-origin offline handwriting pack metadata and streaming cache manager.
 * Zero external CDN calls. Stores downloaded/cached pack metadata in localStorage
 * and cached binary assets in the browser Cache API for 100% offline execution.
 */
export interface HandwritingPackDescriptor {
  id: string;
  name: string;
  kind: 'tesseract-lstm' | 'onnx-neural';
  languages: string[];
  sizeBytes: number;
  sizeLabel: string;
  licence: string;
  /** Exact relative URL or manifest URL under public/ (same-origin only) */
  assetUrl: string;
  /** Honest accuracy note shown directly in Settings */
  accuracyNote: string;
  /** True when the pack binary is actually shipped in this build */
  bundledInBuild: boolean;
  /** Optional manifest path for multi-file packs (e.g. TrOCR ONNX + WASM) */
  manifestUrl?: string;
}

export interface HandwritingPackStatus {
  id: string;
  cached: boolean;
  cachedAt?: number;
  cachedBytes?: number;
  availableOnServer: boolean;
  error?: string;
}

export interface PackDownloadProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  currentFile: string;
}

export interface OnnxPackManifestFile {
  path: string;
  bytes: number;
}

export interface OnnxPackManifest {
  id: string;
  name: string;
  version: string;
  modelId: string;
  licence: string;
  languages: string[];
  runtime: string;
  modelUrl: string;
  wasmPath: string;
  totalBytes: number;
  maxFileBytes: number;
  files: OnnxPackManifestFile[];
}

export const PACK_CACHE_NAME = 'folioforge-handwriting-packs-v1';
const TRANSFORMERS_CACHE_NAME = 'transformers-cache';
const PACK_META_KEY = 'folioforge_hw_pack_meta_v1';
export const TROCR_PACK_ID = 'onnx-eng-trocr-int8';

export const SELF_HOSTED_HANDWRITING_PACKS: HandwritingPackDescriptor[] = [
  {
    id: TROCR_PACK_ID,
    name: 'English Handwriting Neural Pack (TrOCR Small INT8)',
    kind: 'onnx-neural',
    languages: ['eng'],
    sizeBytes: 96514048,
    sizeLabel: '92.0 MB (max file 38.7 MB)',
    licence: 'MIT (microsoft/trocr-small-handwritten · Xenova ONNX)',
    assetUrl: 'handwriting/trocr-small-handwritten/',
    manifestUrl: 'handwriting/manifest.json',
    accuracyNote:
      'Runs on-device in a Web Worker for real cursive & print English lines. Download once, cached offline. Mid-range tablets: ~1–3s per line.',
    bundledInBuild: true,
  },
  {
    id: 'tess-eng-local',
    name: 'English Block-Print Fallback (Tesseract LSTM)',
    kind: 'tesseract-lstm',
    languages: ['eng'],
    sizeBytes: 2948651,
    sizeLabel: '2.9 MB',
    licence: 'Apache-2.0 (tessdata_fast)',
    assetUrl: 'tesseract/lang/eng.traineddata.gz',
    accuracyNote:
      'Bundled offline. Best only for neat block capitals & digits; low accuracy for joined cursive.',
    bundledInBuild: true,
  },
  {
    id: 'tess-hin-local',
    name: 'Hindi Devanagari Pack (Limited · Tesseract LSTM)',
    kind: 'tesseract-lstm',
    languages: ['hin'],
    sizeBytes: 1419655,
    sizeLabel: '1.4 MB',
    licence: 'Apache-2.0 (tessdata_fast)',
    assetUrl: 'tesseract/lang/hin.traineddata.gz',
    accuracyNote:
      'Limited: usable for clear printed Devanagari with shirorekha. No neural Hindi handwriting model is bundled yet.',
    bundledInBuild: true,
  },
  {
    id: 'pan-offline-gap',
    name: 'Punjabi (Gurmukhi) Handwriting Pack (Limited / Unavailable)',
    kind: 'tesseract-lstm',
    languages: ['pan'],
    sizeBytes: 0,
    sizeLabel: 'Not bundled',
    licence: 'None bundled yet',
    assetUrl: 'tesseract/lang/pan.traineddata.gz',
    accuracyNote:
      'Limited: no offline Punjabi handwriting model is bundled. Works only if your device Browser Handwriting API supports "pa".',
    bundledInBuild: false,
  },
];

function readMetaMap(): Record<
  string,
  {cachedAt: number; cachedBytes: number; cachedUrls?: string[]}
> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PACK_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMetaMap(
  map: Record<
    string,
    {cachedAt: number; cachedBytes: number; cachedUrls?: string[]}
  >
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PACK_META_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

export function getPackDescriptor(
  id: string
): HandwritingPackDescriptor | undefined {
  return SELF_HOSTED_HANDWRITING_PACKS.find((p) => p.id === id);
}

/** Fast synchronous check whether the TrOCR neural pack has been downloaded & cached. */
export function isTrocrPackMarkedCached(): boolean {
  const meta = readMetaMap();
  return Boolean(meta[TROCR_PACK_ID]?.cachedAt);
}

/** Check which self-hosted packs are cached locally right now (no external requests). */
export async function getHandwritingPackStatuses(): Promise<
  Record<string, HandwritingPackStatus>
> {
  const meta = readMetaMap();
  const result: Record<string, HandwritingPackStatus> = {};

  let cache: Cache | null = null;
  if (typeof caches !== 'undefined') {
    try {
      cache = await caches.open(PACK_CACHE_NAME);
    } catch {
      cache = null;
    }
  }

  for (const pack of SELF_HOSTED_HANDWRITING_PACKS) {
    let cached = Boolean(meta[pack.id]?.cachedAt);
    if (!cached && cache && !pack.manifestUrl) {
      try {
        const hit = await cache.match(resolveAppAssetUrl(pack.assetUrl));
        cached = Boolean(hit);
      } catch {
        cached = false;
      }
    }
    result[pack.id] = {
      id: pack.id,
      cached,
      cachedAt: meta[pack.id]?.cachedAt,
      cachedBytes: meta[pack.id]?.cachedBytes ?? (cached ? pack.sizeBytes : 0),
      availableOnServer: pack.bundledInBuild,
    };
  }

  return result;
}

/** Fetch the same-origin ONNX handwriting manifest (never external). */
export async function fetchOnnxPackManifest(): Promise<OnnxPackManifest | null> {
  if (typeof fetch !== 'function' || typeof window === 'undefined') return null;
  try {
    const manifestUrl = resolveAppAssetUrl('handwriting/manifest.json');
    const res = await fetch(manifestUrl, {cache: 'no-store'});
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    const data = (await res.json()) as OnnxPackManifest;
    if (!data?.modelUrl || !Array.isArray(data.files) || data.files.length === 0) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

/** Probe same-origin manifest & cache state for the bundled TrOCR ONNX pack. */
export async function probeSameOriginOnnxPack(): Promise<{
  available: boolean;
  hostedOnServer: boolean;
  cached: boolean;
  reason: string;
  modelName?: string;
  sizeBytes?: number;
  licence?: string;
}> {
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    return {
      available: false,
      hostedOnServer: false,
      cached: false,
      reason: 'Optional ONNX neural pack is unavailable in this environment.',
    };
  }
  const cached = isTrocrPackMarkedCached();
  const manifest = await fetchOnnxPackManifest();

  if (cached) {
    return {
      available: true,
      hostedOnServer: Boolean(manifest),
      cached: true,
      modelName: manifest?.name ?? 'TrOCR Small Handwritten (INT8 ONNX)',
      sizeBytes: manifest?.totalBytes ?? 96514048,
      licence:
        manifest?.licence ??
        'MIT (microsoft/trocr-small-handwritten · Xenova ONNX)',
      reason: `Cached offline (${((manifest?.totalBytes ?? 96514048) / (1024 * 1024)).toFixed(1)} MB, MIT licence).`,
    };
  }

  if (!manifest) {
    return {
      available: false,
      hostedOnServer: false,
      cached: false,
      reason: 'Self-hosted ONNX manifest not reachable (offline before download).',
    };
  }

  return {
    available: false,
    hostedOnServer: true,
    cached: false,
    modelName: manifest.name,
    sizeBytes: manifest.totalBytes,
    licence: manifest.licence,
    reason: `Ready to download once (${(manifest.totalBytes / (1024 * 1024)).toFixed(1)} MB, MIT licence, cached offline).`,
  };
}

/**
 * Download a file with ReadableStream progress tracking, returning a cached Response.
 */
async function fetchWithProgress(
  url: string,
  expectedBytes: number,
  onChunk: (loadedDelta: number) => void,
  signal?: AbortSignal
): Promise<Response> {
  const res = await fetch(url, {signal});
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${url}`);
  }
  const contentType = res.headers.get('content-type') || 'application/octet-stream';
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onChunk(buf.byteLength);
    return new Response(buf, {
      status: 200,
      headers: {'Content-Type': contentType, 'Content-Length': String(buf.byteLength)},
    });
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      onChunk(value.byteLength);
    }
  }
  // Combine into single Blob so Cache API stores clean Content-Length
  const blob = new Blob(chunks as BlobPart[], {type: contentType});
  return new Response(blob, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(received || expectedBytes),
    },
  });
}

/**
 * Download once from same-origin public/ assets with live streaming progress
 * and store in Cache API for 100% offline use.
 */
export async function cacheHandwritingPackOffline(
  packId: string,
  options?: {
    onProgress?: (progress: PackDownloadProgress) => void;
    signal?: AbortSignal;
  }
): Promise<HandwritingPackStatus> {
  const pack = getPackDescriptor(packId);
  if (!pack) {
    return {
      id: packId,
      cached: false,
      availableOnServer: false,
      error: 'Unknown handwriting pack.',
    };
  }
  if (!pack.bundledInBuild) {
    return {
      id: packId,
      cached: false,
      availableOnServer: false,
      error: pack.accuracyNote,
    };
  }

  let cache: Cache | null = null;
  let tfCache: Cache | null = null;
  if (typeof caches !== 'undefined') {
    try {
      cache = await caches.open(PACK_CACHE_NAME);
      tfCache = await caches.open(TRANSFORMERS_CACHE_NAME);
    } catch {
      cache = null;
    }
  }

  // Multi-file manifest pack (TrOCR Small Handwritten INT8 ONNX + local ORT WASM)
  if (pack.manifestUrl) {
    const manifest = await fetchOnnxPackManifest();
    if (!manifest) {
      return {
        id: packId,
        cached: false,
        availableOnServer: false,
        error: 'Could not read /handwriting/manifest.json on this origin.',
      };
    }
    const totalBytes = Math.max(1, manifest.totalBytes);
    let loadedBytes = 0;
    const cachedUrls: string[] = [];

    if (!tfCache && !cache) {
      return {
        id: packId,
        cached: false,
        availableOnServer: true,
        error: 'Offline cache storage is unavailable in this browser.',
      };
    }

    // Store TrOCR files once inside transformers-cache (which transformers.js reads directly)
    // instead of duplicating ~92 MB across two separate Cache API buckets.
    const targetCache = tfCache ?? cache!;
    for (const file of manifest.files) {
      const fullUrl = resolveAppAssetUrl(`handwriting/${file.path}`);
      const resp = await fetchWithProgress(
        fullUrl,
        file.bytes,
        (delta) => {
          loadedBytes += delta;
          options?.onProgress?.({
            loadedBytes,
            totalBytes,
            percent: Math.min(99, Math.round((loadedBytes / totalBytes) * 100)),
            currentFile: file.path.split('/').pop() || file.path,
          });
        },
        options?.signal
      );
      try {
        await targetCache.put(fullUrl, resp);
        cachedUrls.push(fullUrl);
      } catch {
        // Roll back partial downloads instead of falsely claiming the pack is cached offline.
        for (const u of cachedUrls) {
          await targetCache.delete(u).catch(() => false);
        }
        return {
          id: packId,
          cached: false,
          availableOnServer: true,
          error: 'Not enough offline storage to save the handwriting pack on this device.',
        };
      }
    }

    const meta = readMetaMap();
    meta[packId] = {
      cachedAt: Date.now(),
      cachedBytes: loadedBytes || manifest.totalBytes,
      cachedUrls,
    };
    writeMetaMap(meta);
    options?.onProgress?.({
      loadedBytes: totalBytes,
      totalBytes,
      percent: 100,
      currentFile: 'Ready offline',
    });

    return {
      id: packId,
      cached: true,
      cachedAt: meta[packId].cachedAt,
      cachedBytes: meta[packId].cachedBytes,
      availableOnServer: true,
    };
  }

  // Single-file Tesseract pack
  const url = resolveAppAssetUrl(pack.assetUrl);
  let loadedBytes = 0;
  const resp = await fetchWithProgress(
    url,
    pack.sizeBytes,
    (delta) => {
      loadedBytes += delta;
      options?.onProgress?.({
        loadedBytes,
        totalBytes: Math.max(1, pack.sizeBytes),
        percent: Math.min(
          99,
          Math.round((loadedBytes / Math.max(1, pack.sizeBytes)) * 100)
        ),
        currentFile: pack.assetUrl.split('/').pop() || pack.assetUrl,
      });
    },
    options?.signal
  );
  if (cache) {
    try {
      await cache.put(url, resp);
    } catch {
      // Cache API may be unavailable
    }
  }

  const meta = readMetaMap();
  meta[packId] = {
    cachedAt: Date.now(),
    cachedBytes: loadedBytes || pack.sizeBytes,
    cachedUrls: [url],
  };
  writeMetaMap(meta);
  options?.onProgress?.({
    loadedBytes: loadedBytes || pack.sizeBytes,
    totalBytes: Math.max(1, pack.sizeBytes),
    percent: 100,
    currentFile: 'Ready offline',
  });

  return {
    id: packId,
    cached: true,
    cachedAt: meta[packId].cachedAt,
    cachedBytes: meta[packId].cachedBytes,
    availableOnServer: true,
  };
}

/** Remove a cached offline handwriting pack cleanly (including all multi-file shards). */
export async function removeHandwritingPack(packId: string): Promise<void> {
  const pack = getPackDescriptor(packId);
  const meta = readMetaMap();
  const urls = meta[packId]?.cachedUrls ?? [];
  if (typeof caches !== 'undefined') {
    for (const cacheName of [PACK_CACHE_NAME, TRANSFORMERS_CACHE_NAME]) {
      try {
        const cache = await caches.open(cacheName);
        for (const u of urls) {
          await cache.delete(u);
        }
        if (pack && !pack.manifestUrl) {
          await cache.delete(resolveAppAssetUrl(pack.assetUrl));
        }
      } catch {
        // ignore
      }
    }
  }
  delete meta[packId];
  writeMetaMap(meta);
}

/** Estimate total cached pack storage in bytes. */
export function getCachedPackTotalBytes(
  statuses: Record<string, HandwritingPackStatus>
): number {
  let sum = 0;
  for (const s of Object.values(statuses)) {
    if (s.cached && s.cachedBytes) sum += s.cachedBytes;
  }
  return sum;
}
