/**
 * Regression Test Suite: Scroll Stability, Page Ordering, Virtualisation,
 * Render Queue Priority/Cancellation & Anti-Flicker Architectural Invariants.
 *
 * Tests real generated 5-page, 100-page, 300-page (mixed portrait + landscape),
 * and scanned image-only PDFs offline via pdf-lib + pdfjs-dist.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {extractPdfPageReflow} from '../src/engines/pdfReflowEngine';
import {
  DEFAULT_A4_SIZE,
  PdfRenderQueue,
  ScrollSyncGuard,
  captureScrollAnchor,
  computeContinuousLayout,
  computeScrollCompensationDelta,
  computeVisibleWindow,
  findCurrentPageAtScroll,
  restoreScrollTopFromAnchor,
  type PageBaseSize,
} from '../src/engines/pdfViewportLayout';

let passed = 0;
function check(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
      console.log(`  PASS  ${name}`);
    });
}

async function generateTextPdf(
  pageCount: number,
  options?: {mixedOrientation?: boolean}
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let i = 1; i <= pageCount; i++) {
    const isLandscape = Boolean(options?.mixedOrientation && i % 10 === 0);
    const width = isLandscape ? 842 : 595;
    const height = isLandscape ? 595 : 842;
    const page = doc.addPage([width, height]);
    page.drawText(`Chapter ${Math.ceil(i / 5)} - Page ${i}`, {
      x: 56,
      y: height - 72,
      size: 16,
      font: bold,
      color: rgb(0.1, 0.1, 0.15),
    });
    page.drawText(
      `Deterministic offline content for page ${i} of ${pageCount}. This paragraph verifies text extraction, page ordering, and Notebook reflow stability.`,
      {
        x: 56,
        y: height - 110,
        size: 11,
        font,
        color: rgb(0.15, 0.15, 0.2),
        maxWidth: width - 112,
      }
    );
  }
  return new Uint8Array(await doc.save());
}

// 1x1 opaque PNG bytes for generating a true image-only (scanned) PDF with zero text items
const ONE_BY_ONE_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  )
);

async function generateScannedPdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const img = await doc.embedPng(ONE_BY_ONE_PNG);
  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([595, 842]);
    page.drawImage(img, {x: 0, y: 0, width: 595, height: 842});
  }
  return new Uint8Array(await doc.save());
}

async function openWithPdfJs(bytes: Uint8Array) {
  const task = pdfjsLib.getDocument({
    data: bytes.slice(),
    useWorkerFetch: false,
  });
  const doc = await task.promise;
  return {doc, task};
}

async function extractExactPageSizes(
  doc: Awaited<ReturnType<typeof openWithPdfJs>>['doc']
): Promise<Map<number, PageBaseSize>> {
  const map = new Map<number, PageBaseSize>();
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({scale: 1});
    map.set(p, {width: vp.width, height: vp.height});
  }
  return map;
}

function verifyExactSpacerIdentity(
  layout: ReturnType<typeof computeContinuousLayout>,
  win: ReturnType<typeof computeVisibleWindow>
) {
  const {slots, gapPx, paddingTopPx, paddingBottomPx, totalHeight} = layout;
  let mountedHeight = 0;
  for (let p = win.startPage; p <= win.endPage; p++) {
    mountedHeight += slots[p - 1].height;
  }
  const mountedCount = win.endPage - win.startPage + 1;
  const innerGaps = Math.max(0, mountedCount - 1) * gapPx;
  const topPart = win.topSpacerPx > 0 ? win.topSpacerPx + gapPx : 0;
  const bottomPart = win.bottomSpacerPx > 0 ? gapPx + win.bottomSpacerPx : 0;
  const reconstructed =
    paddingTopPx + topPart + mountedHeight + innerGaps + bottomPart + paddingBottomPx;
  assert.equal(
    reconstructed,
    totalHeight,
    `Spacer reconstruction mismatch: ${reconstructed} !== ${totalHeight} (pages ${win.startPage}..${win.endPage})`
  );
}

async function main() {
  console.log('\n=== FolioForge Scroll, Page Order & Flicker Regression Suite ===');

  // 1. Real 5-page, 100-page, 300-page (mixed portrait + landscape), and scanned PDFs
  const pdf5Bytes = await generateTextPdf(5);
  const pdf100Bytes = await generateTextPdf(100);
  const pdf300Bytes = await generateTextPdf(300, {mixedOrientation: true});
  const pdfScannedBytes = await generateScannedPdf(5);

  const {doc: doc5, task: task5} = await openWithPdfJs(pdf5Bytes);
  const {doc: doc100, task: task100} = await openWithPdfJs(pdf100Bytes);
  const {doc: doc300, task: task300} = await openWithPdfJs(pdf300Bytes);
  const {doc: docScanned, task: taskScanned} = await openWithPdfJs(pdfScannedBytes);

  await check('5-page PDF: exact layout, page order, and zero skips', async () => {
    assert.equal(doc5.numPages, 5);
    const sizes = await extractExactPageSizes(doc5);
    const layout = computeContinuousLayout({
      numPages: doc5.numPages,
      scale: 1.2,
      pageSizes: sizes,
      gapPx: 28,
      paddingTopPx: 32,
      paddingBottomPx: 32,
    });
    assert.equal(layout.slots.length, 5);
    for (let i = 1; i < layout.slots.length; i++) {
      assert.equal(layout.slots[i].top, layout.slots[i - 1].bottom + 28);
    }
    const seen = new Set<number>();
    for (let y = 0; y <= layout.totalHeight; y += 60) {
      seen.add(findCurrentPageAtScroll(layout, y, 720));
    }
    assert.deepEqual(Array.from(seen).sort((a, b) => a - b), [1, 2, 3, 4, 5]);
  });

  await check('100-page PDF: virtualised window bounded & spacer height exact to 0px', async () => {
    assert.equal(doc100.numPages, 100);
    const sizes = await extractExactPageSizes(doc100);
    const layout = computeContinuousLayout({
      numPages: 100,
      scale: 1.15,
      pageSizes: sizes,
      gapPx: 28,
      paddingTopPx: 32,
      paddingBottomPx: 32,
    });
    const probes = [0, 5000, 25000, 60000, layout.totalHeight - 800];
    for (const st of probes) {
      const win = computeVisibleWindow(layout, st, 800, 2);
      const mountedCount = win.endPage - win.startPage + 1;
      assert.ok(
        mountedCount <= 7,
        `Expected <= 7 mounted pages on 100p PDF, got ${mountedCount}`
      );
      verifyExactSpacerIdentity(layout, win);
    }
  });

  await check('300-page mixed portrait/landscape PDF: monotonic scroll, no skips, bounded mounts', async () => {
    assert.equal(doc300.numPages, 300);
    const sizes = await extractExactPageSizes(doc300);
    // Verify page 10 is landscape (842x595) while page 1 is portrait (595x842)
    assert.ok((sizes.get(10)?.width ?? 0) > (sizes.get(10)?.height ?? 0));
    assert.ok((sizes.get(1)?.height ?? 0) > (sizes.get(1)?.width ?? 0));

    const layout = computeContinuousLayout({
      numPages: 300,
      scale: 1.1,
      pageSizes: sizes,
      gapPx: 28,
      paddingTopPx: 32,
      paddingBottomPx: 32,
    });

    // Sweep top-to-bottom: current page must be monotonically non-decreasing and hit every page 1..300
    let prevPage = 1;
    const visited = new Set<number>();
    const step = 120;
    for (let st = 0; st <= layout.totalHeight; st += step) {
      const page = findCurrentPageAtScroll(layout, st, 780);
      assert.ok(
        page >= prevPage,
        `Page jumped backwards from ${prevPage} to ${page} at scrollTop=${st}`
      );
      prevPage = page;
      visited.add(page);
    }
    assert.equal(visited.size, 300, 'Every page 1..300 must be reachable without skips');

    // Rapid jumps across 300-page PDF
    for (const target of [1, 150, 299, 42, 300, 10]) {
      const targetTop = restoreScrollTopFromAnchor(
        layout,
        {pageNumber: target, offsetRatio: 0},
        780
      );
      const detected = findCurrentPageAtScroll(layout, targetTop, 780);
      assert.equal(
        detected,
        target,
        `Jump to page ${target} landed on page ${detected}`
      );
      const win = computeVisibleWindow(layout, targetTop, 780, 2);
      assert.ok(win.startPage <= target && target <= win.endPage);
      assert.ok(win.endPage - win.startPage + 1 <= 7);
      verifyExactSpacerIdentity(layout, win);
    }
  });

  await check('Scanned PDF: Notebook reflow honestly detects scanned fallback without dropping pages', async () => {
    assert.equal(docScanned.numPages, 5);
    const page1 = await docScanned.getPage(1);
    const reflow = await extractPdfPageReflow(page1, 1, {renderImages: false});
    assert.equal(reflow.reflowable, false);
    assert.equal(reflow.reasonCode, 'scanned');
  });

  await check('Text PDF: Notebook reflow extracts headings & body blocks cleanly', async () => {
    const page3 = await doc5.getPage(3);
    const reflow = await extractPdfPageReflow(page3, 3, {renderImages: false});
    assert.equal(reflow.reflowable, true);
    assert.ok(reflow.blocks.length >= 2);
  });

  await check('Scroll anchor preserved across zoom (50% -> 200% -> 100%) and resize', () => {
    const layout100 = computeContinuousLayout({
      numPages: 100,
      scale: 1.0,
      defaultSize: DEFAULT_A4_SIZE,
      gapPx: 28,
      paddingTopPx: 32,
      paddingBottomPx: 32,
    });
    // Position mid-way down Page 47
    const slot47 = layout100.slots[46];
    const startScroll = slot47.top + Math.round(slot47.height * 0.45) - 80;
    const anchor = captureScrollAnchor(layout100, startScroll, 800);
    assert.equal(anchor.pageNumber, 47);
    assert.ok(Math.abs(anchor.offsetRatio - 0.45) < 0.02);

    // Zoom to 200%
    const layout200 = computeContinuousLayout({
      numPages: 100,
      scale: 2.0,
      defaultSize: DEFAULT_A4_SIZE,
      gapPx: 28,
      paddingTopPx: 32,
      paddingBottomPx: 32,
    });
    const scroll200 = restoreScrollTopFromAnchor(layout200, anchor, 800);
    const afterZoomAnchor = captureScrollAnchor(layout200, scroll200, 800);
    assert.equal(afterZoomAnchor.pageNumber, 47);
    assert.ok(Math.abs(afterZoomAnchor.offsetRatio - anchor.offsetRatio) < 0.01);

    // Zoom to 50% + resize viewport to phone height (620px)
    const layout50 = computeContinuousLayout({
      numPages: 100,
      scale: 0.5,
      defaultSize: DEFAULT_A4_SIZE,
      gapPx: 28,
      paddingTopPx: 20,
      paddingBottomPx: 20,
    });
    const scroll50 = restoreScrollTopFromAnchor(layout50, afterZoomAnchor, 620);
    const afterPhoneAnchor = captureScrollAnchor(layout50, scroll50, 620);
    assert.equal(afterPhoneAnchor.pageNumber, 47);
    assert.ok(Math.abs(afterPhoneAnchor.offsetRatio - anchor.offsetRatio) < 0.02);
  });

  await check('Dynamic page-height discovery above viewport produces exact 0px scroll drift compensation', () => {
    const before = computeContinuousLayout({
      numPages: 100,
      scale: 1,
      defaultSize: {width: 800, height: 920},
      gapPx: 28,
      paddingTopPx: 32,
      paddingBottomPx: 32,
    });
    // Simulate Notebook reflow measuring taller actual heights on pages 1..40 while reading page 60
    const measured = new Map<number, number>();
    for (let p = 1; p <= 40; p++) measured.set(p, 1280);
    const after = computeContinuousLayout({
      numPages: 100,
      scale: 1,
      defaultSize: {width: 800, height: 920},
      measuredHeights: measured,
      gapPx: 28,
      paddingTopPx: 32,
      paddingBottomPx: 32,
    });
    const scrollBefore = before.slots[59].top + 120;
    const delta = computeScrollCompensationDelta(before, after, 60);
    assert.equal(delta, 40 * (1280 - 920));
    const scrollAfter = scrollBefore + delta;
    assert.equal(scrollAfter - after.slots[59].top, 120);
  });

  await check('ScrollSyncGuard prevents programmatic goToPage -> scroll feedback bounce', () => {
    const guard = new ScrollSyncGuard();
    assert.equal(guard.isLocked(1000), false);
    guard.lockForProgrammaticScroll(125, 260, 1000);
    assert.equal(guard.isLocked(1100), true);
    assert.equal(guard.getLockedTargetPage(1100), 125);
    assert.equal(guard.isLocked(1261), false);
    assert.equal(guard.getLockedTargetPage(1261), null);
  });

  await check('PdfRenderQueue enforces bounded concurrency <= 2, priority order, and stale cancellation', async () => {
    const queue = new PdfRenderQueue(2);
    let maxActiveSeen = 0;
    const startedOrder: string[] = [];
    const cancelledKeys: string[] = [];
    const resolvers = new Map<string, () => void>();

    const makeTask = (key: string, priority: number) =>
      queue.enqueue(
        key,
        priority,
        async (signal) => {
          if (signal.cancelled) return;
          startedOrder.push(key);
          const stats = queue.getStats();
          if (stats.activeCount > maxActiveSeen) maxActiveSeen = stats.activeCount;
          await new Promise<void>((resolve) => {
            resolvers.set(key, resolve);
          });
        },
        () => {
          cancelledKeys.push(key);
          resolvers.get(key)?.();
        }
      );

    // Enqueue 2 active tasks + 6 queued tasks out of priority order
    makeTask('pdf-page-1', 0);
    makeTask('pdf-page-2', 1);
    makeTask('pdf-page-90', 89);
    makeTask('pdf-page-50', 49);
    makeTask('pdf-page-3', 2);
    makeTask('pdf-page-4', 3);

    assert.equal(queue.getStats().activeCount, 2);
    assert.equal(queue.getStats().pendingCount, 4);

    // Cancel stale distant pages (like rapid scroll moving to pages 3..4)
    queue.cancelAllExcept(new Set(['pdf-page-1', 'pdf-page-2', 'pdf-page-3', 'pdf-page-4']));
    assert.ok(cancelledKeys.includes('pdf-page-90'));
    assert.ok(cancelledKeys.includes('pdf-page-50'));
    assert.equal(queue.getStats().pendingCount, 2);

    // Complete page 1 and page 2 -> page 3 and page 4 should start in priority order
    resolvers.get('pdf-page-1')?.();
    resolvers.get('pdf-page-2')?.();
    await new Promise((r) => setTimeout(r, 15));
    resolvers.get('pdf-page-3')?.();
    resolvers.get('pdf-page-4')?.();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(maxActiveSeen, 2);
    assert.deepEqual(startedOrder, [
      'pdf-page-1',
      'pdf-page-2',
      'pdf-page-3',
      'pdf-page-4',
    ]);
    assert.equal(queue.getStats().completedCount, 4);
  });

  await check('Anti-flicker static invariants across PdfPageCanvas, NotebookReflowPage, PdfReader, PageOrganizer, SplitScreenPane & App', () => {
    const read = (rel: string) =>
      fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

    const canvasSrc = read('src/components/PdfPageCanvas.tsx');
    assert.ok(canvasSrc.includes('React.memo('), 'PdfPageCanvas must be memoised');
    assert.ok(
      canvasSrc.includes("document.createElement('canvas')"),
      'PdfPageCanvas must use offscreen backbuffer blit'
    );
    assert.ok(
      canvasSrc.includes('c.width = 0') && canvasSrc.includes('c.height = 0'),
      'PdfPageCanvas must free GPU canvas memory on unmount'
    );
    assert.ok(
      canvasSrc.includes('[pdfDoc, pageNumber, scale, renderQueue, performanceMode, renderEpoch, localRetryNonce]') ||
        canvasSrc.includes('[pdfDoc, pageNumber, scale, renderQueue, performanceMode]') ||
        canvasSrc.includes('[pdfDoc, pageNumber, scale, renderQueue]'),
      'PdfPageCanvas render effect must exclude annotations/searchQuery/onDimensions'
    );

    const nbSrc = read('src/components/NotebookReflowPage.tsx');
    assert.ok(nbSrc.includes('React.memo('), 'NotebookReflowPage must be memoised');
    assert.ok(
      nbSrc.includes('cachedReflowData'),
      'NotebookReflowPage must accept cachedReflowData to avoid loading flash on remount'
    );
    assert.ok(
      !nbSrc.includes('[pdfDoc, pageNumber, repeatedChromeSignatures, cachedReflowData]'),
      'NotebookReflowPage extraction effect must NOT depend on cachedReflowData (prevents infinite re-extraction loop)'
    );
    assert.ok(
      nbSrc.includes('onMeasuredHeight'),
      'NotebookReflowPage must report measured height to continuousLayout'
    );

    const readerSrc = read('src/components/PdfReader.tsx');
    assert.ok(readerSrc.includes('computeVisibleWindow'), 'PdfReader must virtualise Continuous view');
    assert.ok(readerSrc.includes('new PdfRenderQueue('), 'PdfReader must use PdfRenderQueue');
    assert.ok(readerSrc.includes('ScrollSyncGuard'), 'PdfReader must guard programmatic scrolls');
    assert.ok(
      !readerSrc.includes('key={`${tab.id}-${tab.version}-p-${pNum}`}'),
      'PdfReader must not include tab.version in page keys'
    );
    assert.ok(
      readerSrc.includes('IntersectionObserver'),
      'SidebarThumbnail must lazy-render with IntersectionObserver'
    );

    const orgSrc = read('src/components/PageOrganizer.tsx');
    assert.ok(
      orgSrc.includes('IntersectionObserver'),
      'PageOrganizer GridThumbCanvas must lazy-render with IntersectionObserver'
    );

    const splitSrc = read('src/components/SplitScreenPane.tsx');
    assert.ok(
      splitSrc.includes("document.createElement('canvas')"),
      'SplitScreenPane must use offscreen backbuffer blit'
    );

    const appSrc = read('src/App.tsx');
    assert.ok(
      !appSrc.includes('activeWorkingCopy?.studyProgress?.extra,'),
      'App.tsx autosave effect must not depend on activeWorkingCopy.studyProgress.extra (infinite loop)'
    );
  });

  await task5.destroy();
  await task100.destroy();
  await task300.destroy();
  await taskScanned.destroy();

  console.log(`\nAll ${passed} scroll & flicker regression checks PASSED.\n`);
}

main().catch((err) => {
  console.error('\nREGRESSION TEST FAILED:', err);
  process.exit(1);
});
