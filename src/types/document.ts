export type RibbonTab =
  | 'home'
  | 'comment'
  | 'edit'
  | 'fillsign'
  | 'page'
  | 'protect'
  | 'tools'
  | 'convert'
  | 'images'
  | 'ocr'
  | 'scan';

export type ViewMode = 'single' | 'double' | 'continuous';

export type ReadingFilter = 'normal' | 'sepia' | 'dark';

export type NotebookPaperStyle =
  | 'ruled'
  | 'grid'
  | 'dotted'
  | 'plain'
  | 'cornell'
  | 'twocolumn';

export type NotebookSpineStyle = 'stitched' | 'spiral' | 'none';

export type NotebookTextAlign = 'justify' | 'left';

export type HandwritingFontId =
  | 'handwriting'
  | 'kalam'
  | 'caveat'
  | 'patrick-hand'
  | 'indie-flower'
  | 'shadows-into-light'
  | 'reenie-beanie'
  | 'nanum-pen-script'
  | 'handlee'
  | 'gloria-hallelujah'
  | 'architects-daughter'
  | 'covered-by-your-grace'
  | 'homemade-apple'
  | 'baloo-paaji-2'
  | 'study-kathen'
  | 'study-mithiara'
  | 'study-made-gentle'
  | 'study-happydownloads-handwritten'
  | 'study-happydownloads-neat'
  | 'study-chicken-pie'
  | 'study-sunflower'
  | 'study-farmhouse';

export type CustomFontFamilyId = `custom:${string}`;
export type SystemFontFamilyId = `sys:${string}`;

export type NotebookFontFamily =
  | 'sans'
  | 'display'
  | 'serif'
  | 'mono'
  | 'devanagari'
  | 'gurmukhi'
  | HandwritingFontId
  | CustomFontFamilyId
  | SystemFontFamilyId;

export type InkStyleId =
  | 'custom'
  | 'blue-ballpoint'
  | 'black-gel'
  | 'fountain-blue-black'
  | 'pencil-grey'
  | 'correction-red';

export interface TemplateWritingStyle {
  fontFamily: NotebookFontFamily;
  fontSizeRatio: number; // 0.50..0.78
  inkStyleId: InkStyleId;
  inkColor: string;
  inkTexture: boolean;
  pencilGrain: boolean;
  baselineWobble: boolean;
}

export type NotebookImageSize = 'small' | 'medium' | 'full';

export type NotebookImageAlign = 'left' | 'center' | 'right';

export interface NotebookImageLayout {
  size: NotebookImageSize;
  align: NotebookImageAlign;
}

export interface NotebookCustomTheme {
  paperStyle: NotebookPaperStyle;
  paperColor: string;
  deskColor: string;
  lineColor: string;
  marginColor: string;
  inkColor: string;
  lineHeight: number; // 20..32px
  fontFamily: NotebookFontFamily;
  fontSizeRatio: number; // 0.50..0.78
  pageWidth: number; // 600..1100px
  sideMarginUnits: number; // 0.8..3.5
  textAlign: NotebookTextAlign;
  showMarginLine: boolean;
  marginLineUnits: number; // 1.2..5.0
  spineStyle: NotebookSpineStyle;
  /** "Feels like paper" ink preset & subtle natural variations */
  inkStyleId?: InkStyleId;
  inkTexture?: boolean;
  pencilGrain?: boolean;
  baselineWobble?: boolean;
  /** Per-template remembered writing styles keyed by templateId (e.g. 'cornell', 'school-copy', 'notebook') */
  writingStylesByTemplate?: Record<string, TemplateWritingStyle>;
  /** Run 6D: Line spacing in mm (6..12) */
  lineSpacingMm?: number;
  /** Run 6D: Indian double-margin register layout */
  indianDoubleMargin?: boolean;
  /** Run 6D: Auto header & footer ("Subject · Date · Page X of Y") */
  autoHeaderFooter?: boolean;
  headerTemplate?: string;
  footerTemplate?: string;
  /** Per-template & per-font vertical baseline alignment nudge (-10..+10 px, keyed `${templateId}::${fontFamily}`) */
  lineAlignmentOffsets?: Record<string, number>;
  /** Optional toggle to hide the Notebook sheet top header label */
  hidePageHeader?: boolean;
  /** Real Notebook Mode: binding edge & visual style */
  bindingStyle?: NotebookBindingStyle;
  /** Real Notebook Mode: subtle procedural paper grain texture overlay */
  paperGrain?: boolean;
  /** Real Notebook Mode: grain opacity (0.04..0.28) */
  paperGrainOpacity?: number;
  /** Real Notebook Mode: blend diagrams & vault artwork naturally into paper lines */
  inkBlendMode?: boolean;
  /** Real Notebook Mode: active Mildliner pastel highlighter hex */
  highlighterColor?: string;
  /** Real Notebook Mode: paired display/handwritten header font from Font Manager */
  headerFontFamily?: NotebookFontFamily;
  /** Real Notebook Mode: paired readable body font for laptop typing */
  bodyFontFamily?: NotebookFontFamily;
  /** Advanced Notebook Customization Studio configuration (optional, backward-compatible) */
  studio?: NotebookStudioConfig;
}

export type NotebookBindingStyle =
  | 'spiral-left'
  | 'spiral-top'
  | 'stitched'
  | 'none';

export type SpiralType = 'metal' | 'double-loop' | 'plastic' | 'minimal' | 'none';
export type SpiralMaterial = 'silver' | 'black' | 'gold' | 'white' | 'transparent' | 'custom';
export type BindingPosition = 'left' | 'right' | 'top' | 'bottom';
export type CoverBindingStyle =
  | 'none'
  | 'leather'
  | 'hardcover'
  | 'softcover'
  | 'ring-binder'
  | 'stitched'
  | 'composition';

export type PaperMaterialId =
  | 'white'
  | 'cream'
  | 'ivory'
  | 'vintage'
  | 'recycled'
  | 'handmade'
  | 'smooth'
  | 'aged'
  | 'bright';

export type PaperEdgeStyle =
  | 'clean'
  | 'torn'
  | 'rough'
  | 'irregular'
  | 'perforated'
  | 'scalloped';

export type StudioPageSizePreset = 'A4' | 'A5' | 'Letter' | 'B5' | 'custom';

export type StudioLayoutPreset =
  | 'college'
  | 'wide'
  | 'narrow'
  | 'single'
  | 'graph'
  | 'dot'
  | 'blank'
  | 'cornell'
  | 'bullet'
  | 'music';

export type StudioPenType =
  | 'ballpoint'
  | 'gel'
  | 'fountain'
  | 'fineliner'
  | 'marker'
  | 'pencil'
  | 'brush'
  | 'calligraphy';

export type StudioInkStyle =
  | 'blue-ballpoint'
  | 'black-gel'
  | 'fountain-ink'
  | 'vintage-faded'
  | 'graphite-pencil'
  | 'calligraphy-ink'
  | 'custom';

export type StudioHighlighterType =
  | 'flat'
  | 'transparent'
  | 'pastel'
  | 'brush'
  | 'marker'
  | 'double'
  | 'underline';

export type StudioBorderStyle =
  | 'none'
  | 'single'
  | 'double'
  | 'dotted'
  | 'wavy'
  | 'floral'
  | 'vintage'
  | 'geometric'
  | 'hand-drawn';

export type StudioCornerOrnament =
  | 'none'
  | 'floral'
  | 'geometric'
  | 'minimal'
  | 'vintage'
  | 'hand-drawn';

export type StudioRibbonStyle =
  | 'classic'
  | 'folded'
  | 'double-ended'
  | 'wavy'
  | 'vintage'
  | 'minimal'
  | 'title';

export type StudioHeadingStyle =
  | 'cloud'
  | 'rounded'
  | 'double-line'
  | 'wavy'
  | 'ribbon'
  | 'floral'
  | 'dashed'
  | 'dotted'
  | 'label'
  | 'vintage'
  | 'speech'
  | 'hand-drawn';

export interface NotebookStudioConfig {
  binding: {
    spiralType: SpiralType;
    spiralMaterial: SpiralMaterial;
    spiralCustomColor: string;
    bindingPosition: BindingPosition;
    coverStyle: CoverBindingStyle;
    coverColor: string;
    coilDiameter: number; // 10..30
    coilThickness: number; // 1.2..5
    coilSpacing: number; // 18..52
    coilCount: number; // 6..28
    spiralLengthPct: number; // 50..100
    edgeOffset: number; // -8..14
  };
  paper: {
    material: PaperMaterialId;
    textureIntensity: number; // 0..1
    grain: number; // 0..1
    roughness: number; // 0..1
    brightness: number; // 0.85..1.15
    warmth: number; // -0.15..0.35
    opacity: number; // 0.78..1
    noise: number; // 0..1
    edgeStyle: PaperEdgeStyle;
    tearIntensity: number; // 0..1
    edgeIrregularity: number; // 0..1
    tearDepth: number; // 2..16
    pageSizePreset: StudioPageSizePreset;
    customWidthPx: number; // 520..1120
    innerMarginPx: number; // 0..72
  };
  layout: {
    preset: StudioLayoutPreset;
    lineThickness: number; // 0.5..3
    lineOpacity: number; // 0.08..0.9
    marginLinePositionPct: number; // 4..30
    gridSizeX: number; // 12..48
    gridSizeY: number; // 12..48
    dotSpacing: number; // 12..40
    dotSize: number; // 1..4.5
  };
  pen: {
    penType: StudioPenType;
    inkStyle: StudioInkStyle;
    color: string;
    width: number; // 0.8..10
    opacity: number; // 0.2..1
    pressureSensitive: boolean;
    smoothness: number; // 0..1
    texture: number; // 0..1
    intensity: number; // 0.2..1
  };
  highlighter: {
    type: StudioHighlighterType;
    color: string;
    opacity: number; // 0.12..0.75
    thickness: number; // 8..42
    edgeSoftness: number; // 0..1
    texture: number; // 0..1
    layeringIntensity: number; // 0.1..0.6
    capStyle: 'round' | 'flat';
  };
  border: {
    style: StudioBorderStyle;
    color: string;
    thickness: number; // 1..4
    opacity: number; // 0.15..1
    spacing: number; // 6..36
    cornerOrnament: StudioCornerOrnament;
  };
  ribbon: {
    enabled: boolean;
    style: StudioRibbonStyle;
    color: string;
    label: string;
    positionPct: number; // 8..92
    lengthPx: number; // 44..180
    widthPx?: number; // 14..140
    topPct?: number; // 0..85
  };
  advanced: {
    exportWithBinding: boolean;
    blendDecorations: boolean;
    showPageShadow: boolean;
  };
}

export interface StudioDecorationItem {
  id: string;
  pageNumber: number;
  kind: 'heading' | 'sticker' | 'accessory' | 'washi' | 'memo';
  variant: string;
  text?: string;
  color: string;
  accentColor?: string;
  xPct: number; // 0..100
  yPct: number; // 0..100
  widthPx: number;
  heightPx: number;
  rotationDeg: number;
  opacity: number;
  createdAt: number;
}

export interface RealNotebookAppearance {
  bindingStyle: NotebookBindingStyle;
  paperGrain: boolean;
  paperGrainOpacity: number;
  inkBlendMode: boolean;
  highlighterColor: string;
  headerFontFamily?: NotebookFontFamily;
  bodyFontFamily?: NotebookFontFamily;
}

export interface CustomStampPreset {
  id: string;
  label: string;
  color: string;
  borderStyle: 'solid' | 'double' | 'dashed';
  builtIn?: boolean;
}

export interface RegisterLayoutConfig {
  lineSpacingMm: number; // 6..12 mm
  indianDoubleMargin: boolean;
  autoHeaderFooter: boolean;
  subject: string;
  date: string;
  headerTemplate: string;
  footerTemplate: string;
  paperColor: string;
  lineColor: string;
  marginColor: string;
  pageCount: number;
}

export interface NotebookPreset {
  id: string;
  name: string;
  theme: NotebookCustomTheme;
  createdAt: number;
}

export type StickyNotePaperStyle =
  | 'classic'
  | 'lined'
  | 'grid'
  | 'torn'
  | 'tape'
  | 'index';

export type StickyNoteType =
  | 'general'
  | 'important'
  | 'doubt'
  | 'revise'
  | 'example'
  | 'exam';

export type StickyNoteTemplate =
  | 'definition'
  | 'formula'
  | 'qa'
  | 'proscons';

export interface StickyZoomRect {
  x: number;
  y: number;
  w?: number;
  h?: number;
}

export interface StickyInkStroke {
  color: string;
  width: number;
  points: Array<{x: number; y: number}>;
}

export interface StickyRichSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fontSizePx?: number;
  fontFamily?: NotebookFontFamily;
}

export interface NotebookStickyNote {
  id: string;
  pageNumber: number;
  /** Normalized 0..1 position inside the notebook sheet */
  x: number;
  y: number;
  w?: number;
  h?: number;
  title?: string;
  text: string;
  textColor?: string;
  color: string;
  paperStyle?: StickyNotePaperStyle;
  noteType?: StickyNoteType;
  noteTemplate?: StickyNoteTemplate;
  collapsed?: boolean;
  pinnedOpen?: boolean;
  pinnedEveryPage?: boolean;
  shadow?: boolean;
  tilt?: boolean;
  tags?: string[];
  resolved?: boolean;
  anchorPoint?: {x: number; y: number; textSnippet?: string};
  showConnector?: boolean;
  zoomPositions?: Record<string, StickyZoomRect>;
  flashcardId?: string;
  inkStrokes?: StickyInkStroke[];
  attachmentImage?: string;
  attachmentAudio?: string;
  stickyFontSize?: 'sm' | 'md' | 'lg';
  stickyFontFamily?: NotebookFontFamily;
  stickyFontSizePx?: number; // 8..72 px
  stickyBold?: boolean;
  stickyItalic?: boolean;
  stickyTextAlign?: 'left' | 'center' | 'right';
  stickyLineHeight?: number; // 1.1..2.0
  fitTextToSticker?: boolean;
  stickyRichSegments?: StickyRichSegment[];
  important?: boolean;
  /** Visual variant: classic sticky note, pointed arrow flag, or margin edge index tab */
  stickyVariant?: 'note' | 'arrow-flag' | 'index-tab';
  /** Edge side for index tabs or arrow pointer direction */
  edgeSide?: 'left' | 'right';
  /** When true, prevents accidental dragging/deletion on canvas */
  locked?: boolean;
  /** Explicit stacking z-order for overlapping sticky notes */
  zOrder?: number;
  /** Rotation in degrees (-45..45 for notes/flags) */
  rotation?: number;
  createdAt: number;
  updatedAt?: number;
}

export interface NotebookInkStroke {
  id: string;
  pageNumber: number;
  color: string;
  width: number;
  points: Array<{x: number; y: number}>;
}

export type TableNumberFormat =
  | 'general'
  | 'currency-inr'
  | 'currency-usd'
  | 'percent'
  | 'comma'
  | 'decimals-2';

export interface StructuredTableCell {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontFamily?: TextEditFontFamily;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
  wrapText?: boolean;
  bgColor?: string;
  textColor?: string;
  numberFormat?: TableNumberFormat;
  colSpan?: number;
  rowSpan?: number;
  /** When merged into an anchor cell, stores `${anchorRow},${anchorCol}` so it is skipped during render */
  mergedInto?: string;
}

export interface StructuredTableData {
  id: string;
  rows: StructuredTableCell[][];
  hasHeaderRow: boolean;
  borderColor?: string;
  borderStyle?: 'all' | 'outer' | 'horizontal' | 'none';
  headerBgColor?: string;
  headerTextColor?: string;
  cellPaddingPx?: number;
  /** Optional normalized column widths summing to 1 */
  colWidths?: number[];
  /** Show raw formulas (=SUM(...)) instead of evaluated values */
  showFormulas?: boolean;
  /** Active column filter (non-destructive) */
  filterCol?: number | null;
  filterQuery?: string;
  /** Sticky header row when table scrolls vertically */
  freezeHeaderRow?: boolean;
  /** Alternating subtle row fill */
  bandedRows?: boolean;
  /** Table visual style preset ID */
  tableStyleId?: string;
}

export type ImageFramePreset =
  | 'none'
  | 'clean-border'
  | 'rounded'
  | 'soft-shadow'
  | 'polaroid'
  | 'circle-crop';

export type ImageWrapMode = 'inline' | 'in-front' | 'behind' | 'top-bottom';

export type ImageCropAspect = 'free' | '1:1' | '4:3' | '16:9';

export interface ImageCropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0.05..1
  h: number; // 0.05..1
}

export interface ImageFormatOptions {
  brightness: number; // -100..100 (0 = normal)
  contrast: number; // -100..100 (0 = normal)
  sharpness: number; // 0..100
  grayscale: number; // 0..100
  sepia: number; // 0..100
  tint: number; // -100 (cool) .. 100 (warm)
  saturation: number; // -100..100 (0 = normal)
  opacity: number; // 0.1..1
  blur: number; // 0..10 px
  framePreset: ImageFramePreset;
  borderColor: string;
  borderWidth: number; // 0..12 px
  shadow: boolean;
  rotation: number; // degrees
  flipH: boolean;
  flipV: boolean;
  wrapMode: ImageWrapMode;
  crop?: ImageCropRect;
  lockAspectRatio: boolean;
  altText?: string;
  caption?: string;
}

export type ChartType =
  | 'column-clustered'
  | 'column-stacked'
  | 'line'
  | 'pie'
  | 'doughnut'
  | 'bar'
  | 'scatter';

export type ChartPaletteId =
  | 'academic'
  | 'slate'
  | 'earth'
  | 'pastel'
  | 'contrast';

export type ChartLegendPosition = 'top' | 'bottom' | 'right' | 'none';

export interface ChartSeries {
  name: string;
  values: number[];
  /** Optional X values for scatter plots */
  xValues?: number[];
}

export interface ChartData {
  id: string;
  type: ChartType;
  title: string;
  xAxisLabel: string;
  yAxisLabel: string;
  categories: string[];
  series: ChartSeries[];
  legendPosition: ChartLegendPosition;
  showDataLabels: boolean;
  palette: ChartPaletteId;
}

export type ParagraphStyleId =
  | 'normal'
  | 'no-spacing'
  | 'h1'
  | 'h2'
  | 'h3';

export type TextCaseMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'toggle';

export interface OriginalPageReflowShift {
  /** ID of the edited textEdit/text/table block causing this vertical expansion */
  sourceId: string;
  /** Stable page ID (survives page insert/delete/reorder cleanly) */
  pageId?: string;
  /** Original bottom Y of the block in normalized 0..1 base-page coordinates */
  anchorY: number;
  /** Extra vertical shift in normalized base-page height units (always > 0 when active) */
  deltaYNorm: number;
  /** Sampled page paper hex used to fill the opened gap cleanly */
  gapFillColor: string;
}

export interface NotebookDocState {
  marginNotes: Record<string, string>;
  stickyNotes: NotebookStickyNote[];
  inkStrokes: NotebookInkStroke[];
  collapsedHeadings: string[];
  imageLayouts: Record<string, NotebookImageLayout>;
  cornellCues: Record<string, string>;
  cornellSummaries: Record<number, string>;
  showHiddenChrome: boolean;
  /** Notebook-view-only direct inline edits keyed by `${pageNumber}::${blockId}` */
  notebookTextEdits?: Record<string, string>;
  /** Normal-flow editable tables pasted/inserted below a block, keyed by `${pageNumber}::${blockId}` */
  notebookTables?: Record<string, StructuredTableData[]>;
  /** Normal-flow editable tables appended on a Notebook page, keyed by pageNumber */
  notebookPageTables?: Record<number, StructuredTableData[]>;
  /** Normal-flow charts inserted on a Notebook page, keyed by pageNumber */
  notebookPageCharts?: Record<number, ChartData[]>;
  /** Normal-flow user images inserted on a Notebook page, keyed by pageNumber */
  notebookPageImages?: Record<
    number,
    Array<{
      id: string;
      dataUrl: string;
      widthPct?: number;
      align?: 'left' | 'center' | 'right';
      format?: ImageFormatOptions;
    }>
  >;
  /** Run 4: Structured slash-command note blocks in normal flow on a Notebook page */
  notebookPageBlocks?: Record<number, NoteBlock[]>;
  /** Run 5: Vector diagrams inserted on a Notebook page */
  notebookPageDiagrams?: Record<number, DiagramData[]>;
  /** Per-table view mode override ('table' | 'image') keyed by `${pageNumber}::${blockId}` */
  notebookTableOverrides?: Record<string, 'table' | 'image'>;
  /** Direct edits to PDF-detected tables inside Notebook view keyed by `${pageNumber}::${blockId}` */
  notebookRebuiltTableEdits?: Record<string, StructuredTableData>;
}

export type NoteBlockType =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'callout'
  | 'toggle'
  | 'code'
  | 'math'
  | 'table'
  | 'chart'
  | 'image'
  | 'checklist'
  | 'quote'
  | 'divider'
  | 'columns'
  | 'page-link'
  | 'diagram'
  | 'vault-asset';

export type CalloutKind =
  | 'definition'
  | 'formula'
  | 'exam'
  | 'mistake'
  | 'example'
  | 'summary';

export type CodeLanguage =
  | 'c'
  | 'cpp'
  | 'python'
  | 'java'
  | 'javascript'
  | 'typescript'
  | 'sql'
  | 'html'
  | 'css'
  | 'bash';

export interface NoteChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface NoteBlock {
  id: string;
  type: NoteBlockType;
  /** Primary text body (paragraph, heading, callout body, toggle body, code source, math LaTeX, quote, page-link label) */
  text: string;
  /** Callout style preset when type === 'callout' */
  calloutKind?: CalloutKind;
  /** Optional custom callout title override */
  calloutTitle?: string;
  /** Toggle heading/prompt when type === 'toggle' */
  toggleTitle?: string;
  /** Whether toggle body is collapsed (Quiz mode) */
  collapsed?: boolean;
  /** Code language when type === 'code' */
  codeLanguage?: CodeLanguage;
  /** Optional filename header for code block (e.g. "main.py") */
  codeFilename?: string;
  /** Optional expected output box for code block */
  expectedOutput?: string;
  /** Show/hide expected output box in code block */
  showExpectedOutput?: boolean;
  /** Structured editable table when type === 'table' */
  tableData?: StructuredTableData;
  /** Offline chart data when type === 'chart' */
  chartData?: ChartData;
  /** Image data URL when type === 'image' */
  imageDataUrl?: string;
  /** Optional caption for image block */
  caption?: string;
  /** Checklist items when type === 'checklist' */
  checklistItems?: NoteChecklistItem[];
  /** Optional attribution for quote block */
  quoteAuthor?: string;
  /** 2 or 3 columns layout when type === 'columns' */
  columnCount?: 2 | 3;
  /** Text content of each column when type === 'columns' */
  columns?: string[];
  /** Target 1-based PDF page number when type === 'page-link' */
  pageNumber?: number;
  /** Run 5: Vector diagram payload when type === 'diagram' */
  diagramData?: DiagramData;
  /** Study Asset Vault 2-layer labeled diagram payload when type === 'vault-asset' */
  vaultAssetData?: PlacedVaultAsset;
  createdAt: number;
  updatedAt?: number;
}

// ============================================================================
// Run 5: Diagram Studio & Infinite Canvas Note Mode Types
// ============================================================================

export type DiagramKind =
  | 'flowchart'
  | 'mindmap'
  | 'tree'
  | 'uml'
  | 'cycle'
  | 'timeline'
  | 'venn'
  | 'fishbone'
  | 'quadrant'
  | 'swot'
  | 'er'
  | 'concept-map'
  | 'pyramid'
  | 'state';

export type DiagramNodeShape =
  | 'rect'
  | 'rounded'
  | 'diamond'
  | 'ellipse'
  | 'uml-class'
  | 'milestone'
  | 'venn-circle'
  | 'capsule'
  | 'hexagon'
  | 'trapezoid'
  | 'state-circle'
  | 'er-entity';

export type DiagramVisualStyle = 'clean' | 'sketch';

export type StemDiagramCategory = 'physics' | 'chemistry' | 'biology' | 'cs-math';

export type StemDiagramKind =
  | 'pulley'
  | 'magnetic-compass'
  | 'bh-hysteresis'
  | 'circuit'
  | 'ray-optics'
  | 'projectile-motion'
  | 'wave-interference'
  | 'bohr-atom'
  | 'pv-diagram'
  | 'pendulum-shm'
  | 'organic-ring'
  | 'reaction-energy'
  | 'lab-apparatus'
  | 'titration-curve'
  | 'lewis-vsepr'
  | 'phase-diagram'
  | 'enzyme-kinetics'
  | 'ecg-wave'
  | 'data-structure'
  | 'normal-dist'
  | 'logic-gates'
  | 'function-plotter'
  | 'unit-circle'
  | 'confusion-matrix';

export interface StemDiagramConfig {
  kind: StemDiagramKind;
  category: StemDiagramCategory;
  title?: string;
  /** Physics: Pulley */
  pulleyType?: 'fixed' | 'atwood' | 'incline';
  mass1Kg?: number;
  mass2Kg?: number;
  inclineDeg?: number;
  showVectors?: {
    tension?: boolean;
    weight?: boolean;
    components?: boolean;
    normal?: boolean;
    friction?: boolean;
  };
  /** Physics: Magnetic Compass */
  compassAngleDeg?: number;
  showTorque?: boolean;
  /** Physics: B-H Hysteresis */
  bhRetentivity?: number;
  bhCoercivity?: number;
  showDomains?: boolean;
  /** Physics: Circuit */
  circuitPreset?: 'rlc-series' | 'wheatstone' | 'oscilloscope' | 'rc-source';
  circuitSourceType?: 'ac' | 'dc';
  /** Physics: Ray Optics */
  opticsElement?: 'convex-lens' | 'concave-lens' | 'concave-mirror' | 'convex-mirror';
  objectDistance?: number;
  focalLength?: number;
  /** Physics: Projectile Motion */
  projSpeed?: number;
  projAngleDeg?: number;
  projGravity?: number;
  showProjVectors?: boolean;
  /** Physics: Wave Interference */
  waveFreq1?: number;
  waveFreq2?: number;
  wavePhaseDeg?: number;
  showWaveSum?: boolean;
  /** Physics: Bohr Atom */
  atomicNumber?: number;
  showTransition?: boolean;
  transitionFrom?: number;
  transitionTo?: number;
  /** Physics: P-V Thermodynamics */
  pvProcess?: 'isothermal' | 'adiabatic' | 'isobaric' | 'isochoric' | 'carnot';
  pvRatio?: number;
  pvGamma?: number;
  /** Physics: Pendulum & SHM */
  pendulumLengthM?: number;
  pendulumAngleDeg?: number;
  showShmWave?: boolean;
  /** Chemistry: Organic Ring */
  ringType?: 'benzene' | 'cyclohexane' | 'chair';
  substituents?: string[];
  /** Chemistry: Reaction Energy Profile */
  reactionMode?: 'exothermic' | 'endothermic';
  activationEnergy?: number;
  deltaH?: number;
  /** Chemistry: Lab Apparatus */
  apparatusType?: 'titration' | 'distillation';
  /** Chemistry: Titration Curve */
  titrationType?: 'strong-strong' | 'weak-acid' | 'weak-base' | 'diprotic';
  titrationPka?: number;
  titrationEqVol?: number;
  /** Chemistry: VSEPR Geometry */
  vseprShape?: 'linear' | 'bent' | 'trigonal-planar' | 'trigonal-pyramidal' | 'tetrahedral' | 'trigonal-bipyramidal' | 'octahedral';
  showLonePairs?: boolean;
  /** Chemistry: P-T Phase Diagram */
  phaseSubstance?: 'normal' | 'water';
  phaseProbeT?: number;
  phaseProbeP?: number;
  /** Biology: Enzyme Kinetics */
  kineticsView?: 'michaelis' | 'lineweaver';
  enzymeVmax?: number;
  enzymeKm?: number;
  inhibitor?: 'none' | 'competitive' | 'non-competitive';
  /** Biology: ECG Waveform */
  ecgRhythm?: 'normal' | 'tachy' | 'brady' | 'afib' | 'st-elev';
  ecgBpm?: number;
  showEcgLabels?: boolean;
  /** CS & Math */
  dsType?: 'bst' | 'linked-list' | 'stack' | 'queue';
  dsInput?: string;
  distMean?: number;
  distSigma?: number;
  showSigmaRegions?: boolean;
  gateType?: 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR' | 'NOT';
  gateInputA?: string;
  gateInputB?: string;
  /** CS & Math: Function Plotter */
  plotFn?: 'sin' | 'quadratic' | 'cubic' | 'exp' | 'log' | 'sigmoid' | 'relu';
  plotA?: number;
  plotB?: number;
  plotC?: number;
  showTangent?: boolean;
  tangentX?: number;
  showIntegral?: boolean;
  /** CS & Math: Unit Circle */
  unitAngleDeg?: number;
  showTanLine?: boolean;
  /** CS & Math: Confusion Matrix */
  cmTP?: number;
  cmFP?: number;
  cmFN?: number;
  cmTN?: number;
}

export interface DiagramNode {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: DiagramNodeShape;
  fill: string;
  stroke: string;
  textColor?: string;
  subtitle?: string;
  attributes?: string[];
  methods?: string[];
}

export interface DiagramEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  style?: 'solid' | 'dashed' | 'inheritance';
  curved?: boolean;
  cardinality?: string;
}

export interface DiagramData {
  id: string;
  kind: DiagramKind;
  title: string;
  palette: ChartPaletteId;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  shorthand?: string;
  width: number;
  height: number;
  /** Visual rendering mode: crisp vector vs subtle hand-drawn notebook fineliner sketch */
  style?: DiagramVisualStyle;
  /** Optional Mildliner pill tint hex for edge labels */
  pillTint?: string;
  /** When created via the Parametric STEM Builder, stores live editable config */
  stemConfig?: StemDiagramConfig;
}

// ============================================================================
// Study Asset Vault: 2-Layer Offline Diagram Gallery Types
// ============================================================================

export type VaultSubjectId =
  | 'biology'
  | 'physics'
  | 'chemistry'
  | 'cs-math'
  | 'accents'
  | 'custom';

export interface VaultAssetPin {
  id: string;
  label: string;
  /** Normalized 0..1 anchor point on the artwork */
  x: number;
  y: number;
  /** Normalized 0..1 leader-line label pill position */
  lx: number;
  ly: number;
  /** Pastel pill highlight color (hex) */
  color: string;
  /** Optional short hint shown in Quiz mode */
  hint?: string;
}

export interface VaultAssetRecord {
  id: string;
  title: string;
  subject: VaultSubjectId;
  subCategory: string;
  viewType: 'exterior' | 'bisection' | 'system' | 'schematic' | 'graph' | 'accent';
  keywords: string[];
  synonyms: string[];
  /** Layer 1: Clean unlabeled SVG string or data URL (WebP/PNG/SVG) */
  artSrc: string;
  /** True when artSrc is raw inline SVG markup (otherwise data URL) */
  isInlineSvg?: boolean;
  /** Natural viewBox aspect ratio width / height */
  width: number;
  height: number;
  /** Layer 2: Structured editable callout pins & labels */
  labelMap: VaultAssetPin[];
  builtIn?: boolean;
  createdAt?: number;
}

export interface PlacedVaultAsset {
  assetId: string;
  title: string;
  subject: VaultSubjectId;
  artSrc: string;
  isInlineSvg?: boolean;
  width: number;
  height: number;
  /** Editable clone of Layer 2 label pins */
  labelMap: VaultAssetPin[];
  /** Active Recall toggle: true shows pills, false hides labels for quiz practice */
  showLabels: boolean;
  /** Apply paper-ink blending mode (multiply on light, screen/invert on dark) */
  inkBlend?: boolean;
  /** Remove white background visually when raster image imported */
  blendWhiteBg?: boolean;
}

export type CanvasItemKind =
  | 'snip'
  | 'sticky'
  | 'image'
  | 'table'
  | 'chart'
  | 'code'
  | 'diagram'
  | 'text'
  | 'frame'
  | 'vault-asset';

export type CanvasBackgroundStyle =
  | 'blank'
  | 'dots'
  | 'grid'
  | 'isometric'
  | 'lined';

export type CanvasSmoothingLevel = 'off' | 'low' | 'medium' | 'high';

export interface CanvasBoardItem {
  id: string;
  kind: CanvasItemKind;
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  text?: string;
  color?: string;
  pageNumber?: number;
  imageDataUrl?: string;
  tableData?: StructuredTableData;
  chartData?: ChartData;
  diagramData?: DiagramData;
  vaultAssetData?: PlacedVaultAsset;
  codeLanguage?: CodeLanguage;
  codeFilename?: string;
  /** Optional export frame orientation when kind === 'frame' */
  frameOrientation?: 'portrait' | 'landscape';
  /** Optional explicit export page ordering when kind === 'frame' */
  frameOrder?: number;
  /** Optional text font size override for text/sticky items */
  fontSize?: number;
  /** Optional stacking order */
  zIndex?: number;
}

export interface CanvasArrow {
  id: string;
  fromItemId?: string;
  toItemId?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  label?: string;
  dashed?: boolean;
}

export interface CanvasInkStroke {
  id: string;
  color: string;
  width: number;
  points: Array<{x: number; y: number}>;
  smoothing?: CanvasSmoothingLevel;
  opacity?: number;
}

export interface InfiniteCanvasState {
  viewportX: number;
  viewportY: number;
  zoom: number;
  items: CanvasBoardItem[];
  arrows: CanvasArrow[];
  strokes: CanvasInkStroke[];
  /** Live canvas customization (all optional for backwards compatibility) */
  background?: CanvasBackgroundStyle;
  gridSpacing?: number;
  gridOpacity?: number;
  paperTheme?: string;
  snapToGrid?: boolean;
  palmRejection?: boolean;
  smoothing?: CanvasSmoothingLevel;
  showMinimap?: boolean;
  /** Real Notebook Mode appearance settings for Infinite Canvas */
  bindingStyle?: NotebookBindingStyle;
  paperGrain?: boolean;
  paperGrainOpacity?: number;
  inkBlendMode?: boolean;
  highlighterColor?: string;
  headerFontFamily?: NotebookFontFamily;
  bodyFontFamily?: NotebookFontFamily;
}

export interface NotebookTocEntry {
  id: string;
  pageNumber: number;
  level: 1 | 2 | 3;
  text: string;
}

export type StylusTool =
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'eraser-stroke'
  | 'eraser-area'
  | 'lasso'
  | 'laser';

export type StylusBrushTool = 'pen' | 'pencil' | 'highlighter';

export type StylusSurface = 'pdf' | 'notebook';

export interface StylusPoint {
  /** Normalized 0..1 coordinate relative to page (or anchored text block) */
  x: number;
  y: number;
  /** Pressure 0.05..1.0 */
  p: number;
  /** Optional relative timestamp in ms */
  t?: number;
}

export interface InkTextAnchor {
  /** Reflow block ID or PDF text anchor ID so ink follows text on zoom/layout changes */
  blockId: string;
  /** Optional snippet of anchored text for resilience */
  textSnippet?: string;
  /** Reference block width/height in CSS px when stroke was drawn */
  refBlockW: number;
  refBlockH: number;
}

export type StraightenedShapeKind =
  | 'line'
  | 'arrow'
  | 'rect'
  | 'diamond'
  | 'ellipse'
  | 'triangle';

export interface StylusStroke {
  id: string;
  pageNumber: number;
  surface: StylusSurface;
  tool: StylusBrushTool;
  color: string;
  /** Base stroke thickness in reference px (scaled smoothly with page width) */
  width: number;
  opacity: number;
  points: StylusPoint[];
  /** Optional text/block anchor so ink stays attached to text when zoom or layout changes */
  anchor?: InkTextAnchor;
  /** Populated when shape straightening snapped this stroke */
  shapeKind?: StraightenedShapeKind;
  /** Pointer device that produced this stroke (stylus, touch, or mouse) */
  inputType?: 'stylus' | 'touch' | 'mouse';
  /** Set when converted to text so original ink can be hidden without deleting it */
  hiddenByConversionId?: string;
  createdAt: number;
}

export interface StylusSettings {
  tool: StylusTool;
  color: string;
  highlighterColor: string;
  width: number;
  highlighterWidth: number;
  eraserRadius: number;
  /** Rejects wide palm touches and ignores touch while stylus is active */
  palmRejection: boolean;
  /** When false (tablet default), pen draws while fingers scroll & pinch-zoom; when true, finger also draws */
  fingerDraws: boolean;
  /** Auto-straighten lines, circles, rectangles & triangles */
  shapeStraighten: boolean;
  /** Selection gesture used when tool === 'lasso' (freehand loop vs box rectangle) */
  selectionMode?: 'lasso' | 'rect';
  /** Extra moving-average + curve smoothing for mouse/trackpad pen & highlighter strokes */
  mouseSmoothing?: boolean;
  /** When false (default), stylus pen acts like a hand for reading/scrolling without auto-opening drawing mode; when true, touching page with pen auto-activates ink */
  autoActivateOnPen?: boolean;
}

export type LaserPointerMode = 'dot' | 'trail' | 'reading-line';

export interface LaserPointerSettings {
  mode: LaserPointerMode;
  color: string;
  /** Dot/trail core radius in px (4..28), also scales reading-line thickness */
  radius: number;
  /** Soft outer halo glow blur in px (0..40) */
  glow: number;
  /** Base opacity (0.2..1.0) */
  opacity: number;
  /** Fading trail lifetime in ms (250..3000) */
  fadeTimeMs: number;
}

export type StudyNoteTemplate =
  | 'cornell'
  | 'blocks'
  | 'canvas'
  | 'sketch'
  | 'blank'
  | 'outline'
  | 'qa'
  | 'twocolumn';

export type SketchToolType =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'shape-arrow'
  | 'shape-circle'
  | 'shape-rect'
  | 'shape-line'
  | 'text';

export interface SketchStroke {
  id: string;
  tool: 'pen' | 'highlighter' | 'shape-arrow' | 'shape-circle' | 'shape-rect' | 'shape-line';
  color: string;
  width: number;
  opacity: number;
  points: Array<{x: number; y: number}>;
}

export interface SketchTextBox {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  text: string;
  color: string;
  style: 'title' | 'label' | 'handwriting';
  fontSize: number;
}

export interface SketchImageItem {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
  dataUrl: string;
}

export interface SketchPage {
  id: string;
  paper: 'blank' | 'ruled' | 'dots' | 'grid';
  strokes: SketchStroke[];
  textBoxes: SketchTextBox[];
  images: SketchImageItem[];
}

export interface CornellPostIt {
  id: string;
  title: string;
  text: string;
  color: string;
  x: number; // percentage 0..80
  y: number; // percentage 0..80
}

export type StudyNoteFont = 'handwriting' | 'normal';

export interface StudyNoteImage {
  id: string;
  dataUrl: string;
  width: number;
  height: number;
  caption?: string;
}

export interface StudyNoteEntry {
  id: string;
  /** Left column: Cue / Question / Outline heading / Left topic */
  cue: string;
  /** Right column: Detailed notes / Answer / Right comparison */
  note: string;
  /** Optional 1-based PDF page number this note links to */
  pageNumber?: number;
  /** Indent level 0..2 used by Outline template */
  indent?: number;
  /** Source quote captured from PDF selection if any */
  sourceQuote?: string;
  /** Pasted or attached offline images (height snapped to whole line units) */
  images?: StudyNoteImage[];
  createdAt: number;
  updatedAt: number;
}

export interface StudyNotebook {
  id: string;
  /** Links notebook to a specific PDF document (name::byteLength or name) */
  docKey: string;
  docName: string;
  title: string;
  subject: string;
  date: string; // YYYY-MM-DD
  template: StudyNoteTemplate;
  font: StudyNoteFont;
  entries: StudyNoteEntry[];
  summary: string;
  studentName?: string;
  cornellPaperStyle?: 'ruled' | 'blank' | 'grid' | 'dots';
  cornellPostIts?: CornellPostIt[];
  cornellStrokes?: SketchStroke[];
  sketchPages?: SketchPage[];
  /** Run 4: Structured slash-command blocks (used in 'blocks' template or attached to any note) */
  blocks?: NoteBlock[];
  /** Run 5B: Infinite Canvas whiteboard state (used in 'canvas' template) */
  canvasState?: InfiniteCanvasState;
  /** Optional stable folder ID when organized in Library folders */
  folderId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type PageSizeKey = 'A4' | 'Letter' | 'Legal' | 'Fit';

export type ImageOutputFormat =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'image/bmp';

export type LeftPanelMode =
  | 'none'
  | 'thumbnails'
  | 'bookmarks'
  | 'comments'
  | 'changes'
  | 'signatures'
  | 'studio';

export type AnnotationTool =
  | 'select'
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'textEdit'
  | 'area'
  | 'line'
  | 'rect'
  | 'oval'
  | 'ink'
  | 'text'
  | 'note'
  | 'stamp'
  | 'check'
  | 'cross'
  | 'dot'
  | 'image'
  | 'signature'
  | 'table'
  | 'chart'
  | 'hyperlink'
  | 'equation'
  | 'arrow'
  | 'triangle'
  | 'diamond'
  | 'callout'
  | 'diagram';

export type StampKind = 'APPROVED' | 'DRAFT' | 'CONFIDENTIAL' | 'REVIEWED';

export interface NormalizedPoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface PdfAnnotation {
  id: string;
  pageNumber: number; // 1-based
  /** Stable page identity (immune to page inserts/deletes/reorders) */
  pageId?: string;
  tool: Exclude<AnnotationTool, 'select'>;
  // Normalized 0..1 coordinates relative to page top-left (fallback / bounding box)
  x: number;
  y: number;
  w: number;
  h: number;
  /** Line-by-line normalized rects (fallback when viewport is not yet ready) */
  rects?: NormalizedRect[];
  /**
   * Authoritative PDF page user-space quads: each entry is 8 numbers
   * [tlX, tlY, trX, trY, blX, blY, brX, brY] for zoom/rotation-invariant
   * rendering and ISO 32000-1 /QuadPoints saving.
   */
  pdfQuads?: number[][];
  /** Quoted text captured from the selection */
  selectedText?: string;
  /** Optional user comment attached to a highlight / markup */
  comment?: string;
  /** Bold styling flag for cover-and-retype textEdit / text annotations */
  isBold?: boolean;
  /** Italic styling flag for textEdit / text annotations */
  isItalic?: boolean;
  /** Underline styling flag for textEdit / text annotations */
  isUnderline?: boolean;
  /** Locally bundled font family choice */
  fontFamily?: TextEditFontFamily;
  /** Text highlight background behind edited/added text */
  highlightBgColor?: string;
  /** Text horizontal alignment */
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  /** Line height multiplier (e.g. 1.0..2.2) */
  lineHeight?: number;
  /** Letter spacing in px (-1..6) */
  letterSpacing?: number;
  /** Text box rotation in degrees (-180..180) */
  rotation?: number;
  /** Original grouped PDF line id so user can reset a single line */
  originalLineId?: string;
  /** All original grouped PDF line ids covered by a multi-line paragraph textEdit */
  originalLineIds?: string[];
  /** Original line text before cover-and-retype */
  originalText?: string;
  /** When true on a PDF 'textEdit' block, hides/masks the original PDF text seamlessly until Reset */
  deleted?: boolean;
  /** Paper cover background hex for textEdit (defaults to #FFFFFF) */
  coverBgColor?: string;
  x2?: number; // used by line tool
  y2?: number;
  points?: NormalizedPoint[]; // used by ink tool
  color: string; // hex
  /** Optional highlight/markup intensity opacity (0.2..0.85, default ~0.42) */
  opacity?: number;
  strokeWidth: number;
  fontSize?: number;
  text?: string;
  stampKind?: StampKind;
  /** Run 6D: Custom academic stamp label ("Revised ✓", "Ask Teacher", "VIP", etc.) */
  customStampText?: string;
  customStampBorder?: 'solid' | 'double' | 'dashed';
  imageDataUrl?: string; // PNG/JPG data URL for image & signature
  /** Rich sticky note & comment enhancements */
  title?: string;
  textColor?: string;
  paperStyle?: StickyNotePaperStyle;
  noteType?: StickyNoteType;
  noteTemplate?: StickyNoteTemplate;
  collapsed?: boolean;
  pinnedOpen?: boolean;
  pinnedEveryPage?: boolean;
  shadow?: boolean;
  tilt?: boolean;
  tags?: string[];
  resolved?: boolean;
  anchorPoint?: {x: number; y: number; textSnippet?: string};
  showConnector?: boolean;
  zoomPositions?: Record<string, StickyZoomRect>;
  flashcardId?: string;
  inkStrokes?: StickyInkStroke[];
  attachmentImage?: string;
  attachmentAudio?: string;
  stickyFontSize?: 'sm' | 'md' | 'lg';
  stickyFontFamily?: NotebookFontFamily;
  stickyFontSizePx?: number; // 8..72 px
  stickyBold?: boolean;
  stickyItalic?: boolean;
  stickyTextAlign?: 'left' | 'center' | 'right';
  stickyLineHeight?: number; // 1.1..2.0
  fitTextToSticker?: boolean;
  stickyRichSegments?: StickyRichSegment[];
  important?: boolean;
  /** Floating/movable/resizable comment card box for markup comments */
  commentBox?: {x: number; y: number; w: number; h: number; collapsed?: boolean; pinnedOpen?: boolean};
  /** Structured editable table payload (for tool === 'table' or pasted tables) */
  tableData?: StructuredTableData;
  /** Optional handwriting word results with alternatives for long-press word menu */
  handwritingWords?: HandwritingWordResult[];
  /** Optional conversion batch ID tying this typed text box back to hidden original ink for Undo */
  sourceConversionId?: string;
  /** Run 3A: Picture Format adjustments, crop, frame, wrap, caption, alt text */
  imageFormat?: ImageFormatOptions;
  /** Original unmodified data URL preserved for "Reset picture" */
  originalImageDataUrl?: string;
  /** Explicit layering order (bring forward / send backward) */
  zOrder?: number;
  /** Run 3C: Offline chart data */
  chartData?: ChartData;
  /** Run 5: Offline vector diagram data */
  diagramData?: DiagramData;
  /** Run 3C: Hyperlink target (URL or internal page jump) */
  linkUrl?: string;
  linkPageNumber?: number;
  /** Run 3C: Equation source expression */
  equationLatex?: string;
  /** Run 3D: Extended text formatting flags */
  isStrikethrough?: boolean;
  isSubscript?: boolean;
  isSuperscript?: boolean;
  paragraphStyle?: ParagraphStyleId;
  indentLevel?: number;
  /** Sticky note visual variant when tool === 'note' */
  stickyVariant?: 'note' | 'arrow-flag' | 'index-tab';
  /** Edge side for index tabs or pointer direction for arrow flags */
  edgeSide?: 'left' | 'right';
  /** When true, locks image/diagram/sticker/sticky note into background so ink/text can be added over it without dragging */
  locked?: boolean;
  /** True for placed digital stickers or washi tape strips stored in the annotation layer */
  isSticker?: boolean;
  /** Friendly label/title for placed sticker or washi tape */
  stickerLabel?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface SearchMatch {
  pageNumber: number;
  matchIndexInPage: number;
  snippet: string;
}

export type BookmarkCategory =
  | 'important'
  | 'revise'
  | 'formula'
  | 'doubt'
  | 'exam'
  | 'chapter'
  | 'custom';

export interface NotebookBookmark {
  id: string;
  pageNumber: number;
  title: string;
  color: string;
  category: BookmarkCategory;
  note?: string;
  starred?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface DocumentTab {
  id: string;
  vaultFileId?: string;
  name: string;
  bytes: Uint8Array;
  numPages: number;
  currentPage: number;
  zoom: number; // e.g., 1.0 = 100%
  fitMode: 'custom' | 'width' | 'page';
  viewMode: ViewMode;
  readingFilter: ReadingFilter;
  bookmarks: number[]; // 1-based page numbers
  /** Rich notebook-style bookmark tabs (ribbon colour, title, category, note) */
  bookmarkItems?: NotebookBookmark[];
  annotations: PdfAnnotation[];
  undoStack: PdfAnnotation[][];
  redoStack: PdfAnnotation[][];
  hideAnnotations: boolean;
  isDirty: boolean;
  version: number; // incremented whenever bytes mutate
  /** Immutable original PDF bytes (never mutated by edits or baking) */
  originalBytes?: Uint8Array;
  /** SHA-256 hex digest of originalBytes for matching returning PDFs */
  contentHash?: string;
  /** Active IndexedDB Working Copy ID */
  activeCopyId?: string;
  /** Active view toggle: 'copy' shows user edits, 'original' shows read-only original */
  copyViewMode?: WorkingCopyViewMode;
  /** Exact vertical scroll position restored across app restarts */
  initialScrollTop?: number;
  /** Exact intra-page vertical scroll offset ratio (0..1) restored across restarts */
  initialScrollOffsetRatio?: number;
  /** True when created from scratch via FolioForge New Notebook PDF */
  isNotebookPdf?: boolean;
  /** Persisted Original-view push-down reflow shifts keyed by 1-based pageNumber */
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>;
  /** Ordered stable page IDs for each 1-based page in this document */
  pageIds?: string[];
  /** Run 3D: Hide stylus & ink drawings independently of highlights/notes */
  hideInk?: boolean;
  /** Run 3D: Lock working copy to read-only to prevent accidental edits */
  lockedCopy?: boolean;
}

export type SelectionMode = 'auto' | 'app' | 'browser';
export type ReadingWidthMode = 'narrow' | 'comfortable' | 'wide';
export type PinchZoomTarget = 'page' | 'app';

export interface AppPreferences {
  /** Stored preferences schema version for safe, non-destructive upgrade migrations */
  schemaVersion?: number;
  theme: ThemeMode;
  notebookMode: boolean;
  notebookPaper: NotebookPaperStyle;
  /** Shared baseline grid unit in px (20..32, default 24) for Notebook Reading View & Cornell Notes */
  notebookLineHeight: number;
  notesFont: StudyNoteFont;
  defaultPageSize: Exclude<PageSizeKey, 'Fit'>;
  defaultImageQuality: number; // 0.1 - 1.0
  lastPositions: Record<string, number>;
  /** Optional subtle attribution footer on exported PDFs & study packs (user-toggleable, default off) */
  includeExportAttribution?: boolean;
  /** Lowers canvas DPR cap, tightens page virtualisation, and disables blur/heavy effects for older laptops & phones */
  performanceMode?: boolean;
  /** Text selection popup & native menu handling: 'auto' (default), 'app' (own handles), 'browser' (native menu only) */
  selectionMode?: SelectionMode;
  /** Step 1: Sticky note defaults (optional, calm, switchable in Settings) */
  stickyStartCollapsed?: boolean;
  stickyShowConnectors?: boolean;
  stickyAllowShadowTilt?: boolean;
  /** Run 2B: Experimental Original-view push-down reflow while editing text (OFF by default) */
  experimentalOriginalPushDown?: boolean;
  /** Run 3D: View overlays (ruler & subtle page alignment gridlines) */
  showRuler?: boolean;
  showGridlines?: boolean;
  /** Disables browser spell-check wavy underlines in template writing fields (false by default) */
  templateSpellcheck?: boolean;
  /** Fit Width maximum reading column cap: Narrow (760px), Comfortable (900px), Wide (1000px) */
  readingWidth?: ReadingWidthMode;
  /** Pinch-to-zoom target: Page only (default) or Whole app */
  pinchZoomTarget?: PinchZoomTarget;
  /** Open dictionary pop-up automatically on double-click/double-tap (OFF by default) */
  openDictionaryOnDoubleClick?: boolean;
  /** Show the Meaning (Dictionary) button in the text selection pop-up (ON by default) */
  showMeaningInSelectionPopup?: boolean;
  /** Default handwriting or document font for newly created pages/templates */
  defaultWritingFont?: NotebookFontFamily;
  /** App-wide default font size in pixels for new text */
  defaultFontSizePx?: number;
  /** Handwriting-to-text (ink recognition) preferences */
  handwritingSettings?: HandwritingSettings;
  /** Personalization: UI accent theme color */
  accentColor?: 'red' | 'blue' | 'emerald' | 'violet' | 'amber' | 'slate';
  /** Personalization: Interface text & controls scale (0.9..1.2) */
  uiScale?: 0.9 | 1 | 1.1 | 1.2;
  /** Accessibility: Minimize animations & transitions across the app */
  reducedMotion?: boolean;
  /** Toast notification auto-dismiss duration in ms (2000 | 4200 | 7000) */
  toastDurationMs?: number;
  /** Ask for confirmation before closing a tab with unsaved changes */
  confirmBeforeCloseUnsaved?: boolean;
  /** Default view layout when opening a PDF */
  defaultViewMode?: ViewMode;
  /** Default zoom level when opening a PDF */
  defaultZoomPreset?: 'fit-width' | 'fit-page' | '100' | '125' | '150';
  /** Default active tool when opening a PDF */
  defaultToolOnOpen?: 'select' | 'highlight' | 'text' | 'stylus';
  /** Startup behavior: restore previous tabs or show Start screen */
  startupBehavior?: 'restore' | 'start-screen';
  /** User-customized keyboard shortcut bindings keyed by action ID */
  customShortcuts?: Record<string, string>;
  /** Action IDs whose keyboard shortcuts are disabled by the user */
  disabledShortcuts?: string[];
  /** Active keyboard shortcut preset */
  shortcutPreset?: 'default' | 'office' | 'minimal';
}

export type HandwritingEngineId =
  | 'browser-api'
  | 'onnx-pack'
  | 'tesseract-fallback';

export type HandwritingMode = 'manual' | 'auto' | 'write-box';

export type HandwritingLanguage = 'eng' | 'hin' | 'pan' | 'auto';

export interface HandwritingWordAlternative {
  text: string;
  confidence: number; // 0..1
}

export interface HandwritingWordResult {
  id: string;
  text: string;
  confidence: number; // 0..1
  lowConfidence: boolean;
  /** Normalized bounding box 0..1 on the page/canvas */
  bbox: {
    x: number;
    y: number;
    w: number;
    h: number;
  };
  /** Line index (0-based) from stroke grouping */
  lineIndex: number;
  alternatives: HandwritingWordAlternative[];
  strokeIds: string[];
}

export interface HandwritingRecognitionResult {
  text: string;
  words: HandwritingWordResult[];
  engineUsed: HandwritingEngineId;
  engineLabel: string;
  engineNote: string;
  languageUsed: Exclude<HandwritingLanguage, 'auto'> | 'eng+hin';
  latencyMs: number;
  /** Suggested baseline Y in px (when dimensions provided) */
  baselineY: number;
  /** Estimated median line height in px */
  lineHeightPx: number;
  /** Estimated font size in px to match stroke height */
  suggestedFontSizePx: number;
  overallConfidence: number; // 0..1
  conversionId?: string;
}

export interface QuietInkMarker {
  id: string;
  pageNumber: number;
  surface: StylusSurface;
  /** Normalized anchor X (0..1) just next to the ink */
  x: number;
  /** Normalized anchor Y (0..1) just next to the ink */
  y: number;
  strokeIds: string[];
  reason: 'failed' | 'low-confidence';
  candidateText?: string;
  confidence?: number;
  alternatives?: HandwritingWordAlternative[];
  suggestedFontSizePx?: number;
  bbox?: {x: number; y: number; w: number; h: number};
}

export type HandwritingCaseMode = 'preserve' | 'sentence' | 'upper';

export interface HandwritingSettings {
  enabled: boolean;
  mode: HandwritingMode;
  language: HandwritingLanguage;
  /** Keep as written (default), Sentence case, or UPPERCASE */
  caseMode?: HandwritingCaseMode;
  /** Pause duration in ms before Auto mode converts recently written ink */
  autoPauseMs: number;
  /** Keep original ink visible (subtle ghost or full) after converting to text */
  keepOriginalInkVisible: boolean;
  /** Prefer specific engine or automatically pick best available */
  preferredEngine: 'auto' | HandwritingEngineId;
  /** Allow zigzag scribble over text to erase */
  autoDetectScribbleErase: boolean;
  /** Allow vertical slash/bridge gesture between words to split/join */
  splitJoinEnabled: boolean;
  /** Non-destructive ink display mode: original raw strokes vs neatened strokes */
  displayMode?: 'raw' | 'neat';
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export interface ImageEditOptions {
  format: ImageOutputFormat;
  quality: number; // 0.1 - 1.0 (used for JPEG/WEBP)
  targetWidth: number;
  targetHeight: number;
  rotateDegrees: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  crop: {
    x: number; // 0..1
    y: number; // 0..1
    w: number; // 0..1
    h: number; // 0..1
  };
  backgroundColor: string; // hex e.g. #ffffff
}

export interface VaultFolder {
  id: string;
  name: string;
  color?: string;
  parentId?: string | null;
  sortOrder?: number;
  createdAt: number;
}

export interface VaultFile {
  id: string;
  name: string;
  mimeType: string;
  extension: string;
  size: number;
  folderId: string | null;
  isFavorite: boolean;
  source: 'imported' | 'converted' | 'created' | 'edited';
  contentHash?: string;
  bytes: Uint8Array;
  createdAt: number;
  updatedAt: number;
}

export interface HistoryEntry {
  id: string;
  operation: string;
  sourceName: string;
  outputName: string;
  sourceSize: number;
  outputSize: number;
  createdAt: number;
}

export interface SavedSignature {
  id: string;
  label: string;
  dataUrl: string; // PNG data URL
  createdAt: number;
}

export interface FormFieldDescriptor {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'radio';
  value: string | boolean;
  options?: string[];
  readOnly: boolean;
}

export type TextEditFontFamily =
  | 'sans'
  | 'display'
  | 'serif'
  | 'mono'
  | 'devanagari'
  | 'gurmukhi'
  | HandwritingFontId
  | CustomFontFamilyId
  | SystemFontFamilyId;

export interface TextEditFormatStyle {
  fontFamily: TextEditFontFamily;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  isStrikethrough?: boolean;
  isSubscript?: boolean;
  isSuperscript?: boolean;
  paragraphStyle?: ParagraphStyleId;
  indentLevel?: number;
  color: string;
  highlightBgColor: string;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  lineHeight: number;
  letterSpacing: number;
}

export interface TextEditHistoryEntry {
  id: string;
  pageNumber: number;
  surface: 'original' | 'notebook';
  action:
    | 'edit'
    | 'add'
    | 'move'
    | 'delete'
    | 'replace'
    | 'find-replace'
    | 'notebook-edit'
    | 'reset-line'
    | 'reset-page';
  beforeText?: string;
  afterText?: string;
  targetId?: string;
  annotationId?: string;
  timestamp: number;
}

export type WorkingCopyViewMode = 'copy' | 'original';

export interface OriginalPdfRecord {
  contentHash: string;
  originalName: string;
  byteLength: number;
  bytes: Uint8Array;
  createdAt: number;
}

export interface WorkingCopyStudyProgress {
  lastPage: number;
  bookmarks: number[];
  /** Rich notebook-style bookmark tabs synced alongside legacy page numbers */
  bookmarkItems?: NotebookBookmark[];
  pagesVisited: number[];
  totalStudySeconds: number;
  /** Extensible per-copy study state (sprints, doubts, occlusion, gatekeeper) */
  extra?: Record<string, unknown>;
}

export interface WorkingCopySnapshotPayload {
  annotations: PdfAnnotation[];
  stylusStrokes: StylusStroke[];
  notebookDocState: NotebookDocState;
  notebookTheme?: NotebookCustomTheme;
  studyNotebooks: StudyNotebook[];
  studyProgress: WorkingCopyStudyProgress;
  textEditHistory: TextEditHistoryEntry[];
  /** Persisted Original-view push-down reflow shifts keyed by 1-based pageNumber */
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>;
  /** Ordered stable page IDs matching pages 1..N */
  pageIds?: string[];
}

export interface WorkingCopyRecord extends WorkingCopySnapshotPayload {
  id: string;
  contentHash: string;
  name: string;
  fileName: string;
  createdAt: number;
  updatedAt: number;
  /** Optional mutated PDF bytes if structural page edits (merge/split/insert) were applied */
  mutatedPdfBytes?: Uint8Array;
}

export interface SnapshotItemCounts {
  pdfAnnotations: number;
  highlights: number;
  inlineTextEdits: number;
  stylusStrokes: number;
  stickyNotes: number;
  marginNotes: number;
  cornellCues: number;
  studyNotebooks: number;
  /** Combined summary buckets for compact display */
  markups: number;
  ink: number;
  notes: number;
  total: number;
}

export interface WorkingCopySnapshot {
  id: string;
  copyId: string;
  contentHash: string;
  label: string;
  createdAt: number;
  annotationCount: number;
  strokeCount: number;
  noteCount: number;
  textEditCount?: number;
  payload: WorkingCopySnapshotPayload;
}

export interface WorkingCopyBackupBundle {
  schemaVersion: 1;
  app: 'FolioForge';
  exportedAt: number;
  copies: Array<Omit<WorkingCopyRecord, 'mutatedPdfBytes'>>;
  snapshots: WorkingCopySnapshot[];
  /** Library folders preserved in backup */
  vaultFolders?: VaultFolder[];
  /** Stable contentHash -> folderId mapping preserved in backup */
  fileFolderMap?: Record<string, string | null>;
}

export interface StorageQuotaStatus {
  usageBytes: number;
  quotaBytes: number;
  usageRatio: number;
  isNearLimit: boolean;
  isCritical: boolean;
  persisted: boolean;
  originalCount: number;
  copyCount: number;
  snapshotCount: number;
}
