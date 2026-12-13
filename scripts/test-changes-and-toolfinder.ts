/**
 * Automated verification for:
 * 1. Sticky Note Customization (10 presets + custom hex WCAG contrast + direct swatches + pinnedEveryPage)
 * 2. Changes Panel Engine (28 mixed changes across all 10 strictly separate sections, filters, sort, timeline, MD & PDF export)
 * 3. Tool Finder Engine ("Find a tool", Ctrl+K, 14 English/typo/Hindi/Hinglish queries, disabled states)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';
import {
  STICKY_COLOR_PRESETS,
  resolveStickyPalette,
} from '../src/engines/stickyNotesEngine';
import {
  CHANGE_SECTIONS,
  collectWorkingCopyChanges,
  exportChangesToMarkdown,
  exportChangesToPdf,
  filterAndSortChanges,
  getRecentChangesTimeline,
  labelForColorHex,
} from '../src/engines/changesEngine';
import {
  TOOL_CATEGORIES,
  TOOL_FINDER_REGISTRY,
  searchTools,
} from '../src/engines/toolFinderEngine';
import type {
  HistoryEntry,
  NotebookStickyNote,
  PdfAnnotation,
  StylusStroke,
} from '../src/types/document';

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

async function main() {
  console.log('Running Sticky Customization, Changes Panel & Tool Finder tests...\n');

  await test('Sticky customization: 10 presets + arbitrary custom hex colours resolve with readable contrast', () => {
    assert.ok(
      STICKY_COLOR_PRESETS.length >= 10,
      `Expected >= 10 presets, got ${STICKY_COLOR_PRESETS.length}`
    );
    for (const preset of STICKY_COLOR_PRESETS) {
      for (const filter of ['normal', 'sepia', 'dark'] as const) {
        const pal = resolveStickyPalette(preset.bg, filter);
        assert.ok(pal.bg.startsWith('#'), `Invalid bg for ${preset.id}`);
        assert.ok(pal.text.startsWith('#'), `Invalid text for ${preset.id}`);
        assert.ok(pal.border.startsWith('#'), `Invalid border for ${preset.id}`);
      }
    }
    // Custom dark navy hex -> should pick light text in normal mode, not fall back to yellow!
    const navy = resolveStickyPalette('#1E3A8A', 'normal');
    assert.equal(navy.bg.toLowerCase(), '#1e3a8a');
    assert.equal(navy.text, '#F8FAFC');

    // Custom light mint-cream hex -> should pick dark ink text
    const cream = resolveStickyPalette('#E6FFFA', 'normal');
    assert.equal(cream.bg.toLowerCase(), '#e6fffa');
    assert.equal(cream.text, '#1E293B');

    // Dark reading mode adaptation for custom hex
    const customDark = resolveStickyPalette('#FFDDCC', 'dark');
    assert.notEqual(customDark.bg.toLowerCase(), '#fef08a');
    assert.ok(customDark.text.startsWith('#'));
  });

  await test('Sticky UI & AnnotationLayer: direct card swatches, color picker, font size & pinnedEveryPage fix present', () => {
    const cardSrc = fs.readFileSync(
      path.resolve('src/components/StickyNoteCard.tsx'),
      'utf8'
    );
    assert.ok(cardSrc.includes('type="color"'), 'Missing custom colour picker on StickyNoteCard');
    assert.ok(cardSrc.includes('Customize'), 'Missing labeled Customize button on StickyNoteCard');
    assert.ok(cardSrc.includes('stickyFontSize'), 'Missing stickyFontSize control on StickyNoteCard');

    const layerSrc = fs.readFileSync(
      path.resolve('src/components/AnnotationLayer.tsx'),
      'utf8'
    );
    assert.ok(
      layerSrc.includes("a.tool === 'note' && Boolean(a.pinnedEveryPage)"),
      'Missing pinnedEveryPage rendering fix in AnnotationLayer'
    );
  });

  await test('Changes Panel: 28 mixed changes strictly sorted into all 10 separate sections', async () => {
    const now = Date.now();
    const annotations: PdfAnnotation[] = [
      // 4 Highlights in different colours
      {id: 'h1', pageNumber: 1, tool: 'highlight', x: 0.1, y: 0.1, w: 0.3, h: 0.03, color: '#FDE047', strokeWidth: 1, selectedText: 'Photosynthesis converts light', createdAt: now - 10000},
      {id: 'h2', pageNumber: 1, tool: 'highlight', x: 0.1, y: 0.2, w: 0.3, h: 0.03, color: '#86EFAC', strokeWidth: 1, selectedText: 'Chlorophyll absorbs blue and red', createdAt: now - 9000},
      {id: 'h3', pageNumber: 2, tool: 'highlight', x: 0.1, y: 0.1, w: 0.3, h: 0.03, color: '#F9A8D4', strokeWidth: 1, selectedText: 'ATP synthase reaction', comment: 'Exam question likely!', createdAt: now - 8000},
      {id: 'h4', pageNumber: 3, tool: 'highlight', x: 0.1, y: 0.1, w: 0.3, h: 0.03, color: '#93C5FD', strokeWidth: 1, selectedText: 'Calvin cycle carbon fixation', createdAt: now - 7000},
      // 2 Underlines + 1 Strikethrough
      {id: 'u1', pageNumber: 1, tool: 'underline', x: 0.1, y: 0.3, w: 0.2, h: 0.02, color: '#16A34A', strokeWidth: 2, selectedText: 'Key formula', createdAt: now - 6500},
      {id: 'u2', pageNumber: 2, tool: 'underline', x: 0.1, y: 0.3, w: 0.2, h: 0.02, color: '#2563EB', strokeWidth: 2, selectedText: 'Definition of osmosis', createdAt: now - 6400},
      {id: 's1', pageNumber: 2, tool: 'strikethrough', x: 0.1, y: 0.4, w: 0.2, h: 0.02, color: '#D93025', strokeWidth: 2, selectedText: 'Outdated syllabus line', createdAt: now - 6300},
      // 3 Text Edits (original -> new, including 1 deleted)
      {id: 'te1', pageNumber: 1, tool: 'textEdit', x: 0.1, y: 0.5, w: 0.4, h: 0.05, color: '#111827', strokeWidth: 1, originalText: 'Old heading 2024', text: 'Updated heading 2026', createdAt: now - 6000},
      {id: 'te2', pageNumber: 3, tool: 'textEdit', x: 0.1, y: 0.5, w: 0.4, h: 0.05, color: '#111827', strokeWidth: 1, originalText: 'Typo word', text: 'Corrected word', createdAt: now - 5900},
      {id: 'te3', pageNumber: 4, tool: 'textEdit', x: 0.1, y: 0.5, w: 0.4, h: 0.05, color: '#111827', strokeWidth: 1, originalText: 'Removed footer', text: '', deleted: true, createdAt: now - 5800},
      // 2 Text Boxes
      {id: 'tb1', pageNumber: 1, tool: 'text', x: 0.2, y: 0.6, w: 0.3, h: 0.05, color: '#111827', strokeWidth: 1, text: 'Remember NCERT fig 3.2', createdAt: now - 5500},
      {id: 'tb2', pageNumber: 4, tool: 'text', x: 0.2, y: 0.6, w: 0.3, h: 0.05, color: '#111827', strokeWidth: 1, text: 'Extra margin note', createdAt: now - 5400},
      // 2 PDF Sticky Notes
      {id: 'n1', pageNumber: 1, tool: 'note', x: 0.72, y: 0.15, w: 0.24, h: 0.16, color: '#BAE6FD', strokeWidth: 1, title: 'Formula check', text: 'Revise before mock test', createdAt: now - 5000},
      {id: 'n2', pageNumber: 3, tool: 'note', x: 0.72, y: 0.25, w: 0.24, h: 0.16, color: '#BBF7D0', strokeWidth: 1, title: 'Doubt', text: 'Ask teacher about step 4', createdAt: now - 4900},
      // 1 Legacy Ink drawing
      {id: 'ink1', pageNumber: 2, tool: 'ink', x: 0.1, y: 0.2, w: 0.2, h: 0.1, color: '#1D4ED8', strokeWidth: 2, createdAt: now - 4500},
      // 3 Shapes & Stamps
      {id: 'sh1', pageNumber: 1, tool: 'rect', x: 0.1, y: 0.7, w: 0.2, h: 0.1, color: '#D93025', strokeWidth: 2, createdAt: now - 4000},
      {id: 'sh2', pageNumber: 2, tool: 'oval', x: 0.3, y: 0.7, w: 0.2, h: 0.1, color: '#2563EB', strokeWidth: 2, createdAt: now - 3900},
      {id: 'st1', pageNumber: 5, tool: 'stamp', x: 0.5, y: 0.1, w: 0.2, h: 0.06, color: '#16A34A', strokeWidth: 2, stampKind: 'APPROVED', createdAt: now - 3800},
      // 2 Images & Signatures
      {id: 'im1', pageNumber: 3, tool: 'image', x: 0.1, y: 0.6, w: 0.2, h: 0.2, color: '#000', strokeWidth: 1, imageDataUrl: 'data:image/png;base64,AAA', createdAt: now - 3500},
      {id: 'sg1', pageNumber: 5, tool: 'signature', x: 0.6, y: 0.8, w: 0.2, h: 0.08, color: '#000', strokeWidth: 1, imageDataUrl: 'data:image/png;base64,BBB', createdAt: now - 3400},
    ];

    const notebookStickies: NotebookStickyNote[] = [
      {id: 'nb1', pageNumber: 2, x: 0.7, y: 0.2, color: '#DDD6FE', title: 'Notebook recap', text: 'Summary of chapter 2', createdAt: now - 3000},
    ];

    const stylusStrokes: StylusStroke[] = [
      {
        id: 'sty1',
        pageNumber: 1,
        surface: 'pdf',
        tool: 'pen',
        color: '#1D4ED8',
        width: 2.5,
        opacity: 1,
        points: [{x: 0.1, y: 0.1, p: 0.5}, {x: 0.2, y: 0.2, p: 0.6}],
        createdAt: now - 2500,
      },
      {
        id: 'sty2',
        pageNumber: 4,
        surface: 'notebook',
        tool: 'pencil',
        color: '#334155',
        width: 2,
        opacity: 0.8,
        points: [{x: 0.3, y: 0.3, p: 0.5}, {x: 0.4, y: 0.35, p: 0.5}],
        createdAt: now - 2400,
      },
    ];

    const bookmarks = [1, 4];
    const historyEntries: HistoryEntry[] = [
      {id: 'hist1', createdAt: now - 1000, operation: 'Add Watermark ("DRAFT")', sourceName: 'bio.pdf', outputName: 'bio.pdf', sourceSize: 1000, outputSize: 1100},
      {id: 'hist2', createdAt: now - 500, operation: 'Rotate Page 2 (+90°)', sourceName: 'bio.pdf', outputName: 'bio.pdf', sourceSize: 1100, outputSize: 1120},
    ];

    const items = collectWorkingCopyChanges({
      annotations,
      notebookStickies,
      stylusStrokes,
      bookmarks,
      historyEntries,
    });

    // 4 highlights + 1 highlight comment + 3 underline/strike + 3 textEdits + 2 textBoxes + 3 stickies + 3 drawings + 3 shapes/stamps + 2 images/sigs + 2 bookmarks + 2 page/watermark history = 28!
    assert.equal(items.length, 28, `Expected 28 total change items, got ${items.length}`);

    // Verify ALL 10 separate sections are populated
    const countsBySection = new Map<string, number>();
    for (const sec of CHANGE_SECTIONS) {
      countsBySection.set(sec.id, 0);
    }
    for (const item of items) {
      countsBySection.set(item.section, (countsBySection.get(item.section) ?? 0) + 1);
    }
    assert.equal(CHANGE_SECTIONS.length, 10, 'Expected exactly 10 sections');
    for (const sec of CHANGE_SECTIONS) {
      assert.ok(
        (countsBySection.get(sec.id) ?? 0) >= 1,
        `Section "${sec.id}" should have >= 1 item`
      );
    }

    // Verify textEdit carries original -> new diff preview
    const te1 = items.find((i) => i.sourceId === 'te1');
    assert.ok(te1?.preview.includes('Old heading 2024'), 'Missing original text in textEdit preview');
    assert.ok(te1?.preview.includes('Updated heading 2026'), 'Missing updated text in textEdit preview');

    // Verify filters: Only this page (p.1)
    const onlyP1 = filterAndSortChanges(items, {
      search: '',
      section: 'all',
      color: 'all',
      onlyCurrentPage: true,
      currentPage: 1,
      timeFilter: 'all',
      sortBy: 'page',
    });
    assert.ok(onlyP1.length >= 6);
    assert.ok(onlyP1.every((i) => i.pageNumber === 1));

    // Verify search filter
    const searchCalvin = filterAndSortChanges(items, {
      search: 'Calvin',
      section: 'all',
      color: 'all',
      onlyCurrentPage: false,
      currentPage: 1,
      timeFilter: 'all',
      sortBy: 'page',
    });
    assert.equal(searchCalvin.length, 1);
    assert.equal(searchCalvin[0].pageNumber, 3);

    // Verify colour label helper
    assert.ok(labelForColorHex('#86EFAC').toLowerCase().includes('green'));

    // Verify recent timeline ordering (newest first)
    const recent = getRecentChangesTimeline(items, 5);
    assert.equal(recent.length, 5);
    assert.ok(recent[0].updatedAt >= recent[1].updatedAt);

    // Verify Markdown export
    const md = exportChangesToMarkdown('Biology-Notes.pdf', items);
    assert.ok(md.includes('# Change Summary'));
    assert.ok(md.includes('Old heading 2024'));
    assert.ok(md.includes('Updated heading 2026'));

    // Verify PDF export produces a valid multi-section PDF
    const pdfBytes = await exportChangesToPdf('Biology-Notes.pdf', items);
    assert.ok(pdfBytes.byteLength > 800, 'Exported Changes PDF is unexpectedly tiny');
    const parsedPdf = await PDFDocument.load(pdfBytes);
    assert.ok(parsedPdf.getPageCount() >= 1);
  });

  await test('Tool Finder: central registry, 14 queries (typos + Hindi/Hinglish), disabled states', () => {
    // Check all 7 categories exist
    const catsPresent = new Set(TOOL_FINDER_REGISTRY.map((t) => t.category));
    for (const cat of TOOL_CATEGORIES) {
      assert.ok(catsPresent.has(cat), `Missing category ${cat} in TOOL_FINDER_REGISTRY`);
    }
    // Every item has explain + location + keywords
    for (const item of TOOL_FINDER_REGISTRY) {
      assert.ok(item.explain.length > 10, `Missing explain on ${item.id}`);
      assert.ok(item.location.length > 3, `Missing location on ${item.id}`);
      assert.ok(item.keywords.length >= 2, `Missing keywords on ${item.id}`);
    }

    const expectedTopMatches: [string, string][] = [
      ['highlter', 'tool-highlight'],      // typo (dropped letters)
      ['lasr', 'tool-laser'],              // typo
      ['stiky', 'tool-sticky-note'],       // typo
      ['marker', 'tool-highlight'],        // synonym
      ['write with pen', 'tool-stylus'],   // natural phrase
      ['dark', 'tool-dark-mode'],          // English
      ['andhera', 'tool-dark-mode'],       // Hindi/Hinglish
      ['zoom', 'tool-zoom-in'],            // Zoom
      ['sync', 'settings-sync'],           // Sync
      ['badlav', 'tool-changes-panel'],    // Hindi/Hinglish for changes
      ['panna', 'studio-pages'],           // Hindi/Hinglish for page
      ['kholo', 'tool-open-pdf'],          // Hindi/Hinglish for open
      ['cornell', 'tool-study-notes'],     // Study notes
      ['hastakshar', 'tool-signature'],    // Hindi/Hinglish for signature
    ];

    for (const [query, expectedId] of expectedTopMatches) {
      const results = searchTools(query, true);
      assert.ok(results.length > 0, `No results for "${query}"`);
      const top3Ids = results.slice(0, 3).map((r) => r.tool.id);
      assert.ok(
        top3Ids.includes(expectedId),
        `Query "${query}" expected "${expectedId}" in top 3, got [${top3Ids.join(', ')}]`
      );
    }

    // Disabled reason when no PDF is open
    const noPdfResults = searchTools('highlight', false);
    const hl = noPdfResults.find((r) => r.tool.id === 'tool-highlight');
    assert.equal(hl?.disabled, true);
    assert.equal(hl?.disabledReason, 'Needs a PDF open');

    const syncNoPdf = searchTools('sync', false);
    const sy = syncNoPdf.find((r) => r.tool.id === 'settings-sync');
    assert.equal(sy?.disabled, false);
    assert.equal(sy?.disabledReason, undefined);
  });

  await test('Wiring check: App.tsx & PdfReader.tsx expose Ctrl+K, Find a tool button & Changes tab', () => {
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('ToolFinderModal'), 'ToolFinderModal not wired in App.tsx');
    assert.ok(appSrc.includes("e.key.toLowerCase() === 'k'"), 'Ctrl+K shortcut missing in App.tsx');
    assert.ok(appSrc.includes('data-tool-finder-trigger="true"'), 'Header trigger missing in App.tsx');

    const readerSrc = fs.readFileSync(path.resolve('src/components/PdfReader.tsx'), 'utf8');
    assert.ok(readerSrc.includes('<ChangesPanel'), 'ChangesPanel not rendered in PdfReader.tsx');
    assert.ok(readerSrc.includes("id: 'changes'"), 'Changes tab missing in PdfReader left rail');
    assert.ok(readerSrc.includes('highlightedChangeId'), 'highlightedChangeId jump-flash missing in PdfReader.tsx');
  });

  console.log(`\n${passed} passed, ${process.exitCode ? 'some failed' : '0 failed'}.`);
}

void main();
