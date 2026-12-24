/**
 * Real Notebook Mode Engine — 100% offline procedural aesthetics.
 *
 * Provides:
 *  - Mildliner pastel highlighter swatch bar palette
 *  - Procedural inline SVG paper grain texture (zero network, tiny payload)
 *  - Smart ink-on-paper blend styles (multiply on light, screen + invert on dark)
 *  - Binding & spine metadata helpers (spiral-left, spiral-top, stitched, none)
 *  - Typography pairing helpers backed by the existing Font Manager
 */
import type {CSSProperties} from 'react';
import type {NotebookBindingStyle, NotebookFontFamily} from '../types/document';

export interface MildlinerSwatch {
  id: string;
  label: string;
  hex: string;
  borderHex: string;
  textHex: string;
}

export const MILDLINER_PALETTE: MildlinerSwatch[] = [
  {
    id: 'yellow',
    label: 'Soft Yellow',
    hex: '#FEF08A',
    borderHex: '#EAB308',
    textHex: '#422006',
  },
  {
    id: 'mint',
    label: 'Mint Green',
    hex: '#BBF7D0',
    borderHex: '#22C55E',
    textHex: '#052E16',
  },
  {
    id: 'pink',
    label: 'Blush Pink',
    hex: '#FBCFE8',
    borderHex: '#EC4899',
    textHex: '#500724',
  },
  {
    id: 'sky',
    label: 'Sky Blue',
    hex: '#BAE6FD',
    borderHex: '#0EA5E9',
    textHex: '#082F49',
  },
  {
    id: 'lavender',
    label: 'Lavender',
    hex: '#DDD6FE',
    borderHex: '#8B5CF6',
    textHex: '#2E1065',
  },
  {
    id: 'peach',
    label: 'Peach',
    hex: '#FED7AA',
    borderHex: '#F97316',
    textHex: '#431407',
  },
];

export const BINDING_OPTIONS: Array<{
  id: NotebookBindingStyle;
  label: string;
  hint: string;
}> = [
  {id: 'spiral-left', label: 'Spiral Left', hint: 'Wire coils along left edge'},
  {id: 'spiral-top', label: 'Spiral Top', hint: 'Wire coils along top edge'},
  {id: 'stitched', label: 'Stitched Spine', hint: 'Subtle thread-bound crease'},
  {id: 'none', label: 'Clean Flat', hint: 'Flat minimalist sheet'},
];

export const DEFAULT_HEADER_FONT: NotebookFontFamily = 'caveat';
export const DEFAULT_BODY_FONT: NotebookFontFamily = 'sans';

/**
 * Lightweight deterministic inline SVG noise grain overlay for realistic matte paper texture.
 * Rendered completely offline without external image files.
 */
const PAPER_GRAIN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='ffg'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='180' height='180' filter='url(%23ffg)' opacity='0.55'/></svg>`;
export const PAPER_GRAIN_DATA_URI = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(PAPER_GRAIN_SVG)}")`;

export function getPaperGrainOverlayStyle(
  enabled?: boolean,
  opacity = 0.11,
  isDark = false
): CSSProperties | undefined {
  if (!enabled) return undefined;
  const clamped = Math.max(0.03, Math.min(0.28, opacity));
  return {
    backgroundImage: PAPER_GRAIN_DATA_URI,
    backgroundSize: '180px 180px',
    opacity: isDark ? clamped * 0.72 : clamped,
    mixBlendMode: isDark ? 'screen' : 'multiply',
  };
}

/**
 * Smart ink-on-paper blending style so SVGs & illustrations sit directly ON
 * grid/dot/ruled lines like fineliner ink instead of opaque white stickers.
 */
export function getInkOnPaperBlendStyle(
  isDarkPaper: boolean,
  enabled = true
): CSSProperties {
  if (!enabled) return {};
  if (isDarkPaper) {
    return {
      mixBlendMode: 'screen',
      filter: 'invert(0.88) hue-rotate(180deg) contrast(1.06)',
    };
  }
  return {
    mixBlendMode: 'multiply',
  };
}

/**
 * Helper to generate inline CSS styles for a Mildliner highlighter backdrop.
 */
export function getMildlinerHighlightStyle(hex?: string): CSSProperties {
  const col = hex || MILDLINER_PALETTE[0].hex;
  return {
    background: `linear-gradient(104deg, transparent 0.8%, ${col}cc 2.5%, ${col}f0 96%, transparent 99%)`,
    borderRadius: '3px',
    padding: '0 4px',
  };
}

/**
 * Resolve legacy `spineStyle` and newer `bindingStyle` seamlessly.
 */
export function resolveBindingStyle(
  bindingStyle?: NotebookBindingStyle,
  legacySpineStyle?: 'stitched' | 'spiral' | 'none'
): NotebookBindingStyle {
  if (bindingStyle) return bindingStyle;
  if (legacySpineStyle === 'spiral') return 'spiral-left';
  if (legacySpineStyle === 'stitched') return 'stitched';
  return 'none';
}

export function getBindingCoilPositions(edge: 'left' | 'top', count = 14): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(((i + 0.5) / count) * 100);
  }
  void edge;
  return out;
}
