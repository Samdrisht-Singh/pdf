/**
 * PDF Baker for 2-Layer Study Asset Vault Diagrams & Callout Pins.
 *
 * Renders Layer 1 (artwork SVG/WebP/PNG) cleanly onto `@cantoo/pdf-lib` pages
 * and overlays Layer 2 (leader lines, anchor dots, opaque pastel pill labels)
 * as razor-sharp native PDF vectors with zero clipped labels.
 */
import {rgb, type PDFFont, type PDFPage} from '@cantoo/pdf-lib';
import type {PlacedVaultAsset} from '../types/document';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (hex || '#FEF08A').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [0.99, 0.94, 0.54];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function sanitizePdfText(s: string): string {
  return String(s ?? '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ');
}

function toSafeDataUrl(artSrc: string, isInlineSvg?: boolean): string {
  if (isInlineSvg || artSrc.trim().startsWith('<svg')) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(artSrc)}`;
  }
  return artSrc;
}

/**
 * Browser-safe helper to rasterize an SVG or image data URL to PNG bytes at 2x resolution
 * so `@cantoo/pdf-lib` can embed any WebP/SVG/PNG asset cleanly offline.
 */
export async function rasterizeAssetArtToPngBytes(
  artSrc: string,
  isInlineSvg: boolean | undefined,
  targetW = 640,
  targetH = 480
): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const src = toSafeDataUrl(artSrc, isInlineSvg);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        const natW = img.naturalWidth || targetW;
        const natH = img.naturalHeight || targetH;
        const scale = Math.min(targetW / natW, targetH / natH);
        const dw = natW * scale;
        const dh = natH * scale;
        ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
        const pngDataUrl = canvas.toDataURL('image/png');
        const b64 = pngDataUrl.split(',')[1] ?? '';
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve(bytes);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Draw the Layer 2 vector callout pins, leader lines, and pastel pill labels
 * on top of an already-drawn Layer 1 box on a PDFPage.
 */
export function drawVaultAssetPinsOnPdfPage(
  page: PDFPage,
  asset: PlacedVaultAsset,
  box: {x: number; bottomY: number; width: number; height: number},
  fontBold: PDFFont
): void {
  if (!asset.showLabels || !asset.labelMap?.length) return;
  const toX = (nx: number) => box.x + Math.max(0.02, Math.min(0.98, nx)) * box.width;
  const toY = (ny: number) => box.bottomY + (1 - Math.max(0.04, Math.min(0.96, ny))) * box.height;

  const lineCol = rgb(0.24, 0.30, 0.39);
  const textCol = rgb(0.08, 0.11, 0.16);
  const fs = Math.max(6.5, Math.min(9.5, box.width * 0.026));

  for (const pin of asset.labelMap) {
    const ax = toX(pin.x);
    const ay = toY(pin.y);
    const lx = toX(pin.lx);
    const ly = toY(pin.ly);
    page.drawLine({
      start: {x: ax, y: ay},
      end: {x: lx, y: ly},
      thickness: 0.9,
      color: lineCol,
    });
    page.drawCircle({
      x: ax,
      y: ay,
      size: 2.8,
      color: rgb(0.85, 0.19, 0.15),
      borderColor: rgb(1, 1, 1),
      borderWidth: 0.8,
    });
    const lbl = sanitizePdfText(pin.label).slice(0, 30);
    const tw = fontBold.widthOfTextAtSize(lbl, fs);
    const padX = 5;
    const pw = tw + padX * 2;
    const ph = fs + 6;
    const clampedX = Math.max(box.x + 2, Math.min(box.x + box.width - pw - 2, lx - pw / 2));
    const clampedY = Math.max(box.bottomY + 2, Math.min(box.bottomY + box.height - ph - 2, ly - ph / 2));
    const [pr, pg, pb] = hexToRgbTuple(pin.color || '#FEF08A');
    page.drawRectangle({
      x: clampedX,
      y: clampedY,
      width: pw,
      height: ph,
      color: rgb(pr, pg, pb),
      borderColor: rgb(0.55, 0.62, 0.72),
      borderWidth: 0.6,
    });
    page.drawText(lbl, {
      x: clampedX + padX,
      y: clampedY + (ph - fs) / 2 + 1,
      size: fs,
      font: fontBold,
      color: textCol,
    });
  }
}
