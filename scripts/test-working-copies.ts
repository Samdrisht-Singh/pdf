/**
 * Roadmap Step 1 Verification Suite: WORKING COPIES & PERSISTENCE
 * Tests SHA-256 content hashing & returning PDF matching (even when renamed),
 * immutable original PDF bytes, autosave working copy patch, duplicate/rename/delete,
 * snapshot version history & reversible restore, Edited/Original/Notebook PDF export,
 * JSON backup/restore round-trip, storage quota status, and ₹0/offline rules.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import {
  __resetInMemoryWorkingCopiesForTests,
  computePdfSha256,
  createWorkingCopy,
  createWorkingCopySnapshot,
  deleteWorkingCopy,
  duplicateWorkingCopy,
  exportWorkingCopiesBackupJson,
  getOriginalPdfByHash,
  getWorkingCopyById,
  getWorkingCopyStorageStatus,
  importWorkingCopiesBackupJson,
  listSnapshotsForCopy,
  listWorkingCopiesForHash,
  renameWorkingCopy,
  resolveWorkingCopyForPdf,
  restoreWorkingCopySnapshot,
  saveWorkingCopyPatch,
} from '../src/engines/workingCopyDb';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';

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
    console.error('       ', err instanceof Error ? err.message : err);
  }
}

async function makeSamplePdfBytes(label: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText(label, {x: 50, y: 760, size: 16, font, color: rgb(0.1, 0.1, 0.1)});
  return doc.save();
}

async function main() {
  console.log('\n=== Roadmap Step 1: Working Copies & Persistence Test Suite ===\n');
  __resetInMemoryWorkingCopiesForTests();

  const pdfBytes = await makeSamplePdfBytes('Immutable Original Chapter 1');

  await test('1. SHA-256 content hash matches returning PDF even if renamed & keeps original immutable', async () => {
    const hash1 = await computePdfSha256(pdfBytes);
    assert.equal(hash1.length, 64, 'SHA-256 hex digest must be 64 chars');

    const firstOpen = await resolveWorkingCopyForPdf(pdfBytes, 'physics-ch1.pdf');
    assert.equal(firstOpen.matchedExisting, false);
    assert.equal(firstOpen.contentHash, hash1);

    // Mutate caller buffer to ensure stored original bytes are immutable
    const tampered = firstOpen.originalBytes;
    tampered[0] = 0;
    const storedOrig = await getOriginalPdfByHash(hash1);
    assert.ok(storedOrig);
    assert.equal(storedOrig.bytes[0], pdfBytes[0], 'Stored original bytes must remain immutable');

    // Autosave an annotation to the working copy
    await saveWorkingCopyPatch(firstOpen.activeCopy.id, {
      annotations: [
        {
          id: 'hl-1',
          pageNumber: 1,
          tool: 'highlight',
          x: 0.1,
          y: 0.1,
          w: 0.4,
          h: 0.04,
          color: '#FDE047',
          strokeWidth: 2,
          selectedText: 'Immutable Original',
          createdAt: Date.now(),
        },
      ],
    });

    // Re-upload the exact same PDF under a completely different filename
    const secondOpen = await resolveWorkingCopyForPdf(pdfBytes, 'RENAMED-COPY-2026.pdf');
    assert.equal(secondOpen.matchedExisting, true, 'Returning PDF must match by SHA-256');
    assert.equal(secondOpen.activeCopy.id, firstOpen.activeCopy.id);
    assert.equal(secondOpen.activeCopy.annotations.length, 1);
  });

  await test('2. Duplicate, Rename, Create clean copy, and Delete working copies', async () => {
    const hash = await computePdfSha256(pdfBytes);
    const copies0 = await listWorkingCopiesForHash(hash);
    assert.equal(copies0.length, 1);

    const dup = await duplicateWorkingCopy(copies0[0].id, 'Exam Revision Copy');
    assert.ok(dup);
    assert.equal(dup.name, 'Exam Revision Copy');
    assert.equal(dup.annotations.length, 1, 'Duplicate should clone existing annotations');

    const renamed = await renameWorkingCopy(dup.id, 'Finals Revision');
    assert.ok(renamed && renamed.name === 'Finals Revision');

    const clean = await createWorkingCopy({
      contentHash: hash,
      fileName: 'physics-ch1.pdf',
      name: 'Clean Blank Study Copy',
    });
    assert.equal(clean.annotations.length, 0);

    const all3 = await listWorkingCopiesForHash(hash);
    assert.equal(all3.length, 3);

    await deleteWorkingCopy(clean.id);
    const afterDel = await listWorkingCopiesForHash(hash);
    assert.equal(afterDel.length, 2);
  });

  await test('3. Snapshot version history & reversible restore (auto-creates safety backup)', async () => {
    const hash = await computePdfSha256(pdfBytes);
    const [active] = await listWorkingCopiesForHash(hash);

    const snap1 = await createWorkingCopySnapshot(active.id, 'Before clearing');
    assert.ok(snap1 && snap1.annotationCount === 1);

    // Clear annotations on working copy
    await saveWorkingCopyPatch(active.id, {annotations: []});
    const cleared = await getWorkingCopyById(active.id);
    assert.equal(cleared?.annotations.length, 0);

    // Restore snapshot -> brings annotation back AND saves an automatic safety backup
    const restored = await restoreWorkingCopySnapshot(snap1.id);
    assert.ok(restored && restored.annotations.length === 1);

    const snaps = await listSnapshotsForCopy(active.id);
    assert.ok(
      snaps.length >= 2 && snaps.some((s) => s.label.includes('Auto-backup')),
      'Restore must automatically create a safety backup snapshot'
    );
  });

  await test('4. Export Edited PDF vs Original PDF preserves immutable original bytes', async () => {
    const hash = await computePdfSha256(pdfBytes);
    const [active] = await listWorkingCopiesForHash(hash);
    const orig = await getOriginalPdfByHash(hash);
    assert.ok(orig);

    const editedBytes = await bakeAnnotationsToPdf(orig.bytes, active.annotations);
    assert.ok(editedBytes.length > orig.bytes.length);

    // Original in store is still byte-identical to initial upload
    const origAfter = await getOriginalPdfByHash(hash);
    assert.deepEqual(origAfter?.bytes, pdfBytes);
  });

  await test('5. JSON backup export & restore round-trip across fresh store', async () => {
    const hash = await computePdfSha256(pdfBytes);
    const backupJson = await exportWorkingCopiesBackupJson(hash);
    const parsed = JSON.parse(backupJson);
    assert.equal(parsed.app, 'FolioForge');
    assert.equal(parsed.schemaVersion, 1);
    assert.ok(parsed.copies.length >= 2);
    assert.ok(parsed.snapshots.length >= 2);

    // Wipe store & restore from JSON backup
    __resetInMemoryWorkingCopiesForTests();
    const res = await importWorkingCopiesBackupJson(backupJson);
    assert.equal(res.importedCopies, parsed.copies.length);
    assert.equal(res.importedSnapshots, parsed.snapshots.length);

    const restoredCopies = await listWorkingCopiesForHash(hash);
    assert.equal(restoredCopies.length, parsed.copies.length);
  });

  await test('6. Storage status metrics & ₹0/offline/no-network guarantees', async () => {
    const status = await getWorkingCopyStorageStatus();
    assert.ok(status.copyCount >= 2);
    assert.ok(status.snapshotCount >= 2);
    assert.equal(typeof status.isNearLimit, 'boolean');

    for (const rel of [
      'src/engines/workingCopyDb.ts',
      'src/components/WorkingCopyBar.tsx',
      'src/components/WorkingCopyModal.tsx',
    ]) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.equal(/https?:\/\//i.test(src), false, `${rel} must have zero external URLs`);
      assert.equal(/\bfetch\s*\(/i.test(src), false, `${rel} must make zero network calls`);
    }
  });

  console.log(`\nStep 1 (Working Copies) Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
