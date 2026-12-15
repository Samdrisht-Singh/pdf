import type {PdfAnnotation} from '../types/document';

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SelectableTextBlockLike {
  id: string;
  text: string;
  lineCount?: number;
  normBox: NormalizedRect;
}

export interface MarqueeHitResult {
  annotationIds: string[];
  paragraphBlockIds: string[];
  totalLines: number;
}

export function normalizeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): NormalizedRect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

export function rectsIntersect(a: NormalizedRect, b: NormalizedRect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function countTextLines(text: string | undefined): number {
  if (!text) return 1;
  const trimmed = text.replace(/\r\n/g, '\n');
  const lines = trimmed.split('\n').filter((l) => l.length > 0);
  return Math.max(1, lines.length);
}

export function formatSelectedLineCount(count: number): string {
  const n = Math.max(0, Math.floor(count));
  return n === 1 ? '1 line selected' : `${n} lines selected`;
}

/**
 * Hit-tests a normalized marquee selection rectangle against both existing
 * text/textEdit annotations and unedited PDF paragraph blocks on the page.
 */
export function hitTestMarqueeTextItems(
  marquee: NormalizedRect,
  pageAnnotations: readonly PdfAnnotation[],
  paragraphBlocks: readonly SelectableTextBlockLike[]
): MarqueeHitResult {
  const annotationIds: string[] = [];
  const paragraphBlockIds: string[] = [];
  let totalLines = 0;

  for (const ann of pageAnnotations) {
    if (ann.tool !== 'text' && ann.tool !== 'textEdit') continue;
    if (ann.deleted) continue;
    const box: NormalizedRect = {
      x: ann.x,
      y: ann.y,
      w: Math.max(0.02, ann.w),
      h: Math.max(0.015, ann.h),
    };
    if (rectsIntersect(marquee, box)) {
      annotationIds.push(ann.id);
      totalLines += countTextLines(ann.text);
    }
  }

  for (const block of paragraphBlocks) {
    if (rectsIntersect(marquee, block.normBox)) {
      paragraphBlockIds.push(block.id);
      totalLines +=
        block.lineCount !== undefined
          ? Math.max(1, block.lineCount)
          : countTextLines(block.text);
    }
  }

  return {annotationIds, paragraphBlockIds, totalLines};
}

export interface ContinuousTextBuffer {
  orderedIds: string[];
  joinedText: string;
}

/**
 * Combines selected text/textEdit annotations in reading order (top-to-bottom,
 * left-to-right) into one continuous multi-line editable text buffer.
 */
export function buildContinuousTextBuffer(
  annotations: readonly PdfAnnotation[]
): ContinuousTextBuffer {
  const sorted = [...annotations]
    .filter((a) => (a.tool === 'text' || a.tool === 'textEdit') && !a.deleted)
    .sort((a, b) => {
      if (Math.abs(a.y - b.y) > 0.012) return a.y - b.y;
      return a.x - b.x;
    });

  return {
    orderedIds: sorted.map((a) => a.id),
    joinedText: sorted.map((a) => a.text ?? '').join('\n'),
  };
}

export interface ContinuousBufferEditPlan {
  updates: Array<{id: string; patch: Partial<PdfAnnotation>}>;
  deleteIds: string[];
}

/**
 * Maps an edited continuous multi-line text string back onto the ordered
 * annotations. Any lines deleted by the user (e.g., selecting 3 lines and
 * pressing Delete/Backspace) produce `deleteIds` so cover patches & shifts
 * reconcile cleanly in a single undoable step.
 */
export function applyContinuousBufferEdits(
  annotations: readonly PdfAnnotation[],
  nextJoinedText: string
): ContinuousBufferEditPlan {
  const sorted = [...annotations]
    .filter((a) => (a.tool === 'text' || a.tool === 'textEdit') && !a.deleted)
    .sort((a, b) => {
      if (Math.abs(a.y - b.y) > 0.012) return a.y - b.y;
      return a.x - b.x;
    });

  if (sorted.length === 0) {
    return {updates: [], deleteIds: []};
  }

  const normalized = nextJoinedText.replace(/\r\n/g, '\n');
  if (normalized.trim() === '') {
    return {
      updates: [],
      deleteIds: sorted.map((a) => a.id),
    };
  }

  const nextLines = normalized.split('\n');
  const updates: Array<{id: string; patch: Partial<PdfAnnotation>}> = [];
  const deleteIds: string[] = [];

  if (nextLines.length <= sorted.length) {
    for (let i = 0; i < sorted.length; i++) {
      const ann = sorted[i];
      if (i < nextLines.length) {
        const lineText = nextLines[i];
        if (lineText.trim() === '') {
          deleteIds.push(ann.id);
        } else if (lineText !== (ann.text ?? '')) {
          updates.push({id: ann.id, patch: {text: lineText}});
        } else {
          // Include unchanged first line for deterministic patch inspection
          updates.push({id: ann.id, patch: {text: lineText}});
        }
      } else {
        deleteIds.push(ann.id);
      }
    }
  } else {
    // User added extra lines — keep first N-1 mapped 1:1 and append extra lines into last block
    for (let i = 0; i < sorted.length; i++) {
      const ann = sorted[i];
      const textVal =
        i < sorted.length - 1
          ? nextLines[i]
          : nextLines.slice(i).join('\n');
      updates.push({id: ann.id, patch: {text: textVal}});
    }
  }

  return {updates, deleteIds};
}

export function applyBulkFormatToAnnotations(
  annotations: readonly PdfAnnotation[],
  selectedIds: readonly string[],
  patch: Partial<
    Pick<
      PdfAnnotation,
      | 'color'
      | 'fontSize'
      | 'isBold'
      | 'isItalic'
      | 'isUnderline'
      | 'textAlign'
      | 'fontFamily'
      | 'highlightBgColor'
    >
  >
): PdfAnnotation[] {
  const idSet = new Set(selectedIds);
  return annotations.map((ann) =>
    idSet.has(ann.id) ? {...ann, ...patch} : ann
  );
}

export function applyBulkMoveToAnnotations(
  annotations: readonly PdfAnnotation[],
  selectedIds: readonly string[],
  dx: number,
  dy: number
): PdfAnnotation[] {
  const idSet = new Set(selectedIds);
  return annotations.map((ann) => {
    if (!idSet.has(ann.id)) return ann;
    const nextX = Math.max(0, Math.min(1 - ann.w, ann.x + dx));
    const nextY = Math.max(0, Math.min(1 - ann.h, ann.y + dy));
    return {...ann, x: nextX, y: nextY};
  });
}

export interface BulkDeletePlan {
  removedCustomCount: number;
  clearedPdfBlockCount: number;
  shouldCreateSafetyCheckpoint: boolean;
}

export function planBulkDeleteTextItems(
  annotations: readonly PdfAnnotation[],
  selectedIds: readonly string[]
): BulkDeletePlan {
  const idSet = new Set(selectedIds);
  let removedCustomCount = 0;
  let clearedPdfBlockCount = 0;

  for (const ann of annotations) {
    if (!idSet.has(ann.id)) continue;
    if (ann.tool === 'textEdit') {
      clearedPdfBlockCount++;
    } else if (ann.tool === 'text') {
      removedCustomCount++;
    }
  }

  const total = removedCustomCount + clearedPdfBlockCount;
  return {
    removedCustomCount,
    clearedPdfBlockCount,
    shouldCreateSafetyCheckpoint: total >= 2,
  };
}
