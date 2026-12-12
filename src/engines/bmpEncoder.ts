/**
 * Pure TypeScript 24-bit uncompressed Windows DIB BMP encoder.
 * Emits a valid BITMAPFILEHEADER (14 bytes) + BITMAPINFOHEADER (40 bytes)
 * + bottom-up 4-byte-aligned BGR pixel array. Never renames PNG as .bmp.
 */

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 255,
      parseInt(clean[1] + clean[1], 16) || 255,
      parseInt(clean[2] + clean[2], 16) || 255,
    ];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [255, 255, 255];
}

export interface RawRgbaInput {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export function encodeRgbaToBmp(
  imageData: RawRgbaInput,
  backgroundColor = '#ffffff'
): Uint8Array {
  const {width, height, data} = imageData;
  if (width <= 0 || height <= 0) {
    throw new Error('Cannot encode BMP with zero width or height.');
  }
  if (data.length < width * height * 4) {
    throw new Error('RGBA buffer is smaller than width * height * 4.');
  }

  const [bgR, bgG, bgB] = parseHexColor(backgroundColor);
  const fileHeaderSize = 14;
  const infoHeaderSize = 40;
  const pixelOffset = fileHeaderSize + infoHeaderSize;

  // Each scanline in a 24-bit BMP must be padded to a multiple of 4 bytes.
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowStride * height;
  const fileSize = pixelOffset + pixelArraySize;

  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // BITMAPFILEHEADER (14 bytes)
  bytes[0] = 0x42; // 'B'
  bytes[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint16(6, 0, true); // reserved1
  view.setUint16(8, 0, true); // reserved2
  view.setUint32(10, pixelOffset, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, infoHeaderSize, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive = bottom-up scanlines
  view.setUint16(26, 1, true); // color planes
  view.setUint16(28, 24, true); // bits per pixel (24-bit BGR)
  view.setUint32(30, 0, true); // BI_RGB (uncompressed)
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true); // ~72 DPI X
  view.setInt32(42, 2835, true); // ~72 DPI Y
  view.setUint32(46, 0, true); // colors in palette
  view.setUint32(50, 0, true); // important colors

  // Pixel data: bottom row to top row, BGR channel order
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const dstRowOffset = pixelOffset + y * rowStride;
    for (let x = 0; x < width; x++) {
      const srcIdx = (srcRow * width + x) * 4;
      const alpha = data[srcIdx + 3] / 255;
      const invAlpha = 1 - alpha;
      const r = Math.round(data[srcIdx] * alpha + bgR * invAlpha);
      const g = Math.round(data[srcIdx + 1] * alpha + bgG * invAlpha);
      const b = Math.round(data[srcIdx + 2] * alpha + bgB * invAlpha);

      const dstIdx = dstRowOffset + x * 3;
      bytes[dstIdx] = b;
      bytes[dstIdx + 1] = g;
      bytes[dstIdx + 2] = r;
    }
  }

  return bytes;
}

export function encodeImageDataToBmpBlob(
  imageData: ImageData,
  backgroundColor = '#ffffff'
): Blob {
  const bmpBytes = encodeRgbaToBmp(imageData, backgroundColor);
  return new Blob([bmpBytes.buffer as ArrayBuffer], {type: 'image/bmp'});
}

export function inspectBmpHeader(bytes: Uint8Array): {
  valid: boolean;
  width: number;
  height: number;
  bitsPerPixel: number;
  fileSize: number;
} {
  if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    return {valid: false, width: 0, height: 0, bitsPerPixel: 0, fileSize: 0};
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fileSize = view.getUint32(2, true);
  const width = view.getInt32(18, true);
  const height = Math.abs(view.getInt32(22, true));
  const bitsPerPixel = view.getUint16(28, true);
  return {
    valid: fileSize === bytes.length && width > 0 && height > 0 && bitsPerPixel === 24,
    width,
    height,
    bitsPerPixel,
    fileSize,
  };
}
