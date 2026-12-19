/**
 * Offline OCR Canvas Pre-Processing Engine (₹0, 100% local).
 *
 * Pure pixel-buffer transforms (work identically in browser Canvas & Node tests):
 *   - Grayscale luminance conversion
 *   - Linear contrast stretching / boost
 *   - Integral-image Bradley adaptive thresholding
 *   - Projection-profile skew estimation (-10° .. +10°)
 *   - Phone status bar, browser bar & bottom navigation bar auto-detection
 *   - Browser Canvas pipeline with manual/auto crop, small-text upscale, and deskew
 */

export interface OcrCropRect {
  /** Normalized 0..1 coordinates relative to source image */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DetectedChromeBars {
  topCropPx: number;
  bottomCropPx: number;
  topReason: string | null;
  bottomReason: string | null;
  /** Normalized crop rect keeping only the document body */
  suggestedCrop: OcrCropRect;
  confidence: number;
}

export interface OcrPreprocessOptions {
  grayscale?: boolean;
  contrastBoost?: number; // 1.0 = neutral, 1.35 = crisp
  adaptiveThreshold?: boolean;
  deskew?: boolean;
  upscaleSmallText?: boolean;
  crop?: OcrCropRect | null;
}

export interface PreprocessedOcrImage {
  bytes: Uint8Array;
  mime: 'image/png';
  width: number;
  height: number;
  previewUrl: string;
  skewDegreesApplied: number;
  upscaleFactor: number;
}

/** Converts RGBA buffer into grayscale RGBA (R=G=B=luma, A=255). */
export function grayscaleRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < src.length; i += 4) {
    const luma = Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]);
    out[i] = luma;
    out[i + 1] = luma;
    out[i + 2] = luma;
    out[i + 3] = 255;
  }
  return out;
}

/** Adjusts contrast around midpoint 128 on an RGBA buffer. */
export function adjustContrastRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  factor = 1.35
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const f = Math.max(0.5, Math.min(3.0, factor));
  for (let i = 0; i < src.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = (src[i + c] - 128) * f + 128;
      out[i + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    }
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Fast O(W*H) Bradley adaptive thresholding using a 2D integral image.
 * Turns shadowed/uneven smartphone captures into crisp black-on-white text.
 */
export function adaptiveThresholdRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 12,
  biasRatio = 0.13
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOff = (y + 1) * stride;
    const prevOff = y * stride;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const g = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
      rowSum += g;
      integral[rowOff + x + 1] = integral[prevOff + x + 1] + rowSum;
    }
  }

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      const idx = (y * width + x) * 4;
      const g = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
      const mean = sum / Math.max(1, count);
      const v = g < mean * (1 - biasRatio) ? 0 : 255;
      out[idx] = v;
      out[idx + 1] = v;
      out[idx + 2] = v;
      out[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * Estimates skew angle (degrees in [-10, 10]) by maximizing horizontal
 * ink projection variance on a downsampled binary silhouette.
 */
export function estimateSkewDegrees(
  grayRgba: Uint8ClampedArray,
  width: number,
  height: number
): number {
  if (width < 40 || height < 40) return 0;
  const maxDim = 240;
  const step = Math.max(1, Math.floor(Math.max(width, height) / maxDim));
  const sw = Math.floor(width / step);
  const sh = Math.floor(height / step);
  if (sw < 16 || sh < 16) return 0;

  const inkPts: Array<{x: number; y: number}> = [];
  for (let sy = 0; sy < sh; sy++) {
    const y = sy * step;
    for (let sx = 0; sx < sw; sx++) {
      const x = sx * step;
      const idx = (y * width + x) * 4;
      if (grayRgba[idx] < 165) {
        inkPts.push({x: sx - sw / 2, y: sy - sh / 2});
      }
    }
  }
  if (inkPts.length < 30 || inkPts.length > sw * sh * 0.65) return 0;

  let bestAngle = 0;
  let bestScore = -1;
  const bins = new Int32Array(sh * 2);

  for (let deg = -10; deg <= 10; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    bins.fill(0);
    for (let i = 0; i < inkPts.length; i++) {
      const p = inkPts[i];
      const ry = Math.round(p.x * sin + p.y * cos + sh);
      if (ry >= 0 && ry < bins.length) bins[ry]++;
    }
    let variance = 0;
    for (let i = 0; i < bins.length; i++) {
      const c = bins[i];
      variance += c * c;
    }
    if (variance > bestScore) {
      bestScore = variance;
      bestAngle = deg;
    }
  }
  return Math.abs(bestAngle) < 0.5 ? 0 : bestAngle;
}

interface RowStats {
  meanR: number;
  meanG: number;
  meanB: number;
  meanLuma: number;
  stdLuma: number;
  chromaSat: number;
}

function measureRow(
  data: Uint8ClampedArray,
  width: number,
  y: number
): RowStats {
  const step = Math.max(1, Math.floor(width / 120));
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumL = 0;
  let sumL2 = 0;
  let n = 0;
  for (let x = 0; x < width; x += step) {
    const i = (y * width + x) * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    sumR += r;
    sumG += g;
    sumB += b;
    sumL += l;
    sumL2 += l * l;
    n++;
  }
  const meanL = sumL / Math.max(1, n);
  const varL = Math.max(0, sumL2 / Math.max(1, n) - meanL * meanL);
  const mr = sumR / Math.max(1, n);
  const mg = sumG / Math.max(1, n);
  const mb = sumB / Math.max(1, n);
  const sat = Math.max(mr, mg, mb) - Math.min(mr, mg, mb);
  return {
    meanR: mr,
    meanG: mg,
    meanB: mb,
    meanLuma: meanL,
    stdLuma: Math.sqrt(varL),
    chromaSat: sat,
  };
}

/**
 * Auto-detects solid/tinted phone status bars, browser URL/tab bars, and
 * bottom navigation bars at the top and bottom edges of screenshots.
 */
export function detectChromeBars(
  data: Uint8ClampedArray,
  width: number,
  height: number
): DetectedChromeBars {
  if (width < 80 || height < 120) {
    return {
      topCropPx: 0,
      bottomCropPx: 0,
      topReason: null,
      bottomReason: null,
      suggestedCrop: {x: 0, y: 0, w: 1, h: 1},
      confidence: 0,
    };
  }

  // Estimate dominant page background from the middle band (30%..70% height)
  const midSamples: number[] = [];
  for (let y = Math.floor(height * 0.3); y < Math.floor(height * 0.7); y += Math.max(1, Math.floor(height / 40))) {
    midSamples.push(measureRow(data, width, y).meanLuma);
  }
  midSamples.sort((a, b) => a - b);
  const pageLuma = midSamples[Math.floor(midSamples.length * 0.75)] ?? 245;

  const isChromeRow = (r: RowStats): boolean => {
    const lumaDiff = Math.abs(r.meanLuma - pageLuma);
    const isContrastingBand = lumaDiff >= 16 && r.stdLuma < 42;
    const isTintedBand = r.chromaSat >= 18 && r.stdLuma < 38;
    const isVeryUniformDivider = lumaDiff >= 10 && r.stdLuma < 6;
    return isContrastingBand || isTintedBand || isVeryUniformDivider;
  };

  // Scan top edge (up to 18% of image height)
  const maxTopScan = Math.floor(height * 0.18);
  let topCropPx = 0;
  let topMatches = 0;
  let topGap = 0;
  for (let y = 0; y < maxTopScan; y++) {
    const r = measureRow(data, width, y);
    if (isChromeRow(r)) {
      topCropPx = y + 1;
      topMatches++;
      topGap = 0;
    } else {
      topGap++;
      // Stop after leaving the header bar into the white page body
      if (topGap >= 5) break;
    }
  }
  if (topMatches < 14) topCropPx = 0;

  // Scan bottom edge (up to 14% of image height)
  const maxBotScan = Math.floor(height * 0.14);
  let bottomCropPx = 0;
  let botMatches = 0;
  let botGap = 0;
  for (let offset = 0; offset < maxBotScan; offset++) {
    const y = height - 1 - offset;
    const r = measureRow(data, width, y);
    if (isChromeRow(r)) {
      bottomCropPx = offset + 1;
      botMatches++;
      botGap = 0;
    } else {
      botGap++;
      if (botGap >= 5) break;
    }
  }
  if (botMatches < 14) bottomCropPx = 0;

  const yNorm = Math.min(0.35, topCropPx / height);
  const botNorm = Math.min(0.3, bottomCropPx / height);
  const hNorm = Math.max(0.3, 1 - yNorm - botNorm);
  const conf =
    topCropPx > 0 && bottomCropPx > 0 ? 0.92 : topCropPx > 0 || bottomCropPx > 0 ? 0.78 : 0;

  return {
    topCropPx,
    bottomCropPx,
    topReason: topCropPx > 0 ? `Detected top status/browser bar (${topCropPx}px)` : null,
    bottomReason: bottomCropPx > 0 ? `Detected bottom navigation bar (${bottomCropPx}px)` : null,
    suggestedCrop: {
      x: 0,
      y: yNorm,
      w: 1,
      h: hNorm,
    },
    confidence: conf,
  };
}

/** Browser helper: inspect an image's bytes and detect status/browser/nav bars. */
export async function detectChromeBarsFromImageBytes(
  bytes: Uint8Array,
  mime: string
): Promise<DetectedChromeBars> {
  const blob = new Blob([new Uint8Array(bytes)], {type: mime || 'image/png'});
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image for chrome detection.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth);
    canvas.height = Math.max(1, img.naturalHeight);
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const res = detectChromeBars(imgData.data, canvas.width, canvas.height);
    canvas.width = 0;
    canvas.height = 0;
    return res;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Full browser Canvas pre-processing pipeline for OCR:
 * crop -> upscale small text -> grayscale -> contrast -> adaptive threshold -> deskew.
 */
export async function preprocessImageForOcr(
  bytes: Uint8Array,
  mime: string,
  options: OcrPreprocessOptions = {}
): Promise<PreprocessedOcrImage> {
  const blob = new Blob([new Uint8Array(bytes)], {type: mime || 'image/png'});
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image for pre-processing.'));
      el.src = url;
    });

    const natW = Math.max(1, img.naturalWidth);
    const natH = Math.max(1, img.naturalHeight);
    const crop = options.crop ?? {x: 0, y: 0, w: 1, h: 1};
    const sx = Math.max(0, Math.min(natW - 1, Math.floor(crop.x * natW)));
    const sy = Math.max(0, Math.min(natH - 1, Math.floor(crop.y * natH)));
    const sw = Math.max(1, Math.min(natW - sx, Math.round(crop.w * natW)));
    const sh = Math.max(1, Math.min(natH - sy, Math.round(crop.h * natH)));

    // Upscale small text screenshots/crops so LSTM gets crisp character shapes
    let upscaleFactor = 1;
    if (options.upscaleSmallText && Math.min(sw, sh) < 900) {
      upscaleFactor = Math.min(2.2, Math.max(1.25, 1100 / Math.max(1, Math.min(sw, sh))));
      const maxOut = 2600;
      if (Math.max(sw, sh) * upscaleFactor > maxOut) {
        upscaleFactor = Math.max(1, maxOut / Math.max(sw, sh));
      }
    }

    const outW = Math.max(1, Math.round(sw * upscaleFactor));
    const outH = Math.max(1, Math.round(sh * upscaleFactor));

    let canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    let data: Uint8ClampedArray = ctx.getImageData(0, 0, outW, outH).data;
    if (options.grayscale || options.adaptiveThreshold || options.deskew) {
      data = grayscaleRgba(data, outW, outH);
    }
    if (options.contrastBoost && Math.abs(options.contrastBoost - 1) > 0.03) {
      data = adjustContrastRgba(data, outW, outH, options.contrastBoost);
    }

    let skewDegreesApplied = 0;
    if (options.deskew) {
      const est = estimateSkewDegrees(data, outW, outH);
      if (Math.abs(est) >= 0.5 && Math.abs(est) <= 10) {
        skewDegreesApplied = est;
      }
    }

    if (options.adaptiveThreshold) {
      data = adaptiveThresholdRgba(data, outW, outH, 12, 0.13);
    }

    const putImg = new ImageData(new Uint8ClampedArray(data), outW, outH);
    ctx.putImageData(putImg, 0, 0);

    // Apply deskew rotation around center if detected
    if (Math.abs(skewDegreesApplied) >= 0.5) {
      const rad = (-skewDegreesApplied * Math.PI) / 180;
      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = outW;
      rotCanvas.height = outH;
      const rCtx = rotCanvas.getContext('2d', {willReadFrequently: true});
      if (rCtx) {
        rCtx.fillStyle = '#FFFFFF';
        rCtx.fillRect(0, 0, outW, outH);
        rCtx.translate(outW / 2, outH / 2);
        rCtx.rotate(rad);
        rCtx.drawImage(canvas, -outW / 2, -outH / 2);
        canvas.width = 0;
        canvas.height = 0;
        canvas = rotCanvas;
      }
    }

    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode pre-processed OCR image.'))),
        'image/png'
      );
    });
    const outBytes = new Uint8Array(await outBlob.arrayBuffer());
    const previewUrl = canvas.toDataURL('image/jpeg', 0.86);
    const finalW = canvas.width;
    const finalH = canvas.height;
    canvas.width = 0;
    canvas.height = 0;

    return {
      bytes: outBytes,
      mime: 'image/png',
      width: finalW,
      height: finalH,
      previewUrl,
      skewDegreesApplied,
      upscaleFactor,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
