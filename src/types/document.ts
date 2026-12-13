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

export type NotebookFontFamily =
  | 'sans'
  | 'display'
  | 'handwriting'
  | 'serif'
  | 'mono';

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
  fontSizeRatio: number; // 0.54..0.72
  pageWidth: number; // 600..1100px
  sideMarginUnits: number; // 0.8..3.5
  textAlign: NotebookTextAlign;
  showMarginLine: boolean;
  marginLineUnits: number; // 1.2..5.0
  spineStyle: NotebookSpineStyle;
}

export interface NotebookPreset {
  id: string;
  name: string;
  theme: NotebookCustomTheme;
  createdAt: number;
}

export interface NotebookStickyNote {
  id: string;
  pageNumber: number;
  /** Normalized 0..1 position inside the notebook sheet */
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: number;
}

export interface NotebookInkStroke {
  id: string;
  pageNumber: number;
  color: string;
  width: number;
  points: Array<{x: number; y: number}>;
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
  | 'lasso';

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
  | 'blank'
  | 'outline'
  | 'qa'
  | 'twocolumn';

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
  | 'signatures';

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
  | 'signature';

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
  strokeWidth: number;
  fontSize?: number;
  text?: string;
  stampKind?: StampKind;
  imageDataUrl?: string; // PNG/JPG data URL for image & signature
  createdAt: number;
}

export interface SearchMatch {
  pageNumber: number;
  matchIndexInPage: number;
  snippet: string;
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
}

export type SelectionMode = 'auto' | 'app' | 'browser';

export interface AppPreferences {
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
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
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
  | 'serif'
  | 'mono'
  | 'devanagari'
  | 'handwriting';

export interface TextEditFormatStyle {
  fontFamily: TextEditFontFamily;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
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

export interface WorkingCopySnapshot {
  id: string;
  copyId: string;
  contentHash: string;
  label: string;
  createdAt: number;
  annotationCount: number;
  strokeCount: number;
  noteCount: number;
  payload: WorkingCopySnapshotPayload;
}

export interface WorkingCopyBackupBundle {
  schemaVersion: 1;
  app: 'FolioForge';
  exportedAt: number;
  copies: Array<Omit<WorkingCopyRecord, 'mutatedPdfBytes'>>;
  snapshots: WorkingCopySnapshot[];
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
