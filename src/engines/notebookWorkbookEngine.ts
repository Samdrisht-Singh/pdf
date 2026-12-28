/**
 * FolioForge Notebook & Multi-Notebook Workbook Bundle Engine (100% offline).
 *
 * Supports:
 * - Single notebook export/import (`*.notebook.json`, format `folioforge-notebook`)
 * - Multi-notebook workbook bundle export/import (`*.workbook.json`, format `folioforge-workbook`)
 * - Backwards-compatible import of legacy `folioforge-study-notes` backups
 * - Deterministic scholarly book-cloth cover colors for visual notebook cards
 * - Builder for the 8-subject Semester Workbook Starter Pack
 */
import type {
  NoteBlock,
  StudyNoteEntry,
  StudyNoteTemplate,
  StudyNotebook,
} from '../types/document';

export const NOTEBOOK_FILE_FORMAT = 'folioforge-notebook' as const;
export const WORKBOOK_FILE_FORMAT = 'folioforge-workbook' as const;
export const LEGACY_NOTES_BACKUP_FORMAT = 'folioforge-study-notes' as const;
export const NOTEBOOK_BUNDLE_VERSION = 1 as const;

export interface SingleNotebookFilePayload {
  format: typeof NOTEBOOK_FILE_FORMAT;
  version: typeof NOTEBOOK_BUNDLE_VERSION;
  exportedAt: string;
  notebook: StudyNotebook;
}

export interface WorkbookBundlePayload {
  format: typeof WORKBOOK_FILE_FORMAT;
  version: typeof NOTEBOOK_BUNDLE_VERSION;
  title: string;
  description?: string;
  exportedAt: string;
  notebooks: StudyNotebook[];
}

export interface ParsedNotebookImport {
  valid: true;
  kind: 'notebook' | 'workbook' | 'backup';
  title: string;
  description: string;
  exportedAt: string | null;
  notebooks: StudyNotebook[];
}

export interface ParsedNotebookImportError {
  valid: false;
  error: string;
}

export type ParseNotebookImportResult =
  | ParsedNotebookImport
  | ParsedNotebookImportError;

export interface NotebookCoverPalette {
  id: string;
  label: string;
  spine: string;
  band: string;
  accentText: string;
  softBg: string;
  monogramBg: string;
}

/**
 * Curated muted book-cloth palette (60-30-10 restrained editorial tones).
 * Works cleanly with both light and dark UI surfaces.
 */
export const NOTEBOOK_COVER_PALETTES: readonly NotebookCoverPalette[] = [
  {
    id: 'teal',
    label: 'Lab Teal',
    spine: '#0F766E',
    band: 'linear-gradient(135deg, #0F766E 0%, #115E59 100%)',
    accentText: '#0F766E',
    softBg: 'rgba(15, 118, 110, 0.10)',
    monogramBg: '#CCFBF1',
  },
  {
    id: 'indigo',
    label: 'Deep Indigo',
    spine: '#3730A3',
    band: 'linear-gradient(135deg, #3730A3 0%, #312E81 100%)',
    accentText: '#3730A3',
    softBg: 'rgba(55, 48, 163, 0.10)',
    monogramBg: '#E0E7FF',
  },
  {
    id: 'slate',
    label: 'Carbon Slate',
    spine: '#334155',
    band: 'linear-gradient(135deg, #334155 0%, #1E293B 100%)',
    accentText: '#334155',
    softBg: 'rgba(51, 65, 85, 0.10)',
    monogramBg: '#E2E8F0',
  },
  {
    id: 'forest',
    label: 'Botanical Green',
    spine: '#166534',
    band: 'linear-gradient(135deg, #166534 0%, #14532D 100%)',
    accentText: '#166534',
    softBg: 'rgba(22, 101, 52, 0.10)',
    monogramBg: '#DCFCE7',
  },
  {
    id: 'ochre',
    label: 'Warm Ochre',
    spine: '#B45309',
    band: 'linear-gradient(135deg, #B45309 0%, #92400E 100%)',
    accentText: '#B45309',
    softBg: 'rgba(180, 83, 9, 0.10)',
    monogramBg: '#FEF3C7',
  },
  {
    id: 'burgundy',
    label: 'Cloth Burgundy',
    spine: '#9F1239',
    band: 'linear-gradient(135deg, #9F1239 0%, #881337 100%)',
    accentText: '#9F1239',
    softBg: 'rgba(159, 18, 57, 0.10)',
    monogramBg: '#FFE4E6',
  },
  {
    id: 'cobalt',
    label: 'Archival Blue',
    spine: '#1D4ED8',
    band: 'linear-gradient(135deg, #1D4ED8 0%, #1E40AF 100%)',
    accentText: '#1D4ED8',
    softBg: 'rgba(29, 78, 216, 0.10)',
    monogramBg: '#DBEAFE',
  },
  {
    id: 'plum',
    label: 'Ink Plum',
    spine: '#6B21A8',
    band: 'linear-gradient(135deg, #6B21A8 0%, #581C87 100%)',
    accentText: '#6B21A8',
    softBg: 'rgba(107, 33, 168, 0.10)',
    monogramBg: '#F3E8FF',
  },
] as const;

export const TEMPLATE_DISPLAY_NAMES: Record<StudyNoteTemplate, string> = {
  cornell: 'Cornell',
  blocks: 'Blocks',
  canvas: 'Infinite Canvas',
  sketch: 'Visual Sketch',
  blank: 'Blank',
  outline: 'Outline',
  qa: 'Q&A',
  twocolumn: 'Two-Column',
};

const SUBJECT_PALETTE_HINTS: Array<{match: RegExp; paletteId: string}> = [
  {match: /biochem/i, paletteId: 'teal'},
  {match: /molecular|cell bio/i, paletteId: 'indigo'},
  {match: /computer|cs|software|algo/i, paletteId: 'slate'},
  {match: /genetic|dna|heredity/i, paletteId: 'forest'},
  {match: /stat|biostat|prob/i, paletteId: 'cobalt'},
  {match: /perl|python|script|program/i, paletteId: 'plum'},
  {match: /german|deutsch|language|french/i, paletteId: 'ochre'},
  {match: /elective|seminar|general/i, paletteId: 'burgundy'},
];

export function getNotebookCoverPalette(
  notebook: Pick<StudyNotebook, 'title' | 'subject' | 'id'>
): NotebookCoverPalette {
  const haystack = `${notebook.subject || ''} ${notebook.title || ''}`.trim();
  for (const hint of SUBJECT_PALETTE_HINTS) {
    if (hint.match.test(haystack)) {
      const found = NOTEBOOK_COVER_PALETTES.find((p) => p.id === hint.paletteId);
      if (found) return found;
    }
  }
  const seed = (notebook.subject || notebook.title || notebook.id || 'nb')
    .toLowerCase()
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return NOTEBOOK_COVER_PALETTES[seed % NOTEBOOK_COVER_PALETTES.length];
}

export function getNotebookMonogram(
  notebook: Pick<StudyNotebook, 'title' | 'subject'>
): string {
  const src = (notebook.title || notebook.subject || 'NB').trim();
  const words = src
    .replace(/[^a-zA-Z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase() || 'NB';
}

export function slugifyNotebookFileName(raw: string, fallback = 'notebook'): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || fallback;
}

export function countNotebookContent(nb: StudyNotebook): {
  entries: number;
  blocks: number;
  strokes: number;
  items: number;
  label: string;
} {
  const entries = Array.isArray(nb.entries)
    ? nb.entries.filter(
        (e) =>
          e.cue.trim().length > 0 ||
          e.note.trim().length > 0 ||
          (Array.isArray(e.images) && e.images.length > 0)
      ).length
    : 0;
  const blocks = Array.isArray(nb.blocks) ? nb.blocks.length : 0;
  const strokes =
    (nb.canvasState?.strokes?.length ?? 0) +
    (nb.cornellStrokes?.length ?? 0) +
    (nb.sketchPages ?? []).reduce((s, p) => s + (p.strokes?.length ?? 0), 0);
  const items = nb.canvasState?.items?.length ?? 0;

  if (nb.template === 'canvas' && (items > 0 || strokes > 0)) {
    const parts: string[] = [];
    if (items > 0) parts.push(`${items} item${items === 1 ? '' : 's'}`);
    if (strokes > 0) parts.push(`${strokes} stroke${strokes === 1 ? '' : 's'}`);
    return {entries, blocks, strokes, items, label: parts.join(' · ')};
  }
  if (nb.template === 'blocks' && blocks > 0) {
    return {
      entries,
      blocks,
      strokes,
      items,
      label: `${blocks} block${blocks === 1 ? '' : 's'}`,
    };
  }
  const totalSections = Math.max(entries, nb.entries?.length ?? 0);
  return {
    entries,
    blocks,
    strokes,
    items,
    label:
      entries > 0
        ? `${entries} section${entries === 1 ? '' : 's'}`
        : totalSections > 0
          ? 'Ready to write'
          : 'Empty',
  };
}

function isValidNotebookShape(v: unknown): v is StudyNotebook {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    o.id.trim().length > 0 &&
    typeof o.title === 'string' &&
    Array.isArray(o.entries)
  );
}

function normalizeImportedNotebook(raw: StudyNotebook): StudyNotebook {
  const now = Date.now();
  const validTemplates = new Set<StudyNoteTemplate>([
    'cornell',
    'blocks',
    'canvas',
    'sketch',
    'blank',
    'outline',
    'qa',
    'twocolumn',
  ]);
  const tpl: StudyNoteTemplate = validTemplates.has(raw.template)
    ? raw.template
    : 'cornell';
  const entries: StudyNoteEntry[] = Array.isArray(raw.entries)
    ? raw.entries.map((e, idx) => ({
        ...e,
        id:
          typeof e?.id === 'string' && e.id.trim()
            ? e.id
            : `ne-imp-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        cue: typeof e?.cue === 'string' ? e.cue : '',
        note: typeof e?.note === 'string' ? e.note : '',
        createdAt: typeof e?.createdAt === 'number' ? e.createdAt : now,
        updatedAt: typeof e?.updatedAt === 'number' ? e.updatedAt : now,
      }))
    : [];

  return {
    ...raw,
    id: raw.id.trim(),
    docKey: typeof raw.docKey === 'string' && raw.docKey ? raw.docKey : 'standalone',
    docName:
      typeof raw.docName === 'string' && raw.docName
        ? raw.docName
        : raw.title || 'Notebook',
    title: raw.title.trim() || 'Untitled Notebook',
    subject: typeof raw.subject === 'string' ? raw.subject : '',
    date:
      typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
        ? raw.date
        : new Date(now).toISOString().slice(0, 10),
    template: tpl,
    font: raw.font === 'normal' ? 'normal' : 'handwriting',
    entries,
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

export function exportSingleNotebookJson(notebook: StudyNotebook): {
  json: string;
  fileName: string;
} {
  const payload: SingleNotebookFilePayload = {
    format: NOTEBOOK_FILE_FORMAT,
    version: NOTEBOOK_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    notebook,
  };
  return {
    json: JSON.stringify(payload, null, 2),
    fileName: `${slugifyNotebookFileName(notebook.title, 'notebook')}.notebook.json`,
  };
}

export function exportWorkbookBundleJson(
  notebooks: StudyNotebook[],
  opts?: {title?: string; description?: string}
): {
  json: string;
  fileName: string;
  payload: WorkbookBundlePayload;
} {
  const title = opts?.title?.trim() || 'FolioForge Workbook';
  const payload: WorkbookBundlePayload = {
    format: WORKBOOK_FILE_FORMAT,
    version: NOTEBOOK_BUNDLE_VERSION,
    title,
    ...(opts?.description?.trim() ? {description: opts.description.trim()} : {}),
    exportedAt: new Date().toISOString(),
    notebooks,
  };
  return {
    json: JSON.stringify(payload, null, 2),
    fileName: `${slugifyNotebookFileName(title, 'workbook')}.workbook.json`,
    payload,
  };
}

export function parseNotebookImportFile(rawText: string): ParseNotebookImportResult {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return {valid: false, error: 'File does not contain a valid JSON object.'};
    }

    if (
      parsed.format === NOTEBOOK_FILE_FORMAT &&
      isValidNotebookShape(parsed.notebook)
    ) {
      const nb = normalizeImportedNotebook(parsed.notebook);
      return {
        valid: true,
        kind: 'notebook',
        title: nb.title,
        description: nb.subject ? `Single notebook · ${nb.subject}` : 'Single notebook',
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
        notebooks: [nb],
      };
    }

    if (
      parsed.format === WORKBOOK_FILE_FORMAT &&
      Array.isArray(parsed.notebooks)
    ) {
      const valid = parsed.notebooks
        .filter(isValidNotebookShape)
        .map(normalizeImportedNotebook);
      if (valid.length === 0) {
        return {
          valid: false,
          error: 'This workbook bundle contains no valid notebooks.',
        };
      }
      return {
        valid: true,
        kind: 'workbook',
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim()
            : 'Imported Workbook',
        description:
          typeof parsed.description === 'string' ? parsed.description.trim() : '',
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
        notebooks: valid,
      };
    }

    if (
      parsed.format === LEGACY_NOTES_BACKUP_FORMAT &&
      Array.isArray(parsed.notebooks)
    ) {
      const valid = parsed.notebooks
        .filter(isValidNotebookShape)
        .map(normalizeImportedNotebook);
      if (valid.length === 0) {
        return {
          valid: false,
          error: 'This backup file contains no valid study notebooks.',
        };
      }
      return {
        valid: true,
        kind: 'backup',
        title: 'Study Notes Backup',
        description: 'FolioForge legacy JSON backup',
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
        notebooks: valid,
      };
    }

    // Flexible fallback for raw { notebooks: [...] } or single notebook object
    if (Array.isArray(parsed.notebooks)) {
      const valid = parsed.notebooks
        .filter(isValidNotebookShape)
        .map(normalizeImportedNotebook);
      if (valid.length > 0) {
        return {
          valid: true,
          kind: 'workbook',
          title:
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.trim()
              : 'Imported Workbook',
          description: '',
          exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
          notebooks: valid,
        };
      }
    }

    if (isValidNotebookShape(parsed)) {
      const nb = normalizeImportedNotebook(parsed);
      return {
        valid: true,
        kind: 'notebook',
        title: nb.title,
        description: nb.subject || 'Single notebook',
        exportedAt: null,
        notebooks: [nb],
      };
    }

    return {
      valid: false,
      error:
        'Unrecognized file format. Choose a .workbook.json, .notebook.json, or FolioForge notes backup .json file.',
    };
  } catch {
    return {valid: false, error: 'Could not read JSON file. The file may be corrupted.'};
  }
}

export function prepareNotebooksForImport(
  incoming: StudyNotebook[],
  mode: 'merge' | 'copy'
): StudyNotebook[] {
  const now = Date.now();
  if (mode === 'merge') {
    return incoming.map((nb) => ({
      ...nb,
      updatedAt: Math.max(now, nb.updatedAt || now),
    }));
  }
  return incoming.map((nb, idx) => ({
    ...nb,
    id: `nb-imp-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    entries: nb.entries.map((e, eIdx) => ({
      ...e,
      id: `ne-imp-${now}-${idx}-${eIdx}-${Math.random().toString(36).slice(2, 5)}`,
    })),
    createdAt: now,
    updatedAt: now,
  }));
}

interface StarterSubjectSpec {
  idSlug: string;
  title: string;
  subject: string;
  template: StudyNoteTemplate;
  summary: string;
  cues: Array<{cue: string; note: string}>;
  blocks?: NoteBlock[];
}

const SEMESTER_SUBJECT_SPECS: readonly StarterSubjectSpec[] = [
  {
    idSlug: 'biochemistry',
    title: 'Biochemistry',
    subject: 'Biochemistry',
    template: 'cornell',
    summary: 'Core biomolecules, enzyme kinetics, metabolic pathways, and lab notes.',
    cues: [
      {cue: 'Biomolecules & Amino Acids', note: 'Structure, classification, pKa values, peptide bond formation, and buffering capacity.'},
      {cue: 'Enzymes & Kinetics', note: 'Michaelis–Menten equation (v = Vmax[S] / (Km + [S])), Lineweaver–Burk plot, and inhibition types.'},
      {cue: 'Carbohydrate Metabolism', note: 'Glycolysis, Krebs (TCA) cycle, oxidative phosphorylation, and ATP yield per glucose.'},
      {cue: 'Lipids, Nucleic Acids & Lab', note: 'Beta-oxidation, membrane fluidity, spectrophotometry, and titration observations.'},
    ],
  },
  {
    idSlug: 'molecular-biology',
    title: 'Molecular Biology',
    subject: 'Molecular Biology',
    template: 'cornell',
    summary: 'Central dogma, genome organization, regulation of gene expression, and techniques.',
    cues: [
      {cue: 'DNA Structure & Replication', note: 'Antiparallel strands, leading vs. lagging strand, enzymes (helicase, primase, DNA Pol III, ligase).'},
      {cue: 'Transcription & RNA Processing', note: 'Promoters, RNA polymerase, 5′ capping, poly-A tail, and intron splicing.'},
      {cue: 'Translation & Protein Synthesis', note: 'Ribosome subunits, tRNA charging, initiation/elongation/termination, and post-translational folding.'},
      {cue: 'Gene Regulation & Methods', note: 'Lac/Trp operons, eukaryotic enhancers, PCR, gel electrophoresis, and blotting.'},
    ],
  },
  {
    idSlug: 'computer',
    title: 'Computer',
    subject: 'Computer',
    template: 'outline',
    summary: 'Foundations of computing, operating systems, data handling, and everyday workflows.',
    cues: [
      {cue: 'Computer Architecture & Hardware', note: 'CPU, ALU, memory hierarchy (registers, cache, RAM, storage), and input/output devices.'},
      {cue: 'Operating Systems & File Management', note: 'Processes, memory allocation, directory trees, permissions, and shell basics.'},
      {cue: 'Networking & Internet Basics', note: 'IP addressing, HTTP/HTTPS, DNS, client–server model, and safe data transfer.'},
      {cue: 'Algorithms & Practical Lab Notes', note: 'Flowcharts, pseudocode, time complexity basics, and spreadsheet/document automation.'},
    ],
  },
  {
    idSlug: 'genetics',
    title: 'Genetics',
    subject: 'Genetics',
    template: 'cornell',
    summary: 'Mendelian inheritance, linkage mapping, chromosomal variations, and population genetics.',
    cues: [
      {cue: 'Mendelian & Non-Mendelian Inheritance', note: 'Segregation, independent assortment, dominance types, epistasis, and multiple alleles.'},
      {cue: 'Linkage, Crossing Over & Mapping', note: 'Recombination frequency, two-point and three-point test crosses, and map units (cM).'},
      {cue: 'Chromosomal Mutations & Pedigrees', note: 'Aneuploidy, translocations, inversions, and autosomal vs. X-linked pedigree analysis.'},
      {cue: 'Population & Quantitative Genetics', note: 'Hardy–Weinberg equilibrium (p² + 2pq + q² = 1), drift, selection, and heritability.'},
    ],
  },
  {
    idSlug: 'statistical-biology',
    title: 'Statistical Biology',
    subject: 'Statistical Biology',
    template: 'qa',
    summary: 'Descriptive statistics, probability distributions, hypothesis testing, and biological data analysis.',
    cues: [
      {cue: 'What measures summarize central tendency and spread?', note: 'Mean, median, mode; range, variance (s²), standard deviation (s), standard error (SEM), and IQR.'},
      {cue: 'When do you use Normal, Binomial, and Poisson distributions?', note: 'Normal: continuous measurements. Binomial: fixed-trial successes. Poisson: rare discrete counts per interval.'},
      {cue: 'How do you set up t-tests, ANOVA, and Chi-square?', note: 'State H0/H1, verify assumptions, pick alpha (0.05), compute test statistic, and interpret p-value and effect size.'},
      {cue: 'What distinguishes correlation from linear regression?', note: 'Correlation (r) quantifies strength/direction; regression fits y = a + bx for prediction and residual checks.'},
    ],
  },
  {
    idSlug: 'perl-programming',
    title: 'Perl Programming',
    subject: 'Perl Programming',
    template: 'blocks',
    summary: 'Perl syntax, sigils, regex text processing, file I/O, and bioinformatics scripting.',
    cues: [
      {cue: 'Scalars, Arrays & Hashes', note: '$scalar, @array, %hash; use strict; use warnings; and lexical my variables.'},
      {cue: 'Control Flow & Subroutines', note: 'if/elsif/else, foreach/while loops, passing @_ arguments, and returning values cleanly.'},
      {cue: 'Regular Expressions & FASTA Parsing', note: 'm// matching, s/// substitution, capture groups ($1), and parsing sequence headers & lines.'},
      {cue: 'File Handling & Useful Snippets', note: 'open(my $fh, "<", $path) or die $!; chomp; split/join; and command-line one-liners.'},
    ],
  },
  {
    idSlug: 'german',
    title: 'German',
    subject: 'German',
    template: 'twocolumn',
    summary: 'Vocabulary, grammar tables, article rules (der/die/das), and speaking practice.',
    cues: [
      {cue: 'Greetings & Daily Phrases', note: 'Guten Morgen · Guten Tag · Wie geht es dir? · Entschuldigung · Vielen Dank · Auf Wiedersehen.'},
      {cue: 'Articles & Cases (Nominativ / Akkusativ / Dativ)', note: 'der / die / das — practice gender alongside every new noun plus plural forms.'},
      {cue: 'Core Verbs & Conjugation', note: 'sein (bin/bist/ist), haben (habe/hast/hat), machen, gehen, sprechen, and modal verbs.'},
      {cue: 'Word Order & Practice Sentences', note: 'V2 rule in main clauses; conjugated verb at end in subordinate clauses (weil, dass, wenn).'},
    ],
  },
  {
    idSlug: 'open-elective',
    title: 'Open Elective',
    subject: 'Open Elective',
    template: 'cornell',
    summary: 'Flexible cross-disciplinary course notes, readings, assignments, and exam revision.',
    cues: [
      {cue: 'Course Details & Syllabus', note: 'Course title, instructor, credit weight, key reference books, and assessment breakdown.'},
      {cue: 'Unit 1–2 Key Concepts', note: 'Core definitions, frameworks, case studies, and questions raised during lectures.'},
      {cue: 'Unit 3–4 Applications & Readings', note: 'Reading takeaways, comparative notes, and interdisciplinary links.'},
      {cue: 'Assignments & Revision Checklist', note: 'Deadlines, project milestones, past-paper topics, and summary notes before finals.'},
    ],
  },
];

export function buildSemesterEightSubjectWorkbook(
  baseDateIso?: string
): WorkbookBundlePayload {
  const dateStr = baseDateIso ?? new Date().toISOString().slice(0, 10);
  const baseMs = Date.parse(`${dateStr}T09:00:00Z`) || Date.now();

  const notebooks: StudyNotebook[] = SEMESTER_SUBJECT_SPECS.map((spec, idx) => {
    const ts = baseMs - idx * 60_000;
    const entries: StudyNoteEntry[] = spec.cues.map((c, cIdx) => ({
      id: `ne-sem8-${spec.idSlug}-${cIdx + 1}`,
      cue: c.cue,
      note: c.note,
      pageNumber: 1,
      indent: spec.template === 'outline' && cIdx > 0 ? 0 : 0,
      createdAt: ts + cIdx * 1000,
      updatedAt: ts + cIdx * 1000,
    }));

    const blocks: NoteBlock[] | undefined =
      spec.template === 'blocks'
        ? [
            {
              id: `blk-sem8-${spec.idSlug}-h1`,
              type: 'h1',
              text: spec.title,
              createdAt: ts,
              updatedAt: ts,
            },
            {
              id: `blk-sem8-${spec.idSlug}-intro`,
              type: 'callout',
              calloutKind: 'summary',
              calloutTitle: 'Focus',
              text: spec.summary,
              createdAt: ts + 100,
              updatedAt: ts + 100,
            },
            {
              id: `blk-sem8-${spec.idSlug}-code`,
              type: 'code',
              codeLanguage: 'bash',
              codeFilename: 'hello.pl',
              text: '#!/usr/bin/env perl\nuse strict;\nuse warnings;\n\nmy $topic = "Bioinformatics";\nprint "Studying Perl for $topic\\n";',
              createdAt: ts + 200,
              updatedAt: ts + 200,
            },
            ...spec.cues.flatMap((c, cIdx): NoteBlock[] => [
              {
                id: `blk-sem8-${spec.idSlug}-t-${cIdx}`,
                type: 'h2',
                text: c.cue,
                createdAt: ts + 300 + cIdx * 50,
                updatedAt: ts + 300 + cIdx * 50,
              },
              {
                id: `blk-sem8-${spec.idSlug}-p-${cIdx}`,
                type: 'paragraph',
                text: c.note,
                createdAt: ts + 310 + cIdx * 50,
                updatedAt: ts + 310 + cIdx * 50,
              },
            ]),
          ]
        : undefined;

    return {
      id: `nb-sem8-${spec.idSlug}`,
      docKey: 'standalone',
      docName: `${spec.title} Notebook`,
      title: spec.title,
      subject: spec.subject,
      date: dateStr,
      template: spec.template,
      font: 'handwriting',
      entries,
      summary: spec.summary,
      ...(blocks ? {blocks} : {}),
      createdAt: ts,
      updatedAt: ts,
    };
  });

  return {
    format: WORKBOOK_FILE_FORMAT,
    version: NOTEBOOK_BUNDLE_VERSION,
    title: 'Semester 8-Subject Workbook',
    description:
      'Starter workbook containing Biochemistry, Molecular Biology, Computer, Genetics, Statistical Biology, Perl Programming, German, and Open Elective.',
    exportedAt: new Date(baseMs).toISOString(),
    notebooks,
  };
}
