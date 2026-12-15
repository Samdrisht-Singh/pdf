/**
 * One-Click Highlights → Structured Note Engine (Run 5C — ₹0, rule-based, zero AI).
 *
 * Maps highlight colours (across all 12 curated highlighter swatches + arbitrary custom hex)
 * to Run 4 structured NoteBlocks with clickable `[[p.N]]` citations:
 *   - Blue   → Definition callout
 *   - Purple → Formula / Theorem callout
 *   - Red    → Exam Trap / Mistake callout
 *   - Yellow → Key bullets (bulleted paragraph or checklist)
 *   - Green  → Worked Example callout
 *   - Other  → Summary / Exam Important callout
 */
import {createNoteBlock} from './noteBlocksEngine';
import type {
  CalloutKind,
  NoteBlock,
  PdfAnnotation,
} from '../types/document';

export type HighlightColorBucket =
  | 'blue'
  | 'purple'
  | 'red'
  | 'yellow'
  | 'green'
  | 'other';

export interface HighlightRuleMapping {
  bucket: HighlightColorBucket;
  sectionTitle: string;
  blockType: 'callout' | 'paragraph';
  calloutKind?: CalloutKind;
  calloutTitle?: string;
}

export const HIGHLIGHT_COLOR_RULES: Record<
  HighlightColorBucket,
  HighlightRuleMapping
> = {
  blue: {
    bucket: 'blue',
    sectionTitle: 'Definitions',
    blockType: 'callout',
    calloutKind: 'definition',
    calloutTitle: 'Definition',
  },
  purple: {
    bucket: 'purple',
    sectionTitle: 'Formulas & Theorems',
    blockType: 'callout',
    calloutKind: 'formula',
    calloutTitle: 'Formula / Theorem',
  },
  red: {
    bucket: 'red',
    sectionTitle: 'Exam Traps & Mistakes',
    blockType: 'callout',
    calloutKind: 'mistake',
    calloutTitle: 'Exam Trap',
  },
  yellow: {
    bucket: 'yellow',
    sectionTitle: 'Key Points',
    blockType: 'paragraph',
  },
  green: {
    bucket: 'green',
    sectionTitle: 'Worked Examples',
    blockType: 'callout',
    calloutKind: 'example',
    calloutTitle: 'Worked Example',
  },
  other: {
    bucket: 'other',
    sectionTitle: 'Exam Important & Summary',
    blockType: 'callout',
    calloutKind: 'exam',
    calloutTitle: 'Exam Important',
  },
};

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#FACC15').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [250, 204, 21];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): {h: number; s: number; l: number} {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return {h, s, l};
}

/** Classify any highlight hex colour into a deterministic rule-based study bucket. */
export function classifyHighlightColor(hex: string): HighlightColorBucket {
  const [r, g, b] = parseHexToRgb(hex);
  const {h, s} = rgbToHsl(r, g, b);
  if (s < 0.12) return 'other';
  // Red / Coral / Rose: 0..18 or 335..360
  if (h <= 18 || h >= 335) return 'red';
  // Yellow / Amber / Gold: 35..72
  if (h >= 35 && h <= 72) return 'yellow';
  // Green / Mint / Emerald / Teal: 73..172
  if (h >= 73 && h <= 172) return 'green';
  // Blue / Sky / Cyan / Indigo: 173..252
  if (h >= 173 && h <= 252) return 'blue';
  // Purple / Violet / Magenta / Lavender: 253..334
  if (h >= 253 && h <= 334) return 'purple';
  return 'other';
}

export interface HighlightsToNoteResult {
  title: string;
  blocks: NoteBlock[];
  highlightCount: number;
  bucketCounts: Record<HighlightColorBucket, number>;
}

/**
 * Converts PDF highlights into an organized Run 4 NoteBlock list (rule-based, zero AI).
 * Every highlight includes a clickable `[[p.N]]` citation.
 */
export function buildStructuredNoteFromHighlights(opts: {
  docName: string;
  annotations: PdfAnnotation[];
  groupBy?: 'colour' | 'page';
}): HighlightsToNoteResult {
  const {docName, annotations, groupBy = 'colour'} = opts;
  const highlights = annotations
    .filter(
      (a) =>
        !a.deleted &&
        a.tool === 'highlight' &&
        Boolean((a.selectedText || a.text || a.comment || '').trim())
    )
    .sort((a, b) => a.pageNumber - b.pageNumber || a.y - b.y);

  const bucketCounts: Record<HighlightColorBucket, number> = {
    blue: 0,
    purple: 0,
    red: 0,
    yellow: 0,
    green: 0,
    other: 0,
  };

  const cleanDoc = (docName || 'Document').replace(/\.pdf$/i, '');
  const title = `${cleanDoc} — Structured Highlights`;
  const blocks: NoteBlock[] = [
    createNoteBlock('h1', {text: title}),
  ];

  if (highlights.length === 0) {
    blocks.push(
      createNoteBlock('paragraph', {
        text: 'No text highlights found yet. Highlight passages in blue (Definitions), purple (Formulas), red (Exam traps), yellow (Key bullets), or green (Examples) and click again.',
      })
    );
    return {title, blocks, highlightCount: 0, bucketCounts};
  }

  const getBodyText = (ann: PdfAnnotation) => {
    const main = (ann.selectedText || ann.text || '').replace(/\s+/g, ' ').trim();
    const note = ann.comment?.trim();
    const cite = `[[p.${ann.pageNumber}]]`;
    return note ? `${main} — *Note: ${note}* ${cite}` : `${main} ${cite}`;
  };

  if (groupBy === 'page') {
    const byPage = new Map<number, PdfAnnotation[]>();
    for (const h of highlights) {
      const b = classifyHighlightColor(h.color);
      bucketCounts[b] += 1;
      const list = byPage.get(h.pageNumber) ?? [];
      list.push(h);
      byPage.set(h.pageNumber, list);
    }
    for (const [pageNum, items] of byPage.entries()) {
      blocks.push(createNoteBlock('h2', {text: `Page ${pageNum}`}));
      const yellowBullets: string[] = [];
      for (const ann of items) {
        const bucket = classifyHighlightColor(ann.color);
        const rule = HIGHLIGHT_COLOR_RULES[bucket];
        if (bucket === 'yellow') {
          yellowBullets.push(`• ${getBodyText(ann)}`);
        } else {
          if (yellowBullets.length > 0) {
            blocks.push(createNoteBlock('paragraph', {text: yellowBullets.join('\n')}));
            yellowBullets.length = 0;
          }
          blocks.push({
            ...createNoteBlock('callout', {
              calloutKind: rule.calloutKind ?? 'summary',
              text: getBodyText(ann),
            }),
            calloutTitle: `${rule.calloutTitle ?? 'Note'} · p.${ann.pageNumber}`,
          });
        }
      }
      if (yellowBullets.length > 0) {
        blocks.push(createNoteBlock('paragraph', {text: yellowBullets.join('\n')}));
      }
    }
  } else {
    const grouped: Record<HighlightColorBucket, PdfAnnotation[]> = {
      blue: [],
      purple: [],
      red: [],
      yellow: [],
      green: [],
      other: [],
    };
    for (const ann of highlights) {
      const bucket = classifyHighlightColor(ann.color);
      bucketCounts[bucket] += 1;
      grouped[bucket].push(ann);
    }

    const order: HighlightColorBucket[] = [
      'blue',
      'purple',
      'yellow',
      'green',
      'red',
      'other',
    ];

    for (const bucket of order) {
      const items = grouped[bucket];
      if (items.length === 0) continue;
      const rule = HIGHLIGHT_COLOR_RULES[bucket];
      blocks.push(createNoteBlock('h2', {text: rule.sectionTitle}));

      if (bucket === 'yellow') {
        const bullets = items.map((ann) => `• ${getBodyText(ann)}`).join('\n');
        blocks.push(createNoteBlock('paragraph', {text: bullets}));
      } else {
        for (const ann of items) {
          blocks.push({
            ...createNoteBlock('callout', {
              calloutKind: rule.calloutKind ?? 'summary',
              text: getBodyText(ann),
            }),
            calloutTitle: `${rule.calloutTitle ?? rule.sectionTitle} · p.${ann.pageNumber}`,
          });
        }
      }
    }
  }

  return {
    title,
    blocks,
    highlightCount: highlights.length,
    bucketCounts,
  };
}
