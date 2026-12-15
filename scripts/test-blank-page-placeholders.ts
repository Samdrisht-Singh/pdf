import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PdfRenderQueue,
  computeContinuousLayout,
  computeVisibleWindow,
} from '../src/engines/pdfViewportLayout';
import {
  PdfTabDocumentManager,
  renderDiagnostics,
  computeWatchdogBackoffMs,
  WATCHDOG_MAX_RETRIES,
  WATCHDOG_INITIAL_DELAY_MS,
  shouldTriggerWatchdogRetry,
  type ManagedPdfDocLike,
} from '../src/engines/pdfTabDocumentManager';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error('       ', err instanceof Error ? err.stack ?? err.message : err);
  }
}

function makeFakePdfDoc(numPages: number, label: string): ManagedPdfDocLike & {
  cleanupCalls: number;
  destroyCalls: number;
  label: string;
} {
  return {
    numPages,
    label,
    cleanupCalls: 0,
    destroyCalls: 0,
    cleanup() {
      this.cleanupCalls++;
      return Promise.resolve();
    },
    destroy() {
      this.destroyCalls++;
      return Promise.resolve();
    },
  };
}

async function main() {
  console.log('\n=== Blank Page Placeholders & Self-Healing Render Queue Tests ===\n');

  await runTest(
    '1. Cancelled active tasks that hang forever must NOT deadlock PdfRenderQueue',
    async () => {
      const queue = new PdfRenderQueue(2);
      // Enqueue 2 tasks whose promises NEVER resolve even after cancellation
      queue.enqueue('stuck-1', 1, () => new Promise<void>(() => {}));
      queue.enqueue('stuck-2', 2, () => new Promise<void>(() => {}));
      await new Promise((r) => setTimeout(r, 10));

      // Cancel both (simulates zoom change / tab switch / windowRange shift)
      queue.clear();

      // Now enqueue 4 new visible pages — they MUST all execute promptly!
      const rendered: string[] = [];
      const done = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Queue deadlocked! Only rendered: ${rendered.join(', ')}`)),
          600
        );
        for (let p = 1; p <= 4; p++) {
          queue.enqueue(`page-${p}`, p, async (signal) => {
            if (signal.cancelled) return;
            await new Promise((r) => setTimeout(r, 10));
            rendered.push(`page-${p}`);
            if (rendered.length === 4) {
              clearTimeout(timer);
              resolve();
            }
          });
        }
      });

      await done;
      assert.equal(rendered.length, 4);
    }
  );

  await runTest(
    '2. Exception in one page render must NEVER stop subsequent pages in PdfRenderQueue',
    async () => {
      const queue = new PdfRenderQueue(2);
      const rendered: number[] = [];
      const errors: string[] = [];

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Queue stalled after error! Rendered: ${rendered.join(',')}`)),
          600
        );
        for (let p = 1; p <= 6; p++) {
          queue.enqueue(`p-${p}`, p, async () => {
            await new Promise((r) => setTimeout(r, 8));
            if (p === 2 || p === 3) {
              errors.push(`p-${p}`);
              throw new Error(`Simulated PDF.js failure on page ${p}`);
            }
            rendered.push(p);
            if (rendered.length === 4) {
              clearTimeout(timer);
              resolve();
            }
          });
        }
      });

      assert.deepEqual(rendered.sort((a, b) => a - b), [1, 4, 5, 6]);
      assert.equal(errors.length, 2);
    }
  );

  await runTest(
    '3. cancelAllExcept immediately frees cancelled active slots for newly visible pages',
    async () => {
      const queue = new PdfRenderQueue(2);
      queue.enqueue('p-1', 1, () => new Promise<void>(() => {}));
      queue.enqueue('p-2', 2, () => new Promise<void>(() => {}));
      await new Promise((r) => setTimeout(r, 10));

      // Fast scroll jumps to pages 90..93
      queue.cancelAllExcept(new Set(['p-90', 'p-91', 'p-92', 'p-93']));

      const rendered: number[] = [];
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`cancelAllExcept left slots leaked! Rendered: ${rendered.join(',')}`)),
          500
        );
        for (const p of [90, 91, 92, 93]) {
          queue.enqueue(`p-${p}`, p, async () => {
            await new Promise((r) => setTimeout(r, 5));
            rendered.push(p);
            if (rendered.length === 4) {
              clearTimeout(timer);
              resolve();
            }
          });
        }
      });

      assert.deepEqual(rendered.sort((a, b) => a - b), [90, 91, 92, 93]);
    }
  );

  await runTest(
    '4. Per-tab ownership: 4 open PDFs (incl. 175-page) switching never destroys another tab doc',
    async () => {
      let loadCount = 0;
      const docsByTab = new Map<string, ReturnType<typeof makeFakePdfDoc>>();
      const manager = new PdfTabDocumentManager(async (bytes, tabId) => {
        loadCount++;
        const numPages = bytes.byteLength > 1000 ? 175 : 24;
        const doc = makeFakePdfDoc(numPages, `${tabId}-${loadCount}`);
        docsByTab.set(tabId, doc);
        return doc;
      });

      const b1 = new Uint8Array(2048); // 175-page big PDF
      const b2 = new Uint8Array(256);
      const b3 = new Uint8Array(256);
      const b4 = new Uint8Array(256);

      const e1 = await manager.acquireTab('tab-1', b1, 'big-175.pdf');
      const e2 = await manager.acquireTab('tab-2', b2, 'notes-2.pdf');
      const e3 = await manager.acquireTab('tab-3', b3, 'book-3.pdf');
      const e4 = await manager.acquireTab('tab-4', b4, 'exam-4.pdf');

      assert.equal(loadCount, 4);
      assert.notEqual(e1.renderQueue, e2.renderQueue);
      assert.notEqual(e2.renderQueue, e3.renderQueue);
      assert.notEqual(e3.renderQueue, e4.renderQueue);

      // Switch across all 4 tabs 8 times rapidly
      for (const id of ['tab-1', 'tab-4', 'tab-2', 'tab-1', 'tab-3', 'tab-1', 'tab-2', 'tab-1']) {
        manager.activateTab(id);
      }

      // None of the 4 documents should have been destroyed!
      for (const [id, doc] of docsByTab.entries()) {
        assert.equal(doc.destroyCalls, 0, `Tab ${id} doc should NOT be destroyed on switch`);
      }
      // Hidden tabs should have had cleanup() called to free decoded canvas/page memory
      assert.ok(docsByTab.get('tab-2')!.cleanupCalls >= 1, 'Hidden tab-2 should cleanup()');
      assert.ok(docsByTab.get('tab-3')!.cleanupCalls >= 1, 'Hidden tab-3 should cleanup()');
      assert.ok(docsByTab.get('tab-4')!.cleanupCalls >= 1, 'Hidden tab-4 should cleanup()');

      // Re-acquiring tab-1 with same bytes reuses existing doc (no reload!)
      const e1Again = await manager.acquireTab('tab-1', b1, 'big-175.pdf');
      assert.equal(e1Again.pdfDoc, e1.pdfDoc);
      assert.equal(loadCount, 4);

      // Closing tab-3 destroys ONLY tab-3
      await manager.releaseTab('tab-3');
      assert.equal(docsByTab.get('tab-3')!.destroyCalls, 1);
      assert.equal(docsByTab.get('tab-1')!.destroyCalls, 0);
      assert.equal(docsByTab.get('tab-2')!.destroyCalls, 0);
      assert.equal(docsByTab.get('tab-4')!.destroyCalls, 0);

      await manager.releaseAll();
    }
  );

  await runTest(
    '5. Working copy reload / snapshot restore replaces bytes cleanly without corrupting other tabs',
    async () => {
      const docs: Array<ReturnType<typeof makeFakePdfDoc>> = [];
      const manager = new PdfTabDocumentManager(async (_bytes, tabId) => {
        const doc = makeFakePdfDoc(175, `${tabId}-v${docs.length + 1}`);
        docs.push(doc);
        return doc;
      });

      const v1 = new Uint8Array([1, 2, 3, 4]);
      const v2 = new Uint8Array([5, 6, 7, 8]); // Snapshot restore / working copy bytes changed
      const other = new Uint8Array([9, 10]);

      const first = await manager.acquireTab('tab-1', v1, 'big.pdf');
      const second = await manager.acquireTab('tab-2', other, 'other.pdf');
      assert.equal(docs.length, 2);

      // Force reload on tab-1 with new bytes
      const reloaded = await manager.acquireTab('tab-1', v2, 'big.pdf');
      assert.notEqual(reloaded.pdfDoc, first.pdfDoc);
      assert.equal(docs[0].destroyCalls, 1, 'Old tab-1 doc replaced and destroyed');
      assert.equal(docs[1].destroyCalls, 0, 'tab-2 doc untouched');
      assert.equal(manager.getTabEntry('tab-2')?.pdfDoc, second.pdfDoc);

      await manager.releaseAll();
    }
  );

  await runTest(
    '6. Watchdog timing, 3 retries with backoff, then Retry button fallback',
    () => {
      assert.equal(WATCHDOG_INITIAL_DELAY_MS, 1500);
      assert.equal(WATCHDOG_MAX_RETRIES, 3);

      const b0 = computeWatchdogBackoffMs(0);
      const b1 = computeWatchdogBackoffMs(1);
      const b2 = computeWatchdogBackoffMs(2);
      assert.equal(b0, 1500);
      assert.ok(b1 > b0, 'Retry 2 backoff increases');
      assert.ok(b2 > b1, 'Retry 3 backoff increases');

      assert.equal(shouldTriggerWatchdogRetry(0, true, false), true);
      assert.equal(shouldTriggerWatchdogRetry(2, true, false), true);
      assert.equal(shouldTriggerWatchdogRetry(3, true, false), false, 'Stop auto-retry after 3 tries -> show Retry button');
      assert.equal(shouldTriggerWatchdogRetry(0, false, false), false, 'Do not retry offscreen pages');
      assert.equal(shouldTriggerWatchdogRetry(0, true, true), false, 'Do not retry ready pages');
    }
  );

  await runTest(
    '7. Diagnostics store records render errors with timestamp, tab name, page number, and reason',
    () => {
      renderDiagnostics.clear();
      renderDiagnostics.log({
        tabId: 'tab-1',
        tabName: 'Biology-175p.pdf',
        pageNumber: 42,
        reason: 'Watchdog timeout after 1500ms',
        attempt: 1,
      });
      renderDiagnostics.log({
        tabId: 'tab-1',
        tabName: 'Biology-175p.pdf',
        pageNumber: 42,
        reason: 'Canvas context lost',
        attempt: 2,
      });

      const logs = renderDiagnostics.getEntries();
      assert.equal(logs.length, 2);
      assert.equal(logs[0].tabName, 'Biology-175p.pdf');
      assert.equal(logs[0].pageNumber, 42);
      assert.ok(logs[0].timestamp > 0);
      assert.ok(logs[0].reason.includes('Canvas context lost'), 'Newest log first');
      assert.ok(logs[1].reason.includes('Watchdog timeout'), 'Older log second');
      renderDiagnostics.clear();
      assert.equal(renderDiagnostics.getEntries().length, 0);
    }
  );

  await runTest(
    '8. 175-page fast scroll across 25%-400% zoom: every visible page completes well under 2s',
    async () => {
      const queue = new PdfRenderQueue(2);
      const zooms = [0.25, 0.4, 1.0, 2.5, 4.0];

      for (const z of zooms) {
        const layout = computeContinuousLayout({
          numPages: 175,
          scale: z,
          defaultSize: {width: 595, height: 842},
          gapPx: 28,
        });
        // Jump to 3 scroll positions: top, middle, near end
        for (const scrollRatio of [0, 0.48, 0.92]) {
          const scrollTop = Math.floor(layout.totalHeight * scrollRatio);
          const win = computeVisibleWindow(layout, scrollTop, 900, 1);
          const visiblePages: number[] = [];
          for (let p = win.firstVisiblePage; p <= win.lastVisiblePage; p++) {
            visiblePages.push(p);
          }
          assert.ok(visiblePages.length >= 1, `Zoom ${z * 100}% must resolve visible pages`);

          const keep = new Set(visiblePages.map((p) => `${z}-${p}`));
          queue.cancelAllExcept(keep);

          const start = Date.now();
          const donePages = new Set<number>();
          await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(
              () =>
                reject(
                  new Error(
                    `Placeholder remained > 2s at zoom ${z * 100}%! Missing: ${visiblePages
                      .filter((p) => !donePages.has(p))
                      .join(',')}`
                  )
                ),
              1800
            );
            for (const p of visiblePages) {
              queue.enqueue(`${z}-${p}`, p, async (sig) => {
                if (sig.cancelled) return;
                await new Promise((r) => setTimeout(r, 3));
                donePages.add(p);
                if (donePages.size === visiblePages.length) {
                  clearTimeout(timer);
                  resolve();
                }
              });
            }
          });
          assert.ok(Date.now() - start < 1800);
        }
      }
    }
  );

  await runTest(
    '9. Source wiring: PdfPageCanvas watchdog + Retry button, PdfReader per-tab manager, Settings Diagnostics UI',
    () => {
      const canvasSrc = fs.readFileSync(
        path.resolve('src/components/PdfPageCanvas.tsx'),
        'utf8'
      );
      const readerSrc = fs.readFileSync(
        path.resolve('src/components/PdfReader.tsx'),
        'utf8'
      );
      const drawerSrc = fs.readFileSync(
        path.resolve('src/components/FilesDrawer.tsx'),
        'utf8'
      );

      assert.ok(
        canvasSrc.includes('WATCHDOG_INITIAL_DELAY_MS') || canvasSrc.includes('computeWatchdogBackoffMs'),
        'PdfPageCanvas must run render watchdog'
      );
      assert.ok(
        canvasSrc.includes('Retry') && canvasSrc.includes('retryCount'),
        'PdfPageCanvas must render a Retry button after 3 failed attempts'
      );
      assert.ok(
        readerSrc.includes('pdfTabDocumentManager'),
        'PdfReader must use per-tab pdfTabDocumentManager'
      );
      assert.ok(
        readerSrc.includes('visibilitychange') && readerSrc.includes('focus'),
        'PdfReader must re-trigger unready visible pages on visibilitychange and focus'
      );
      assert.ok(
        drawerSrc.includes('Diagnostics') &&
          drawerSrc.includes('Re-render all pages') &&
          drawerSrc.includes('Reload document'),
        'Settings must include Diagnostics with Re-render all pages and Reload document buttons'
      );
    }
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
