/**
 * One-Click Revision Slides Engine (Run 6E — ₹0, 100% local & offline).
 *
 * Splits any StudyNotebook into clean, distraction-free presentation slides:
 *   - For Block notes: splits automatically at every H1 / H2 block
 *   - For Classic notes (Cornell / Outline / Q&A / Two-column / Blank): groups entries into slides
 *   - Extracts bullets, callouts, formulas, code snippets, images, and clickable [[p.N]] page refs
 */
import {CALLOUT_PRESETS} from './noteBlocksEngine';
import {extractCrossLinksFromText} from './crossLinkEngine';
import type {CalloutKind, NoteBlock, StudyNotebook} from '../types/document';

export interface RevisionSlideCallout {
  kind: CalloutKind;
  title: string;
  text: string;
}

export interface RevisionSlideCode {
  language: string;
  filename?: string;
  code: string;
}

export interface RevisionSlideImage {
  dataUrl: string;
  caption?: string;
}

export interface RevisionSlide {
  id: string;
  index: number;
  title: string;
  sectionTag?: string;
  level: 1 | 2;
  bullets: string[];
  callouts: RevisionSlideCallout[];
  equations: string[];
  codeSnippets: RevisionSlideCode[];
  images: RevisionSlideImage[];
  pageRefs: number[];
}

function collectPageRefs(text: string, into: Set<number>): void {
  for (const link of extractCrossLinksFromText(text)) {
    if (typeof link.pageNumber === 'number') {
      into.add(link.pageNumber);
    }
  }
}

function hasSlideBodyContent(slide: RevisionSlide): boolean {
  return (
    slide.bullets.length > 0 ||
    slide.callouts.length > 0 ||
    slide.equations.length > 0 ||
    slide.codeSnippets.length > 0 ||
    slide.images.length > 0
  );
}

function buildSlidesFromBlocks(
  notebookTitle: string,
  blocks: NoteBlock[],
  subject?: string
): RevisionSlide[] {
  const slides: RevisionSlide[] = [];
  let currentSection = subject?.trim() || notebookTitle || 'Study Notes';

  let activeSlide: RevisionSlide | null = null;
  let activeRefs = new Set<number>();

  const flushSlide = () => {
    if (!activeSlide) return;
    activeSlide.pageRefs = Array.from(activeRefs).sort((a, b) => a - b);
    slides.push(activeSlide);
    activeSlide = null;
    activeRefs = new Set<number>();
  };

  const ensureSlide = (title: string, level: 1 | 2, sectionTag?: string) => {
    activeSlide = {
      id: `slide-${slides.length + 1}`,
      index: slides.length,
      title: title.trim() || notebookTitle || 'Revision Slide',
      sectionTag,
      level,
      bullets: [],
      callouts: [],
      equations: [],
      codeSnippets: [],
      images: [],
      pageRefs: [],
    };
    activeRefs = new Set<number>();
  };

  for (const block of blocks) {
    if (block.type === 'h1') {
      if (activeSlide) flushSlide();
      const heading = block.text.trim() || 'Section Overview';
      currentSection = heading;
      ensureSlide(heading, 1, subject?.trim() || undefined);
      collectPageRefs(heading, activeRefs);
      continue;
    }

    if (block.type === 'h2') {
      if (activeSlide) flushSlide();
      const heading = block.text.trim() || 'Topic';
      ensureSlide(heading, 2, currentSection !== heading ? currentSection : undefined);
      collectPageRefs(heading, activeRefs);
      continue;
    }

    if (!activeSlide) {
      ensureSlide(notebookTitle || 'Key Points', 1, subject?.trim() || undefined);
    }
    const target = activeSlide!;

    switch (block.type) {
      case 'h3': {
        const t = block.text.trim();
        if (t) {
          target.bullets.push(`**${t}**`);
          collectPageRefs(t, activeRefs);
        }
        break;
      }
      case 'paragraph':
      case 'quote': {
        const lines = (block.text || '')
          .split('\n')
          .map((l) => l.replace(/^[-*•]\s*/, '').trim())
          .filter(Boolean);
        for (const line of lines) {
          target.bullets.push(block.type === 'quote' ? `“${line}”` : line);
          collectPageRefs(line, activeRefs);
        }
        break;
      }
      case 'callout': {
        const kind = block.calloutKind ?? 'definition';
        const preset = CALLOUT_PRESETS[kind];
        const body = block.text.trim();
        if (body) {
          target.callouts.push({
            kind,
            title: block.calloutTitle?.trim() || preset.label,
            text: body,
          });
          collectPageRefs(body, activeRefs);
        }
        break;
      }
      case 'toggle': {
        const q = block.toggleTitle?.trim();
        const a = block.text.trim();
        if (q || a) {
          target.bullets.push(q && a ? `${q} → ${a}` : q || a);
          collectPageRefs(`${q ?? ''} ${a}`, activeRefs);
        }
        break;
      }
      case 'math': {
        const eq = block.text.trim();
        if (eq) target.equations.push(eq);
        break;
      }
      case 'code': {
        const code = block.text.trim();
        if (code) {
          target.codeSnippets.push({
            language: block.codeLanguage ?? 'text',
            filename: block.codeFilename,
            code,
          });
        }
        break;
      }
      case 'checklist': {
        for (const it of block.checklistItems ?? []) {
          const t = it.text.trim();
          if (t) {
            target.bullets.push(`${it.checked ? '[x] ' : '[ ] '}${t}`);
            collectPageRefs(t, activeRefs);
          }
        }
        break;
      }
      case 'columns': {
        for (const col of block.columns ?? []) {
          const t = col.trim();
          if (t) {
            target.bullets.push(t);
            collectPageRefs(t, activeRefs);
          }
        }
        break;
      }
      case 'page-link': {
        if (block.pageNumber) activeRefs.add(block.pageNumber);
        const t = block.text.trim();
        if (t) {
          target.bullets.push(`${t} [[p.${block.pageNumber ?? 1}]]`);
        }
        break;
      }
      case 'image': {
        if (block.imageDataUrl) {
          target.images.push({
            dataUrl: block.imageDataUrl,
            caption: block.caption,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  flushSlide();
  return slides;
}

/**
 * Generates an ordered Revision Slide Deck from any StudyNotebook.
 */
export function buildRevisionSlidesFromNotebook(
  notebook: StudyNotebook
): RevisionSlide[] {
  const title = notebook.title?.trim() || 'Study Notes';
  const subject = notebook.subject?.trim();

  const nonEmptyBlocks = (notebook.blocks ?? []).filter((b) => {
    if (b.type === 'divider') return false;
    if (b.type === 'image') return Boolean(b.imageDataUrl);
    if (b.type === 'checklist') return (b.checklistItems ?? []).some((i) => i.text.trim());
    if (b.type === 'columns') return (b.columns ?? []).some((c) => c.trim());
    return Boolean(b.text?.trim() || b.toggleTitle?.trim());
  });

  let slides: RevisionSlide[] = [];

  if (nonEmptyBlocks.length > 0) {
    slides = buildSlidesFromBlocks(title, nonEmptyBlocks, subject);
  }

  // Include classic entries (Cornell / Q&A / Outline / Two-col) if no block slides or entries exist
  const nonEmptyEntries = (notebook.entries ?? []).filter(
    (e) => e.cue.trim() || e.note.trim() || (e.images && e.images.length > 0)
  );
  if (slides.length === 0 && nonEmptyEntries.length > 0) {
    nonEmptyEntries.forEach((entry, idx) => {
      const refs = new Set<number>();
      if (entry.pageNumber) refs.add(entry.pageNumber);
      collectPageRefs(`${entry.cue} ${entry.note}`, refs);

      const bullets = entry.note
        .split('\n')
        .map((l) => l.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean);

      slides.push({
        id: `slide-entry-${entry.id}`,
        index: idx,
        title: entry.cue.trim() || `${title} — Point ${idx + 1}`,
        sectionTag: subject || title,
        level: 2,
        bullets: bullets.length > 0 ? bullets : entry.sourceQuote ? [entry.sourceQuote] : [],
        callouts: [],
        equations: [],
        codeSnippets: [],
        images: (entry.images ?? []).map((im) => ({
          dataUrl: im.dataUrl,
          caption: im.caption,
        })),
        pageRefs: Array.from(refs).sort((a, b) => a - b),
      });
    });
  }

  // Append Summary slide if written
  if (notebook.summary?.trim()) {
    const refs = new Set<number>();
    collectPageRefs(notebook.summary, refs);
    slides.push({
      id: `slide-summary-${notebook.id}`,
      index: slides.length,
      title: 'Summary & Key Takeaways',
      sectionTag: title,
      level: 2,
      bullets: notebook.summary
        .split('\n')
        .map((l) => l.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean),
      callouts: [],
      equations: [],
      codeSnippets: [],
      images: [],
      pageRefs: Array.from(refs).sort((a, b) => a - b),
    });
  }

  // Always guarantee at least 1 meaningful overview slide
  if (slides.length === 0) {
    slides.push({
      id: `slide-empty-${notebook.id}`,
      index: 0,
      title,
      sectionTag: subject || 'Study Notes',
      level: 1,
      bullets: [
        'Add H1 or H2 headings in your Blocks note (or Cornell cues) to automatically split this sheet into revision slides.',
      ],
      callouts: [],
      equations: [],
      codeSnippets: [],
      images: [],
      pageRefs: [],
    });
  }

  // Re-index cleanly and drop any empty heading-only slide only if there are > 1 slides and it has no title
  return slides
    .filter((s) => s.title.trim().length > 0 || hasSlideBodyContent(s))
    .map((s, idx) => ({...s, index: idx}));
}
