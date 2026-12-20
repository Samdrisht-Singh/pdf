import {resolveAppAssetUrl} from '../utils/assetUrl';

/**
 * Self-hosted, same-origin offline handwriting pack metadata and cache manager.
 * Zero external CDN calls. Stores downloaded/cached pack metadata in localStorage
 * and cached binary assets in the browser Cache API when available.
 */
export interface HandwritingPackDescriptor {
  id: string;
  name: string;
  kind: 'tesseract-lstm' | 'onnx-neural';
  languages: string[];
  sizeBytes: number;
  sizeLabel: string;
  licence: string;
  /** Exact relative URL under public/ (same-origin only) */
  assetUrl: string;
  /** Honest accuracy note shown directly in Settings */
  accuracyNote: string;
  /** True when the pack binary is actually shipped in this build */
  bundledInBuild: boolean;
}

export interface HandwritingPackStatus {
  id: string;
  cached: boolean;
  cachedAt?: number;
  cachedBytes?: number;
  availableOnServer: boolean;
  error?: string;
}

const PACK_CACHE_NAME = 'folioforge-handwriting-packs-v1';
const PACK_META_KEY = 'folioforge_hw_pack_meta_v1';

export const SELF_HOSTED_HANDWRITING_PACKS: HandwritingPackDescriptor[] = [
  {
    id: 'tess-eng-local',
    name: 'English Block-Print Pack (Tesseract LSTM)',
    kind: 'tesseract-lstm',
    languages: ['eng'],
    sizeBytes: 2948651,
    sizeLabel: '2.9 MB',
    licence: 'Apache-2.0 (tessdata_fast)',
    assetUrl: 'tesseract/lang/eng.traineddata.gz',
    accuracyNote:
      'Good for neat printed/block capitals and digits. Low accuracy for joined cursive.',
    bundledInBuild: true,
  },
  {
    id: 'tess-hin-local',
    name: 'Hindi Devanagari Pack (Tesseract LSTM)',
    kind: 'tesseract-lstm',
    languages: ['hin'],
    sizeBytes: 1419655,
    sizeLabel: '1.4 MB',
    licence: 'Apache-2.0 (tessdata_fast)',
    assetUrl: 'tesseract/lang/hin.traineddata.gz',
    accuracyNote:
      'Usable for clear Devanagari print with shirorekha. Low accuracy for fast cursive.',
    bundledInBuild: true,
  },
  {
    id: 'onnx-eng-cursive',
    name: 'Optional Cursive Neural Pack (ONNX — Same-Origin)',
    kind: 'onnx-neural',
    languages: ['eng'],
    sizeBytes: 0,
    sizeLabel: 'Not bundled (0 MB)',
    licence: 'User-provided / optional open-licence model',
    assetUrl: 'handwriting/eng-cursive.onnx',
    accuracyNote:
      'Not bundled in this build to stay compact and offline-safe. Place a same-origin ONNX model at public/handwriting/eng-cursive.onnx with manifest.json to enable.',
    bundledInBuild: false,
  },
  {
    id: 'pan-offline-gap',
    name: 'Punjabi (Gurmukhi) Offline Pack',
    kind: 'tesseract-lstm',
    languages: ['pan'],
    sizeBytes: 0,
    sizeLabel: 'Not bundled',
    licence: 'Apache-2.0 (when provided)',
    assetUrl: 'tesseract/lang/pan.traineddata.gz',
    accuracyNote:
      'Punjabi traineddata is not bundled offline in this build. Use Browser Handwriting API on devices that support "pa", or add pan.traineddata.gz locally.',
    bundledInBuild: false,
  },
];

function readMetaMap(): Record<string, {cachedAt: number; cachedBytes: number}> {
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
  map: Record<string, {cachedAt: number; cachedBytes: number}>
): void {
  try {
    localStorage.setItem(PACK_META_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

export function getPackDescriptor(id: string): HandwritingPackDescriptor | undefined {
  return SELF_HOSTED_HANDWRITING_PACKS.find((p) => p.id === id);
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
    const url = resolveAppAssetUrl(pack.assetUrl);
    let cached = false;
    if (cache) {
      try {
        const hit = await cache.match(url);
        cached = Boolean(hit);
      } catch {
        cached = false;
      }
    }
    if (!cached && meta[pack.id]) {
      cached = true;
    }
    result[pack.id] = {
      id: pack.id,
      cached: cached || (pack.bundledInBuild && Boolean(meta[pack.id])),
      cachedAt: meta[pack.id]?.cachedAt,
      cachedBytes: meta[pack.id]?.cachedBytes ?? (cached ? pack.sizeBytes : 0),
      availableOnServer: pack.bundledInBuild,
    };
  }

  return result;
}

/** Probe same-origin manifest for an optional ONNX neural handwriting pack. */
export async function probeSameOriginOnnxPack(): Promise<{
  available: boolean;
  reason: string;
  modelName?: string;
  sizeBytes?: number;
  licence?: string;
}> {
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    return {
      available: false,
      reason: 'Optional ONNX cursive pack is not bundled in this environment.',
    };
  }
  try {
    const manifestUrl = resolveAppAssetUrl('handwriting/manifest.json');
    const res = await fetch(manifestUrl, {cache: 'no-store'});
    if (!res.ok) {
      return {
        available: false,
        reason:
          'No optional ONNX neural pack installed at /handwriting/manifest.json.',
      };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('json')) {
      return {
        available: false,
        reason:
          'No optional ONNX neural pack installed (same-origin manifest missing).',
      };
    }
    const data = (await res.json()) as {
      name?: string;
      sizeBytes?: number;
      licence?: string;
      modelUrl?: string;
    };
    if (!data?.modelUrl) {
      return {
        available: false,
        reason: 'Same-origin manifest found but missing modelUrl.',
      };
    }
    return {
      available: true,
      modelName: data.name || 'Local ONNX Handwriting Model',
      sizeBytes: data.sizeBytes,
      licence: data.licence || 'Open licence',
      reason: 'Same-origin ONNX model manifest detected.',
    };
  } catch {
    return {
      available: false,
      reason:
        'Optional ONNX neural pack is not bundled in this build (offline fallback active).',
    };
  }
}

/** Download once from same-origin public/ assets and store in Cache API for offline use. */
export async function cacheHandwritingPackOffline(
  packId: string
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

  const url = resolveAppAssetUrl(pack.assetUrl);
  const res = await fetch(url);
  if (!res.ok) {
    return {
      id: packId,
      cached: false,
      availableOnServer: false,
      error: `Pack asset not available locally (HTTP ${res.status}).`,
    };
  }
  const clone = res.clone();
  const buf = await res.arrayBuffer();
  const byteLength = buf.byteLength;

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(PACK_CACHE_NAME);
      await cache.put(url, clone);
    } catch {
      // Cache API may be unavailable in restricted contexts
    }
  }

  const meta = readMetaMap();
  meta[packId] = {cachedAt: Date.now(), cachedBytes: byteLength};
  writeMetaMap(meta);

  return {
    id: packId,
    cached: true,
    cachedAt: meta[packId].cachedAt,
    cachedBytes: byteLength,
    availableOnServer: true,
  };
}

/** Remove a cached offline handwriting pack cleanly. */
export async function removeHandwritingPack(packId: string): Promise<void> {
  const pack = getPackDescriptor(packId);
  if (pack && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(PACK_CACHE_NAME);
      await cache.delete(resolveAppAssetUrl(pack.assetUrl));
    } catch {
      // ignore
    }
  }
  const meta = readMetaMap();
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
