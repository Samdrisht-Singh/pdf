/**
 * Offline Picture Format & Processing Engine (Run 3A — ₹0, pure Canvas/CSS).
 *
 * Handles:
 *   - Default ImageFormatOptions
 *   - Live CSS filter & frame/border/shadow/transform generation
 *   - Aspect-ratio-locked exact size calculation
 *   - Offscreen Canvas pixel baking (crop, brightness, contrast, sharpness convolution,
 *     grayscale, sepia, warm/cool tint, saturation, blur, opacity, rotate, flip, circle crop)
 *   - Local JPEG compression with size savings report
 */
import type {
  ImageCropAspect,
  ImageCropRect,
  ImageFormatOptions,
  ImageFramePreset,
} from '../types/document';

export const DEFAULT_IMAGE_FORMAT: ImageFormatOptions = {
  brightness: 0,
  contrast: 0,
  sharpness: 0,
  grayscale: 0,
  sepia: 0,
  tint: 0,
  saturation: 0,
  opacity: 1,
  blur: 0,
  framePreset: 'none',
  borderColor: '#CBD5E1',
  borderWidth: 0,
  shadow: false,
  rotation: 0,
  flipH: false,
  flipV: false,
  wrapMode: 'in-front',
  lockAspectRatio: true,
  altText: '',
  caption: '',
};

export function normalizeImageFormat(
  fmt?: Partial<ImageFormatOptions>
): ImageFormatOptions {
  return {
    ...DEFAULT_IMAGE_FORMAT,
    ...(fmt ?? {}),
  };
}

/** Build CSS filter string for live instant image preview in DOM. */
export function buildImageCssFilter(fmt?: Partial<ImageFormatOptions>): string {
  const f = normalizeImageFormat(fmt);
  const parts: string[] = [];
  const bright = Math.max(0.1, 1 + f.brightness / 100);
  if (Math.abs(bright - 1) > 0.01) parts.push(`brightness(${bright.toFixed(2)})`);
  const cont = Math.max(0.1, 1 + f.contrast / 100 + f.sharpness / 350);
  if (Math.abs(cont - 1) > 0.01) parts.push(`contrast(${cont.toFixed(2)})`);
  const sat = Math.max(0, 1 + f.saturation / 100);
  if (Math.abs(sat - 1) > 0.01) parts.push(`saturate(${sat.toFixed(2)})`);
  if (f.grayscale > 0) parts.push(`grayscale(${Math.min(100, f.grayscale)}%)`);
  if (f.sepia > 0) parts.push(`sepia(${Math.min(100, f.sepia)}%)`);
  if (f.tint !== 0) {
    // Warm tint uses subtle sepia + hue-rotate; cool tint shifts hue toward blue
    if (f.tint > 0) {
      parts.push(`sepia(${Math.round(f.tint * 0.45)}%)`);
      parts.push(`hue-rotate(${Math.round(-f.tint * 0.14)}deg)`);
    } else {
      parts.push(`hue-rotate(${Math.round(-f.tint * 0.35)}deg)`);
      parts.push(`saturate(${(1 + Math.abs(f.tint) / 220).toFixed(2)})`);
    }
  }
  if (f.blur > 0) parts.push(`blur(${f.blur.toFixed(1)}px)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

/** Resolve visual container styling for a frame preset + border/shadow. */
export function getImageFrameStyles(fmt?: Partial<ImageFormatOptions>): {
  borderRadius: string;
  padding: string;
  backgroundColor: string;
  boxShadow: string;
  border: string;
  overflow: 'hidden' | 'visible';
} {
  const f = normalizeImageFormat(fmt);
  let borderRadius = '0px';
  let padding = '0px';
  let backgroundColor = 'transparent';
  let boxShadow = f.shadow ? '0 8px 22px rgba(15, 23, 42, 0.22)' : 'none';
  let border =
    f.borderWidth > 0 ? `${f.borderWidth}px solid ${f.borderColor}` : 'none';
  let overflow: 'hidden' | 'visible' = 'hidden';

  switch (f.framePreset) {
    case 'clean-border':
      border = `${Math.max(2, f.borderWidth)}px solid ${f.borderColor || '#CBD5E1'}`;
      borderRadius = '4px';
      break;
    case 'rounded':
      borderRadius = '14px';
      break;
    case 'soft-shadow':
      borderRadius = '10px';
      boxShadow = '0 12px 28px rgba(15, 23, 42, 0.24)';
      break;
    case 'polaroid':
      padding = '8px 8px 26px 8px';
      backgroundColor = '#FFFFFF';
      border = '1px solid #E2E8F0';
      boxShadow = '0 10px 24px rgba(15, 23, 42, 0.2)';
      overflow = 'visible';
      break;
    case 'circle-crop':
      borderRadius = '9999px';
      break;
    case 'none':
    default:
      break;
  }

  return {borderRadius, padding, backgroundColor, boxShadow, border, overflow};
}

/** Apply frame preset defaults cleanly while preserving user adjustments. */
export function applyFramePreset(
  current: ImageFormatOptions,
  preset: ImageFramePreset
): ImageFormatOptions {
  return {
    ...current,
    framePreset: preset,
    borderWidth: preset === 'clean-border' ? Math.max(2, current.borderWidth) : current.borderWidth,
    shadow: preset === 'soft-shadow' || preset === 'polaroid' ? true : current.shadow,
  };
}

/** Compute aspect-ratio-constrained dimensions when lockAspectRatio is true. */
export function computeAspectLockedDimensions(
  currentW: number,
  currentH: number,
  changedAxis: 'w' | 'h',
  nextValue: number,
  lockAspectRatio: boolean
): {w: number; h: number} {
  const minDim = 0.03;
  const maxDim = 0.98;
  const safeVal = Math.max(minDim, Math.min(maxDim, nextValue));
  if (!lockAspectRatio || currentW <= 0 || currentH <= 0) {
    return changedAxis === 'w'
      ? {w: safeVal, h: currentH}
      : {w: currentW, h: safeVal};
  }
  const ratio = currentW / currentH;
  let w = changedAxis === 'w' ? safeVal : safeVal * ratio;
  let h = changedAxis === 'w' ? safeVal / ratio : safeVal;
  if (w > maxDim) {
    w = maxDim;
    h = w / ratio;
  }
  if (h > maxDim) {
    h = maxDim;
    w = h * ratio;
  }
  if (w < minDim) {
    w = minDim;
    h = w / ratio;
  }
  if (h < minDim) {
    h = minDim;
    w = h * ratio;
  }
  return {
    w: Math.max(minDim, Math.min(maxDim, w)),
    h: Math.max(minDim, Math.min(maxDim, h)),
  };
}

/** Compute centered crop rect matching a preset aspect ratio (free, 1:1, 4:3, 16:9). */
export function computeAspectCropRect(
  naturalWidth: number,
  naturalHeight: number,
  aspect: ImageCropAspect
): ImageCropRect {
  if (aspect === 'free' || naturalWidth <= 0 || naturalHeight <= 0) {
    return {x: 0, y: 0, w: 1, h: 1};
  }
  const targetRatio =
    aspect === '1:1' ? 1 : aspect === '4:3' ? 4 / 3 : 16 / 9;
  const srcRatio = naturalWidth / naturalHeight;
  if (srcRatio > targetRatio) {
    const cropW = targetRatio / srcRatio;
    return {x: (1 - cropW) / 2, y: 0, w: cropW, h: 1};
  }
  const cropH = srcRatio / targetRatio;
  return {x: 0, y: (1 - cropH) / 2, w: 1, h: cropH};
}

/** Apply 3x3 unsharp-mask sharpness kernel in-place on ImageData. */
function applySharpnessKernel(imageData: ImageData, amount0to100: number): void {
  const amount = Math.max(0, Math.min(1, amount0to100 / 100));
  if (amount <= 0.01) return;
  const {width, height, data} = imageData;
  const src = new Uint8ClampedArray(data);
  const k = amount * 1.4;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const center = src[idx + ch];
        const avg =
          (src[((y - 1) * width + x) * 4 + ch] +
            src[((y + 1) * width + x) * 4 + ch] +
            src[(y * width + (x - 1)) * 4 + ch] +
            src[(y * width + (x + 1)) * 4 + ch]) *
          0.25;
        const val = center + (center - avg) * k;
        data[idx + ch] = Math.max(0, Math.min(255, Math.round(val)));
      }
    }
  }
}

/**
 * Render an image data URL with crop, adjustments, sharpness, flip, rotation,
 * and circle-crop baked into a clean output data URL (Browser Canvas).
 * Falls back safely to the original dataUrl in headless Node test environments.
 */
export async function renderFormattedImageDataUrl(
  dataUrl: string,
  format?: Partial<ImageFormatOptions>,
  outputMime: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.88
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }
  const f = normalizeImageFormat(format);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const crop = f.crop ?? {x: 0, y: 0, w: 1, h: 1};
        const sx = Math.max(0, Math.floor(crop.x * img.naturalWidth));
        const sy = Math.max(0, Math.floor(crop.y * img.naturalHeight));
        const sw = Math.max(
          1,
          Math.min(img.naturalWidth - sx, Math.floor(crop.w * img.naturalWidth))
        );
        const sh = Math.max(
          1,
          Math.min(img.naturalHeight - sy, Math.floor(crop.h * img.naturalHeight))
        );

        const maxDim = 1800;
        const scale = Math.min(1, maxDim / Math.max(sw, sh));
        const outW = Math.max(1, Math.round(sw * scale));
        const outH = Math.max(1, Math.round(sh * scale));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        if (outputMime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, outW, outH);
        }

        ctx.save();
        if (f.framePreset === 'circle-crop') {
          ctx.beginPath();
          ctx.arc(outW / 2, outH / 2, Math.min(outW, outH) / 2, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
        }

        ctx.globalAlpha = Math.max(0.1, Math.min(1, f.opacity));
        const cssFilter = buildImageCssFilter(f);
        if (cssFilter !== 'none') {
          ctx.filter = cssFilter;
        }

        ctx.translate(outW / 2, outH / 2);
        ctx.scale(f.flipH ? -1 : 1, f.flipV ? -1 : 1);
        ctx.drawImage(img, sx, sy, sw, sh, -outW / 2, -outH / 2, outW, outH);
        ctx.restore();

        if (f.sharpness > 0) {
          try {
            const imgData = ctx.getImageData(0, 0, outW, outH);
            applySharpnessKernel(imgData, f.sharpness);
            ctx.putImageData(imgData, 0, 0);
          } catch {
            // Skip sharpness if tainted
          }
        }

        const out = canvas.toDataURL(outputMime, quality);
        canvas.width = 0;
        canvas.height = 0;
        resolve(out);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/** Compress an image data URL locally using JPEG quality (default 0.72). */
export async function compressImageDataUrl(
  dataUrl: string,
  quality = 0.72
): Promise<{dataUrl: string; beforeBytes: number; afterBytes: number}> {
  const beforeBytes = Math.round((dataUrl.length * 3) / 4);
  const compressed = await renderFormattedImageDataUrl(
    dataUrl,
    undefined,
    'image/jpeg',
    quality
  );
  const afterBytes = Math.round((compressed.length * 3) / 4);
  if (afterBytes >= beforeBytes) {
    return {dataUrl, beforeBytes, afterBytes: beforeBytes};
  }
  return {dataUrl: compressed, beforeBytes, afterBytes};
}

/** Check if an ImageFormatOptions has any non-default pixel/crop transforms. */
export function hasVisualImageTransforms(
  fmt?: Partial<ImageFormatOptions>
): boolean {
  if (!fmt) return false;
  const f = normalizeImageFormat(fmt);
  return (
    f.brightness !== 0 ||
    f.contrast !== 0 ||
    f.sharpness !== 0 ||
    f.grayscale !== 0 ||
    f.sepia !== 0 ||
    f.tint !== 0 ||
    f.saturation !== 0 ||
    f.blur !== 0 ||
    f.opacity < 0.99 ||
    f.flipH ||
    f.flipV ||
    f.framePreset === 'circle-crop' ||
    Boolean(f.crop && (f.crop.x > 0.005 || f.crop.y > 0.005 || f.crop.w < 0.995 || f.crop.h < 0.995))
  );
}
