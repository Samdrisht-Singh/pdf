/**
 * Failing-first regression suite for:
 * FIX 2 — FILES LIBRARY: FOLDERS FIRST
 * - 17 files across 3 folders (+ 1-level subfolder) + 1 unfiled ("Not in a folder")
 * - Large folder cards default view, "Not in a folder" separate section, NO giant default all-files list
 * - Open folder breadcrumb & Back button, 1-level nesting, rename, recolour, reorder, delete with confirmation
 * - Move files between folders, exact counts preserved after operations & reload/snapshot restore
 * - Unified layout across FilesDrawer, StartScreen, phones, and StudyNotesPanel
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  __resetInMemoryVaultForTests,
  createFolder,
  deleteFolder,
  exportVaultFoldersSnapshot,
  importVaultFoldersSnapshot,
  listFolders,
  listVaultFiles,
  moveVaultFiles,
  renameFolder,
  saveVaultFile,
} from '../src/engines/vaultDb';
import * as vaultDb from '../src/engines/vaultDb';

const ROOT = process.cwd();

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  console.log('Running Files Library Folders-First & 17-file test suite...');

  await test('1. 17 files across 3 folders + 1 unfiled: nesting, reorder, move, delete, snapshot & exact counts', async () => {
    __resetInMemoryVaultForTests();

    const reorderFolders = (vaultDb as Record<string, unknown>).reorderFolders as
      | ((orderedIds: string[]) => Promise<void>)
      | undefined;
    assert.equal(
      typeof reorderFolders,
      'function',
      'vaultDb must export reorderFolders'
    );

    const createFolderFull = createFolder as unknown as (
      name: string,
      color?: string,
      parentId?: string | null
    ) => Promise<{id: string; name: string; color?: string; parentId?: string | null; sortOrder?: number}>;

    const f1 = await createFolderFull('EVS', '#16A34A');
    const f2 = await createFolderFull('Physics', '#2563EB');
    const f3 = await createFolderFull('Maths', '#D97706');
    // Optional 1-level child folder inside EVS
    const f1Child = await createFolderFull('Unit 1 Fieldwork', '#0891B2', f1.id);
    assert.equal(f1Child.parentId, f1.id, 'Must support 1-level subfolder via parentId');

    // Create 17 files: 6 in EVS (2 of them in child), 5 in Physics, 5 in Maths, 1 unfiled = 17 total
    const sampleBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const mkFile = async (name: string, folderId: string | null, idx: number) =>
      saveVaultFile({
        name,
        mimeType: 'application/pdf',
        extension: 'pdf',
        size: sampleBytes.byteLength + idx,
        folderId,
        isFavorite: idx % 5 === 0,
        source: 'imported',
        contentHash: `hash-${idx}`,
        bytes: new Uint8Array([...sampleBytes, idx]),
      });

    for (let i = 1; i <= 4; i++) await mkFile(`EVS-${i}.pdf`, f1.id, i);
    for (let i = 5; i <= 6; i++) await mkFile(`EVS-Child-${i}.pdf`, f1Child.id, i);
    for (let i = 7; i <= 11; i++) await mkFile(`Physics-${i}.pdf`, f2.id, i);
    for (let i = 12; i <= 16; i++) await mkFile(`Maths-${i}.pdf`, f3.id, i);
    const unfiledFile = await mkFile('Unfiled-17.pdf', null, 17);

    const allFiles = await listVaultFiles();
    assert.equal(allFiles.length, 17, 'Total files must be 17');
    assert.equal(allFiles.filter((f) => f.folderId === f1.id).length, 4);
    assert.equal(allFiles.filter((f) => f.folderId === f1Child.id).length, 2);
    assert.equal(allFiles.filter((f) => f.folderId === f2.id).length, 5);
    assert.equal(allFiles.filter((f) => f.folderId === f3.id).length, 5);
    assert.equal(allFiles.filter((f) => f.folderId === null).length, 1);

    // Reorder folders: Maths first, then EVS, then Physics
    await reorderFolders!([f3.id, f1.id, f2.id]);
    const topFolders = (await listFolders()).filter((f) => !f.parentId);
    assert.deepEqual(
      topFolders.map((f) => f.id),
      [f3.id, f1.id, f2.id],
      'Folders must respect persisted sortOrder'
    );

    // Move unfiled file into Maths -> unfiled count becomes 0, Maths count becomes 6
    await moveVaultFiles([unfiledFile.id], f3.id);
    const afterMove = await listVaultFiles();
    assert.equal(afterMove.filter((f) => f.folderId === null).length, 0);
    assert.equal(afterMove.filter((f) => f.folderId === f3.id).length, 6);

    // Rename & recolour Maths -> Chemistry
    await renameFolder(f3.id, 'Chemistry', '#7C3AED');
    const renamed = (await listFolders()).find((f) => f.id === f3.id);
    assert.equal(renamed?.name, 'Chemistry');
    assert.equal(renamed?.color, '#7C3AED');

    // Snapshot & reload test
    const snap = await exportVaultFoldersSnapshot();
    await importVaultFoldersSnapshot(snap.vaultFolders, snap.fileFolderMap);

    // Delete Physics -> its 5 files move safely to "Not in a folder" (folderId === null)
    await deleteFolder(f2.id);
    const afterDel = await listVaultFiles();
    assert.equal(afterDel.length, 17, 'Deleting folder must never delete files');
    assert.equal(afterDel.filter((f) => f.folderId === null).length, 5);

    // Delete child folder -> its 2 files move cleanly up to parent folder (EVS) or unfiled
    await deleteFolder(f1Child.id);
    const afterChildDel = await listVaultFiles();
    assert.equal(afterChildDel.length, 17);
  });

  await test('2. FilesDrawer, StartScreen, and StudyNotesPanel enforce Folders-First layout without per-row giant dropdowns', () => {
    const drawerSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/FilesDrawer.tsx'),
      'utf8'
    );
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    const notesSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/StudyNotesPanel.tsx'),
      'utf8'
    );

    for (const [label, src] of [
      ['FilesDrawer', drawerSrc],
      ['StartScreen', appSrc],
      ['StudyNotesPanel', notesSrc],
    ] as const) {
      assert.ok(
        src.includes('Not in a folder'),
        `${label} must show a separate "Not in a folder" section`
      );
      assert.ok(
        src.includes('data-folder-card="true"') || src.includes('FoldersFirstExplorer'),
        `${label} must render large folder cards in the default Folders-first view`
      );
    }

    // No giant <select> dropdown on every single file row inside FilesDrawer or StartScreen
    assert.ok(
      !drawerSrc.includes('aria-label={`Move ${file.name} to folder`}'),
      'FilesDrawer must replace per-row <select> dropdown with compact Move action'
    );
    assert.ok(
      !appSrc.includes('aria-label={`Move ${file.name} to folder`}'),
      'StartScreen must replace per-row <select> dropdown with compact Move action'
    );
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
