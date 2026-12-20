import type {StylusPoint, StylusStroke} from '../types/document';

export interface HandwritingSample {
  id: string;
  label: string;
  category: 'digits' | 'word' | 'sentence' | 'hindi';
  language: 'eng' | 'hin';
  expectedText: string;
  width: number;
  height: number;
  strokes: StylusStroke[];
}

/**
 * Simple deterministic vector glyph library (0..1 per glyph box) so we can
 * generate realistic recorded stylus strokes for automated offline accuracy testing.
 */
const GLYPH_POLYLINES: Record<string, Array<Array<[number, number]>>> = {
  '0': [[[0.5, 0.08], [0.22, 0.16], [0.15, 0.5], [0.22, 0.84], [0.5, 0.92], [0.78, 0.84], [0.85, 0.5], [0.78, 0.16], [0.5, 0.08]]],
  '1': [[[0.28, 0.24], [0.52, 0.08], [0.52, 0.92]], [[0.25, 0.92], [0.78, 0.92]]],
  '2': [[[0.18, 0.26], [0.35, 0.1], [0.68, 0.1], [0.82, 0.26], [0.78, 0.45], [0.18, 0.92], [0.84, 0.92]]],
  '3': [[[0.2, 0.16], [0.76, 0.12], [0.82, 0.3], [0.46, 0.48], [0.82, 0.64], [0.78, 0.86], [0.2, 0.9]]],
  '4': [[[0.72, 0.92], [0.72, 0.08], [0.14, 0.64], [0.88, 0.64]]],
  '5': [[[0.8, 0.1], [0.24, 0.1], [0.2, 0.46], [0.68, 0.46], [0.84, 0.64], [0.76, 0.86], [0.2, 0.9]]],
  '6': [[[0.74, 0.12], [0.32, 0.16], [0.18, 0.48], [0.2, 0.82], [0.52, 0.92], [0.82, 0.78], [0.8, 0.54], [0.5, 0.46], [0.18, 0.56]]],
  '7': [[[0.16, 0.1], [0.84, 0.1], [0.38, 0.92]]],
  '8': [[[0.5, 0.46], [0.24, 0.34], [0.26, 0.14], [0.5, 0.08], [0.74, 0.14], [0.76, 0.34], [0.5, 0.46], [0.2, 0.64], [0.24, 0.86], [0.5, 0.92], [0.76, 0.86], [0.8, 0.64], [0.5, 0.46]]],
  '9': [[[0.82, 0.4], [0.5, 0.5], [0.2, 0.4], [0.22, 0.16], [0.5, 0.08], [0.78, 0.16], [0.82, 0.42], [0.76, 0.8], [0.46, 0.92], [0.24, 0.86]]],
  'A': [[[0.14, 0.92], [0.5, 0.08], [0.86, 0.92]], [[0.28, 0.62], [0.72, 0.62]]],
  'B': [[[0.2, 0.08], [0.2, 0.92]], [[0.2, 0.08], [0.68, 0.08], [0.82, 0.22], [0.78, 0.42], [0.2, 0.48], [0.76, 0.52], [0.84, 0.72], [0.72, 0.92], [0.2, 0.92]]],
  'C': [[[0.84, 0.24], [0.64, 0.08], [0.34, 0.1], [0.16, 0.32], [0.16, 0.68], [0.34, 0.9], [0.64, 0.92], [0.84, 0.76]]],
  'D': [[[0.2, 0.08], [0.2, 0.92]], [[0.2, 0.08], [0.58, 0.08], [0.82, 0.28], [0.82, 0.72], [0.58, 0.92], [0.2, 0.92]]],
  'E': [[[0.8, 0.1], [0.2, 0.1], [0.2, 0.9], [0.8, 0.9]], [[0.2, 0.49], [0.7, 0.49]]],
  'F': [[[0.8, 0.1], [0.2, 0.1], [0.2, 0.92]], [[0.2, 0.5], [0.68, 0.5]]],
  'G': [[[0.82, 0.24], [0.62, 0.08], [0.3, 0.12], [0.16, 0.4], [0.18, 0.74], [0.42, 0.92], [0.76, 0.88], [0.84, 0.54], [0.54, 0.54]]],
  'H': [[[0.2, 0.08], [0.2, 0.92]], [[0.8, 0.08], [0.8, 0.92]], [[0.2, 0.5], [0.8, 0.5]]],
  'I': [[[0.28, 0.1], [0.72, 0.1]], [[0.5, 0.1], [0.5, 0.9]], [[0.28, 0.9], [0.72, 0.9]]],
  'K': [[[0.2, 0.08], [0.2, 0.92]], [[0.82, 0.1], [0.2, 0.54], [0.84, 0.92]]],
  'L': [[[0.22, 0.08], [0.22, 0.9], [0.82, 0.9]]],
  'M': [[[0.14, 0.92], [0.18, 0.1], [0.5, 0.62], [0.82, 0.1], [0.86, 0.92]]],
  'N': [[[0.18, 0.92], [0.18, 0.1], [0.82, 0.92], [0.82, 0.1]]],
  'O': [[[0.5, 0.08], [0.2, 0.22], [0.14, 0.5], [0.2, 0.78], [0.5, 0.92], [0.8, 0.78], [0.86, 0.5], [0.8, 0.22], [0.5, 0.08]]],
  'P': [[[0.2, 0.92], [0.2, 0.1], [0.68, 0.1], [0.84, 0.24], [0.82, 0.42], [0.66, 0.54], [0.2, 0.54]]],
  'R': [[[0.2, 0.92], [0.2, 0.1], [0.68, 0.1], [0.82, 0.24], [0.8, 0.42], [0.64, 0.52], [0.2, 0.52]], [[0.52, 0.52], [0.84, 0.92]]],
  'S': [[[0.8, 0.22], [0.62, 0.08], [0.3, 0.1], [0.18, 0.26], [0.24, 0.42], [0.76, 0.56], [0.82, 0.74], [0.68, 0.9], [0.3, 0.92], [0.18, 0.78]]],
  'T': [[[0.12, 0.1], [0.88, 0.1]], [[0.5, 0.1], [0.5, 0.92]]],
  'U': [[[0.18, 0.1], [0.18, 0.68], [0.34, 0.9], [0.66, 0.9], [0.82, 0.68], [0.82, 0.1]]],
  'W': [[[0.1, 0.1], [0.26, 0.92], [0.5, 0.36], [0.74, 0.92], [0.9, 0.1]]],
  'a': [[[0.74, 0.46], [0.46, 0.38], [0.22, 0.52], [0.2, 0.78], [0.42, 0.92], [0.74, 0.8], [0.76, 0.38], [0.76, 0.92]]],
  'b': [[[0.22, 0.08], [0.22, 0.92]], [[0.22, 0.52], [0.48, 0.38], [0.76, 0.5], [0.78, 0.76], [0.54, 0.92], [0.22, 0.82]]],
  'd': [[[0.76, 0.08], [0.76, 0.92]], [[0.76, 0.52], [0.48, 0.38], [0.22, 0.52], [0.2, 0.78], [0.46, 0.92], [0.76, 0.82]]],
  'e': [[[0.18, 0.64], [0.82, 0.64], [0.8, 0.46], [0.54, 0.36], [0.26, 0.44], [0.16, 0.66], [0.24, 0.86], [0.56, 0.92], [0.8, 0.82]]],
  'g': [[[0.76, 0.48], [0.46, 0.36], [0.22, 0.5], [0.22, 0.76], [0.5, 0.88], [0.76, 0.72]], [[0.76, 0.38], [0.76, 0.96], [0.58, 1.08], [0.28, 1.06]]],
  'h': [[[0.22, 0.08], [0.22, 0.92]], [[0.22, 0.54], [0.46, 0.38], [0.7, 0.44], [0.76, 0.66], [0.76, 0.92]]],
  'k': [[[0.22, 0.08], [0.22, 0.92]], [[0.78, 0.38], [0.22, 0.68], [0.8, 0.92]]],
  'l': [[[0.5, 0.08], [0.5, 0.92]]],
  'n': [[[0.22, 0.38], [0.22, 0.92]], [[0.22, 0.52], [0.46, 0.38], [0.72, 0.44], [0.78, 0.66], [0.78, 0.92]]],
  'o': [[[0.5, 0.38], [0.24, 0.48], [0.18, 0.66], [0.26, 0.86], [0.5, 0.92], [0.76, 0.84], [0.82, 0.64], [0.74, 0.46], [0.5, 0.38]]],
  'p': [[[0.22, 0.38], [0.22, 1.1]], [[0.22, 0.5], [0.52, 0.38], [0.78, 0.5], [0.8, 0.76], [0.54, 0.9], [0.22, 0.82]]],
  'r': [[[0.26, 0.38], [0.26, 0.92]], [[0.26, 0.56], [0.48, 0.4], [0.74, 0.42]]],
  't': [[[0.44, 0.14], [0.44, 0.86], [0.62, 0.92], [0.76, 0.86]], [[0.22, 0.42], [0.72, 0.42]]],
};

function interpolatePolyline(
  pts: Array<[number, number]>,
  stepsPerSeg = 4
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    for (let s = 0; s < stepsPerSeg; s++) {
      const f = s / stepsPerSeg;
      out.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function buildStrokeSampleFromText(
  id: string,
  label: string,
  category: HandwritingSample['category'],
  language: 'eng' | 'hin',
  text: string,
  options?: {width?: number; height?: number; jitterPx?: number}
): HandwritingSample {
  const width = options?.width ?? 760;
  const height = options?.height ?? 180;
  const jitter = options?.jitterPx ?? 0.6;
  const chars = text.split('');
  const padX = 48;
  const usableW = Math.max(120, width - padX * 2);
  const slotW = Math.min(54, usableW / Math.max(1, chars.length));
  const glyphH = Math.min(92, height * 0.56);
  const startY = (height - glyphH) * 0.5;
  const startX = padX + (usableW - slotW * chars.length) * 0.5;

  const strokes: StylusStroke[] = [];
  let timeMs = 0;
  let seed = 17;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff - 0.5;
  };

  chars.forEach((ch, idx) => {
    if (ch === ' ') return;
    const polylines =
      GLYPH_POLYLINES[ch] ?? GLYPH_POLYLINES[ch.toUpperCase()] ?? [];
    const gx = startX + idx * slotW + slotW * 0.08;
    const gw = slotW * 0.82;
    polylines.forEach((pl, sIdx) => {
      const dense = interpolatePolyline(pl, 3);
      const points: StylusPoint[] = dense.map(([nx, ny], pIdx) => {
        const px = gx + nx * gw + rand() * jitter;
        const py = startY + ny * glyphH + rand() * jitter;
        timeMs += 14;
        return {
          x: Math.max(0.01, Math.min(0.99, px / width)),
          y: Math.max(0.01, Math.min(0.99, py / height)),
          p: 0.45 + 0.25 * Math.sin((pIdx / Math.max(1, dense.length)) * Math.PI),
          t: timeMs,
        };
      });
      strokes.push({
        id: `${id}-s-${idx}-${sIdx}`,
        pageNumber: 1,
        surface: 'pdf',
        tool: 'pen',
        color: '#141B29',
        width: 4.5,
        opacity: 1,
        inputType: 'stylus',
        points,
        createdAt: 1700000000000 + timeMs,
      });
      timeMs += 40;
    });
  });

  return {
    id,
    label,
    category,
    language,
    expectedText: text,
    width,
    height,
    strokes,
  };
}

/**
 * Hand-coded Devanagari sample strokes approximating "नमस्ते" (namaste)
 * with shirorekha top bar for honest Hindi offline accuracy benchmarking.
 */
function buildHindiNamasteSample(): HandwritingSample {
  const width = 760;
  const height = 200;
  const rawStrokes: Array<Array<[number, number]>> = [
    // Shirorekha (top bar)
    [[140, 74], [540, 74]],
    // न (na)
    [[188, 74], [188, 146]],
    [[188, 108], [150, 108], [148, 122], [164, 122]],
    // म (ma)
    [[232, 74], [232, 122], [218, 120], [228, 108], [264, 108]],
    [[264, 74], [264, 146]],
    // स (sa)
    [[316, 74], [312, 98], [296, 108], [318, 144]],
    [[312, 108], [344, 108]],
    [[344, 74], [344, 146]],
    // त (ta) with halant
    [[388, 74], [388, 146]],
    [[388, 108], [364, 108], [364, 144]],
    [[378, 148], [398, 162]],
    // े (e matra)
    [[448, 74], [448, 146]],
    [[448, 108], [418, 108], [418, 144]],
    [[448, 72], [430, 42]],
  ];

  let t = 0;
  const strokes: StylusStroke[] = rawStrokes.map((pts, i) => {
    const dense = interpolatePolyline(pts, 4);
    const points: StylusPoint[] = dense.map(([px, py]) => {
      t += 16;
      return {x: px / width, y: py / height, p: 0.65, t};
    });
    return {
      id: `hindi-namaste-${i}`,
      pageNumber: 1,
      surface: 'pdf',
      tool: 'pen',
      color: '#141B29',
      width: 5,
      opacity: 1,
      inputType: 'stylus',
      points,
      createdAt: 1700000000000 + t,
    };
  });

  return {
    id: 'sample-hindi-namaste',
    label: 'Hindi sample (नमस्ते)',
    category: 'hindi',
    language: 'hin',
    expectedText: 'नमस्ते',
    width,
    height,
    strokes,
  };
}

export const RECORDED_HANDWRITING_SAMPLES: HandwritingSample[] = [
  buildStrokeSampleFromText(
    'sample-digits',
    'Digits (0123456789)',
    'digits',
    'eng',
    '0123456789',
    {width: 780, height: 170, jitterPx: 0.4}
  ),
  buildStrokeSampleFromText(
    'sample-word-hello',
    'Lowercase word (hello)',
    'word',
    'eng',
    'hello',
    {width: 540, height: 170, jitterPx: 0.4}
  ),
  buildStrokeSampleFromText(
    'sample-word-note',
    'Lowercase word (note)',
    'word',
    'eng',
    'note',
    {width: 480, height: 170, jitterPx: 0.4}
  ),
  buildStrokeSampleFromText(
    'sample-word-book',
    'Lowercase word (book)',
    'word',
    'eng',
    'book',
    {width: 480, height: 170, jitterPx: 0.4}
  ),
  buildStrokeSampleFromText(
    'sample-block-capitals',
    'Block capitals (HELLO NOTE)',
    'word',
    'eng',
    'HELLO NOTE',
    {width: 820, height: 170, jitterPx: 0.35}
  ),
  buildStrokeSampleFromText(
    'sample-sentence',
    'Sentence (read page one)',
    'sentence',
    'eng',
    'read page one',
    {width: 920, height: 170, jitterPx: 0.35}
  ),
  buildHindiNamasteSample(),
];
