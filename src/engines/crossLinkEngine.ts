/**
 * Cross-Links & Backlinks Engine (Run 6B — ₹0, 100% local & offline).
 *
 * Parses and indexes wiki-style study links inside notes and PDF annotations:
 *   - `[[p.21]]`                 -> Current PDF page 21
 *   - `[[Physics Ch3#p.14]]`     -> Named PDF tab/file + page 14
 *   - `[[Thermodynamics Notes]]` -> Matching StudyNotebook by title
 *
 * Computes live Backlinks for any StudyNotebook ("Linked from X notes & Y PDFs").
 */
import type {PdfAnnotation, StudyNotebook} from '../types/document';

export type CrossLinkKind = 'page' | 'pdf-page' | 'note';

export interface ParsedCrossLink {
  kind: CrossLinkKind;
  raw: string;
  pageNumber?: number;
  pdfName?: string;
  noteTitle?: string;
}

export interface BacklinkItem {
  id: string;
  sourceKind: 'note' | 'pdf';
  sourceId: string;
  sourceTitle: string;
  pageNumber?: number;
  snippet: string;
}

export interface BacklinksSummary {
  noteBacklinks: BacklinkItem[];
  pdfBacklinks: BacklinkItem[];
  noteCount: number;
  pdfCount: number;
  totalCount: number;
  summaryLabel: string;
}

const WIKI_LINK_RE = /\[\[([^\[\]]+)\]\]/g;
const PAGE_ONLY_RE = /^p\.?\s*(\d+)$/i;
const PDF_PAGE_RE = /^(.+?)#p\.?\s*(\d+)$/i;

export function normalizeLinkTitle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/\s+/g, ' ');
}

/**
 * Classifies a single `[[...]]` inner payload into a page link, PDF#page link, or Note link.
 */
export function classifyWikiLinkPayload(inner: string, raw?: string): ParsedCrossLink | null {
  const trimmed = inner.trim();
  if (!trimmed) return null;
  const full = raw ?? `[[${trimmed}]]`;

  const pageOnly = trimmed.match(PAGE_ONLY_RE);
  if (pageOnly) {
    const pNum = Math.max(1, parseInt(pageOnly[1], 10) || 1);
    return {kind: 'page', pageNumber: pNum, raw: full};
  }

  const pdfPage = trimmed.match(PDF_PAGE_RE);
  if (pdfPage) {
    const pdfName = pdfPage[1].trim();
    const pNum = Math.max(1, parseInt(pdfPage[2], 10) || 1);
    if (pdfName) {
      return {kind: 'pdf-page', pdfName, pageNumber: pNum, raw: full};
    }
  }

  return {kind: 'note', noteTitle: trimmed, raw: full};
}

/**
 * Extracts all `[[...]]` links from an arbitrary string.
 */
export function extractCrossLinksFromText(text: string): ParsedCrossLink[] {
  if (!text || !text.includes('[[')) return [];
  const results: ParsedCrossLink[] = [];
  WIKI_LINK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WIKI_LINK_RE.exec(text)) !== null) {
    const parsed = classifyWikiLinkPayload(m[1], m[0]);
    if (parsed) results.push(parsed);
  }
  return results;
}

/**
 * Collects all searchable text snippets inside a StudyNotebook (entries, blocks, summary, canvas).
 */
export function collectNotebookTextSegments(
  nb: StudyNotebook
): Array<{text: string; pageNumber?: number}> {
  const segments: Array<{text: string; pageNumber?: number}> = [];

  if (nb.summary?.trim()) {
    segments.push({text: nb.summary});
  }

  for (const entry of nb.entries ?? []) {
    const combined = [entry.cue, entry.note, entry.sourceQuote]
      .filter((s) => Boolean(s && s.trim()))
      .join(' — ');
    if (combined) {
      segments.push({text: combined, pageNumber: entry.pageNumber});
    }
  }

  for (const block of nb.blocks ?? []) {
    const parts = [
      block.toggleTitle,
      block.calloutTitle,
      block.text,
      ...(block.columns ?? []),
      ...(block.checklistItems ?? []).map((it) => it.text),
    ].filter((s) => Boolean(s && s.trim()));
    if (parts.length > 0) {
      segments.push({
        text: parts.join(' — '),
        pageNumber: block.pageNumber,
      });
    }
  }

  if (nb.canvasState?.items) {
    for (const item of nb.canvasState.items) {
      const parts = [item.title, item.text].filter((s) => Boolean(s && s.trim()));
      if (parts.length > 0) {
        segments.push({text: parts.join(' — '), pageNumber: item.pageNumber});
      }
    }
  }

  return segments;
}

/**
 * Extracts every outgoing `[[...]]` cross-link in a notebook.
 */
export function extractAllLinksFromNotebook(nb: StudyNotebook): ParsedCrossLink[] {
  const out: ParsedCrossLink[] = [];
  for (const seg of collectNotebookTextSegments(nb)) {
    out.push(...extractCrossLinksFromText(seg.text));
  }
  return out;
}

/**
 * Resolves a `[[Note Title]]` target to the best matching StudyNotebook.
 */
export function findNotebookByTitle(
  notebooks: StudyNotebook[],
  noteTitle: string
): StudyNotebook | null {
  const target = normalizeLinkTitle(noteTitle);
  if (!target) return null;
  const exact = notebooks.find((nb) => normalizeLinkTitle(nb.title) === target);
  if (exact) return exact;
  return (
    notebooks.find((nb) => normalizeLinkTitle(nb.title).includes(target)) ?? null
  );
}

/**
 * Formats the human-friendly Backlinks footer summary:
 * e.g. "Linked from 3 notes & 2 PDFs", "Linked from 1 note", "Linked from 2 PDFs".
 */
export function formatBacklinksSummary(noteCount: number, pdfCount: number): string {
  if (noteCount === 0 && pdfCount === 0) return 'No backlinks yet';
  const notePart =
    noteCount > 0 ? `${noteCount} note${noteCount === 1 ? '' : 's'}` : '';
  const pdfPart =
    pdfCount > 0 ? `${pdfCount} PDF${pdfCount === 1 ? '' : 's'}` : '';
  if (notePart && pdfPart) {
    return `Linked from ${notePart} & ${pdfPart}`;
  }
  return `Linked from ${notePart || pdfPart}`;
}

export interface PdfBacklinkSource {
  docKey: string;
  docName: string;
  annotations: PdfAnnotation[];
}

/**
 * Computes live Backlinks for `targetNotebook`:
 *   1. Other StudyNotebooks referencing `[[Target Title]]`
 *   2. PDF documents that either:
 *      - have annotations/comments/sticky notes referencing `[[Target Title]]`, OR
 *      - are cited by `targetNotebook` (via `[[PDF Name#p.N]]` or `docKey` + `[[p.N]]` citations)
 */
export function findBacklinksForNotebook(
  targetNotebook: StudyNotebook,
  allNotebooks: StudyNotebook[],
  pdfSources: PdfBacklinkSource[] = []
): BacklinksSummary {
  const targetNorm = normalizeLinkTitle(targetNotebook.title);
  const noteBacklinks: BacklinkItem[] = [];
  const pdfBacklinks: BacklinkItem[] = [];

  // 1. Scan other notebooks for [[Target Title]] links
  if (targetNorm) {
    for (const other of allNotebooks) {
      if (other.id === targetNotebook.id) continue;
      const segments = collectNotebookTextSegments(other);
      let matchedSnippet = '';
      let matchedPage: number | undefined;

      for (const seg of segments) {
        const links = extractCrossLinksFromText(seg.text);
        const hit = links.find(
          (l) => l.kind === 'note' && normalizeLinkTitle(l.noteTitle ?? '') === targetNorm
        );
        if (hit) {
          matchedSnippet = seg.text.replace(/\s+/g, ' ').trim().slice(0, 96);
          matchedPage = seg.pageNumber;
          break;
        }
      }

      if (matchedSnippet) {
        noteBacklinks.push({
          id: `bl-note-${other.id}`,
          sourceKind: 'note',
          sourceId: other.id,
          sourceTitle: other.title || 'Untitled Notes',
          pageNumber: matchedPage,
          snippet: matchedSnippet,
        });
      }
    }
  }

  // 2. Collect PDF links: explicit [[Target Title]] inside PDF annotations + cited PDFs
  const seenPdfKeys = new Set<string>();

  for (const pdf of pdfSources) {
    const pdfNorm = normalizeLinkTitle(pdf.docName);
    let hitPage: number | undefined;
    let hitSnippet = '';

    // 2a. Explicit [[Target Title]] inside PDF sticky notes / comments / text annotations
    if (targetNorm) {
      for (const ann of pdf.annotations) {
        const body = [ann.comment, ann.text, ann.title].filter(Boolean).join(' ');
        if (!body.includes('[[')) continue;
        const links = extractCrossLinksFromText(body);
        const match = links.find(
          (l) => l.kind === 'note' && normalizeLinkTitle(l.noteTitle ?? '') === targetNorm
        );
        if (match) {
          hitPage = ann.pageNumber;
          hitSnippet = body.replace(/\s+/g, ' ').trim().slice(0, 96);
          break;
        }
      }
    }

    // 2b. Bidirectional citation: this notebook cites pages of this PDF via [[PDF#p.N]] or docKey + [[p.N]]
    if (!hitSnippet) {
      const targetLinks = extractAllLinksFromNotebook(targetNotebook);
      const explicitPdfLink = targetLinks.find(
        (l) =>
          l.kind === 'pdf-page' &&
          l.pdfName &&
          (normalizeLinkTitle(l.pdfName) === pdfNorm ||
            pdfNorm.includes(normalizeLinkTitle(l.pdfName)))
      );
      if (explicitPdfLink) {
        hitPage = explicitPdfLink.pageNumber ?? 1;
        hitSnippet = `Cited via ${explicitPdfLink.raw}`;
      } else if (
        targetNotebook.docKey &&
        pdf.docKey === targetNotebook.docKey
      ) {
        const pageLinks = targetLinks.filter((l) => l.kind === 'page');
        const entryWithPage = (targetNotebook.entries ?? []).find(
          (e) => typeof e.pageNumber === 'number' && (e.cue.trim() || e.note.trim())
        );
        const blockWithPage = (targetNotebook.blocks ?? []).find(
          (b) => b.type === 'page-link' && typeof b.pageNumber === 'number'
        );
        const p =
          pageLinks[0]?.pageNumber ??
          blockWithPage?.pageNumber ??
          entryWithPage?.pageNumber;
        if (p) {
          hitPage = p;
          const totalRefs =
            pageLinks.length +
            (targetNotebook.blocks ?? []).filter((b) => b.type === 'page-link').length;
          hitSnippet =
            totalRefs > 0
              ? `${totalRefs} page citation${totalRefs === 1 ? '' : 's'} (starts p.${p})`
              : `Linked study sheet (p.${p})`;
        }
      }
    }

    if (hitSnippet && !seenPdfKeys.has(pdf.docKey || pdfNorm)) {
      seenPdfKeys.add(pdf.docKey || pdfNorm);
      pdfBacklinks.push({
        id: `bl-pdf-${pdf.docKey || pdfNorm}`,
        sourceKind: 'pdf',
        sourceId: pdf.docKey || pdf.docName,
        sourceTitle: pdf.docName,
        pageNumber: hitPage ?? 1,
        snippet: hitSnippet,
      });
    }
  }

  // Also include any external [[PDF Name#p.N]] references in this notebook that aren't currently open
  for (const link of extractAllLinksFromNotebook(targetNotebook)) {
    if (link.kind !== 'pdf-page' || !link.pdfName) continue;
    const norm = normalizeLinkTitle(link.pdfName);
    const alreadyListed = pdfBacklinks.some(
      (b) => normalizeLinkTitle(b.sourceTitle) === norm
    );
    if (!alreadyListed) {
      pdfBacklinks.push({
        id: `bl-pdf-ref-${norm}`,
        sourceKind: 'pdf',
        sourceId: link.pdfName,
        sourceTitle: link.pdfName,
        pageNumber: link.pageNumber ?? 1,
        snippet: `Referenced via ${link.raw}`,
      });
    }
  }

  const noteCount = noteBacklinks.length;
  const pdfCount = pdfBacklinks.length;
  return {
    noteBacklinks,
    pdfBacklinks,
    noteCount,
    pdfCount,
    totalCount: noteCount + pdfCount,
    summaryLabel: formatBacklinksSummary(noteCount, pdfCount),
  };
}
