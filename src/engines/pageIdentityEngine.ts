import type {
  NotebookBookmark,
  NotebookDocState,
  OriginalPageReflowShift,
  PdfAnnotation,
  StylusStroke,
} from '../types/document';
import type {TemplatePageInstance} from './templatesEngine';

export interface PageBoundDocumentState {
  pageIds: string[];
  annotations: PdfAnnotation[];
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>;
  stylusStrokes: StylusStroke[];
  bookmarks: number[];
  bookmarkItems?: NotebookBookmark[];
  templateInstances: TemplatePageInstance[];
  notebookDocState?: NotebookDocState;
}

export interface OrphanEditItem {
  id: string;
  kind: 'annotation' | 'shift';
  pageNumber: number;
  pageId?: string;
  sourceId?: string;
  label: string;
  reason: string;
}

let pageIdCounter = 0;

export function createPageId(): string {
  pageIdCounter += 1;
  return `pg-${Date.now().toString(36)}-${pageIdCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/**
 * Ensures the document has an ordered array of unique stable pageIds matching numPages.
 */
export function ensureDocumentPageIds(
  existing: string[] | undefined,
  numPages: number
): string[] {
  const safeCount = Math.max(0, numPages);
  const out: string[] = [];
  const seen = new Set<string>();
  if (Array.isArray(existing)) {
    for (const id of existing) {
      if (out.length >= safeCount) break;
      if (typeof id === 'string' && id.trim().length > 0 && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  while (out.length < safeCount) {
    let next = createPageId();
    while (seen.has(next)) next = createPageId();
    seen.add(next);
    out.push(next);
  }
  return out;
}

/**
 * Stamps missing pageIds onto annotations and shifts using their current 1-based pageNumber.
 */
export function stampMissingPageIds(
  pageIds: string[],
  annotations: PdfAnnotation[],
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>
): {
  annotations: PdfAnnotation[];
  pageReflowShifts: Record<number, OriginalPageReflowShift[]>;
} {
  const nextAnns = annotations.map((a) => {
    if (a.pageId) return a;
    const pid = pageIds[a.pageNumber - 1];
    return pid ? {...a, pageId: pid} : a;
  });

  const nextShifts: Record<number, OriginalPageReflowShift[]> = {};
  if (pageReflowShifts) {
    for (const [k, list] of Object.entries(pageReflowShifts)) {
      const pNum = Number(k);
      if (!Number.isFinite(pNum) || !Array.isArray(list) || list.length === 0) {
        continue;
      }
      const pid = pageIds[pNum - 1];
      nextShifts[pNum] = list.map((s) =>
        s.pageId ? s : pid ? {...s, pageId: pid} : s
      );
    }
  }
  return {annotations: nextAnns, pageReflowShifts: nextShifts};
}

function remapNotebookDocState(
  nb: NotebookDocState | undefined,
  oldPageToNewPage: Map<number, number>
): NotebookDocState | undefined {
  if (!nb) return undefined;

  const remapRecordByPrefix = <T,>(
    rec: Record<string, T> | undefined
  ): Record<string, T> | undefined => {
    if (!rec) return undefined;
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(rec)) {
      const m = /^(\d+)(::.*)$/.exec(k);
      if (m) {
        const oldP = Number(m[1]);
        const newP = oldPageToNewPage.get(oldP);
        if (newP !== undefined) {
          out[`${newP}${m[2]}`] = v;
        }
      } else if (/^\d+$/.test(k)) {
        const newP = oldPageToNewPage.get(Number(k));
        if (newP !== undefined) out[String(newP)] = v;
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  const remapNumericRecord = <T,>(
    rec: Record<number, T> | undefined
  ): Record<number, T> | undefined => {
    if (!rec) return undefined;
    const out: Record<number, T> = {};
    for (const [k, v] of Object.entries(rec)) {
      const newP = oldPageToNewPage.get(Number(k));
      if (newP !== undefined) out[newP] = v;
    }
    return out;
  };

  return {
    ...nb,
    marginNotes: remapRecordByPrefix(nb.marginNotes) ?? {},
    cornellCues: remapRecordByPrefix(nb.cornellCues) ?? {},
    cornellSummaries: remapNumericRecord(nb.cornellSummaries) ?? {},
    imageLayouts: remapRecordByPrefix(nb.imageLayouts) ?? {},
    notebookTextEdits: remapRecordByPrefix(nb.notebookTextEdits),
    notebookTables: remapRecordByPrefix(nb.notebookTables),
    notebookPageTables: remapNumericRecord(nb.notebookPageTables),
    notebookPageCharts: remapNumericRecord(nb.notebookPageCharts),
    notebookPageImages: remapNumericRecord(nb.notebookPageImages),
    notebookPageDiagrams: remapNumericRecord(nb.notebookPageDiagrams),
    notebookPageBlocks: remapNumericRecord(nb.notebookPageBlocks),
    stickyNotes: nb.stickyNotes
      .map((s) => {
        const newP = oldPageToNewPage.get(s.pageNumber);
        return newP !== undefined ? {...s, pageNumber: newP} : null;
      })
      .filter((s): s is NonNullable<typeof s> => s !== null),
    inkStrokes: nb.inkStrokes
      .map((s) => {
        const newP = oldPageToNewPage.get(s.pageNumber);
        return newP !== undefined ? {...s, pageNumber: newP} : null;
      })
      .filter((s): s is NonNullable<typeof s> => s !== null),
  };
}

/**
 * Re-indexes all per-page records strictly from the updated pageIds array.
 * Any record whose pageId is no longer in nextPageIds is DROPPED cleanly.
 */
function reindexDocumentStateFromPageIds(
  state: PageBoundDocumentState,
  oldPageIds: string[],
  nextPageIds: string[]
): {
  pageIds: string[];
  annotations: PdfAnnotation[];
  pageReflowShifts: Record<number, OriginalPageReflowShift[]>;
  stylusStrokes: StylusStroke[];
  bookmarks: number[];
  bookmarkItems?: NotebookBookmark[];
  templateInstances: TemplatePageInstance[];
  notebookDocState?: NotebookDocState;
} {
  const nextPageIndexById = new Map<string, number>();
  nextPageIds.forEach((pid, idx) => nextPageIndexById.set(pid, idx + 1));

  const oldPageToNewPage = new Map<number, number>();
  oldPageIds.forEach((pid, idx) => {
    const newP = nextPageIndexById.get(pid);
    if (newP !== undefined) {
      oldPageToNewPage.set(idx + 1, newP);
    }
  });

  // 1. Annotations (bound by pageId first, fallback to old pageNumber -> pageId)
  const annotations: PdfAnnotation[] = [];
  for (const ann of state.annotations) {
    const resolvedPid = ann.pageId || oldPageIds[ann.pageNumber - 1];
    if (!resolvedPid) continue;
    const nextPage = nextPageIndexById.get(resolvedPid);
    if (nextPage === undefined) {
      // Page was deleted -> DELETE its edit, cover patch, or annotation completely!
      continue;
    }
    annotations.push({
      ...ann,
      pageId: resolvedPid,
      pageNumber: nextPage,
    });
  }

  const liveAnnIdSet = new Set(annotations.filter((a) => !a.deleted).map((a) => a.id));

  // 2. Push-down reflow shifts (never orphaned; recomputed/filtered strictly by live pageId & live edit ID)
  const pageReflowShifts: Record<number, OriginalPageReflowShift[]> = {};
  if (state.pageReflowShifts) {
    for (const [k, shifts] of Object.entries(state.pageReflowShifts)) {
      const oldP = Number(k);
      if (!Array.isArray(shifts)) continue;
      for (const s of shifts) {
        const resolvedPid = s.pageId || oldPageIds[oldP - 1];
        if (!resolvedPid) continue;
        const nextPage = nextPageIndexById.get(resolvedPid);
        if (nextPage === undefined) continue;
        if (!liveAnnIdSet.has(s.sourceId)) continue;
        if (!pageReflowShifts[nextPage]) pageReflowShifts[nextPage] = [];
        pageReflowShifts[nextPage].push({...s, pageId: resolvedPid});
      }
    }
    for (const key of Object.keys(pageReflowShifts)) {
      pageReflowShifts[Number(key)].sort((a, b) => a.anchorY - b.anchorY);
    }
  }

  // 3. Stylus strokes
  const stylusStrokes: StylusStroke[] = [];
  for (const st of state.stylusStrokes) {
    const newP = oldPageToNewPage.get(st.pageNumber);
    if (newP === undefined) continue;
    stylusStrokes.push({...st, pageNumber: newP});
  }

  // 4. Bookmarks & rich bookmark items
  const bookmarksSet = new Set<number>();
  for (const b of state.bookmarks) {
    const newP = oldPageToNewPage.get(b);
    if (newP !== undefined) bookmarksSet.add(newP);
  }
  const bookmarks = Array.from(bookmarksSet).sort((a, b) => a - b);
  const bookmarkItems = state.bookmarkItems
    ? state.bookmarkItems
        .map((item) => {
          const newP = oldPageToNewPage.get(item.pageNumber);
          return newP !== undefined ? {...item, pageNumber: newP} : null;
        })
        .filter((x): x is NotebookBookmark => x !== null)
    : undefined;

  // 5. Template page instances (bound strictly by stable pageId; never drifts across inserts/deletes)
  const templateInstances: TemplatePageInstance[] = [];
  for (const inst of state.templateInstances) {
    const resolvedPid = inst.pageId || oldPageIds[inst.pageNumber - 1];
    if (!resolvedPid) continue;
    const nextPage = nextPageIndexById.get(resolvedPid);
    if (nextPage === undefined) {
      // Template page was deleted -> delete its TemplatePageInstance!
      continue;
    }
    templateInstances.push({
      ...inst,
      pageId: resolvedPid,
      pageNumber: nextPage,
    });
  }

  // 6. Notebook doc state
  const notebookDocState = remapNotebookDocState(
    state.notebookDocState,
    oldPageToNewPage
  );

  return {
    pageIds: nextPageIds,
    annotations,
    pageReflowShifts,
    stylusStrokes,
    bookmarks,
    bookmarkItems,
    templateInstances,
    notebookDocState,
  };
}

/**
 * Inserts `addedCount` new stable pageIds after `insertAfterPage`
 * (`0` = insert BEFORE page 1; `numPages` = append at end),
 * shifting every existing edit/shift/stroke/template cleanly via its stable pageId.
 */
export function applyPageInsertToDocumentState(
  state: PageBoundDocumentState,
  insertAfterPage: number,
  addedCount = 1
): ReturnType<typeof reindexDocumentStateFromPageIds> {
  const safeAdded = Math.max(1, addedCount);
  const oldPageIds = [...state.pageIds];
  const insertIdx = Math.max(0, Math.min(oldPageIds.length, insertAfterPage));
  const newIds = Array.from({length: safeAdded}, () => createPageId());
  const nextPageIds = [
    ...oldPageIds.slice(0, insertIdx),
    ...newIds,
    ...oldPageIds.slice(insertIdx),
  ];
  return reindexDocumentStateFromPageIds(state, oldPageIds, nextPageIds);
}

/**
 * Deletes the specified 1-based pages: removes their stable pageIds,
 * deletes ALL edits, cover patches, shifts, strokes, bookmarks, and templates bound to those pages,
 * and cleanly re-indexes every surviving page's records so nothing bleeds onto adjacent pages.
 */
export function applyPageDeleteToDocumentState(
  state: PageBoundDocumentState,
  deletedPageNumbers: number[]
): ReturnType<typeof reindexDocumentStateFromPageIds> {
  const delSet = new Set(deletedPageNumbers);
  const oldPageIds = [...state.pageIds];
  const nextPageIds = oldPageIds.filter((_, idx) => !delSet.has(idx + 1));
  return reindexDocumentStateFromPageIds(state, oldPageIds, nextPageIds);
}

/**
 * Reorders pages according to `newOrder1Based` (array of 1-based old page numbers)
 * and re-indexes every record cleanly by its stable pageId.
 */
export function applyPageReorderToDocumentState(
  state: PageBoundDocumentState,
  newOrder1Based: number[]
): ReturnType<typeof reindexDocumentStateFromPageIds> {
  const oldPageIds = [...state.pageIds];
  const nextPageIds: string[] = [];
  for (const oldP of newOrder1Based) {
    const pid = oldPageIds[oldP - 1];
    if (pid) nextPageIds.push(pid);
  }
  return reindexDocumentStateFromPageIds(state, oldPageIds, nextPageIds);
}

/**
 * Computes the active shifts strictly from the current list of live annotations on a page.
 * Never keeps accumulated/stale offsets for deleted edits.
 */
export function recomputeShiftsFromCurrentEdits(
  pageAnnotations: PdfAnnotation[],
  existingPageShifts: OriginalPageReflowShift[] | undefined
): OriginalPageReflowShift[] {
  if (!existingPageShifts || existingPageShifts.length === 0) return [];
  const liveMap = new Map<string, PdfAnnotation>();
  for (const a of pageAnnotations) {
    if (!a.deleted) liveMap.set(a.id, a);
  }
  const clean: OriginalPageReflowShift[] = [];
  const seenSources = new Set<string>();
  for (const s of existingPageShifts) {
    const ann = liveMap.get(s.sourceId);
    if (!ann) continue;
    if (seenSources.has(s.sourceId)) continue;
    seenSources.add(s.sourceId);
    const delta = Math.max(0, Math.min(0.85, s.deltaYNorm));
    if (delta <= 0.0025) continue;
    const anchorY =
      ann.tool === 'image'
        ? Math.max(0, Math.min(0.98, ann.y))
        : Math.max(0, Math.min(0.99, ann.y + ann.h));
    clean.push({
      ...s,
      pageId: ann.pageId ?? s.pageId,
      anchorY,
      deltaYNorm: Number(delta.toFixed(5)),
    });
  }
  clean.sort((a, b) => a.anchorY - b.anchorY);
  return clean;
}

/**
 * Finds orphan edits & orphan shift bands whose pageId is no longer live
 * or whose pageNumber is out of 1..numPages.
 */
export function findOrphanEdits(
  pageIds: string[],
  numPages: number,
  annotations: PdfAnnotation[],
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>
): OrphanEditItem[] {
  const livePageIdSet = new Set(pageIds);
  const liveAnnById = new Map<string, PdfAnnotation>();
  for (const a of annotations) liveAnnById.set(a.id, a);

  const orphans: OrphanEditItem[] = [];

  for (const ann of annotations) {
    const oob = ann.pageNumber < 1 || ann.pageNumber > numPages;
    const deadPageId = Boolean(ann.pageId && !livePageIdSet.has(ann.pageId));
    const mismatchedPage =
      Boolean(
        ann.pageId &&
          livePageIdSet.has(ann.pageId) &&
          pageIds[ann.pageNumber - 1] !== ann.pageId
      );
    if (oob || deadPageId || mismatchedPage) {
      const preview =
        (ann.text || ann.selectedText || ann.tool).trim().slice(0, 40) ||
        ann.tool;
      orphans.push({
        id: ann.id,
        kind: 'annotation',
        pageNumber: ann.pageNumber,
        pageId: ann.pageId,
        label: `${ann.tool}: "${preview}"`,
        reason: deadPageId
          ? 'Linked to a deleted page ID'
          : oob
            ? `Page ${ann.pageNumber} is outside 1–${numPages}`
            : 'Page index drifted from stable page ID',
      });
    }
  }

  if (pageReflowShifts) {
    for (const [k, list] of Object.entries(pageReflowShifts)) {
      const pNum = Number(k);
      if (!Array.isArray(list)) continue;
      for (const s of list) {
        const ann = liveAnnById.get(s.sourceId);
        const deadAnn = !ann || Boolean(ann.deleted);
        const deadPage =
          pNum < 1 ||
          pNum > numPages ||
          Boolean(s.pageId && !livePageIdSet.has(s.pageId));
        if (deadAnn || deadPage) {
          orphans.push({
            id: `shift-${pNum}-${s.sourceId}`,
            kind: 'shift',
            pageNumber: pNum,
            pageId: s.pageId,
            sourceId: s.sourceId,
            label: `Shifted band on p.${pNum} (+${Math.round(s.deltaYNorm * 100)}%)`,
            reason: deadAnn
              ? 'Source text edit was deleted'
              : 'Shift belongs to a deleted page',
          });
        }
      }
    }
  }

  return orphans;
}

/**
 * Finds stray or orphaned template instances attached to deleted pages, mismatched pageIds,
 * out-of-bounds pages, or lacking a stable pageId on non-notebook PDFs.
 */
export function findOrphanTemplateInstances(
  pageIds: string[],
  templateInstances: TemplatePageInstance[],
  isNotebookPdf = false
): TemplatePageInstance[] {
  const livePageIdSet = new Set(pageIds);
  const orphans: TemplatePageInstance[] = [];

  for (const inst of templateInstances) {
    if (inst.placement === 'studio') continue;
    const oob = inst.pageNumber < 1 || inst.pageNumber > pageIds.length;
    const deadPageId = Boolean(inst.pageId && !livePageIdSet.has(inst.pageId));
    const mismatchedPage = Boolean(
      inst.pageId &&
        livePageIdSet.has(inst.pageId) &&
        pageIds[inst.pageNumber - 1] !== inst.pageId
    );
    const unboundOnNormalPdf = Boolean(!isNotebookPdf && !inst.pageId);

    if (oob || deadPageId || mismatchedPage || unboundOnNormalPdf) {
      orphans.push(inst);
    }
  }

  return orphans;
}

/**
 * "Repair layout" action: rebuilds a page's cover patches and push-down shifts cleanly
 * from its current valid edits, strips orphan edits/shifts, reconciles drifted pageIds,
 * removes stray template layers not belonging to explicit template pages,
 * and clamps oversized cover patch rects to their own line bounds.
 */
export function repairPageLayout(
  targetPageNumber: number | null,
  pageIds: string[],
  annotations: PdfAnnotation[],
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>,
  templateInstances: TemplatePageInstance[] = [],
  isNotebookPdf = false
): {
  annotations: PdfAnnotation[];
  pageReflowShifts: Record<number, OriginalPageReflowShift[]>;
  removedOrphans: number;
  repairedShifts: number;
  templateInstances: TemplatePageInstance[];
  removedTemplates: number;
} {
  const livePageIdSet = new Set(pageIds);
  const pageIndexById = new Map<string, number>();
  pageIds.forEach((pid, idx) => pageIndexById.set(pid, idx + 1));

  let removedOrphans = 0;
  const cleanedAnns: PdfAnnotation[] = [];

  for (const ann of annotations) {
    const inTargetScope =
      targetPageNumber === null || ann.pageNumber === targetPageNumber;

    // Remove annotations tied to deleted pageIds or out-of-bounds pages
    if (ann.pageId && !livePageIdSet.has(ann.pageId)) {
      if (inTargetScope) {
        removedOrphans++;
        continue;
      }
    }
    if (ann.pageNumber < 1 || ann.pageNumber > pageIds.length) {
      removedOrphans++;
      continue;
    }

    // Reconcile drifted pageNumber from authoritative pageId
    let resolvedPage = ann.pageNumber;
    let resolvedPid = ann.pageId;
    if (resolvedPid && pageIndexById.has(resolvedPid)) {
      resolvedPage = pageIndexById.get(resolvedPid)!;
    } else {
      resolvedPid = pageIds[resolvedPage - 1];
    }

    // Clamp normalized box coordinates safely inside [0, 1]
    const clampedX = Math.max(0, Math.min(0.98, ann.x));
    const clampedY = Math.max(0, Math.min(0.98, ann.y));
    const clampedW = Math.max(0.01, Math.min(1 - clampedX, ann.w));
    const clampedH = Math.max(0.01, Math.min(1 - clampedY, ann.h));

    cleanedAnns.push({
      ...ann,
      pageNumber: resolvedPage,
      pageId: resolvedPid,
      x: clampedX,
      y: clampedY,
      w: clampedW,
      h: clampedH,
    });
  }

  // Rebuild shifts strictly from current live edits per page
  const cleanedShifts: Record<number, OriginalPageReflowShift[]> = {};
  let repairedShifts = 0;
  if (pageReflowShifts) {
    for (const [k, list] of Object.entries(pageReflowShifts)) {
      const pNum = Number(k);
      if (pNum < 1 || pNum > pageIds.length || !Array.isArray(list)) {
        repairedShifts++;
        continue;
      }
      if (targetPageNumber !== null && pNum !== targetPageNumber) {
        if (list.length > 0) cleanedShifts[pNum] = list;
        continue;
      }
      const pageAnns = cleanedAnns.filter((a) => a.pageNumber === pNum);
      const next = recomputeShiftsFromCurrentEdits(pageAnns, list);
      if (next.length !== list.length) repairedShifts++;
      if (next.length > 0) cleanedShifts[pNum] = next;
    }
  }

  // Strip stray/orphan template instances (in scope) that lack valid pageId binding
  const orphanTemplates = findOrphanTemplateInstances(
    pageIds,
    templateInstances,
    isNotebookPdf
  );
  const orphanTplIds = new Set(
    orphanTemplates
      .filter(
        (inst) =>
          targetPageNumber === null || inst.pageNumber === targetPageNumber
      )
      .map((inst) => inst.id)
  );
  const cleanedTemplates: TemplatePageInstance[] = [];
  let removedTemplates = 0;
  for (const inst of templateInstances) {
    if (orphanTplIds.has(inst.id)) {
      removedTemplates++;
      continue;
    }
    if (inst.pageId && pageIndexById.has(inst.pageId)) {
      cleanedTemplates.push({
        ...inst,
        pageNumber: pageIndexById.get(inst.pageId)!,
      });
    } else {
      cleanedTemplates.push(inst);
    }
  }

  return {
    annotations: cleanedAnns,
    pageReflowShifts: cleanedShifts,
    removedOrphans,
    repairedShifts,
    templateInstances: cleanedTemplates,
    removedTemplates,
  };
}
