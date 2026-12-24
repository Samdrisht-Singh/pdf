import {openDB, type DBSchema, type IDBPDatabase} from 'idb';

export interface CustomStickerRecord {
  id: string;
  label: string;
  mimeType: string;
  /** Safe data URL (image/png, image/jpeg, image/webp, image/svg+xml) rendered solely via <img> */
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: number;
}

interface CustomStickersDB extends DBSchema {
  stickers: {
    key: string;
    value: CustomStickerRecord;
  };
}

const DB_NAME = 'folioforge_custom_stickers_v1';
const DB_VERSION = 1;
const STORE_NAME = 'stickers';
const MAX_STICKER_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'image/gif',
]);

export const CUSTOM_STICKERS_CHANGED_EVENT = 'ff-custom-stickers-changed';

let dbPromise: Promise<IDBPDatabase<CustomStickersDB>> | null = null;

function getDb(): Promise<IDBPDatabase<CustomStickersDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CustomStickersDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, {keyPath: 'id'});
        }
      },
    });
  }
  return dbPromise;
}

function dispatchChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CUSTOM_STICKERS_CHANGED_EVENT));
  }
}

export async function listCustomStickers(): Promise<CustomStickerRecord[]> {
  try {
    const db = await getDb();
    const rows = await db.getAll(STORE_NAME);
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function sanitizeSvgTextForDataUrl(raw: string): string {
  // Strip script tags, foreignObject, and inline event handlers before wrapping as an isolated image data URL
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, '');
}

function readImageDimensions(dataUrl: string): Promise<{width: number; height: number}> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 160,
        height: img.naturalHeight || 160,
      });
    };
    img.onerror = () => resolve({width: 160, height: 160});
    img.src = dataUrl;
  });
}

export async function importCustomStickerFile(
  file: File
): Promise<CustomStickerRecord> {
  if (!file) throw new Error('No file selected.');
  if (file.size > MAX_STICKER_BYTES) {
    throw new Error('Sticker must be smaller than 5 MB.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const inferredMime =
    file.type && ALLOWED_MIMES.has(file.type)
      ? file.type
      : ext === 'svg'
        ? 'image/svg+xml'
        : ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'jpg' || ext === 'jpeg'
              ? 'image/jpeg'
              : ext === 'gif'
                ? 'image/gif'
                : '';

  if (!inferredMime || !ALLOWED_MIMES.has(inferredMime)) {
    throw new Error('Supported formats: transparent PNG, SVG, WebP, JPG, GIF.');
  }

  let dataUrl: string;
  if (inferredMime === 'image/svg+xml') {
    const rawSvg = await file.text();
    const cleaned = sanitizeSvgTextForDataUrl(rawSvg);
    dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
  } else {
    dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    });
  }

  const dims = await readImageDimensions(dataUrl);
  const label = file.name.replace(/\.[a-z0-9]+$/i, '').trim().slice(0, 48) || 'Sticker';
  const record: CustomStickerRecord = {
    id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label,
    mimeType: inferredMime,
    dataUrl,
    width: dims.width,
    height: dims.height,
    sizeBytes: file.size,
    createdAt: Date.now(),
  };

  const db = await getDb();
  await db.put(STORE_NAME, record);
  dispatchChanged();
  return record;
}

export async function deleteCustomSticker(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(STORE_NAME, id);
    dispatchChanged();
  } catch {
    // ignore
  }
}

export function subscribeCustomStickers(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CUSTOM_STICKERS_CHANGED_EVENT, cb);
  return () => window.removeEventListener(CUSTOM_STICKERS_CHANGED_EVENT, cb);
}
