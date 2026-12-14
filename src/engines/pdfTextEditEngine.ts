import type {PDFPageProxy} from 'pdfjs-dist';
import type {
  NormalizedRect,
  PdfAnnotation,
  TextEditFontFamily,
  TextEditFormatStyle,
} from '../types/document';

export interface RawPdfTextItem {
  str: string;
  /** PDF.js 6-element transform [a, b, c, d, tx, ty] in PDF user space (bottom-up) */
  transform: number[];
  width: number;
  height: number;
  fontName?: string;
  colorHex?: string;
}

export interface PdfImageBox {
  /** Top-down PDF point coordinates */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GroupedPdfTextLine {
  id: string;
  pageNumber: number;
  text: string;
  /** Exact tight line bounding box in top-down PDF points (clamped away from adjacent images) */
  box: {x: number; y: number; w: number; h: number};
  /** Normalized 0..1 box relative to page dimensions */
  normBox: NormalizedRect;
  /** Authoritative 8-coord ISO PDF QuadPoints [tlX, tlY, trX, trY, blX, blY, brX, brY] */
  pdfQuad: number[];
  fontSize: number;
  fontFamily: TextEditFontFamily;
  isBold: boolean;
  isItalic: boolean;
  color: string;
  textAlign: 'left' | 'center' | 'right';
  rotation: number; // degrees (-180..180)
  itemCount: number;
}

export interface GroupedPdfTextBlock {
  id: string;
  pageNumber: number;
  lineIds: string[];
  lines: GroupedPdfTextLine[];
  text: string;
  /** Union bounding box of all lines in the paragraph (top-down PDF points) */
  box: {x: number; y: number; w: number; h: number};
  /** Normalized 0..1 union bounding box */
  normBox: NormalizedRect;
  /** Individual line normalized rects for precise original-text cover masking */
  lineNormRects: NormalizedRect[];
  /** Individual line PDF quads for precise masking and PDF export */
  pdfQuads: number[][];
  fontSize: number;
  fontFamily: TextEditFontFamily;
  isBold: boolean;
  isItalic: boolean;
  color: string;
  textAlign: 'left' | 'center' | 'right';
  lineHeight: number;
  rotation: number;
}

export interface TextBlockLayoutInput {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export const TEXT_EDIT_FONTS: Array<{
  id: TextEditFontFamily;
  label: string;
  cssFamily: string;
}> = [
  {
    id: 'sans',
    label: 'Sans (Jakarta)',
    cssFamily: "'Plus Jakarta Sans', 'Public Sans', system-ui, sans-serif",
  },
  {
    id: 'serif',
    label: 'Serif',
    cssFamily: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'mono',
    label: 'Mono (JetBrains)',
    cssFamily: "'JetBrains Mono', ui-monospace, monospace",
  },
  {
    id: 'devanagari',
    label: 'Devanagari (Noto)',
    cssFamily: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
  },
  {
    id: 'handwriting',
    label: 'Handwriting (Kalam)',
    cssFamily: "'Kalam', cursive",
  },
];

export const DEFAULT_TEXT_EDIT_FORMAT: TextEditFormatStyle = {
  fontFamily: 'sans',
  fontSize: 13,
  isBold: false,
  isItalic: false,
  isUnderline: false,
  color: '#141b29',
  highlightBgColor: 'transparent',
  textAlign: 'left',
  lineHeight: 1.28,
  letterSpacing: 0,
};

export function getCssFontFamily(family?: TextEditFontFamily): string {
  return (
    TEXT_EDIT_FONTS.find((f) => f.id === family)?.cssFamily ??
    TEXT_EDIT_FONTS[0].cssFamily
  );
}

export function extractFormatFromAnnotation(
  ann: PdfAnnotation
): TextEditFormatStyle {
  return {
    fontFamily: ann.fontFamily ?? 'sans',
    fontSize: ann.fontSize ?? 13,
    isBold: Boolean(ann.isBold),
    isItalic: Boolean(ann.isItalic),
    isUnderline: Boolean(ann.isUnderline),
    isStrikethrough: Boolean(ann.isStrikethrough),
    isSubscript: Boolean(ann.isSubscript),
    isSuperscript: Boolean(ann.isSuperscript),
    paragraphStyle: ann.paragraphStyle ?? 'normal',
    indentLevel: ann.indentLevel ?? 0,
    color: ann.color || '#141b29',
    highlightBgColor: ann.highlightBgColor || 'transparent',
    textAlign: ann.textAlign ?? 'left',
    lineHeight: ann.lineHeight ?? 1.28,
    letterSpacing: ann.letterSpacing ?? 0,
  };
}

export function applyFormatToAnnotationPatch(
  fmt: TextEditFormatStyle
): Partial<PdfAnnotation> {
  return {
    fontFamily: fmt.fontFamily,
    fontSize: fmt.fontSize,
    isBold: fmt.isBold,
    isItalic: fmt.isItalic,
    isUnderline: fmt.isUnderline,
    isStrikethrough: Boolean(fmt.isStrikethrough),
    isSubscript: Boolean(fmt.isSubscript),
    isSuperscript: Boolean(fmt.isSuperscript),
    paragraphStyle: fmt.paragraphStyle,
    indentLevel: fmt.indentLevel ?? 0,
    color: fmt.color,
    highlightBgColor:
      fmt.highlightBgColor === 'transparent' ? undefined : fmt.highlightBgColor,
    textAlign: fmt.textAlign,
    lineHeight: fmt.lineHeight,
    letterSpacing: fmt.letterSpacing,
  };
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;

export function inferFontFamily(
  fontName: string | undefined,
  text: string
): TextEditFontFamily {
  if (DEVANAGARI_RE.test(text)) return 'devanagari';
  const f = (fontName ?? '').toLowerCase();
  if (/courier|mono|consolas|code|fixed|menlo|inconsolata|jetbrains/.test(f)) {
    return 'mono';
  }
  // Check explicit named sans faces before serif to avoid misclassifying sans fonts
  if (
    /helvetica|arial|calibri|verdana|tahoma|inter|roboto|jakarta|gothic|grotesk|trebuchet|segoe|frutiger|futura|avenir|lato|open\s?sans|source\s?sans|noto\s?sans|dejavu\s?sans|liberation\s?sans|nimbus\s?sans/.test(
      f
    )
  ) {
    return 'sans';
  }
  // Check explicit named serif faces before generic CSS fallbacks
  if (
    /times|georgia|garamond|cambria|palatino|minion|baskerville|bookman|century|didot|charter|merriweather|liberation\s?serif|nimbus\s?roman/.test(
      f
    )
  ) {
    return 'serif';
  }
  // Check generic CSS "sans-serif" BEFORE "serif" ("sans-serif" contains "serif"!)
  if (/\bsans[- ]?serif\b|\bsans\b/.test(f)) {
    return 'sans';
  }
  if (/\bserif\b/.test(f)) {
    return 'serif';
  }
  return 'sans';
}

function inferBold(fontName?: string): boolean {
  if (!fontName) return false;
  return /bold|black|heavy|semibold|demi|extra|medi/i.test(fontName);
}

function inferItalic(fontName?: string): boolean {
  if (!fontName) return false;
  return /italic|oblique|slant|ital\b/i.test(fontName);
}

function rgbFloatsToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v <= 1 ? v * 255 : v)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function boxesOverlapY(
  y1: number,
  h1: number,
  y2: number,
  h2: number
): boolean {
  const overlap = Math.min(y1 + h1, y2 + h2) - Math.max(y1, y2);
  return overlap > 1.5;
}

/**
 * Checks if any image bounding box lies strictly between two horizontally adjacent
 * text spans on the same baseline (preventing cover patches from spanning across images).
 */
function hasImageBetween(
  leftRightEdge: number,
  rightLeftEdge: number,
  lineTop: number,
  lineHeight: number,
  imageBoxes: PdfImageBox[]
): boolean {
  if (imageBoxes.length === 0 || rightLeftEdge <= leftRightEdge) return false;
  for (const img of imageBoxes) {
    if (!boxesOverlapY(lineTop, lineHeight, img.y, img.h)) continue;
    const imgLeft = img.x;
    const imgRight = img.x + img.w;
    if (imgRight > leftRightEdge + 0.5 && imgLeft < rightLeftEdge - 0.5) {
      return true;
    }
  }
  return false;
}

/**
 * Clamps a computed line box so its edges NEVER intrude onto adjacent image boxes.
 */
function clampLineBoxAwayFromImages(
  box: {x: number; y: number; w: number; h: number},
  imageBoxes: PdfImageBox[],
  pageWidth: number,
  pageHeight: number
): {x: number; y: number; w: number; h: number} {
  let left = clamp(box.x, 0, pageWidth);
  let right = clamp(box.x + box.w, 0, pageWidth);
  let top = clamp(box.y, 0, pageHeight);
  let bottom = clamp(box.y + box.h, 0, pageHeight);

  for (const img of imageBoxes) {
    const imgLeft = img.x;
    const imgRight = img.x + img.w;
    const imgTop = img.y;
    const imgBottom = img.y + img.h;

    const overlapX = Math.min(right, imgRight) - Math.max(left, imgLeft);
    const overlapY = Math.min(bottom, imgBottom) - Math.max(top, imgTop);
    if (overlapX <= 0 || overlapY <= 0) continue;

    // Trim along whichever axis has the smaller intrusion (keeps text intact without covering adjacent image)
    if (overlapX < overlapY) {
      // Image is to the right or left of this line
      if (imgLeft > left && imgLeft < right) {
        right = Math.max(left + 4, imgLeft - 0.5);
      } else if (imgRight > left && imgRight < right) {
        left = Math.min(right - 4, imgRight + 0.5);
      }
    } else {
      // Image is directly above or below this line
      if (imgTop > top && imgTop < bottom) {
        bottom = Math.max(top + 4, imgTop - 0.5);
      } else if (imgBottom > top && imgBottom < bottom) {
        top = Math.min(bottom - 4, imgBottom + 0.5);
      }
    }
  }

  return {
    x: Number(left.toFixed(2)),
    y: Number(top.toFixed(2)),
    w: Number(Math.max(4, right - left).toFixed(2)),
    h: Number(Math.max(4, bottom - top).toFixed(2)),
  };
}

/**
 * Groups adjacent PDF text items on the same baseline before computing line
 * bounding boxes, preserving original position, font size, weight/style, color,
 * alignment, and rotation — while avoiding overlap with adjacent images.
 */
export function groupPdfTextItemsIntoLines(
  rawItems: RawPdfTextItem[],
  pageWidth: number,
  pageHeight: number,
  pageNumber = 1,
  imageBoxes: PdfImageBox[] = []
): GroupedPdfTextLine[] {
  if (rawItems.length === 0 || pageWidth <= 0 || pageHeight <= 0) return [];

  interface PreparedItem {
    str: string;
    x: number; // top-down left
    y: number; // top-down top
    w: number;
    h: number;
    baselineY: number; // bottom-up PDF baseline Y
    fontSize: number;
    rotationDeg: number;
    fontName?: string;
    colorHex?: string;
  }

  const prepared: PreparedItem[] = [];
  for (const item of rawItems) {
    if (!item.str || item.str.trim().length === 0) continue;
    const t = item.transform;
    if (!Array.isArray(t) || t.length < 6) continue;
    const [a, b, c, d, tx, ty] = t;
    const fontSize = Math.max(
      5,
      Math.hypot(a, b) || Math.hypot(c, d) || item.height || 11
    );
    const rotationRad = Math.atan2(b, a);
    const rotationDeg = Number(((rotationRad * 180) / Math.PI).toFixed(1));
    const h = Math.max(fontSize * 1.2, item.height || fontSize * 1.2);
    const w = Math.max(
      1.5,
      item.width || item.str.length * fontSize * 0.52
    );
    // Convert bottom-up PDF baseline (ty) into top-down box top (~0.90*fontSize above baseline, ~0.30*fontSize below for descenders)
    const topY = pageHeight - ty - fontSize * 0.9;

    prepared.push({
      str: item.str,
      x: tx,
      y: topY,
      w,
      h,
      baselineY: ty,
      fontSize,
      rotationDeg,
      fontName: item.fontName,
      colorHex: item.colorHex,
    });
  }

  if (prepared.length === 0) return [];

  // Sort top-to-bottom (higher PDF baselineY first), then left-to-right
  prepared.sort((a, b) => {
    const tol = Math.max(2.5, Math.min(a.fontSize, b.fontSize) * 0.35);
    if (Math.abs(a.baselineY - b.baselineY) > tol) {
      return b.baselineY - a.baselineY;
    }
    return a.x - b.x;
  });

  // Step 1: Cluster items sharing the SAME baseline & rotation angle
  interface BaselineCluster {
    baselineY: number;
    avgFontSize: number;
    rotationDeg: number;
    items: PreparedItem[];
  }

  const clusters: BaselineCluster[] = [];
  for (const it of prepared) {
    let matched: BaselineCluster | null = null;
    let bestDy = Infinity;

    for (const cl of clusters) {
      const tol = Math.max(2.5, Math.min(cl.avgFontSize, it.fontSize) * 0.36);
      const dy = Math.abs(cl.baselineY - it.baselineY);
      const dRot = Math.abs(cl.rotationDeg - it.rotationDeg);
      if (dy <= tol && dRot <= 3.5 && dy < bestDy) {
        bestDy = dy;
        matched = cl;
      }
    }

    if (matched) {
      matched.items.push(it);
      const n = matched.items.length;
      matched.baselineY = (matched.baselineY * (n - 1) + it.baselineY) / n;
      matched.avgFontSize = (matched.avgFontSize * (n - 1) + it.fontSize) / n;
    } else {
      clusters.push({
        baselineY: it.baselineY,
        avgFontSize: it.fontSize,
        rotationDeg: it.rotationDeg,
        items: [it],
      });
    }
  }

  // Step 2: Within each baseline cluster, split across wide column gutters or intervening images
  const groupedLines: GroupedPdfTextLine[] = [];

  for (const cl of clusters) {
    const sortedX = [...cl.items].sort((a, b) => a.x - b.x);
    const segments: PreparedItem[][] = [];
    let currentSeg: PreparedItem[] = [sortedX[0]];

    for (let i = 1; i < sortedX.length; i++) {
      const prev = currentSeg[currentSeg.length - 1];
      const next = sortedX[i];
      const gap = next.x - (prev.x + prev.w);
      const maxWordGap = Math.max(18, cl.avgFontSize * 1.9);
      const segTop = Math.min(prev.y, next.y);
      const segH = Math.max(prev.h, next.h);

      const splitByGutter = gap > maxWordGap;
      const splitByImage = hasImageBetween(
        prev.x + prev.w,
        next.x,
        segTop,
        segH,
        imageBoxes
      );

      if (splitByGutter || splitByImage) {
        segments.push(currentSeg);
        currentSeg = [next];
      } else {
        currentSeg.push(next);
      }
    }
    segments.push(currentSeg);

    // Build exact tight line bounding box + style metadata for each segment
    for (const seg of segments) {
      // Deduplicate horizontally overlapping spans (faux-bold overprints, duplicate PDF/OCR layers)
      const dedupSeg: PreparedItem[] = [];
      for (const item of seg) {
        const curTrim = item.str.trim();
        if (!curTrim) continue;
        const prev = dedupSeg[dedupSeg.length - 1];
        if (!prev) {
          dedupSeg.push(item);
          continue;
        }
        const prevEnd = prev.x + prev.w;
        const overlapX = Math.min(prevEnd, item.x + item.w) - Math.max(prev.x, item.x);
        const minW = Math.min(prev.w, item.w);
        const prevTrim = prev.str.trim();

        if (overlapX > Math.max(2, minW * 0.42)) {
          // Exact duplicate or contained substring -> keep the longer/more complete run
          if (prevTrim === curTrim || prevTrim.includes(curTrim)) {
            continue;
          }
          if (curTrim.includes(prevTrim)) {
            dedupSeg[dedupSeg.length - 1] = item;
            continue;
          }
          // Partial suffix-prefix overlap (e.g. "characters '1', '2'" overlapping "'1', '2' and '3'.")
          let mergedTail: string | null = null;
          const maxCheck = Math.min(prevTrim.length, curTrim.length);
          for (let k = maxCheck; k >= 3; k--) {
            if (prevTrim.endsWith(curTrim.slice(0, k))) {
              mergedTail = curTrim.slice(k);
              break;
            }
          }
          if (mergedTail !== null) {
            if (mergedTail.trim().length > 0) {
              dedupSeg.push({
                ...item,
                str: mergedTail,
                x: Math.max(item.x, prevEnd),
                w: Math.max(1.5, item.x + item.w - Math.max(item.x, prevEnd)),
              });
            }
            continue;
          }
        }
        dedupSeg.push(item);
      }

      if (dedupSeg.length === 0) continue;

      let text = '';
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let boldChars = 0;
      let italicChars = 0;
      let totalChars = 0;
      let weightedFontSize = 0;
      const colorCounts = new Map<string, number>();
      const fontCounts = new Map<string, number>();

      for (let i = 0; i < dedupSeg.length; i++) {
        const it = dedupSeg[i];
        if (i > 0) {
          const prev = dedupSeg[i - 1];
          const gap = it.x - (prev.x + prev.w);
          const needsSpace =
            gap > Math.max(1.2, it.fontSize * 0.22) &&
            !text.endsWith(' ') &&
            !it.str.startsWith(' ');
          if (needsSpace) text += ' ';
        }
        text += it.str;

        minX = Math.min(minX, it.x);
        maxX = Math.max(maxX, it.x + it.w);
        minY = Math.min(minY, it.y);
        maxY = Math.max(maxY, it.y + it.h);

        const len = Math.max(1, it.str.trim().length);
        totalChars += len;
        weightedFontSize += it.fontSize * len;
        if (inferBold(it.fontName)) boldChars += len;
        if (inferItalic(it.fontName)) italicChars += len;
        if (it.colorHex) {
          colorCounts.set(it.colorHex, (colorCounts.get(it.colorHex) ?? 0) + len);
        }
        if (it.fontName) {
          fontCounts.set(it.fontName, (fontCounts.get(it.fontName) ?? 0) + len);
        }
      }

      const trimmedText = text.replace(/\s+/g, ' ').trim();
      if (!trimmedText) continue;

      const avgSize = Number((weightedFontSize / Math.max(1, totalChars)).toFixed(1));
      // Tight padding (1px) clamped strictly away from adjacent image boxes
      const rawBox = {
        x: minX - 0.8,
        y: minY - 0.6,
        w: maxX - minX + 1.6,
        h: maxY - minY + 1.2,
      };
      const safeBox = clampLineBoxAwayFromImages(
        rawBox,
        imageBoxes,
        pageWidth,
        pageHeight
      );

      // Dominant font name & color
      let dominantFont: string | undefined;
      let maxFontCount = -1;
      for (const [fn, cnt] of fontCounts) {
        if (cnt > maxFontCount) {
          maxFontCount = cnt;
          dominantFont = fn;
        }
      }
      let dominantColor = '#141b29';
      let maxColorCount = -1;
      for (const [col, cnt] of colorCounts) {
        if (cnt > maxColorCount) {
          maxColorCount = cnt;
          dominantColor = col;
        }
      }

      // Infer alignment from horizontal symmetry within page
      const leftMargin = safeBox.x;
      const rightMargin = pageWidth - (safeBox.x + safeBox.w);
      let textAlign: 'left' | 'center' | 'right' = 'left';
      if (
        safeBox.w < pageWidth * 0.72 &&
        leftMargin > pageWidth * 0.14 &&
        Math.abs(leftMargin - rightMargin) < pageWidth * 0.06
      ) {
        textAlign = 'center';
      } else if (
        safeBox.w < pageWidth * 0.65 &&
        leftMargin > pageWidth * 0.35 &&
        rightMargin < pageWidth * 0.14
      ) {
        textAlign = 'right';
      }

      // Convert top-down box to bottom-up ISO PDF QuadPoints [tlX, tlY, trX, trY, blX, blY, brX, brY]
      const pdfTopY = Number((pageHeight - safeBox.y).toFixed(2));
      const pdfBottomY = Number((pageHeight - (safeBox.y + safeBox.h)).toFixed(2));
      const pdfLeftX = Number(safeBox.x.toFixed(2));
      const pdfRightX = Number((safeBox.x + safeBox.w).toFixed(2));

      groupedLines.push({
        id: `p${pageNumber}-line-${groupedLines.length}`,
        pageNumber,
        text: trimmedText,
        box: safeBox,
        normBox: {
          x: safeBox.x / pageWidth,
          y: safeBox.y / pageHeight,
          w: safeBox.w / pageWidth,
          h: safeBox.h / pageHeight,
        },
        pdfQuad: [
          pdfLeftX,
          pdfTopY,
          pdfRightX,
          pdfTopY,
          pdfLeftX,
          pdfBottomY,
          pdfRightX,
          pdfBottomY,
        ],
        fontSize: avgSize,
        fontFamily: inferFontFamily(dominantFont, trimmedText),
        isBold: boldChars / Math.max(1, totalChars) >= 0.5,
        isItalic: italicChars / Math.max(1, totalChars) >= 0.5,
        color: dominantColor,
        textAlign,
        rotation: cl.rotationDeg,
        itemCount: seg.length,
      });
    }
  }

  // Final deterministic reading-order sort
  groupedLines.sort((a, b) => {
    if (Math.abs(a.box.y - b.box.y) > Math.min(a.box.h, b.box.h) * 0.5) {
      return a.box.y - b.box.y;
    }
    return a.box.x - b.box.x;
  });

  // Deduplicate overlapping lines produced by duplicate PDF text/OCR layers
  const dedupedLines: GroupedPdfTextLine[] = [];
  for (const line of groupedLines) {
    const dupIdx = dedupedLines.findIndex((existing) => {
      const overlapX =
        Math.min(existing.box.x + existing.box.w, line.box.x + line.box.w) -
        Math.max(existing.box.x, line.box.x);
      const overlapY =
        Math.min(existing.box.y + existing.box.h, line.box.y + line.box.h) -
        Math.max(existing.box.y, line.box.y);
      if (overlapX <= 0 || overlapY <= 0) return false;
      const minW = Math.min(existing.box.w, line.box.w);
      const minH = Math.min(existing.box.h, line.box.h);
      if (overlapX < minW * 0.55 || overlapY < minH * 0.55) return false;
      const a = existing.text.toLowerCase();
      const b = line.text.toLowerCase();
      return a === b || a.includes(b) || b.includes(a);
    });
    if (dupIdx === -1) {
      dedupedLines.push(line);
    } else if (line.text.length > dedupedLines[dupIdx].text.length) {
      dedupedLines[dupIdx] = line;
    }
  }

  return dedupedLines.map((ln, idx) => ({
    ...ln,
    id: `p${pageNumber}-line-${idx}`,
  }));
}

/**
 * Extracts baseline-grouped editable lines, original fill colors, and image
 * exclusion boxes directly from a real PDF.js page.
 */
export async function extractGroupedLinesFromPdfPage(
  pdfPage: PDFPageProxy,
  pageNumber: number
): Promise<{lines: GroupedPdfTextLine[]; imageBoxes: PdfImageBox[]}> {
  const viewport = pdfPage.getViewport({scale: 1});
  const pageWidth = viewport.width;
  const pageHeight = viewport.height;
  const vb = (viewport.viewBox ?? [0, 0, pageWidth, pageHeight]) as number[];
  const vbX0 = Number(vb[0] ?? 0);
  const vbY0 = Number(vb[1] ?? 0);

  const textContent = await pdfPage.getTextContent();
  const imageBoxes: PdfImageBox[] = [];
  const textFillColors: string[] = [];

  // Parse operator list for image bounding boxes and fill colors
  try {
    const opList = await pdfPage.getOperatorList();
    const pdfjsLib = await import('pdfjs-dist');
    const OPS = pdfjsLib.OPS;

    let ctm: number[] = [1, 0, 0, 1, 0, 0];
    const ctmStack: number[][] = [];
    let currentFillHex = '#141b29';
    const fillStack: string[] = [];

    const multiplyM = (m1: number[], m2: number[]): number[] => [
      m1[0] * m2[0] + m1[2] * m2[1],
      m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3],
      m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
      m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ];

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === OPS.save) {
        ctmStack.push(ctm.slice());
        fillStack.push(currentFillHex);
      } else if (fn === OPS.restore) {
        ctm = ctmStack.pop() ?? [1, 0, 0, 1, 0, 0];
        currentFillHex = fillStack.pop() ?? '#141b29';
      } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
        ctm = multiplyM(ctm, args as number[]);
      } else if (fn === OPS.setFillRGBColor && Array.isArray(args) && args.length >= 3) {
        currentFillHex = rgbFloatsToHex(
          Number(args[0]),
          Number(args[1]),
          Number(args[2])
        );
      } else if (fn === OPS.setFillGray && Array.isArray(args) && args.length >= 1) {
        const g = Number(args[0]);
        currentFillHex = rgbFloatsToHex(g, g, g);
      } else if (fn === OPS.setFillCMYKColor && Array.isArray(args) && args.length >= 4) {
        const [c, m, y, k] = args.map(Number);
        currentFillHex = rgbFloatsToHex(
          (1 - c) * (1 - k),
          (1 - m) * (1 - k),
          (1 - y) * (1 - k)
        );
      } else if (fn === OPS.showText || fn === OPS.showSpacedText) {
        textFillColors.push(currentFillHex);
      } else if (
        fn === OPS.paintImageXObject ||
        fn === OPS.paintInlineImageXObject ||
        fn === OPS.paintImageMaskXObject
      ) {
        // Unit square (0,0)-(1,1) transformed by CTM gives exact image footprint in PDF user space
        const corners = [
          [ctm[4], ctm[5]],
          [ctm[0] + ctm[4], ctm[1] + ctm[5]],
          [ctm[2] + ctm[4], ctm[3] + ctm[5]],
          [ctm[0] + ctm[2] + ctm[4], ctm[1] + ctm[3] + ctm[5]],
        ];
        const xs = corners.map((p) => p[0] - vbX0);
        const ys = corners.map((p) => p[1] - vbY0);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const w = maxX - minX;
        const h = maxY - minY;
        if (w >= 8 && h >= 8 && w < pageWidth * 0.96 && h < pageHeight * 0.96) {
          imageBoxes.push({
            x: minX,
            y: pageHeight - maxY,
            w,
            h,
          });
        }
      }
    }
  } catch {
    // Operator list parsing is optional enhancement; text extraction still succeeds
  }

  const styles = (textContent.styles ?? {}) as Record<
    string,
    {fontFamily?: string}
  >;
  const rawItems: RawPdfTextItem[] = [];
  let colorCursor = 0;

  for (const item of textContent.items) {
    if (!('str' in item) || !item.str) continue;
    const styleName = styles[item.fontName]?.fontFamily;
    const combinedFont = [item.fontName, styleName].filter(Boolean).join(' ');
    const col =
      textFillColors.length > 0
        ? textFillColors[Math.min(colorCursor, textFillColors.length - 1)]
        : '#141b29';
    if (item.str.trim().length > 0) colorCursor++;

    // Normalize non-zero PDF CropBox/MediaBox origin into 0..pageWidth / 0..pageHeight space
    const tr = Array.isArray(item.transform) ? item.transform.slice() : [12, 0, 0, 12, 0, 0];
    if (vbX0 !== 0) tr[4] = tr[4] - vbX0;
    if (vbY0 !== 0) tr[5] = tr[5] - vbY0;

    rawItems.push({
      str: item.str,
      transform: tr,
      width: item.width,
      height: item.height,
      fontName: combinedFont,
      colorHex: col,
    });
  }

  const lines = groupPdfTextItemsIntoLines(
    rawItems,
    pageWidth,
    pageHeight,
    pageNumber,
    imageBoxes
  );

  // Restore CropBox/MediaBox origin offset on PDF user-space quads so pdfQuadToViewport aligns exactly
  if (vbX0 !== 0 || vbY0 !== 0) {
    for (const ln of lines) {
      ln.pdfQuad = [
        Number((ln.pdfQuad[0] + vbX0).toFixed(2)),
        Number((ln.pdfQuad[1] + vbY0).toFixed(2)),
        Number((ln.pdfQuad[2] + vbX0).toFixed(2)),
        Number((ln.pdfQuad[3] + vbY0).toFixed(2)),
        Number((ln.pdfQuad[4] + vbX0).toFixed(2)),
        Number((ln.pdfQuad[5] + vbY0).toFixed(2)),
        Number((ln.pdfQuad[6] + vbX0).toFixed(2)),
        Number((ln.pdfQuad[7] + vbY0).toFixed(2)),
      ];
    }
  }

  return {lines, imageBoxes};
}

/**
 * Samples the rendered PDF canvas around the perimeter of a text box and computes
 * the median background color so cover patches blend cleanly with paper/tinted callouts.
 */
export function sampleCoverBackgroundColor(
  canvas: HTMLCanvasElement | null,
  boxCssPx: {x: number; y: number; w: number; h: number},
  cssWidth: number,
  cssHeight: number
): string {
  if (!canvas || cssWidth <= 0 || cssHeight <= 0) return '#FFFFFF';
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) return '#FFFFFF';

  const scaleX = canvas.width / cssWidth;
  const scaleY = canvas.height / cssHeight;

  const x1 = Math.max(0, Math.floor((boxCssPx.x - 3) * scaleX));
  const y1 = Math.max(0, Math.floor((boxCssPx.y - 3) * scaleY));
  const x2 = Math.min(canvas.width - 1, Math.ceil((boxCssPx.x + boxCssPx.w + 3) * scaleX));
  const y2 = Math.min(canvas.height - 1, Math.ceil((boxCssPx.y + boxCssPx.h + 3) * scaleY));

  const samples: Array<[number, number, number]> = [];
  const samplePoint = (px: number, py: number) => {
    try {
      const d = ctx.getImageData(px, py, 1, 1).data;
      if (d[3] > 200) samples.push([d[0], d[1], d[2]]);
    } catch {
      // Ignore canvas readback failure
    }
  };

  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const sx = Math.round(x1 + (x2 - x1) * f);
    samplePoint(sx, y1);
    samplePoint(sx, y2);
  }
  const midY = Math.round((y1 + y2) / 2);
  samplePoint(x1, midY);
  samplePoint(x2, midY);

  if (samples.length === 0) return '#FFFFFF';

  // Prefer the brightest quartile (paper background rather than adjacent dark ink strokes)
  const sortedByLuma = [...samples].sort(
    (a, b) => a[0] * 0.299 + a[1] * 0.587 + a[2] * 0.114 - (b[0] * 0.299 + b[1] * 0.587 + b[2] * 0.114)
  );
  const pick = sortedByLuma[Math.floor(sortedByLuma.length * 0.78)];
  return rgbFloatsToHex(pick[0], pick[1], pick[2]);
}

const LIST_ITEM_START_RE =
  /^(?:[•●▪◦‣–—\-*]\s+|\(?[0-9]{1,3}[.)]\s+|[a-zA-Z][.)]\s+)/;

function joinParagraphLines(lines: GroupedPdfTextLine[]): string {
  let out = '';
  for (let i = 0; i < lines.length; i++) {
    const part = lines[i].text.trim();
    if (!part) continue;
    if (!out) {
      out = part;
      continue;
    }
    if (out.endsWith('\u00AD')) {
      out = out.slice(0, -1) + part;
    } else if (out.endsWith(' ')) {
      out += part;
    } else {
      out += ` ${part}`;
    }
  }
  return out;
}

function hasImageBetweenLines(
  prev: GroupedPdfTextLine,
  next: GroupedPdfTextLine,
  imageBoxes: PdfImageBox[]
): boolean {
  if (imageBoxes.length === 0) return false;
  const bandTop = prev.box.y + prev.box.h;
  const bandBottom = next.box.y;
  const colLeft = Math.min(prev.box.x, next.box.x);
  const colRight = Math.max(prev.box.x + prev.box.w, next.box.x + next.box.w);
  for (const img of imageBoxes) {
    const overlapX = Math.min(colRight, img.x + img.w) - Math.max(colLeft, img.x);
    if (overlapX <= 4) continue;
    const imgBottom = img.y + img.h;
    if (img.y < bandBottom && imgBottom > bandTop) {
      return true;
    }
  }
  return false;
}

/**
 * Groups vertically adjacent GroupedPdfTextLine items belonging to the same paragraph
 * into a single editable block so multi-line text wraps and reflows naturally without
 * colliding with lines below it.
 */
export function groupLinesIntoParagraphBlocks(
  lines: GroupedPdfTextLine[],
  pageWidth: number,
  pageHeight: number,
  imageBoxes: PdfImageBox[] = []
): GroupedPdfTextBlock[] {
  if (lines.length === 0) return [];
  const safeW = Math.max(1, pageWidth);
  const safeH = Math.max(1, pageHeight);

  const sorted = [...lines].sort((a, b) => {
    if (Math.abs(a.box.y - b.box.y) > 2) return a.box.y - b.box.y;
    return a.box.x - b.box.x;
  });

  interface MutableBlock {
    lines: GroupedPdfTextLine[];
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    maxLineW: number;
    stepSum: number;
    stepCount: number;
  }

  const blocks: MutableBlock[] = [];

  for (const ln of sorted) {
    const lnRight = ln.box.x + ln.box.w;
    const lnCenterX = ln.box.x + ln.box.w / 2;
    const startsListItem = LIST_ITEM_START_RE.test(ln.text.trim());

    let bestBlock: MutableBlock | null = null;
    let bestScore = Infinity;

    if (!startsListItem && Math.abs(ln.rotation) <= 5) {
      for (let i = blocks.length - 1; i >= 0; i--) {
        const blk = blocks[i];
        const prev = blk.lines[blk.lines.length - 1];
        if (prev.pageNumber !== ln.pageNumber) continue;
        if (Math.abs(prev.rotation) > 5 || Math.abs(ln.rotation - prev.rotation) > 2.5) {
          continue;
        }

        // Typography compatibility: keep bold single-line headings separate from body text,
        // but don't fragment a body paragraph just because one line has inline bold emphasis
        const maxFontDiff = Math.max(1.8, prev.fontSize * 0.16);
        if (Math.abs(ln.fontSize - prev.fontSize) > maxFontDiff) continue;
        if (ln.fontFamily !== prev.fontFamily) continue;
        const prevLooksLikeHeading =
          prev.isBold &&
          !ln.isBold &&
          blk.lines.length === 1 &&
          (prev.fontSize > ln.fontSize + 0.5 ||
            (prev.text.trim().length <= 65 && !/[,;]$/.test(prev.text.trim())));
        if (prevLooksLikeHeading) continue;

        // Vertical adjacency (support 1.0x–1.65x paragraph line spacing without splitting)
        const gapY = ln.box.y - (prev.box.y + prev.box.h);
        const stepY = ln.box.y + ln.box.h - (prev.box.y + prev.box.h);
        const maxGap = Math.max(prev.fontSize * 1.15, prev.box.h * 0.98);
        const maxStep = Math.max(prev.fontSize * 2.15, prev.box.h * 1.95);
        if (gapY < -prev.box.h * 0.35 || gapY > maxGap || stepY <= 0 || stepY > maxStep) {
          continue;
        }

        // Respect paragraph breaks when vertical gap noticeably exceeds block's line spacing
        if (blk.stepCount > 0) {
          const avgStep = blk.stepSum / blk.stepCount;
          if (stepY > avgStep * 1.38 + 2.5) continue;
        }

        // Respect end-of-paragraph short lines (e.g., last line of previous paragraph)
        const prevTrim = prev.text.trim();
        if (
          blk.lines.length >= 2 &&
          /[.!?:"”’)]$/.test(prevTrim) &&
          prev.box.w < blk.maxLineW * 0.7
        ) {
          continue;
        }

        // Horizontal column overlap & alignment
        const overlapX = Math.min(blk.maxX, lnRight) - Math.max(blk.minX, ln.box.x);
        const minW = Math.min(blk.maxX - blk.minX, ln.box.w);
        if (overlapX < Math.min(16, minW * 0.25)) continue;

        const blkCenterX = (blk.minX + blk.maxX) / 2;
        const leftAligned =
          Math.abs(ln.box.x - blk.minX) <= Math.max(28, prev.fontSize * 2.4);
        const centerAligned =
          prev.textAlign === 'center' &&
          ln.textAlign === 'center' &&
          Math.abs(lnCenterX - blkCenterX) <= 24;
        const rightAligned =
          prev.textAlign === 'right' &&
          ln.textAlign === 'right' &&
          Math.abs(lnRight - blk.maxX) <= 18;
        if (!leftAligned && !centerAligned && !rightAligned) continue;

        if (hasImageBetweenLines(prev, ln, imageBoxes)) continue;

        const score = Math.abs(gapY) + Math.abs(ln.box.x - blk.minX) * 0.25;
        if (score < bestScore) {
          bestScore = score;
          bestBlock = blk;
        }
      }
    }

    if (bestBlock) {
      const prev = bestBlock.lines[bestBlock.lines.length - 1];
      const stepY = ln.box.y + ln.box.h - (prev.box.y + prev.box.h);
      bestBlock.lines.push(ln);
      bestBlock.minX = Math.min(bestBlock.minX, ln.box.x);
      bestBlock.maxX = Math.max(bestBlock.maxX, lnRight);
      bestBlock.minY = Math.min(bestBlock.minY, ln.box.y);
      bestBlock.maxY = Math.max(bestBlock.maxY, ln.box.y + ln.box.h);
      bestBlock.maxLineW = Math.max(bestBlock.maxLineW, ln.box.w);
      if (stepY > 0) {
        bestBlock.stepSum += stepY;
        bestBlock.stepCount += 1;
      }
    } else {
      blocks.push({
        lines: [ln],
        minX: ln.box.x,
        maxX: lnRight,
        minY: ln.box.y,
        maxY: ln.box.y + ln.box.h,
        maxLineW: ln.box.w,
        stepSum: 0,
        stepCount: 0,
      });
    }
  }

  return blocks.map((blk, idx) => {
    const first = blk.lines[0];
    const boxW = Math.max(6, blk.maxX - blk.minX);
    const boxH = Math.max(6, blk.maxY - blk.minY);

    let lineHeight = DEFAULT_TEXT_EDIT_FORMAT.lineHeight;
    if (blk.lines.length >= 2) {
      const steps: number[] = [];
      for (let i = 1; i < blk.lines.length; i++) {
        const prev = blk.lines[i - 1];
        const cur = blk.lines[i];
        const step = cur.box.y + cur.box.h - (prev.box.y + prev.box.h);
        if (step > 0) steps.push(step);
      }
      if (steps.length > 0) {
        steps.sort((a, b) => a - b);
        const medianStep = steps[Math.floor(steps.length / 2)];
        const ratio = medianStep / Math.max(6, first.fontSize);
        lineHeight = Math.round(clamp(ratio, 1.18, 1.65) * 100) / 100;
      }
    }

    const text =
      blk.lines.length === 1 ? first.text : joinParagraphLines(blk.lines);

    return {
      id: `p${first.pageNumber}-blk-${idx}`,
      pageNumber: first.pageNumber,
      lineIds: blk.lines.map((l) => l.id),
      lines: blk.lines,
      text,
      box: {x: blk.minX, y: blk.minY, w: boxW, h: boxH},
      normBox: {
        x: clamp(blk.minX / safeW, 0, 1),
        y: clamp(blk.minY / safeH, 0, 1),
        w: clamp(boxW / safeW, 0, 1),
        h: clamp(boxH / safeH, 0, 1),
      },
      lineNormRects: blk.lines.map((l) => l.normBox),
      pdfQuads: blk.lines.map((l) => l.pdfQuad),
      fontSize: first.fontSize,
      fontFamily: first.fontFamily,
      isBold: first.isBold,
      isItalic: first.isItalic,
      color: first.color,
      textAlign: first.textAlign,
      lineHeight,
      rotation: first.rotation,
    };
  });
}

/**
 * Estimates the rendered CSS height of a wrapped multi-line text block
 * before DOM measurement settles.
 */
export function estimateWrappedTextHeight(opts: {
  text: string;
  containerWidthPx: number;
  fontSizePx: number;
  lineHeight: number;
  minHeightPx?: number;
  paddingYPx?: number;
}): number {
  const {
    text,
    containerWidthPx,
    fontSizePx,
    lineHeight,
    minHeightPx = 16,
    paddingYPx = 4,
  } = opts;
  const safeW = Math.max(24, containerWidthPx - 6);
  const avgCharPx = Math.max(4, fontSizePx * 0.56);
  const charsPerLine = Math.max(1, Math.floor(safeW / avgCharPx));
  const rawLines = (text || '').split('\n');
  let totalLines = 0;
  for (const raw of rawLines) {
    if (!raw.length) {
      totalLines += 1;
      continue;
    }
    const words = raw.split(/\s+/);
    let curLen = 0;
    let wrapped = 1;
    for (const word of words) {
      if (!word) continue;
      if (word.length > charsPerLine) {
        if (curLen > 0) {
          wrapped += 1;
          curLen = 0;
        }
        const chunks = Math.ceil(word.length / charsPerLine);
        wrapped += Math.max(0, chunks - 1);
        curLen = word.length % charsPerLine || charsPerLine;
      } else if (curLen === 0) {
        curLen = word.length;
      } else if (curLen + 1 + word.length <= charsPerLine) {
        curLen += 1 + word.length;
      } else {
        wrapped += 1;
        curLen = word.length;
      }
    }
    totalLines += wrapped;
  }
  const estimated = Math.ceil(totalLines * fontSizePx * lineHeight + paddingYPx);
  return Math.max(minHeightPx, estimated);
}

/**
 * Computes downward Y-offsets (in CSS px) for text overlay blocks on a page so that
 * when any edited multi-line block expands taller, subsequent blocks in the same
 * column dynamically shift down instead of overlapping.
 */
export function computeNonOverlappingTextOffsets(
  blocks: TextBlockLayoutInput[],
  minGapPx = 4
): Record<string, number> {
  const offsets: Record<string, number> = {};
  if (blocks.length === 0) return offsets;

  const sorted = [...blocks].sort((a, b) => {
    if (Math.abs(a.top - b.top) > 1) return a.top - b.top;
    return a.left - b.left;
  });

  const placed: Array<{left: number; right: number; bottom: number}> = [];

  for (const blk of sorted) {
    const blkRight = blk.left + Math.max(8, blk.width);
    let targetTop = blk.top;

    for (const prev of placed) {
      const horizOverlap =
        Math.min(blkRight, prev.right) - Math.max(blk.left, prev.left);
      if (horizOverlap > 4 && prev.bottom + minGapPx > targetTop) {
        targetTop = prev.bottom + minGapPx;
      }
    }

    const offsetY = Math.max(0, targetTop - blk.top);
    offsets[blk.id] = offsetY;
    placed.push({
      left: blk.left,
      right: blkRight,
      bottom: targetTop + Math.max(8, blk.height),
    });
  }

  return offsets;
}

/**
 * Performs Find & Replace across existing text/textEdit annotations and
 * optionally creates new textEdit cover-retype annotations for matching original
 * grouped PDF lines on the current page.
 */
export function findAndReplaceTextEdits(opts: {
  annotations: PdfAnnotation[];
  pageLines: GroupedPdfTextLine[];
  query: string;
  replacement: string;
  caseSensitive?: boolean;
  pageFilter?: number;
}): {
  nextAnnotations: PdfAnnotation[];
  replacedCount: number;
} {
  const {
    annotations,
    pageLines,
    query,
    replacement,
    caseSensitive = false,
    pageFilter,
  } = opts;
  if (!query) return {nextAnnotations: annotations, replacedCount: 0};

  const flags = caseSensitive ? 'g' : 'gi';
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escaped, flags);

  let replacedCount = 0;
  const coveredLineIds = new Set<string>();

  const updatedExisting = annotations.map((ann) => {
    if (ann.originalLineId) coveredLineIds.add(ann.originalLineId);
    if (ann.originalLineIds) {
      for (const lid of ann.originalLineIds) coveredLineIds.add(lid);
    }
    if (ann.tool !== 'text' && ann.tool !== 'textEdit') return ann;
    if (ann.deleted) return ann;
    if (pageFilter !== undefined && ann.pageNumber !== pageFilter) return ann;
    const cur = ann.text ?? '';
    const matches = cur.match(re);
    if (!matches || matches.length === 0) return ann;
    replacedCount += matches.length;
    return {
      ...ann,
      text: cur.replace(re, replacement),
    };
  });

  const addedFromOriginalLines: PdfAnnotation[] = [];
  for (const line of pageLines) {
    if (pageFilter !== undefined && line.pageNumber !== pageFilter) continue;
    if (coveredLineIds.has(line.id)) continue;
    const matches = line.text.match(re);
    if (!matches || matches.length === 0) continue;
    replacedCount += matches.length;

    addedFromOriginalLines.push({
      id: `te-rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageNumber: line.pageNumber,
      tool: 'textEdit',
      x: line.normBox.x,
      y: line.normBox.y,
      w: line.normBox.w,
      h: line.normBox.h,
      rects: [line.normBox],
      pdfQuads: [line.pdfQuad],
      selectedText: line.text,
      originalLineId: line.id,
      originalLineIds: [line.id],
      originalText: line.text,
      text: line.text.replace(re, replacement),
      fontFamily: line.fontFamily,
      fontSize: line.fontSize,
      isBold: line.isBold,
      isItalic: line.isItalic,
      color: line.color,
      textAlign: line.textAlign,
      lineHeight: DEFAULT_TEXT_EDIT_FORMAT.lineHeight,
      rotation: line.rotation,
      coverBgColor: '#FFFFFF',
      strokeWidth: 1,
      createdAt: Date.now(),
    });
  }

  return {
    nextAnnotations: [...updatedExisting, ...addedFromOriginalLines],
    replacedCount,
  };
}
