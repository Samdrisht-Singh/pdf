import katex from 'katex';

export interface MathSegment {
  type: 'text' | 'math';
  content: string;
  display: boolean;
}

const HAS_LATEX_CMD_RE =
  /\\(?:frac|dfrac|tfrac|text|mathrm|mathbf|sqrt|sum|prod|int|oint|lim|infty|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|times|div|cdot|pm|leq|geq|neq|approx|to|rightarrow|Rightarrow|left|right|overline|hat|bar|vec)\b/;

/**
 * Splits a string into plain text and LaTeX math segments without misclassifying
 * ordinary currency amounts like "$25" or "$12.50 - $40".
 */
export function detectAndSplitMathSegments(input: string): MathSegment[] {
  if (!input) return [];

  // Match $$...$$, \[...\], \(...\), or single $...$ (non-currency)
  const tokenRe =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]{1,180}?)\$/g;

  const segments: MathSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(input)) !== null) {
    const start = match.index;
    const rawBlock = match[0];

    // If single $...$, avoid matching plain currency like "$10 and $20"
    if (match[4] !== undefined) {
      const inner = match[4].trim();
      const looksLikeCurrencyPair =
        /^\d+(?:[.,]\d+)?(?:\s*(?:to|-|–|and|or|,)\s*\$?\d+(?:[.,]\d+)?)?$/i.test(inner) ||
        (/^\d/.test(inner) && !/[\\^_=+*/<>≤≥≠≈]|\\frac|\\sqrt/.test(inner));
      if (!inner || looksLikeCurrencyPair) {
        continue;
      }
      // Require either LaTeX command, math operator, or balanced variable relation
      const looksLikeMath =
        HAS_LATEX_CMD_RE.test(inner) ||
        /[=^_±×÷∑∫√∞≈≠≤≥]|\\/.test(inner) ||
        /^[A-Za-z0-9()+\-*/.,\s]{2,}$/.test(inner) && /[+\-*/=]/.test(inner);
      if (!looksLikeMath) continue;
    }

    if (start > lastIndex) {
      pushTextWithBareLatex(segments, input.slice(lastIndex, start));
    }

    if (match[1] !== undefined) {
      segments.push({type: 'math', content: match[1].trim(), display: true});
    } else if (match[2] !== undefined) {
      segments.push({type: 'math', content: match[2].trim(), display: true});
    } else if (match[3] !== undefined) {
      segments.push({type: 'math', content: match[3].trim(), display: false});
    } else if (match[4] !== undefined) {
      segments.push({type: 'math', content: match[4].trim(), display: false});
    }

    lastIndex = start + rawBlock.length;
  }

  if (lastIndex < input.length) {
    pushTextWithBareLatex(segments, input.slice(lastIndex));
  }

  return segments;
}

function pushTextWithBareLatex(out: MathSegment[], slice: string): void {
  if (!slice) return;
  if (!HAS_LATEX_CMD_RE.test(slice)) {
    out.push({type: 'text', content: slice, display: false});
    return;
  }

  // Detect standalone bare expressions such as:
  // "Formula: \text{Average Order Value} = \frac{\text{Total Revenue}}{\text{Total Orders}}"
  const bareExprRe =
    /(?:\\(?:text|mathrm|mathbf)\{[^{}]*\}|[A-Za-z0-9()]+)\s*(?:=|[+\-*/])\s*(?:\\(?:frac|dfrac|tfrac|sqrt|text|mathrm|sum|int)\b[^\n;,.!?]*|[A-Za-z0-9\\{}^_+\-*/().\s]+)|\\(?:frac|dfrac|tfrac|sqrt)\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}(?:\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})?/g;

  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = bareExprRe.exec(slice)) !== null) {
    const tex = m[0].trim();
    if (!HAS_LATEX_CMD_RE.test(tex)) continue;
    if (m.index > last) {
      out.push({type: 'text', content: slice.slice(last, m.index), display: false});
    }
    out.push({type: 'math', content: tex, display: false});
    last = m.index + m[0].length;
  }
  if (last < slice.length) {
    out.push({type: 'text', content: slice.slice(last), display: false});
  }
}

export function containsMathExpression(input: string): boolean {
  if (!input) return false;
  return detectAndSplitMathSegments(input).some((s) => s.type === 'math');
}

/**
 * Converts a LaTeX math expression into clean, human-readable text as a graceful
 * fallback when KaTeX parsing fails or when exporting to WinAnsi PDF text.
 */
export function latexToCleanReadableText(tex: string): string {
  if (!tex) return '';
  let s = tex.trim();

  // Strip surrounding delimiters if present
  s = s.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim();

  // Unwrap \text{...}, \mathrm{...}, \mathbf{...}
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^{}]*)\}/g, '$1');
  }

  // Convert nested \frac{a}{b} -> a ÷ b cleanly
  for (let pass = 0; pass < 4; pass++) {
    s = s.replace(
      /\\(?:d|t)?frac\{([^{}]*)\}\{([^{}]*)\}/g,
      (_all, num: string, den: string) => {
        const cleanNum = num.trim();
        const cleanDen = den.trim();
        return `${cleanNum} ÷ ${cleanDen}`;
      }
    );
  }

  // Square roots
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');

  const replacements: Array<[RegExp, string]> = [
    [/\\times\b/g, '×'],
    [/\\div\b/g, '÷'],
    [/\\cdot\b/g, '·'],
    [/\\pm\b/g, '±'],
    [/\\leq\b/g, '≤'],
    [/\\geq\b/g, '≥'],
    [/\\neq\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\infty\b/g, '∞'],
    [/\\sum\b/g, '∑'],
    [/\\prod\b/g, '∏'],
    [/\\int\b/g, '∫'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\delta\b/g, 'δ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\theta\b/g, 'θ'],
    [/\\lambda\b/g, 'λ'],
    [/\\mu\b/g, 'μ'],
    [/\\pi\b/g, 'π'],
    [/\\sigma\b/g, 'σ'],
    [/\\omega\b/g, 'ω'],
    [/\\Omega\b/g, 'Ω'],
    [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\Rightarrow\b/g, '⇒'],
    [/\\left|\\right/g, ''],
    [/\\[,;:! ]/g, ' '],
  ];
  for (const [re, rep] of replacements) {
    s = s.replace(re, rep);
  }

  // Clean stray braces/backslashes and collapse whitespace
  s = s
    .replace(/\\frac\b/g, '')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

/**
 * Formats any full paragraph/line containing inline `$...$` / `$$...$$` / `\frac`
 * into clean human-readable text (for PDF text export & plain-text preview).
 */
export function formatTextWithReadableMath(input: string): string {
  if (!input) return '';
  const segs = detectAndSplitMathSegments(input);
  if (segs.every((s) => s.type === 'text')) return input;
  return segs
    .map((s) => (s.type === 'math' ? latexToCleanReadableText(s.content) : s.content))
    .join('')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Renders a LaTeX expression offline using KaTeX.
 * Never throws and never emits red `.katex-error` markup: falls back to clean readable text.
 */
export function renderLatexOffline(
  tex: string,
  displayMode = false
): {html: string; fallbackText: string; usedKaTeX: boolean} {
  const cleanTex = tex
    .trim()
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/^\$|\$$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .replace(/^\\\(|\\\)$/g, '')
    .trim();
  const fallbackText = latexToCleanReadableText(cleanTex);
  if (!cleanTex) {
    return {html: '', fallbackText: '', usedKaTeX: false};
  }
  try {
    const html = katex.renderToString(cleanTex, {
      displayMode,
      throwOnError: true,
      strict: false,
      trust: false,
      output: 'html',
    });
    return {html, fallbackText, usedKaTeX: true};
  } catch {
    return {html: '', fallbackText, usedKaTeX: false};
  }
}
