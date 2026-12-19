/**
 * Offline OCR Structured Layout Analysis Engine (₹0, 100% local).
 *
 * Converts Tesseract block/paragraph/line/word output (or TSV fallback) into
 * structured blocks using an XY-cut segmentation algorithm:
 *   - Reading order: full-width headers first -> main column -> sidebars/infoboxes
 *   - Multi-column pages read column-by-column (left before right)
 *   - Block kinds: heading, paragraph, list, table, caption, sidebar
 *   - Preserves word-level confidence for amber low-confidence highlighting (< 70)
 *   - Pure block editing helpers: edit, kind, merge, split, reorder, delete, ignore
 */
import type {Block} from 'tesseract.js';
import type {OcrWordBox} from './ocrEngine';

export const LOW_CONFIDENCE_THRESHOLD = 70;

export type OcrStructuredBlockKind =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'table'
  | 'caption'
  | 'sidebar';

export interface OcrBbox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrLineInput {
  text: string;
  bbox: OcrBbox;
  confidence: number;
  words: OcrWordBox[];
  isBold?: boolean;
}

export interface OcrStructuredBlock {
  id: string;
  kind: OcrStructuredBlockKind;
  text: string;
  bbox: OcrBbox;
  confidence: number;
  words: OcrWordBox[];
  column: number;
  ignored: boolean;
  /** Structured rows for detected table blocks */
  tableRows?: string[][];
}

export function extractLinesFromTesseractBlocks(
  blocks: Block[] | null | undefined
): OcrLineInput[] {
  if (!blocks || blocks.length === 0) return [];
  const lines: OcrLineInput[] = [];
  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        const text = (line.text ?? '').replace(/\s+/g, ' ').trim();
        if (!text || !line.bbox) continue;
        const {x0, y0, x1, y1} = line.bbox;
        if (x1 <= x0 || y1 <= y0) continue;
        const words: OcrWordBox[] = [];
        for (const w of line.words ?? []) {
          const wt = (w.text ?? '').replace(/[\r\n\t]+/g, ' ').trim();
          if (!wt || !w.bbox) continue;
          if (w.bbox.x1 <= w.bbox.x0 || w.bbox.y1 <= w.bbox.y0) continue;
          words.push({
            text: wt,
            confidence: Number.isFinite(w.confidence) ? w.confidence : 0,
            bbox: {x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1},
          });
        }
        lines.push({
          text,
          bbox: {x0, y0, x1, y1},
          confidence: Number.isFinite(line.confidence) ? Math.round(line.confidence) : 0,
          words,
          isBold: Boolean((line.words?.[0] as {is_bold?: boolean} | undefined)?.is_bold),
        });
      }
    }
  }
  return lines;
}

/** Backup TSV parser (Tesseract level 5 = word, grouped by page/block/par/line). */
export function parseTesseractTsvToLines(tsv: string): OcrLineInput[] {
  const rows = tsv.split(/\r?\n/);
  const map = new Map<string, OcrWordBox[]>();
  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i].split('\t');
    if (cols.length < 12) continue;
    const level = Number(cols[0]);
    if (level !== 5) continue;
    const text = cols.slice(11).join('\t').trim();
    if (!text) continue;
    const left = Number(cols[6]);
    const top = Number(cols[7]);
    const w = Number(cols[8]);
    const h = Number(cols[9]);
    const conf = Number(cols[10]);
    const key = `${cols[1]}-${cols[2]}-${cols[3]}-${cols[4]}`;
    const list = map.get(key) ?? [];
    list.push({
      text,
      confidence: Number.isFinite(conf) ? conf : 0,
      bbox: {x0: left, y0: top, x1: left + Math.max(1, w), y1: top + Math.max(1, h)},
    });
    map.set(key, list);
  }
  const lines: OcrLineInput[] = [];
  for (const words of map.values()) {
    const bbox = mergeBboxes(words.map((w) => w.bbox));
    const avgConf = Math.round(
      words.reduce((acc, w) => acc + w.confidence, 0) / Math.max(1, words.length)
    );
    lines.push({
      text: words.map((w) => w.text).join(' '),
      bbox,
      confidence: avgConf,
      words,
    });
  }
  return lines;
}

function mergeBboxes(boxes: OcrBbox[]): OcrBbox {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boxes) {
    if (b.x0 < x0) x0 = b.x0;
    if (b.y0 < y0) y0 = b.y0;
    if (b.x1 > x1) x1 = b.x1;
    if (b.y1 > y1) y1 = b.y1;
  }
  if (!Number.isFinite(x0)) return {x0: 0, y0: 0, x1: 0, y1: 0};
  return {x0, y0, x1, y1};
}

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Detects a strong vertical whitespace gutter for XY-cut column splitting. */
function findVerticalGutter(
  lines: OcrLineInput[],
  minX: number,
  maxX: number
): {splitX: number; leftMaxX: number; rightMinX: number} | null {
  const span = maxX - minX;
  if (lines.length < 4 || span < 220) return null;

  const binCount = Math.min(200, Math.max(40, Math.floor(span / 4)));
  const binW = span / binCount;
  const density = new Int32Array(binCount);
  for (const l of lines) {
    // Ignore wide spanning banner lines when looking for column gutters
    if (l.bbox.x1 - l.bbox.x0 > span * 0.72) continue;
    const b0 = Math.max(0, Math.floor((l.bbox.x0 - minX) / binW));
    const b1 = Math.min(binCount - 1, Math.floor((l.bbox.x1 - minX) / binW));
    for (let b = b0; b <= b1; b++) density[b]++;
  }

  // Search middle 20%..80% for longest zero-density run
  const searchStart = Math.floor(binCount * 0.2);
  const searchEnd = Math.ceil(binCount * 0.8);
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let b = searchStart; b <= searchEnd; b++) {
    if (density[b] === 0) {
      if (curStart === -1) curStart = b;
      curLen++;
      if (curLen > bestLen) {
        bestLen = curLen;
        bestStart = curStart;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  const gutterWidthPx = bestLen * binW;
  if (bestStart === -1 || gutterWidthPx < Math.max(18, span * 0.032)) return null;

  const splitX = minX + (bestStart + bestLen / 2) * binW;
  const leftLines = lines.filter((l) => (l.bbox.x0 + l.bbox.x1) / 2 < splitX && l.bbox.x1 - l.bbox.x0 <= span * 0.72);
  const rightLines = lines.filter((l) => (l.bbox.x0 + l.bbox.x1) / 2 >= splitX && l.bbox.x1 - l.bbox.x0 <= span * 0.72);
  if (leftLines.length < 2 || rightLines.length < 2) return null;

  return {
    splitX,
    leftMaxX: Math.max(...leftLines.map((l) => l.bbox.x1)),
    rightMinX: Math.min(...rightLines.map((l) => l.bbox.x0)),
  };
}

const LIST_PREFIX_RE = /^(?:[-•●▪◦*–—]\s+|\(?\d{1,3}[.)]\s+|[a-zA-Z][.)]\s+)/;
const CAPTION_PREFIX_RE = /^(?:fig(?:ure)?\.?|table|image|photo|chart|diagram)\s*\d*/i;

function splitTableColumns(lineText: string): string[] | null {
  if (lineText.includes('|')) {
    const parts = lineText.split('|').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) return parts;
  }
  if (/\t|\s{3,}/.test(lineText)) {
    const parts = lineText.split(/\t|\s{3,}/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) return parts;
  }
  return null;
}

function classifyCluster(
  clusterLines: OcrLineInput[],
  medianLineH: number,
  isSidebarColumn: boolean
): {kind: OcrStructuredBlockKind; tableRows?: string[][]} {
  const joined = clusterLines.map((l) => l.text).join(' ').trim();
  const avgH =
    clusterLines.reduce((acc, l) => acc + (l.bbox.y1 - l.bbox.y0), 0) /
    Math.max(1, clusterLines.length);

  if (isSidebarColumn) {
    return {kind: 'sidebar'};
  }

  // Table heuristic: >=2 consecutive lines with consistent column separators
  if (clusterLines.length >= 2) {
    const splitRows = clusterLines.map((l) => splitTableColumns(l.text));
    if (splitRows.every((r) => r !== null && r.length >= 2)) {
      return {
        kind: 'table',
        tableRows: splitRows as string[][],
      };
    }
  }

  // Caption heuristic
  if (CAPTION_PREFIX_RE.test(joined) && clusterLines.length <= 2) {
    return {kind: 'caption'};
  }

  // List heuristic
  const listCount = clusterLines.filter((l) => LIST_PREFIX_RE.test(l.text)).length;
  if (listCount >= 1 && (clusterLines.length === 1 || listCount / clusterLines.length >= 0.5)) {
    return {kind: 'list'};
  }

  // Heading heuristic: taller text, or bold short line
  const isTall = avgH >= medianLineH * 1.28;
  const isShortBold =
    clusterLines.length === 1 &&
    Boolean(clusterLines[0].isBold) &&
    joined.length <= 90;
  if ((isTall && joined.length <= 120) || isShortBold) {
    return {kind: 'heading'};
  }

  return {kind: 'paragraph'};
}

function groupLinesVertically(
  lines: OcrLineInput[],
  medianLineH: number,
  column: number,
  isSidebarColumn: boolean,
  idPrefix: string
): OcrStructuredBlock[] {
  if (lines.length === 0) return [];
  const sorted = [...lines].sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
  const clusters: OcrLineInput[][] = [];
  let cur: OcrLineInput[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = cur[cur.length - 1];
    const next = sorted[i];
    const gapY = next.bbox.y0 - prev.bbox.y1;
    const prevH = Math.max(8, prev.bbox.y1 - prev.bbox.y0);
    const nextH = Math.max(8, next.bbox.y1 - next.bbox.y0);
    const bigHeightJump = nextH > prevH * 1.28 || prevH > nextH * 1.28;
    const listBreak = LIST_PREFIX_RE.test(next.text) && !LIST_PREFIX_RE.test(prev.text);

    if (gapY > medianLineH * 1.15 || bigHeightJump || listBreak) {
      clusters.push(cur);
      cur = [next];
    } else {
      cur.push(next);
    }
  }
  clusters.push(cur);

  return clusters.map((cluster, idx) => {
    const {kind, tableRows} = classifyCluster(cluster, medianLineH, isSidebarColumn);
    const words = cluster.flatMap((l) => l.words);
    const bbox = mergeBboxes(cluster.map((l) => l.bbox));
    const confidence = Math.round(
      cluster.reduce((acc, l) => acc + l.confidence, 0) / Math.max(1, cluster.length)
    );
    const text =
      kind === 'list' || kind === 'table' || kind === 'sidebar'
        ? cluster.map((l) => l.text).join('\n')
        : cluster.map((l) => l.text).join(' ');
    return {
      id: `${idPrefix}-c${column}-b${idx}`,
      kind,
      text: text.trim(),
      bbox,
      confidence,
      words,
      column,
      ignored: false,
      tableRows,
    };
  });
}

/**
 * Segments OCR lines into structured blocks using XY-cut:
 * 1. Pull out full-width banner/header lines above the multi-column split.
 * 2. Detect vertical column gutters via X-projection.
 * 3. Tag narrow edge columns (< 36% page width next to a >= 48% main column) as `sidebar`.
 * 4. Emit reading order: full-width top -> main columns left-to-right -> sidebars -> full-width bottom.
 */
export function segmentLinesIntoStructuredBlocks(
  lines: OcrLineInput[],
  pageWidth: number,
  pageHeight: number,
  idPrefix = 'ocr'
): OcrStructuredBlock[] {
  const clean = lines.filter((l) => l.text.trim().length > 0);
  if (clean.length === 0) return [];

  const safeW = Math.max(1, pageWidth || Math.max(...clean.map((l) => l.bbox.x1)));
  const safeH = Math.max(1, pageHeight || Math.max(...clean.map((l) => l.bbox.y1)));
  const medianLineH = Math.max(
    10,
    median(clean.map((l) => Math.max(4, l.bbox.y1 - l.bbox.y0)), Math.round(safeH * 0.025))
  );

  // Separate full-width spanning lines (banners/titles/footers) from column body lines
  const minX = Math.min(...clean.map((l) => l.bbox.x0));
  const maxX = Math.max(...clean.map((l) => l.bbox.x1));
  const gutter = findVerticalGutter(clean, minX, maxX);

  if (!gutter) {
    return groupLinesVertically(clean, medianLineH, 0, false, idPrefix);
  }

  const spanningLines: OcrLineInput[] = [];
  const leftLines: OcrLineInput[] = [];
  const rightLines: OcrLineInput[] = [];
  const bodySpan = Math.max(1, maxX - minX);

  for (const l of clean) {
    const lw = l.bbox.x1 - l.bbox.x0;
    const mid = (l.bbox.x0 + l.bbox.x1) / 2;
    if (lw > bodySpan * 0.72) {
      spanningLines.push(l);
    } else if (mid < gutter.splitX) {
      leftLines.push(l);
    } else {
      rightLines.push(l);
    }
  }

  const minColY = Math.min(...[...leftLines, ...rightLines].map((l) => l.bbox.y0));
  const topBanners = spanningLines.filter((l) => l.bbox.y1 <= minColY + medianLineH * 0.6);
  const bottomBanners = spanningLines.filter((l) => !topBanners.includes(l));

  // Detect sidebar / infobox: one column narrow (< 36% page width) beside wide main column (>= 48%)
  const leftW = Math.max(...leftLines.map((l) => l.bbox.x1)) - Math.min(...leftLines.map((l) => l.bbox.x0));
  const rightW = Math.max(...rightLines.map((l) => l.bbox.x1)) - Math.min(...rightLines.map((l) => l.bbox.x0));
  const leftIsSidebar = leftW < safeW * 0.36 && rightW >= safeW * 0.48;
  const rightIsSidebar = rightW < safeW * 0.36 && leftW >= safeW * 0.48;

  const topBlocks = groupLinesVertically(topBanners, medianLineH, 0, false, `${idPrefix}-top`);
  const leftBlocks = groupLinesVertically(leftLines, medianLineH, 0, leftIsSidebar, `${idPrefix}-L`);
  const rightBlocks = groupLinesVertically(rightLines, medianLineH, 1, rightIsSidebar, `${idPrefix}-R`);
  const bottomBlocks = groupLinesVertically(bottomBanners, medianLineH, 0, false, `${idPrefix}-bot`);

  // Reading order: top -> main column(s) -> sidebar(s) -> bottom
  const mainBlocks = [
    ...(!leftIsSidebar ? leftBlocks : []),
    ...(!rightIsSidebar ? rightBlocks : []),
  ];
  const sidebarBlocks = [
    ...(leftIsSidebar ? leftBlocks : []),
    ...(rightIsSidebar ? rightBlocks : []),
  ];

  return [...topBlocks, ...mainBlocks, ...sidebarBlocks, ...bottomBlocks];
}

/* ========================= Block Editing Operations ========================= */

export function updateBlockText(
  blocks: OcrStructuredBlock[],
  id: string,
  text: string
): OcrStructuredBlock[] {
  return blocks.map((b) => (b.id === id ? {...b, text} : b));
}

export function updateBlockKind(
  blocks: OcrStructuredBlock[],
  id: string,
  kind: OcrStructuredBlockKind
): OcrStructuredBlock[] {
  return blocks.map((b) => (b.id === id ? {...b, kind} : b));
}

export function toggleBlockIgnored(
  blocks: OcrStructuredBlock[],
  id: string
): OcrStructuredBlock[] {
  return blocks.map((b) => (b.id === id ? {...b, ignored: !b.ignored} : b));
}

export function mergeAdjacentBlocks(
  blocks: OcrStructuredBlock[],
  idA: string,
  idB: string
): OcrStructuredBlock[] {
  const idxA = blocks.findIndex((b) => b.id === idA);
  const idxB = blocks.findIndex((b) => b.id === idB);
  if (idxA === -1 || idxB === -1 || idxA === idxB) return blocks;
  const first = Math.min(idxA, idxB);
  const second = Math.max(idxA, idxB);
  const a = blocks[first];
  const b = blocks[second];
  const merged: OcrStructuredBlock = {
    ...a,
    text: `${a.text}\n${b.text}`.trim(),
    bbox: mergeBboxes([a.bbox, b.bbox]),
    confidence: Math.round((a.confidence + b.confidence) / 2),
    words: [...a.words, ...b.words],
    ignored: a.ignored && b.ignored,
  };
  const next = blocks.slice();
  next.splice(first, 1, merged);
  next.splice(second, 1);
  return next;
}

export function splitBlock(
  blocks: OcrStructuredBlock[],
  id: string,
  splitAtChar?: number
): OcrStructuredBlock[] {
  const idx = blocks.findIndex((b) => b.id === id);
  if (idx === -1) return blocks;
  const target = blocks[idx];
  const pos =
    typeof splitAtChar === 'number' && splitAtChar > 0 && splitAtChar < target.text.length
      ? splitAtChar
      : Math.floor(target.text.length / 2);
  const part1 = target.text.slice(0, pos).trim();
  const part2 = target.text.slice(pos).trim();
  if (!part1 || !part2) return blocks;

  const midY = Math.round((target.bbox.y0 + target.bbox.y1) / 2);
  const firstBlock: OcrStructuredBlock = {
    ...target,
    text: part1,
    bbox: {...target.bbox, y1: Math.max(target.bbox.y0 + 1, midY)},
  };
  const secondBlock: OcrStructuredBlock = {
    ...target,
    id: `${target.id}-s${Date.now().toString(36).slice(-3)}`,
    kind: target.kind === 'heading' ? 'paragraph' : target.kind,
    text: part2,
    bbox: {...target.bbox, y0: Math.min(target.bbox.y1 - 1, midY)},
    words: [],
  };
  const next = blocks.slice();
  next.splice(idx, 1, firstBlock, secondBlock);
  return next;
}

export function moveBlock(
  blocks: OcrStructuredBlock[],
  id: string,
  delta: -1 | 1
): OcrStructuredBlock[] {
  const idx = blocks.findIndex((b) => b.id === id);
  const target = idx + delta;
  if (idx === -1 || target < 0 || target >= blocks.length) return blocks;
  const next = blocks.slice();
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

export function deleteBlock(
  blocks: OcrStructuredBlock[],
  id: string
): OcrStructuredBlock[] {
  return blocks.filter((b) => b.id !== id);
}

/** Heuristic script detection from recognized text to verify language match. */
export function detectScriptLanguageHint(text: string): 'eng' | 'hin' | 'eng+hin' {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[A-Za-z]/.test(text);
  if (hasDevanagari && hasLatin) return 'eng+hin';
  if (hasDevanagari) return 'hin';
  return 'eng';
}
