import JSZip from 'jszip';
import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import type {
  NotebookCustomTheme,
  NotebookDocState,
  PdfAnnotation,
  StudyNotebook,
  StylusStroke,
  TextEditHistoryEntry,
  VaultFolder,
  WorkingCopyStudyProgress,
} from '../types/document';
import type {ScannedSnipRecord} from './examPowerEngine';
import {
  DEFAULT_STUDY_MODE_STATE,
  sanitizeStudyModeState,
  type DocumentStudyModeState,
} from './studyModeEngine';
import type {
  TemplateDefinition,
  TemplatePageInstance,
} from './templatesEngine';
import {EMPTY_NOTEBOOK_DOC_STATE} from '../utils/notebookTheme';
import {
  computePdfSha256,
  createEmptyStudyProgress,
} from './workingCopyDb';

export const FOLIO_PACK_FORMAT = 'folioforge-study-pack' as const;
export const FOLIO_PACK_VERSION = 1 as const;
export const DEFAULT_ATTRIBUTION_TEXT = 'Made offline with FolioForge';

export interface StudyPackCounts {
  annotations: number;
  stylusStrokes: number;
  notes: number;
  studyNotebooks: number;
  templateInstances: number;
  occlusionMasks: number;
  doubts: number;
  gatekeepers: number;
  snips: number;
}

export interface StudyPackManifest {
  format: typeof FOLIO_PACK_FORMAT;
  version: typeof FOLIO_PACK_VERSION;
  packTitle: string;
  author: string;
  description: string;
  createdAt: number;
  docName: string;
  contentHash: string;
  numPages: number;
  includesPdf: boolean;
  includeAttribution: boolean;
  attributionText?: string;
  counts: StudyPackCounts;
}

export interface StudyPackDataPayload {
  annotations: PdfAnnotation[];
  stylusStrokes: StylusStroke[];
  notebookDocState: NotebookDocState;
  notebookTheme?: NotebookCustomTheme;
  studyNotebooks: StudyNotebook[];
  studyProgress: WorkingCopyStudyProgress;
  textEditHistory: TextEditHistoryEntry[];
  studyModeState: DocumentStudyModeState;
  snips: ScannedSnipRecord[];
  templateInstances: TemplatePageInstance[];
  customTemplates: TemplateDefinition[];
  pageIds?: string[];
  folderId?: string | null;
  vaultFolders?: VaultFolder[];
}

export interface ExportStudyPackInput {
  packTitle: string;
  author?: string;
  description?: string;
  docName: string;
  contentHash?: string;
  numPages: number;
  includePdf: boolean;
  pdfBytes?: Uint8Array;
  includeAttribution?: boolean;
  payload: Partial<StudyPackDataPayload>;
}

export interface ExportStudyPackResult {
  bytes: Uint8Array;
  fileName: string;
  manifest: StudyPackManifest;
}

export type InspectStudyPackResult =
  | {
      valid: true;
      manifest: StudyPackManifest;
      payload: StudyPackDataPayload;
      pdfBytes?: Uint8Array;
      sizeBytes: number;
    }
  | {
      valid: false;
      error: string;
    };

function cloneJson<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ')
    .trim();
}

export function sanitizeFolioFileName(title: string, fallback = 'study-pack'): string {
  const cleaned = title
    .trim()
    .replace(/\.folio$/i, '')
    .replace(/\.pdf$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${cleaned || fallback}.folio`;
}

export function normalizeStudyPackPayload(
  raw?: Partial<StudyPackDataPayload> | null
): StudyPackDataPayload {
  const safe = raw && typeof raw === 'object' ? raw : {};
  return {
    annotations: Array.isArray(safe.annotations) ? cloneJson(safe.annotations) : [],
    stylusStrokes: Array.isArray(safe.stylusStrokes)
      ? cloneJson(safe.stylusStrokes)
      : [],
    notebookDocState:
      safe.notebookDocState && typeof safe.notebookDocState === 'object'
        ? {
            ...cloneJson(EMPTY_NOTEBOOK_DOC_STATE),
            ...cloneJson(safe.notebookDocState),
          }
        : cloneJson(EMPTY_NOTEBOOK_DOC_STATE),
    notebookTheme:
      safe.notebookTheme && typeof safe.notebookTheme === 'object'
        ? cloneJson(safe.notebookTheme)
        : undefined,
    studyNotebooks: Array.isArray(safe.studyNotebooks)
      ? cloneJson(safe.studyNotebooks)
      : [],
    studyProgress:
      safe.studyProgress && typeof safe.studyProgress === 'object'
        ? {
            ...createEmptyStudyProgress(),
            ...cloneJson(safe.studyProgress),
          }
        : createEmptyStudyProgress(),
    textEditHistory: Array.isArray(safe.textEditHistory)
      ? cloneJson(safe.textEditHistory)
      : [],
    studyModeState: sanitizeStudyModeState(
      safe.studyModeState ?? DEFAULT_STUDY_MODE_STATE
    ),
    snips: Array.isArray(safe.snips) ? cloneJson(safe.snips) : [],
    templateInstances: Array.isArray(safe.templateInstances)
      ? cloneJson(safe.templateInstances)
      : [],
    customTemplates: Array.isArray(safe.customTemplates)
      ? cloneJson(safe.customTemplates)
      : [],
    ...(Array.isArray(safe.pageIds) ? {pageIds: safe.pageIds.slice()} : {}),
    ...(safe.folderId !== undefined ? {folderId: safe.folderId} : {}),
    ...(Array.isArray(safe.vaultFolders)
      ? {vaultFolders: cloneJson(safe.vaultFolders)}
      : {}),
  };
}

export function computeStudyPackCounts(
  payload: StudyPackDataPayload
): StudyPackCounts {
  const marginNotes = Object.values(
    payload.notebookDocState.marginNotes ?? {}
  ).filter((v) => typeof v === 'string' && v.trim().length > 0).length;
  const stickyNotes = (payload.notebookDocState.stickyNotes ?? []).length;
  const cornellCues = Object.values(
    payload.notebookDocState.cornellCues ?? {}
  ).filter((v) => typeof v === 'string' && v.trim().length > 0).length;
  const notebookEntries = (payload.studyNotebooks ?? []).reduce(
    (sum, nb) => sum + (nb.entries?.length ?? 0),
    0
  );
  return {
    annotations: payload.annotations.length,
    stylusStrokes: payload.stylusStrokes.length,
    notes: marginNotes + stickyNotes + cornellCues + notebookEntries,
    studyNotebooks: payload.studyNotebooks.length,
    templateInstances: payload.templateInstances.length,
    occlusionMasks: payload.studyModeState.occlusionMasks.length,
    doubts: payload.studyModeState.doubts.length,
    gatekeepers: payload.studyModeState.gatekeepers.length,
    snips: payload.snips.length,
  };
}

/**
 * Exports a self-contained, compressed `.folio` study pack (DEFLATE ZIP)
 * bundling annotations, ink strokes, Notebook layout & notes, Study Mode
 * decks/occlusion masks/doubts, diagram snips, templates, and optionally the
 * immutable PDF bytes. 100% offline.
 */
export async function exportStudyPackFolio(
  input: ExportStudyPackInput
): Promise<ExportStudyPackResult> {
  const normalizedPayload = normalizeStudyPackPayload(input.payload);
  const includesPdf = Boolean(input.includePdf && input.pdfBytes && input.pdfBytes.byteLength > 0);
  const resolvedHash =
    input.contentHash?.trim() ||
    (input.pdfBytes && input.pdfBytes.byteLength > 0
      ? await computePdfSha256(input.pdfBytes)
      : '');

  const packTitle =
    input.packTitle.trim() ||
    input.docName.replace(/\.pdf$/i, '').trim() ||
    'FolioForge Study Pack';
  const author = (input.author ?? '').trim();
  const description = (input.description ?? '').trim();
  const includeAttribution = Boolean(input.includeAttribution);

  const manifest: StudyPackManifest = {
    format: FOLIO_PACK_FORMAT,
    version: FOLIO_PACK_VERSION,
    packTitle,
    author,
    description,
    createdAt: Date.now(),
    docName: input.docName || 'document.pdf',
    contentHash: resolvedHash,
    numPages: Math.max(1, Math.round(input.numPages || 1)),
    includesPdf,
    includeAttribution,
    ...(includeAttribution
      ? {
          attributionText: author
            ? `${DEFAULT_ATTRIBUTION_TEXT} · ${author}`
            : DEFAULT_ATTRIBUTION_TEXT,
        }
      : {}),
    counts: computeStudyPackCounts(normalizedPayload),
  };

  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('pack-data.json', JSON.stringify(normalizedPayload));

  if (includesPdf && input.pdfBytes) {
    zip.file('document.pdf', input.pdfBytes, {
      binary: true,
      compression: 'DEFLATE',
      compressionOptions: {level: 6},
    });
  }

  const readmeLines = [
    `FolioForge Offline Study Pack (.folio)`,
    `Title: ${manifest.packTitle}`,
    ...(author ? [`Author: ${author}`] : []),
    ...(description ? [`Notes: ${description}`] : []),
    `Source Document: ${manifest.docName} (${manifest.numPages} pages)`,
    `PDF Included: ${includesPdf ? 'Yes (document.pdf)' : 'No (lightweight notes & study pack matched by SHA-256)'}`,
    `Highlights & Annotations: ${manifest.counts.annotations}`,
    `Stylus Strokes: ${manifest.counts.stylusStrokes}`,
    `Notes & Cues: ${manifest.counts.notes}`,
    `Templates: ${manifest.counts.templateInstances}`,
    `Occlusion Masks: ${manifest.counts.occlusionMasks}`,
    `Diagram Snips: ${manifest.counts.snips}`,
    `Created: ${new Date(manifest.createdAt).toISOString()}`,
    '',
    'Open this .folio file in FolioForge (100% offline) to import.',
    ...(includeAttribution ? ['', manifest.attributionText ?? DEFAULT_ATTRIBUTION_TEXT] : []),
  ];
  zip.file('README.txt', readmeLines.join('\n'));

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });

  return {
    bytes,
    fileName: sanitizeFolioFileName(packTitle),
    manifest,
  };
}

/**
 * Validates and unpacks a `.folio` study pack archive without mutating any
 * local state so callers can preview its manifest before importing.
 */
export async function inspectStudyPackFolio(
  bytes: Uint8Array
): Promise<InspectStudyPackResult> {
  if (!bytes || bytes.byteLength < 22) {
    return {
      valid: false,
      error: 'File is too small or empty to be a valid .folio study pack.',
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    return {
      valid: false,
      error: 'Could not read archive. Please choose a valid .folio study pack.',
    };
  }

  const manifestFile = zip.file('manifest.json');
  const dataFile = zip.file('pack-data.json');
  if (!manifestFile || !dataFile) {
    return {
      valid: false,
      error: 'Archive is missing required study pack metadata (manifest.json or pack-data.json).',
    };
  }

  let rawManifest: Partial<StudyPackManifest>;
  try {
    rawManifest = JSON.parse(await manifestFile.async('string')) as Partial<StudyPackManifest>;
  } catch {
    return {
      valid: false,
      error: 'Study pack manifest.json is corrupted.',
    };
  }

  if (
    !rawManifest ||
    typeof rawManifest !== 'object' ||
    rawManifest.format !== FOLIO_PACK_FORMAT ||
    typeof rawManifest.version !== 'number'
  ) {
    return {
      valid: false,
      error: 'Unrecognized study pack format. Expected a FolioForge .folio pack.',
    };
  }

  let rawPayload: Partial<StudyPackDataPayload>;
  try {
    rawPayload = JSON.parse(await dataFile.async('string')) as Partial<StudyPackDataPayload>;
  } catch {
    return {
      valid: false,
      error: 'Study pack pack-data.json is corrupted.',
    };
  }

  const payload = normalizeStudyPackPayload(rawPayload);
  const pdfFile = zip.file('document.pdf');
  const pdfBytes = pdfFile ? await pdfFile.async('uint8array') : undefined;

  let contentHash = typeof rawManifest.contentHash === 'string' ? rawManifest.contentHash : '';
  if (!contentHash && pdfBytes && pdfBytes.byteLength > 0) {
    contentHash = await computePdfSha256(pdfBytes);
  }

  const manifest: StudyPackManifest = {
    format: FOLIO_PACK_FORMAT,
    version: FOLIO_PACK_VERSION,
    packTitle:
      typeof rawManifest.packTitle === 'string' && rawManifest.packTitle.trim()
        ? rawManifest.packTitle.trim()
        : 'Imported Study Pack',
    author: typeof rawManifest.author === 'string' ? rawManifest.author.trim() : '',
    description:
      typeof rawManifest.description === 'string' ? rawManifest.description.trim() : '',
    createdAt:
      typeof rawManifest.createdAt === 'number' && Number.isFinite(rawManifest.createdAt)
        ? rawManifest.createdAt
        : Date.now(),
    docName:
      typeof rawManifest.docName === 'string' && rawManifest.docName.trim()
        ? rawManifest.docName.trim()
        : 'document.pdf',
    contentHash,
    numPages:
      typeof rawManifest.numPages === 'number' && rawManifest.numPages > 0
        ? Math.round(rawManifest.numPages)
        : 1,
    includesPdf: Boolean(pdfBytes && pdfBytes.byteLength > 0),
    includeAttribution: Boolean(rawManifest.includeAttribution),
    ...(rawManifest.includeAttribution && typeof rawManifest.attributionText === 'string'
      ? {attributionText: rawManifest.attributionText}
      : {}),
    counts: computeStudyPackCounts(payload),
  };

  return {
    valid: true,
    manifest,
    payload,
    pdfBytes,
    sizeBytes: bytes.byteLength,
  };
}

/**
 * Stamps a subtle, optional, user-enabled attribution footer at the bottom of
 * every page of an exported PDF. Never applied unless explicitly opted in.
 */
export async function stampOptionalAttributionFooter(
  pdfBytes: Uint8Array,
  options?: {label?: string; author?: string}
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, {ignoreEncryption: true});
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const baseLabel = sanitizeWinAnsi(options?.label || DEFAULT_ATTRIBUTION_TEXT);
  const authorClean = options?.author ? sanitizeWinAnsi(options.author) : '';
  const footerText = authorClean ? `${baseLabel} · ${authorClean}` : baseLabel;
  const fontSize = 7.5;

  for (const page of pdfDoc.getPages()) {
    const {width} = page.getSize();
    const textWidth = font.widthOfTextAtSize(footerText, fontSize);
    const x = Math.max(16, (width - textWidth) / 2);
    page.drawText(footerText, {
      x,
      y: 12,
      size: fontSize,
      font,
      color: rgb(0.42, 0.46, 0.54),
      opacity: 0.72,
    });
  }

  return pdfDoc.save();
}
