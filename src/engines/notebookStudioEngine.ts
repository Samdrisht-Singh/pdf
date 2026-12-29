/**
 * Advanced Notebook Customization Studio Engine — 100% offline-first.
 *
 * Manages:
 *  - Default NotebookStudioConfig & category reset helpers
 *  - Paper materials (9), Layout presets (10), Pen types (8), Ink styles (6),
 *    Highlighter types (7) & curated colors (10)
 *  - Heading decorations (12), Stationery stickers/icons, Corner ornaments, Borders, Ribbons
 *  - 12 ready-to-use physical notebook presets
 *  - Custom theme persistence (save / rename / duplicate / delete / restore)
 *  - Per-document movable decoration persistence
 *  - Deterministic procedural SVG helpers for torn/rough/irregular/perforated/scalloped edges
 */
import type {
  NotebookCustomTheme,
  NotebookStudioConfig,
  PaperEdgeStyle,
  PaperMaterialId,
  SpiralMaterial,
  StudioBorderStyle,
  StudioCornerOrnament,
  StudioDecorationItem,
  StudioHeadingStyle,
  StudioHighlighterType,
  StudioInkStyle,
  StudioLayoutPreset,
  StudioPageSizePreset,
  StudioPenType,
  StudioRibbonStyle,
} from '../types/document';

const CUSTOM_THEMES_STORAGE_KEY = 'folioforge_studio_themes_v1';
const DOC_DECORATIONS_PREFIX = 'folioforge_studio_decors_v1::';

export const DEFAULT_STUDIO_CONFIG: NotebookStudioConfig = {
  binding: {
    spiralType: 'none',
    spiralMaterial: 'silver',
    spiralCustomColor: '#94A3B8',
    bindingPosition: 'left',
    coverStyle: 'stitched',
    coverColor: '#334155',
    coilDiameter: 18,
    coilThickness: 2.4,
    coilSpacing: 32,
    coilCount: 14,
    spiralLengthPct: 92,
    edgeOffset: 0,
  },
  paper: {
    material: 'cream',
    textureIntensity: 0.22,
    grain: 0.25,
    roughness: 0.15,
    brightness: 1.0,
    warmth: 0.04,
    opacity: 1,
    noise: 0.12,
    edgeStyle: 'clean',
    tearIntensity: 0.45,
    edgeIrregularity: 0.4,
    tearDepth: 6,
    pageSizePreset: 'A4',
    customWidthPx: 820,
    innerMarginPx: 18,
  },
  layout: {
    preset: 'college',
    lineThickness: 1,
    lineOpacity: 0.34,
    marginLinePositionPct: 11,
    gridSizeX: 24,
    gridSizeY: 24,
    dotSpacing: 22,
    dotSize: 1.8,
  },
  pen: {
    penType: 'gel',
    inkStyle: 'black-gel',
    color: '#1E293B',
    width: 2.2,
    opacity: 0.96,
    pressureSensitive: true,
    smoothness: 0.6,
    texture: 0.08,
    intensity: 0.95,
  },
  highlighter: {
    type: 'pastel',
    color: '#FEF08A',
    opacity: 0.38,
    thickness: 18,
    edgeSoftness: 0.25,
    texture: 0.12,
    layeringIntensity: 0.32,
    capStyle: 'round',
  },
  border: {
    style: 'none',
    color: '#64748B',
    thickness: 1.4,
    opacity: 0.45,
    spacing: 14,
    cornerOrnament: 'none',
  },
  ribbon: {
    enabled: false,
    style: 'classic',
    color: '#B91C1C',
    label: '',
    positionPct: 82,
    lengthPx: 88,
    widthPx: 26,
    topPct: 0,
  },
  advanced: {
    exportWithBinding: true,
    blendDecorations: true,
    showPageShadow: true,
  },
};

export function cloneStudioConfig(cfg?: NotebookStudioConfig): NotebookStudioConfig {
  const base = DEFAULT_STUDIO_CONFIG;
  return {
    binding: {...base.binding, ...(cfg?.binding ?? {})},
    paper: {...base.paper, ...(cfg?.paper ?? {})},
    layout: {...base.layout, ...(cfg?.layout ?? {})},
    pen: {...base.pen, ...(cfg?.pen ?? {})},
    highlighter: {...base.highlighter, ...(cfg?.highlighter ?? {})},
    border: {...base.border, ...(cfg?.border ?? {})},
    ribbon: {...base.ribbon, ...(cfg?.ribbon ?? {})},
    advanced: {...base.advanced, ...(cfg?.advanced ?? {})},
  };
}

export function resolveStudioConfig(theme: NotebookCustomTheme): NotebookStudioConfig {
  return cloneStudioConfig(theme.studio);
}

// --- Material & Color Catalogs ---

export const PAPER_MATERIALS: Array<{
  id: PaperMaterialId;
  label: string;
  paperColor: string;
  deskColor: string;
  lineColor: string;
  marginColor: string;
  inkColor: string;
  grain: number;
  roughness: number;
  warmth: number;
}> = [
  {id: 'white', label: 'Standard White', paperColor: '#FFFFFF', deskColor: '#E5E7EB', lineColor: '#60A5FA', marginColor: '#DC2626', inkColor: '#141B29', grain: 0.08, roughness: 0.05, warmth: 0},
  {id: 'cream', label: 'Cream Notebook', paperColor: '#FCF6E6', deskColor: '#E6DFD0', lineColor: '#3B82F6', marginColor: '#D93025', inkColor: '#1B2230', grain: 0.24, roughness: 0.14, warmth: 0.06},
  {id: 'ivory', label: 'Ivory Paper', paperColor: '#FFFFF2', deskColor: '#EAE7DC', lineColor: '#64748B', marginColor: '#B91C1C', inkColor: '#1F2937', grain: 0.18, roughness: 0.1, warmth: 0.05},
  {id: 'vintage', label: 'Vintage Yellow', paperColor: '#F3E5C3', deskColor: '#D7C49C', lineColor: '#8B6F47', marginColor: '#9A3412', inkColor: '#2B1F14', grain: 0.48, roughness: 0.36, warmth: 0.18},
  {id: 'recycled', label: 'Recycled Paper', paperColor: '#E7E4DC', deskColor: '#CBC7BE', lineColor: '#6B7280', marginColor: '#7C2D12', inkColor: '#1F2937', grain: 0.62, roughness: 0.48, warmth: 0.04},
  {id: 'handmade', label: 'Handmade Textured', paperColor: '#F6F0E4', deskColor: '#DDD5C4', lineColor: '#78716C', marginColor: '#9F1239', inkColor: '#292524', grain: 0.72, roughness: 0.62, warmth: 0.08},
  {id: 'smooth', label: 'Premium Smooth', paperColor: '#FDFDFB', deskColor: '#E2E8F0', lineColor: '#94A3B8', marginColor: '#0F766E', inkColor: '#0F172A', grain: 0.04, roughness: 0.02, warmth: 0.01},
  {id: 'aged', label: 'Slightly Aged', paperColor: '#EFE4CE', deskColor: '#D5C7AC', lineColor: '#9C8262', marginColor: '#991B1B', inkColor: '#2D2118', grain: 0.56, roughness: 0.4, warmth: 0.14},
  {id: 'bright', label: 'Minimalist Bright', paperColor: '#FAFCFF', deskColor: '#E2E8F0', lineColor: '#93C5FD', marginColor: '#3B82F6', inkColor: '#0F172A', grain: 0.02, roughness: 0, warmth: -0.02},
];

export const PAGE_SIZE_PRESETS: Array<{id: StudioPageSizePreset; label: string; widthPx: number; desc: string}> = [
  {id: 'A4', label: 'A4', widthPx: 820, desc: '210 × 297 mm'},
  {id: 'A5', label: 'A5', widthPx: 640, desc: '148 × 210 mm'},
  {id: 'Letter', label: 'Letter', widthPx: 850, desc: '8.5 × 11 in'},
  {id: 'B5', label: 'B5', widthPx: 740, desc: '176 × 250 mm'},
  {id: 'custom', label: 'Custom', widthPx: 820, desc: 'Free width'},
];

export const LAYOUT_PRESETS: Array<{
  id: StudioLayoutPreset;
  label: string;
  paperStyle: NotebookCustomTheme['paperStyle'];
  lineHeight: number;
  showMarginLine: boolean;
}> = [
  {id: 'college', label: 'College Ruled', paperStyle: 'ruled', lineHeight: 24, showMarginLine: true},
  {id: 'wide', label: 'Wide Ruled', paperStyle: 'ruled', lineHeight: 30, showMarginLine: true},
  {id: 'narrow', label: 'Narrow Ruled', paperStyle: 'ruled', lineHeight: 20, showMarginLine: true},
  {id: 'single', label: 'Single-Line', paperStyle: 'ruled', lineHeight: 26, showMarginLine: false},
  {id: 'graph', label: 'Graph Paper', paperStyle: 'grid', lineHeight: 24, showMarginLine: false},
  {id: 'dot', label: 'Dot Grid', paperStyle: 'dotted', lineHeight: 24, showMarginLine: false},
  {id: 'blank', label: 'Blank Paper', paperStyle: 'plain', lineHeight: 24, showMarginLine: false},
  {id: 'cornell', label: 'Cornell Notes', paperStyle: 'cornell', lineHeight: 24, showMarginLine: true},
  {id: 'bullet', label: 'Bullet Journal', paperStyle: 'dotted', lineHeight: 22, showMarginLine: false},
  {id: 'music', label: 'Music Staff', paperStyle: 'plain', lineHeight: 24, showMarginLine: false},
];

export const SPIRAL_MATERIAL_COLORS: Record<Exclude<SpiralMaterial, 'custom'>, {hi: string; mid: string; lo: string; shadow: string}> = {
  silver: {hi: '#F8FAFC', mid: '#94A3B8', lo: '#475569', shadow: 'rgba(15,23,42,0.38)'},
  black: {hi: '#64748B', mid: '#1E293B', lo: '#020617', shadow: 'rgba(0,0,0,0.52)'},
  gold: {hi: '#FEF08A', mid: '#D4A017', lo: '#785008', shadow: 'rgba(72,44,6,0.42)'},
  white: {hi: '#FFFFFF', mid: '#E2E8F0', lo: '#94A3B8', shadow: 'rgba(30,41,59,0.28)'},
  transparent: {hi: 'rgba(255,255,255,0.88)', mid: 'rgba(203,213,225,0.52)', lo: 'rgba(100,116,139,0.35)', shadow: 'rgba(15,23,42,0.16)'},
};

export const PEN_TYPES: Array<{id: StudioPenType; label: string; width: number; opacity: number; texture: number; dash?: string; hint: string}> = [
  {id: 'ballpoint', label: 'Ballpoint', width: 1.6, opacity: 0.9, texture: 0.14, hint: 'Crisp everyday stroke'},
  {id: 'gel', label: 'Gel Pen', width: 2.2, opacity: 0.98, texture: 0.04, hint: 'Smooth vivid flow'},
  {id: 'fountain', label: 'Fountain Pen', width: 2.6, opacity: 0.92, texture: 0.12, hint: 'Tapered calligraphic feel'},
  {id: 'fineliner', label: 'Fine Liner', width: 1.2, opacity: 1.0, texture: 0.02, hint: 'Ultra-precise uniform line'},
  {id: 'marker', label: 'Marker', width: 4.8, opacity: 0.88, texture: 0.22, hint: 'Bold saturated nib'},
  {id: 'pencil', label: 'Pencil', width: 2.0, opacity: 0.68, texture: 0.62, hint: 'Soft grainy graphite'},
  {id: 'brush', label: 'Brush Pen', width: 3.8, opacity: 0.9, texture: 0.2, hint: 'Expressive thick-thin stroke'},
  {id: 'calligraphy', label: 'Calligraphy', width: 3.2, opacity: 0.95, texture: 0.08, hint: 'Chisel-edged elegance'},
];

export const SPECIAL_INK_STYLES: Array<{id: StudioInkStyle; label: string; color: string; opacity: number; texture: number}> = [
  {id: 'blue-ballpoint', label: 'Deep Blue Ballpoint', color: '#1E40AF', opacity: 0.92, texture: 0.12},
  {id: 'black-gel', label: 'Black Gel Ink', color: '#0F172A', opacity: 0.98, texture: 0.03},
  {id: 'fountain-ink', label: 'Fountain Blue-Black', color: '#1E293B', opacity: 0.9, texture: 0.14},
  {id: 'vintage-faded', label: 'Faded Vintage Ink', color: '#5C4033', opacity: 0.72, texture: 0.34},
  {id: 'graphite-pencil', label: 'Soft Pencil Graphite', color: '#475569', opacity: 0.64, texture: 0.65},
  {id: 'calligraphy-ink', label: 'Calligraphy Walnut', color: '#3B2314', opacity: 0.94, texture: 0.1},
  {id: 'custom', label: 'Custom Color', color: '#141B29', opacity: 0.95, texture: 0.08},
];

export const HIGHLIGHTER_TYPES: Array<{id: StudioHighlighterType; label: string; opacity: number; softness: number; cap: 'round' | 'flat'}> = [
  {id: 'flat', label: 'Traditional Flat', opacity: 0.42, softness: 0, cap: 'flat'},
  {id: 'transparent', label: 'Transparent', opacity: 0.24, softness: 0.18, cap: 'round'},
  {id: 'pastel', label: 'Soft Pastel', opacity: 0.36, softness: 0.22, cap: 'round'},
  {id: 'brush', label: 'Brush', opacity: 0.34, softness: 0.55, cap: 'round'},
  {id: 'marker', label: 'Marker', opacity: 0.54, softness: 0.06, cap: 'flat'},
  {id: 'double', label: 'Double-Layer', opacity: 0.46, softness: 0.12, cap: 'flat'},
  {id: 'underline', label: 'Underline', opacity: 0.72, softness: 0.05, cap: 'round'},
];

export const STUDIO_HIGHLIGHTER_COLORS: Array<{label: string; hex: string}> = [
  {label: 'Pastel Yellow', hex: '#FEF08A'},
  {label: 'Pastel Pink', hex: '#FBCFE8'},
  {label: 'Lavender', hex: '#DDD6FE'},
  {label: 'Mint Green', hex: '#BBF7D0'},
  {label: 'Sky Blue', hex: '#BAE6FD'},
  {label: 'Peach', hex: '#FED7AA'},
  {label: 'Coral', hex: '#FCA5A5'},
  {label: 'Neon Yellow', hex: '#FDE047'},
  {label: 'Neon Green', hex: '#86EFAC'},
  {label: 'Warm Grey', hex: '#CBD5E1'},
];

export const HEADING_DECOR_STYLES: Array<{id: StudioHeadingStyle; label: string}> = [
  {id: 'cloud', label: 'Cloud'},
  {id: 'rounded', label: 'Rounded'},
  {id: 'double-line', label: 'Double-Line'},
  {id: 'wavy', label: 'Wavy'},
  {id: 'ribbon', label: 'Ribbon'},
  {id: 'floral', label: 'Floral'},
  {id: 'dashed', label: 'Dashed'},
  {id: 'dotted', label: 'Dotted'},
  {id: 'label', label: 'Label Box'},
  {id: 'vintage', label: 'Vintage Frame'},
  {id: 'speech', label: 'Speech Bubble'},
  {id: 'hand-drawn', label: 'Hand-Drawn'},
];

export const STATIONERY_ELEMENT_GROUPS: Array<{
  category: string;
  items: Array<{id: string; label: string; symbol: string; color: string}>;
}> = [
  {
    category: 'Accents & Icons',
    items: [
      {id: 'star', label: 'Star', symbol: '★', color: '#D97706'},
      {id: 'spark', label: 'Spark', symbol: '✦', color: '#EAB308'},
      {id: 'heart', label: 'Heart', symbol: '♥', color: '#DB2777'},
      {id: 'flower', label: 'Flower', symbol: '✿', color: '#EC4899'},
      {id: 'leaf', label: 'Leaf', symbol: '❧', color: '#16A34A'},
      {id: 'arrow', label: 'Arrow', symbol: '➜', color: '#2563EB'},
      {id: 'diamond', label: 'Diamond', symbol: '◆', color: '#7C3AED'},
      {id: 'ring', label: 'Circle', symbol: '◎', color: '#D93025'},
    ],
  },
  {
    category: 'Academic & Science',
    items: [
      {id: 'sigma', label: 'Sum', symbol: '∑', color: '#1D4ED8'},
      {id: 'pi', label: 'Pi', symbol: 'π', color: '#4338CA'},
      {id: 'integral', label: 'Integral', symbol: '∫', color: '#0F766E'},
      {id: 'infinity', label: 'Infinity', symbol: '∞', color: '#334155'},
      {id: 'atom', label: 'Atom', symbol: '⚛', color: '#0284C7'},
      {id: 'flask', label: 'Lab', symbol: '⚗', color: '#059669'},
      {id: 'delta', label: 'Delta', symbol: 'Δ', color: '#B45309'},
      {id: 'section', label: 'Section', symbol: '§', color: '#6D28D9'},
    ],
  },
];

export const ACCESSORY_ITEMS: Array<{kind: StudioDecorationItem['kind']; variant: string; label: string; color: string; text?: string}> = [
  {kind: 'accessory', variant: 'paper-clip', label: 'Paper Clip', color: '#64748B'},
  {kind: 'accessory', variant: 'push-pin', label: 'Decorative Pin', color: '#D93025'},
  {kind: 'accessory', variant: 'page-tab', label: 'Page Tab', color: '#0F766E', text: 'Tab'},
  {kind: 'washi', variant: 'stripe', label: 'Washi Stripe', color: '#FDE68A'},
  {kind: 'washi', variant: 'dots', label: 'Washi Dots', color: '#FBCFE8'},
  {kind: 'washi', variant: 'mint', label: 'Washi Mint', color: '#BBF7D0'},
  {kind: 'memo', variant: 'sticky', label: 'Sticky Note', color: '#FEF08A', text: 'Note...'},
  {kind: 'memo', variant: 'memo-card', label: 'Memo Card', color: '#F1F5F9', text: 'Key point'},
];

export const BORDER_STYLES: Array<{id: StudioBorderStyle; label: string}> = [
  {id: 'none', label: 'None'},
  {id: 'single', label: 'Single'},
  {id: 'double', label: 'Double'},
  {id: 'dotted', label: 'Dotted'},
  {id: 'wavy', label: 'Wavy'},
  {id: 'floral', label: 'Floral'},
  {id: 'vintage', label: 'Vintage'},
  {id: 'geometric', label: 'Geometric'},
  {id: 'hand-drawn', label: 'Hand-Drawn'},
];

export const CORNER_ORNAMENTS: Array<{id: StudioCornerOrnament; label: string}> = [
  {id: 'none', label: 'None'},
  {id: 'minimal', label: 'Minimal'},
  {id: 'geometric', label: 'Geometric'},
  {id: 'floral', label: 'Floral'},
  {id: 'vintage', label: 'Vintage'},
  {id: 'hand-drawn', label: 'Hand-Drawn'},
];

export const RIBBON_STYLES: Array<{id: StudioRibbonStyle; label: string}> = [
  {id: 'classic', label: 'Classic'},
  {id: 'folded', label: 'Folded'},
  {id: 'double-ended', label: 'Double-Ended'},
  {id: 'wavy', label: 'Wavy'},
  {id: 'vintage', label: 'Vintage'},
  {id: 'minimal', label: 'Minimal'},
  {id: 'title', label: 'Title Banner'},
];

// --- 12 Curated Notebook Studio Presets ---

export interface StudioThemePreset {
  id: string;
  name: string;
  tagline: string;
  builtIn?: boolean;
  themePatch: Partial<NotebookCustomTheme>;
  studio: NotebookStudioConfig;
}

function makePreset(
  id: string,
  name: string,
  tagline: string,
  themePatch: Partial<NotebookCustomTheme>,
  studioPatch: {
    binding?: Partial<NotebookStudioConfig['binding']>;
    paper?: Partial<NotebookStudioConfig['paper']>;
    layout?: Partial<NotebookStudioConfig['layout']>;
    pen?: Partial<NotebookStudioConfig['pen']>;
    highlighter?: Partial<NotebookStudioConfig['highlighter']>;
    border?: Partial<NotebookStudioConfig['border']>;
    ribbon?: Partial<NotebookStudioConfig['ribbon']>;
    advanced?: Partial<NotebookStudioConfig['advanced']>;
  }
): StudioThemePreset {
  const d = DEFAULT_STUDIO_CONFIG;
  return {
    id,
    name,
    tagline,
    builtIn: true,
    themePatch,
    studio: {
      binding: {...d.binding, ...(studioPatch.binding ?? {})},
      paper: {...d.paper, ...(studioPatch.paper ?? {})},
      layout: {...d.layout, ...(studioPatch.layout ?? {})},
      pen: {...d.pen, ...(studioPatch.pen ?? {})},
      highlighter: {...d.highlighter, ...(studioPatch.highlighter ?? {})},
      border: {...d.border, ...(studioPatch.border ?? {})},
      ribbon: {...d.ribbon, ...(studioPatch.ribbon ?? {})},
      advanced: {...d.advanced, ...(studioPatch.advanced ?? {})},
    },
  };
}

export const BUILT_IN_STUDIO_PRESETS: StudioThemePreset[] = [
  makePreset(
    'classic-college',
    'Classic College Notebook',
    'Cream ruled paper with metal spiral',
    {paperStyle: 'ruled', paperColor: '#FCF6E6', deskColor: '#E6DFD0', lineColor: '#3B82F6', marginColor: '#D93025', inkColor: '#1B2230', lineHeight: 24, showMarginLine: true},
    {binding: {spiralType: 'metal', spiralMaterial: 'silver', bindingPosition: 'left', coverStyle: 'none', coilDiameter: 18, coilSpacing: 30}, paper: {material: 'cream', grain: 0.22, edgeStyle: 'clean'}, layout: {preset: 'college'}, pen: {penType: 'ballpoint', inkStyle: 'blue-ballpoint', color: '#1E40AF'}}
  ),
  makePreset(
    'minimalist-study',
    'Minimalist Study',
    'Bright flat sheet with subtle dots',
    {paperStyle: 'dotted', paperColor: '#FAFCFF', deskColor: '#E5E7EB', lineColor: '#94A3B8', marginColor: '#64748B', inkColor: '#0F172A', lineHeight: 24, showMarginLine: false},
    {binding: {spiralType: 'none', coverStyle: 'softcover', coverColor: '#334155'}, paper: {material: 'bright', grain: 0.04, roughness: 0, edgeStyle: 'clean'}, layout: {preset: 'dot', dotSpacing: 22, dotSize: 1.5}, pen: {penType: 'fineliner', inkStyle: 'black-gel', color: '#0F172A', width: 1.3}}
  ),
  makePreset(
    'vintage-diary',
    'Vintage Diary',
    'Aged paper, torn edges, satin ribbon',
    {paperStyle: 'ruled', paperColor: '#F3E5C3', deskColor: '#D7C49C', lineColor: '#8B6F47', marginColor: '#9A3412', inkColor: '#2B1F14', lineHeight: 26, showMarginLine: false, fontFamily: 'serif'},
    {binding: {spiralType: 'none', coverStyle: 'leather', coverColor: '#5C3A21'}, paper: {material: 'vintage', grain: 0.52, roughness: 0.4, warmth: 0.2, edgeStyle: 'torn', tearDepth: 6, tearIntensity: 0.5}, layout: {preset: 'single', lineOpacity: 0.3}, pen: {penType: 'fountain', inkStyle: 'vintage-faded', color: '#5C4033'}, border: {style: 'vintage', color: '#8B6F47', opacity: 0.42, cornerOrnament: 'vintage'}, ribbon: {enabled: true, style: 'vintage', color: '#7F1D1D', positionPct: 84, lengthPx: 100}}
  ),
  makePreset(
    'pastel-aesthetic',
    'Pastel Aesthetic',
    'Soft cream sheet with lavender spiral',
    {paperStyle: 'dotted', paperColor: '#FDF6F9', deskColor: '#EDE4EA', lineColor: '#C084FC', marginColor: '#EC4899', inkColor: '#2E1065', lineHeight: 24, showMarginLine: false},
    {binding: {spiralType: 'plastic', spiralMaterial: 'custom', spiralCustomColor: '#C4B5FD', bindingPosition: 'left', coverStyle: 'none'}, paper: {material: 'ivory', grain: 0.14, edgeStyle: 'scalloped'}, layout: {preset: 'dot', dotSpacing: 22, dotSize: 1.8}, highlighter: {type: 'pastel', color: '#FBCFE8', opacity: 0.38}, ribbon: {enabled: true, style: 'folded', color: '#A855F7', positionPct: 80, lengthPx: 78}}
  ),
  makePreset(
    'professional-academic',
    'Professional Academic',
    'Cornell structure with ring binder',
    {paperStyle: 'cornell', paperColor: '#FFFFFF', deskColor: '#E2E8F0', lineColor: '#64748B', marginColor: '#1E3A8A', inkColor: '#0F172A', lineHeight: 24, showMarginLine: true},
    {binding: {spiralType: 'double-loop', spiralMaterial: 'black', bindingPosition: 'left', coverStyle: 'ring-binder', coverColor: '#1E293B'}, paper: {material: 'smooth', grain: 0.06, edgeStyle: 'perforated'}, layout: {preset: 'cornell'}, pen: {penType: 'gel', inkStyle: 'black-gel', color: '#0F172A'}, border: {style: 'single', color: '#94A3B8', opacity: 0.3, thickness: 1}}
  ),
  makePreset(
    'science-lab',
    'Science Lab Notebook',
    'Precision teal graph grid & stitched spine',
    {paperStyle: 'grid', paperColor: '#F8FBFA', deskColor: '#DCE5E3', lineColor: '#0D9488', marginColor: '#0F766E', inkColor: '#0F172A', lineHeight: 22, showMarginLine: true},
    {binding: {spiralType: 'none', coverStyle: 'composition', coverColor: '#0F766E'}, paper: {material: 'white', grain: 0.1, edgeStyle: 'clean'}, layout: {preset: 'graph', gridSizeX: 20, gridSizeY: 20, lineOpacity: 0.25}, pen: {penType: 'fineliner', inkStyle: 'blue-ballpoint', color: '#0F172A'}, border: {style: 'geometric', color: '#0F766E', opacity: 0.28, cornerOrnament: 'minimal'}}
  ),
  makePreset(
    'mathematics-notebook',
    'Mathematics Notebook',
    'Crisp wide graph grid for derivations',
    {paperStyle: 'grid', paperColor: '#FFFFFF', deskColor: '#E2E8F0', lineColor: '#3B82F6', marginColor: '#1D4ED8', inkColor: '#141B29', lineHeight: 24, showMarginLine: false},
    {binding: {spiralType: 'metal', spiralMaterial: 'silver', bindingPosition: 'top', coverStyle: 'none', coilDiameter: 16, coilSpacing: 28}, paper: {material: 'bright', grain: 0.04, edgeStyle: 'clean'}, layout: {preset: 'graph', gridSizeX: 24, gridSizeY: 24, lineOpacity: 0.26}, pen: {penType: 'gel', inkStyle: 'fountain-ink', color: '#1E293B'}}
  ),
  makePreset(
    'bullet-journal',
    'Bullet Journal',
    'Warm ivory dotted grid with gold coil',
    {paperStyle: 'dotted', paperColor: '#FFFFF2', deskColor: '#E7E3D7', lineColor: '#94A3B8', marginColor: '#B45309', inkColor: '#1F2937', lineHeight: 22, showMarginLine: false},
    {binding: {spiralType: 'double-loop', spiralMaterial: 'gold', bindingPosition: 'left', coverStyle: 'hardcover', coverColor: '#3F3F46'}, paper: {material: 'ivory', grain: 0.22, edgeStyle: 'clean'}, layout: {preset: 'bullet', dotSpacing: 22, dotSize: 1.9}, pen: {penType: 'fineliner', inkStyle: 'black-gel', color: '#18181B'}, ribbon: {enabled: true, style: 'double-ended', color: '#D97706', positionPct: 76, lengthPx: 88}}
  ),
  makePreset(
    'floral-diary',
    'Floral Diary',
    'Handmade paper with delicate floral frame',
    {paperStyle: 'ruled', paperColor: '#FDF7F2', deskColor: '#EAE0D8', lineColor: '#D6A3A3', marginColor: '#BE185D', inkColor: '#3B2328', lineHeight: 26, showMarginLine: false, fontFamily: 'serif'},
    {binding: {spiralType: 'none', coverStyle: 'softcover', coverColor: '#9D174D'}, paper: {material: 'handmade', grain: 0.44, roughness: 0.35, edgeStyle: 'rough', tearDepth: 4}, layout: {preset: 'single', lineOpacity: 0.26}, border: {style: 'floral', color: '#BE185D', opacity: 0.32, cornerOrnament: 'floral'}, ribbon: {enabled: true, style: 'wavy', color: '#DB2777', positionPct: 86, lengthPx: 92}}
  ),
  makePreset(
    'dark-academia',
    'Dark Academia',
    'Moody charcoal slate with gold wire & ink',
    {paperStyle: 'ruled', paperColor: '#1C1F26', deskColor: '#0E1015', lineColor: '#64748B', marginColor: '#D4A017', inkColor: '#EDE7DC', lineHeight: 25, showMarginLine: true, fontFamily: 'serif'},
    {binding: {spiralType: 'double-loop', spiralMaterial: 'gold', bindingPosition: 'left', coverStyle: 'leather', coverColor: '#2B1F14'}, paper: {material: 'aged', grain: 0.36, brightness: 0.96, edgeStyle: 'clean'}, layout: {preset: 'college', lineOpacity: 0.28}, pen: {penType: 'fountain', inkStyle: 'custom', color: '#EDE7DC'}, border: {style: 'double', color: '#D4A017', opacity: 0.32, cornerOrnament: 'vintage'}, ribbon: {enabled: true, style: 'classic', color: '#991B1B', positionPct: 82, lengthPx: 100}}
  ),
  makePreset(
    'cute-stationery',
    'Cute Stationery',
    'Warm pink-cream paper & white plastic spiral',
    {paperStyle: 'grid', paperColor: '#FFF8F9', deskColor: '#F1E2E6', lineColor: '#F472B6', marginColor: '#EC4899', inkColor: '#3B1829', lineHeight: 24, showMarginLine: false},
    {binding: {spiralType: 'plastic', spiralMaterial: 'white', bindingPosition: 'left', coverStyle: 'none'}, paper: {material: 'smooth', grain: 0.08, edgeStyle: 'scalloped'}, layout: {preset: 'graph', gridSizeX: 22, gridSizeY: 22, lineOpacity: 0.22}, highlighter: {type: 'pastel', color: '#FDE047', opacity: 0.36}, border: {style: 'dotted', color: '#EC4899', opacity: 0.4}, ribbon: {enabled: true, style: 'title', color: '#F472B6', label: 'Notes', positionPct: 78, lengthPx: 72}}
  ),
  makePreset(
    'premium-leather',
    'Premium Leather Journal',
    'Executive leather cover, cream sheets, ribbon',
    {paperStyle: 'ruled', paperColor: '#FAF5E8', deskColor: '#DDD6C8', lineColor: '#94A3B8', marginColor: '#7C2D12', inkColor: '#1F2421', lineHeight: 26, showMarginLine: false, fontFamily: 'serif'},
    {binding: {spiralType: 'none', coverStyle: 'leather', coverColor: '#3E2723'}, paper: {material: 'ivory', grain: 0.3, roughness: 0.18, edgeStyle: 'irregular', tearDepth: 3}, layout: {preset: 'single', lineOpacity: 0.26}, pen: {penType: 'calligraphy', inkStyle: 'calligraphy-ink', color: '#2B1F14'}, border: {style: 'double', color: '#785008', opacity: 0.25, cornerOrnament: 'minimal'}, ribbon: {enabled: true, style: 'classic', color: '#7C2D12', positionPct: 85, lengthPx: 112}}
  ),
];

// --- Custom Theme Persistence ---

export function loadCustomStudioThemes(): StudioThemePreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomStudioThemes(themes: StudioThemePreset[]): void {
  try {
    localStorage.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(themes));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCustomStudioTheme(
  name: string,
  theme: NotebookCustomTheme,
  studio: NotebookStudioConfig
): StudioThemePreset {
  const cleanName = name.trim() || 'My Custom Theme';
  return {
    id: `studio-theme-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    tagline: 'Custom saved notebook style',
    builtIn: false,
    themePatch: {
      paperStyle: theme.paperStyle,
      paperColor: theme.paperColor,
      deskColor: theme.deskColor,
      lineColor: theme.lineColor,
      marginColor: theme.marginColor,
      inkColor: theme.inkColor,
      lineHeight: theme.lineHeight,
      showMarginLine: theme.showMarginLine,
      fontFamily: theme.fontFamily,
    },
    studio: cloneStudioConfig(studio),
  };
}

// --- Per-Document Movable Decorations Persistence ---

export function loadDocDecorations(docKey: string): StudioDecorationItem[] {
  if (!docKey) return [];
  try {
    const raw = localStorage.getItem(DOC_DECORATIONS_PREFIX + docKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDocDecorations(docKey: string, items: StudioDecorationItem[]): void {
  if (!docKey) return;
  try {
    localStorage.setItem(DOC_DECORATIONS_PREFIX + docKey, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

// --- User Saved Global Default Studio Theme ---

const USER_DEFAULT_STUDIO_KEY = 'folioforge_studio_user_default_v1';

export interface SavedUserDefaultStudio {
  savedAt: number;
  themePatch: Partial<NotebookCustomTheme>;
  studio: NotebookStudioConfig;
}

export function saveUserDefaultStudio(
  theme: NotebookCustomTheme,
  studio: NotebookStudioConfig
): SavedUserDefaultStudio {
  const payload: SavedUserDefaultStudio = {
    savedAt: Date.now(),
    themePatch: {
      paperStyle: theme.paperStyle,
      paperColor: theme.paperColor,
      deskColor: theme.deskColor,
      lineColor: theme.lineColor,
      marginColor: theme.marginColor,
      inkColor: theme.inkColor,
      lineHeight: theme.lineHeight,
      showMarginLine: theme.showMarginLine,
      fontFamily: theme.fontFamily,
      paperGrain: theme.paperGrain,
      paperGrainOpacity: theme.paperGrainOpacity,
    },
    studio: cloneStudioConfig(studio),
  };
  try {
    localStorage.setItem(USER_DEFAULT_STUDIO_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
  return payload;
}

export function loadUserDefaultStudio(): SavedUserDefaultStudio | null {
  try {
    const raw = localStorage.getItem(USER_DEFAULT_STUDIO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedUserDefaultStudio>;
    if (!parsed || typeof parsed !== 'object' || !parsed.studio) return null;
    return {
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      themePatch:
        parsed.themePatch && typeof parsed.themePatch === 'object' ? parsed.themePatch : {},
      studio: cloneStudioConfig(parsed.studio),
    };
  } catch {
    return null;
  }
}

export function clearUserDefaultStudio(): void {
  try {
    localStorage.removeItem(USER_DEFAULT_STUDIO_KEY);
  } catch {
    // Ignore
  }
}

export function hasUserDefaultStudio(): boolean {
  return loadUserDefaultStudio() !== null;
}

// --- Deterministic Paper Edge SVG Clip-Path Helper ---

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates a subtle CSS polygon clip-path for torn, rough, irregular, perforated,
 * or scalloped paper edges without heavy canvas redraws or jagged distortion.
 */
export function buildPaperEdgeClipPath(
  edgeStyle: PaperEdgeStyle,
  tearIntensity = 0.45,
  irregularity = 0.4,
  depthPx = 6
): string | undefined {
  if (edgeStyle === 'clean') return undefined;

  const d = Math.max(2, Math.min(16, depthPx));
  const amp = d * (0.4 + 0.6 * Math.max(0, Math.min(1, tearIntensity)));
  const irr = Math.max(0, Math.min(1, irregularity));
  const pts: string[] = [];

  if (edgeStyle === 'perforated') {
    // Clean top/left/bottom with perforated right-edge notches
    pts.push('0% 0%', '100% 0%');
    const steps = 28;
    for (let i = 1; i < steps; i++) {
      const y = (i / steps) * 100;
      const notch = i % 2 === 1 ? `calc(100% - ${Math.round(amp * 0.7)}px)` : '100%';
      pts.push(`${notch} ${y.toFixed(1)}%`);
    }
    pts.push('100% 100%', '0% 100%');
    return `polygon(${pts.join(', ')})`;
  }

  if (edgeStyle === 'scalloped') {
    const teeth = 24;
    pts.push('0% 0%', '100% 0%');
    for (let i = 0; i <= teeth; i++) {
      const y = (i / teeth) * 100;
      const dip = i % 2 === 1 ? `calc(100% - ${Math.round(amp * 0.85)}px)` : '100%';
      pts.push(`${dip} ${y.toFixed(1)}%`);
    }
    for (let i = teeth; i >= 0; i--) {
      const x = (i / teeth) * 100;
      const dip = i % 2 === 1 ? `calc(100% - ${Math.round(amp * 0.85)}px)` : '100%';
      pts.push(`${x.toFixed(1)}% ${dip}`);
    }
    pts.push('0% 100%');
    return `polygon(${pts.join(', ')})`;
  }

  // Torn, rough, irregular — deterministic organic polygon around perimeter
  const edgePts = edgeStyle === 'rough' ? 32 : edgeStyle === 'torn' ? 36 : 22;
  const edgeAmp = edgeStyle === 'irregular' ? amp * 0.45 : edgeStyle === 'rough' ? amp * 0.6 : amp;

  // Top edge
  for (let i = 0; i <= edgePts; i++) {
    const x = (i / edgePts) * 100;
    const r = pseudoRand(i * 1.7 + 3);
    const dy = (r * irr * edgeAmp * 0.45).toFixed(1);
    pts.push(`${x.toFixed(1)}% ${dy}px`);
  }
  // Right edge
  for (let i = 1; i <= edgePts; i++) {
    const y = (i / edgePts) * 100;
    const r = pseudoRand(i * 2.9 + 19);
    const dx = (r * edgeAmp).toFixed(1);
    pts.push(`calc(100% - ${dx}px) ${y.toFixed(1)}%`);
  }
  // Bottom edge (strongest tear for torn paper!)
  for (let i = edgePts - 1; i >= 0; i--) {
    const x = (i / edgePts) * 100;
    const r = pseudoRand(i * 3.3 + 41);
    const dy = (r * edgeAmp * (edgeStyle === 'torn' ? 1.25 : 0.85)).toFixed(1);
    pts.push(`${x.toFixed(1)}% calc(100% - ${dy}px)`);
  }
  // Left edge subtle
  for (let i = edgePts - 1; i >= 1; i--) {
    const y = (i / edgePts) * 100;
    const r = pseudoRand(i * 4.1 + 71);
    const dx = (r * irr * edgeAmp * 0.35).toFixed(1);
    pts.push(`${dx}px ${y.toFixed(1)}%`);
  }

  return `polygon(${pts.join(', ')})`;
}

export function resolveSpiralPalette(material: SpiralMaterial, customColor: string) {
  if (material !== 'custom') return SPIRAL_MATERIAL_COLORS[material];
  const base = customColor || '#94A3B8';
  return {
    hi: '#FFFFFF',
    mid: base,
    lo: base,
    shadow: 'rgba(15,23,42,0.34)',
  };
}

export function getPaperFilterCss(cfg: NotebookStudioConfig['paper']): string | undefined {
  const filters: string[] = [];
  if (Math.abs(cfg.brightness - 1) > 0.01) {
    filters.push(`brightness(${cfg.brightness.toFixed(2)})`);
  }
  if (cfg.warmth > 0.01) {
    filters.push(`sepia(${Math.min(0.6, cfg.warmth).toFixed(2)})`);
  }
  if (cfg.roughness > 0.35) {
    filters.push(`contrast(${(1 + (cfg.roughness - 0.35) * 0.08).toFixed(2)})`);
  }
  return filters.length > 0 ? filters.join(' ') : undefined;
}

export interface StudioFrameMetrics {
  bindingClearance: {left: number; right: number; top: number; bottom: number};
  hasBinding: boolean;
  hasDecorBorder: boolean;
  hasCornerOrnament: boolean;
  hasDecorFrame: boolean;
  decorBorderStrokePx: number;
  /** Distance from binding edge to inner edge of border (or corner clearance when only corners are shown) */
  decorBorderPadPx: number;
  /** Inner breathing gap between decorative border and page text/content */
  innerGapPx: number;
  /** Total outer frame margin needed around a full-bleed PDF page so binding/borders never overlap text or footers */
  frameTop: number;
  frameRight: number;
  frameBottom: number;
  frameLeft: number;
  hasOuterFrame: boolean;
}

/**
 * Single source of truth for physical binding clearance (spiral coils, ring binder,
 * stitched/leather/hardcover/composition spine) and decorative border insets.
 * Accounts for `edgeOffset` so shifted coils never touch borders or text.
 */
export function computeStudioFrameMetrics(
  theme?: Pick<NotebookCustomTheme, 'bindingStyle' | 'spineStyle'>,
  studio?: NotebookStudioConfig
): StudioFrameMetrics {
  const bindingClearance = {left: 0, right: 0, top: 0, bottom: 0};
  const b = studio?.binding;
  const legacy =
    theme?.bindingStyle ??
    (theme?.spineStyle === 'spiral'
      ? 'spiral-left'
      : theme?.spineStyle === 'stitched'
        ? 'stitched'
        : 'none');
  const pos = b?.bindingPosition ?? (legacy === 'spiral-top' ? 'top' : 'left');
  const hasSpiral = studio
    ? b!.spiralType !== 'none'
    : legacy === 'spiral-left' || legacy === 'spiral-top';
  const hasRings = Boolean(b && b.coverStyle === 'ring-binder');
  const hasSpine = studio
    ? b!.coverStyle !== 'none' && b!.coverStyle !== 'ring-binder'
    : legacy === 'stitched';
  const coilDiameter = Math.max(10, Math.min(30, b?.coilDiameter ?? 18));
  const edgeOffset = Math.max(0, b?.edgeOffset ?? 0);
  const clearPx =
    hasSpiral || hasRings
      ? Math.max(
          hasRings ? 36 : 30,
          Math.round(coilDiameter * 1.25 + 12 + edgeOffset)
        )
      : hasSpine
        ? b?.coverStyle === 'composition' || b?.coverStyle === 'leather'
          ? 24
          : 18
        : 0;

  if (clearPx > 0) {
    if (pos === 'left') bindingClearance.left = clearPx;
    else if (pos === 'right') bindingClearance.right = clearPx;
    else if (pos === 'top') bindingClearance.top = clearPx;
    else if (pos === 'bottom') bindingClearance.bottom = clearPx;
  }

  const border = studio?.border;
  const hasDecorBorder = Boolean(border && border.style !== 'none');
  const hasCornerOrnament = Boolean(border && border.cornerOrnament !== 'none');
  const hasDecorFrame = hasDecorBorder || hasCornerOrnament;

  const decorBorderStrokePx =
    hasDecorBorder && border
      ? border.style === 'double' || border.style === 'vintage'
        ? Math.max(3, border.thickness * 2)
        : border.thickness
      : 0;
  const borderSpacing = border?.spacing ?? 14;
  const decorBorderPadPx = hasDecorBorder
    ? Math.ceil(borderSpacing + decorBorderStrokePx)
    : hasCornerOrnament
      ? Math.max(18, Math.ceil(borderSpacing + 8))
      : 0;
  const innerGapPx = hasDecorFrame ? 10 : 0;
  const borderOuterMargin = hasDecorFrame ? decorBorderPadPx + innerGapPx : 0;

  const frameTop = bindingClearance.top + borderOuterMargin;
  const frameRight = bindingClearance.right + borderOuterMargin;
  const frameBottom = bindingClearance.bottom + borderOuterMargin;
  const frameLeft = bindingClearance.left + borderOuterMargin;
  const hasBinding = clearPx > 0;
  const hasOuterFrame = frameTop > 0 || frameRight > 0 || frameBottom > 0 || frameLeft > 0;

  return {
    bindingClearance,
    hasBinding,
    hasDecorBorder,
    hasCornerOrnament,
    hasDecorFrame,
    decorBorderStrokePx,
    decorBorderPadPx,
    innerGapPx,
    frameTop,
    frameRight,
    frameBottom,
    frameLeft,
    hasOuterFrame,
  };
}

/**
 * Matches the visual color produced by a multiply-blended paper tint over white
 * so outer binding/border frames seamlessly match the tinted PDF canvas.
 */
export function blendPaperWithWhite(hex: string | undefined, opacity = 0.42): string {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return '#FFFFFF';
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(255 * (1 - opacity) + ((n >> 16) & 255) * opacity);
  const g = Math.round(255 * (1 - opacity) + ((n >> 8) & 255) * opacity);
  const b = Math.round(255 * (1 - opacity) + (n & 255) * opacity);
  return `rgb(${r}, ${g}, ${b})`;
}

