/**
 * Offline Insert Extras & Home/View Text Studio Engine (Run 3C + 3D — ₹0).
 *
 * Includes:
 *   - 24 curated local SVG icons (rendered to crisp data URLs offline)
 *   - Offline Equation templates & LaTeX-lite -> Unicode math formatter
 *   - Categorized offline Symbol picker catalog
 *   - Text formatting transforms: Change Case, Bullets, Numbering, Indent/Outdent,
 *     Grow/Shrink font, Paragraph Styles (Normal, No Spacing, H1-H3), Clear Formatting
 *   - Document Word Count & Statistics calculator
 */
import type {
  NotebookDocState,
  ParagraphStyleId,
  PdfAnnotation,
  StylusStroke,
  TextCaseMode,
  TextEditFormatStyle,
} from '../types/document';

export interface LocalIconDef {
  id: string;
  label: string;
  category: 'study' | 'status' | 'office' | 'science';
  /** SVG path/shape body inside a 24x24 viewBox */
  svgBody: string;
}

export const LOCAL_ICON_CATALOG: LocalIconDef[] = [
  {id: 'star', label: 'Star', category: 'study', svgBody: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>'},
  {id: 'check', label: 'Check Circle', category: 'status', svgBody: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>'},
  {id: 'alert', label: 'Warning', category: 'status', svgBody: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'},
  {id: 'info', label: 'Info', category: 'status', svgBody: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'},
  {id: 'bulb', label: 'Idea / Tip', category: 'study', svgBody: '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>'},
  {id: 'book', label: 'Book', category: 'study', svgBody: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'},
  {id: 'target', label: 'Goal / Target', category: 'study', svgBody: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'},
  {id: 'clock', label: 'Clock', category: 'office', svgBody: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'},
  {id: 'flag', label: 'Exam Flag', category: 'study', svgBody: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>'},
  {id: 'bookmark', label: 'Bookmark', category: 'study', svgBody: '<path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'},
  {id: 'atom', label: 'Atom / Physics', category: 'science', svgBody: '<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(45 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-45 12 12)"/>'},
  {id: 'flask', label: 'Lab Flask', category: 'science', svgBody: '<path d="M9 3h6"/><path d="M10 3v6.2L4.7 18.6A2 2 0 0 0 6.4 21h11.2a2 2 0 0 0 1.7-2.4L14 9.2V3"/>'},
  {id: 'calc', label: 'Calculator', category: 'science', svgBody: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="10" y2="11"/><line x1="14" y1="11" x2="16" y2="11"/><line x1="8" y1="16" x2="10" y2="16"/><line x1="14" y1="16" x2="16" y2="16"/>'},
  {id: 'globe', label: 'Globe', category: 'science', svgBody: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'},
  {id: 'heart', label: 'Favorite', category: 'status', svgBody: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>'},
  {id: 'trophy', label: 'Trophy', category: 'study', svgBody: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>'},
  {id: 'lock', label: 'Lock', category: 'office', svgBody: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'},
  {id: 'key', label: 'Key Concept', category: 'study', svgBody: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>'},
  {id: 'link', label: 'Link', category: 'office', svgBody: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'},
  {id: 'calendar', label: 'Calendar', category: 'office', svgBody: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'},
  {id: 'mail', label: 'Mail', category: 'office', svgBody: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'},
  {id: 'compass', label: 'Compass', category: 'science', svgBody: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>'},
  {id: 'zap', label: 'Quick Tip', category: 'status', svgBody: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'},
  {id: 'question', label: 'Doubt / Q?', category: 'study', svgBody: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>'},
];

/** Render a local icon to a crisp standalone PNG data URL (or SVG data URL in Node). */
export function renderLocalIconToSvgDataUrl(
  icon: LocalIconDef,
  color = '#D93025',
  size = 96
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon.svgBody}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Rasterize an SVG data URL to PNG data URL in the browser so pdf-lib embeds it universally. */
export async function rasterizeSvgDataUrlToPng(
  svgDataUrl: string,
  size = 160
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return svgDataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(svgDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const png = canvas.toDataURL('image/png');
        canvas.width = 0;
        canvas.height = 0;
        resolve(png);
      } catch {
        resolve(svgDataUrl);
      }
    };
    img.onerror = () => resolve(svgDataUrl);
    img.src = svgDataUrl;
  });
}

// ---------------------------------------------------------------------------
// Offline Equation Formatter & Symbol Catalog
// ---------------------------------------------------------------------------

export interface EquationTemplate {
  id: string;
  label: string;
  latex: string;
}

export const EQUATION_TEMPLATES: EquationTemplate[] = [
  {id: 'quadratic', label: 'Quadratic Formula', latex: 'x = (-b \\pm \\sqrt{b^2 - 4ac}) / (2a)'},
  {id: 'pythagoras', label: 'Pythagorean', latex: 'a^2 + b^2 = c^2'},
  {id: 'newton', label: 'Newton 2nd Law', latex: 'F = m \\times a'},
  {id: 'kinematics', label: 'Kinematics', latex: 's = ut + \\frac{1}{2}at^2'},
  {id: 'einstein', label: 'Mass-Energy', latex: 'E = mc^2'},
  {id: 'integral', label: 'Definite Integral', latex: '\\int_a^b f(x)\\,dx = F(b) - F(a)'},
  {id: 'sum', label: 'Summation', latex: '\\sum_{i=1}^n i = \\frac{n(n+1)}{2}'},
  {id: 'euler', label: "Euler's Identity", latex: 'e^{i\\pi} + 1 = 0'},
  {id: 'ohm', label: "Ohm's Law", latex: 'V = I \\cdot R'},
  {id: 'area-circle', label: 'Circle Area', latex: 'A = \\pi r^2'},
];

const SUP_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ',
};

const SUB_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  'a': 'ₐ', 'e': 'ₑ', 'i': 'ᵢ', 'n': 'ₙ', 'x': 'ₓ',
};

function toSuper(s: string): string {
  return s
    .split('')
    .map((ch) => SUP_MAP[ch] ?? ch)
    .join('');
}

function toSub(s: string): string {
  return s
    .split('')
    .map((ch) => SUB_MAP[ch] ?? ch)
    .join('');
}

/** Convert LaTeX-lite math expression to clean offline readable Unicode equation text. */
export function formatEquationExpression(expr: string): string {
  let out = expr.trim();
  const replacements: Array<[RegExp, string]> = [
    [/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)'],
    [/\\sqrt\{([^}]+)\}/g, '√($1)'],
    [/\\pm/g, '±'],
    [/\\times/g, '×'],
    [/\\cdot/g, '·'],
    [/\\div/g, '÷'],
    [/\\neq/g, '≠'],
    [/\\approx/g, '≈'],
    [/\\leq/g, '≤'],
    [/\\geq/g, '≥'],
    [/\\infty/g, '∞'],
    [/\\int/g, '∫'],
    [/\\sum/g, '∑'],
    [/\\prod/g, '∏'],
    [/\\partial/g, '∂'],
    [/\\nabla/g, '∇'],
    [/\\alpha/g, 'α'],
    [/\\beta/g, 'β'],
    [/\\gamma/g, 'γ'],
    [/\\delta/g, 'δ'],
    [/\\theta/g, 'θ'],
    [/\\lambda/g, 'λ'],
    [/\\mu/g, 'μ'],
    [/\\pi/g, 'π'],
    [/\\sigma/g, 'σ'],
    [/\\phi/g, 'φ'],
    [/\\omega/g, 'ω'],
    [/\\Delta/g, 'Δ'],
    [/\\Omega/g, 'Ω'],
    [/\\rightarrow|\\to/g, '→'],
    [/\\Rightarrow/g, '⇒'],
    [/\\,\\s*/g, ' '],
  ];
  for (const [re, rep] of replacements) {
    out = out.replace(re, rep);
  }
  out = out.replace(/\^\{([^}]+)\}/g, (_, g: string) => toSuper(g));
  out = out.replace(/\^([0-9a-zA-Z+-])/g, (_, g: string) => toSuper(g));
  out = out.replace(/_\{([^}]+)\}/g, (_, g: string) => toSub(g));
  out = out.replace(/_([0-9a-zA-Z+-])/g, (_, g: string) => toSub(g));
  return out;
}

export const SYMBOL_CATALOG: Array<{category: string; symbols: string[]}> = [
  {
    category: 'Math & Logic',
    symbols: ['±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '√', '∑', '∫', '∂', '∆', '∴', '∵', '∈', '∉', '⊂', '∪', '∩', '∀', '∃', '°', '′'],
  },
  {
    category: 'Greek',
    symbols: ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'λ', 'μ', 'ν', 'ξ', 'π', 'ρ', 'σ', 'τ', 'φ', 'χ', 'ψ', 'ω', 'Δ', 'Σ', 'Φ', 'Ω'],
  },
  {
    category: 'Currency',
    symbols: ['₹', '$', '€', '£', '¥', '¢', '₩', '₽'],
  },
  {
    category: 'Arrows & Marks',
    symbols: ['→', '←', '↑', '↓', '↔', '⇒', '⇐', '⇔', '✓', '✗', '★', '☆', '•', '§', '¶', '©', '®', '™'],
  },
];

// ---------------------------------------------------------------------------
// Home Text Formatting Helpers (Run 3D)
// ---------------------------------------------------------------------------

export function transformTextCase(text: string, mode: TextCaseMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.replace(
        /\b([a-zA-Z])([a-zA-Z]*)/g,
        (_, first: string, rest: string) => first.toUpperCase() + rest.toLowerCase()
      );
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*[a-z])|([.!?]\s+[a-z])/g, (m) => m.toUpperCase());
    case 'toggle':
      return text
        .split('')
        .map((ch) =>
          ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()
        )
        .join('');
  }
}

export function toggleBulletList(text: string): string {
  const lines = text.split('\n');
  const allBulleted = lines.every((l) => !l.trim() || /^\s*•\s/.test(l));
  return lines
    .map((l) => {
      if (!l.trim()) return l;
      const stripped = l.replace(/^\s*(•|\d+\.)\s+/, '');
      return allBulleted ? stripped : `• ${stripped}`;
    })
    .join('\n');
}

export function toggleNumberedList(text: string): string {
  const lines = text.split('\n');
  const allNumbered = lines.every((l) => !l.trim() || /^\s*\d+\.\s/.test(l));
  let idx = 1;
  return lines
    .map((l) => {
      if (!l.trim()) return l;
      const stripped = l.replace(/^\s*(•|\d+\.)\s+/, '');
      return allNumbered ? stripped : `${idx++}. ${stripped}`;
    })
    .join('\n');
}

export function getParagraphStylePreset(
  style: ParagraphStyleId
): Partial<TextEditFormatStyle> {
  switch (style) {
    case 'h1':
      return {
        paragraphStyle: 'h1',
        fontSize: 22,
        isBold: true,
        isItalic: false,
        lineHeight: 1.25,
      };
    case 'h2':
      return {
        paragraphStyle: 'h2',
        fontSize: 17,
        isBold: true,
        isItalic: false,
        lineHeight: 1.3,
      };
    case 'h3':
      return {
        paragraphStyle: 'h3',
        fontSize: 14,
        isBold: true,
        isItalic: false,
        lineHeight: 1.32,
      };
    case 'no-spacing':
      return {
        paragraphStyle: 'no-spacing',
        fontSize: 12,
        isBold: false,
        isItalic: false,
        lineHeight: 1.05,
        letterSpacing: 0,
      };
    case 'normal':
    default:
      return {
        paragraphStyle: 'normal',
        fontSize: 13,
        isBold: false,
        isItalic: false,
        lineHeight: 1.4,
        letterSpacing: 0,
      };
  }
}

export function getClearedTextFormat(
  baseFontFamily: TextEditFormatStyle['fontFamily'] = 'sans'
): TextEditFormatStyle {
  return {
    fontFamily: baseFontFamily,
    fontSize: 13,
    isBold: false,
    isItalic: false,
    isUnderline: false,
    isStrikethrough: false,
    isSubscript: false,
    isSuperscript: false,
    paragraphStyle: 'normal',
    indentLevel: 0,
    color: '#141B29',
    highlightBgColor: 'transparent',
    textAlign: 'left',
    lineHeight: 1.4,
    letterSpacing: 0,
  };
}

// ---------------------------------------------------------------------------
// Document Word Count & Statistics (Run 3D)
// ---------------------------------------------------------------------------

export interface DocumentStatistics {
  pages: number;
  words: number;
  charactersWithSpaces: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  estimatedReadingMinutes: number;
  highlights: number;
  notesAndComments: number;
  tables: number;
  charts: number;
  images: number;
  inkStrokes: number;
}

export function computeDocumentStats(input: {
  pageTexts: string[];
  numPages: number;
  annotations: PdfAnnotation[];
  stylusStrokes: StylusStroke[];
  notebookDocState?: NotebookDocState;
}): DocumentStatistics {
  const combined = input.pageTexts.join('\n\n').trim();
  const extraTexts: string[] = [];
  for (const ann of input.annotations) {
    if ((ann.tool === 'text' || ann.tool === 'note' || ann.tool === 'equation') && ann.text) {
      extraTexts.push(ann.text);
    }
  }
  const fullText = [combined, ...extraTexts].filter(Boolean).join('\n\n').trim();
  const words = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;
  const charactersWithSpaces = fullText.length;
  const charactersNoSpaces = fullText.replace(/\s/g, '').length;
  const sentences = fullText
    ? fullText.split(/[.!?।]+/).filter((s) => s.trim().length > 0).length
    : 0;
  const paragraphs = fullText
    ? fullText.split(/\n{2,}/).filter((p) => p.trim().length > 0).length
    : 0;

  let highlights = 0;
  let notesAndComments = 0;
  let tables = 0;
  let charts = 0;
  let images = 0;
  for (const a of input.annotations) {
    if (a.tool === 'highlight') highlights++;
    else if (a.tool === 'note') notesAndComments++;
    else if (a.tool === 'table') tables++;
    else if (a.tool === 'chart') charts++;
    else if (a.tool === 'image') images++;
    if (a.comment && a.tool !== 'note') notesAndComments++;
  }

  if (input.notebookDocState) {
    notesAndComments += input.notebookDocState.stickyNotes.length;
    notesAndComments += Object.values(input.notebookDocState.marginNotes).filter((v) =>
      v.trim()
    ).length;
    for (const list of Object.values(input.notebookDocState.notebookTables ?? {})) {
      tables += list.length;
    }
    for (const list of Object.values(input.notebookDocState.notebookPageTables ?? {})) {
      tables += list.length;
    }
    for (const list of Object.values(input.notebookDocState.notebookPageCharts ?? {})) {
      charts += list.length;
    }
    for (const list of Object.values(input.notebookDocState.notebookPageImages ?? {})) {
      images += list.length;
    }
  }

  return {
    pages: Math.max(1, input.numPages),
    words,
    charactersWithSpaces,
    charactersNoSpaces,
    sentences,
    paragraphs,
    estimatedReadingMinutes: Math.max(1, Math.ceil(words / 220)),
    highlights,
    notesAndComments,
    tables,
    charts,
    images,
    inkStrokes: input.stylusStrokes.length + input.annotations.filter((a) => a.tool === 'ink').length,
  };
}
