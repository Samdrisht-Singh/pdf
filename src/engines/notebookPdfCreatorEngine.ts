import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import type {
  PageSizeKey,
  SketchStroke,
  StudyNotebook,
} from '../types/document';
import {
  BUILTIN_TEMPLATES,
  type BuiltinTemplateId,
  type TemplateDefinition,
} from './templatesEngine';

export type PaperTemplateId =
  | 'blank'
  | 'ruled'
  | 'double-line'
  | 'four-line'
  | 'grid'
  | 'graph'
  | 'dotted'
  | 'school-copy'
  | 'visual-cornell'
  | 'visual-sketch';

export type NotebookPdfTemplateId = PaperTemplateId | BuiltinTemplateId;

export type NotebookOrientation = 'portrait' | 'landscape';
export type NotebookPageSize = Exclude<PageSizeKey, 'Fit'>;

export interface NotebookTemplateOption {
  id: NotebookPdfTemplateId;
  name: string;
  group: 'paper' | 'featured' | 'templates';
  tagline: string;
}

export const NOTEBOOK_TEMPLATE_OPTIONS: NotebookTemplateOption[] = [
  // Paper Styles
  {
    id: 'ruled',
    name: 'Single-Line Ruled',
    group: 'paper',
    tagline: 'Clean college-ruled horizontal lines with left margin',
  },
  {
    id: 'school-copy',
    name: 'Indian School Copy (Register)',
    group: 'paper',
    tagline: 'Warm cream paper, blue lines, double red margin & Date/Page box',
  },
  {
    id: 'double-line',
    name: 'Double-Line (Hindi Copy)',
    group: 'paper',
    tagline: 'Paired horizontal guide lines for Hindi & clean handwriting',
  },
  {
    id: 'four-line',
    name: 'Four-Line (English Copy)',
    group: 'paper',
    tagline: 'Classic 4-line red & blue handwriting grid with margin',
  },
  {
    id: 'grid',
    name: 'Square Grid (Maths)',
    group: 'paper',
    tagline: 'Crisp maths squares for equations & diagrams',
  },
  {
    id: 'graph',
    name: 'Graph Paper (5×5 mm)',
    group: 'paper',
    tagline: 'Scientific major/minor 5×5 graph sheet for plots & physics',
  },
  {
    id: 'dotted',
    name: 'Dot Grid',
    group: 'paper',
    tagline: 'Subtle bullet-journal dots for flexible layouts',
  },
  {
    id: 'blank',
    name: 'Blank Paper',
    group: 'paper',
    tagline: 'Clean unlined white sheet for freehand notes & sketches',
  },
  // Featured Visual Study Layouts
  {
    id: 'visual-cornell',
    name: 'Visual Cornell Notebook',
    group: 'featured',
    tagline: 'Name/Date/Subject/Topic header, 2.5":6" Cue & Notes columns + Summary',
  },
  {
    id: 'visual-sketch',
    name: 'Visual Sketch / Freeform',
    group: 'featured',
    tagline: 'Framed drawing & diagramming canvas with subtle guide dots',
  },
  // All 17 Built-in Study Templates
  ...BUILTIN_TEMPLATES.map((tpl) => ({
    id: tpl.id as BuiltinTemplateId,
    name: tpl.name,
    group: 'templates' as const,
    tagline: tpl.tagline,
  })),
];

export interface NotebookPdfConfig {
  title: string;
  templateId: NotebookPdfTemplateId;
  pageSize: NotebookPageSize;
  orientation: NotebookOrientation;
  pageCount: number; // 1..50
  includeCoverPage?: boolean;
  subject?: string;
  ownerName?: string;
}

export interface AppendNotebookPageOptions {
  templateId: NotebookPdfTemplateId;
  pageSize?: NotebookPageSize;
  orientation?: NotebookOrientation;
  count?: number; // 1..20
  afterPageNumber?: number; // 1-based; omit to append at end
  pageLabel?: string;
}

function safePdfText(input: string): string {
  return (input || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hexToRgb(hex: string) {
  const clean = (hex || '#1E293B').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return rgb(0.12, 0.16, 0.23);
  return rgb(
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255
  );
}

export function resolvePageDimensions(
  size: NotebookPageSize,
  orientation: NotebookOrientation
): [number, number] {
  const base =
    size === 'Letter'
      ? PageSizes.Letter
      : size === 'Legal'
        ? PageSizes.Legal
        : PageSizes.A4;
  return orientation === 'landscape' ? [base[1], base[0]] : [base[0], base[1]];
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const out: string[] = [];
  const paragraphs = (text || '').split(/\r?\n/);
  for (const rawPara of paragraphs) {
    const para = safePdfText(rawPara);
    if (!para) {
      out.push('');
      continue;
    }
    const words = para.split(' ');
    let cur = '';
    for (const w of words) {
      const candidate = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        cur = candidate;
      } else {
        if (cur) out.push(cur);
        cur = w;
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

function drawCoverPage(
  page: PDFPage,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  opts: {title: string; subject: string; ownerName: string; templateName: string}
): void {
  const {width, height} = page.getSize();
  // Warm cream notebook cover sheet
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.988, 0.976, 0.945),
  });

  // Left spine accent band
  const spineW = Math.max(26, width * 0.055);
  page.drawRectangle({
    x: 0,
    y: 0,
    width: spineW,
    height,
    color: rgb(0.85, 0.19, 0.145),
  });

  // Inner editorial frame
  const frameX = spineW + 28;
  const frameW = width - frameX - 28;
  const frameY = 36;
  const frameH = height - 72;
  page.drawRectangle({
    x: frameX,
    y: frameY,
    width: frameW,
    height: frameH,
    borderColor: rgb(0.82, 0.78, 0.7),
    borderWidth: 1.2,
  });

  // Center nameplate box
  const boxW = Math.min(frameW - 48, 390);
  const boxH = 220;
  const boxX = frameX + (frameW - boxW) / 2;
  const boxY = height * 0.52 - boxH / 2;

  page.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxW,
    height: boxH,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.85, 0.19, 0.145),
    borderWidth: 1.5,
  });

  page.drawRectangle({
    x: boxX,
    y: boxY + boxH - 10,
    width: boxW,
    height: 10,
    color: rgb(0.85, 0.19, 0.145),
  });

  const titleLines = wrapText(
    opts.title || 'Study Notebook',
    fontBold,
    22,
    boxW - 36
  ).slice(0, 2);
  let titleY = boxY + boxH - 52;
  for (const line of titleLines) {
    const tw = fontBold.widthOfTextAtSize(line, 22);
    page.drawText(line, {
      x: boxX + (boxW - tw) / 2,
      y: titleY,
      size: 22,
      font: fontBold,
      color: rgb(0.08, 0.11, 0.16),
    });
    titleY -= 28;
  }

  // Subject & Name lines
  const subjectText = safePdfText(opts.subject || 'General Study');
  const ownerText = safePdfText(opts.ownerName || '');
  const metaY = boxY + 86;

  page.drawText('SUBJECT', {
    x: boxX + 24,
    y: metaY + 12,
    size: 8,
    font: fontBold,
    color: rgb(0.45, 0.5, 0.58),
  });
  page.drawText(subjectText, {
    x: boxX + 24,
    y: metaY - 4,
    size: 12,
    font: fontRegular,
    color: rgb(0.12, 0.16, 0.23),
  });
  page.drawLine({
    start: {x: boxX + 24, y: metaY - 10},
    end: {x: boxX + boxW - 24, y: metaY - 10},
    thickness: 0.7,
    color: rgb(0.85, 0.87, 0.9),
  });

  if (ownerText) {
    page.drawText('NAME', {
      x: boxX + 24,
      y: metaY - 30,
      size: 8,
      font: fontBold,
      color: rgb(0.45, 0.5, 0.58),
    });
    page.drawText(ownerText, {
      x: boxX + 24,
      y: metaY - 46,
      size: 11.5,
      font: fontRegular,
      color: rgb(0.12, 0.16, 0.23),
    });
    page.drawLine({
      start: {x: boxX + 24, y: metaY - 52},
      end: {x: boxX + boxW - 24, y: metaY - 52},
      thickness: 0.7,
      color: rgb(0.85, 0.87, 0.9),
    });
  }

  // Quiet bottom layout caption
  const badge = safePdfText(`Layout: ${opts.templateName}`);
  const bw = fontRegular.widthOfTextAtSize(badge, 9.5);
  page.drawText(badge, {
    x: frameX + (frameW - bw) / 2,
    y: frameY + 24,
    size: 9.5,
    font: fontRegular,
    color: rgb(0.42, 0.47, 0.55),
  });
}

function drawRuledLines(
  page: PDFPage,
  width: number,
  height: number,
  opts: {
    topY: number;
    bottomY: number;
    leftX: number;
    rightX: number;
    step: number;
    color: ReturnType<typeof rgb>;
    opacity?: number;
  }
): void {
  for (let y = opts.topY; y >= opts.bottomY; y -= opts.step) {
    page.drawLine({
      start: {x: opts.leftX, y},
      end: {x: opts.rightX, y},
      thickness: 0.5,
      color: opts.color,
      opacity: opts.opacity ?? 0.55,
    });
  }
}

function drawPaperTemplate(
  page: PDFPage,
  templateId: PaperTemplateId,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  pageNumberLabel?: string
): void {
  const {width, height} = page.getSize();

  if (templateId === 'blank') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(1, 1, 1)});
  } else if (templateId === 'ruled') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(1, 1, 1)});
    const marginX = Math.max(54, width * 0.11);
    const headerY = height - 62;
    page.drawLine({
      start: {x: 0, y: headerY},
      end: {x: width, y: headerY},
      thickness: 0.9,
      color: rgb(0.84, 0.27, 0.27),
      opacity: 0.65,
    });
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: height},
      thickness: 0.85,
      color: rgb(0.84, 0.27, 0.27),
      opacity: 0.55,
    });
    drawRuledLines(page, width, height, {
      topY: headerY - 22,
      bottomY: 36,
      leftX: 0,
      rightX: width,
      step: 22,
      color: rgb(0.55, 0.68, 0.84),
      opacity: 0.55,
    });
  } else if (templateId === 'school-copy') {
    // Classic Indian School Copy / Register look: cream paper, double red header & left margin, blue lines
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(0.992, 0.976, 0.925),
    });
    const marginX = Math.max(62, width * 0.125);
    const headerY = height - 66;
    // Double red header lines
    page.drawLine({
      start: {x: 0, y: headerY},
      end: {x: width, y: headerY},
      thickness: 0.85,
      color: rgb(0.82, 0.2, 0.2),
      opacity: 0.72,
    });
    page.drawLine({
      start: {x: 0, y: headerY - 3},
      end: {x: width, y: headerY - 3},
      thickness: 0.65,
      color: rgb(0.82, 0.2, 0.2),
      opacity: 0.55,
    });
    // Double red vertical left margin
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: height},
      thickness: 0.85,
      color: rgb(0.82, 0.2, 0.2),
      opacity: 0.72,
    });
    page.drawLine({
      start: {x: marginX + 3, y: 0},
      end: {x: marginX + 3, y: height},
      thickness: 0.65,
      color: rgb(0.82, 0.2, 0.2),
      opacity: 0.55,
    });
    // Date / Page box in top-right corner
    const boxW = 92;
    const boxH = 32;
    page.drawRectangle({
      x: width - boxW - 22,
      y: height - boxH - 18,
      width: boxW,
      height: boxH,
      borderColor: rgb(0.82, 0.2, 0.2),
      borderWidth: 0.75,
    });
    page.drawLine({
      start: {x: width - boxW - 22, y: height - 34},
      end: {x: width - 22, y: height - 34},
      thickness: 0.55,
      color: rgb(0.82, 0.2, 0.2),
      opacity: 0.6,
    });
    page.drawText('Date:', {
      x: width - boxW - 18,
      y: height - 29,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.65, 0.18, 0.18),
    });
    page.drawText('Page:', {
      x: width - boxW - 18,
      y: height - 45,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.65, 0.18, 0.18),
    });
    drawRuledLines(page, width, height, {
      topY: headerY - 24,
      bottomY: 32,
      leftX: 0,
      rightX: width,
      step: 22,
      color: rgb(0.42, 0.62, 0.84),
      opacity: 0.58,
    });
  } else if (templateId === 'double-line') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(0.996, 0.99, 0.965)});
    const marginX = Math.max(58, width * 0.115);
    const headerY = height - 62;
    page.drawLine({
      start: {x: 0, y: headerY},
      end: {x: width, y: headerY},
      thickness: 0.9,
      color: rgb(0.82, 0.22, 0.22),
      opacity: 0.7,
    });
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: height},
      thickness: 0.85,
      color: rgb(0.82, 0.22, 0.22),
      opacity: 0.65,
    });
    const bandStep = 28;
    const innerGap = 11;
    for (let y = headerY - 22; y >= 36; y -= bandStep) {
      page.drawLine({
        start: {x: 0, y},
        end: {x: width, y},
        thickness: 0.55,
        color: rgb(0.42, 0.62, 0.84),
        opacity: 0.62,
      });
      page.drawLine({
        start: {x: 0, y: y - innerGap},
        end: {x: width, y: y - innerGap},
        thickness: 0.55,
        color: rgb(0.42, 0.62, 0.84),
        opacity: 0.62,
      });
    }
  } else if (templateId === 'four-line') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(0.998, 0.994, 0.98)});
    const marginX = Math.max(58, width * 0.115);
    const headerY = height - 62;
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: height},
      thickness: 0.85,
      color: rgb(0.82, 0.22, 0.22),
      opacity: 0.65,
    });
    const rowStep = 34;
    const g = 7.5;
    for (let y = headerY - 14; y >= 44; y -= rowStep) {
      // Top red ascender line
      page.drawLine({start: {x: 0, y}, end: {x: width, y}, thickness: 0.55, color: rgb(0.84, 0.28, 0.28), opacity: 0.6});
      // Middle two blue x-height lines
      page.drawLine({start: {x: 0, y: y - g}, end: {x: width, y: y - g}, thickness: 0.55, color: rgb(0.38, 0.58, 0.84), opacity: 0.65});
      page.drawLine({start: {x: 0, y: y - g * 2}, end: {x: width, y: y - g * 2}, thickness: 0.55, color: rgb(0.38, 0.58, 0.84), opacity: 0.65});
      // Bottom red descender line
      page.drawLine({start: {x: 0, y: y - g * 3}, end: {x: width, y: y - g * 3}, thickness: 0.55, color: rgb(0.84, 0.28, 0.28), opacity: 0.6});
    }
  } else if (templateId === 'grid') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(1, 1, 1)});
    const step = 18;
    const gridColor = rgb(0.68, 0.76, 0.85);
    for (let y = height - 24; y >= 24; y -= step) {
      page.drawLine({
        start: {x: 24, y},
        end: {x: width - 24, y},
        thickness: 0.45,
        color: gridColor,
        opacity: 0.55,
      });
    }
    for (let x = 24; x <= width - 24; x += step) {
      page.drawLine({
        start: {x, y: 24},
        end: {x, y: height - 24},
        thickness: 0.45,
        color: gridColor,
        opacity: 0.55,
      });
    }
  } else if (templateId === 'graph') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(0.992, 1, 0.992)});
    const minor = 6;
    const majorEvery = 5;
    const pad = 24;
    let xi = 0;
    for (let x = pad; x <= width - pad; x += minor, xi++) {
      const isMajor = xi % majorEvery === 0;
      page.drawLine({
        start: {x, y: pad},
        end: {x, y: height - pad},
        thickness: isMajor ? 0.65 : 0.25,
        color: rgb(0.28, 0.64, 0.44),
        opacity: isMajor ? 0.55 : 0.26,
      });
    }
    let yi = 0;
    for (let y = pad; y <= height - pad; y += minor, yi++) {
      const isMajor = yi % majorEvery === 0;
      page.drawLine({
        start: {x: pad, y},
        end: {x: width - pad, y},
        thickness: isMajor ? 0.65 : 0.25,
        color: rgb(0.28, 0.64, 0.44),
        opacity: isMajor ? 0.55 : 0.26,
      });
    }
  } else if (templateId === 'dotted') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(1, 1, 1)});
    const step = 18;
    const dotColor = rgb(0.55, 0.62, 0.7);
    for (let y = height - 28; y >= 28; y -= step) {
      for (let x = 28; x <= width - 28; x += step) {
        page.drawCircle({
          x,
          y,
          size: 0.85,
          color: dotColor,
          opacity: 0.6,
        });
      }
    }
  } else if (templateId === 'visual-cornell') {
    // Visual Cornell Notebook: Name/Date/Subject/Topic header, exact 2.5":6" Cue:Notes split, bottom Summary
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(0.996, 0.992, 0.975),
    });

    const m = 28;
    const innerW = width - m * 2;
    const headerH = 66;
    const summaryH = Math.max(108, Math.round(height * 0.16));
    const headerBottomY = height - m - headerH;
    const summaryTopY = m + summaryH;
    // Exact 2.5 : 6 ratio (2.5 / 8.5 = 29.41%)
    const cueW = innerW * (2.5 / 8.5);
    const dividerX = m + cueW;

    const borderCol = rgb(0.24, 0.3, 0.4);
    const accentCol = rgb(0.84, 0.2, 0.16);
    const lineCol = rgb(0.65, 0.72, 0.8);

    // Outer frame
    page.drawRectangle({
      x: m,
      y: m,
      width: innerW,
      height: height - m * 2,
      borderColor: borderCol,
      borderWidth: 1.1,
    });

    // Header band fill + bottom line
    page.drawRectangle({
      x: m,
      y: headerBottomY,
      width: innerW,
      height: headerH,
      color: rgb(0.975, 0.96, 0.92),
    });
    page.drawLine({
      start: {x: m, y: headerBottomY},
      end: {x: width - m, y: headerBottomY},
      thickness: 1.2,
      color: accentCol,
    });
    // Mid-header horizontal split
    const midHeaderY = headerBottomY + headerH / 2;
    page.drawLine({
      start: {x: m, y: midHeaderY},
      end: {x: width - m, y: midHeaderY},
      thickness: 0.6,
      color: lineCol,
    });
    // Mid-header vertical split
    const midHeaderX = m + innerW * 0.56;
    page.drawLine({
      start: {x: midHeaderX, y: headerBottomY},
      end: {x: midHeaderX, y: height - m},
      thickness: 0.6,
      color: lineCol,
    });

    page.drawText('TOPIC:', {
      x: m + 8,
      y: height - m - 14,
      size: 7.5,
      font: fontBold,
      color: accentCol,
    });
    page.drawText('NAME:', {
      x: midHeaderX + 8,
      y: height - m - 14,
      size: 7.5,
      font: fontBold,
      color: accentCol,
    });
    page.drawText('SUBJECT / CLASS:', {
      x: m + 8,
      y: midHeaderY - 13,
      size: 7.5,
      font: fontBold,
      color: accentCol,
    });
    page.drawText('DATE:', {
      x: midHeaderX + 8,
      y: midHeaderY - 13,
      size: 7.5,
      font: fontBold,
      color: accentCol,
    });

    // Column heading strip
    const subHeadH = 20;
    const bodyTopY = headerBottomY - subHeadH;
    page.drawLine({
      start: {x: m, y: bodyTopY},
      end: {x: width - m, y: bodyTopY},
      thickness: 0.75,
      color: borderCol,
    });
    page.drawText('CUES & QUESTIONS (2.5")', {
      x: m + 8,
      y: bodyTopY + 6,
      size: 7.5,
      font: fontBold,
      color: rgb(0.24, 0.3, 0.4),
    });
    page.drawText('NOTE-TAKING COLUMN (6")', {
      x: dividerX + 10,
      y: bodyTopY + 6,
      size: 7.5,
      font: fontBold,
      color: rgb(0.24, 0.3, 0.4),
    });

    // Vertical 2.5":6" divider
    page.drawLine({
      start: {x: dividerX, y: summaryTopY},
      end: {x: dividerX, y: headerBottomY},
      thickness: 1.15,
      color: accentCol,
    });

    // Ruled lines inside Notes & Cue body
    drawRuledLines(page, width, height, {
      topY: bodyTopY - 20,
      bottomY: summaryTopY + 12,
      leftX: m + 4,
      rightX: width - m - 4,
      step: 20,
      color: lineCol,
      opacity: 0.5,
    });

    // Summary horizontal divider & ruled lines
    page.drawLine({
      start: {x: m, y: summaryTopY},
      end: {x: width - m, y: summaryTopY},
      thickness: 1.2,
      color: accentCol,
    });
    page.drawText('SUMMARY', {
      x: m + 8,
      y: summaryTopY - 14,
      size: 8,
      font: fontBold,
      color: accentCol,
    });
    drawRuledLines(page, width, height, {
      topY: summaryTopY - 30,
      bottomY: m + 12,
      leftX: m + 6,
      rightX: width - m - 6,
      step: 19,
      color: lineCol,
      opacity: 0.45,
    });
  } else if (templateId === 'visual-sketch') {
    page.drawRectangle({x: 0, y: 0, width, height, color: rgb(1, 1, 1)});
    const m = 24;
    page.drawRectangle({
      x: m,
      y: m,
      width: width - m * 2,
      height: height - m * 2,
      borderColor: rgb(0.78, 0.82, 0.88),
      borderWidth: 0.9,
    });
    // Subtle corner title bar
    page.drawLine({
      start: {x: m, y: height - m - 26},
      end: {x: width - m, y: height - m - 26},
      thickness: 0.6,
      color: rgb(0.84, 0.87, 0.91),
    });
    page.drawText('SKETCH & DIAGRAM CANVAS', {
      x: m + 10,
      y: height - m - 17,
      size: 8,
      font: fontBold,
      color: rgb(0.42, 0.48, 0.56),
    });
    // Very faint dot grid inside canvas
    const step = 22;
    for (let y = height - m - 44; y >= m + 16; y -= step) {
      for (let x = m + 16; x <= width - m - 16; x += step) {
        page.drawCircle({
          x,
          y,
          size: 0.6,
          color: rgb(0.72, 0.77, 0.83),
          opacity: 0.45,
        });
      }
    }
  }

  if (pageNumberLabel) {
    const label = safePdfText(pageNumberLabel);
    const lw = fontRegular.widthOfTextAtSize(label, 8);
    page.drawText(label, {
      x: width - lw - 24,
      y: 12,
      size: 8,
      font: fontRegular,
      color: rgb(0.5, 0.55, 0.62),
    });
  }
}

function drawBuiltinStudyTemplate(
  page: PDFPage,
  def: TemplateDefinition,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  pageNumberLabel?: string
): void {
  const {width, height} = page.getSize();
  // Soft cream notebook sheet
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.996, 0.992, 0.976),
  });

  const inkCol = rgb(0.1, 0.14, 0.21);
  const accentCol = rgb(0.84, 0.2, 0.16);
  const lineCol = rgb(0.66, 0.73, 0.82);

  // Subtle horizontal background lines
  drawRuledLines(page, width, height, {
    topY: height - 30,
    bottomY: 22,
    leftX: 18,
    rightX: width - 18,
    step: 20,
    color: lineCol,
    opacity: 0.28,
  });

  // Template title header
  page.drawText(safePdfText(def.name.toUpperCase()), {
    x: 28,
    y: height - 18,
    size: 8.5,
    font: fontBold,
    color: accentCol,
  });

  const padTop = 28;
  const padBottom = 22;
  const usableH = height - padTop - padBottom;

  if (def.connectors) {
    for (const c of def.connectors) {
      const sx = c.x1 * width;
      const sy = height - padTop - c.y1 * usableH;
      const ex = c.x2 * width;
      const ey = height - padTop - c.y2 * usableH;
      page.drawLine({
        start: {x: sx, y: sy},
        end: {x: ex, y: ey},
        thickness: 1.1,
        color: accentCol,
        opacity: 0.75,
      });
      if (c.arrow) {
        const angle = Math.atan2(ey - sy, ex - sx);
        const headLen = 6;
        page.drawLine({
          start: {x: ex, y: ey},
          end: {
            x: ex - headLen * Math.cos(angle - Math.PI / 6),
            y: ey - headLen * Math.sin(angle - Math.PI / 6),
          },
          thickness: 1.1,
          color: accentCol,
        });
        page.drawLine({
          start: {x: ex, y: ey},
          end: {
            x: ex - headLen * Math.cos(angle + Math.PI / 6),
            y: ey - headLen * Math.sin(angle + Math.PI / 6),
          },
          thickness: 1.1,
          color: accentCol,
        });
      }
    }
  }

  for (const zone of def.zones) {
    const zx = zone.x * width;
    const zw = zone.w * width;
    const zh = zone.h * usableH;
    const zyTop = height - padTop - zone.y * usableH;
    const zyBottom = zyTop - zh;

    if (zone.shape === 'underline') {
      page.drawLine({
        start: {x: zx, y: zyBottom},
        end: {x: zx + zw, y: zyBottom},
        thickness: zone.accent ? 1.2 : 0.75,
        color: zone.accent ? accentCol : lineCol,
      });
    } else {
      page.drawRectangle({
        x: zx,
        y: zyBottom,
        width: zw,
        height: zh,
        borderColor: zone.accent ? accentCol : lineCol,
        borderWidth: zone.accent ? 1.15 : 0.85,
        color: zone.accent ? rgb(0.99, 0.97, 0.93) : undefined,
        opacity: zone.accent ? 0.55 : undefined,
      });
    }

    page.drawText(safePdfText(zone.label), {
      x: zx + 6,
      y: zyTop - 12,
      size: 8.5,
      font: fontBold,
      color: zone.accent ? accentCol : inkCol,
    });
  }

  if (pageNumberLabel) {
    const label = safePdfText(pageNumberLabel);
    const lw = fontRegular.widthOfTextAtSize(label, 8);
    page.drawText(label, {
      x: width - lw - 24,
      y: 10,
      size: 8,
      font: fontRegular,
      color: rgb(0.5, 0.55, 0.62),
    });
  }
}

function drawTemplateOnPage(
  page: PDFPage,
  templateId: NotebookPdfTemplateId,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  pageNumberLabel?: string
): void {
  const paperIds: PaperTemplateId[] = [
    'blank',
    'ruled',
    'double-line',
    'four-line',
    'grid',
    'graph',
    'dotted',
    'school-copy',
    'visual-cornell',
    'visual-sketch',
  ];
  if ((paperIds as string[]).includes(templateId)) {
    drawPaperTemplate(
      page,
      templateId as PaperTemplateId,
      fontRegular,
      fontBold,
      pageNumberLabel
    );
    return;
  }
  const tpl = BUILTIN_TEMPLATES.find((t) => t.id === templateId);
  if (tpl) {
    drawBuiltinStudyTemplate(page, tpl, fontRegular, fontBold, pageNumberLabel);
    return;
  }
  drawPaperTemplate(page, 'ruled', fontRegular, fontBold, pageNumberLabel);
}

/**
 * Generates a brand-new, crisp vector multi-page Notebook PDF 100% locally via @cantoo/pdf-lib.
 */
export async function createNotebookPdf(
  config: NotebookPdfConfig
): Promise<{bytes: Uint8Array; fileName: string; pageCount: number}> {
  const safeCount = Math.max(1, Math.min(50, Math.round(config.pageCount || 5)));
  const dims = resolvePageDimensions(config.pageSize, config.orientation);
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const cleanTitle = (config.title || 'My Notebook').trim() || 'My Notebook';
  const optMeta = NOTEBOOK_TEMPLATE_OPTIONS.find((o) => o.id === config.templateId);
  const templateName = optMeta?.name ?? 'Notebook';

  pdfDoc.setTitle(safePdfText(cleanTitle));
  pdfDoc.setCreator('FolioForge v1.0');

  if (config.includeCoverPage) {
    const coverPage = pdfDoc.addPage(dims);
    drawCoverPage(coverPage, fontRegular, fontBold, {
      title: cleanTitle,
      subject: config.subject || '',
      ownerName: config.ownerName || '',
      templateName,
    });
  }

  for (let i = 1; i <= safeCount; i++) {
    const page = pdfDoc.addPage(dims);
    drawTemplateOnPage(
      page,
      config.templateId,
      fontRegular,
      fontBold,
      `${i} / ${safeCount}`
    );
  }

  const bytes = await pdfDoc.save();
  const slug = cleanTitle
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim();
  const fileName = `${slug || 'Notebook'}.pdf`;

  return {
    bytes,
    fileName,
    pageCount: pdfDoc.getPageCount(),
  };
}

/**
 * Inserts or appends 1..20 pages of ANY paper style or built-in template into an existing PDF.
 * Enables mixed-template notebooks (e.g. Cornell p.1, Dot Grid p.2, Formula Sheet p.3).
 */
export async function appendTemplatePageToPdf(
  sourcePdfBytes: Uint8Array,
  options: AppendNotebookPageOptions
): Promise<{bytes: Uint8Array; pageCount: number; insertedAtPage: number}> {
  const pdfDoc = await PDFDocument.load(sourcePdfBytes, {ignoreEncryption: true});
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const count = Math.max(1, Math.min(20, Math.round(options.count ?? 1)));
  const existingCount = pdfDoc.getPageCount();

  // Match current page dimensions by default unless caller overrides size/orientation
  let dims: [number, number];
  if (options.pageSize) {
    dims = resolvePageDimensions(
      options.pageSize,
      options.orientation ?? 'portrait'
    );
  } else if (existingCount > 0) {
    const refIdx = Math.max(
      0,
      Math.min(existingCount - 1, (options.afterPageNumber ?? existingCount) - 1)
    );
    const refSize = pdfDoc.getPage(refIdx).getSize();
    dims =
      options.orientation === 'landscape'
        ? [Math.max(refSize.width, refSize.height), Math.min(refSize.width, refSize.height)]
        : options.orientation === 'portrait'
          ? [Math.min(refSize.width, refSize.height), Math.max(refSize.width, refSize.height)]
          : [refSize.width, refSize.height];
  } else {
    dims = resolvePageDimensions('A4', options.orientation ?? 'portrait');
  }

  const insertAtIdx =
    typeof options.afterPageNumber === 'number'
      ? Math.max(0, Math.min(existingCount, Math.round(options.afterPageNumber)))
      : existingCount;

  for (let i = 0; i < count; i++) {
    const page = pdfDoc.insertPage(insertAtIdx + i, dims);
    drawTemplateOnPage(
      page,
      options.templateId,
      fontRegular,
      fontBold,
      options.pageLabel
    );
  }

  const bytes = await pdfDoc.save();
  return {
    bytes,
    pageCount: pdfDoc.getPageCount(),
    insertedAtPage: insertAtIdx + 1,
  };
}

// ============================================================================
// STANDALONE EXPORT FROM VISUAL CORNELL & VISUAL SKETCH PANELS
// ============================================================================

function drawSketchStrokeOnPdfPage(
  page: PDFPage,
  stroke: SketchStroke,
  boxX: number,
  boxBottomY: number,
  boxW: number,
  boxH: number
): void {
  if (!stroke.points || stroke.points.length < 2) return;
  const col = hexToRgb(stroke.color || '#1E293B');
  const opacity = Math.max(0.15, Math.min(1, stroke.opacity ?? 1));
  const thickness = Math.max(0.8, Math.min(10, (stroke.width || 2) * 0.65));

  const mapPt = (pt: {x: number; y: number}) => ({
    x: boxX + pt.x * boxW,
    y: boxBottomY + (1 - pt.y) * boxH,
  });

  const p0 = mapPt(stroke.points[0]);
  const pLast = mapPt(stroke.points[stroke.points.length - 1]);

  if (stroke.tool === 'shape-rect') {
    const rx = Math.min(p0.x, pLast.x);
    const ry = Math.min(p0.y, pLast.y);
    page.drawRectangle({
      x: rx,
      y: ry,
      width: Math.max(1, Math.abs(pLast.x - p0.x)),
      height: Math.max(1, Math.abs(pLast.y - p0.y)),
      borderColor: col,
      borderWidth: thickness,
      borderOpacity: opacity,
    });
    return;
  }

  if (stroke.tool === 'shape-circle') {
    const cx = (p0.x + pLast.x) / 2;
    const cy = (p0.y + pLast.y) / 2;
    page.drawEllipse({
      x: cx,
      y: cy,
      xScale: Math.max(1, Math.abs(pLast.x - p0.x) / 2),
      yScale: Math.max(1, Math.abs(pLast.y - p0.y) / 2),
      borderColor: col,
      borderWidth: thickness,
      borderOpacity: opacity,
    });
    return;
  }

  if (stroke.tool === 'shape-line' || stroke.tool === 'shape-arrow') {
    page.drawLine({
      start: p0,
      end: pLast,
      thickness,
      color: col,
      opacity,
    });
    if (stroke.tool === 'shape-arrow') {
      const angle = Math.atan2(pLast.y - p0.y, pLast.x - p0.x);
      const head = Math.max(6, thickness * 3.2);
      page.drawLine({
        start: pLast,
        end: {
          x: pLast.x - head * Math.cos(angle - Math.PI / 6),
          y: pLast.y - head * Math.sin(angle - Math.PI / 6),
        },
        thickness,
        color: col,
        opacity,
      });
      page.drawLine({
        start: pLast,
        end: {
          x: pLast.x - head * Math.cos(angle + Math.PI / 6),
          y: pLast.y - head * Math.sin(angle + Math.PI / 6),
        },
        thickness,
        color: col,
        opacity,
      });
    }
    return;
  }

  // Freehand pen / highlighter polyline
  for (let i = 1; i < stroke.points.length; i++) {
    const a = mapPt(stroke.points[i - 1]);
    const b = mapPt(stroke.points[i]);
    page.drawLine({
      start: a,
      end: b,
      thickness: stroke.tool === 'highlighter' ? Math.max(4, thickness * 2.2) : thickness,
      color: col,
      opacity: stroke.tool === 'highlighter' ? Math.min(0.38, opacity) : opacity,
    });
  }
}

/**
 * Exports a Visual Cornell StudyNotebook into a crisp standalone styled PDF
 * preserving Name/Date/Subject/Topic, 2.5":6" columns, entries, sticky post-its, ink strokes, and summary.
 */
export async function exportVisualCornellAsStandalonePdf(
  notebook: StudyNotebook,
  opts?: {pageSize?: NotebookPageSize}
): Promise<Uint8Array> {
  const dims = resolvePageDimensions(opts?.pageSize ?? 'A4', 'portrait');
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  pdfDoc.setTitle(safePdfText(notebook.title || 'Cornell Notes'));
  pdfDoc.setCreator('FolioForge v1.0');

  const createStyledCornellPage = (pageNum: number) => {
    const page = pdfDoc.addPage(dims);
    drawPaperTemplate(page, 'visual-cornell', fontRegular, fontBold, `Page ${pageNum}`);
    const {width, height} = page.getSize();
    const m = 28;
    const innerW = width - m * 2;
    const headerH = 66;
    const headerBottomY = height - m - headerH;
    const midHeaderY = headerBottomY + headerH / 2;
    const midHeaderX = m + innerW * 0.56;

    // Populate Header Fields
    page.drawText(safePdfText(notebook.title || 'Cornell Notes').slice(0, 44), {
      x: m + 42,
      y: height - m - 14,
      size: 9.5,
      font: fontBold,
      color: rgb(0.08, 0.11, 0.16),
    });
    if (notebook.studentName) {
      page.drawText(safePdfText(notebook.studentName).slice(0, 28), {
        x: midHeaderX + 42,
        y: height - m - 14,
        size: 9,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.23),
      });
    }
    if (notebook.subject) {
      page.drawText(safePdfText(notebook.subject).slice(0, 38), {
        x: m + 82,
        y: midHeaderY - 13,
        size: 9,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.23),
      });
    }
    if (notebook.date) {
      page.drawText(safePdfText(notebook.date), {
        x: midHeaderX + 38,
        y: midHeaderY - 13,
        size: 9,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.23),
      });
    }
    return page;
  };

  let pageIdx = 1;
  let page = createStyledCornellPage(pageIdx);
  const {width, height} = page.getSize();
  const m = 28;
  const innerW = width - m * 2;
  const headerH = 66;
  const summaryH = Math.max(108, Math.round(height * 0.16));
  const bodyTopY = height - m - headerH - 20;
  const summaryTopY = m + summaryH;
  const cueW = innerW * (2.5 / 8.5);
  const dividerX = m + cueW;
  const notesW = innerW - cueW;

  let cursorY = bodyTopY - 16;
  const lineStep = 14;
  const ink = rgb(0.1, 0.14, 0.21);
  const muted = rgb(0.35, 0.41, 0.5);

  for (const entry of notebook.entries) {
    const cueLines = wrapText(entry.cue || '', fontBold, 9.5, Math.max(60, cueW - 14));
    const noteLines = wrapText(
      entry.note || '',
      fontRegular,
      9.5,
      Math.max(120, notesW - 18)
    );
    const rows = Math.max(cueLines.length, noteLines.length, 1);
    const neededH = rows * lineStep + 10;

    if (cursorY - neededH < summaryTopY + 12) {
      pageIdx++;
      page = createStyledCornellPage(pageIdx);
      cursorY = bodyTopY - 16;
    }

    for (let r = 0; r < rows; r++) {
      const y = cursorY - r * lineStep;
      if (cueLines[r]) {
        page.drawText(cueLines[r], {
          x: m + 8,
          y,
          size: 9.5,
          font: fontBold,
          color: ink,
        });
      }
      if (noteLines[r]) {
        page.drawText(noteLines[r], {
          x: dividerX + 10,
          y,
          size: 9.5,
          font: fontRegular,
          color: ink,
        });
      }
    }

    if (entry.pageNumber) {
      page.drawText(`p.${entry.pageNumber}`, {
        x: width - m - 28,
        y: cursorY,
        size: 7.5,
        font: fontRegular,
        color: muted,
      });
    }

    cursorY -= neededH;
  }

  // Draw Cornell sticky post-its onto page 1 body area
  const firstPage = pdfDoc.getPage(0);
  const bodyH = bodyTopY - summaryTopY;
  for (const postIt of notebook.cornellPostIts ?? []) {
    const px = dividerX + (Math.min(72, Math.max(0, postIt.x)) / 100) * (notesW - 110);
    const py =
      bodyTopY - (Math.min(72, Math.max(0, postIt.y)) / 100) * Math.max(80, bodyH - 72) - 62;
    firstPage.drawRectangle({
      x: px,
      y: Math.max(summaryTopY + 8, py),
      width: 112,
      height: 58,
      color: hexToRgb(postIt.color || '#FFF7C2'),
      borderColor: rgb(0.75, 0.65, 0.35),
      borderWidth: 0.7,
    });
    const pTitle = safePdfText(postIt.title || 'Note').slice(0, 18);
    firstPage.drawText(pTitle, {
      x: px + 5,
      y: Math.max(summaryTopY + 8, py) + 45,
      size: 8,
      font: fontBold,
      color: ink,
    });
    const pLines = wrapText(postIt.text || '', fontRegular, 7.5, 100).slice(0, 3);
    pLines.forEach((ln, idx) => {
      firstPage.drawText(ln, {
        x: px + 5,
        y: Math.max(summaryTopY + 8, py) + 33 - idx * 10,
        size: 7.5,
        font: fontRegular,
        color: ink,
      });
    });
  }

  // Draw freehand Cornell ink strokes on page 1 body
  for (const st of notebook.cornellStrokes ?? []) {
    drawSketchStrokeOnPdfPage(
      firstPage,
      st,
      dividerX,
      summaryTopY,
      notesW,
      bodyH
    );
  }

  // Write Summary into bottom Summary section of last page
  if ((notebook.summary || '').trim()) {
    const sumLines = wrapText(
      notebook.summary,
      fontRegular,
      9.5,
      innerW - 18
    ).slice(0, 5);
    let sy = summaryTopY - 28;
    for (const ln of sumLines) {
      if (sy < m + 8) break;
      page.drawText(ln, {
        x: m + 10,
        y: sy,
        size: 9.5,
        font: fontRegular,
        color: ink,
      });
      sy -= 14;
    }
  }

  return pdfDoc.save();
}

/**
 * Exports a Visual Sketch StudyNotebook (all sketch pages, strokes, shapes, text boxes & images)
 * into a crisp standalone multi-page styled PDF.
 */
export async function exportVisualSketchAsStandalonePdf(
  notebook: StudyNotebook,
  opts?: {pageSize?: NotebookPageSize}
): Promise<Uint8Array> {
  const dims = resolvePageDimensions(opts?.pageSize ?? 'A4', 'portrait');
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  pdfDoc.setTitle(safePdfText(notebook.title || 'Visual Sketch'));
  pdfDoc.setCreator('FolioForge v1.0');

  const sketchPages =
    notebook.sketchPages && notebook.sketchPages.length > 0
      ? notebook.sketchPages
      : [
          {
            id: 'empty',
            paper: 'blank' as const,
            strokes: [],
            textBoxes: [],
            images: [],
          },
        ];

  for (let i = 0; i < sketchPages.length; i++) {
    const sp = sketchPages[i];
    const page = pdfDoc.addPage(dims);
    const paperMap: Record<typeof sp.paper, PaperTemplateId> = {
      blank: 'visual-sketch',
      ruled: 'ruled',
      dots: 'dotted',
      grid: 'grid',
    };
    drawPaperTemplate(
      page,
      paperMap[sp.paper] ?? 'visual-sketch',
      fontRegular,
      fontBold,
      `${i + 1} / ${sketchPages.length}`
    );

    const {width, height} = page.getSize();
    const m = 24;
    const boxX = m;
    const boxBottomY = m;
    const boxW = width - m * 2;
    const boxH = height - m * 2 - 26;

    // Header title on page 1
    if (i === 0 && notebook.title) {
      page.drawText(safePdfText(notebook.title).slice(0, 60), {
        x: width - 220,
        y: height - m - 17,
        size: 8.5,
        font: fontBold,
        color: rgb(0.14, 0.19, 0.28),
      });
    }

    // Embedded images
    for (const img of sp.images ?? []) {
      try {
        const match = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(img.dataUrl || '');
        if (!match) continue;
        const binStr = atob(match[2]);
        const bytes = new Uint8Array(binStr.length);
        for (let k = 0; k < binStr.length; k++) bytes[k] = binStr.charCodeAt(k);
        const embedded =
          match[1].toLowerCase() === 'png'
            ? await pdfDoc.embedPng(bytes)
            : await pdfDoc.embedJpg(bytes);
        const iw = Math.max(24, img.w * boxW);
        const ih = Math.max(24, img.h * boxH);
        const ix = boxX + img.x * boxW;
        const iy = boxBottomY + (1 - img.y) * boxH - ih;
        page.drawImage(embedded, {x: ix, y: iy, width: iw, height: ih});
      } catch {
        // skip unreadable image data
      }
    }

    // Strokes & shapes
    for (const st of sp.strokes ?? []) {
      drawSketchStrokeOnPdfPage(page, st, boxX, boxBottomY, boxW, boxH);
    }

    // Text boxes
    for (const tb of sp.textBoxes ?? []) {
      const txt = safePdfText(tb.text || '');
      if (!txt) continue;
      const font = tb.style === 'title' ? fontBold : fontRegular;
      const size = Math.max(8, Math.min(28, (tb.fontSize || 14) * 0.72));
      const tx = boxX + tb.x * boxW;
      const ty = boxBottomY + (1 - tb.y) * boxH - size;
      const lines = wrapText(txt, font, size, Math.max(60, boxW - (tx - boxX) - 10));
      lines.forEach((ln, idx) => {
        page.drawText(ln, {
          x: tx,
          y: ty - idx * (size + 4),
          size,
          font,
          color: hexToRgb(tb.color || '#141B29'),
        });
      });
    }
  }

  return pdfDoc.save();
}
