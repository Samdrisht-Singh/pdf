/**
 * Run 1 Regression & Verification Suite (Master Prompt v2)
 * Covers:
 *   1A: Snapshot Restore data-loss bug & multi-category item counts
 *   1B: Isolated append-only Safety Vault (empty-protection, 50-cap, .folio export, delete)
 *   1C: Folder Management (immediate PDF registration, dedup, create/color/rename/delete, single & bulk move)
 *   1D: PDF -> PowerPoint auto-pagination (zero truncation, continuation headers, footers, y+h <= 5.05")
 */
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  __resetInMemoryWorkingCopiesForTests,
  computePayloadItemCounts,
  createEmptyStudyProgress,
  createWorkingCopySnapshot,
  listSnapshotsForCopy,
  resolveWorkingCopyForPdf,
  restoreWorkingCopySnapshot,
  saveWorkingCopyPatch,
} from '../src/engines/workingCopyDb';
import {
  __resetInMemorySafetyVaultForTests,
  buildSafetyBackupFolioJson,
  deleteEntireSafetyVault,
  getSafetyVaultCheckpointById,
  getSafetyVaultStats,
  listSafetyVaultCheckpoints,
  MAX_NON_EMPTY_CHECKPOINTS_PER_PDF,
  recordSafetyVaultCheckpoint,
  SAFETY_VAULT_DB_NAME,
} from '../src/engines/safetyVaultDb';
import {
  __resetInMemoryVaultForTests,
  createFolder,
  deleteFolder,
  FOLDER_COLOR_PRESETS,
  listFolders,
  listVaultFiles,
  moveVaultFile,
  moveVaultFiles,
  registerPdfInVault,
  renameFolder,
} from '../src/engines/vaultDb';
import {
  paginatePageForPptx,
  pdfToPptx,
  renderDocBlocksToPdf,
} from '../src/engines/officeConvertEngine';
import {createSamplePdf} from '../src/engines/pdfEngine';
import {EMPTY_NOTEBOOK_DOC_STATE} from '../src/utils/notebookTheme';

async function run() {
  console.log('=== Run 1 Verification Suite (1A / 1B / 1C / 1D) ===');
  let failures = 0;

  // ------------------------------------------------------------------
  // 1A: Snapshot counter accuracy & Restore data-loss regression
  // ------------------------------------------------------------------
  try {
    __resetInMemoryWorkingCopiesForTests();
    const pdfBytes = await createSamplePdf();
    const resolved = await resolveWorkingCopyForPdf(pdfBytes, 'Lecture-Notes.pdf');
    const copyId = resolved.activeCopy.id;

    const richPayload = {
      annotations: [
        {
          id: 'ann-hl-1',
          pageNumber: 1,
          tool: 'highlight' as const,
          x: 0.1,
          y: 0.2,
          w: 0.4,
          h: 0.03,
          color: '#FEF08A',
          strokeWidth: 1,
          selectedText: 'Important concept',
          createdAt: Date.now(),
        },
        {
          id: 'ann-edit-1',
          pageNumber: 1,
          tool: 'textEdit' as const,
          x: 0.1,
          y: 0.3,
          w: 0.4,
          h: 0.04,
          color: '#141B29',
          strokeWidth: 1,
          originalText: 'Old line',
          text: 'Updated line',
          createdAt: Date.now(),
        },
      ],
      stylusStrokes: [
        {
          id: 'stk-1',
          pageNumber: 1,
          surface: 'pdf' as const,
          tool: 'pen' as const,
          color: '#1E293B',
          width: 2,
          opacity: 1,
          points: [
            {x: 0.1, y: 0.1, p: 0.5},
            {x: 0.2, y: 0.2, p: 0.5},
          ],
          createdAt: Date.now(),
        },
      ],
      notebookDocState: {
        ...EMPTY_NOTEBOOK_DOC_STATE,
        marginNotes: {'1::b1': 'Check derivation'},
        stickyNotes: [
          {
            id: 'st-1',
            pageNumber: 1,
            x: 0.7,
            y: 0.2,
            title: 'Key Formula',
            text: 'E = mc^2',
            color: '#FEF08A',
            createdAt: Date.now(),
          },
        ],
        cornellCues: {'1::b1': 'What is the invariant?'},
        notebookTextEdits: {'1::b1': 'Edited in notebook view'},
        inkStrokes: [
          {
            id: 'nb-ink-1',
            pageNumber: 1,
            color: '#2563EB',
            width: 2,
            points: [
              {x: 0.1, y: 0.1},
              {x: 0.15, y: 0.15},
            ],
          },
        ],
      },
      studyProgress: createEmptyStudyProgress(),
      textEditHistory: [
        {
          id: 'teh-1',
          pageNumber: 1,
          surface: 'notebook' as const,
          action: 'notebook-edit' as const,
          beforeText: 'Orig',
          afterText: 'Edited in notebook view',
          timestamp: Date.now(),
        },
      ],
      studyNotebooks: [
        {
          id: 'snb-1',
          docKey: 'Lecture-Notes.pdf::1000',
          docName: 'Lecture-Notes.pdf',
          title: 'Chapter 1 Summary',
          subject: 'Physics',
          date: '2026-12-14',
          template: 'cornell' as const,
          font: 'normal' as const,
          entries: [
            {
              id: 'e-1',
              cue: 'Force',
              note: 'F = ma',
              pageNumber: 1,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            },
          ],
          summary: 'Core mechanics',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
    };

    const counts = computePayloadItemCounts(richPayload);
    assert.equal(counts.highlights, 1, 'Expected 1 highlight');
    assert.equal(counts.pdfAnnotations, 2, 'Expected 2 PDF annotations');
    assert.equal(
      counts.inlineTextEdits,
      2,
      'Expected 2 inline text edits (1 PDF textEdit + 1 notebookTextEdit)'
    );
    assert.equal(
      counts.ink,
      2,
      'Expected 2 ink strokes (1 stylus + 1 notebook ink)'
    );
    assert.equal(counts.stickyNotes, 1, 'Expected 1 sticky note');
    assert.equal(counts.marginNotes, 1, 'Expected 1 margin note');
    assert.equal(counts.cornellCues, 1, 'Expected 1 Cornell cue');
    assert.equal(counts.studyNotebooks, 2, 'Expected 2 study notebook items (1 entry + 1 summary)');
    assert.ok(counts.total >= 9, `Expected total >= 9, got ${counts.total}`);

    await saveWorkingCopyPatch(copyId, richPayload);
    const snap1 = await createWorkingCopySnapshot(copyId, 'Before Revision');
    assert.ok(snap1, 'Snapshot 1 should be created');
    assert.equal(
      snap1.strokeCount,
      2,
      'Snapshot strokeCount must include both stylus & notebook ink'
    );
    assert.equal(
      snap1.textEditCount,
      2,
      'Snapshot textEditCount must include PDF + notebook text edits'
    );
    assert.ok(
      snap1.noteCount >= 4,
      `Snapshot noteCount must include sticky+margin+cornell+study, got ${snap1.noteCount}`
    );

    // Simulate unsaved in-memory live edits that have NOT been autosaved to DB yet
    const unsavedLiveState = {
      ...snap1.payload,
      annotations: [
        ...snap1.payload.annotations,
        {
          id: 'ann-hl-live-unsaved',
          pageNumber: 1,
          tool: 'highlight' as const,
          x: 0.2,
          y: 0.4,
          w: 0.3,
          h: 0.03,
          color: '#BBF7D0',
          strokeWidth: 1,
          selectedText: 'Unsaved live highlight before restore',
          createdAt: Date.now(),
        },
      ],
    };

    // Pass liveStateBeforeRestore -> must flush live state BEFORE creating auto-backup!
    const restored = await restoreWorkingCopySnapshot(snap1.id, unsavedLiveState);
    assert.ok(restored, 'Restored working copy must exist');
    assert.equal(
      restored.annotations.length,
      2,
      'Restored copy must have snapshot annotations (not 0)'
    );
    assert.equal(
      restored.notebookDocState.stickyNotes.length,
      1,
      'Restored copy must preserve sticky notes'
    );
    assert.equal(
      Object.keys(restored.notebookDocState.notebookTextEdits ?? {}).length,
      1,
      'Restored copy must preserve notebook text edits'
    );

    const allSnaps = await listSnapshotsForCopy(copyId);
    const autoBackup = allSnaps.find((s) =>
      s.label.startsWith('Auto-backup before restoring')
    );
    assert.ok(autoBackup, 'Auto-backup snapshot must be created');
    assert.equal(
      autoBackup.annotationCount,
      4,
      `Auto-backup must capture all 3 PDF annotations + 1 notebookTextEdit (=4 markups), got ${autoBackup.annotationCount}`
    );

    // Restoring that auto-backup recovers the unsaved live highlight (never 0!)
    const reRestored = await restoreWorkingCopySnapshot(autoBackup.id);
    assert.ok(reRestored);
    assert.equal(
      reRestored.annotations.length,
      3,
      'Re-restoring auto-backup must recover live highlight'
    );

    console.log(
      'PASS [1A]: Snapshot counts, live-flush auto-backup & zero-data-loss restore'
    );
  } catch (err) {
    failures++;
    console.error('FAIL [1A]:', err instanceof Error ? err.message : err);
  }

  // ------------------------------------------------------------------
  // 1B: Isolated Safety Vault (append-only, empty-protection, 50-cap)
  // ------------------------------------------------------------------
  try {
    __resetInMemorySafetyVaultForTests();
    assert.equal(
      SAFETY_VAULT_DB_NAME,
      'folioforge_safety_vault',
      'Safety Vault must live in its own isolated IndexedDB database'
    );

    const contentHash = 'sha256_test_doc_1b';
    const emptyPayload = {
      annotations: [],
      stylusStrokes: [],
      notebookDocState: EMPTY_NOTEBOOK_DOC_STATE,
      studyNotebooks: [],
      studyProgress: createEmptyStudyProgress(),
      textEditHistory: [],
    };

    // Recording an empty checkpoint when none exist should be ignored
    const emptyCp1 = await recordSafetyVaultCheckpoint({
      contentHash,
      copyId: 'copy-1',
      copyName: 'My Study Copy',
      fileName: 'Physics.pdf',
      reason: 'periodic',
      payload: emptyPayload,
    });
    assert.equal(emptyCp1, null, 'Empty periodic checkpoint must be skipped');

    // Record 55 distinct non-empty checkpoints -> must cap at 50 rolling non-empty checkpoints
    for (let i = 1; i <= 55; i++) {
      const cp = await recordSafetyVaultCheckpoint({
        contentHash,
        copyId: 'copy-1',
        copyName: 'My Study Copy',
        fileName: 'Physics.pdf',
        reason: 'periodic',
        payload: {
          ...emptyPayload,
          annotations: [
            {
              id: `hl-${i}`,
              pageNumber: 1,
              tool: 'highlight',
              x: 0.1,
              y: 0.1 + (i % 10) * 0.05,
              w: 0.3,
              h: 0.03,
              color: '#FEF08A',
              strokeWidth: 1,
              selectedText: `Highlight iteration ${i}`,
              createdAt: Date.now() + i,
            },
          ],
        },
      });
      assert.ok(cp, `Checkpoint ${i} should be saved`);
    }

    // Attempt to save an empty checkpoint AFTER non-empty checkpoints exist (even on destructive trigger!)
    const blockedEmpty = await recordSafetyVaultCheckpoint({
      contentHash,
      copyId: 'copy-1',
      copyName: 'My Study Copy',
      fileName: 'Physics.pdf',
      reason: 'before-restore',
      payload: emptyPayload,
    });
    assert.equal(
      blockedEmpty,
      null,
      'Empty checkpoint must NEVER replace or crowd out non-empty checkpoints'
    );

    // Duplicate fingerprint dedupe check
    const latestBeforeDedupe = (await listSafetyVaultCheckpoints(contentHash))[0];
    const deduped = await recordSafetyVaultCheckpoint({
      contentHash,
      copyId: 'copy-1',
      copyName: 'My Study Copy',
      fileName: 'Physics.pdf',
      reason: 'periodic',
      payload: latestBeforeDedupe.payload,
    });
    assert.equal(deduped, null, 'Identical periodic checkpoint must be deduplicated');

    const listed = await listSafetyVaultCheckpoints(contentHash);
    assert.equal(
      listed.length,
      MAX_NON_EMPTY_CHECKPOINTS_PER_PDF,
      `Expected rolling cap of ${MAX_NON_EMPTY_CHECKPOINTS_PER_PDF} checkpoints, got ${listed.length}`
    );
    assert.ok(
      listed.every((c) => c.counts.total > 0),
      'All retained checkpoints must be non-empty'
    );

    const fetched = await getSafetyVaultCheckpointById(listed[0].id);
    assert.ok(
      fetched && fetched.id === listed[0].id,
      'Should fetch checkpoint by ID for 1-click recover'
    );

    // .folio JSON backup export
    const folioJson = buildSafetyBackupFolioJson(fetched);
    const parsed = JSON.parse(folioJson);
    assert.equal(parsed.magic, 'FOLIO_SAFETY_BACKUP_V1');
    assert.equal(parsed.contentHash, contentHash);
    assert.ok(parsed.counts.total >= 1);

    const stats = await getSafetyVaultStats();
    assert.equal(stats.totalCheckpoints, 50);
    assert.equal(stats.pdfCount, 1);

    // Explicit delete entire safety vault
    await deleteEntireSafetyVault();
    const afterDelete = await listSafetyVaultCheckpoints(contentHash);
    assert.equal(
      afterDelete.length,
      0,
      'deleteEntireSafetyVault should clear all vault checkpoints'
    );

    console.log(
      'PASS [1B]: Isolated Safety Vault, empty-protection, 50-checkpoint rolling cap & export'
    );
  } catch (err) {
    failures++;
    console.error('FAIL [1B]:', err instanceof Error ? err.message : err);
  }

  // ------------------------------------------------------------------
  // 1C: Folder Management & Immediate PDF Registration
  // ------------------------------------------------------------------
  try {
    __resetInMemoryVaultForTests();
    const pdf1 = await createSamplePdf();
    const pdf2 = await createSamplePdf();

    // Register PDFs immediately (simulating upload/open/create)
    const reg1 = await registerPdfInVault({
      name: 'Thermodynamics.pdf',
      bytes: pdf1,
      contentHash: 'hash_thermo',
    });
    const reg1Dup = await registerPdfInVault({
      name: 'Thermodynamics.pdf',
      bytes: pdf1,
      contentHash: 'hash_thermo',
    });
    assert.equal(
      reg1.id,
      reg1Dup.id,
      'Re-registering same contentHash must deduplicate cleanly'
    );

    const reg2 = await registerPdfInVault({
      name: 'Calculus.pdf',
      bytes: pdf2,
      contentHash: 'hash_calc',
    });

    // Create folder with optional color
    const folderA = await createFolder('Physics', FOLDER_COLOR_PRESETS[2].hex);
    assert.equal(folderA.name, 'Physics');
    assert.equal(folderA.color, FOLDER_COLOR_PRESETS[2].hex);

    const folderB = await createFolder('Math', FOLDER_COLOR_PRESETS[1].hex);

    // Rename folder + update color
    const renamedA = await renameFolder(
      folderA.id,
      'Physics Sem 2',
      FOLDER_COLOR_PRESETS[4].hex
    );
    assert.ok(renamedA);
    assert.equal(renamedA.name, 'Physics Sem 2');
    assert.equal(renamedA.color, FOLDER_COLOR_PRESETS[4].hex);

    // Single move
    await moveVaultFile(reg1.id, folderA.id);
    let files = await listVaultFiles();
    assert.equal(files.find((f) => f.id === reg1.id)?.folderId, folderA.id);

    // Multi-select bulk move
    const movedCount = await moveVaultFiles([reg1.id, reg2.id], folderB.id);
    assert.equal(movedCount, 2, 'Bulk move should update both files');
    files = await listVaultFiles();
    assert.ok(
      files.every((f) => f.folderId === folderB.id),
      'Both files should now be inside folderB'
    );

    // Delete folder -> files MUST return to All Files (folderId: null) and NEVER be deleted
    await deleteFolder(folderB.id);
    const remainingFolders = await listFolders();
    assert.equal(remainingFolders.length, 1, 'Deleted folder must be removed');
    files = await listVaultFiles();
    assert.equal(
      files.length,
      2,
      'Deleting folder must NEVER delete the PDF files inside it'
    );
    assert.ok(
      files.every((f) => f.folderId === null),
      'Files from deleted folder must return to All Files (folderId === null)'
    );

    console.log(
      'PASS [1C]: Immediate PDF vault registration, coloured folders, rename, bulk move & safe delete'
    );
  } catch (err) {
    failures++;
    console.error('FAIL [1C]:', err instanceof Error ? err.message : err);
  }

  // ------------------------------------------------------------------
  // 1D: PDF -> PPTX dense page pagination (no truncation, no overflow)
  // ------------------------------------------------------------------
  try {
    // Direct unit check on paginatePageForPptx with bullets, subheadings, and dense paragraphs
    let yCursor = 760;
    const mkLine = (
      text: string,
      opts: {isHeading?: boolean; fontSize?: number; gap?: number} = {}
    ) => {
      yCursor -= opts.gap ?? 24;
      return {
        text,
        x: 50,
        y: yCursor,
        fontSize: opts.fontSize ?? (opts.isHeading ? 18 : 11),
        isHeading: Boolean(opts.isHeading),
        columns: [text],
      };
    };

    const syntheticSlides = paginatePageForPptx({
      pageNumber: 4,
      width: 612,
      height: 792,
      plainText: '',
      lines: [
        mkLine('Thermodynamic Laws & Entropy', {isHeading: true, fontSize: 22}),
        mkLine('1. First Law of Thermodynamics', {isHeading: true, fontSize: 16}),
        mkLine(
          '• Energy cannot be created or destroyed in an isolated system, only transformed between heat and mechanical work across reversible or irreversible pathways.'
        ),
        mkLine(
          '• Internal energy change equals heat added minus work done by the system: dU = dQ - dW.'
        ),
        mkLine('2. Second Law and Statistical Entropy', {
          isHeading: true,
          fontSize: 16,
        }),
        ...Array.from({length: 18}, (_, i) =>
          mkLine(
            `Paragraph ${i + 1}: Boltzmann defined entropy S = kB ln(W) where W represents the number of accessible microstates corresponding to a given macrostate at equilibrium. Sentence_${i + 1}_B.`
          )
        ),
      ],
    });
    assert.ok(
      syntheticSlides.length >= 2,
      `Expected synthetic dense page to split into >= 2 slides, got ${syntheticSlides.length}`
    );
    assert.equal(syntheticSlides[0].heading, 'Thermodynamic Laws & Entropy');
    assert.equal(
      syntheticSlides[1].heading,
      `Thermodynamic Laws & Entropy (cont. 2/${syntheticSlides.length})`
    );
    assert.equal(
      syntheticSlides[1].footer,
      `Page 4 · Slide 2/${syntheticSlides.length}`
    );
    const hasBulletPreserved = syntheticSlides.some((s) =>
      s.blocks.some((b) => b.kind === 'bullet')
    );
    const hasSubheadingPreserved = syntheticSlides.some((s) =>
      s.blocks.some((b) => b.kind === 'subheading')
    );
    assert.ok(hasBulletPreserved, 'Bullet hierarchy must be preserved');
    assert.ok(hasSubheadingPreserved, 'Subheading hierarchy must be preserved');
    assert.ok(
      syntheticSlides.every((s) => s.bodyY + s.bodyH <= 5.051),
      'Every paginated slide plan must satisfy bodyY + bodyH <= 5.05"'
    );

    // Full end-to-end PDF -> PPTX test with 28 dense items
    const denseBlocks = [
      {
        type: 'heading' as const,
        level: 1 as const,
        text: 'Quantum Mechanics Comprehensive Review',
      },
      ...Array.from({length: 28}, (_, i) => ({
        type: (i % 3 === 0 ? 'bullet' : 'paragraph') as 'bullet' | 'paragraph',
        text: `Section item ${i + 1}: The wave function evolves unitarily according to the time-dependent Schrodinger equation in Hilbert space, preserving total probability norm across all measurable eigenstates. Marker_${i + 1}_END.`,
      })),
    ];
    const densePdf = await renderDocBlocksToPdf(denseBlocks, {
      title: 'Dense Review',
      pageSize: 'Legal',
    });

    const pptxBytes = await pdfToPptx(densePdf, 'Dense Review');
    const zip = await JSZip.loadAsync(pptxBytes);
    const slideNames = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)/)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)/)?.[1] ?? 0);
        return na - nb;
      });

    assert.ok(
      slideNames.length >= 2,
      `Expected dense PDF to paginate across >= 2 slides, got ${slideNames.length}`
    );

    let combinedXmlText = '';
    let maxBodyBottomInches = 0;

    for (const sName of slideNames) {
      const xml = await zip.files[sName].async('string');
      const texts = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map(
        (m) => m[1]
      );
      combinedXmlText += ' ' + texts.join(' ');

      const shapes = xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) ?? [];
      for (const sp of shapes) {
        const isFooter = /<a:t[^>]*>Page \d+(?: · Slide \d+\/\d+)?<\/a:t>/.test(sp);
        if (isFooter) continue;
        const offM = sp.match(/<a:off[^>]*y="(\d+)"/);
        const extM = sp.match(/<a:ext[^>]*cy="(\d+)"/);
        if (offM && extM) {
          const bottomIn = (Number(offM[1]) + Number(extM[1])) / 914400;
          if (bottomIn > maxBodyBottomInches) maxBodyBottomInches = bottomIn;
        }
      }
    }

    for (let i = 1; i <= 28; i++) {
      assert.ok(
        combinedXmlText.includes(`Marker_${i}_END`),
        `Item Marker_${i}_END was truncated/lost during pdfToPptx!`
      );
    }
    assert.ok(
      combinedXmlText.includes('(cont.'),
      'Expected continuation heading label "(cont. X/Y)" on overflow slides'
    );
    assert.ok(
      /Page \d+ · Slide \d+\/\d+/.test(combinedXmlText),
      'Expected footer format "Page X · Slide Y/Z"'
    );
    assert.ok(
      maxBodyBottomInches <= 5.051,
      `Expected all body boxes y + h <= 5.05", got ${maxBodyBottomInches.toFixed(2)}"`
    );

    console.log(
      `PASS [1D]: Dense PDF paginated cleanly into ${slideNames.length} slides (all 28 markers intact, max y+h=${maxBodyBottomInches.toFixed(2)}")`
    );
  } catch (err) {
    failures++;
    console.error('FAIL [1D]:', err instanceof Error ? err.message : err);
  }

  if (failures > 0) {
    console.error(`\n${failures} Run 1 test group(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll Run 1 tests (1A, 1B, 1C, 1D) passed!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
