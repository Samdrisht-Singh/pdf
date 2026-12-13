import {
  decryptSyncPayload,
  encryptSyncPayload,
  mergeSyncPayloads,
  type SyncPayload,
} from '../src/engines/syncEngine';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function run() {
  let passed = 0;

  const basePayloadA: SyncPayload = {
    schemaVersion: 1,
    updatedAt: 2000,
    devices: [
      {deviceId: 'dev-a', deviceName: 'Laptop', lastSeenAt: 2000, platform: 'Linux'},
    ],
    workingCopies: [
      {
        id: 'copy-1',
        contentHash: 'abc',
        fileName: 'Notes.pdf',
        copyName: 'My Copy',
        updatedAt: 2000,
        annotations: [
          {
            id: 'ann-1',
            pageNumber: 1,
            tool: 'highlight',
            x: 0.1,
            y: 0.2,
            w: 0.4,
            h: 0.03,
            color: '#FFE566',
            strokeWidth: 1,
            selectedText: 'First law',
            createdAt: 1000,
            updatedAt: 2000,
          },
        ],
        stylusStrokes: [],
        stickyNotes: [],
        studyNotebooks: [],
        bookmarks: [1],
        lastPage: 1,
      },
    ],
    customTemplates: [],
  };

  // 1. Edit on A, encrypt, sync, see on B
  const env = await encryptSyncPayload(basePayloadA, 'secret-pass-123', 'dev-a');
  assert(env.magic === 'FOLIO_SYNC_E2E_V1', 'Invalid envelope magic');
  const decryptedOnB = await decryptSyncPayload(env, 'secret-pass-123');
  assert(
    decryptedOnB.workingCopies[0].annotations[0].selectedText === 'First law',
    'Device B did not receive annotation from A'
  );
  console.log('PASS [1/4]: Edit on A, E2E encrypt, decrypt & see on B');
  passed++;

  // 2. Wrong passphrase rejected cleanly
  let threwWrongPass = false;
  try {
    await decryptSyncPayload(env, 'wrong-passphrase');
  } catch (err) {
    threwWrongPass =
      err instanceof Error && err.message.toLowerCase().includes('wrong passphrase');
  }
  assert(threwWrongPass, 'Wrong passphrase should throw clear error');
  console.log('PASS [2/4]: Wrong passphrase rejected cleanly');
  passed++;

  // 3. Offline edits on both A & B -> reconnect -> merge per item with no data loss & conflict kept
  const lastSyncedAt = 1500;
  const offlineA: SyncPayload = {
    ...basePayloadA,
    updatedAt: 3000,
    workingCopies: [
      {
        ...basePayloadA.workingCopies[0],
        bookmarks: [1, 4],
        annotations: [
          {
            ...basePayloadA.workingCopies[0].annotations[0],
            comment: 'Edited on A',
            updatedAt: 3000,
          },
          {
            id: 'ann-only-a',
            pageNumber: 2,
            tool: 'note',
            x: 0.7,
            y: 0.2,
            w: 0.2,
            h: 0.15,
            text: 'Note from A',
            color: '#FEF08A',
            strokeWidth: 1,
            createdAt: 2900,
            updatedAt: 2900,
          },
        ],
      },
    ],
  };

  const offlineB: SyncPayload = {
    ...basePayloadA,
    updatedAt: 3200,
    devices: [
      {deviceId: 'dev-b', deviceName: 'Phone', lastSeenAt: 3200, platform: 'Android'},
    ],
    workingCopies: [
      {
        ...basePayloadA.workingCopies[0],
        bookmarks: [1, 7],
        annotations: [
          {
            ...basePayloadA.workingCopies[0].annotations[0],
            comment: 'Edited on B',
            updatedAt: 3200,
          },
          {
            id: 'ann-only-b',
            pageNumber: 3,
            tool: 'note',
            x: 0.7,
            y: 0.4,
            w: 0.2,
            h: 0.15,
            text: 'Note from B',
            color: '#DBEAFE',
            strokeWidth: 1,
            createdAt: 3100,
            updatedAt: 3100,
          },
        ],
      },
    ],
  };

  const {merged, conflicts} = mergeSyncPayloads(offlineA, offlineB, lastSyncedAt);
  const mergedAnns = merged.workingCopies[0].annotations;
  assert(
    mergedAnns.some((a) => a.id === 'ann-only-a') &&
      mergedAnns.some((a) => a.id === 'ann-only-b'),
    'Both offline-added notes must survive merge'
  );
  assert(
    conflicts.length === 1 && mergedAnns.length === 4,
    `Expected 1 conflict and 4 preserved annotations (both versions kept), got ${conflicts.length} conflicts and ${mergedAnns.length} annotations`
  );
  assert(
    merged.workingCopies[0].bookmarks.join(',') === '1,4,7',
    'Bookmarks union merge failed'
  );
  assert(merged.devices.length === 2, 'Both devices should be listed');
  console.log('PASS [3/4]: Offline edits on both devices merge per item with zero data loss and conflict preservation');
  passed++;

  // 4. Large payload encryption/decryption performance
  const bigText = 'x'.repeat(250_000);
  const bigPayload: SyncPayload = {
    ...basePayloadA,
    workingCopies: [
      {
        ...basePayloadA.workingCopies[0],
        pdfBase64: bigText,
      },
    ],
  };
  const bigEnv = await encryptSyncPayload(bigPayload, 'secret-pass-123', 'dev-a');
  const bigDec = await decryptSyncPayload(bigEnv, 'secret-pass-123');
  assert(bigDec.workingCopies[0].pdfBase64?.length === 250_000, 'Large payload round-trip failed');
  console.log('PASS [4/4]: Large ~250KB encrypted sync payload round-trip passed');
  passed++;

  console.log(`\nSTEP 2 AUTOSAVE & SYNC SUMMARY: ${passed}/4 PASSED`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
