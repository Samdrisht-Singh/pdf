import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type {PdfAnnotation, StructuredTableData} from '../src/types/document';
import {
  normalizeRange,
  getSelectedCells,
  selectCellRange,
  extendSelectionByArrow,
  toggleCtrlCell,
  selectRowHeader,
  selectColHeader,
  selectHeaderRange,
  selectAllTableCells,
  applyFormatToSelection,
  clearSelectedCells,
  copySelectionToClipboardData,
  cutSelection,
  pasteClipboardIntoTable,
  insertRowsAtSelection,
  deleteSelectedRows,
  insertColsAtSelection,
  deleteSelectedCols,
  resizeSelectedColumns,
  equalizeColumnWidths,
  sortTableBySelectedColumn,
  fillSelectionDown,
  fillSelectionRight,
  reorderTableRows,
  reorderTableCols,
  applyTableStylePreset,
  TABLE_STYLE_PRESETS,
  TableUndoHistory,
  type TableSelectionState,
} from '../src/engines/tableSelectionEngine';
import {
  hitTestMarqueeTextItems,
  formatSelectedLineCount,
  buildContinuousTextBuffer,
  applyContinuousBufferEdits,
  applyBulkFormatToAnnotations,
  applyBulkMoveToAnnotations,
  planBulkDeleteTextItems,
  type SelectableTextBlockLike,
} from '../src/engines/textMultiSelectEngine';
import {
  detectKeyboardLockSupport,
  isTabCloseShortcut,
  isReopenClosedTabShortcut,
  pushRecentlyClosedTab,
  popRecentlyClosedTab,
  decideTabCloseAction,
  shouldWarnBeforeUnload,
  type RecentlyClosedTabEntry,
} from '../src/engines/tabCloseEngine';
import {TOOL_FINDER_REGISTRY} from '../src/engines/toolFinderEngine';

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

function makeSampleTable(): StructuredTableData {
  return {
    id: 'tbl-1',
    hasHeaderRow: true,
    rows: [
      [{text: 'Item', bold: true}, {text: 'Qty', bold: true}, {text: 'Price', bold: true}, {text: 'Total', bold: true}],
      [{text: 'Pen'}, {text: '2'}, {text: '10'}, {text: '=B2*C2'}],
      [{text: 'Book'}, {text: '5'}, {text: '50'}, {text: '=B3*C3'}],
      [{text: 'Scale'}, {text: '1'}, {text: '20'}, {text: '=B4*C4'}],
    ],
    colWidths: [0.35, 0.2, 0.2, 0.25],
    cellPaddingPx: 6,
  };
}

async function main() {
  console.log('\n=== Table Editor, Multi-Line Text Selection & Close Tab Tests ===\n');

  // ==================== PART 1: TABLE EDITOR ====================
  await runTest(
    '1. Table selection: drag range, Shift+click, Shift+arrows, Ctrl+click, headers, Ctrl+A',
    () => {
      const tbl = makeSampleTable();
      // Drag range (1,0) -> (2,2)
      let sel: TableSelectionState = selectCellRange({row: 1, col: 0}, {row: 2, col: 2});
      assert.deepEqual(normalizeRange(sel.range!), {r1: 1, c1: 0, r2: 2, c2: 2});
      assert.equal(getSelectedCells(sel, tbl).length, 6);

      // Shift+ArrowDown extends range to row 3
      sel = extendSelectionByArrow(sel, 'ArrowDown', tbl);
      assert.deepEqual(normalizeRange(sel.range!), {r1: 1, c1: 0, r2: 3, c2: 2});
      assert.equal(getSelectedCells(sel, tbl).length, 9);

      // Ctrl+Click adds non-contiguous cell (0,3)
      sel = toggleCtrlCell(sel, {row: 0, col: 3});
      assert.equal(getSelectedCells(sel, tbl).length, 10);
      // Ctrl+Click again removes it
      sel = toggleCtrlCell(sel, {row: 0, col: 3});
      assert.equal(getSelectedCells(sel, tbl).length, 9);

      // Click column header 1 -> selects entire col 1 (4 cells)
      const colSel = selectColHeader(1, tbl);
      assert.equal(getSelectedCells(colSel, tbl).length, 4);

      // Drag across row headers 1..3 -> selects 3 full rows (12 cells)
      const rowRangeSel = selectHeaderRange('row', 1, 3, tbl);
      assert.equal(getSelectedCells(rowRangeSel, tbl).length, 12);

      // Ctrl+A selects all 16 cells
      const allSel = selectAllTableCells(tbl);
      assert.equal(getSelectedCells(allSel, tbl).length, 16);
    }
  );

  await runTest(
    '2. Table bulk format, clear (Delete/Backspace), copy, cut, paste from Excel HTML & TSV',
    () => {
      let tbl = makeSampleTable();
      const sel = selectCellRange({row: 1, col: 1}, {row: 2, col: 2});

      tbl = applyFormatToSelection(tbl, sel, {
        bold: true,
        italic: true,
        underline: true,
        textColor: '#1E40AF',
        bgColor: '#DBEAFE',
        align: 'right',
        wrapText: true,
        numberFormat: 'currency-inr',
      });
      assert.equal(tbl.rows[1][1].bold, true);
      assert.equal(tbl.rows[2][2].bgColor, '#DBEAFE');
      assert.equal(tbl.rows[2][2].numberFormat, 'currency-inr');
      assert.equal(tbl.rows[3][1].bold, undefined, 'Unselected cell untouched');

      // Copy selection -> TSV + HTML
      const clip = copySelectionToClipboardData(tbl, sel);
      assert.equal(clip.tsv, '2\t10\n5\t50');
      assert.ok(clip.html.includes('<table>') && clip.html.includes('<td>50</td>'));

      // Cut clears selected cells and returns clipboard data
      const cutRes = cutSelection(tbl, sel);
      assert.equal(cutRes.table.rows[1][1].text, '');
      assert.equal(cutRes.table.rows[2][2].text, '');
      assert.equal(cutRes.clipboard.tsv, '2\t10\n5\t50');

      // Paste from Excel HTML table at (1,1)
      const excelHtml =
        '<html><body><table><tr><td><b>9</b></td><td><i>99</i></td></tr><tr><td>11</td><td>110</td></tr></table></body></html>';
      const pasted = pasteClipboardIntoTable(cutRes.table, {row: 1, col: 1}, {html: excelHtml, text: ''});
      assert.equal(pasted.rows[1][1].text, '9');
      assert.equal(pasted.rows[1][2].text, '99');
      assert.equal(pasted.rows[2][1].text, '11');
      assert.equal(pasted.rows[2][2].text, '110');

      // Delete / Backspace clears selected cells
      const cleared = clearSelectedCells(pasted, sel);
      assert.equal(cleared.rows[1][1].text, '');
      assert.equal(cleared.rows[2][2].text, '');
      assert.equal(cleared.rows[3][2].text, '20', 'Unselected row stays intact');
    }
  );

  await runTest(
    '3. Table multi-row/col insert & delete, multi-col resize, equal-width, sort by selected col',
    () => {
      let tbl = makeSampleTable();
      // Select 2 rows (1..2) and insert 2 rows below
      const twoRows = selectHeaderRange('row', 1, 2, tbl);
      tbl = insertRowsAtSelection(tbl, twoRows, 'below');
      assert.equal(tbl.rows.length, 6);

      // Delete those 2 inserted rows (3..4)
      tbl = deleteSelectedRows(tbl, selectHeaderRange('row', 3, 4, tbl));
      assert.equal(tbl.rows.length, 4);

      // Select 2 cols (1..2) and insert 2 cols right
      tbl = insertColsAtSelection(tbl, selectHeaderRange('col', 1, 2, tbl), 'right');
      assert.equal(tbl.rows[0].length, 6);

      // Delete 2 cols (3..4)
      tbl = deleteSelectedCols(tbl, selectHeaderRange('col', 3, 4, tbl));
      assert.equal(tbl.rows[0].length, 4);

      // Resize selected cols 1 & 2 together by +0.05 each
      const resized = resizeSelectedColumns(tbl, selectHeaderRange('col', 1, 2, tbl), 0.05);
      const sum = resized.colWidths!.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 0.001, 'Normalized widths sum to 1');
      assert.ok(resized.colWidths![1] > tbl.colWidths![1]);

      // Equal-width columns
      const equalized = equalizeColumnWidths(resized);
      for (const w of equalized.colWidths!) {
        assert.ok(Math.abs(w - 0.25) < 0.001);
      }

      // Sort by Price col (col 2) descending
      const sorted = sortTableBySelectedColumn(tbl, selectColHeader(2, tbl), 'desc');
      assert.equal(sorted.rows[0][0].text, 'Item', 'Header row preserved');
      assert.equal(sorted.rows[1][0].text, 'Book', 'Highest price 50 first');
      assert.equal(sorted.rows[2][0].text, 'Scale', 'Second price 20');
      assert.equal(sorted.rows[3][0].text, 'Pen', 'Lowest price 10');
    }
  );

  await runTest(
    '4. Table fill down & fill right (series + formula shifting), row/col drag-reorder, styles, undo/redo',
    () => {
      const tbl: StructuredTableData = {
        id: 'tbl-fill',
        hasHeaderRow: true,
        rows: [
          [{text: 'N'}, {text: 'Val'}, {text: 'Formula'}, {text: ''}],
          [{text: '1'}, {text: '10'}, {text: '=B2*2'}, {text: ''}],
          [{text: '2'}, {text: '20'}, {text: ''}, {text: ''}],
          [{text: ''}, {text: ''}, {text: ''}, {text: ''}],
          [{text: ''}, {text: ''}, {text: ''}, {text: ''}],
        ],
      };

      // Fill down numeric series (1, 2) -> (3, 4)
      const filledSeries = fillSelectionDown(tbl, {r1: 1, c1: 0, r2: 2, c2: 0}, 4);
      assert.equal(filledSeries.rows[3][0].text, '3');
      assert.equal(filledSeries.rows[4][0].text, '4');

      // Fill down formula =B2*2 -> =B3*2, =B4*2, =B5*2
      const filledFormula = fillSelectionDown(filledSeries, {r1: 1, c1: 2, r2: 1, c2: 2}, 4);
      assert.equal(filledFormula.rows[2][2].text, '=B3*2');
      assert.equal(filledFormula.rows[3][2].text, '=B4*2');
      assert.equal(filledFormula.rows[4][2].text, '=B5*2');

      // Fill right from col 2 to col 3 -> shifts col ref B -> C
      const filledRight = fillSelectionRight(filledFormula, {r1: 1, c1: 2, r2: 2, c2: 2}, 3);
      assert.equal(filledRight.rows[1][3].text, '=C2*2');
      assert.equal(filledRight.rows[2][3].text, '=C3*2');

      // Reorder rows (move row 1 down to row 3)
      const rowMoved = reorderTableRows(filledRight, 1, 3);
      assert.equal(rowMoved.rows[3][0].text, '1');
      assert.equal(rowMoved.rows[1][0].text, '2');

      // Reorder cols (move col 0 to col 2)
      const colMoved = reorderTableCols(rowMoved, 0, 2);
      assert.equal(colMoved.rows[0][2].text, 'N');

      // Table style presets + banded rows + freeze header
      assert.ok(TABLE_STYLE_PRESETS.length >= 5);
      const styled = applyTableStylePreset(colMoved, 'academic-navy');
      assert.equal(styled.tableStyleId, 'academic-navy');
      assert.equal(styled.bandedRows, true);

      // Undo / Redo history
      const hist = new TableUndoHistory(tbl);
      hist.push(filledSeries);
      hist.push(styled);
      assert.equal(hist.canUndo(), true);
      const u1 = hist.undo();
      assert.equal(u1?.rows[3][0].text, '3');
      assert.equal(u1?.tableStyleId, undefined);
      const r1 = hist.redo();
      assert.equal(r1?.tableStyleId, 'academic-navy');
    }
  );

  await runTest(
    '5. Large 40x12 table (480 cells) operations stay fast (< 50ms)',
    () => {
      const large: StructuredTableData = {
        id: 'large-tbl',
        hasHeaderRow: true,
        rows: Array.from({length: 40}, (_, r) =>
          Array.from({length: 12}, (_, c) => ({
            text: r === 0 ? `Col ${c + 1}` : String((r * 13 + c * 7) % 100),
          }))
        ),
      };
      const t0 = performance.now();
      const allSel = selectAllTableCells(large);
      const formatted = applyFormatToSelection(large, allSel, {bold: true, align: 'center'});
      const sorted = sortTableBySelectedColumn(formatted, selectColHeader(3, formatted), 'asc');
      const clip = copySelectionToClipboardData(sorted, allSel);
      const elapsed = performance.now() - t0;
      assert.ok(clip.tsv.length > 500);
      assert.ok(elapsed < 50, `Expected <50ms for 480-cell bulk ops, got ${elapsed.toFixed(1)}ms`);
    }
  );

  // ==================== PART 2: EDIT TEXT MULTI-LINE & MARQUEE ====================
  await runTest(
    '6. Marquee selection hits both annotations and PDF paragraph blocks + count label',
    () => {
      const anns: PdfAnnotation[] = [
        {
          id: 't1',
          pageNumber: 1,
          tool: 'text',
          x: 0.1,
          y: 0.1,
          w: 0.4,
          h: 0.04,
          color: '#111111',
          strokeWidth: 1,
          text: 'Line one',
          createdAt: 1,
        },
        {
          id: 't2',
          pageNumber: 1,
          tool: 'textEdit',
          x: 0.1,
          y: 0.16,
          w: 0.4,
          h: 0.04,
          color: '#111111',
          strokeWidth: 1,
          text: 'Line two',
          createdAt: 2,
        },
        {
          id: 't3',
          pageNumber: 1,
          tool: 'text',
          x: 0.1,
          y: 0.8,
          w: 0.4,
          h: 0.04,
          color: '#111111',
          strokeWidth: 1,
          text: 'Far bottom line',
          createdAt: 3,
        },
      ];
      const blocks: SelectableTextBlockLike[] = [
        {
          id: 'pb-1',
          text: 'Original PDF paragraph\nsecond line',
          lineCount: 2,
          normBox: {x: 0.1, y: 0.22, w: 0.45, h: 0.08},
        },
      ];

      const hits = hitTestMarqueeTextItems(
        {x: 0.05, y: 0.08, w: 0.55, h: 0.26},
        anns,
        blocks
      );
      assert.deepEqual(hits.annotationIds, ['t1', 't2']);
      assert.deepEqual(hits.paragraphBlockIds, ['pb-1']);
      assert.equal(hits.totalLines, 4); // 1 + 1 + 2 lines
      assert.equal(formatSelectedLineCount(hits.totalLines), '4 lines selected');
      assert.equal(formatSelectedLineCount(1), '1 line selected');
    }
  );

  await runTest(
    '7. Continuous multi-line editor merges lines, applies bulk delete/replace/format/move cleanly',
    () => {
      const anns: PdfAnnotation[] = [
        {
          id: 'a1',
          pageNumber: 1,
          tool: 'textEdit',
          x: 0.1,
          y: 0.1,
          w: 0.5,
          h: 0.04,
          color: '#111111',
          strokeWidth: 1,
          text: 'First paragraph line',
          createdAt: 1,
        },
        {
          id: 'a2',
          pageNumber: 1,
          tool: 'textEdit',
          x: 0.1,
          y: 0.16,
          w: 0.5,
          h: 0.04,
          color: '#111111',
          strokeWidth: 1,
          text: 'Second paragraph line',
          createdAt: 2,
        },
        {
          id: 'a3',
          pageNumber: 1,
          tool: 'text',
          x: 0.1,
          y: 0.22,
          w: 0.5,
          h: 0.04,
          color: '#111111',
          strokeWidth: 1,
          text: 'Third custom line',
          createdAt: 3,
        },
      ];

      const buf = buildContinuousTextBuffer(anns);
      assert.equal(buf.joinedText, 'First paragraph line\nSecond paragraph line\nThird custom line');

      // User selects lines 2 & 3 and deletes them in one keystroke
      const edits = applyContinuousBufferEdits(anns, 'First paragraph line');
      assert.equal(edits.updates.find((u) => u.id === 'a1')?.patch.text, 'First paragraph line');
      assert.deepEqual(edits.deleteIds.sort(), ['a2', 'a3']);

      // Bulk format & move
      const formatted = applyBulkFormatToAnnotations(anns, ['a1', 'a3'], {
        isBold: true,
        color: '#D93025',
        fontSize: 16,
      });
      assert.equal(formatted[0].isBold, true);
      assert.equal(formatted[0].color, '#D93025');
      assert.equal(formatted[1].isBold, undefined);
      assert.equal(formatted[2].fontSize, 16);

      const moved = applyBulkMoveToAnnotations(anns, ['a1', 'a2'], 0.05, 0.03);
      assert.ok(Math.abs(moved[0].x - 0.15) < 0.0001);
      assert.ok(Math.abs(moved[1].y - 0.19) < 0.0001);
      assert.ok(Math.abs(moved[2].x - 0.1) < 0.0001);

      // Plan bulk delete: removes cover patches (deleted: true for textEdit, drops custom text) in 1 step
      const delPlan = planBulkDeleteTextItems(anns, ['a1', 'a2', 'a3']);
      assert.equal(delPlan.removedCustomCount, 1);
      assert.equal(delPlan.clearedPdfBlockCount, 2);
      assert.equal(delPlan.shouldCreateSafetyCheckpoint, true);
    }
  );

  // ==================== PART 3: CLOSE TAB & KEYBOARD LOCK ====================
  await runTest(
    '8. Keyboard Lock API capability detection is honest for fullscreen, PWA, and normal browser tab',
    () => {
      const regularBrowser = detectKeyboardLockSupport({
        hasKeyboardLockApi: true,
        isFullscreen: false,
        isStandalonePwa: false,
      });
      assert.equal(regularBrowser.ctrlWInterceptable, false);
      assert.equal(regularBrowser.mode, 'browser-reserved');
      assert.ok(regularBrowser.notice.includes('Alt+W'));

      const chromiumFullscreen = detectKeyboardLockSupport({
        hasKeyboardLockApi: true,
        isFullscreen: true,
        isStandalonePwa: false,
      });
      assert.equal(chromiumFullscreen.ctrlWInterceptable, true);
      assert.equal(chromiumFullscreen.mode, 'locked-fullscreen');

      const installedPwa = detectKeyboardLockSupport({
        hasKeyboardLockApi: true,
        isFullscreen: false,
        isStandalonePwa: true,
      });
      assert.equal(installedPwa.ctrlWInterceptable, true);
      assert.equal(installedPwa.mode, 'standalone-pwa');

      const firefoxNoApi = detectKeyboardLockSupport({
        hasKeyboardLockApi: false,
        isFullscreen: true,
        isStandalonePwa: false,
      });
      assert.equal(firefoxNoApi.ctrlWInterceptable, false);
      assert.equal(firefoxNoApi.mode, 'browser-reserved');
    }
  );

  await runTest(
    '9. Close shortcuts (Alt+W, Ctrl+Alt+W, locked Ctrl+W), Reopen (Alt+Shift+T), Recently closed stack',
    () => {
      assert.equal(
        isTabCloseShortcut({key: 'w', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false}, false),
        true
      );
      assert.equal(
        isTabCloseShortcut({key: 'W', altKey: true, ctrlKey: true, metaKey: false, shiftKey: false}, false),
        true
      );
      // Plain Ctrl+W is NOT claimed unless Keyboard Lock / standalone PWA is active
      assert.equal(
        isTabCloseShortcut({key: 'w', altKey: false, ctrlKey: true, metaKey: false, shiftKey: false}, false),
        false
      );
      assert.equal(
        isTabCloseShortcut({key: 'w', altKey: false, ctrlKey: true, metaKey: false, shiftKey: false}, true),
        true
      );
      assert.equal(
        isReopenClosedTabShortcut({key: 'T', altKey: true, shiftKey: true, ctrlKey: false, metaKey: false}),
        true
      );

      let list: RecentlyClosedTabEntry[] = [];
      list = pushRecentlyClosedTab(list, {
        id: 't1',
        name: 'Chapter1.pdf',
        currentPage: 12,
        zoom: 1.25,
        closedAt: 1000,
        byteLength: 5000,
      });
      list = pushRecentlyClosedTab(list, {
        id: 't2',
        name: 'Chapter2.pdf',
        currentPage: 5,
        zoom: 1.0,
        closedAt: 2000,
        byteLength: 8000,
      });
      assert.equal(list[0].name, 'Chapter2.pdf');

      const popped = popRecentlyClosedTab(list);
      assert.equal(popped.entry?.name, 'Chapter2.pdf');
      assert.equal(popped.remaining.length, 1);
      assert.equal(popped.remaining[0].name, 'Chapter1.pdf');
    }
  );

  await runTest(
    '10. Close decision flow (flush first, prompt ONLY on failure) & beforeunload only when dirty',
    async () => {
      // Clean tab -> close immediately without flushing or prompting
      let flushCalls = 0;
      const cleanDecision = await decideTabCloseAction(false, async () => {
        flushCalls++;
        return true;
      });
      assert.equal(cleanDecision, 'close-now');
      assert.equal(flushCalls, 0);

      // Dirty tab with successful autosave flush -> close without prompt
      const flushedDecision = await decideTabCloseAction(true, async () => {
        flushCalls++;
        return true;
      });
      assert.equal(flushedDecision, 'close-now');
      assert.equal(flushCalls, 1);

      // Dirty tab where autosave flush FAILS -> prompt Save / Don't save
      const failedFlushDecision = await decideTabCloseAction(true, async () => false);
      assert.equal(failedFlushDecision, 'prompt-save-or-discard');

      // beforeunload warns ONLY when unsaved changes exist
      assert.equal(shouldWarnBeforeUnload([{isDirty: false, hasUnsavedEdits: false}]), false);
      assert.equal(shouldWarnBeforeUnload([{isDirty: true, hasUnsavedEdits: false}]), true);
      assert.equal(shouldWarnBeforeUnload([{isDirty: false, hasUnsavedEdits: true}]), true);
    }
  );

  await runTest(
    '11. Tool Finder & Keyboard Shortcuts Modal include Alt+W, Ctrl+Alt+W, Alt+Shift+T, Ctrl+W note',
    () => {
      const closeTool = TOOL_FINDER_REGISTRY.find((t) => t.id === 'close-current-tab');
      const reopenTool = TOOL_FINDER_REGISTRY.find((t) => t.id === 'reopen-closed-tab');
      assert.ok(closeTool, 'Tool Finder must include close-current-tab');
      assert.ok(closeTool.shortcut?.includes('Alt+W'));
      assert.ok(reopenTool, 'Tool Finder must include reopen-closed-tab');
      assert.ok(reopenTool.shortcut?.includes('Alt+Shift+T'));

      const shortcutsSrc = fs.readFileSync(
        path.resolve('src/components/KeyboardShortcutsModal.tsx'),
        'utf8'
      );
      assert.ok(shortcutsSrc.includes("['Alt', 'W']"), 'Shortcuts modal must list Alt + W');
      assert.ok(
        shortcutsSrc.includes("['Ctrl', 'Alt', 'W']"),
        'Shortcuts modal must list Ctrl + Alt + W'
      );
      assert.ok(
        shortcutsSrc.includes("['Alt', 'Shift', 'T']"),
        'Shortcuts modal must list Alt + Shift + T'
      );
      assert.ok(
        shortcutsSrc.includes("['Ctrl', 'W']") && shortcutsSrc.includes('browser-reserved'),
        'Shortcuts modal must include honest Ctrl+W note'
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
