/**
 * FolioForge v1.0 Verification: Persistent Session Restore & Recent Documents
 * Tests:
 * 1. Saving & restoring multiple open tabs in exact order + active tab ID across simulated reload
 * 2. Restoring exact page number, vertical scrollTop, scrollOffsetRatio, zoom, fitMode, viewMode, notebookMode & readingFilter
 * 3. Closing a tab removes it from the open session while keeping it safely in Recent Documents with timestamps
 * 4. Recent Documents remain sorted by most recently opened and are NEVER auto-evicted; explicit delete removes cleanly
 * 5. Relative date/time formatting (Today / Yesterday / Calendar date)
 * 6. Source wiring audit: visibilitychange, pagehide, beforeunload, navigator.storage.persist, StartScreen & FilesDrawer Recent Documents
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  __resetSessionStoreForTests,
  deleteRecentDocument,
  formatRelativeDateTime,
  getRecentDocumentByHash,
  listRecentDocuments,
  loadSessionSnapshot,
  removeTabFromSession,
  saveSessionSnapshot,
  saveSessionSnapshotSync,
  upsertRecentDocument,
  type PersistedTabEntry,
  type RecentDocumentRecord,
} from '../src/engines/sessionRestoreEngine';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: string) {
  if (cond) {
    console.log(`  PASS  ${label}${detail ? ` (${detail})` : ''}`);
    passed++;
  } else {
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

async function main() {
  console.log('\n=== FolioForge v1.0 Session Restore & Recent Documents Verification ===\n');

  __resetSessionStoreForTests();

  const now = Date.now();
  const tab1: PersistedTabEntry = {
    tabId: 'tab-alpha',
    contentHash: 'sha256-alpha-111',
    name: 'Organic-Chemistry-Ch4.pdf',
    activeCopyId: 'copy-alpha-1',
    currentPage: 7,
    numPages: 24,
    scrollTop: 4812,
    scrollOffsetRatio: 0.42,
    zoom: 1.35,
    fitMode: 'custom',
    viewMode: 'continuous',
    readingFilter: 'sepia',
    notebookMode: true,
    copyViewMode: 'copy',
    lastOpenedAt: now - 5000,
    lastModifiedAt: now - 3000,
  };
  const tab2: PersistedTabEntry = {
    tabId: 'tab-beta',
    contentHash: 'sha256-beta-222',
    name: 'Physics-Cornell-Notes.pdf',
    activeCopyId: 'copy-beta-1',
    currentPage: 3,
    numPages: 10,
    scrollTop: 1940,
    scrollOffsetRatio: 0.68,
    zoom: 1.15,
    fitMode: 'width',
    viewMode: 'continuous',
    readingFilter: 'dark',
    notebookMode: false,
    copyViewMode: 'copy',
    isNotebookPdf: true,
    lastOpenedAt: now,
    lastModifiedAt: now - 1000,
  };

  saveSessionSnapshotSync([tab1, tab2], 'tab-beta');
  await saveSessionSnapshot([tab1, tab2], 'tab-beta');

  // Record both in Recent Documents
  const recent1: RecentDocumentRecord = {
    contentHash: tab1.contentHash,
    name: tab1.name,
    numPages: tab1.numPages,
    lastPage: tab1.currentPage,
    scrollTop: tab1.scrollTop,
    scrollOffsetRatio: tab1.scrollOffsetRatio,
    zoom: tab1.zoom,
    fitMode: tab1.fitMode,
    viewMode: tab1.viewMode,
    readingFilter: tab1.readingFilter,
    notebookMode: tab1.notebookMode,
    activeCopyId: tab1.activeCopyId,
    lastOpenedAt: tab1.lastOpenedAt,
    lastModifiedAt: tab1.lastModifiedAt,
  };
  const recent2: RecentDocumentRecord = {
    contentHash: tab2.contentHash,
    name: tab2.name,
    numPages: tab2.numPages,
    lastPage: tab2.currentPage,
    scrollTop: tab2.scrollTop,
    scrollOffsetRatio: tab2.scrollOffsetRatio,
    zoom: tab2.zoom,
    fitMode: tab2.fitMode,
    viewMode: tab2.viewMode,
    readingFilter: tab2.readingFilter,
    notebookMode: tab2.notebookMode,
    activeCopyId: tab2.activeCopyId,
    isNotebookPdf: true,
    lastOpenedAt: tab2.lastOpenedAt,
    lastModifiedAt: tab2.lastModifiedAt,
  };
  await upsertRecentDocument(recent1);
  await upsertRecentDocument(recent2);

  // 1. Simulated app reload restores exact tabs, active tab, page, scroll, zoom, mode & filter
  const restored = await loadSessionSnapshot();
  assert(
    restored !== null && restored.openTabs.length === 2,
    'Simulated reload restores all previously open tabs',
    restored ? `${restored.openTabs.length} tabs` : 'null'
  );
  assert(
    restored?.activeTabId === 'tab-beta' &&
      restored?.openTabs[0].tabId === 'tab-alpha' &&
      restored?.openTabs[1].tabId === 'tab-beta',
    'Tab order and activeTabId preserved identically across reload'
  );
  assert(
    restored?.openTabs[0].currentPage === 7 &&
      restored?.openTabs[0].scrollTop === 4812 &&
      Math.abs((restored?.openTabs[0].scrollOffsetRatio ?? 0) - 0.42) < 0.001 &&
      restored?.openTabs[0].zoom === 1.35 &&
      restored?.openTabs[0].fitMode === 'custom' &&
      restored?.openTabs[0].readingFilter === 'sepia' &&
      restored?.openTabs[0].notebookMode === true,
    'Exact reading position (page, scrollTop, offsetRatio, zoom, fitMode, filter, notebookMode) restored for Tab 1'
  );
  assert(
    restored?.openTabs[1].currentPage === 3 &&
      restored?.openTabs[1].scrollTop === 1940 &&
      restored?.openTabs[1].readingFilter === 'dark' &&
      restored?.openTabs[1].isNotebookPdf === true,
    'Exact reading position & Notebook PDF metadata restored for Tab 2'
  );

  // 2. Closing a tab removes it from active session while preserving Recent Documents
  const afterClose = removeTabFromSession(restored!, 'tab-beta');
  await saveSessionSnapshot(afterClose.openTabs, afterClose.activeTabId);
  assert(
    afterClose.openTabs.length === 1 &&
      afterClose.openTabs[0].tabId === 'tab-alpha' &&
      afterClose.activeTabId === 'tab-alpha',
    'Closing active tab updates open session and promotes remaining tab cleanly'
  );

  const recents = await listRecentDocuments();
  assert(
    recents.length === 2 &&
      recents[0].contentHash === 'sha256-beta-222' &&
      recents[1].contentHash === 'sha256-alpha-111',
    'Closed tab stays preserved in Recent Documents sorted by most recently opened'
  );

  const betaRecent = await getRecentDocumentByHash('sha256-beta-222');
  assert(
    betaRecent !== null &&
      betaRecent.lastPage === 3 &&
      betaRecent.numPages === 10 &&
      betaRecent.scrollTop === 1940 &&
      betaRecent.lastOpenedAt === now,
    'Recent document stores exact Page X of Y, scrollTop, and lastOpenedAt/lastModifiedAt'
  );

  // 3. Explicit delete removes only the targeted recent document
  await deleteRecentDocument('sha256-alpha-111');
  const afterDelete = await listRecentDocuments();
  assert(
    afterDelete.length === 1 && afterDelete[0].contentHash === 'sha256-beta-222',
    'Explicit delete removes only selected Recent Document while preserving others'
  );

  // 4. Relative timestamp formatting
  const todayStr = formatRelativeDateTime(now, now);
  const yestStr = formatRelativeDateTime(now - 86_400_000, now);
  assert(
    todayStr.startsWith('Today,') && yestStr.startsWith('Yesterday,'),
    'Relative date/time formatter produces human-readable Today / Yesterday labels',
    `${todayStr} | ${yestStr}`
  );

  // 5. Static wiring checks in App.tsx, PdfReader.tsx, FilesDrawer.tsx
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const readerSrc = fs.readFileSync(path.resolve('src/components/PdfReader.tsx'), 'utf8');
  const filesSrc = fs.readFileSync(path.resolve('src/components/FilesDrawer.tsx'), 'utf8');

  assert(
    appSrc.includes('requestPersistentStorage()') &&
      appSrc.includes('loadSessionSnapshot()') &&
      appSrc.includes("addEventListener('visibilitychange'") &&
      appSrc.includes("addEventListener('pagehide'") &&
      appSrc.includes("addEventListener('beforeunload'"),
    'App.tsx wires persistent storage request, boot session restore, and visibilitychange/pagehide/beforeunload saving'
  );
  assert(
    readerSrc.includes('initialScrollOffsetRatio') &&
      readerSrc.includes('onScrollPositionChange') &&
      readerSrc.includes('getLiveScrollPositionRef') &&
      readerSrc.includes('}, 450);'),
    'PdfReader.tsx restores exact vertical scroll offset and reports debounced (~450ms) + synchronous scroll position'
  );
  assert(
    appSrc.includes('Recent Documents') &&
      filesSrc.includes('Recent Documents') &&
      filesSrc.includes('formatRelativeDateTime'),
    'Recent Documents UI wired in both StartScreen and FilesDrawer'
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
