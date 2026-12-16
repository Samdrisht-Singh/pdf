import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  findOrphanedRecentHashesAfterVaultDelete,
  formatShortFileName,
  getNearDuplicateGroupKey,
  groupNearDuplicateItems,
  reconcileRecentDocumentsList,
} from '../src/engines/fileDisplayEngine';
import type {RecentDocumentRecord} from '../src/engines/sessionRestoreEngine';

let passed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('\n=== Layout Cleanup & Files Default Verification ===\n');

test('Short display names strip ChatGPT_, -(1), and timestamps while keeping numbered series distinct', () => {
  assert.equal(formatShortFileName('ChatGPT_Physics_Notes-(1).pdf'), 'Physics_Notes.pdf');
  assert.equal(formatShortFileName('ChatGPT_Calculus (2)_2025-12-15.pdf'), 'Calculus.pdf');
  assert.equal(formatShortFileName('Biology_Chapter_1_20251215_143005.pdf'), 'Biology_Chapter_1.pdf');
  assert.equal(formatShortFileName('OrganicChem-copy (1).pdf'), 'OrganicChem.pdf');
  // Preserve distinct numbered files (e.g. EVS-1, EVS-2)
  assert.equal(formatShortFileName('EVS-1.pdf'), 'EVS-1.pdf');
  assert.equal(formatShortFileName('EVS-2.pdf'), 'EVS-2.pdf');
  assert.notEqual(getNearDuplicateGroupKey('EVS-1.pdf'), getNearDuplicateGroupKey('EVS-2.pdf'));
});

test('Near-duplicate versions group cleanly under one primary entry', () => {
  const groups = groupNearDuplicateItems([
    {id: '1', name: 'ChatGPT_Polity_Notes-(1).pdf', updatedAt: 200},
    {id: '2', name: 'Polity_Notes.pdf', updatedAt: 100},
    {id: '3', name: 'Polity_Notes_2025-12-15.pdf', updatedAt: 300},
    {id: '4', name: 'EVS-1.pdf', updatedAt: 150},
    {id: '5', name: 'EVS-2.pdf', updatedAt: 160},
  ]);

  assert.equal(groups.length, 3);
  const polity = groups.find((g) => g.versions.length === 3);
  assert.ok(polity);
  assert.equal(polity!.primary.id, '3');
  assert.equal(polity!.displayName, 'Polity_Notes.pdf');
});

test('Recent vs Library count reconciliation cleans orphaned recent entries after library delete', () => {
  const recent: RecentDocumentRecord[] = [
    {
      contentHash: 'h1',
      activeCopyId: 'c1',
      vaultFileId: 'v1',
      name: 'Notes.pdf',
      numPages: 12,
      lastPage: 4,
      scrollTop: 0,
      scrollOffsetRatio: 0,
      zoom: 1,
      fitMode: 'width',
      viewMode: 'continuous',
      notebookMode: false,
      readingFilter: 'normal',
      lastOpenedAt: 2000,
      lastModifiedAt: 2000,
    },
    {
      contentHash: 'h2',
      activeCopyId: 'c2',
      vaultFileId: 'v2',
      name: 'Deleted.pdf',
      numPages: 5,
      lastPage: 1,
      scrollTop: 0,
      scrollOffsetRatio: 0,
      zoom: 1,
      fitMode: 'width',
      viewMode: 'continuous',
      notebookMode: false,
      readingFilter: 'normal',
      lastOpenedAt: 1000,
      lastModifiedAt: 1000,
    },
  ];
  const deleted = [{id: 'v2', contentHash: 'h2', name: 'Deleted.pdf'}];
  const remaining = [{id: 'v1', contentHash: 'h1', name: 'Notes.pdf', extension: 'pdf'}];

  const orphans = findOrphanedRecentHashesAfterVaultDelete(deleted, remaining, recent);
  assert.deepEqual(orphans, ['h2']);

  const reconciled = reconcileRecentDocumentsList(recent, remaining);
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].contentHash, 'h1');
});

test('FilesDrawer defaults to File Library, shows Continue row, and follows exact sidebar order', () => {
  const src = fs.readFileSync(path.resolve('src/components/FilesDrawer.tsx'), 'utf8');
  assert.ok(
    src.includes("useState<DrawerSection>('library')"),
    'FilesDrawer must default to File Library'
  );
  assert.ok(
    src.includes('Continue where you left off'),
    'File Library must show slim Continue where you left off row'
  );
  assert.ok(
    src.includes('See all recent'),
    'File Library must include See all recent link'
  );

  // Verify exact sidebar order: File Library, Recent, Quick Actions, History, Settings, About
  const idxLib = src.indexOf("id: 'library'");
  const idxRec = src.indexOf("id: 'recent'");
  const idxDoc = src.indexOf("id: 'documents'");
  const idxHist = src.indexOf("id: 'history'");
  const idxSet = src.indexOf("id: 'settings'");
  const idxAbout = src.indexOf("id: 'status'");
  assert.ok(
    idxLib > -1 &&
      idxLib < idxRec &&
      idxRec < idxDoc &&
      idxDoc < idxHist &&
      idxHist < idxSet &&
      idxSet < idxAbout,
    'Sidebar order must be File Library, Recent, Quick Actions, History, Settings, About'
  );
});

test('Reader chrome merged into at most 2 rows with renamed switches, single save state & no duplicate History/My Copy', () => {
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const wcSrc = fs.readFileSync(path.resolve('src/components/WorkingCopyBar.tsx'), 'utf8');
  const readerSrc = fs.readFileSync(path.resolve('src/components/PdfReader.tsx'), 'utf8');

  assert.ok(wcSrc.includes('Original file'), 'Top switch must say Original file');
  assert.ok(wcSrc.includes('My copy'), 'Top switch must say My copy');
  assert.ok(wcSrc.includes('<span>Copy</span>'), 'Single Copy menu trigger expected');
  assert.ok(!wcSrc.includes("<span>History</span>"), 'Duplicate History button must be removed from Copy bar');
  assert.ok(!wcSrc.includes("activeCopy?.name ?? 'My Copy'"), 'Duplicate My Copy label must be removed');

  assert.ok(readerSrc.includes('Page view'), 'Bottom switch must say Page view');
  assert.ok(readerSrc.includes('Notebook view'), 'Bottom switch must say Notebook view');
  assert.ok(!appSrc.includes('topStrip={'), 'App must not render a 3rd topStrip chrome row');
  assert.ok(appSrc.includes('variant="inline"'), 'WorkingCopyBar must merge inline into tab strip right side');
  assert.ok(
    !appSrc.includes('Apply ({totalPendingPdfAnnotations})'),
    'Ambiguous Apply (N) label must be replaced with clear bake/save tooltip'
  );
  assert.ok(
    appSrc.includes('Scroll tabs left') && appSrc.includes('Scroll tabs right'),
    'Tab strip must include horizontal scroll arrows'
  );
  assert.ok(
    appSrc.includes('loadLeftPanelMode') && appSrc.includes('saveLeftPanelMode'),
    'Collapsible left panel must remember state across reloads'
  );
});

test('Left rail History shows unread-only badge & Settings includes Reading width preference', () => {
  const readerSrc = fs.readFileSync(path.resolve('src/components/PdfReader.tsx'), 'utf8');
  const filesSrc = fs.readFileSync(path.resolve('src/components/FilesDrawer.tsx'), 'utf8');

  assert.ok(
    readerSrc.includes('unreadChangesCount > 0'),
    'Left rail History badge must show only for unread items'
  );
  assert.ok(
    filesSrc.includes('Reading width'),
    'Settings must include Reading width (Narrow, Comfortable, Wide)'
  );
});

console.log(`\n${passed} passed, ${process.exitCode ? 'some failed' : '0 failed'}.\n`);
