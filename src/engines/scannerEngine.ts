export interface Point2D {
  x: number;
  y: number;
}

/** Normalized 0..1 coordinates for the 4 corners of a scanned document */
export interface DocumentQuad {
  tl: Point2D;
  tr: Point2D;
  br: Point2D;
  bl: Point2D;
}

export type ScanFilterMode = 'original' | 'magic' | 'grayscale' | 'bw';

export interface RgbaBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export function defaultDocumentQuad(): DocumentQuad {
  return {
    tl: {x: 0.06, y: 0.06},
    tr: {x: 0.94, y: 0.06},
    br: {x: 0.94, y: 0.94},
    bl: {x: 0.06, y: 0.94},
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function quadArea(q: DocumentQuad): number {
  const pts = [q.tl, q.tr, q.br, q.bl];
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function isConvexQuad(q: DocumentQuad): boolean {
  const pts = [q.tl, q.tr, q.br, q.bl];
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return true;
}

/**
 * Automatic document boundary heuristic combining border-vs-page luminance
 * contrast and Sobel gradient magnitude to propose initial 4 corners.
 * Falls back cleanly to a framed inset quad when contrast is ambiguous.
 */
export function detectDocumentQuad(src: RgbaBuffer): DocumentQuad {
  const maxDim = 180;
  const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
  const w = Math.max(16, Math.round(src.width * scale));
  const h = Math.max(16, Math.round(src.height * scale));

  const gray = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(src.height - 1, Math.floor(y / scale));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(src.width - 1, Math.floor(x / scale));
      const idx = (sy * src.width + sx) * 4;
      gray[y * w + x] =
        0.2126 * src.data[idx] +
        0.7152 * src.data[idx + 1] +
        0.0722 * src.data[idx + 2];
    }
  }

  // Estimate border background luminance vs center interior luminance
  let borderSum = 0;
  let borderCount = 0;
  for (let x = 0; x < w; x++) {
    borderSum += gray[x] + gray[(h - 1) * w + x];
    borderCount += 2;
  }
  for (let y = 1; y < h - 1; y++) {
    borderSum += gray[y * w] + gray[y * w + (w - 1)];
    borderCount += 2;
  }
  const borderMean = borderSum / Math.max(1, borderCount);

  let centerSum = 0;
  let centerCount = 0;
  const cx0 = Math.floor(w * 0.3);
  const cx1 = Math.ceil(w * 0.7);
  const cy0 = Math.floor(h * 0.3);
  const cy1 = Math.ceil(h * 0.7);
  for (let y = cy0; y < cy1; y++) {
    for (let x = cx0; x < cx1; x++) {
      centerSum += gray[y * w + x];
      centerCount++;
    }
  }
  const centerMean = centerSum / Math.max(1, centerCount);

  const candidates: Array<{x: number; y: number}> = [];

  if (centerMean - borderMean > 22) {
    // Classic bright paper over darker desk/surface
    const threshold = borderMean + (centerMean - borderMean) * 0.48;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        if (gray[y * w + x] >= threshold) {
          // Keep boundary pixels of the bright paper region
          if (
            gray[(y - 1) * w + x] < threshold ||
            gray[(y + 1) * w + x] < threshold ||
            gray[y * w + (x - 1)] < threshold ||
            gray[y * w + (x + 1)] < threshold
          ) {
            candidates.push({x, y});
          }
        }
      }
    }
  }

  // Fallback / supplement with Sobel gradient strongest edges
  if (candidates.length < 30) {
    const mag = new Float32Array(w * h);
    let maxMag = 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const gx =
          -gray[(y - 1) * w + (x - 1)] +
          gray[(y - 1) * w + (x + 1)] -
          2 * gray[y * w + (x - 1)] +
          2 * gray[y * w + (x + 1)] -
          gray[(y + 1) * w + (x - 1)] +
          gray[(y + 1) * w + (x + 1)];
        const gy =
          -gray[(y - 1) * w + (x - 1)] -
          2 * gray[(y - 1) * w + x] -
          gray[(y - 1) * w + (x + 1)] +
          gray[(y + 1) * w + (x - 1)] +
          2 * gray[(y + 1) * w + x] +
          gray[(y + 1) * w + (x + 1)];
        const m = Math.hypot(gx, gy);
        mag[y * w + x] = m;
        if (m > maxMag) maxMag = m;
      }
    }
    const edgeThreshold = Math.max(40, maxMag * 0.35);
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        if (mag[y * w + x] >= edgeThreshold) {
          candidates.push({x, y});
        }
      }
    }
  }

  if (candidates.length < 16) {
    return defaultDocumentQuad();
  }

  // Pick robust extreme points along the 4 diagonal axes (1st/99th percentile to reject stray specks)
  const pickExtreme = (scoreFn: (p: {x: number; y: number}) => number, wantMax: boolean) => {
    const scored = candidates.map((p) => ({p, s: scoreFn(p)}));
    scored.sort((a, b) => (wantMax ? b.s - a.s : a.s - b.s));
    const idx = Math.min(scored.length - 1, Math.floor(scored.length * 0.01));
    const chosen = scored[idx].p;
    return {
      x: clamp(chosen.x / (w - 1), 0.01, 0.99),
      y: clamp(chosen.y / (h - 1), 0.01, 0.99),
    };
  };

  const detected: DocumentQuad = {
    tl: pickExtreme((p) => p.x + p.y, false),
    tr: pickExtreme((p) => p.x - p.y, true),
    br: pickExtreme((p) => p.x + p.y, true),
    bl: pickExtreme((p) => p.x - p.y, false),
  };

  const area = quadArea(detected);
  if (!isConvexQuad(detected) || area < 0.14 || area > 0.98) {
    return defaultDocumentQuad();
  }
  return detected;
}

/**
 * Solves an 8x8 linear system (A * x = b) via Gaussian elimination with partial pivoting
 * to compute the 3x3 projective homography mapping 4 `from` points to 4 `to` points.
 */
export function computeHomography(from: Point2D[], to: Point2D[]): number[] {
  if (from.length !== 4 || to.length !== 4) {
    throw new Error('Homography requires exactly 4 point correspondences.');
  }

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const {x, y} = from[i];
    const {x: u, y: v} = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(A[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-10) {
      throw new Error('Degenerate quad corners: cannot solve perspective homography.');
    }
    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }

    const pivot = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= pivot;
    b[col] /= pivot;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      if (factor === 0) continue;
      for (let j = col; j < n; j++) {
        A[row][j] -= factor * A[col][j];
      }
      b[row] -= factor * b[col];
    }
  }

  return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
}

export function applyHomographyPoint(H: number[], p: Point2D): Point2D {
  const denom = H[6] * p.x + H[7] * p.y + H[8];
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / denom,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / denom,
  };
}

export function computeWarpedDimensions(
  srcW: number,
  srcH: number,
  quad: DocumentQuad,
  maxDimension = 1800
): {width: number; height: number} {
  const tl = {x: quad.tl.x * srcW, y: quad.tl.y * srcH};
  const tr = {x: quad.tr.x * srcW, y: quad.tr.y * srcH};
  const br = {x: quad.br.x * srcW, y: quad.br.y * srcH};
  const bl = {x: quad.bl.x * srcW, y: quad.bl.y * srcH};

  const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const bottomW = Math.hypot(br.x - bl.x, br.y - bl.y);
  const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

  let outW = Math.max(32, Math.round(Math.max(topW, bottomW)));
  let outH = Math.max(32, Math.round(Math.max(leftH, rightH)));

  const peak = Math.max(outW, outH);
  if (peak > maxDimension) {
    const ratio = maxDimension / peak;
    outW = Math.max(32, Math.round(outW * ratio));
    outH = Math.max(32, Math.round(outH * ratio));
  }
  return {width: outW, height: outH};
}

/**
 * Warps a quadrilateral region of `src` into a rectified rectangular image using
 * exact inverse 3x3 projective homography and bilinear pixel interpolation.
 */
export function warpPerspectiveRgba(
  src: RgbaBuffer,
  quad: DocumentQuad,
  maxDimension = 1800
): RgbaBuffer {
  const {width: outW, height: outH} = computeWarpedDimensions(
    src.width,
    src.height,
    quad,
    maxDimension
  );

  const dstCorners: Point2D[] = [
    {x: 0, y: 0},
    {x: outW - 1, y: 0},
    {x: outW - 1, y: outH - 1},
    {x: 0, y: outH - 1},
  ];
  const srcCorners: Point2D[] = [
    {x: quad.tl.x * (src.width - 1), y: quad.tl.y * (src.height - 1)},
    {x: quad.tr.x * (src.width - 1), y: quad.tr.y * (src.height - 1)},
    {x: quad.br.x * (src.width - 1), y: quad.br.y * (src.height - 1)},
    {x: quad.bl.x * (src.width - 1), y: quad.bl.y * (src.height - 1)},
  ];

  const H = computeHomography(dstCorners, srcCorners);
  const out = new Uint8ClampedArray(outW * outH * 4);
  const sData = src.data;
  const sW = src.width;
  const sH = src.height;

  for (let y = 0; y < outH; y++) {
    const h1y = H[1] * y + H[2];
    const h4y = H[4] * y + H[5];
    const h7y = H[7] * y + H[8];
    const rowOffset = y * outW * 4;

    for (let x = 0; x < outW; x++) {
      const denom = H[6] * x + h7y;
      const sx = (H[0] * x + h1y) / denom;
      const sy = (H[3] * x + h4y) / denom;

      const dstIdx = rowOffset + x * 4;
      if (sx < 0 || sy < 0 || sx > sW - 1 || sy > sH - 1) {
        out[dstIdx] = 255;
        out[dstIdx + 1] = 255;
        out[dstIdx + 2] = 255;
        out[dstIdx + 3] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(sW - 1, x0 + 1);
      const y1 = Math.min(sH - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * sW + x0) * 4;
      const i10 = (y0 * sW + x1) * 4;
      const i01 = (y1 * sW + x0) * 4;
      const i11 = (y1 * sW + x1) * 4;

      out[dstIdx] = Math.round(
        sData[i00] * w00 + sData[i10] * w10 + sData[i01] * w01 + sData[i11] * w11
      );
      out[dstIdx + 1] = Math.round(
        sData[i00 + 1] * w00 +
          sData[i10 + 1] * w10 +
          sData[i01 + 1] * w01 +
          sData[i11 + 1] * w11
      );
      out[dstIdx + 2] = Math.round(
        sData[i00 + 2] * w00 +
          sData[i10 + 2] * w10 +
          sData[i01 + 2] * w01 +
          sData[i11 + 2] * w11
      );
      out[dstIdx + 3] = 255;
    }
  }

  return {width: outW, height: outH, data: out};
}

/**
 * Applies a document scan enhancement filter on an RGBA buffer:
 * - original: untouched rectified colors
 * - magic: white-paper balance stretch + ink contrast lift
 * - grayscale: Rec.709 grayscale with 2%..98% auto-levels
 * - bw: Bradley-Roth integral-image local adaptive thresholding (handles uneven shadows)
 */
export function applyScanFilter(src: RgbaBuffer, mode: ScanFilterMode): RgbaBuffer {
  const {width, height, data} = src;
  const out = new Uint8ClampedArray(data.length);

  if (mode === 'original') {
    out.set(data);
    return {width, height, data: out};
  }

  const totalPixels = width * height;

  if (mode === 'magic') {
    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);
    const step = Math.max(1, Math.floor(totalPixels / 65536));
    let sampled = 0;

    for (let p = 0; p < totalPixels; p += step) {
      const idx = p * 4;
      histR[data[idx]]++;
      histG[data[idx + 1]]++;
      histB[data[idx + 2]]++;
      sampled++;
    }

    const percentile = (hist: Uint32Array, pct: number) => {
      const target = sampled * pct;
      let acc = 0;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= target) return i;
      }
      return 255;
    };

    const lowR = percentile(histR, 0.02);
    const highR = Math.max(lowR + 24, percentile(histR, 0.94));
    const lowG = percentile(histG, 0.02);
    const highG = Math.max(lowG + 24, percentile(histG, 0.94));
    const lowB = percentile(histB, 0.02);
    const highB = Math.max(lowB + 24, percentile(histB, 0.94));

    const scaleR = 255 / (highR - lowR);
    const scaleG = 255 / (highG - lowG);
    const scaleB = 255 / (highB - lowB);

    for (let i = 0; i < data.length; i += 4) {
      let r = clamp((data[i] - lowR) * scaleR, 0, 255);
      let g = clamp((data[i + 1] - lowG) * scaleG, 0, 255);
      let b = clamp((data[i + 2] - lowB) * scaleB, 0, 255);

      // Gentle S-curve contrast boost to deepen ink while keeping paper crisp white
      r = clamp((r - 128) * 1.12 + 132, 0, 255);
      g = clamp((g - 128) * 1.12 + 132, 0, 255);
      b = clamp((b - 128) * 1.12 + 132, 0, 255);

      out[i] = Math.round(r);
      out[i + 1] = Math.round(g);
      out[i + 2] = Math.round(b);
      out[i + 3] = 255;
    }
    return {width, height, data: out};
  }

  // Compute luminance array for grayscale & adaptive B&W
  const lum = new Uint8Array(totalPixels);
  const hist = new Uint32Array(256);
  for (let p = 0; p < totalPixels; p++) {
    const idx = p * 4;
    const y = Math.round(
      0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2]
    );
    lum[p] = y;
    hist[y]++;
  }

  if (mode === 'grayscale') {
    const findPct = (pct: number) => {
      const target = totalPixels * pct;
      let acc = 0;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= target) return i;
      }
      return 255;
    };
    const low = findPct(0.02);
    const high = Math.max(low + 24, findPct(0.95));
    const scale = 255 / (high - low);

    for (let p = 0; p < totalPixels; p++) {
      const v = Math.round(clamp((lum[p] - low) * scale, 0, 255));
      const idx = p * 4;
      out[idx] = v;
      out[idx + 1] = v;
      out[idx + 2] = v;
      out[idx + 3] = 255;
    }
    return {width, height, data: out};
  }

  // Adaptive B&W (Bradley-Roth integral-image local adaptive threshold)
  const integral = new Float64Array((width + 1) * (height + 1));
  const stride = width + 1;
  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    const srcRow = (y - 1) * width;
    const curRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 1; x <= width; x++) {
      rowSum += lum[srcRow + (x - 1)];
      integral[curRow + x] = integral[prevRow + x] + rowSum;
    }
  }

  const radius = Math.max(8, Math.min(40, Math.round(Math.min(width, height) / 22)));
  const thresholdFactor = 0.87; // Pixel darker than 87% of local mean becomes crisp black ink

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height - 1, y + radius);
    const r1 = y1 * stride;
    const r2 = (y2 + 1) * stride;

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width - 1, x + radius);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[r2 + (x2 + 1)] -
        integral[r1 + (x2 + 1)] -
        integral[r2 + x1] +
        integral[r1 + x1];

      const p = y * width + x;
      const v = lum[p] * area < sum * thresholdFactor ? 0 : 255;
      const idx = p * 4;
      out[idx] = v;
      out[idx + 1] = v;
      out[idx + 2] = v;
      out[idx + 3] = 255;
    }
  }

  return {width, height, data: out};
}

export function rotateRgba90(src: RgbaBuffer, clockwise = true): RgbaBuffer {
  const outW = src.height;
  const outH = src.width;
  const out = new Uint8ClampedArray(outW * outH * 4);

  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const srcIdx = (y * src.width + x) * 4;
      const nx = clockwise ? src.height - 1 - y : y;
      const ny = clockwise ? x : src.width - 1 - x;
      const dstIdx = (ny * outW + nx) * 4;
      out[dstIdx] = src.data[srcIdx];
      out[dstIdx + 1] = src.data[srcIdx + 1];
      out[dstIdx + 2] = src.data[srcIdx + 2];
      out[dstIdx + 3] = src.data[srcIdx + 3];
    }
  }
  return {width: outW, height: outH, data: out};
}

/**
 * Browser helper: extracts an RGBA buffer from an Image or Video element,
 * capping the largest edge to keep perspective warps snappy on mobile & desktop.
 */
export function mediaToRgba(
  source: HTMLImageElement | HTMLVideoElement,
  maxSide = 2000
): RgbaBuffer {
  const natW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const natH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!natW || !natH) {
    throw new Error('Media source has zero dimensions.');
  }
  const scale = Math.min(1, maxSide / Math.max(natW, natH));
  const width = Math.max(1, Math.round(natW * scale));
  const height = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('Could not initialize 2D canvas context.');
  ctx.drawImage(source, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height);
  canvas.width = 0;
  canvas.height = 0;
  return {width: imgData.width, height: imgData.height, data: imgData.data};
}

/**
 * Browser helper: encodes an RGBA buffer to JPEG or PNG bytes + object preview data URL.
 */
export async function encodeRgbaToImage(
  buf: RgbaBuffer,
  mime: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality = 0.9
): Promise<{bytes: Uint8Array; dataUrl: string}> {
  const canvas = document.createElement('canvas');
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not acquire 2D canvas context.');
  const imgData = new ImageData(new Uint8ClampedArray(buf.data), buf.width, buf.height);
  ctx.putImageData(imgData, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode scanned image.'))),
      mime,
      mime === 'image/jpeg' ? quality : undefined
    );
  });
  const dataUrl = canvas.toDataURL(mime, mime === 'image/jpeg' ? quality : undefined);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  canvas.width = 0;
  canvas.height = 0;
  return {bytes, dataUrl};
}
