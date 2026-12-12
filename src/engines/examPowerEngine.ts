import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import type {
  DocumentTab,
  NotebookCustomTheme,
  NotebookDocState,
  PdfAnnotation,
  StudyNotebook,
  WorkingCopyRecord,
} from '../types/document';
import {
  DEFAULT_NOTEBOOK_THEME,
  hexToRgbTuple,
  isHexDark,
} from '../utils/notebookTheme';
import {
  buildHighlightBattleDeck,
  collectBreakCornellCues,
  type DocumentStudyModeState,
} from './studyModeEngine';
import type {TemplatePageInstance} from './templatesEngine';
import {stampOptionalAttributionFooter} from './studyPackEngine';

/* -------------------------------------------------------------------------- */
/* 1. Night-Before-Exam 1-Click Cheat Sheet                                   */
/* -------------------------------------------------------------------------- */

export interface ExamCheatSheetOptions {
  includeHighlights: boolean;
  includeCornellCues: boolean;
  includeDoubts: boolean;
  includeMissedCards: boolean;
  includeGatekeepers: boolean;
  includeTemplates: boolean;
  columns: 1 | 2;
  compactFont: boolean;
  /** Optional subtle footer ("Made offline with FolioForge"), user-toggleable, default off */
  includeAttribution?: boolean;
}

export const DEFAULT_CHEAT_SHEET_OPTIONS: ExamCheatSheetOptions = {
  includeHighlights: true,
  includeCornellCues: true,
  includeDoubts: true,
  includeMissedCards: true,
  includeGatekeepers: true,
  includeTemplates: true,
  columns: 2,
  compactFont: true,
  includeAttribution: false,
};

export interface ExamCheatSheetItem {
  id: string;
  pageNumber: number;
  heading?: string;
  body: string;
  subtext?: string;
  tag?: string;
}

export interface ExamCheatSheetSection {
  id:
    | 'missed'
    | 'cues'
    | 'highlights'
    | 'templates'
    | 'gatekeepers'
    | 'doubts';
  title: string;
  items: ExamCheatSheetItem[];
}

export interface ExamCheatSheetData {
  docName: string;
  generatedAt: number;
  totalItems: number;
  sections: ExamCheatSheetSection[];
}

export function buildExamCheatSheetData(input: {
  docName: string;
  docKey?: string;
  annotations: PdfAnnotation[];
  studyNotebooks: StudyNotebook[];
  notebookDocState?: NotebookDocState | null;
  studyModeState?: DocumentStudyModeState | null;
  templateInstances?: TemplatePageInstance[];
  options?: Partial<ExamCheatSheetOptions>;
}): ExamCheatSheetData {
  const opts: ExamCheatSheetOptions = {
    ...DEFAULT_CHEAT_SHEET_OPTIONS,
    ...(input.options ?? {}),
  };
  const sections: ExamCheatSheetSection[] = [];
  const study = input.studyModeState ?? null;

  // 1. High-Priority Missed Cards (Highlight Battle + Image Occlusion)
  if (opts.includeMissedCards && study) {
    const missedItems: ExamCheatSheetItem[] = [];
    const deck = buildHighlightBattleDeck(input.annotations, study.reviews);
    for (const card of deck) {
      if ((card.review?.missCount ?? 0) > 0) {
        missedItems.push({
          id: `miss-hb-${card.annotationId}`,
          pageNumber: card.pageNumber,
          heading: `Missed ×${card.review!.missCount}`,
          body: card.originalText,
          subtext:
            card.hiddenWords.length > 0
              ? `Key terms: ${card.hiddenWords.join(', ')}`
              : undefined,
          tag: 'Review First',
        });
      }
    }
    for (const mask of study.occlusionMasks) {
      const rev = study.reviews[mask.id];
      if (rev && rev.missCount > 0) {
        missedItems.push({
          id: `miss-occ-${mask.id}`,
          pageNumber: mask.pageNumber,
          heading: `Diagram Label · Missed ×${rev.missCount}`,
          body: mask.label || 'Occluded diagram label',
          tag: 'Occlusion',
        });
      }
    }
    if (missedItems.length > 0) {
      sections.push({
        id: 'missed',
        title: 'High-Priority Missed Recall',
        items: missedItems,
      });
    }
  }

  // 2. Cornell Cues & Quick Q&A
  if (opts.includeCornellCues) {
    const cues = collectBreakCornellCues(
      input.studyNotebooks,
      input.notebookDocState,
      input.docKey
    );
    if (cues.length > 0) {
      sections.push({
        id: 'cues',
        title: 'Cornell Cues & Key Answers',
        items: cues.map((c) => ({
          id: c.id,
          pageNumber: c.pageNumber,
          heading: c.question,
          body: c.answer || '(Review page for full note)',
        })),
      });
    }
  }

  // 3. Key Highlights & Comments
  if (opts.includeHighlights) {
    const seen = new Set<string>();
    const hlItems: ExamCheatSheetItem[] = [];
    const sorted = [...input.annotations]
      .filter(
        (a) =>
          (a.tool === 'highlight' || a.tool === 'note') &&
          Boolean((a.selectedText || a.comment || a.text)?.trim())
      )
      .sort((a, b) => a.pageNumber - b.pageNumber || a.y - b.y);

    for (const ann of sorted) {
      const body = (ann.selectedText || ann.text || ann.comment || '').trim();
      const dedupKey = `${ann.pageNumber}::${body.toLowerCase()}`;
      if (!body || seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      hlItems.push({
        id: `hl-${ann.id}`,
        pageNumber: ann.pageNumber,
        body,
        subtext:
          ann.comment && ann.selectedText ? `Note: ${ann.comment}` : undefined,
      });
    }
    if (hlItems.length > 0) {
      sections.push({
        id: 'highlights',
        title: 'Key Highlights & Annotations',
        items: hlItems,
      });
    }
  }

  // 4. Attached Template Sheets (Formula Sheets, Feynman, Revision Planners, etc.)
  if (opts.includeTemplates && input.templateInstances?.length) {
    const tplItems: ExamCheatSheetItem[] = [];
    for (const inst of input.templateInstances) {
      const nonEmpty = Object.entries(inst.zoneValues)
        .map(([k, v]) => [k, v.trim()] as const)
        .filter(([, v]) => v.length > 0);
      if (nonEmpty.length === 0) continue;
      tplItems.push({
        id: `tpl-${inst.id}`,
        pageNumber: inst.pageNumber,
        heading: inst.title,
        body: nonEmpty.map(([k, v]) => `${k.toUpperCase()}: ${v}`).join(' · '),
        tag: inst.templateId,
      });
    }
    if (tplItems.length > 0) {
      sections.push({
        id: 'templates',
        title: 'Template & Formula Extracts',
        items: tplItems,
      });
    }
  }

  // 5. Gatekeeper Self-Check Prompts
  if (opts.includeGatekeepers && study && study.gatekeepers.length > 0) {
    sections.push({
      id: 'gatekeepers',
      title: 'Gatekeeper Recall Prompts',
      items: study.gatekeepers.map((g) => ({
        id: `gk-${g.pageNumber}`,
        pageNumber: g.pageNumber,
        heading: g.prompt,
        body: g.answerHint ? `Hint: ${g.answerHint}` : 'Self-test without peeking.',
      })),
    });
  }

  // 6. Open Parked Doubts
  if (opts.includeDoubts && study) {
    const openDoubts = study.doubts.filter((d) => !d.resolved);
    if (openDoubts.length > 0) {
      sections.push({
        id: 'doubts',
        title: 'Open Doubts to Clarify',
        items: openDoubts.map((d) => ({
          id: `dbt-${d.id}`,
          pageNumber: d.pageNumber,
          body: d.text,
          tag: 'Doubt',
        })),
      });
    }
  }

  const totalItems = sections.reduce((sum, s) => sum + s.items.length, 0);
  return {
    docName: input.docName,
    generatedAt: Date.now(),
    totalItems,
    sections,
  };
}

function toPdfRgb(hex: string) {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgb(r / 255, g / 255, b / 255);
}

function safePdf(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, ' - ')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ');
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const clean = safePdf(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(trial, size) <= maxWidth || !cur) {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export async function exportExamCheatSheetPdf(
  data: ExamCheatSheetData,
  theme: NotebookCustomTheme = DEFAULT_NOTEBOOK_THEME,
  options: Partial<ExamCheatSheetOptions> = {}
): Promise<Uint8Array> {
  const opts: ExamCheatSheetOptions = {
    ...DEFAULT_CHEAT_SHEET_OPTIONS,
    ...options,
  };
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const paperRgb = toPdfRgb(theme.paperColor);
  const inkRgb = toPdfRgb(theme.inkColor);
  const accentRgb = toPdfRgb(theme.marginColor);
  const lineRgb = toPdfRgb(theme.lineColor);
  const mutedRgb = isHexDark(theme.paperColor)
    ? rgb(0.68, 0.72, 0.78)
    : rgb(0.38, 0.43, 0.5);

  const marginX = 28;
  const topY = 790;
  const bottomY = 32;
  const colGap = 16;
  const numCols = opts.columns;
  const bodySize = opts.compactFont ? 8.2 : 9.4;
  const headingSize = opts.compactFont ? 9.5 : 10.5;
  const lineStep = opts.compactFont ? 10.6 : 12.6;

  let pageNumber = 0;
  let currentPage: PDFPage;
  let colIndex = 0;
  let cursorY = topY;

  const pageWidth = PageSizes.A4[0];
  const colWidth =
    numCols === 2
      ? (pageWidth - marginX * 2 - colGap) / 2
      : pageWidth - marginX * 2;

  const addSheetPage = () => {
    pageNumber++;
    currentPage = pdfDoc.addPage(PageSizes.A4);
    const {width, height} = currentPage.getSize();
    currentPage.drawRectangle({x: 0, y: 0, width, height, color: paperRgb});

    // Header bar
    currentPage.drawText(
      safePdf(`Night-Before-Exam Cheat Sheet — ${data.docName}`),
      {
        x: marginX,
        y: height - 26,
        size: 10.5,
        font: fontBold,
        color: inkRgb,
      }
    );
    currentPage.drawText(
      safePdf(`${data.totalItems} items | Sheet ${pageNumber}`),
      {
        x: width - marginX - 95,
        y: height - 26,
        size: 8.5,
        font: fontRegular,
        color: mutedRgb,
      }
    );
    currentPage.drawLine({
      start: {x: marginX, y: height - 34},
      end: {x: width - marginX, y: height - 34},
      thickness: 0.9,
      color: accentRgb,
    });

    // Subtle column divider on 2-column mode
    if (numCols === 2) {
      const midX = marginX + colWidth + colGap / 2;
      currentPage.drawLine({
        start: {x: midX, y: bottomY},
        end: {x: midX, y: height - 42},
        thickness: 0.45,
        color: lineRgb,
        opacity: 0.55,
      });
    }

    colIndex = 0;
    cursorY = height - 52;
  };

  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt >= bottomY) return;
    if (numCols === 2 && colIndex === 0) {
      colIndex = 1;
      cursorY = PageSizes.A4[1] - 52;
    } else {
      addSheetPage();
    }
  };

  addSheetPage();

  if (data.sections.length === 0) {
    currentPage!.drawText(
      'No highlights, cues, doubts, or templates recorded for this document yet.',
      {
        x: marginX,
        y: cursorY,
        size: 10,
        font: fontRegular,
        color: mutedRgb,
      }
    );
    const rawEmpty = await pdfDoc.save();
    return opts.includeAttribution
      ? stampOptionalAttributionFooter(rawEmpty)
      : rawEmpty;
  }

  for (const section of data.sections) {
    ensureSpace(26);
    const colX = marginX + colIndex * (colWidth + colGap);
    currentPage!.drawText(safePdf(section.title.toUpperCase()), {
      x: colX,
      y: cursorY,
      size: headingSize,
      font: fontBold,
      color: accentRgb,
    });
    cursorY -= 4;
    currentPage!.drawLine({
      start: {x: colX, y: cursorY},
      end: {x: colX + colWidth, y: cursorY},
      thickness: 0.55,
      color: lineRgb,
    });
    cursorY -= lineStep + 1;

    for (const item of section.items) {
      const headLines = item.heading
        ? wrapText(
            `${item.heading} [p.${item.pageNumber}]`,
            fontBold,
            bodySize,
            colWidth - 4
          )
        : [];
      const bodyPrefix = item.heading ? '' : `[p.${item.pageNumber}] `;
      const bodyLines = wrapText(
        `${bodyPrefix}${item.body}`,
        fontRegular,
        bodySize,
        colWidth - 4
      );
      const subLines = item.subtext
        ? wrapText(item.subtext, fontRegular, bodySize - 0.6, colWidth - 8)
        : [];
      const totalH =
        (headLines.length + bodyLines.length + subLines.length) * lineStep + 5;
      ensureSpace(Math.min(totalH, 160));
      const x = marginX + colIndex * (colWidth + colGap);

      for (const hl of headLines) {
        if (cursorY < bottomY) ensureSpace(lineStep * 2);
        const cx = marginX + colIndex * (colWidth + colGap);
        currentPage!.drawText(hl, {
          x: cx,
          y: cursorY,
          size: bodySize,
          font: fontBold,
          color: inkRgb,
        });
        cursorY -= lineStep;
      }

      for (const bl of bodyLines) {
        if (cursorY < bottomY) ensureSpace(lineStep * 2);
        const cx = marginX + colIndex * (colWidth + colGap);
        currentPage!.drawText(bl, {
          x: cx + (item.heading ? 4 : 0),
          y: cursorY,
          size: bodySize,
          font: fontRegular,
          color: inkRgb,
        });
        cursorY -= lineStep;
      }

      for (const sl of subLines) {
        if (cursorY < bottomY) ensureSpace(lineStep * 2);
        const cx = marginX + colIndex * (colWidth + colGap);
        currentPage!.drawText(sl, {
          x: cx + 6,
          y: cursorY,
          size: bodySize - 0.6,
          font: fontRegular,
          color: mutedRgb,
        });
        cursorY -= lineStep - 0.8;
      }

      void x;
      cursorY -= 4;
    }

    cursorY -= 6;
  }

  const rawBytes = await pdfDoc.save();
  return opts.includeAttribution
    ? stampOptionalAttributionFooter(rawBytes)
    : rawBytes;
}

/* -------------------------------------------------------------------------- */
/* 2. Global Offline Search Across IndexedDB & Open Documents                 */
/* -------------------------------------------------------------------------- */

export type GlobalSearchSourceType =
  | 'highlight'
  | 'comment'
  | 'text-edit'
  | 'note'
  | 'doubt'
  | 'gatekeeper'
  | 'template'
  | 'snip';

export interface GlobalSearchResult {
  id: string;
  fileName: string;
  docKey?: string;
  contentHash?: string;
  tabId?: string;
  pageNumber: number;
  sourceType: GlobalSearchSourceType;
  matchTitle: string;
  snippet: string;
  isOpenTab: boolean;
}

function makeSnippet(text: string, queryLower: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(queryLower);
  if (idx === -1) return clean.slice(0, 120);
  const start = Math.max(0, idx - 36);
  const end = Math.min(clean.length, idx + queryLower.length + 72);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

export function searchAcrossOfflineWorkspace(
  query: string,
  sources: {
    openTabs: DocumentTab[];
    workingCopies: WorkingCopyRecord[];
    studyNotebooks: StudyNotebook[];
    templateInstances: TemplatePageInstance[];
    activeDocSnips?: ScannedSnipRecord[];
  }
): GlobalSearchResult[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const results: GlobalSearchResult[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: GlobalSearchResult) => {
    const key = `${item.fileName}::${item.pageNumber}::${item.sourceType}::${item.snippet.slice(0, 60)}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  const openHashToTab = new Map<string, DocumentTab>();
  for (const t of sources.openTabs) {
    if (t.contentHash) openHashToTab.set(t.contentHash, t);

    // Search open tab annotations
    for (const ann of t.annotations) {
      const textBlob = [ann.selectedText, ann.comment, ann.text]
        .filter(Boolean)
        .join(' — ');
      if (textBlob.toLowerCase().includes(q)) {
        pushUnique({
          id: `tab-${t.id}-${ann.id}`,
          fileName: t.name,
          contentHash: t.contentHash,
          tabId: t.id,
          pageNumber: ann.pageNumber,
          sourceType:
            ann.tool === 'textEdit' || ann.tool === 'text'
              ? 'text-edit'
              : ann.comment
                ? 'comment'
                : 'highlight',
          matchTitle:
            ann.tool === 'highlight'
              ? 'Highlight'
              : ann.tool === 'textEdit'
                ? 'Edited Text'
                : 'Annotation',
          snippet: makeSnippet(textBlob, q),
          isOpenTab: true,
        });
      }
    }
  }

  // Search all saved IndexedDB Working Copies
  for (const copy of sources.workingCopies) {
    const matchingTab = openHashToTab.get(copy.contentHash);
    const isOpen = Boolean(matchingTab);
    const tabId = matchingTab?.id;

    for (const ann of copy.annotations ?? []) {
      const textBlob = [ann.selectedText, ann.comment, ann.text]
        .filter(Boolean)
        .join(' — ');
      if (textBlob.toLowerCase().includes(q)) {
        pushUnique({
          id: `wc-${copy.id}-${ann.id}`,
          fileName: copy.fileName,
          contentHash: copy.contentHash,
          tabId,
          pageNumber: ann.pageNumber,
          sourceType:
            ann.tool === 'textEdit' || ann.tool === 'text'
              ? 'text-edit'
              : ann.comment
                ? 'comment'
                : 'highlight',
          matchTitle: `${copy.name} · ${ann.tool}`,
          snippet: makeSnippet(textBlob, q),
          isOpenTab: isOpen,
        });
      }
    }

    // Notebook sticky notes, margin notes & Cornell notes in copy
    const nb = copy.notebookDocState;
    if (nb) {
      for (const st of nb.stickyNotes ?? []) {
        if (st.text.toLowerCase().includes(q)) {
          pushUnique({
            id: `wc-st-${copy.id}-${st.id}`,
            fileName: copy.fileName,
            contentHash: copy.contentHash,
            tabId,
            pageNumber: st.pageNumber,
            sourceType: 'note',
            matchTitle: 'Sticky Note',
            snippet: makeSnippet(st.text, q),
            isOpenTab: isOpen,
          });
        }
      }
      for (const [pageStr, cueText] of Object.entries(nb.cornellCues ?? {})) {
        if (cueText.toLowerCase().includes(q)) {
          pushUnique({
            id: `wc-cue-${copy.id}-${pageStr}`,
            fileName: copy.fileName,
            contentHash: copy.contentHash,
            tabId,
            pageNumber: Number(pageStr) || 1,
            sourceType: 'note',
            matchTitle: 'Cornell Cue',
            snippet: makeSnippet(cueText, q),
            isOpenTab: isOpen,
          });
        }
      }
    }

    // Study Mode doubts, gatekeepers & snips saved inside WorkingCopy studyProgress.extra
    const extraStudy = copy.studyProgress?.extra?.studyMode as
      | Partial<DocumentStudyModeState>
      | undefined;
    if (extraStudy) {
      for (const d of extraStudy.doubts ?? []) {
        if (d.text.toLowerCase().includes(q)) {
          pushUnique({
            id: `wc-dbt-${copy.id}-${d.id}`,
            fileName: copy.fileName,
            contentHash: copy.contentHash,
            tabId,
            pageNumber: d.pageNumber,
            sourceType: 'doubt',
            matchTitle: d.resolved ? 'Resolved Doubt' : 'Parked Doubt',
            snippet: makeSnippet(d.text, q),
            isOpenTab: isOpen,
          });
        }
      }
      for (const gk of extraStudy.gatekeepers ?? []) {
        const blob = [gk.prompt, gk.answerHint].filter(Boolean).join(' — ');
        if (blob.toLowerCase().includes(q)) {
          pushUnique({
            id: `wc-gk-${copy.id}-${gk.pageNumber}`,
            fileName: copy.fileName,
            contentHash: copy.contentHash,
            tabId,
            pageNumber: gk.pageNumber,
            sourceType: 'gatekeeper',
            matchTitle: 'Gatekeeper Checkpoint',
            snippet: makeSnippet(blob, q),
            isOpenTab: isOpen,
          });
        }
      }
    }

    const extraSnips = copy.studyProgress?.extra?.snips as
      | ScannedSnipRecord[]
      | undefined;
    for (const snip of extraSnips ?? []) {
      const pinBlob = [
        snip.title,
        ...snip.pins.map((p) => `${p.label} ${p.note ?? ''}`),
      ].join(' · ');
      if (pinBlob.toLowerCase().includes(q)) {
        pushUnique({
          id: `wc-snip-${copy.id}-${snip.id}`,
          fileName: copy.fileName,
          contentHash: copy.contentHash,
          tabId,
          pageNumber: snip.pageNumber,
          sourceType: 'snip',
          matchTitle: `Snip · ${snip.title}`,
          snippet: makeSnippet(pinBlob, q),
          isOpenTab: isOpen,
        });
      }
    }
  }

  // Search all Study Notebooks in IndexedDB
  for (const nb of sources.studyNotebooks) {
    const fileName = nb.docName || nb.title;
    for (const entry of nb.entries) {
      const blob = [entry.cue, entry.note, entry.sourceQuote]
        .filter(Boolean)
        .join(' — ');
      if (blob.toLowerCase().includes(q)) {
        pushUnique({
          id: `nb-${nb.id}-${entry.id}`,
          fileName,
          docKey: nb.docKey,
          pageNumber: entry.pageNumber ?? 1,
          sourceType: 'note',
          matchTitle: `Study Note · ${nb.title}`,
          snippet: makeSnippet(blob, q),
          isOpenTab: sources.openTabs.some((t) => t.name === nb.docName),
        });
      }
    }
    if (nb.summary.toLowerCase().includes(q)) {
      pushUnique({
        id: `nb-sum-${nb.id}`,
        fileName,
        docKey: nb.docKey,
        pageNumber: 1,
        sourceType: 'note',
        matchTitle: `Summary · ${nb.title}`,
        snippet: makeSnippet(nb.summary, q),
        isOpenTab: sources.openTabs.some((t) => t.name === nb.docName),
      });
    }
  }

  // Search all attached Template Instances
  for (const tpl of sources.templateInstances) {
    const blob = [tpl.title, ...Object.values(tpl.zoneValues)].join(' — ');
    if (blob.toLowerCase().includes(q)) {
      const fileName = tpl.docKey.split('::')[0] || 'Template';
      pushUnique({
        id: `tpl-${tpl.id}`,
        fileName,
        docKey: tpl.docKey,
        pageNumber: tpl.pageNumber,
        sourceType: 'template',
        matchTitle: `Template · ${tpl.title}`,
        snippet: makeSnippet(blob, q),
        isOpenTab: sources.openTabs.some((t) => t.name === fileName),
      });
    }
  }

  // Active document snips (in case not yet persisted to working copy)
  for (const snip of sources.activeDocSnips ?? []) {
    const pinBlob = [
      snip.title,
      ...snip.pins.map((p) => `${p.label} ${p.note ?? ''}`),
    ].join(' · ');
    if (pinBlob.toLowerCase().includes(q)) {
      const fileName = snip.docKey.split('::')[0] || 'Active PDF';
      pushUnique({
        id: `snip-${snip.id}`,
        fileName,
        docKey: snip.docKey,
        pageNumber: snip.pageNumber,
        sourceType: 'snip',
        matchTitle: `Snip · ${snip.title}`,
        snippet: makeSnippet(pinBlob, q),
        isOpenTab: true,
      });
    }
  }

  // Sort open tabs first, then by file name & page number
  results.sort((a, b) => {
    if (a.isOpenTab !== b.isOpenTab) return a.isOpenTab ? -1 : 1;
    if (a.fileName !== b.fileName) return a.fileName.localeCompare(b.fileName);
    return a.pageNumber - b.pageNumber;
  });

  return results.slice(0, 120);
}

/* -------------------------------------------------------------------------- */
/* 3. Scanned-Page Region Snipping & Manual Label Pins                        */
/* -------------------------------------------------------------------------- */

export interface SnipLabelPin {
  id: string;
  /** Normalized 0..1 coordinates inside the snipped image */
  x: number;
  y: number;
  label: string;
  note?: string;
  color: string;
}

export interface ScannedSnipRecord {
  id: string;
  docKey: string;
  pageNumber: number;
  title: string;
  dataUrl: string;
  width: number;
  height: number;
  sourceRect: {x: number; y: number; w: number; h: number};
  pins: SnipLabelPin[];
  createdAt: number;
}

export const SNIP_PIN_COLORS = [
  '#D93025',
  '#2563EB',
  '#0F766E',
  '#7C3AED',
  '#D97706',
];

const SNIPS_STORAGE_PREFIX = 'folioforge_scanned_snips_v1::';

function getStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined') {
      return (globalThis as {localStorage?: Storage}).localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function loadDocumentSnips(docKey: string): ScannedSnipRecord[] {
  if (!docKey) return [];
  try {
    const raw = getStorage()?.getItem(`${SNIPS_STORAGE_PREFIX}${docKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScannedSnipRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveDocumentSnips(
  docKey: string,
  snips: ScannedSnipRecord[]
): void {
  if (!docKey) return;
  try {
    getStorage()?.setItem(
      `${SNIPS_STORAGE_PREFIX}${docKey}`,
      JSON.stringify(snips.slice(0, 40))
    );
  } catch {
    // Ignore quota errors
  }
}

/**
 * Crops a normalized rectangle directly from a rendered PDF page HTMLCanvasElement
 * into a crisp PNG data URL (100% client-side, works on scanned/image-only pages).
 */
export function cropCanvasRegionToDataUrl(
  sourceCanvas: HTMLCanvasElement,
  normRect: {x: number; y: number; w: number; h: number}
): {dataUrl: string; width: number; height: number} | null {
  if (
    typeof document === 'undefined' ||
    sourceCanvas.width <= 0 ||
    sourceCanvas.height <= 0
  ) {
    return null;
  }
  const sx = Math.max(0, Math.floor(normRect.x * sourceCanvas.width));
  const sy = Math.max(0, Math.floor(normRect.y * sourceCanvas.height));
  const sw = Math.max(
    12,
    Math.min(sourceCanvas.width - sx, Math.ceil(normRect.w * sourceCanvas.width))
  );
  const sh = Math.max(
    12,
    Math.min(sourceCanvas.height - sy, Math.ceil(normRect.h * sourceCanvas.height))
  );

  // Cap output max dimension to 1200px so localStorage/IndexedDB stays lean
  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const outW = Math.max(12, Math.round(sw * scale));
  const outH = Math.max(12, Math.round(sh * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: outW,
    height: outH,
  };
}

export function addLabelPinToSnip(
  snip: ScannedSnipRecord,
  pin: Omit<SnipLabelPin, 'id'>
): ScannedSnipRecord {
  const newPin: SnipLabelPin = {
    ...pin,
    id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    x: Math.max(0, Math.min(1, pin.x)),
    y: Math.max(0, Math.min(1, pin.y)),
  };
  return {
    ...snip,
    pins: [...snip.pins, newPin],
  };
}

export function updateLabelPinOnSnip(
  snip: ScannedSnipRecord,
  pinId: string,
  patch: Partial<Omit<SnipLabelPin, 'id'>>
): ScannedSnipRecord {
  return {
    ...snip,
    pins: snip.pins.map((p) => (p.id === pinId ? {...p, ...patch} : p)),
  };
}

export function deleteLabelPinFromSnip(
  snip: ScannedSnipRecord,
  pinId: string
): ScannedSnipRecord {
  return {
    ...snip,
    pins: snip.pins.filter((p) => p.id !== pinId),
  };
}
