/**
 * Run B Verification Test Suite (TDD):
 * B1 — Edit-text overlap after inserting/deleting pages or deleting edits:
 *      stable pageIds, delete page removes its edits/patches/shifts,
 *      delete edit reverses shifts, Repair layout, Orphan edits detection, PDF export clean.
 * B2 — Dynamic highlighter toolbar dots:
 *      LRU unpinned replacement, pin protection, 4/5/6 dot count, replace/remove/reset,
 *      drag reorder, synced across desktop toolbar, selection popup, and mobile bar.
 * B3 — Folders persistence:
 *      files & notebooks moved into folders NEVER jump back to All Files after reopen,
 *      edit/autosave, re-upload, snapshot restore, or JSON backup/restore; confirmation before folder delete.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, PageSizes, StandardFonts} from '@cantoo/pdf-lib';

import {
  __resetInMemoryVaultForTests,
  createFolder,
  deleteFolder,
  listFolders,
  listVaultFiles,
  moveVaultFiles,
  registerPdfInVault,
  saveVaultFile,
} from '../src/engines/vaultDb';
import {
  DEFAULT_HIGHLIGHTER_SETTINGS,
  loadHighlighterSettings,
  saveHighlighterSettings,
} from '../src/engines/highlighterPaletteEngine';
import {
  exportWorkingCopiesBackupJson,
  importWorkingCopiesBackupJson,
  resolveWorkingCopyForPdf,
  saveWorkingCopyPatch,
  createWorkingCopySnapshot,
  restoreWorkingCopySnapshot,
  computePdfSha256,
  __resetInMemoryWorkingCopiesForTests,
} from '../src/engines/workingCopyDb';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import type {PdfAnnotation, OriginalPageReflowShift} from '../src/types/document';

const ROOT = process.cwd();

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(
      `        ${err instanceof Error ? err.message : String(err)}`
    );
    failed++;
  }
}

async function makeTwoPagePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage(PageSizes.A4);
  p1.drawText('Original Page 1 Heading', {x: 50, y: 760, size: 18, font});
  const p2 = doc.addPage(PageSizes.A4);
  p2.drawText('Original Page 2 Body', {x: 50, y: 760, size: 14, font});
  return doc.save();
}

async function main() {
  console.log(
    'Running Run B verification tests (B1 Overlap/PageIDs, B2 Highlighter Dots, B3 Folders)...'
  );

  // =========================================================================
  // B1: STABLE PAGE IDs, DELETE PAGE/EDIT SHIFT REVERSAL, REPAIR & ORPHANS
  // =========================================================================
  await runTest(
    'B1.1 pageIdentityEngine ties edits/shifts to stable pageIds and cleanly handles insert-before-p1 then delete-p1',
    async () => {
      const enginePath = path.join(ROOT, 'src/engines/pageIdentityEngine.ts');
      assert.ok(
        fs.existsSync(enginePath),
        'Expected src/engines/pageIdentityEngine.ts to exist'
      );
      const mod = await import('../src/engines/pageIdentityEngine');
      assert.equal(typeof mod.ensureDocumentPageIds, 'function');
      assert.equal(typeof mod.applyPageInsertToDocumentState, 'function');
      assert.equal(typeof mod.applyPageDeleteToDocumentState, 'function');
      assert.equal(typeof mod.recomputeShiftsFromCurrentEdits, 'function');
      assert.equal(typeof mod.repairPageLayout, 'function');
      assert.equal(typeof mod.findOrphanEdits, 'function');

      // Start with 2 original pages
      const initialIds = mod.ensureDocumentPageIds(undefined, 2);
      assert.equal(initialIds.length, 2);
      const origPage1Id = initialIds[0];
      const origPage2Id = initialIds[1];

      // Step 1: Insert 1 page BEFORE page 1 (insertAfterPage = 0)
      const afterInsert = mod.applyPageInsertToDocumentState(
        {
          pageIds: initialIds,
          annotations: [],
          pageReflowShifts: {},
          stylusStrokes: [],
          bookmarks: [1],
          templateInstances: [],
        },
        0,
        1
      );
      assert.equal(afterInsert.pageIds.length, 3);
      assert.equal(afterInsert.pageIds[1], origPage1Id);
      assert.equal(afterInsert.pageIds[2], origPage2Id);
      const insertedPageId = afterInsert.pageIds[0];
      assert.notEqual(insertedPageId, origPage1Id);
      assert.deepEqual(afterInsert.bookmarks, [2]);

      // Step 2: Add Edit Text + shift on inserted page (now p.1) AND on following page (now p.2, origPage1Id)
      const anns: PdfAnnotation[] = [
        {
          id: 'edit-on-inserted',
          pageNumber: 1,
          pageId: insertedPageId,
          tool: 'textEdit',
          text: 'Temporary text on inserted page',
          x: 0.1,
          y: 0.1,
          w: 0.5,
          h: 0.05,
          color: '#111111',
          coverBgColor: '#FFFFFF',
          strokeWidth: 1,
          createdAt: 1,
        },
        {
          id: 'edit-on-following',
          pageNumber: 2,
          pageId: origPage1Id,
          tool: 'textEdit',
          text: 'Real heading edit on original page 1',
          x: 0.1,
          y: 0.12,
          w: 0.6,
          h: 0.05,
          color: '#111111',
          coverBgColor: '#FFFFFF',
          strokeWidth: 1,
          createdAt: 2,
        },
      ];
      const shifts: Record<number, OriginalPageReflowShift[]> = {
        1: [
          {
            sourceId: 'edit-on-inserted',
            pageId: insertedPageId,
            anchorY: 0.15,
            deltaYNorm: 0.12,
            gapFillColor: '#FFFFFF',
          },
        ],
        2: [
          {
            sourceId: 'edit-on-following',
            pageId: origPage1Id,
            anchorY: 0.17,
            deltaYNorm: 0.04,
            gapFillColor: '#FFFFFF',
          },
        ],
      };

      // Step 3: Delete the inserted page (page 1)
      const afterDelete = mod.applyPageDeleteToDocumentState(
        {
          pageIds: afterInsert.pageIds,
          annotations: anns,
          pageReflowShifts: shifts,
          stylusStrokes: [],
          bookmarks: afterInsert.bookmarks,
          templateInstances: [],
        },
        [1]
      );

      // Verify: inserted page's edit & cover patch & shift are COMPLETELY GONE!
      assert.equal(afterDelete.pageIds.length, 2);
      assert.equal(afterDelete.pageIds[0], origPage1Id);
      assert.equal(afterDelete.annotations.length, 1);
      assert.equal(afterDelete.annotations[0].id, 'edit-on-following');
      assert.equal(afterDelete.annotations[0].pageNumber, 1);
      assert.equal(afterDelete.annotations[0].pageId, origPage1Id);

      // Shifts on page 1 must belong ONLY to edit-on-following (delta 0.04), NEVER edit-on-inserted (0.12)!
      assert.equal(afterDelete.pageReflowShifts[1]?.length, 1);
      assert.equal(
        afterDelete.pageReflowShifts[1]?.[0].sourceId,
        'edit-on-following'
      );
      assert.equal(afterDelete.pageReflowShifts[2], undefined);
      assert.deepEqual(afterDelete.bookmarks, [1]);

      // Step 4: Delete only the added text edit -> its shift must immediately reverse (empty)
      const shiftsAfterEditDelete = mod.recomputeShiftsFromCurrentEdits(
        [],
        afterDelete.pageReflowShifts[1]
      );
      assert.equal(shiftsAfterEditDelete.length, 0);

      // Step 5: PDF export with remaining annotations succeeds cleanly
      const basePdf = await makeTwoPagePdfBytes();
      const exported = await bakeAnnotationsToPdf(basePdf, afterDelete.annotations, {
        pageReflowShifts: afterDelete.pageReflowShifts,
      });
      assert.ok(exported.byteLength > 0);
    }
  );

  await runTest(
    'B1.2 Repair layout & Orphan edits detect stale pageIds/shifts and rebuild clean state',
    async () => {
      const mod = await import('../src/engines/pageIdentityEngine');
      const pageIds = ['pg-a', 'pg-b'];
      const dirtyAnns: PdfAnnotation[] = [
        {
          id: 'good-edit',
          pageNumber: 1,
          pageId: 'pg-a',
          tool: 'textEdit',
          text: 'Valid edit',
          x: 0.1,
          y: 0.2,
          w: 0.4,
          h: 0.04,
          color: '#111111',
          coverBgColor: '#FFFFFF',
          strokeWidth: 1,
          createdAt: 1,
        },
        {
          id: 'orphan-deleted-page',
          pageNumber: 1,
          pageId: 'pg-deleted-long-ago',
          tool: 'textEdit',
          text: 'Ghost cover patch',
          x: 0.1,
          y: 0.2,
          w: 0.5,
          h: 0.15,
          color: '#111111',
          coverBgColor: '#FFFFFF',
          strokeWidth: 1,
          createdAt: 2,
        },
        {
          id: 'orphan-oob',
          pageNumber: 9,
          tool: 'text',
          text: 'Out of bounds edit',
          x: 0.1,
          y: 0.2,
          w: 0.3,
          h: 0.04,
          color: '#111111',
          strokeWidth: 1,
          createdAt: 3,
        },
      ];
      const dirtyShifts: Record<number, OriginalPageReflowShift[]> = {
        1: [
          {
            sourceId: 'deleted-edit-id',
            anchorY: 0.1,
            deltaYNorm: 0.2,
            gapFillColor: '#FFFFFF',
          },
          {
            sourceId: 'good-edit',
            pageId: 'pg-a',
            anchorY: 0.24,
            deltaYNorm: 0.03,
            gapFillColor: '#FFFFFF',
          },
        ],
      };

      const orphans = mod.findOrphanEdits(pageIds, 2, dirtyAnns, dirtyShifts);
      assert.ok(
        orphans.some((o) => o.id === 'orphan-deleted-page'),
        'Should detect edit with deleted pageId as orphan'
      );
      assert.ok(
        orphans.some((o) => o.id === 'orphan-oob'),
        'Should detect edit with out-of-bounds pageNumber as orphan'
      );
      assert.ok(
        orphans.some((o) => o.sourceId === 'deleted-edit-id'),
        'Should detect shift with missing sourceId as orphan'
      );

      const repaired = mod.repairPageLayout(1, pageIds, dirtyAnns, dirtyShifts);
      assert.ok(
        repaired.annotations.every((a) => a.id !== 'orphan-deleted-page'),
        'Repair layout must remove orphan edits on the page'
      );
      assert.equal(repaired.pageReflowShifts[1]?.length, 1);
      assert.equal(repaired.pageReflowShifts[1]?.[0].sourceId, 'good-edit');
    }
  );

  await runTest(
    'B1.3 UI wires Repair layout, Orphan edits in ChangesPanel, and clipped cover patches below edits',
    () => {
      const changesSrc = fs.readFileSync(
        path.join(ROOT, 'src/components/ChangesPanel.tsx'),
        'utf8'
      );
      assert.ok(
        changesSrc.includes('Orphan edits') &&
          changesSrc.includes('Repair layout'),
        'ChangesPanel must expose Orphan edits list and Repair layout button'
      );

      const annLayerSrc = fs.readFileSync(
        path.join(ROOT, 'src/components/AnnotationLayer.tsx'),
        'utf8'
      );
      assert.ok(
        annLayerSrc.includes('data-text-cover-patch="true"') &&
          annLayerSrc.includes("overflow: 'hidden'"),
        'AnnotationLayer cover patches must be clipped to their own line box and sit below active edits'
      );

      const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
      assert.ok(
        appSrc.includes('applyPageDeleteToDocumentState') &&
          appSrc.includes('applyPageInsertToDocumentState'),
        'App.tsx must use stable pageId insert/delete reconciliation'
      );
    }
  );

  // =========================================================================
  // B2: HIGHLIGHTER TOOLBAR DOTS (LRU, PIN, 4/5/6, REORDER, SYNCED)
  // =========================================================================
  await runTest(
    'B2.1 Picking any palette/custom colour replaces LRU unpinned dot immediately, respects Pin & 4/5/6 count',
    async () => {
      const mod = await import('../src/engines/highlighterPaletteEngine');
      assert.equal(typeof mod.selectHighlighterColorIntoToolbar, 'function');
      assert.equal(typeof mod.togglePinToolbarDot, 'function');
      assert.equal(typeof mod.setToolbarDotCount, 'function');
      assert.equal(typeof mod.reorderToolbarDots, 'function');
      assert.equal(typeof mod.replaceToolbarDotColor, 'function');
      assert.equal(typeof mod.removeToolbarDot, 'function');
      assert.equal(typeof mod.resetToolbarDotsToDefaults, 'function');

      let s = mod.resetToolbarDotsToDefaults(DEFAULT_HIGHLIGHTER_SETTINGS);
      assert.equal(s.toolbarDotCount, 4);
      assert.equal(s.toolbarDots.length, 4);
      assert.deepEqual(
        s.toolbarDots.map((d) => d.hex),
        ['#FDE047', '#86EFAC', '#F9A8D4', '#93C5FD']
      );

      // Pin dot 0 (yellow), use dot 1 (green) and dot 2 (pink) so dot 3 (blue) is LRU unpinned
      s = mod.togglePinToolbarDot(s, s.toolbarDots[0].id);
      assert.equal(s.toolbarDots[0].pinned, true);
      s = mod.selectHighlighterColorIntoToolbar(s, '#86EFAC', 100);
      s = mod.selectHighlighterColorIntoToolbar(s, '#F9A8D4', 200);

      // Pick Purple (#C4B5FD): must replace LRU unpinned dot (#93C5FD), NEVER pinned yellow or just-picked pink!
      s = mod.selectHighlighterColorIntoToolbar(s, '#C4B5FD', 300);
      assert.equal(s.toolbarDots[0].hex, '#FDE047'); // pinned protected
      assert.equal(s.toolbarDots[1].hex, '#86EFAC');
      assert.equal(s.toolbarDots[2].hex, '#F9A8D4');
      assert.equal(s.toolbarDots[3].hex, '#C4B5FD');

      // Expand to 6 dots
      s = mod.setToolbarDotCount(s, 6);
      assert.equal(s.toolbarDotCount, 6);
      assert.equal(s.toolbarDots.length, 6);

      // Reorder dot 3 -> index 1
      const movedHex = s.toolbarDots[3].hex;
      s = mod.reorderToolbarDots(s, 3, 1);
      assert.equal(s.toolbarDots[1].hex, movedHex);

      // Replace a dot colour explicitly
      s = mod.replaceToolbarDotColor(s, s.toolbarDots[2].id, '#FF55AA');
      assert.equal(s.toolbarDots[2].hex, '#FF55AA');

      // Remove a dot & reset to defaults
      const beforeLen = s.toolbarDots.length;
      s = mod.removeToolbarDot(s, s.toolbarDots[2].id);
      assert.equal(s.toolbarDots.length, beforeLen - 1);

      s = mod.resetToolbarDotsToDefaults(s);
      assert.equal(s.toolbarDots.length, 4);
      assert.deepEqual(
        s.toolbarDots.map((d) => d.hex),
        ['#FDE047', '#86EFAC', '#F9A8D4', '#93C5FD']
      );

      // Save & reload check
      saveHighlighterSettings(s);
      const loaded = loadHighlighterSettings();
      assert.equal(loaded.toolbarDots.length, 4);
    }
  );

  await runTest(
    'B2.2 Same dynamic HighlighterDotBar is wired into Desktop Toolbar, TextSelectionPopup, and MobileBottomBar',
    () => {
      const dotBarPath = path.join(ROOT, 'src/components/HighlighterDotBar.tsx');
      assert.ok(
        fs.existsSync(dotBarPath),
        'Expected shared src/components/HighlighterDotBar.tsx component'
      );
      const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
      const popupSrc = fs.readFileSync(
        path.join(ROOT, 'src/components/TextSelectionPopup.tsx'),
        'utf8'
      );
      const mobileSrc = fs.readFileSync(
        path.join(ROOT, 'src/components/MobileBottomBar.tsx'),
        'utf8'
      );
      const popoverSrc = fs.readFileSync(
        path.join(ROOT, 'src/components/HighlighterPalettePopover.tsx'),
        'utf8'
      );

      assert.ok(appSrc.includes('<HighlighterDotBar'), 'Desktop toolbar must render HighlighterDotBar');
      assert.ok(popupSrc.includes('<HighlighterDotBar'), 'TextSelectionPopup must render HighlighterDotBar');
      assert.ok(mobileSrc.includes('<HighlighterDotBar'), 'MobileBottomBar must render HighlighterDotBar');
      assert.ok(
        popoverSrc.includes('Dots in toolbar'),
        'HighlighterPalettePopover must include "Dots in toolbar: 4 / 5 / 6" setting'
      );
    }
  );

  // =========================================================================
  // B3: FOLDERS PERSISTENCE (NEVER JUMP BACK TO ALL FILES)
  // =========================================================================
  await runTest(
    'B3.1 Moved PDF & Notebook keep their folderId across reopen, edit/saveVaultFile, re-register, snapshot restore & backup/restore',
    async () => {
      __resetInMemoryVaultForTests();
      __resetInMemoryWorkingCopiesForTests();

      const pdfBytes = await makeTwoPagePdfBytes();
      const nbBytes = await makeTwoPagePdfBytes();
      const pdfHash = await computePdfSha256(pdfBytes);
      const nbHash = await computePdfSha256(nbBytes);

      const physicsFolder = await createFolder('Physics Notes', '#2563EB');

      const regPdf = await registerPdfInVault({
        name: 'Mechanics.pdf',
        bytes: pdfBytes,
        contentHash: pdfHash,
        source: 'imported',
      });
      const regNb = await registerPdfInVault({
        name: 'ClassNotebook.pdf',
        bytes: nbBytes,
        contentHash: nbHash,
        source: 'created',
      });

      // Move both into Physics Notes folder
      const movedCount = await moveVaultFiles([regPdf.id, regNb.id], physicsFolder.id);
      assert.equal(movedCount, 2);

      // 1. Re-register on reopen (without vaultFileId, matched by contentHash) -> MUST keep folderId!
      const reopenedPdf = await registerPdfInVault({
        name: 'Mechanics.pdf',
        bytes: pdfBytes,
        contentHash: pdfHash,
        source: 'imported',
      });
      assert.equal(reopenedPdf.folderId, physicsFolder.id);

      // 2. Edit/autosave with mutated bytes (different byteLength!) via saveVaultFile with id -> MUST keep folderId!
      const mutatedBytes = new Uint8Array([...pdfBytes, 0x20, 0x20]);
      const savedAfterEdit = await saveVaultFile({
        id: reopenedPdf.id,
        name: 'Mechanics.pdf',
        mimeType: 'application/pdf',
        extension: 'pdf',
        size: mutatedBytes.byteLength,
        folderId: null, // simulates legacy caller passing null without explicit move
        isFavorite: false,
        source: 'edited',
        contentHash: pdfHash,
        bytes: mutatedBytes,
      });
      assert.equal(
        savedAfterEdit.folderId,
        physicsFolder.id,
        'saveVaultFile on an existing file must NEVER reset folderId to null unless explicitly moving'
      );

      // 3. Re-uploading the exact same file (by contentHash, no id) -> MUST NOT duplicate or wipe folderId!
      const reuploaded = await saveVaultFile({
        name: 'Mechanics.pdf',
        mimeType: 'application/pdf',
        extension: 'pdf',
        size: pdfBytes.byteLength,
        folderId: null,
        isFavorite: false,
        source: 'imported',
        contentHash: pdfHash,
        bytes: pdfBytes,
      });
      assert.equal(reuploaded.id, regPdf.id);
      assert.equal(reuploaded.folderId, physicsFolder.id);

      // 4. Snapshot create & restore -> folder stays intact!
      const resolved = await resolveWorkingCopyForPdf(pdfBytes, 'Mechanics.pdf');
      await saveWorkingCopyPatch(resolved.activeCopy.id, {annotations: []});
      const snap = await createWorkingCopySnapshot(resolved.activeCopy.id, 'Before edits');
      assert.ok(snap);
      await restoreWorkingCopySnapshot(snap!.id);
      const filesAfterSnap = await listVaultFiles();
      assert.equal(
        filesAfterSnap.find((f) => f.id === regPdf.id)?.folderId,
        physicsFolder.id
      );

      // 5. JSON backup & restore preserves folders AND contentHash -> folderId mapping!
      const backupJson = await exportWorkingCopiesBackupJson();
      const parsedBackup = JSON.parse(backupJson);
      assert.ok(
        Array.isArray(parsedBackup.vaultFolders) &&
          parsedBackup.vaultFolders.some((f: {id: string}) => f.id === physicsFolder.id),
        'Backup JSON must include vaultFolders'
      );
      assert.equal(
        parsedBackup.fileFolderMap?.[pdfHash],
        physicsFolder.id,
        'Backup JSON must include fileFolderMap keyed by contentHash'
      );

      // Wipe folders and reset file folderId, then restore backup -> folder restored!
      await deleteFolder(physicsFolder.id);
      assert.equal((await listFolders()).length, 0);
      assert.equal(
        (await listVaultFiles()).find((f) => f.id === regPdf.id)?.folderId,
        null
      );

      await importWorkingCopiesBackupJson(backupJson);
      const restoredFolders = await listFolders();
      assert.ok(
        restoredFolders.some((f) => f.id === physicsFolder.id),
        'importWorkingCopiesBackupJson must restore folders'
      );
      const restoredFiles = await listVaultFiles();
      assert.equal(
        restoredFiles.find((f) => f.id === regPdf.id)?.folderId,
        physicsFolder.id,
        'importWorkingCopiesBackupJson must restore file folder assignments'
      );
    }
  );

  await runTest(
    'B3.2 Folder deletion requires confirmation in StartScreen and FilesDrawer, and handleSaveActiveToVault preserves folderId',
    () => {
      const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
      const drawerSrc = fs.readFileSync(
        path.join(ROOT, 'src/components/FilesDrawer.tsx'),
        'utf8'
      );

      assert.ok(
        appSrc.includes('confirmDeleteFolder'),
        'StartScreen in App.tsx must confirm before deleting a folder'
      );
      assert.ok(
        drawerSrc.includes('confirmDeleteFolder'),
        'FilesDrawer must confirm before deleting a folder'
      );
      assert.ok(
        appSrc.includes('vaultRefreshSeqRef'),
        'App.tsx must guard vault library refreshes against stale reads'
      );
    }
  );

  console.log(`\nRun B Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
