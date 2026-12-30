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
  computeTemplateGridMetrics,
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
  | 'grid-light-pastel'
  | 'grid-pastel-pink'
  | 'grid-neutral'
  | 'grid-dark-charcoal'
  | 'grid-dark-black'
  | 'lined-pastel-pink'
  | 'lined-dark-charcoal'
  | 'dotted-pastel-sage'
  | 'dotted-dark-charcoal'
  | 'school-copy'
  | 'visual-cornell'
  | 'visual-sketch';

export type NotebookPdfTemplateId = PaperTemplateId | BuiltinTemplateId;

export type NotebookOrientation = 'portrait' | 'landscape';
export type NotebookPageSize = Exclude<PageSizeKey, 'Fit'>;
export type NotebookPaperThemeId =
  | 'white'
  | 'cream'
  | 'warm-grey'
  | 'pastel-pink'
  | 'pastel-sage'
  | 'dark-charcoal'
  | 'obsidian';
export type NotebookLineSpacing = 'narrow' | 'medium' | 'wide';
export type NotebookCoverStyle = 'minimal' | 'academic' | 'pastel' | 'dark';
export type DeviceModeBadge = 'typing' | 'stylus' | 'hybrid';

export interface NotebookPaperTheme {
  id: NotebookPaperThemeId;
  label: string;
  bgHex: string;
  lineHex: string;
  marginHex: string;
  accentHex: string;
  textHex: string;
  isDark: boolean;
}

export const PAPER_THEMES: NotebookPaperTheme[] = [
  {
    id: 'white',
    label: 'White',
    bgHex: '#FFFFFF',
    lineHex: '#9EB3C8',
    marginHex: '#D64545',
    accentHex: '#D93025',
    textHex: '#1E293B',
    isDark: false,
  },
  {
    id: 'cream',
    label: 'Soft Cream',
    bgHex: '#FDF9EE',
    lineHex: '#90B0CE',
    marginHex: '#CF4646',
    accentHex: '#B45309',
    textHex: '#27241D',
    isDark: false,
  },
  {
    id: 'warm-grey',
    label: 'Warm Grey',
    bgHex: '#ECEBE7',
    lineHex: '#9BA2AB',
    marginHex: '#8C6D62',
    accentHex: '#475569',
    textHex: '#1F2937',
    isDark: false,
  },
  {
    id: 'pastel-pink',
    label: 'Pastel Pink',
    bgHex: '#FDF1F4',
    lineHex: '#E097AE',
    marginHex: '#D14B75',
    accentHex: '#BE185D',
    textHex: '#3B1D2A',
    isDark: false,
  },
  {
    id: 'pastel-sage',
    label: 'Pastel Sage',
    bgHex: '#EDF7F0',
    lineHex: '#7FA992',
    marginHex: '#3C7A61',
    accentHex: '#0F766E',
    textHex: '#183227',
    isDark: false,
  },
  {
    id: 'dark-charcoal',
    label: 'Dark Charcoal',
    bgHex: '#1E2128',
    lineHex: '#525C6B',
    marginHex: '#F4728A',
    accentHex: '#60A5FA',
    textHex: '#E8EEF5',
    isDark: true,
  },
  {
    id: 'obsidian',
    label: 'Obsidian OLED',
    bgHex: '#0E0F13',
    lineHex: '#3F4654',
    marginHex: '#F87171',
    accentHex: '#34D399',
    textHex: '#F1F5F9',
    isDark: true,
  },
];

export const LINE_SPACING_PX: Record<NotebookLineSpacing, number> = {
  narrow: 18,
  medium: 24,
  wide: 30,
};

export function getPaperThemeById(
  id?: NotebookPaperThemeId | string
): NotebookPaperTheme {
  return PAPER_THEMES.find((t) => t.id === id) ?? PAPER_THEMES[0];
}

export function inferThemeFromLegacyTemplateId(
  templateId: string
): NotebookPaperThemeId {
  switch (templateId) {
    case 'school-copy':
    case 'double-line':
    case 'grid-light-pastel':
      return 'cream';
    case 'grid-neutral':
      return 'warm-grey';
    case 'grid-pastel-pink':
    case 'lined-pastel-pink':
      return 'pastel-pink';
    case 'dotted-pastel-sage':
      return 'pastel-sage';
    case 'grid-dark-charcoal':
    case 'lined-dark-charcoal':
    case 'dotted-dark-charcoal':
      return 'dark-charcoal';
    case 'grid-dark-black':
      return 'obsidian';
    default:
      return 'white';
  }
}

export interface NotebookTemplateOption {
  id: NotebookPdfTemplateId;
  name: string;
  group: 'paper' | 'templates';
  tagline: string;
  deviceMode: DeviceModeBadge;
  /** True for legacy color-only variants & deduplicated aliases kept for backwards compatibility */
  hidden?: boolean;
}

const DEFAULT_STUDY_DEVICE_MODE: Record<string, DeviceModeBadge> = {
  cornell: 'hybrid',
  outline: 'typing',
  charting: 'typing',
  mindmap: 'stylus',
  boxing: 'hybrid',
  flow: 'stylus',
  sentence: 'typing',
  qa: 'typing',
  twocolumn: 'hybrid',
  kwl: 'typing',
  feynman: 'hybrid',
  sq3r: 'typing',
  labrecord: 'hybrid',
  cycle: 'stylus',
  compare: 'typing',
  formulasheet: 'hybrid',
  revisionplanner: 'typing',
  'annotated-diagram': 'hybrid',
  'visual-lecture-split': 'hybrid',
  'cheat-sheet': 'hybrid',
  'worked-example': 'hybrid',
  'concept-card-grid': 'hybrid',
  'error-log-recall': 'typing',
  'zettelkasten-card': 'typing',
  'literature-matrix': 'typing',
  'weekly-study-os': 'typing',
  'lab-protocol': 'hybrid',
  'vocab-immersion': 'hybrid',
  'algorithm-trace': 'hybrid',
  'reading-log': 'typing',
  'exam-heatmap': 'typing',
  'editorial-doc': 'typing',
  'lecture-hub': 'typing',
  'split-brief': 'typing',
  'dark-academia-cornell': 'typing',
  'callout-bento': 'typing',
  'terminology-glossary': 'typing',
  'timeline-sequence': 'typing',
  'code-concept-split': 'typing',
  'syllabus-tracker': 'typing',
  'qa-study-guide': 'typing',
};

export const NOTEBOOK_TEMPLATE_OPTIONS: NotebookTemplateOption[] = [
  // Paper Styles (8 clean visible cards — 2x4 grid, no orphan card)
  {
    id: 'blank',
    name: 'Blank Canvas',
    group: 'paper',
    deviceMode: 'hybrid',
    tagline: 'Clean unruled page for free typing, tables, images & highlights',
  },
  {
    id: 'ruled',
    name: 'Single-Line Ruled',
    group: 'paper',
    deviceMode: 'typing',
    tagline: 'Clean college-ruled horizontal lines with left margin',
  },
  {
    id: 'school-copy',
    name: 'Indian School Copy (Register)',
    group: 'paper',
    deviceMode: 'hybrid',
    tagline: 'Classic register with blue lines, double red margin & Date/Page box',
  },
  {
    id: 'double-line',
    name: 'Double-Line (Hindi Copy)',
    group: 'paper',
    deviceMode: 'stylus',
    tagline: 'Paired horizontal guide lines for Hindi & neat handwriting',
  },
  {
    id: 'four-line',
    name: 'Four-Line (English Copy)',
    group: 'paper',
    deviceMode: 'stylus',
    tagline: 'Classic 4-line red & blue handwriting grid with margin',
  },
  {
    id: 'grid',
    name: 'Square Grid (Maths)',
    group: 'paper',
    deviceMode: 'hybrid',
    tagline: 'Crisp maths squares for equations, alignments & diagrams',
  },
  {
    id: 'graph',
    name: 'Graph Paper (5×5 mm)',
    group: 'paper',
    deviceMode: 'stylus',
    tagline: 'Scientific major/minor 5×5 graph sheet for plots & physics',
  },
  {
    id: 'dotted',
    name: 'Dot Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    tagline: 'Subtle bullet-journal dots for flexible layouts & sketching',
  },
  // Legacy color-only variants (hidden from modal cards; kept for full backwards compatibility)
  {
    id: 'grid-light-pastel',
    name: 'Soft Off-White Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    hidden: true,
    tagline: 'Warm off-white paper with crisp thin neutral grid for neat science notes',
  },
  {
    id: 'grid-pastel-pink',
    name: 'Pastel Pink Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    hidden: true,
    tagline: 'Aesthetic blush pink paper with fine rose grid for anatomy & study sheets',
  },
  {
    id: 'grid-neutral',
    name: 'Warm Neutral Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    hidden: true,
    tagline: 'Soft stone-grey neutral tone with balanced low-glare grid lines',
  },
  {
    id: 'grid-dark-charcoal',
    name: 'Dark-Mode Charcoal Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    hidden: true,
    tagline: 'Deep charcoal page with subtle low-contrast grid — pairs with light ink',
  },
  {
    id: 'grid-dark-black',
    name: 'Dark-Mode Obsidian Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    hidden: true,
    tagline: 'Deep black OLED-friendly grid for night study with bright ink contrast',
  },
  {
    id: 'lined-pastel-pink',
    name: 'Pastel Pink Lined',
    group: 'paper',
    deviceMode: 'typing',
    hidden: true,
    tagline: 'Blush pastel ruled lines with matching accent margin',
  },
  {
    id: 'lined-dark-charcoal',
    name: 'Dark-Mode Charcoal Lined',
    group: 'paper',
    deviceMode: 'typing',
    hidden: true,
    tagline: 'Dark charcoal ruled paper with gentle low-glare lines for evening study',
  },
  {
    id: 'dotted-pastel-sage',
    name: 'Pastel Sage Dot Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    hidden: true,
    tagline: 'Calming sage-mint dotted paper for diagrams and bullet journaling',
  },
  {
    id: 'dotted-dark-charcoal',
    name: 'Dark-Mode Charcoal Dot Grid',
    group: 'paper',
    deviceMode: 'hybrid',
    hidden: true,
    tagline: 'Deep charcoal dot grid with crisp subtle guide dots for night notes',
  },
  // Study Templates (42 clean visible cards — 2x21 grid, zero orphan cards)
  // All 24 new visual-first, research & laptop-first templates featured first
  ...BUILTIN_TEMPLATES.filter((t) =>
    [
      'annotated-diagram',
      'visual-lecture-split',
      'cheat-sheet',
      'worked-example',
      'concept-card-grid',
      'error-log-recall',
      'zettelkasten-card',
      'literature-matrix',
      'weekly-study-os',
      'lab-protocol',
      'vocab-immersion',
      'algorithm-trace',
      'reading-log',
      'exam-heatmap',
      'editorial-doc',
      'lecture-hub',
      'split-brief',
      'dark-academia-cornell',
      'callout-bento',
      'terminology-glossary',
      'timeline-sequence',
      'code-concept-split',
      'syllabus-tracker',
      'qa-study-guide',
    ].includes(t.id)
  ).map((tpl) => ({
    id: tpl.id as BuiltinTemplateId,
    name: tpl.name,
    group: 'templates' as const,
    deviceMode: tpl.deviceMode ?? DEFAULT_STUDY_DEVICE_MODE[tpl.id] ?? 'hybrid',
    tagline: tpl.tagline,
  })),
  {
    id: 'visual-cornell',
    name: 'Visual Cornell Notebook',
    group: 'templates',
    deviceMode: 'hybrid',
    tagline: 'Name/Date/Subject/Topic header, Cue & Notes columns + Summary',
  },
  {
    id: 'visual-sketch',
    name: 'Visual Sketch / Freeform',
    group: 'templates',
    deviceMode: 'stylus',
    tagline: 'Framed drawing & diagramming canvas with subtle guide dots',
  },
  // Remaining Built-in Study Templates (plain 'cornell' hidden to deduplicate with Visual Cornell)
  ...BUILTIN_TEMPLATES.filter(
    (t) =>
      ![
        'annotated-diagram',
        'visual-lecture-split',
        'cheat-sheet',
        'worked-example',
        'concept-card-grid',
        'error-log-recall',
        'zettelkasten-card',
        'literature-matrix',
        'weekly-study-os',
        'lab-protocol',
        'vocab-immersion',
        'algorithm-trace',
        'reading-log',
        'exam-heatmap',
        'editorial-doc',
        'lecture-hub',
        'split-brief',
        'dark-academia-cornell',
        'callout-bento',
        'terminology-glossary',
        'timeline-sequence',
        'code-concept-split',
        'syllabus-tracker',
        'qa-study-guide',
      ].includes(t.id)
  ).map((tpl) => ({
    id: tpl.id as BuiltinTemplateId,
    name: tpl.name,
    group: 'templates' as const,
    deviceMode: tpl.deviceMode ?? DEFAULT_STUDY_DEVICE_MODE[tpl.id] ?? 'hybrid',
    tagline: tpl.tagline,
    hidden: tpl.id === 'cornell',
  })),
];

export interface NotebookPdfConfig {
  title: string;
  templateId: NotebookPdfTemplateId;
  pageSize: NotebookPageSize;
  orientation: NotebookOrientation;
  pageCount: number; // 1..50
  paperTheme?: NotebookPaperThemeId;
  lineSpacing?: NotebookLineSpacing;
  includeCoverPage?: boolean;
  coverStyle?: NotebookCoverStyle;
  subject?: string;
  ownerName?: string;
  coverDateStamp?: string;
  firstPageDifferent?: boolean;
  firstPageTemplateId?: NotebookPdfTemplateId;
  folderId?: string | null;
}

export interface AppendNotebookPageOptions {
  templateId: NotebookPdfTemplateId;
  pageSize?: NotebookPageSize;
  orientation?: NotebookOrientation;
  paperTheme?: NotebookPaperThemeId;
  lineSpacing?: NotebookLineSpacing;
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

function hexToPdfRgb(hex: string) {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0.5,
    Number.isFinite(g) ? g : 0.5,
    Number.isFinite(b) ? b : 0.5
  );
}

function drawCoverPage(
  page: PDFPage,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  opts: {
    title: string;
    subject: string;
    ownerName: string;
    dateStamp?: string;
    coverStyle?: NotebookCoverStyle;
    templateName: string;
  }
): void {
  const {width, height} = page.getSize();
  const style: NotebookCoverStyle = opts.coverStyle ?? 'academic';

  const palettes: Record<
    NotebookCoverStyle,
    {
      bg: ReturnType<typeof rgb>;
      spine: ReturnType<typeof rgb>;
      frame: ReturnType<typeof rgb>;
      cardBg: ReturnType<typeof rgb>;
      cardBorder: ReturnType<typeof rgb>;
      accent: ReturnType<typeof rgb>;
      title: ReturnType<typeof rgb>;
      label: ReturnType<typeof rgb>;
      body: ReturnType<typeof rgb>;
      rule: ReturnType<typeof rgb>;
      showSpine: boolean;
    }
  > = {
    minimal: {
      bg: rgb(0.992, 0.993, 0.996),
      spine: rgb(0.992, 0.993, 0.996),
      frame: rgb(0.84, 0.87, 0.91),
      cardBg: rgb(1, 1, 1),
      cardBorder: rgb(0.82, 0.86, 0.9),
      accent: rgb(0.15, 0.23, 0.35),
      title: rgb(0.08, 0.11, 0.17),
      label: rgb(0.45, 0.51, 0.59),
      body: rgb(0.15, 0.21, 0.29),
      rule: rgb(0.86, 0.89, 0.92),
      showSpine: false,
    },
    academic: {
      bg: rgb(0.988, 0.976, 0.945),
      spine: rgb(0.85, 0.19, 0.145),
      frame: rgb(0.82, 0.78, 0.7),
      cardBg: rgb(1, 1, 1),
      cardBorder: rgb(0.85, 0.19, 0.145),
      accent: rgb(0.85, 0.19, 0.145),
      title: rgb(0.08, 0.11, 0.16),
      label: rgb(0.45, 0.5, 0.58),
      body: rgb(0.12, 0.16, 0.23),
      rule: rgb(0.85, 0.87, 0.9),
      showSpine: true,
    },
    pastel: {
      bg: rgb(0.985, 0.945, 0.962),
      spine: rgb(0.75, 0.55, 0.72),
      frame: rgb(0.86, 0.76, 0.84),
      cardBg: rgb(1, 0.992, 0.996),
      cardBorder: rgb(0.78, 0.58, 0.74),
      accent: rgb(0.62, 0.34, 0.58),
      title: rgb(0.24, 0.15, 0.25),
      label: rgb(0.55, 0.4, 0.53),
      body: rgb(0.28, 0.18, 0.29),
      rule: rgb(0.89, 0.8, 0.87),
      showSpine: true,
    },
    dark: {
      bg: rgb(0.1, 0.115, 0.145),
      spine: rgb(0.07, 0.08, 0.1),
      frame: rgb(0.26, 0.31, 0.39),
      cardBg: rgb(0.14, 0.16, 0.205),
      cardBorder: rgb(0.32, 0.45, 0.62),
      accent: rgb(0.38, 0.68, 0.96),
      title: rgb(0.95, 0.97, 1),
      label: rgb(0.62, 0.69, 0.78),
      body: rgb(0.88, 0.92, 0.96),
      rule: rgb(0.28, 0.33, 0.42),
      showSpine: true,
    },
  };
  const pal = palettes[style];

  page.drawRectangle({x: 0, y: 0, width, height, color: pal.bg});

  const spineW = pal.showSpine ? Math.max(24, width * 0.05) : 0;
  if (pal.showSpine) {
    page.drawRectangle({x: 0, y: 0, width: spineW, height, color: pal.spine});
  }

  const frameX = spineW + 28;
  const frameW = width - frameX - 28;
  const frameY = 36;
  const frameH = height - 72;
  page.drawRectangle({
    x: frameX,
    y: frameY,
    width: frameW,
    height: frameH,
    borderColor: pal.frame,
    borderWidth: style === 'minimal' ? 0.8 : 1.2,
  });

  // Subtle decorative horizontal accent for pastel/minimal
  if (style === 'pastel') {
    page.drawRectangle({
      x: frameX + 20,
      y: frameY + frameH - 18,
      width: frameW - 40,
      height: 4,
      color: rgb(0.75, 0.88, 0.81),
    });
  }

  const boxW = Math.min(frameW - 48, 396);
  const boxH = 252;
  const boxX = frameX + (frameW - boxW) / 2;
  const boxY = height * 0.52 - boxH / 2;

  page.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxW,
    height: boxH,
    color: pal.cardBg,
    borderColor: pal.cardBorder,
    borderWidth: style === 'minimal' ? 0.9 : 1.4,
  });

  page.drawRectangle({
    x: boxX,
    y: boxY + boxH - 8,
    width: boxW,
    height: 8,
    color: pal.accent,
  });

  const titleLines = wrapText(
    opts.title || 'Study Notebook',
    fontBold,
    22,
    boxW - 36
  ).slice(0, 2);
  let titleY = boxY + boxH - 48;
  for (const line of titleLines) {
    const tw = fontBold.widthOfTextAtSize(line, 22);
    page.drawText(line, {
      x: boxX + (boxW - tw) / 2,
      y: titleY,
      size: 22,
      font: fontBold,
      color: pal.title,
    });
    titleY -= 27;
  }

  const subjectText = safePdfText(opts.subject || 'General Study');
  const ownerText = safePdfText(opts.ownerName || '');
  const dateText = safePdfText(opts.dateStamp || '');
  const metaY = boxY + 114;

  page.drawText('SUBJECT', {
    x: boxX + 24,
    y: metaY + 12,
    size: 7.5,
    font: fontBold,
    color: pal.label,
  });
  page.drawText(subjectText, {
    x: boxX + 24,
    y: metaY - 3,
    size: 11.5,
    font: fontRegular,
    color: pal.body,
  });
  page.drawLine({
    start: {x: boxX + 24, y: metaY - 9},
    end: {x: boxX + boxW - 24, y: metaY - 9},
    thickness: 0.7,
    color: pal.rule,
  });

  let nextRowY = metaY - 30;
  if (ownerText) {
    page.drawText('NAME', {
      x: boxX + 24,
      y: nextRowY,
      size: 7.5,
      font: fontBold,
      color: pal.label,
    });
    page.drawText(ownerText, {
      x: boxX + 24,
      y: nextRowY - 15,
      size: 11,
      font: fontRegular,
      color: pal.body,
    });
    page.drawLine({
      start: {x: boxX + 24, y: nextRowY - 21},
      end: {x: boxX + boxW - 24, y: nextRowY - 21},
      thickness: 0.7,
      color: pal.rule,
    });
    nextRowY -= 40;
  }

  if (dateText) {
    page.drawText('DATE / SEMESTER', {
      x: boxX + 24,
      y: nextRowY,
      size: 7.5,
      font: fontBold,
      color: pal.label,
    });
    page.drawText(dateText, {
      x: boxX + 24,
      y: nextRowY - 15,
      size: 10.5,
      font: fontRegular,
      color: pal.body,
    });
  }

  const badge = safePdfText(`Layout: ${opts.templateName}`);
  const bw = fontRegular.widthOfTextAtSize(badge, 9.5);
  page.drawText(badge, {
    x: frameX + (frameW - bw) / 2,
    y: frameY + 24,
    size: 9.5,
    font: fontRegular,
    color: pal.label,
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
  _fontBold: PDFFont,
  pageNumberLabel?: string,
  paperThemeId?: NotebookPaperThemeId,
  lineSpacing: NotebookLineSpacing = 'medium'
): void {
  const {width, height} = page.getSize();
  const baseLinePx = LINE_SPACING_PX[lineSpacing] ?? 24;
  const grid = computeTemplateGridMetrics(width, baseLinePx);
  const step = grid.lineUnitPx;
  const rOff = grid.ruleOffsetInLinePx;
  const resolvedThemeId =
    paperThemeId ?? inferThemeFromLegacyTemplateId(templateId);
  const pTheme = getPaperThemeById(resolvedThemeId);
  const bgRgb = hexToPdfRgb(pTheme.bgHex);
  const lineRgb = hexToPdfRgb(pTheme.lineHex);
  const marginRgb = hexToPdfRgb(pTheme.marginHex);
  const isDarkPage = pTheme.isDark;
  const lineOp = isDarkPage ? 0.36 : 0.55;
  const marginOp = isDarkPage ? 0.48 : 0.68;

  // Paper zone anchors shared identically with PAPER_TEMPLATES in templatesEngine.ts
  const headerSepY = height * (1 - 0.081);
  const bodyTopY = height * (1 - 0.088);
  const bodyBotY = height * (1 - (0.088 + 0.872));

  if (templateId === 'blank') {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
  } else if (
    templateId === 'ruled' ||
    templateId === 'lined-pastel-pink' ||
    templateId === 'lined-dark-charcoal'
  ) {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const marginX = Math.max(54, width * 0.125);
    page.drawLine({
      start: {x: 0, y: headerSepY},
      end: {x: width, y: headerSepY},
      thickness: 0.9,
      color: marginRgb,
      opacity: marginOp,
    });
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: headerSepY},
      thickness: 0.85,
      color: marginRgb,
      opacity: marginOp * 0.85,
    });
    drawRuledLines(page, width, height, {
      topY: bodyTopY - rOff,
      bottomY: bodyBotY + 2,
      leftX: 0,
      rightX: width,
      step,
      color: lineRgb,
      opacity: lineOp,
    });
  } else if (templateId === 'school-copy') {
    // Classic Indian School Copy / Register look with Paper Theme support
    const regBg = paperThemeId ? bgRgb : rgb(0.992, 0.976, 0.925);
    page.drawRectangle({x: 0, y: 0, width, height, color: regBg});
    const marginX = Math.max(62, width * 0.125);
    page.drawLine({
      start: {x: 0, y: headerSepY},
      end: {x: width, y: headerSepY},
      thickness: 0.85,
      color: marginRgb,
      opacity: marginOp,
    });
    page.drawLine({
      start: {x: 0, y: headerSepY - 2.6},
      end: {x: width, y: headerSepY - 2.6},
      thickness: 0.65,
      color: marginRgb,
      opacity: marginOp * 0.8,
    });
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: headerSepY - 2.6},
      thickness: 0.85,
      color: marginRgb,
      opacity: marginOp,
    });
    page.drawLine({
      start: {x: marginX + 3, y: 0},
      end: {x: marginX + 3, y: headerSepY - 2.6},
      thickness: 0.65,
      color: marginRgb,
      opacity: marginOp * 0.8,
    });
    drawRuledLines(page, width, height, {
      topY: bodyTopY - rOff,
      bottomY: bodyBotY + 2,
      leftX: 0,
      rightX: width,
      step,
      color: lineRgb,
      opacity: lineOp,
    });
  } else if (templateId === 'double-line') {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const marginX = Math.max(58, width * 0.12);
    page.drawLine({
      start: {x: 0, y: headerSepY},
      end: {x: width, y: headerSepY},
      thickness: 0.9,
      color: marginRgb,
      opacity: marginOp,
    });
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: headerSepY},
      thickness: 0.85,
      color: marginRgb,
      opacity: marginOp * 0.9,
    });
    const topGuideOff = Math.max(2, Math.round(grid.baselineInLinePx - grid.ascentPx * 0.72));
    for (let rowTop = bodyTopY; rowTop - rOff >= bodyBotY + 2; rowTop -= step) {
      page.drawLine({
        start: {x: 0, y: rowTop - topGuideOff},
        end: {x: width, y: rowTop - topGuideOff},
        thickness: 0.5,
        color: lineRgb,
        opacity: lineOp,
      });
      page.drawLine({
        start: {x: 0, y: rowTop - rOff},
        end: {x: width, y: rowTop - rOff},
        thickness: 0.55,
        color: lineRgb,
        opacity: Math.min(0.8, lineOp * 1.15),
      });
    }
  } else if (templateId === 'four-line') {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const marginX = Math.max(58, width * 0.12);
    page.drawLine({
      start: {x: 0, y: headerSepY},
      end: {x: width, y: headerSepY},
      thickness: 0.85,
      color: marginRgb,
      opacity: marginOp * 0.88,
    });
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: headerSepY},
      thickness: 0.85,
      color: marginRgb,
      opacity: marginOp * 0.92,
    });
    const l1 = Math.max(2, Math.round(step * 0.14));
    const l2 = Math.max(l1 + 2, Math.round(grid.baselineInLinePx - grid.ascentPx * 0.62));
    const l3 = rOff;
    const l4 = Math.min(step - 1, Math.max(l3 + 2, step - 2));
    const fourBlue = isDarkPage ? rgb(0.42, 0.64, 0.92) : rgb(0.38, 0.58, 0.84);
    for (let rowTop = bodyTopY; rowTop - l4 >= bodyBotY + 2; rowTop -= step) {
      page.drawLine({start: {x: 0, y: rowTop - l1}, end: {x: width, y: rowTop - l1}, thickness: 0.5, color: marginRgb, opacity: isDarkPage ? 0.42 : 0.58});
      page.drawLine({start: {x: 0, y: rowTop - l2}, end: {x: width, y: rowTop - l2}, thickness: 0.5, color: fourBlue, opacity: isDarkPage ? 0.45 : 0.65});
      page.drawLine({start: {x: 0, y: rowTop - l3}, end: {x: width, y: rowTop - l3}, thickness: 0.55, color: fourBlue, opacity: isDarkPage ? 0.5 : 0.68});
      page.drawLine({start: {x: 0, y: rowTop - l4}, end: {x: width, y: rowTop - l4}, thickness: 0.5, color: marginRgb, opacity: isDarkPage ? 0.42 : 0.58});
    }
  } else if (
    templateId === 'grid' ||
    templateId === 'grid-light-pastel' ||
    templateId === 'grid-pastel-pink' ||
    templateId === 'grid-neutral' ||
    templateId === 'grid-dark-charcoal' ||
    templateId === 'grid-dark-black'
  ) {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const gridOp = isDarkPage ? 0.3 : 0.48;
    for (let y = bodyTopY; y >= bodyBotY; y -= step) {
      page.drawLine({
        start: {x: 24, y},
        end: {x: width - 24, y},
        thickness: 0.42,
        color: lineRgb,
        opacity: gridOp,
      });
    }
    for (let x = 24; x <= width - 24; x += step) {
      page.drawLine({
        start: {x, y: bodyBotY},
        end: {x, y: bodyTopY},
        thickness: 0.42,
        color: lineRgb,
        opacity: gridOp,
      });
    }
  } else if (templateId === 'graph') {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const minor = Math.max(4, step / 4);
    const majorEvery = 5;
    const padX = 24;
    const graphCol =
      pTheme.id === 'white' || pTheme.id === 'cream'
        ? rgb(0.28, 0.64, 0.44)
        : pTheme.isDark
          ? rgb(0.32, 0.72, 0.54)
          : lineRgb;
    let xi = 0;
    for (let x = padX; x <= width - padX; x += minor, xi++) {
      const isMajor = xi % majorEvery === 0;
      page.drawLine({
        start: {x, y: bodyBotY},
        end: {x, y: bodyTopY},
        thickness: isMajor ? 0.65 : 0.25,
        color: graphCol,
        opacity: isMajor ? (isDarkPage ? 0.42 : 0.55) : isDarkPage ? 0.16 : 0.26,
      });
    }
    let yi = 0;
    for (let y = bodyTopY; y >= bodyBotY; y -= minor, yi++) {
      const isMajor = yi % majorEvery === 0;
      page.drawLine({
        start: {x: padX, y},
        end: {x: width - padX, y},
        thickness: isMajor ? 0.65 : 0.25,
        color: graphCol,
        opacity: isMajor ? (isDarkPage ? 0.42 : 0.55) : isDarkPage ? 0.16 : 0.26,
      });
    }
  } else if (
    templateId === 'dotted' ||
    templateId === 'dotted-pastel-sage' ||
    templateId === 'dotted-dark-charcoal'
  ) {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const dotOp = isDarkPage ? 0.44 : 0.6;
    for (let y = bodyTopY - rOff; y >= bodyBotY; y -= step) {
      for (let x = 28; x <= width - 28; x += step) {
        page.drawCircle({
          x,
          y,
          size: 0.85,
          color: lineRgb,
          opacity: dotOp,
        });
      }
    }
  } else if (templateId === 'visual-cornell') {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const mX = Math.round(width * 0.04);
    const frameBot = Math.round(height * 0.032);
    const frameTop = Math.round(height * (1 - 0.014));
    const innerW = width - mX * 2;
    const headerBottomY = height * (1 - 0.087);
    const summaryTopY = height * (1 - 0.775);
    const cuesTopY = height * (1 - 0.095);
    const summaryZoneTopY = height * (1 - 0.785);
    const dividerX = width * 0.34;

    const borderCol = isDarkPage ? rgb(0.45, 0.52, 0.63) : rgb(0.24, 0.3, 0.4);
    page.drawRectangle({
      x: mX,
      y: frameBot,
      width: innerW,
      height: frameTop - frameBot,
      borderColor: borderCol,
      borderWidth: 0.9,
    });
    page.drawLine({
      start: {x: mX, y: headerBottomY},
      end: {x: width - mX, y: headerBottomY},
      thickness: 1.05,
      color: marginRgb,
      opacity: 0.75,
    });
    page.drawLine({
      start: {x: dividerX, y: summaryTopY},
      end: {x: dividerX, y: headerBottomY},
      thickness: 1.0,
      color: marginRgb,
      opacity: 0.75,
    });
    drawRuledLines(page, width, height, {
      topY: cuesTopY - grid.labelBandPx - rOff,
      bottomY: summaryTopY + 4,
      leftX: mX + 4,
      rightX: width - mX - 4,
      step,
      color: lineRgb,
      opacity: isDarkPage ? 0.32 : 0.45,
    });
    page.drawLine({
      start: {x: mX, y: summaryTopY},
      end: {x: width - mX, y: summaryTopY},
      thickness: 1.05,
      color: marginRgb,
      opacity: 0.75,
    });
    drawRuledLines(page, width, height, {
      topY: summaryZoneTopY - grid.labelBandPx - rOff,
      bottomY: frameBot + 4,
      leftX: mX + 4,
      rightX: width - mX - 4,
      step,
      color: lineRgb,
      opacity: isDarkPage ? 0.3 : 0.42,
    });
  } else if (templateId === 'visual-sketch') {
    page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});
    const m = 24;
    page.drawRectangle({
      x: m,
      y: m,
      width: width - m * 2,
      height: height - m * 2,
      borderColor: lineRgb,
      borderWidth: 0.85,
      borderOpacity: 0.75,
    });
    for (let y = bodyTopY - rOff; y >= bodyBotY; y -= step) {
      for (let x = m + 16; x <= width - m - 16; x += step) {
        page.drawCircle({
          x,
          y,
          size: 0.6,
          color: lineRgb,
          opacity: isDarkPage ? 0.34 : 0.45,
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
      color: isDarkPage ? rgb(0.72, 0.77, 0.85) : rgb(0.5, 0.55, 0.62),
    });
  }
}

function drawBuiltinStudyTemplate(
  page: PDFPage,
  def: TemplateDefinition,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  pageNumberLabel?: string,
  paperThemeId?: NotebookPaperThemeId,
  lineSpacing: NotebookLineSpacing = 'medium'
): void {
  const {width, height} = page.getSize();
  const baseLinePx = LINE_SPACING_PX[lineSpacing] ?? 24;
  const grid = computeTemplateGridMetrics(width, baseLinePx);
  const step = grid.lineUnitPx;
  const rOff = grid.ruleOffsetInLinePx;
  const pTheme = getPaperThemeById(paperThemeId ?? 'cream');
  const isDark = pTheme.isDark;

  const bgRgb = hexToPdfRgb(pTheme.bgHex);
  const accentCol = hexToPdfRgb(pTheme.accentHex);
  const lineCol = hexToPdfRgb(pTheme.lineHex);
  const labelTextCol = isDark ? rgb(0.88, 0.92, 0.96) : rgb(0.2, 0.25, 0.33);
  const subtleFrameOp = isDark ? 0.48 : 0.62;
  const shadeFill = isDark ? rgb(0.16, 0.19, 0.25) : rgb(0.965, 0.972, 0.985);

  page.drawRectangle({x: 0, y: 0, width, height, color: bgRgb});

  if (def.connectors) {
    for (const c of def.connectors) {
      const sx = c.x1 * width;
      const sy = height - c.y1 * height;
      const ex = c.x2 * width;
      const ey = height - c.y2 * height;
      page.drawLine({
        start: {x: sx, y: sy},
        end: {x: ex, y: ey},
        thickness: 1.0,
        color: accentCol,
        opacity: 0.65,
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
          thickness: 1.0,
          color: accentCol,
        });
        page.drawLine({
          start: {x: ex, y: ey},
          end: {
            x: ex - headLen * Math.cos(angle + Math.PI / 6),
            y: ey - headLen * Math.sin(angle + Math.PI / 6),
          },
          thickness: 1.0,
          color: accentCol,
        });
      }
    }
  }

  const isVisualNewTemplate = def.zones.some(
    (z) =>
      Boolean(z.pillColor) ||
      Boolean(z.bgMode) ||
      Boolean(z.checkboxStrip?.length) ||
      Boolean(z.tagOptions?.length) ||
      z.shape === 'rounded'
  );

  for (const zone of def.zones) {
    const zx = zone.x * width;
    const zw = zone.w * width;
    const zh = zone.h * height;
    const zyTop = height - zone.y * height;
    const zyBottom = zyTop - zh;

    if (zone.shape === 'underline') {
      page.drawLine({
        start: {x: zx, y: zyBottom},
        end: {x: zx + zw, y: zyBottom},
        thickness: zone.accent ? 1.05 : 0.65,
        color: zone.accent ? accentCol : lineCol,
        opacity: 0.72,
      });
    } else if (def.id === 'mindmap' || isVisualNewTemplate) {
      if (zone.bgMode === 'shaded') {
        page.drawRectangle({
          x: zx,
          y: zyBottom,
          width: zw,
          height: zh,
          color: shadeFill,
          borderColor: zone.accent ? accentCol : lineCol,
          borderWidth: 0.7,
          borderOpacity: subtleFrameOp,
          opacity: isDark ? 0.72 : 0.65,
        });
      } else {
        page.drawRectangle({
          x: zx,
          y: zyBottom,
          width: zw,
          height: zh,
          borderColor: zone.accent ? accentCol : lineCol,
          borderWidth: zone.accent ? 0.85 : 0.65,
          borderOpacity: subtleFrameOp,
        });
      }
    }

    // Soft highlighter pill band at top of visual template zones
    const headerBandH = Math.min(grid.labelBandPx, Math.max(14, zh * 0.45));
    if (zone.pillColor && isVisualNewTemplate && zone.shape !== 'underline') {
      const pillRgb = hexToPdfRgb(zone.pillColor);
      page.drawRectangle({
        x: zx + 0.6,
        y: zyTop - headerBandH,
        width: Math.max(1, zw - 1.2),
        height: headerBandH - 0.6,
        color: pillRgb,
        opacity: isDark ? 0.28 : 0.78,
      });
      page.drawLine({
        start: {x: zx, y: zyTop - headerBandH},
        end: {x: zx + zw, y: zyTop - headerBandH},
        thickness: 0.45,
        color: lineCol,
        opacity: 0.5,
      });
    }

    // Draw subtle zone tag options (e.g. Pre-lecture | Lab | Exam) on the right side of header zones
    if (zone.tagOptions && zone.tagOptions.length > 0 && isVisualNewTemplate) {
      let rx = zx + zw - 6;
      for (let ti = zone.tagOptions.length - 1; ti >= 0; ti--) {
        const tag = safePdfText(zone.tagOptions[ti]);
        const tw = fontBold.widthOfTextAtSize(tag, 6.2) + 10;
        rx -= tw;
        if (rx < zx + zw * 0.45) break;
        page.drawRectangle({
          x: rx,
          y: zyTop - headerBandH + 3,
          width: tw,
          height: Math.max(9, headerBandH - 6),
          borderColor: lineCol,
          borderWidth: 0.5,
          color: isDark ? rgb(0.2, 0.24, 0.31) : rgb(0.97, 0.98, 1),
          opacity: 0.9,
        });
        page.drawText(tag, {
          x: rx + 5,
          y: zyTop - headerBandH + 6,
          size: 6.2,
          font: fontBold,
          color: labelTextCol,
        });
        rx -= 4;
      }
    }

    // Draw mini spaced-recall checkboxes (Day 1 / Day 3 / Day 7, Got it / Revisit, etc.)
    if (zone.checkboxStrip && zone.checkboxStrip.length > 0 && isVisualNewTemplate) {
      let cx = zx + zw - 8;
      for (let ci = zone.checkboxStrip.length - 1; ci >= 0; ci--) {
        const lbl = safePdfText(zone.checkboxStrip[ci]);
        const lw = fontBold.widthOfTextAtSize(lbl, 6.2);
        cx -= lw;
        if (cx < zx + 26) break;
        page.drawText(lbl, {
          x: cx,
          y: zyTop - headerBandH + 6,
          size: 6.2,
          font: fontBold,
          color: labelTextCol,
        });
        cx -= 10;
        page.drawRectangle({
          x: cx,
          y: zyTop - headerBandH + 5.2,
          width: 7,
          height: 7,
          borderColor: accentCol,
          borderWidth: 0.7,
        });
        cx -= 8;
      }
    }

    // Background pattern inside zone body
    const bodyTop = zyTop - (zone.shape === 'underline' ? 0 : grid.labelBandPx);
    const bodyBot = zyBottom + 3;
    if (bodyTop - bodyBot > 8) {
      if (zone.bgMode === 'dot-grid') {
        const dStep = Math.max(12, Math.min(20, step * 0.78));
        for (let y = bodyTop - 10; y >= bodyBot + 4; y -= dStep) {
          for (let x = zx + 10; x <= zx + zw - 8; x += dStep) {
            page.drawCircle({
              x,
              y,
              size: 0.65,
              color: lineCol,
              opacity: isDark ? 0.36 : 0.5,
            });
          }
        }
      } else if (zone.bgMode === 'grid') {
        const gStep = Math.max(12, Math.min(18, step * 0.72));
        for (let y = bodyTop - gStep; y >= bodyBot; y -= gStep) {
          page.drawLine({
            start: {x: zx + 2, y},
            end: {x: zx + zw - 2, y},
            thickness: 0.35,
            color: lineCol,
            opacity: isDark ? 0.25 : 0.4,
          });
        }
        for (let x = zx + gStep; x <= zx + zw - 2; x += gStep) {
          page.drawLine({
            start: {x, y: bodyBot},
            end: {x, y: bodyTop},
            thickness: 0.35,
            color: lineCol,
            opacity: isDark ? 0.25 : 0.4,
          });
        }
      } else if (
        zh > grid.labelBandPx + step &&
        def.id !== 'mindmap' &&
        zone.bgMode !== 'shaded' &&
        zone.bgMode !== 'plain'
      ) {
        drawRuledLines(page, width, height, {
          topY: bodyTop - rOff,
          bottomY: bodyBot,
          leftX: zx + 4,
          rightX: zx + zw - 4,
          step,
          color: lineCol,
          opacity: isDark ? 0.32 : 0.5,
        });
      }
    }
  }

  if (pageNumberLabel) {
    const label = safePdfText(pageNumberLabel);
    const lw = fontRegular.widthOfTextAtSize(label, 8);
    page.drawText(label, {
      x: width - lw - 24,
      y: 10,
      size: 8,
      font: fontRegular,
      color: isDark ? rgb(0.72, 0.77, 0.85) : rgb(0.5, 0.55, 0.62),
    });
  }
}

function drawTemplateOnPage(
  page: PDFPage,
  templateId: NotebookPdfTemplateId,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  pageNumberLabel?: string,
  paperThemeId?: NotebookPaperThemeId,
  lineSpacing: NotebookLineSpacing = 'medium'
): void {
  const paperIds: PaperTemplateId[] = [
    'blank',
    'ruled',
    'double-line',
    'four-line',
    'grid',
    'graph',
    'dotted',
    'grid-light-pastel',
    'grid-pastel-pink',
    'grid-neutral',
    'grid-dark-charcoal',
    'grid-dark-black',
    'lined-pastel-pink',
    'lined-dark-charcoal',
    'dotted-pastel-sage',
    'dotted-dark-charcoal',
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
      pageNumberLabel,
      paperThemeId,
      lineSpacing
    );
    return;
  }
  const tpl = BUILTIN_TEMPLATES.find((t) => t.id === templateId);
  if (tpl) {
    drawBuiltinStudyTemplate(
      page,
      tpl,
      fontRegular,
      fontBold,
      pageNumberLabel,
      paperThemeId,
      lineSpacing
    );
    return;
  }
  drawPaperTemplate(
    page,
    'ruled',
    fontRegular,
    fontBold,
    pageNumberLabel,
    paperThemeId,
    lineSpacing
  );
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
      dateStamp: config.coverDateStamp || '',
      coverStyle: config.coverStyle ?? 'academic',
      templateName,
    });
  }

  for (let i = 1; i <= safeCount; i++) {
    const page = pdfDoc.addPage(dims);
    const activeTplId =
      config.firstPageDifferent && i === 1 && config.firstPageTemplateId
        ? config.firstPageTemplateId
        : config.templateId;
    drawTemplateOnPage(
      page,
      activeTplId,
      fontRegular,
      fontBold,
      `${i} / ${safeCount}`,
      config.paperTheme,
      config.lineSpacing ?? 'medium'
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
      options.pageLabel,
      options.paperTheme,
      options.lineSpacing ?? 'medium'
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
