/**
 * Offline Infinite Canvas Note Engine (Run 5B — ₹0, pure TypeScript + @cantoo/pdf-lib).
 *
 * Manages pan/zoom whiteboard state with 8 item kinds:
 *   PDF snips, sticky notes, stylus drawings, images, tables, charts, code blocks, diagrams,
 *   plus smart connector arrows and both Region & Tiled-Page vector PDF export.
 */
import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import {createDefaultChart, drawVectorChartOnPdfPage} from './chartEngine';
import {createDefaultDiagram, drawVectorDiagramOnPdfPage} from './diagramEngine';
import {renderStemDiagramToSvg} from './stemDiagramEngine';
import {
  drawVaultAssetPinsOnPdfPage,
  rasterizeAssetArtToPngBytes,
} from './vaultPdfEngine';
import {createEmptyTable} from './tableFormulaEngine';
import {drawVectorTableOnPdfPage} from './tablePasteEngine';
import {getPaperThemeById} from './notebookPdfCreatorEngine';
import type {
  CanvasArrow,
  CanvasBackgroundStyle,
  CanvasBoardItem,
  CanvasInkStroke,
  CanvasItemKind,
  CanvasSmoothingLevel,
  CodeLanguage,
  InfiniteCanvasState,
  PlacedVaultAsset,
} from '../types/document';

export function createEmptyInfiniteCanvas(opts?: {
  background?: CanvasBackgroundStyle;
  paperTheme?: string;
  gridSpacing?: number;
  gridOpacity?: number;
}): InfiniteCanvasState {
  return {
    viewportX: 40,
    viewportY: 40,
    zoom: 1,
    items: [],
    arrows: [],
    strokes: [],
    background: opts?.background ?? 'dots',
    gridSpacing: opts?.gridSpacing ?? 24,
    gridOpacity: opts?.gridOpacity ?? 0.35,
    paperTheme: opts?.paperTheme ?? 'white',
    snapToGrid: false,
    palmRejection: false,
    smoothing: 'medium',
    showMinimap: false,
  };
}

export function snapValueToGrid(
  value: number,
  gridSpacing = 24,
  enabled = false
): number {
  if (!enabled) return Math.round(value);
  const step = Math.max(8, gridSpacing || 24);
  return Math.round(value / step) * step;
}

/**
 * Smooths raw freehand stylus points using moving-average passes and optional Chaikin corner-cutting.
 */
export function smoothStrokePoints(
  points: Array<{x: number; y: number}>,
  level: CanvasSmoothingLevel = 'medium'
): Array<{x: number; y: number}> {
  if (level === 'off' || points.length < 3) return points;
  const passes = level === 'high' ? 2 : 1;
  const weight = level === 'low' ? 0.25 : level === 'medium' ? 0.45 : 0.6;
  let current = points;

  for (let pass = 0; pass < passes; pass++) {
    const next: Array<{x: number; y: number}> = [current[0]];
    for (let i = 1; i < current.length - 1; i++) {
      const prev = current[i - 1];
      const pt = current[i];
      const nxt = current[i + 1];
      const avgX = (prev.x + nxt.x) * 0.5;
      const avgY = (prev.y + nxt.y) * 0.5;
      next.push({
        x: pt.x * (1 - weight) + avgX * weight,
        y: pt.y * (1 - weight) + avgY * weight,
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }

  if (level === 'high' && current.length >= 3 && current.length <= 220) {
    const chaikin: Array<{x: number; y: number}> = [current[0]];
    for (let i = 0; i < current.length - 1; i++) {
      const a = current[i];
      const b = current[i + 1];
      chaikin.push({x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25});
      chaikin.push({x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75});
    }
    chaikin.push(current[current.length - 1]);
    return chaikin;
  }

  return current;
}

export function makeCanvasId(prefix = 'ci'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createCanvasItem(
  kind: CanvasItemKind,
  opts?: {
    x?: number;
    y?: number;
    title?: string;
    text?: string;
    color?: string;
    pageNumber?: number;
    imageDataUrl?: string;
    codeLanguage?: CodeLanguage;
    codeFilename?: string;
    frameOrientation?: 'portrait' | 'landscape';
    frameOrder?: number;
    vaultAssetData?: PlacedVaultAsset;
  }
): CanvasBoardItem {
  const x = opts?.x ?? 80;
  const y = opts?.y ?? 80;

  switch (kind) {
    case 'sticky':
      return {
        id: makeCanvasId('sticky'),
        kind: 'sticky',
        x,
        y,
        w: 220,
        h: 150,
        title: opts?.title ?? 'Study Note',
        text: opts?.text ?? '',
        color: opts?.color ?? '#FEF08A',
        pageNumber: opts?.pageNumber,
      };
    case 'snip':
      return {
        id: makeCanvasId('snip'),
        kind: 'snip',
        x,
        y,
        w: 260,
        h: 180,
        title: opts?.title ?? `PDF Snip (p.${opts?.pageNumber ?? 1})`,
        text: opts?.text ?? '',
        pageNumber: opts?.pageNumber ?? 1,
        imageDataUrl: opts?.imageDataUrl ?? '',
      };
    case 'image':
      return {
        id: makeCanvasId('img'),
        kind: 'image',
        x,
        y,
        w: 260,
        h: 185,
        title: opts?.title ?? 'Picture',
        imageDataUrl: opts?.imageDataUrl ?? '',
      };
    case 'table':
      return {
        id: makeCanvasId('tbl'),
        kind: 'table',
        x,
        y,
        w: 320,
        h: 175,
        title: opts?.title ?? 'Table',
        tableData: createEmptyTable(3, 3, true),
      };
    case 'chart':
      return {
        id: makeCanvasId('cht'),
        kind: 'chart',
        x,
        y,
        w: 320,
        h: 210,
        title: opts?.title ?? 'Chart',
        chartData: createDefaultChart('column-clustered'),
      };
    case 'code':
      return {
        id: makeCanvasId('code'),
        kind: 'code',
        x,
        y,
        w: 320,
        h: 180,
        codeLanguage: opts?.codeLanguage ?? 'python',
        codeFilename: opts?.codeFilename ?? 'notes.py',
        text: opts?.text ?? 'def solve(x):\n    return x * 2',
      };
    case 'diagram':
      return {
        id: makeCanvasId('diag'),
        kind: 'diagram',
        x,
        y,
        w: 360,
        h: 230,
        title: opts?.title ?? 'Diagram',
        diagramData: createDefaultDiagram('flowchart'),
      };
    case 'vault-asset':
      return {
        id: makeCanvasId('va'),
        kind: 'vault-asset',
        x,
        y,
        w: 360,
        h: 280,
        title: opts?.title ?? opts?.vaultAssetData?.title ?? 'Study Diagram',
        vaultAssetData: opts?.vaultAssetData,
      };
    case 'frame': {
      const isLandscape = opts?.frameOrientation === 'landscape';
      return {
        id: makeCanvasId('frm'),
        kind: 'frame',
        x,
        y,
        w: isLandscape ? 594 : 420,
        h: isLandscape ? 420 : 594,
        title: opts?.title ?? `Frame ${opts?.frameOrder ?? 1}`,
        frameOrientation: isLandscape ? 'landscape' : 'portrait',
        frameOrder: opts?.frameOrder ?? 1,
        zIndex: -10,
      };
    }
    case 'text':
    default:
      return {
        id: makeCanvasId('txt'),
        kind: 'text',
        x,
        y,
        w: 240,
        h: 110,
        title: opts?.title ?? 'Heading / Note',
        text: opts?.text ?? '',
      };
  }
}

export function resolveCanvasArrowEndpoints(
  arrow: CanvasArrow,
  items: CanvasBoardItem[]
): {x1: number; y1: number; x2: number; y2: number} {
  const fromItem = arrow.fromItemId
    ? items.find((i) => i.id === arrow.fromItemId)
    : undefined;
  const toItem = arrow.toItemId
    ? items.find((i) => i.id === arrow.toItemId)
    : undefined;

  let x1 = arrow.x1;
  let y1 = arrow.y1;
  let x2 = arrow.x2;
  let y2 = arrow.y2;

  if (fromItem) {
    x1 = fromItem.x + fromItem.w / 2;
    y1 = fromItem.y + fromItem.h / 2;
  }
  if (toItem) {
    x2 = toItem.x + toItem.w / 2;
    y2 = toItem.y + toItem.h / 2;
  }

  // Project onto item border edges when connected to items
  if (fromItem && toItem) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const edgePt = (it: CanvasBoardItem, vx: number, vy: number) => {
      const cx = it.x + it.w / 2;
      const cy = it.y + it.h / 2;
      if (Math.abs(vx) < 0.001 && Math.abs(vy) < 0.001) return {x: cx, y: cy};
      const t = Math.min(
        Math.abs(vx) > 0.001 ? it.w / 2 / Math.abs(vx) : 1e9,
        Math.abs(vy) > 0.001 ? it.h / 2 / Math.abs(vy) : 1e9
      );
      return {x: cx + vx * t, y: cy + vy * t};
    };
    const p1 = edgePt(fromItem, dx, dy);
    const p2 = edgePt(toItem, -dx, -dy);
    return {x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y};
  }

  return {x1, y1, x2, y2};
}

export interface CanvasBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function computeInfiniteCanvasBounds(
  state: InfiniteCanvasState,
  padding = 40
): CanvasBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const item of state.items) {
    minX = Math.min(minX, item.x);
    minY = Math.min(minY, item.y);
    maxX = Math.max(maxX, item.x + item.w);
    maxY = Math.max(maxY, item.y + item.h);
  }
  for (const arrow of state.arrows) {
    const pts = resolveCanvasArrowEndpoints(arrow, state.items);
    minX = Math.min(minX, pts.x1, pts.x2);
    minY = Math.min(minY, pts.y1, pts.y2);
    maxX = Math.max(maxX, pts.x1, pts.x2);
    maxY = Math.max(maxY, pts.y1, pts.y2);
  }
  for (const st of state.strokes) {
    for (const pt of st.points) {
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
    }
  }

  if (!Number.isFinite(minX)) {
    return {minX: 0, minY: 0, maxX: 800, maxY: 600, width: 800, height: 600};
  }
  minX -= padding;
  minY -= padding;
  maxX += padding;
  maxY += padding;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(200, maxX - minX),
    height: Math.max(200, maxY - minY),
  };
}

function hexToRgb(hex: string): ReturnType<typeof rgb> {
  const clean = (hex || '#141B29').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return rgb(0.08, 0.11, 0.16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function cleanPdfStr(s: string): string {
  return String(s ?? '').replace(/[^\x20-\x7E]/g, ' ');
}

function decodeDataUrl(dataUrl: string): {bytes: Uint8Array; isPng: boolean} | null {
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
  if (!m) return null;
  const bin =
    typeof atob === 'function'
      ? atob(m[2])
      : Buffer.from(m[2], 'base64').toString('binary');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return {bytes, isPng: m[1].toLowerCase() === 'png'};
}

/**
 * Exports an Infinite Canvas note to a crisp PDF in one of three modes:
 *   - `'region'` mode: fits full content (or a user-defined crop rect) onto 1 clean page
 *   - `'tiled'` mode: tiles large canvases across A4 pages (`Tile R1·C1`, `Tile R1·C2`, …)
 *   - `'frames'` mode: exports each labeled Export Frame (`kind === 'frame'`) as its own A4 page
 */
export async function exportInfiniteCanvasToPdf(opts: {
  title: string;
  state: InfiniteCanvasState;
  mode: 'region' | 'tiled' | 'frames';
  region?: {x: number; y: number; w: number; h: number};
}): Promise<Uint8Array> {
  const {title, state, mode, region} = opts;
  const doc = await PDFDocument.create();
  doc.setTitle(title || 'Infinite Canvas Note');
  doc.setCreator('FolioForge Offline Studio');

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const pTheme = getPaperThemeById(state.paperTheme ?? 'white');
  const pageBgRgb = hexToRgb(pTheme.bgHex);
  const pageLabelRgb = pTheme.isDark ? rgb(0.75, 0.8, 0.88) : rgb(0.28, 0.34, 0.43);

  const frames = state.items
    .filter((i) => i.kind === 'frame')
    .sort((a, b) => {
      const ao = a.frameOrder ?? 9999;
      const bo = b.frameOrder ?? 9999;
      if (ao !== bo) return ao - bo;
      if (Math.abs(a.y - b.y) > 40) return a.y - b.y;
      return a.x - b.x;
    });

  const bounds = region
    ? {
        minX: region.x,
        minY: region.y,
        maxX: region.x + Math.max(120, region.w),
        maxY: region.y + Math.max(120, region.h),
        width: Math.max(120, region.w),
        height: Math.max(120, region.h),
      }
    : computeInfiniteCanvasBounds(state, 36);

  const tiles: Array<{
    worldX: number;
    worldY: number;
    worldW: number;
    worldH: number;
    pageW: number;
    pageH: number;
    margin: number;
    scale: number;
    label: string;
  }> = [];

  if (mode === 'frames' && frames.length > 0) {
    frames.forEach((frm, idx) => {
      const isLandscape = frm.frameOrientation === 'landscape' || frm.w > frm.h;
      const pageW = isLandscape ? 842 : 595;
      const pageH = isLandscape ? 595 : 842;
      const margin = 24;
      const usableW = pageW - margin * 2;
      const usableH = pageH - margin * 2 - 18;
      const scale = Math.min(usableW / Math.max(80, frm.w), usableH / Math.max(80, frm.h));
      tiles.push({
        worldX: frm.x,
        worldY: frm.y,
        worldW: frm.w,
        worldH: frm.h,
        pageW,
        pageH,
        margin,
        scale,
        label: `${title || 'Infinite Canvas'} · ${frm.title || `Frame ${idx + 1}`} (${idx + 1}/${frames.length})`,
      });
    });
  } else if (mode === 'region' || (mode === 'frames' && frames.length === 0)) {
    const pageW = 842;
    const pageH = 595;
    const margin = 32;
    const usableW = pageW - margin * 2;
    const usableH = pageH - margin * 2 - 22;
    const scale = Math.min(1.2, usableW / bounds.width, usableH / bounds.height);
    tiles.push({
      worldX: bounds.minX,
      worldY: bounds.minY,
      worldW: bounds.width,
      worldH: bounds.height,
      pageW,
      pageH,
      margin,
      scale,
      label: title || 'Infinite Canvas',
    });
  } else {
    // Tiled multi-page export at readable scale
    const pageW = 842;
    const pageH = 595;
    const margin = 32;
    const usableW = pageW - margin * 2;
    const usableH = pageH - margin * 2 - 22;
    const tileScale = 0.72;
    const tileWorldW = usableW / tileScale;
    const tileWorldH = usableH / tileScale;
    const cols = Math.max(1, Math.ceil(bounds.width / tileWorldW));
    const rows = Math.max(1, Math.ceil(bounds.height / tileWorldH));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        tiles.push({
          worldX: bounds.minX + c * tileWorldW,
          worldY: bounds.minY + r * tileWorldH,
          worldW: tileWorldW,
          worldH: tileWorldH,
          pageW,
          pageH,
          margin,
          scale: tileScale,
          label: `${title || 'Infinite Canvas'} · Tile R${r + 1} C${c + 1} (${rows}x${cols})`,
        });
      }
    }
  }

  for (const tile of tiles) {
    const {pageW, pageH, margin} = tile;
    const page = doc.addPage([pageW, pageH]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
      color: pageBgRgb,
    });
    page.drawText(cleanPdfStr(tile.label), {
      x: margin,
      y: pageH - 18,
      size: 9.5,
      font: fontBold,
      color: pageLabelRgb,
    });

    const mapX = (wx: number) => margin + (wx - tile.worldX) * tile.scale;
    const mapY = (wy: number) =>
      pageH - margin - 16 - (wy - tile.worldY) * tile.scale;

    const inTile = (x: number, y: number, w: number, h: number) =>
      x + w >= tile.worldX &&
      x <= tile.worldX + tile.worldW &&
      y + h >= tile.worldY &&
      y <= tile.worldY + tile.worldH;

    // 1. Render connector arrows
    for (const arrow of state.arrows) {
      const {x1, y1, x2, y2} = resolveCanvasArrowEndpoints(arrow, state.items);
      const minAx = Math.min(x1, x2);
      const minAy = Math.min(y1, y2);
      if (!inTile(minAx, minAy, Math.abs(x2 - x1) + 4, Math.abs(y2 - y1) + 4)) {
        continue;
      }
      const px1 = mapX(x1);
      const py1 = mapY(y1);
      const px2 = mapX(x2);
      const py2 = mapY(y2);
      const col = hexToRgb(arrow.color || '#D93025');
      page.drawLine({start: {x: px1, y: py1}, end: {x: px2, y: py2}, thickness: 1.5, color: col});
      const ang = Math.atan2(py2 - py1, px2 - px1);
      const hl = 7;
      page.drawLine({
        start: {x: px2, y: py2},
        end: {x: px2 - hl * Math.cos(ang - 0.45), y: py2 - hl * Math.sin(ang - 0.45)},
        thickness: 1.4,
        color: col,
      });
      page.drawLine({
        start: {x: px2, y: py2},
        end: {x: px2 - hl * Math.cos(ang + 0.45), y: py2 - hl * Math.sin(ang + 0.45)},
        thickness: 1.4,
        color: col,
      });
      if (arrow.label) {
        page.drawText(cleanPdfStr(arrow.label), {
          x: (px1 + px2) / 2 + 4,
          y: (py1 + py2) / 2 + 4,
          size: 8,
          font: fontBold,
          color: col,
        });
      }
    }

    // 2. Render canvas items (skip frame container chrome in PDF export)
    for (const item of state.items) {
      if (item.kind === 'frame') continue;
      if (!inTile(item.x, item.y, item.w, item.h)) continue;
      const px = mapX(item.x);
      const pyTop = mapY(item.y);
      const pw = item.w * tile.scale;
      const ph = item.h * tile.scale;
      const pyBottom = pyTop - ph;

      if (item.kind === 'chart' && item.chartData) {
        drawVectorChartOnPdfPage(
          page,
          item.chartData,
          {x: px, topY: pyTop, width: pw, height: ph},
          fontRegular,
          fontBold
        );
        continue;
      }

      if (item.kind === 'diagram' && item.diagramData) {
        if (item.diagramData.stemConfig) {
          const stemSvg = renderStemDiagramToSvg(
            item.diagramData.stemConfig,
            Math.max(480, Math.round(pw * 2.2)),
            Math.max(300, Math.round(ph * 2.2)),
            false,
            item.diagramData.style ?? 'clean'
          );
          const pngBytes = await rasterizeAssetArtToPngBytes(
            stemSvg,
            true,
            Math.max(480, Math.round(pw * 2.2)),
            Math.max(300, Math.round(ph * 2.2))
          );
          if (pngBytes) {
            try {
              const img = await doc.embedPng(pngBytes);
              page.drawImage(img, {
                x: px,
                y: pyBottom,
                width: pw,
                height: ph,
              });
              continue;
            } catch {
              // fall through to vector box fallback
            }
          }
        }
        drawVectorDiagramOnPdfPage(
          page,
          item.diagramData,
          {x: px, topY: pyTop, width: pw, height: ph},
          fontRegular,
          fontBold
        );
        continue;
      }

      if (item.kind === 'vault-asset' && item.vaultAssetData) {
        const va = item.vaultAssetData;
        const pad = 4;
        const boxW = Math.max(20, pw - pad * 2);
        const boxH = Math.max(20, ph - pad * 2);
        const pngBytes = await rasterizeAssetArtToPngBytes(
          va.artSrc,
          va.isInlineSvg,
          Math.max(480, Math.round(boxW * 2.2)),
          Math.max(360, Math.round(boxH * 2.2))
        );
        if (pngBytes) {
          try {
            const img = await doc.embedPng(pngBytes);
            page.drawImage(img, {
              x: px + pad,
              y: pyBottom + pad,
              width: boxW,
              height: boxH,
            });
          } catch {
            // ignore broken raster
          }
        }
        drawVaultAssetPinsOnPdfPage(
          page,
          va,
          {x: px + pad, bottomY: pyBottom + pad, width: boxW, height: boxH},
          fontBold
        );
        continue;
      }

      if (item.kind === 'table' && item.tableData) {
        drawVectorTableOnPdfPage({
          page,
          table: item.tableData,
          x: px,
          topY: pyTop,
          width: pw,
          fontRegular,
          fontBold,
          fontSize: Math.max(7, 9 * tile.scale),
          textColorHex: '#141B29',
          borderColorHex: '#CBD5E1',
          headerBgHex: '#EFF4FB',
          bodyBgHex: '#FFFFFF',
        });
        continue;
      }

      if ((item.kind === 'image' || item.kind === 'snip') && item.imageDataUrl) {
        page.drawRectangle({
          x: px,
          y: pyBottom,
          width: pw,
          height: ph,
          color: rgb(1, 1, 1),
          borderColor: rgb(0.82, 0.85, 0.9),
          borderWidth: 0.75,
        });
        const decoded = decodeDataUrl(item.imageDataUrl);
        if (decoded) {
          try {
            const img = decoded.isPng
              ? await doc.embedPng(decoded.bytes)
              : await doc.embedJpg(decoded.bytes);
            page.drawImage(img, {
              x: px + 3,
              y: pyBottom + 3,
              width: Math.max(10, pw - 6),
              height: Math.max(10, ph - 18),
            });
          } catch {
            // Skip invalid image
          }
        }
        if (item.title) {
          page.drawText(cleanPdfStr(item.title), {
            x: px + 6,
            y: pyTop - 12,
            size: 7.5,
            font: fontBold,
            color: rgb(0.28, 0.34, 0.43),
          });
        }
        continue;
      }

      if (item.kind === 'code') {
        page.drawRectangle({
          x: px,
          y: pyBottom,
          width: pw,
          height: ph,
          color: rgb(0.96, 0.97, 0.99),
          borderColor: rgb(0.78, 0.82, 0.88),
          borderWidth: 0.8,
        });
        page.drawRectangle({
          x: px,
          y: pyTop - 16,
          width: pw,
          height: 16,
          color: rgb(0.11, 0.15, 0.22),
        });
        page.drawText(
          cleanPdfStr(`${item.codeFilename || 'snippet'} (${item.codeLanguage || 'code'})`),
          {
            x: px + 6,
            y: pyTop - 11.5,
            size: 7.5,
            font: fontMono,
            color: rgb(0.93, 0.95, 0.98),
          }
        );
        const codeLines = (item.text || '').split('\n');
        let cy = pyTop - 27;
        for (const ln of codeLines) {
          if (cy < pyBottom + 4) break;
          page.drawText(cleanPdfStr(ln).slice(0, 56), {
            x: px + 6,
            y: cy,
            size: 7.5,
            font: fontMono,
            color: rgb(0.1, 0.14, 0.2),
          });
          cy -= 10;
        }
        continue;
      }

      // Sticky note / text card
      const fill = item.kind === 'sticky' ? hexToRgb(item.color || '#FEF08A') : rgb(1, 1, 1);
      page.drawRectangle({
        x: px,
        y: pyBottom,
        width: pw,
        height: ph,
        color: fill,
        borderColor: rgb(0.78, 0.82, 0.88),
        borderWidth: 0.8,
      });
      if (item.title) {
        page.drawText(cleanPdfStr(item.title).slice(0, 42), {
          x: px + 7,
          y: pyTop - 14,
          size: 8.5,
          font: fontBold,
          color: rgb(0.08, 0.11, 0.16),
        });
      }
      const bodyLines = (item.text || '').split('\n');
      let ty = pyTop - (item.title ? 26 : 14);
      for (const bl of bodyLines) {
        if (ty < pyBottom + 5) break;
        page.drawText(cleanPdfStr(bl).slice(0, 52), {
          x: px + 7,
          y: ty,
          size: 8,
          font: fontRegular,
          color: rgb(0.15, 0.2, 0.28),
        });
        ty -= 10.5;
      }
    }

    // 3. Render freehand stylus ink strokes
    for (const stroke of state.strokes) {
      if (stroke.points.length < 2) continue;
      const col = hexToRgb(stroke.color || '#141B29');
      const thick = Math.max(0.8, stroke.width * tile.scale);
      for (let i = 1; i < stroke.points.length; i++) {
        const p0 = stroke.points[i - 1];
        const p1 = stroke.points[i];
        if (!inTile(Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.abs(p1.x - p0.x) + 2, Math.abs(p1.y - p0.y) + 2)) {
          continue;
        }
        page.drawLine({
          start: {x: mapX(p0.x), y: mapY(p0.y)},
          end: {x: mapX(p1.x), y: mapY(p1.y)},
          thickness: thick,
          color: col,
        });
      }
    }
  }

  return doc.save();
}
