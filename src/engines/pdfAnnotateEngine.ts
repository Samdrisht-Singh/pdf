import {
  PDFArray,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
  PageSizes,
  StandardFonts,
  clip,
  degrees,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit';
import {resolveAppAssetUrl} from '../utils/assetUrl';
import type {
  FormFieldDescriptor,
  OriginalPageReflowShift,
  PdfAnnotation,
  StylusStroke,
} from '../types/document';
import {
  getCumulativeShiftAtY,
  getTotalPageExpansionNorm,
} from './pageReflowShiftEngine';
import {validatePdfBytes} from './pdfEngine';
import {
  drawMixedScriptTextLine,
  embedPdfFontSet,
  type EmbeddedPdfFontSet,
  isHandwritingFont,
  measureMixedScriptWidth,
} from './handwritingFontsEngine';
import {
  buildSolidStrokeSubpaths,
  scaleStrokeWidthForSurface,
  smoothCanvasPoints,
} from './stylusInkEngine';
import {drawVectorTableOnPdfPage} from './tablePasteEngine';
import {drawVectorChartOnPdfPage} from './chartEngine';
import {drawVectorDiagramOnPdfPage} from './diagramEngine';
import {
  hasVisualImageTransforms,
  normalizeImageFormat,
  renderFormattedImageDataUrl,
} from './imageFormatEngine';
import {buildPdfQuadPointsAndRect} from './textSelectionGeometry';

const DEVANAGARI_RE = /[\u0900-\u097F]/;

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  let r = 217;
  let g = 48;
  let b = 37;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16) || 0;
    g = parseInt(clean[1] + clean[1], 16) || 0;
    b = parseInt(clean[2] + clean[2], 16) || 0;
  } else if (clean.length === 6) {
    r = parseInt(clean.slice(0, 2), 16) || 0;
    g = parseInt(clean.slice(2, 4), 16) || 0;
    b = parseInt(clean.slice(4, 6), 16) || 0;
  }
  return [
    Math.round((r / 255) * 1000) / 1000,
    Math.round((g / 255) * 1000) / 1000,
    Math.round((b / 255) * 1000) / 1000,
  ];
}

function hexToRgb(hex: string) {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgb(r, g, b);
}

function pdfTextObject(str: string): PDFString | PDFHexString {
  // Use UTF-16BE PDFHexString when non-ASCII characters (e.g. Hindi) are present
  if (/[^\x20-\x7E\r\n\t]/.test(str)) {
    return PDFHexString.fromText(str);
  }
  return PDFString.of(str);
}

/**
 * Generates PDF path operators for a soft rounded quadrilateral from
 * corners [TL, TR, BR, BL] so notebook highlighter marks have gentle rounded ends.
 */
function buildPdfRoundedQuadOps(quad: number[], radiusPt = 2.2): string {
  const pts: [number, number][] = [
    [quad[0], quad[1]], // TL
    [quad[2], quad[3]], // TR
    [quad[6], quad[7]], // BR
    [quad[4], quad[5]], // BL
  ];
  const n = 4;
  const ops: string[] = [];

  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const len1 = Math.hypot(v1x, v1y) || 1;

    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(radiusPt, len1 * 0.3, len2 * 0.3);
    const sx = curr[0] + (v1x / len1) * r;
    const sy = curr[1] + (v1y / len1) * r;
    const ex = curr[0] + (v2x / len2) * r;
    const ey = curr[1] + (v2y / len2) * r;

    // Cubic Bezier control points approximating a smooth rounded corner
    const k = 0.55;
    const c1x = sx + (curr[0] - sx) * k;
    const c1y = sy + (curr[1] - sy) * k;
    const c2x = ex + (curr[0] - ex) * k;
    const c2y = ey + (curr[1] - ey) * k;

    if (i === 0) {
      ops.push(`${sx.toFixed(3)} ${sy.toFixed(3)} m`);
    } else {
      ops.push(`${sx.toFixed(3)} ${sy.toFixed(3)} l`);
    }
    ops.push(
      `${c1x.toFixed(3)} ${c1y.toFixed(3)} ${c2x.toFixed(3)} ${c2y.toFixed(3)} ${ex.toFixed(3)} ${ey.toFixed(3)} c`
    );
  }
  ops.push('h f');
  return ops.join('\n');
}

/**
 * Writes an ISO 32000-1 standard Text Markup annotation (/Highlight, /Underline,
 * or /StrikeOut) with /QuadPoints and an /AP /N Form XObject appearance stream.
 */
function addStandardTextMarkupAnnotation(
  doc: PDFDocument,
  page: PDFPage,
  ann: PdfAnnotation,
  quads: number[][]
): void {
  const {quadPoints, rect} = buildPdfQuadPointsAndRect(quads, 1);
  if (quadPoints.length === 0) return;

  const [r, g, b] = hexToRgbTuple(ann.color);
  const subtype =
    ann.tool === 'highlight'
      ? 'Highlight'
      : ann.tool === 'underline'
        ? 'Underline'
        : 'StrikeOut';

  const opacity = ann.tool === 'highlight' ? 0.55 : 0.95;

  // Build standard /AP /N appearance stream in PDF page user space (BBox === Rect)
  const streamLines: string[] = ['q', '/GS1 gs'];
  if (ann.tool === 'highlight') {
    streamLines.push(`${r} ${g} ${b} rg`);
    for (const q of quads) {
      if (q.length < 8) continue;
      streamLines.push(buildPdfRoundedQuadOps(q, 2.2));
    }
  } else {
    const lineWidth = Math.max(1.2, Math.min(4, ann.strokeWidth || 1.6));
    streamLines.push(`${r} ${g} ${b} RG`, `${lineWidth.toFixed(2)} w`, '1 J');
    for (const q of quads) {
      if (q.length < 8) continue;
      const [tlX, tlY, trX, trY, blX, blY, brX, brY] = q;
      if (ann.tool === 'underline') {
        // Draw slightly above bottom edge (12% up along reading vertical axis)
        const sx = blX + (tlX - blX) * 0.1;
        const sy = blY + (tlY - blY) * 0.1;
        const ex = brX + (trX - brX) * 0.1;
        const ey = brY + (trY - brY) * 0.1;
        streamLines.push(
          `${sx.toFixed(3)} ${sy.toFixed(3)} m ${ex.toFixed(3)} ${ey.toFixed(3)} l S`
        );
      } else {
        // StrikeOut across vertical midpoint of each line quad
        const sx = (tlX + blX) / 2;
        const sy = (tlY + blY) / 2;
        const ex = (trX + brX) / 2;
        const ey = (trY + brY) / 2;
        streamLines.push(
          `${sx.toFixed(3)} ${sy.toFixed(3)} m ${ex.toFixed(3)} ${ey.toFixed(3)} l S`
        );
      }
    }
  }
  streamLines.push('Q');

  const gsDict = doc.context.obj({
    Type: 'ExtGState',
    ...(ann.tool === 'highlight' ? {BM: 'Multiply'} : {}),
    ca: opacity,
    CA: opacity,
  });
  const gsRef = doc.context.register(gsDict);

  const apStream = doc.context.stream(streamLines.join('\n'), {
    Type: 'XObject',
    Subtype: 'Form',
    FormType: 1,
    BBox: rect,
    Matrix: [1, 0, 0, 1, 0, 0],
    Resources: {
      ExtGState: {
        GS1: gsRef,
      },
    },
  });
  const apStreamRef = doc.context.register(apStream);

  const contentsStr = (ann.comment ?? ann.text ?? '').trim();
  const annotDict = doc.context.obj({
    Type: 'Annot',
    Subtype: subtype,
    Rect: rect,
    QuadPoints: quadPoints,
    C: [r, g, b],
    CA: opacity,
    F: 4, // Print flag
    Subj: PDFString.of(subtype),
    T: PDFString.of('FolioForge'),
    AP: {
      N: apStreamRef,
    },
    ...(contentsStr ? {Contents: pdfTextObject(contentsStr)} : {}),
  });
  const annotRef = doc.context.register(annotDict);

  let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (!annots) {
    annots = doc.context.obj([]);
    page.node.set(PDFName.of('Annots'), annots);
  }
  annots.push(annotRef);
}

/**
 * Writes a StylusStroke (Pen, Pencil, or Multiply Highlighter) onto a PDFPage as a
 * standard ISO 32000-1 /Ink annotation with a crisp vector /AP /N Form XObject stream
 * (filled variable-width pressure ribbon for Pen, translucent graphite for Pencil,
 * and /BM /Multiply for Highlighter so underlying text stays razor-sharp).
 */
export function addStylusStrokeToPdfPage(
  doc: PDFDocument,
  page: PDFPage,
  stroke: StylusStroke
): void {
  if (!stroke.points || stroke.points.length === 0) return;
  const {width: pageW, height: pageH} = page.getSize();
  const [r, g, b] = hexToRgbTuple(stroke.color);

  // Project normalized 0..1 points into PDF bottom-left user space
  const pdfPts = stroke.points.map((pt) => ({
    x: Math.max(0, Math.min(pageW, pt.x * pageW)),
    y: Math.max(0, Math.min(pageH, pageH - pt.y * pageH)),
    p: pt.p,
  }));

  const smoothed = smoothCanvasPoints(pdfPts);
  const baseWidthPt = scaleStrokeWidthForSurface(stroke.width, pageW);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of smoothed) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const pad = Math.max(4, baseWidthPt * 1.2);
  const rect: [number, number, number, number] = [
    Math.max(0, minX - pad),
    Math.max(0, minY - pad),
    Math.min(pageW, maxX + pad),
    Math.min(pageH, maxY + pad),
  ];

  const opacity =
    stroke.tool === 'highlighter'
      ? Math.min(0.6, stroke.opacity || 0.46)
      : stroke.tool === 'pencil'
        ? Math.min(0.75, stroke.opacity || 0.65)
        : Math.min(1, stroke.opacity || 0.96);

  const streamLines: string[] = ['q', '/GS1 gs'];

  if (stroke.tool === 'pen') {
    const subpaths = buildSolidStrokeSubpaths(smoothed, baseWidthPt);
    if (subpaths.length > 0) {
      streamLines.push(`${r} ${g} ${b} rg`);
      for (const sp of subpaths) {
        if (sp.length < 3) continue;
        streamLines.push(`${sp[0].x.toFixed(2)} ${sp[0].y.toFixed(2)} m`);
        for (let i = 1; i < sp.length; i++) {
          streamLines.push(`${sp[i].x.toFixed(2)} ${sp[i].y.toFixed(2)} l`);
        }
        streamLines.push('h');
      }
      streamLines.push('f');
    }
  } else {
    // Highlighter (multiply blend, thick round cap) or Pencil (soft graphite stroke)
    const strokeW =
      stroke.tool === 'highlighter'
        ? Math.max(6, baseWidthPt)
        : Math.max(0.9, baseWidthPt * 0.92);
    streamLines.push(
      `${r} ${g} ${b} RG`,
      `${strokeW.toFixed(2)} w`,
      '1 J',
      '1 j'
    );
    if (smoothed.length === 1) {
      const pt = smoothed[0];
      streamLines.push(
        `${pt.x.toFixed(2)} ${pt.y.toFixed(2)} m ${(pt.x + 0.1).toFixed(2)} ${pt.y.toFixed(2)} l S`
      );
    } else {
      streamLines.push(`${smoothed[0].x.toFixed(2)} ${smoothed[0].y.toFixed(2)} m`);
      for (let i = 1; i < smoothed.length; i++) {
        streamLines.push(`${smoothed[i].x.toFixed(2)} ${smoothed[i].y.toFixed(2)} l`);
      }
      streamLines.push('S');
    }
  }
  streamLines.push('Q');

  const gsDict = doc.context.obj({
    Type: 'ExtGState',
    ...(stroke.tool === 'highlighter' ? {BM: 'Multiply'} : {}),
    ca: opacity,
    CA: opacity,
  });
  const gsRef = doc.context.register(gsDict);

  const apStream = doc.context.stream(streamLines.join('\n'), {
    Type: 'XObject',
    Subtype: 'Form',
    FormType: 1,
    BBox: rect,
    Matrix: [1, 0, 0, 1, 0, 0],
    Resources: {
      ExtGState: {
        GS1: gsRef,
      },
    },
  });
  const apStreamRef = doc.context.register(apStream);

  // Flat InkList array per ISO 32000-1 §12.5.6.13
  const inkCoords: number[] = [];
  for (const pt of smoothed) {
    inkCoords.push(Number(pt.x.toFixed(2)), Number(pt.y.toFixed(2)));
  }

  const annotDict = doc.context.obj({
    Type: 'Annot',
    Subtype: 'Ink',
    Rect: rect,
    InkList: [inkCoords],
    C: [r, g, b],
    CA: opacity,
    F: 4, // Print flag
    Subj: PDFString.of(`Stylus ${stroke.tool}`),
    T: PDFString.of('FolioForge'),
    BS: {
      W: Math.max(0.8, Number(baseWidthPt.toFixed(2))),
      S: 'S',
    },
    AP: {
      N: apStreamRef,
    },
  });
  const annotRef = doc.context.register(annotDict);

  let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (!annots) {
    annots = doc.context.obj([]);
    page.node.set(PDFName.of('Annots'), annots);
  }
  annots.push(annotRef);
}

async function tryEmbedDevanagariFont(
  doc: PDFDocument,
  devanagariFontBytes?: Uint8Array
): Promise<PDFFont | null> {
  try {
    let fontBytes = devanagariFontBytes;
    if (!fontBytes && typeof window !== 'undefined' && typeof fetch === 'function') {
      const resp = await fetch(
        resolveAppAssetUrl('fonts/noto-sans-devanagari-regular.woff')
      );
      if (resp.ok) {
        fontBytes = new Uint8Array(await resp.arrayBuffer());
      }
    }
    if (!fontBytes || fontBytes.byteLength === 0) return null;
    doc.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
    return await doc.embedFont(fontBytes, {subset: true});
  } catch {
    return null;
  }
}

function decodeDataUrl(dataUrl: string): {bytes: Uint8Array; isPng: boolean} {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data URL.');
  }
  const mime = match[1].toLowerCase();
  const b64 = match[2];
  let binary: string;
  if (typeof atob === 'function') {
    binary = atob(b64);
  } else {
    binary = Buffer.from(b64, 'base64').toString('binary');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return {bytes, isPng: mime.includes('png')};
}

async function rasterizeSvgDataUrlToPng(
  dataUrl: string,
  widthPt: number,
  heightPt: number
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('SVG rasterization requires a browser canvas.');
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to decode SVG sticker.'));
    img.src = dataUrl;
  });
  const scale = 3;
  const cw = Math.max(64, Math.min(2048, Math.round(Math.max(widthPt, img.naturalWidth || 160) * scale)));
  const ch = Math.max(64, Math.min(2048, Math.round(Math.max(heightPt, img.naturalHeight || 80) * scale)));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.clearRect(0, 0, cw, ch);
  ctx.drawImage(img, 0, 0, cw, ch);
  return canvas.toDataURL('image/png');
}

function wrapLines(text: string, maxChars: number): string[] {
  const paragraphs = text.split('\n');
  const out: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      if (!line) line = w;
      else if (line.length + 1 + w.length <= maxChars) line += ' ' + w;
      else {
        out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/**
 * Saves interactive annotations into the PDF:
 * - Highlight, Underline, Strikethrough -> ISO 32000-1 standard PDF /Annot dictionaries
 *   with /QuadPoints and /AP /N appearance streams (multiply blend for highlights).
 * - Cover & Retype (textEdit) -> opaque cover patch + replacement text (supports Bold & Devanagari).
 * - Shapes, ink, text boxes, notes, stamps, checkmarks, images & signatures -> vector/image streams.
 */
export function getAnnotationPaintOrder(ann: PdfAnnotation): number {
  if (ann.tool === 'image' || ann.tool === 'signature') {
    const mode = ann.imageFormat?.wrapMode ?? 'in-front';
    if (mode === 'behind') return 0;
    if (mode === 'in-front') return 3;
    return 2;
  }
  if (
    ann.tool === 'highlight' ||
    ann.tool === 'underline' ||
    ann.tool === 'strikethrough'
  ) {
    return 1;
  }
  return 2;
}

export async function bakeAnnotationsToPdf(
  bytes: Uint8Array,
  annotations: PdfAnnotation[],
  options?: {
    devanagariFontBytes?: Uint8Array;
    stylusStrokes?: StylusStroke[];
    pageReflowShifts?: Record<number, OriginalPageReflowShift[]>;
  }
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const pdfStylusStrokes = (options?.stylusStrokes ?? []).filter(
    (s) => s.surface === 'pdf' && s.points.length > 0
  );
  const pageReflowShifts = options?.pageReflowShifts;
  const hasActiveReflowShifts = Boolean(
    pageReflowShifts &&
      Object.values(pageReflowShifts).some(
        (list) => getTotalPageExpansionNorm(list) > 0.001
      )
  );
  if (
    annotations.length === 0 &&
    pdfStylusStrokes.length === 0 &&
    !hasActiveReflowShifts
  ) {
    return bytes;
  }

  const doc = await PDFDocument.load(bytes);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontOblique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const fontBoldOblique = await doc.embedFont(StandardFonts.HelveticaBoldOblique);

  const hasSerif = annotations.some((a) => a.fontFamily === 'serif');
  const hasMono = annotations.some((a) => a.fontFamily === 'mono');
  const fontSerif = hasSerif ? await doc.embedFont(StandardFonts.TimesRoman) : fontRegular;
  const fontSerifBold = hasSerif ? await doc.embedFont(StandardFonts.TimesRomanBold) : fontBold;
  const fontSerifItalic = hasSerif ? await doc.embedFont(StandardFonts.TimesRomanItalic) : fontOblique;
  const fontMono = hasMono ? await doc.embedFont(StandardFonts.Courier) : fontRegular;
  const fontMonoBold = hasMono ? await doc.embedFont(StandardFonts.CourierBold) : fontBold;

  const needsDevanagari = annotations.some((a) => {
    if (
      (a.tool === 'textEdit' || a.tool === 'text' || a.tool === 'note') &&
      (DEVANAGARI_RE.test(a.text ?? '') || a.fontFamily === 'devanagari')
    ) {
      return true;
    }
    if (a.tool === 'table' && a.tableData) {
      return a.tableData.rows.some((row) =>
        row.some((c) => DEVANAGARI_RE.test(c.text))
      );
    }
    return false;
  });
  const devanagariFont = needsDevanagari
    ? await tryEmbedDevanagariFont(doc, options?.devanagariFontBytes)
    : null;

  const fontCache = new Map<string, EmbeddedPdfFontSet>();
  const getAnnFontSet = async (
    family: string | undefined,
    bold: boolean,
    italic: boolean,
    sampleText: string
  ): Promise<EmbeddedPdfFontSet> => {
    const key = `${family || 'sans'}|${bold ? 1 : 0}|${italic ? 1 : 0}`;
    const existing = fontCache.get(key);
    if (existing) return existing;
    const fs = await embedPdfFontSet(doc, family, {bold, italic, sampleText});
    fontCache.set(key, fs);
    return fs;
  };

  const GURMUKHI_RE = /[\u0A00-\u0A7F]/;
  const usesCustomBundledFont = (ann: PdfAnnotation, textStr: string) =>
    isHandwritingFont(ann.fontFamily) ||
    isHandwritingFont(ann.stickyFontFamily) ||
    ann.fontFamily === 'devanagari' ||
    ann.fontFamily === 'gurmukhi' ||
    DEVANAGARI_RE.test(textStr) ||
    GURMUKHI_RE.test(textStr);

  const pickPdfFont = (ann: PdfAnnotation, textStr: string) => {
    if ((DEVANAGARI_RE.test(textStr) || ann.fontFamily === 'devanagari') && devanagariFont) {
      return devanagariFont;
    }
    if (ann.fontFamily === 'serif') {
      if (ann.isBold) return fontSerifBold;
      if (ann.isItalic) return fontSerifItalic;
      return fontSerif;
    }
    if (ann.fontFamily === 'mono') {
      return ann.isBold ? fontMonoBold : fontMono;
    }
    if (ann.isBold && ann.isItalic) return fontBoldOblique;
    if (ann.isBold) return fontBold;
    if (ann.isItalic) return fontOblique;
    return fontRegular;
  };

  const totalPages = doc.getPageCount();

  // Track original base heights per page before any push-down height expansion
  const pageBaseMeta = new Map<
    number,
    {origW: number; origH: number; newH: number; extraH: number; shifts: OriginalPageReflowShift[]}
  >();

  if (hasActiveReflowShifts && pageReflowShifts) {
    const srcDoc = await PDFDocument.load(bytes);
    for (let pNum = 1; pNum <= totalPages; pNum++) {
      const rawShifts = pageReflowShifts[pNum];
      const totalExtraNorm = getTotalPageExpansionNorm(rawShifts);
      if (!rawShifts || totalExtraNorm <= 0.001) continue;

      const sortedShifts = [...rawShifts].sort((a, b) => a.anchorY - b.anchorY);
      const srcPage = srcDoc.getPage(pNum - 1);
      const {width: origW, height: origH} = srcPage.getSize();
      const extraH = origH * totalExtraNorm;
      const newH = origH + extraH;

      const [embeddedOrig] = await doc.embedPages([srcPage]);
      doc.removePage(pNum - 1);
      const expandedPage = doc.insertPage(pNum - 1, [origW, newH]);

      // Base background fill
      expandedPage.drawRectangle({
        x: 0,
        y: 0,
        width: origW,
        height: newH,
        color: hexToRgb(sortedShifts[0]?.gapFillColor || '#FFFFFF'),
      });

      // Draw clipped upper/middle/lower bands of the original page shifted cleanly
      let prevAnchor = 0;
      let accShift = 0;
      for (const s of sortedShifts) {
        const bandTopOrig = prevAnchor;
        const bandBotOrig = Math.max(bandTopOrig, Math.min(1, s.anchorY));
        const bandH = (bandBotOrig - bandTopOrig) * origH;
        if (bandH > 0.5) {
          const clipBottomY = newH - (bandBotOrig + accShift) * origH;
          const translateY = extraH - accShift * origH;
          expandedPage.pushOperators(
            pushGraphicsState(),
            rectangle(0, clipBottomY, origW, bandH),
            clip(),
            endPath()
          );
          expandedPage.drawPage(embeddedOrig, {x: 0, y: translateY});
          expandedPage.pushOperators(popGraphicsState());
        }
        // Fill opened gap cleanly with sampled background color
        const gapH = s.deltaYNorm * origH;
        const gapBottomY = newH - (bandBotOrig + accShift + s.deltaYNorm) * origH;
        if (gapH > 0.5) {
          expandedPage.drawRectangle({
            x: 0,
            y: gapBottomY,
            width: origW,
            height: gapH + 1,
            color: hexToRgb(s.gapFillColor || '#FFFFFF'),
          });
        }
        accShift += s.deltaYNorm;
        prevAnchor = bandBotOrig;
      }

      // Draw final lower band below the last shift
      if (prevAnchor < 0.999) {
        const tailH = (1 - prevAnchor) * origH;
        const clipBottomY = newH - (1 + accShift) * origH;
        const translateY = extraH - accShift * origH;
        expandedPage.pushOperators(
          pushGraphicsState(),
          rectangle(0, Math.max(0, clipBottomY), origW, tailH + 1),
          clip(),
          endPath()
        );
        expandedPage.drawPage(embeddedOrig, {x: 0, y: translateY});
        expandedPage.pushOperators(popGraphicsState());
      }

      pageBaseMeta.set(pNum, {
        origW,
        origH,
        newH,
        extraH,
        shifts: sortedShifts,
      });
    }
  }

  const orderedAnnotations = annotations
    .map((ann, idx) => ({ann, idx}))
    .sort((a, b) => {
      const passDiff =
        getAnnotationPaintOrder(a.ann) - getAnnotationPaintOrder(b.ann);
      if (passDiff !== 0) return passDiff;
      const zDiff = (a.ann.zOrder ?? 0) - (b.ann.zOrder ?? 0);
      if (zDiff !== 0) return zDiff;
      return a.idx - b.idx;
    })
    .map((item) => item.ann);

  for (const ann of orderedAnnotations) {
    if (ann.pageNumber < 1 || ann.pageNumber > totalPages) continue;
    const page = doc.getPage(ann.pageNumber - 1);
    const {width: pageW, height: pageH} = page.getSize();
    const meta = pageBaseMeta.get(ann.pageNumber);
    const baseH = meta ? meta.origH : pageH;
    const shiftNorm = meta
      ? getCumulativeShiftAtY(meta.shifts, ann.y, ann.id)
      : 0;
    const color = hexToRgb(ann.color);

    const rectX = ann.x * pageW;
    const rectW = Math.max(2, ann.w * pageW);
    const rectH = Math.max(2, ann.h * baseH);
    // PDF origin is bottom-left; annotation y is normalized top-left in base-page units
    const rectY = pageH - (ann.y + shiftNorm + ann.h) * baseH;

    // Resolve line-by-line PDF user-space quads for text-markup / textEdit tools
    const resolvePdfQuads = (): number[][] => {
      if (ann.pdfQuads && ann.pdfQuads.length > 0) {
        const rawQuads = ann.pdfQuads.filter((q) => q.length >= 8);
        if (!meta) return rawQuads;
        return rawQuads.map((q) => {
          const avgPdfY = (q[1] + q[3] + q[5] + q[7]) / 4;
          const origTopNorm = Math.max(0, Math.min(1, 1 - avgPdfY / meta.origH));
          const qShift = getCumulativeShiftAtY(meta.shifts, origTopNorm, ann.id);
          const dy = meta.extraH - qShift * meta.origH;
          return [
            q[0],
            q[1] + dy,
            q[2],
            q[3] + dy,
            q[4],
            q[5] + dy,
            q[6],
            q[7] + dy,
          ];
        });
      }
      if (ann.rects && ann.rects.length > 0) {
        return ann.rects.map((r) => {
          const rx = r.x * pageW;
          const rw = Math.max(2, r.w * pageW);
          const rh = Math.max(2, r.h * baseH);
          const rShift = meta
            ? getCumulativeShiftAtY(meta.shifts, r.y, ann.id)
            : 0;
          const ry = pageH - (r.y + rShift + r.h) * baseH;
          return [rx, ry + rh, rx + rw, ry + rh, rx, ry, rx + rw, ry];
        });
      }
      return [
        [
          rectX,
          rectY + rectH,
          rectX + rectW,
          rectY + rectH,
          rectX,
          rectY,
          rectX + rectW,
          rectY,
        ],
      ];
    };

    switch (ann.tool) {
      case 'highlight':
      case 'underline':
      case 'strikethrough': {
        const quads = resolvePdfQuads();
        addStandardTextMarkupAnnotation(doc, page, ann, quads);
        break;
      }

      case 'textEdit': {
        const quads = resolvePdfQuads();
        const coverColor = hexToRgb(ann.coverBgColor ?? '#FFFFFF');
        // 1. Cover the ENTIRE original paragraph union bounding box with a solid background-matched mask
        //    (top +2.5pt, bottom +3.5pt bleed ensures ascenders/descenders never peek or half-slice)
        if (quads.length > 0) {
          let unionMinX = Infinity;
          let unionMaxX = -Infinity;
          let unionMinY = Infinity;
          let unionMaxY = -Infinity;
          for (const q of quads) {
            const xs = [q[0], q[2], q[4], q[6]];
            const ys = [q[1], q[3], q[5], q[7]];
            unionMinX = Math.min(unionMinX, ...xs);
            unionMaxX = Math.max(unionMaxX, ...xs);
            unionMinY = Math.min(unionMinY, ...ys);
            unionMaxY = Math.max(unionMaxY, ...ys);
          }
          page.drawRectangle({
            x: unionMinX - 2,
            y: unionMinY - 3.5,
            width: Math.max(4, unionMaxX - unionMinX + 4),
            height: Math.max(4, unionMaxY - unionMinY + 6),
            color: coverColor,
          });
        }

        // 2. Draw replacement text on top (skipped when block is marked deleted or empty)
        const replacement = ann.deleted ? '' : (ann.text ?? '').trim();
        if (replacement && quads.length > 0) {
          const first = quads[0];
          const [tlX, tlY, trX, trY, blX, blY] = first;
          const edgeDx = trX - tlX;
          const edgeDy = trY - tlY;
          const firstQuadWidth = Math.max(24, Math.hypot(edgeDx, edgeDy));
          const quadHeight = Math.max(8, Math.hypot(tlX - blX, tlY - blY));
          // Use the full paragraph/box width (max across all quads and ann.w) so lines don't wrap prematurely
          const allQuadXs = quads.flatMap((q) => [q[0], q[2], q[4], q[6]]);
          const unionQuadW = Math.max(...allQuadXs) - Math.min(...allQuadXs);
          const blockWidth = Math.max(firstQuadWidth, unionQuadW, rectW);
          const baseAngleDeg = (Math.atan2(edgeDy, edgeDx) * 180) / Math.PI;
          const angleDeg =
            typeof ann.rotation === 'number' && Math.abs(ann.rotation) > 0.2
              ? ann.rotation
              : baseAngleDeg;

          const size = Math.max(
            6,
            Math.min(48, ann.fontSize ?? Math.round(quadHeight * 0.82))
          );
          const useBundled = usesCustomBundledFont(ann, replacement);
          const fontSet = useBundled
            ? await getAnnFontSet(
                ann.fontFamily,
                Boolean(ann.isBold),
                Boolean(ann.isItalic),
                replacement
              )
            : null;
          const hasDev = DEVANAGARI_RE.test(replacement);
          const chosenFont = pickPdfFont(ann, replacement);
          const safeText = fontSet
            ? replacement
            : hasDev && !devanagariFont
              ? replacement.replace(/[^\x20-\x7E\n]/g, '?')
              : replacement;

          const lhMult = Math.max(1.0, Math.min(2.2, ann.lineHeight ?? 1.28));
          const lines = wrapLines(
            safeText,
            Math.max(8, Math.floor(blockWidth / (size * 0.52)))
          );
          const downLen = Math.hypot(blX - tlX, blY - tlY) || 1;
          const downUx = (blX - tlX) / downLen;
          const downUy = (blY - tlY) / downLen;
          const rightLen = Math.hypot(edgeDx, edgeDy) || 1;
          const rightUx = edgeDx / rightLen;
          const rightUy = edgeDy / rightLen;

          const originX = Math.abs(angleDeg) < 0.5 ? Math.min(tlX, rectX) : tlX;
          const originY = tlY;

          // Draw a solid cover backdrop behind the entire wrapped replacement block
          if (Math.abs(angleDeg) < 0.5) {
            const totalTextH = Math.max(rectH, lines.length * size * lhMult + 2);
            page.drawRectangle({
              x: originX - 1.2,
              y: originY - totalTextH - 1.2,
              width: blockWidth + 2.4,
              height: totalTextH + 2.4,
              color: coverColor,
            });
          }

          const hasHl =
            ann.highlightBgColor && ann.highlightBgColor !== 'transparent';
          const hlRgb = hasHl ? hexToRgb(ann.highlightBgColor!) : null;
          const cTuple: [number, number, number] = hexToRgbTuple(ann.color || '#141B29');

          lines.forEach((line, idx) => {
            const offsetDown = size * 0.86 + idx * size * lhMult;
            let textW = line.length * size * 0.5;
            try {
              textW = fontSet
                ? measureMixedScriptWidth(fontSet, line, size)
                : chosenFont.widthOfTextAtSize(line, size);
            } catch {
              // fallback estimate
            }
            let alignShift = 0;
            if (ann.textAlign === 'center') {
              alignShift = Math.max(0, (blockWidth - textW) / 2);
            } else if (ann.textAlign === 'right') {
              alignShift = Math.max(0, blockWidth - textW);
            }

            const drawX = originX + downUx * offsetDown + rightUx * alignShift;
            const drawY = originY + downUy * offsetDown + rightUy * alignShift;

            if (hlRgb) {
              page.drawRectangle({
                x: drawX - 1,
                y: drawY - size * 0.2,
                width: Math.max(4, textW + 2),
                height: size * 1.12,
                color: hlRgb,
                opacity: 0.55,
              });
            }

            if (fontSet && Math.abs(angleDeg) <= 0.5) {
              drawMixedScriptTextLine(page, fontSet, line, {
                x: drawX,
                y: drawY,
                size,
                colorRgb: cTuple,
              });
            } else {
              page.drawText(line, {
                x: drawX,
                y: drawY,
                size,
                font: chosenFont,
                color,
                rotate: Math.abs(angleDeg) > 0.5 ? degrees(angleDeg) : undefined,
              });
            }

            if (ann.isUnderline) {
              page.drawLine({
                start: {x: drawX, y: drawY - Math.max(1.2, size * 0.12)},
                end: {
                  x: drawX + rightUx * textW,
                  y: drawY + rightUy * textW - Math.max(1.2, size * 0.12),
                },
                thickness: Math.max(0.7, size * 0.07),
                color,
              });
            }
          });
        }
        break;
      }

      case 'area': {
        page.drawRectangle({
          x: rectX,
          y: rectY,
          width: rectW,
          height: rectH,
          color,
          opacity: 0.22,
          borderColor: color,
          borderWidth: 1,
        });
        break;
      }

      case 'line': {
        const x1 = ann.x * pageW;
        const y1 = pageH - ann.y * pageH;
        const x2 = (ann.x2 ?? ann.x + ann.w) * pageW;
        const y2 = pageH - (ann.y2 ?? ann.y + ann.h) * pageH;
        page.drawLine({
          start: {x: x1, y: y1},
          end: {x: x2, y: y2},
          thickness: Math.max(1, ann.strokeWidth),
          color,
        });
        break;
      }

      case 'rect': {
        page.drawRectangle({
          x: rectX,
          y: rectY,
          width: rectW,
          height: rectH,
          borderColor: color,
          borderWidth: Math.max(1, ann.strokeWidth),
        });
        break;
      }

      case 'oval': {
        page.drawEllipse({
          x: rectX + rectW / 2,
          y: rectY + rectH / 2,
          xScale: rectW / 2,
          yScale: rectH / 2,
          borderColor: color,
          borderWidth: Math.max(1, ann.strokeWidth),
        });
        break;
      }

      case 'ink': {
        const pts = ann.points ?? [];
        for (let i = 1; i < pts.length; i++) {
          page.drawLine({
            start: {
              x: pts[i - 1].x * pageW,
              y: pageH - pts[i - 1].y * pageH,
            },
            end: {
              x: pts[i].x * pageW,
              y: pageH - pts[i].y * pageH,
            },
            thickness: Math.max(1, ann.strokeWidth),
            color,
          });
        }
        break;
      }

      case 'text': {
        const text = (ann.text ?? '').trim();
        if (!text) break;
        const size = Math.max(6, Math.min(64, ann.fontSize ?? 13));
        const useBundled = usesCustomBundledFont(ann, text);
        const fontSet = useBundled
          ? await getAnnFontSet(
              ann.fontFamily,
              Boolean(ann.isBold),
              Boolean(ann.isItalic),
              text
            )
          : null;
        const hasDev = DEVANAGARI_RE.test(text);
        const chosenFont = pickPdfFont(ann, text);
        const safeText = fontSet
          ? text
          : hasDev && !devanagariFont
            ? text.replace(/[^\x20-\x7E\n]/g, '?')
            : text;
        const lhMult = Math.max(1.0, Math.min(2.2, ann.lineHeight ?? 1.28));
        const boxWidth = Math.max(40, rectW || 180);
        const lines = wrapLines(
          safeText,
          Math.max(10, Math.floor(boxWidth / (size * 0.54)))
        );
        const rotDeg = typeof ann.rotation === 'number' ? -ann.rotation : 0;
        const hasHl =
          ann.highlightBgColor && ann.highlightBgColor !== 'transparent';
        const hlRgb = hasHl ? hexToRgb(ann.highlightBgColor!) : null;
        const tTuple: [number, number, number] = hexToRgbTuple(ann.color || '#141B29');

        let curY = pageH - ann.y * pageH - size;
        for (const line of lines) {
          let lineW = line.length * size * 0.5;
          try {
            lineW = fontSet
              ? measureMixedScriptWidth(fontSet, line, size)
              : chosenFont.widthOfTextAtSize(line, size);
          } catch {
            // fallback
          }
          let alignShift = 0;
          if (ann.textAlign === 'center') {
            alignShift = Math.max(0, (boxWidth - lineW) / 2);
          } else if (ann.textAlign === 'right') {
            alignShift = Math.max(0, boxWidth - lineW);
          }
          const drawX = rectX + alignShift;

          if (hlRgb) {
            page.drawRectangle({
              x: drawX - 1,
              y: curY - size * 0.2,
              width: Math.max(4, lineW + 2),
              height: size * 1.12,
              color: hlRgb,
              opacity: 0.55,
            });
          }

          if (fontSet && Math.abs(rotDeg) <= 0.5) {
            drawMixedScriptTextLine(page, fontSet, line, {
              x: drawX,
              y: curY,
              size,
              colorRgb: tTuple,
            });
          } else {
            page.drawText(line, {
              x: drawX,
              y: curY,
              size,
              font: chosenFont,
              color,
              rotate: Math.abs(rotDeg) > 0.5 ? degrees(rotDeg) : undefined,
            });
          }

          if (ann.isUnderline) {
            page.drawLine({
              start: {x: drawX, y: curY - Math.max(1.2, size * 0.12)},
              end: {x: drawX + lineW, y: curY - Math.max(1.2, size * 0.12)},
              thickness: Math.max(0.7, size * 0.07),
              color,
            });
          }

          if (ann.isStrikethrough) {
            page.drawLine({
              start: {x: drawX, y: curY + size * 0.3},
              end: {x: drawX + lineW, y: curY + size * 0.3},
              thickness: Math.max(0.7, size * 0.07),
              color,
            });
          }

          curY -= size * lhMult;
        }
        break;
      }

      case 'note': {
        const noteText = (ann.text ?? 'Note').trim() || 'Note';
        const stickySizePx = Math.max(
          8,
          Math.min(
            72,
            ann.stickyFontSizePx ??
              (ann.stickyFontSize === 'sm' ? 11 : ann.stickyFontSize === 'lg' ? 17 : 13)
          )
        );
        const stickySizePt = Number((stickySizePx * 0.75).toFixed(2));
        const stickyLh = Math.max(1.1, Math.min(2.0, ann.stickyLineHeight ?? 1.38));
        const lineStepPt = stickySizePt * stickyLh;
        const boxW = Math.max(
          130,
          Math.min(pageW - rectX - 12, ann.w > 0.06 ? rectW : 210)
        );
        const innerW = Math.max(60, boxW - 16);
        const stickyFontFamily = ann.stickyFontFamily ?? 'sans';
        const noteFontSet = await getAnnFontSet(
          stickyFontFamily,
          Boolean(ann.stickyBold),
          Boolean(ann.stickyItalic),
          noteText
        );
        const approxCharW = Math.max(3.5, stickySizePt * 0.54);
        const lines = wrapLines(noteText, Math.max(6, Math.floor(innerW / approxCharW)));
        const minBoxH = 26 + Math.max(1, lines.length) * lineStepPt;
        const boxH = Math.max(
          ann.h > 0.06 ? rectH : 64,
          Math.min(pageH - 24, minBoxH)
        );
        const topY = pageH - ann.y * pageH;
        const bottomY = Math.max(12, topY - boxH);

        const paperRgb = hexToRgb(ann.color || '#fef08a');
        const noteInkHex = ann.textColor || '#231f20';
        const noteInkTuple: [number, number, number] = hexToRgbTuple(noteInkHex);

        const variant = ann.stickyVariant ?? 'note';
        const side = ann.edgeSide ?? 'right';
        const isCollapsedTab = Boolean(ann.collapsed) && (variant === 'index-tab' || variant === 'arrow-flag');
        if (isCollapsedTab && variant === 'index-tab') {
          const tabW = Math.min(130, Math.max(58, (ann.title || 'Tab').length * 5.6 + 18));
          const tabH = 20;
          const tabX = side === 'left' ? 0 : Math.max(0, pageW - tabW);
          const tabY = Math.max(6, Math.min(pageH - tabH - 6, topY - tabH));
          page.drawRectangle({
            x: tabX,
            y: tabY,
            width: tabW,
            height: tabH,
            color: paperRgb,
            borderColor: rgb(0.45, 0.36, 0.16),
            borderWidth: 0.9,
          });
          page.drawText((ann.title || 'Tab').slice(0, 20).replace(/[^\x20-\x7E]/g, ' '), {
            x: tabX + 8,
            y: tabY + 6.5,
            size: 8.2,
            font: fontBold,
            color: rgb(noteInkTuple[0], noteInkTuple[1], noteInkTuple[2]),
          });
          break;
        }
        if (isCollapsedTab && variant === 'arrow-flag') {
          const flagW = Math.min(156, Math.max(66, (ann.title || 'Flag').length * 5.8 + 26));
          const flagH = 20;
          const flagX = Math.max(4, Math.min(pageW - flagW - 4, rectX));
          const flagY = Math.max(6, Math.min(pageH - flagH - 6, topY - flagH));
          page.drawRectangle({
            x: flagX,
            y: flagY,
            width: flagW,
            height: flagH,
            color: paperRgb,
            borderColor: rgb(0.45, 0.36, 0.16),
            borderWidth: 0.9,
          });
          // Accent pointer bar on target side
          page.drawRectangle({
            x: side === 'right' ? flagX + flagW - 5 : flagX,
            y: flagY,
            width: 5,
            height: flagH,
            color: rgb(0.85, 0.19, 0.15),
          });
          page.drawText((ann.title || 'Flag').slice(0, 24).replace(/[^\x20-\x7E]/g, ' '), {
            x: flagX + (side === 'right' ? 8 : 11),
            y: flagY + 6.5,
            size: 8.2,
            font: fontBold,
            color: rgb(noteInkTuple[0], noteInkTuple[1], noteInkTuple[2]),
          });
          break;
        }

        const drawX =
          variant === 'index-tab'
            ? side === 'left'
              ? 0
              : Math.max(0, pageW - boxW)
            : rectX;
        page.drawRectangle({
          x: drawX,
          y: bottomY,
          width: boxW,
          height: boxH,
          color: paperRgb,
          borderColor: rgb(0.55, 0.45, 0.16),
          borderWidth: 0.9,
        });
        if (variant === 'arrow-flag') {
          page.drawRectangle({
            x: side === 'right' ? drawX + boxW - 4 : drawX,
            y: bottomY,
            width: 4,
            height: boxH,
            color: rgb(0.85, 0.19, 0.15),
          });
        }
        const headerLabel = (ann.title || (variant === 'arrow-flag' ? 'FLAG' : variant === 'index-tab' ? 'TAB' : 'NOTE')).slice(0, 34);
        page.drawText(headerLabel.replace(/[^\x20-\x7E]/g, ' '), {
          x: drawX + 8,
          y: bottomY + boxH - 13,
          size: 7.8,
          font: fontBold,
          color: rgb(0.45, 0.32, 0.06),
        });
        const align = ann.stickyTextAlign ?? 'left';
        let curLineY = bottomY + boxH - 18 - stickySizePt;
        for (let idx = 0; idx < lines.length; idx++) {
          if (curLineY < bottomY + 5) break;
          const line = lines[idx];
          const lw = measureMixedScriptWidth(noteFontSet, line, stickySizePt);
          const xOffset =
            align === 'center'
              ? Math.max(0, (innerW - lw) / 2)
              : align === 'right'
                ? Math.max(0, innerW - lw)
                : 0;
          drawMixedScriptTextLine(page, noteFontSet, line, {
            x: drawX + 8 + xOffset,
            y: curLineY,
            size: stickySizePt,
            colorRgb: noteInkTuple,
          });
          curLineY -= lineStepPt;
        }
        break;
      }

      case 'stamp': {
        const rawLabel = ann.customStampText ?? ann.stampKind ?? 'APPROVED';
        const hasCheck = /✓|✔/.test(rawLabel);
        const label =
          rawLabel
            .replace(/✓|✔/g, '')
            .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
            .trim() || 'STAMP';
        const textW = fontBold.widthOfTextAtSize(label, 12);
        const stampW = Math.max(108, rectW, textW + (hasCheck ? 32 : 22));
        const stampH = Math.max(30, rectH);
        const yBottom = pageH - ann.y * pageH - stampH;
        page.drawRectangle({
          x: rectX,
          y: yBottom,
          width: stampW,
          height: stampH,
          borderColor: color,
          borderWidth: 2,
          color,
          opacity: 0.08,
        });
        if (ann.customStampBorder === 'double') {
          page.drawRectangle({
            x: rectX + 3,
            y: yBottom + 3,
            width: stampW - 6,
            height: stampH - 6,
            borderColor: color,
            borderWidth: 0.85,
          });
        }
        const textX = rectX + (stampW - textW - (hasCheck ? 14 : 0)) / 2;
        page.drawText(label, {
          x: textX,
          y: yBottom + (stampH - 12) / 2 + 2,
          size: 12,
          font: fontBold,
          color,
        });
        if (hasCheck) {
          const cx = textX + textW + 5;
          const cy = yBottom + stampH / 2;
          page.drawLine({
            start: {x: cx, y: cy},
            end: {x: cx + 3.5, y: cy - 4},
            thickness: 2,
            color,
          });
          page.drawLine({
            start: {x: cx + 3.5, y: cy - 4},
            end: {x: cx + 10.5, y: cy + 5},
            thickness: 2,
            color,
          });
        }
        break;
      }

      case 'check': {
        const s = Math.max(14, Math.min(rectW, rectH, 24));
        const cx = rectX;
        const cy = pageH - ann.y * pageH - s;
        page.drawLine({
          start: {x: cx + s * 0.15, y: cy + s * 0.45},
          end: {x: cx + s * 0.42, y: cy + s * 0.18},
          thickness: 2.2,
          color,
        });
        page.drawLine({
          start: {x: cx + s * 0.42, y: cy + s * 0.18},
          end: {x: cx + s * 0.88, y: cy + s * 0.82},
          thickness: 2.2,
          color,
        });
        break;
      }

      case 'cross': {
        const s = Math.max(14, Math.min(rectW, rectH, 24));
        const cx = rectX;
        const cy = pageH - ann.y * pageH - s;
        page.drawLine({
          start: {x: cx + s * 0.2, y: cy + s * 0.2},
          end: {x: cx + s * 0.8, y: cy + s * 0.8},
          thickness: 2.2,
          color,
        });
        page.drawLine({
          start: {x: cx + s * 0.8, y: cy + s * 0.2},
          end: {x: cx + s * 0.2, y: cy + s * 0.8},
          thickness: 2.2,
          color,
        });
        break;
      }

      case 'dot': {
        const r = Math.max(4, Math.min(rectW, rectH, 14) / 2);
        const cx = rectX + r;
        const cy = pageH - ann.y * pageH - r;
        page.drawCircle({
          x: cx,
          y: cy,
          size: r,
          color,
        });
        break;
      }

      case 'image':
      case 'signature': {
        if (!ann.imageDataUrl) break;
        const imgFmt = ann.imageFormat ? normalizeImageFormat(ann.imageFormat) : null;
        const isSvgSource = ann.imageDataUrl.trim().toLowerCase().startsWith('data:image/svg+xml');
        let finalUrl = ann.imageDataUrl;
        if (isSvgSource) {
          finalUrl = await rasterizeSvgDataUrlToPng(ann.imageDataUrl, rectW, rectH);
        } else if (imgFmt && hasVisualImageTransforms(imgFmt)) {
          finalUrl = await renderFormattedImageDataUrl(ann.imageDataUrl, imgFmt, 'image/png');
        }
        try {
          const decoded = decodeDataUrl(finalUrl);
          const img = decoded.isPng
            ? await doc.embedPng(decoded.bytes)
            : await doc.embedJpg(decoded.bytes);
          const resolvedRot = imgFmt?.rotation ?? ann.rotation ?? 0;
          const rot = resolvedRot ? -resolvedRot : 0;
          const resolvedOpacity = imgFmt
            ? imgFmt.wrapMode === 'behind'
              ? Math.max(0.1, Math.min(0.45, imgFmt.opacity))
              : Math.max(0.1, Math.min(1, imgFmt.opacity))
            : 1;
          // Never paint an opaque white box under stickers, washi tape, or SVG/transparent diagrams.
          if (
            imgFmt &&
            imgFmt.wrapMode === 'in-front' &&
            !ann.isSticker &&
            !isSvgSource
          ) {
            page.drawRectangle({
              x: rectX,
              y: rectY,
              width: rectW,
              height: rectH,
              color: rgb(1, 1, 1),
              opacity: Math.min(1, resolvedOpacity),
              rotate: Math.abs(rot) > 0.5 ? degrees(rot) : undefined,
            });
          }
          page.drawImage(img, {
            x: rectX,
            y: rectY,
            width: rectW,
            height: rectH,
            opacity: resolvedOpacity,
            rotate: Math.abs(rot) > 0.5 ? degrees(rot) : undefined,
          });
          if (imgFmt && (imgFmt.borderWidth > 0 || imgFmt.framePreset === 'clean-border' || imgFmt.framePreset === 'polaroid')) {
            const bCol = hexToRgb(imgFmt.borderColor || '#CBD5E1');
            page.drawRectangle({
              x: rectX,
              y: rectY,
              width: rectW,
              height: rectH,
              borderColor: bCol,
              borderWidth: Math.max(1, imgFmt.borderWidth || 1.5),
            });
          }
          if (imgFmt?.caption?.trim()) {
            const cap = imgFmt.caption.trim().replace(/[^\x20-\x7E]/g, ' ');
            const cw = fontRegular.widthOfTextAtSize(cap, 8.5);
            page.drawText(cap, {
              x: rectX + Math.max(0, (rectW - cw) / 2),
              y: Math.max(8, rectY - 12),
              size: 8.5,
              font: fontRegular,
              color: rgb(0.32, 0.37, 0.45),
            });
          }
        } catch {
          // Skip unsupported image payload cleanly
        }
        break;
      }

      case 'table': {
        if (!ann.tableData) break;
        const tableTopY = pageH - (ann.y + shiftNorm) * baseH;
        const tableWidth = Math.max(120, Math.min(pageW - rectX - 12, rectW));
        drawVectorTableOnPdfPage({
          page,
          table: ann.tableData,
          x: rectX,
          topY: tableTopY,
          width: tableWidth,
          fontRegular,
          fontBold,
          unicodeFont: devanagariFont,
          fontSize: Math.max(8, Math.min(13, ann.fontSize ?? 9.5)),
          textColorHex: ann.color || '#141B29',
          borderColorHex: ann.tableData.borderColor || '#CBD5E1',
          headerBgHex: ann.tableData.headerBgColor || '#EFF4FB',
          bodyBgHex: ann.coverBgColor || '#FFFFFF',
        });
        break;
      }

      case 'chart': {
        if (!ann.chartData) break;
        const chartTopY = pageH - (ann.y + shiftNorm) * baseH;
        const chartW = Math.max(140, Math.min(pageW - rectX - 12, rectW || 280));
        const chartH = Math.max(100, Math.min(chartTopY - 12, rectH || 175));
        drawVectorChartOnPdfPage(
          page,
          ann.chartData,
          {x: rectX, topY: chartTopY, width: chartW, height: chartH},
          fontRegular,
          fontBold
        );
        break;
      }

      case 'diagram': {
        if (!ann.diagramData) break;
        const diagTopY = pageH - (ann.y + shiftNorm) * baseH;
        const diagW = Math.max(24, Math.min(pageW - rectX - 12, rectW || 320));
        const diagH = Math.max(24, Math.min(diagTopY - 12, rectH || 195));
        drawVectorDiagramOnPdfPage(
          page,
          ann.diagramData,
          {x: rectX, topY: diagTopY, width: diagW, height: diagH},
          fontRegular,
          fontBold
        );
        break;
      }

      case 'hyperlink': {
        const label = (ann.text || ann.linkUrl || `Page ${ann.linkPageNumber ?? 1}`)
          .trim()
          .replace(/[^\x20-\x7E]/g, ' ');
        const size = Math.max(8, Math.min(28, ann.fontSize ?? 11.5));
        const drawY = pageH - (ann.y + shiftNorm) * baseH - size;
        const linkColor = rgb(0.14, 0.39, 0.92);
        const lw = fontRegular.widthOfTextAtSize(label, size);
        page.drawText(label, {
          x: rectX,
          y: drawY,
          size,
          font: fontRegular,
          color: linkColor,
        });
        page.drawLine({
          start: {x: rectX, y: drawY - 1.5},
          end: {x: rectX + lw, y: drawY - 1.5},
          thickness: 0.75,
          color: linkColor,
        });
        break;
      }

      case 'equation': {
        const eqText = (ann.text || ann.equationLatex || '')
          .trim()
          .replace(/[^\x20-\x7E]/g, ' ');
        const size = Math.max(9, Math.min(26, ann.fontSize ?? 13));
        const boxW = Math.max(80, rectW || 180);
        const boxH = Math.max(size + 14, rectH || 30);
        const bottomY = pageH - (ann.y + shiftNorm) * baseH - boxH;
        page.drawRectangle({
          x: rectX,
          y: bottomY,
          width: boxW,
          height: boxH,
          color: rgb(0.97, 0.98, 1),
          borderColor: rgb(0.8, 0.85, 0.92),
          borderWidth: 0.8,
        });
        page.drawText(eqText, {
          x: rectX + 8,
          y: bottomY + (boxH - size) / 2 + 2,
          size,
          font: fontRegular,
          color,
        });
        break;
      }

      case 'arrow': {
        const x1 = ann.x * pageW;
        const y1 = pageH - (ann.y + shiftNorm) * baseH;
        const x2 = (ann.x2 ?? ann.x + ann.w) * pageW;
        const y2 = pageH - ((ann.y2 ?? ann.y + ann.h) + shiftNorm) * baseH;
        page.drawLine({
          start: {x: x1, y: y1},
          end: {x: x2, y: y2},
          thickness: Math.max(1.2, ann.strokeWidth),
          color,
        });
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const headLen = Math.max(8, ann.strokeWidth * 4);
        page.drawLine({
          start: {x: x2, y: y2},
          end: {
            x: x2 - headLen * Math.cos(ang - Math.PI / 6),
            y: y2 - headLen * Math.sin(ang - Math.PI / 6),
          },
          thickness: Math.max(1.2, ann.strokeWidth),
          color,
        });
        page.drawLine({
          start: {x: x2, y: y2},
          end: {
            x: x2 - headLen * Math.cos(ang + Math.PI / 6),
            y: y2 - headLen * Math.sin(ang + Math.PI / 6),
          },
          thickness: Math.max(1.2, ann.strokeWidth),
          color,
        });
        break;
      }

      case 'triangle': {
        const topPt = {x: rectX + rectW / 2, y: rectY + rectH};
        const leftPt = {x: rectX, y: rectY};
        const rightPt = {x: rectX + rectW, y: rectY};
        const thick = Math.max(1.2, ann.strokeWidth);
        page.drawLine({start: topPt, end: rightPt, thickness: thick, color});
        page.drawLine({start: rightPt, end: leftPt, thickness: thick, color});
        page.drawLine({start: leftPt, end: topPt, thickness: thick, color});
        break;
      }

      case 'diamond': {
        const topPt = {x: rectX + rectW / 2, y: rectY + rectH};
        const rightPt = {x: rectX + rectW, y: rectY + rectH / 2};
        const bottomPt = {x: rectX + rectW / 2, y: rectY};
        const leftPt = {x: rectX, y: rectY + rectH / 2};
        const thick = Math.max(1.2, ann.strokeWidth);
        page.drawLine({start: topPt, end: rightPt, thickness: thick, color});
        page.drawLine({start: rightPt, end: bottomPt, thickness: thick, color});
        page.drawLine({start: bottomPt, end: leftPt, thickness: thick, color});
        page.drawLine({start: leftPt, end: topPt, thickness: thick, color});
        break;
      }

      case 'callout': {
        page.drawRectangle({
          x: rectX,
          y: rectY,
          width: rectW,
          height: rectH,
          color: rgb(0.98, 0.99, 1),
          borderColor: color,
          borderWidth: Math.max(1.2, ann.strokeWidth),
        });
        if (ann.text?.trim()) {
          const clean = ann.text.trim().replace(/[^\x20-\x7E]/g, ' ');
          page.drawText(clean.slice(0, 60), {
            x: rectX + 8,
            y: rectY + rectH / 2 - 4,
            size: 10,
            font: fontRegular,
            color,
          });
        }
        break;
      }
    }
  }

  // Export Stylus Doodle ink strokes (pressure-sensitive pen, pencil & multiply highlighter)
  for (const stroke of pdfStylusStrokes) {
    if (stroke.pageNumber < 1 || stroke.pageNumber > totalPages) continue;
    const page = doc.getPage(stroke.pageNumber - 1);
    const meta = pageBaseMeta.get(stroke.pageNumber);
    if (meta) {
      const totalScale = meta.newH / meta.origH;
      const shiftedStroke: StylusStroke = {
        ...stroke,
        points: stroke.points.map((pt) => {
          const sNorm = getCumulativeShiftAtY(meta.shifts, pt.y);
          return {
            ...pt,
            y: Math.max(0, Math.min(1, (pt.y + sNorm) / totalScale)),
          };
        }),
      };
      addStylusStrokeToPdfPage(doc, page, shiftedStroke);
    } else {
      addStylusStrokeToPdfPage(doc, page, stroke);
    }
  }

  return new Uint8Array(await doc.save());
}

export interface WatermarkOptions {
  text: string;
  fontSize: number;
  opacity: number; // 0.05..0.9
  angleDegrees: number;
  colorHex: string;
  pages1Based?: number[];
}

export async function addWatermarkToPdf(
  bytes: Uint8Array,
  options: WatermarkOptions
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const label = options.text.trim();
  if (!label) throw new Error('Watermark text cannot be empty.');

  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const color = hexToRgb(options.colorHex);
  const total = doc.getPageCount();
  const targetPages =
    options.pages1Based && options.pages1Based.length > 0
      ? options.pages1Based
      : Array.from({length: total}, (_, i) => i + 1);

  for (const pNum of targetPages) {
    if (pNum < 1 || pNum > total) continue;
    const page = doc.getPage(pNum - 1);
    const {width, height} = page.getSize();
    const textW = font.widthOfTextAtSize(label, options.fontSize);
    const rad = (options.angleDegrees * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    page.drawText(label, {
      x: cx - (textW / 2) * Math.cos(rad),
      y: cy - (textW / 2) * Math.sin(rad),
      size: options.fontSize,
      font,
      color,
      opacity: Math.max(0.05, Math.min(0.95, options.opacity)),
      rotate: degrees(options.angleDegrees),
    });
  }

  return new Uint8Array(await doc.save());
}

export interface PageNumbersOptions {
  position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right';
  format: 'number' | 'page-n' | 'n-of-total';
  startNumber: number;
  fontSize: number;
  colorHex: string;
}

export async function addPageNumbersToPdf(
  bytes: Uint8Array,
  options: PageNumbersOptions
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const color = hexToRgb(options.colorHex);
  const total = doc.getPageCount();

  for (let i = 0; i < total; i++) {
    const page = doc.getPage(i);
    const {width, height} = page.getSize();
    const num = options.startNumber + i;
    const totalNum = options.startNumber + total - 1;
    const label =
      options.format === 'page-n'
        ? `Page ${num}`
        : options.format === 'n-of-total'
          ? `${num} / ${totalNum}`
          : String(num);
    const textW = font.widthOfTextAtSize(label, options.fontSize);

    let x = (width - textW) / 2;
    let y = 24;
    if (options.position === 'bottom-right') {
      x = width - textW - 36;
      y = 24;
    } else if (options.position === 'bottom-left') {
      x = 36;
      y = 24;
    } else if (options.position === 'top-right') {
      x = width - textW - 36;
      y = height - 30;
    }

    page.drawText(label, {
      x,
      y,
      size: options.fontSize,
      font,
      color,
    });
  }

  return new Uint8Array(await doc.save());
}

export interface HeaderFooterOptions {
  headerLeft: string;
  headerCenter: string;
  headerRight: string;
  footerLeft: string;
  footerCenter: string;
  footerRight: string;
  fontSize: number;
  marginPt: number;
  colorHex: string;
}

export async function addHeaderFooterToPdf(
  bytes: Uint8Array,
  options: HeaderFooterOptions
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const hasAny = [
    options.headerLeft,
    options.headerCenter,
    options.headerRight,
    options.footerLeft,
    options.footerCenter,
    options.footerRight,
  ].some((s) => s.trim().length > 0);
  if (!hasAny) throw new Error('Enter at least one header or footer field.');

  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const color = hexToRgb(options.colorHex);
  const total = doc.getPageCount();
  const margin = Math.max(16, Math.min(72, options.marginPt));

  for (let i = 0; i < total; i++) {
    const page = doc.getPage(i);
    const {width, height} = page.getSize();
    const replaceTokens = (txt: string) =>
      txt
        .replace(/\{page\}/gi, String(i + 1))
        .replace(/\{total\}/gi, String(total));

    const drawAligned = (text: string, y: number, align: 'left' | 'center' | 'right') => {
      const clean = replaceTokens(text).trim();
      if (!clean) return;
      const w = font.widthOfTextAtSize(clean, options.fontSize);
      const x =
        align === 'left'
          ? margin
          : align === 'right'
            ? width - margin - w
            : (width - w) / 2;
      page.drawText(clean, {x, y, size: options.fontSize, font, color});
    };

    const topY = height - margin;
    const bottomY = margin - options.fontSize * 0.25;
    drawAligned(options.headerLeft, topY, 'left');
    drawAligned(options.headerCenter, topY, 'center');
    drawAligned(options.headerRight, topY, 'right');
    drawAligned(options.footerLeft, bottomY, 'left');
    drawAligned(options.footerCenter, bottomY, 'center');
    drawAligned(options.footerRight, bottomY, 'right');
  }

  return new Uint8Array(await doc.save());
}

/**
 * Inspects real AcroForm fields inside a PDF document.
 */
export async function inspectPdfFormFields(
  bytes: Uint8Array
): Promise<FormFieldDescriptor[]> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  const fields = form.getFields();
  const out: FormFieldDescriptor[] = [];

  for (const field of fields) {
    const name = field.getName();
    const readOnly = field.isReadOnly();
    if (field instanceof PDFTextField) {
      out.push({
        name,
        type: 'text',
        value: field.getText() ?? '',
        readOnly,
      });
    } else if (field instanceof PDFCheckBox) {
      out.push({
        name,
        type: 'checkbox',
        value: field.isChecked(),
        readOnly,
      });
    } else if (field instanceof PDFDropdown) {
      out.push({
        name,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
        readOnly,
      });
    } else if (field instanceof PDFRadioGroup) {
      out.push({
        name,
        type: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
        readOnly,
      });
    }
  }
  return out;
}

/**
 * Writes AcroForm values into the PDF and optionally flattens the form permanently.
 */
export async function fillPdfFormFields(
  bytes: Uint8Array,
  values: Record<string, string | boolean>,
  flatten = false
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  const fields = form.getFields();

  for (const field of fields) {
    const name = field.getName();
    if (!(name in values) || field.isReadOnly()) continue;
    const val = values[name];

    if (field instanceof PDFTextField) {
      field.setText(String(val ?? ''));
    } else if (field instanceof PDFCheckBox) {
      if (val) field.check();
      else field.uncheck();
    } else if (field instanceof PDFDropdown) {
      const str = String(val ?? '');
      if (str && field.getOptions().includes(str)) {
        field.select(str);
      }
    } else if (field instanceof PDFRadioGroup) {
      const str = String(val ?? '');
      if (str && field.getOptions().includes(str)) {
        field.select(str);
      }
    }
  }

  if (flatten) {
    form.flatten();
  }

  return new Uint8Array(await doc.save());
}

/**
 * Generates a real fillable AcroForm PDF locally so users can test form filling & flattening.
 */
export async function createSampleFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage(PageSizes.A4);
  const {width, height} = page.getSize();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();

  page.drawRectangle({
    x: 52,
    y: height - 66,
    width: 40,
    height: 4,
    color: rgb(0.85, 0.19, 0.15),
  });
  page.drawText('FOLIOFORGE SAMPLE ACROFORM', {
    x: 52,
    y: height - 54,
    size: 9,
    font: fontBold,
    color: rgb(0.35, 0.4, 0.48),
  });
  page.drawText('Document Release & Sign-Off Form', {
    x: 52,
    y: height - 96,
    size: 20,
    font: fontBold,
    color: rgb(0.08, 0.11, 0.16),
  });
  page.drawText(
    'Open Fill & Sign > Fill Form Fields to populate and optionally flatten this PDF.',
    {
      x: 52,
      y: height - 118,
      size: 10.5,
      font: fontRegular,
      color: rgb(0.35, 0.4, 0.48),
    }
  );

  // Full Name field
  page.drawText('Full Name', {
    x: 52,
    y: height - 160,
    size: 11,
    font: fontBold,
    color: rgb(0.12, 0.16, 0.22),
  });
  const nameField = form.createTextField('Full Name');
  nameField.setText('');
  nameField.addToPage(page, {
    x: 52,
    y: height - 196,
    width: width - 104,
    height: 28,
  });

  // Department dropdown
  page.drawText('Department', {
    x: 52,
    y: height - 228,
    size: 11,
    font: fontBold,
    color: rgb(0.12, 0.16, 0.22),
  });
  const deptField = form.createDropdown('Department');
  deptField.addOptions(['Engineering', 'Operations', 'Legal', 'Finance', 'Research']);
  deptField.select('Engineering');
  deptField.addToPage(page, {
    x: 52,
    y: height - 264,
    width: 240,
    height: 28,
  });

  // Reference ID
  page.drawText('Document Reference ID', {
    x: 312,
    y: height - 228,
    size: 11,
    font: fontBold,
    color: rgb(0.12, 0.16, 0.22),
  });
  const refField = form.createTextField('Document Reference ID');
  refField.setText('FF-2026-001');
  refField.addToPage(page, {
    x: 312,
    y: height - 264,
    width: width - 364,
    height: 28,
  });

  // Priority radio group
  page.drawText('Review Priority', {
    x: 52,
    y: height - 306,
    size: 11,
    font: fontBold,
    color: rgb(0.12, 0.16, 0.22),
  });
  const priorityGroup = form.createRadioGroup('Review Priority');
  ['Standard', 'Expedited', 'Confidential'].forEach((opt, idx) => {
    const rx = 52 + idx * 145;
    priorityGroup.addOptionToPage(opt, page, {
      x: rx,
      y: height - 332,
      width: 16,
      height: 16,
    });
    page.drawText(opt, {
      x: rx + 24,
      y: height - 328,
      size: 10.5,
      font: fontRegular,
      color: rgb(0.15, 0.18, 0.24),
    });
  });
  priorityGroup.select('Standard');

  // Notes multiline field
  page.drawText('Reviewer Notes', {
    x: 52,
    y: height - 372,
    size: 11,
    font: fontBold,
    color: rgb(0.12, 0.16, 0.22),
  });
  const notesField = form.createTextField('Reviewer Notes');
  notesField.enableMultiline();
  notesField.addToPage(page, {
    x: 52,
    y: height - 470,
    width: width - 104,
    height: 88,
  });

  // Approval checkbox
  const approveBox = form.createCheckBox('Confirm Local Approval');
  approveBox.addToPage(page, {
    x: 52,
    y: height - 512,
    width: 18,
    height: 18,
  });
  page.drawText('I confirm this document has been reviewed for release.', {
    x: 78,
    y: height - 507,
    size: 11,
    font: fontRegular,
    color: rgb(0.12, 0.16, 0.22),
  });

  // Signature box guide
  page.drawRectangle({
    x: 52,
    y: height - 620,
    width: 240,
    height: 76,
    borderColor: rgb(0.75, 0.78, 0.84),
    borderWidth: 1,
  });
  page.drawText('Authorized Signature (place via Fill & Sign)', {
    x: 52,
    y: height - 636,
    size: 9.5,
    font: fontRegular,
    color: rgb(0.42, 0.47, 0.55),
  });

  doc.setTitle('Document Release & Sign-Off Form');
  doc.setCreator('FolioForge');
  return new Uint8Array(await doc.save());
}
