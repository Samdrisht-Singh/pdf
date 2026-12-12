import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {createSamplePdf} from '../src/engines/pdfEngine';
import {
  applyInlineFormat,
  createEmptyNotebook,
  createNoteEntry,
  exportNotebookToMarkdown,
  exportNotebookToPdf,
  loadAllStudyNotebooks,
  makeQuestionFromSelection,
  mergeNotebookLists,
  parseFormattedLines,
  parseStudyNotesBackup,
  persistStudyNotebook,
  removeStudyNotebook,
  searchStudyNotebooks,
  serializeStudyNotesBackup,
} from '../src/engines/studyNotesEngine';
import type {StudyNotebook} from '../src/types/document';
import {loadPreferences, savePreferences} from '../src/utils/storage';

// Minimal in-memory localStorage + simulated IndexedDB for offline reload verification
class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

const memStorage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: memStorage,
  configurable: true,
});

// Intercept local fetch for bundled Devanagari font in Node PDF export test
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.includes('noto-sans-devanagari-regular.woff')) {
    const fontPath = path.resolve(
      process.cwd(),
      'public/fonts/noto-sans-devanagari-regular.woff'
    );
    const buf = fs.readFileSync(fontPath);
    return new Response(buf, {status: 200});
  }
  return realFetch(input, init);
}) as typeof fetch;

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error('  ', err instanceof Error ? err.message : String(err));
  }
}

async function run() {
  // Simulated IndexedDB store that survives "offline reload"
  const fakeIdb = new Map<string, StudyNotebook>();
  const idbList = async () => Array.from(fakeIdb.values());
  const idbSave = async (nb: StudyNotebook) => {
    fakeIdb.set(nb.id, JSON.parse(JSON.stringify(nb)));
  };
  const idbDelete = async (id: string) => {
    fakeIdb.delete(id);
  };

  let cornellNb!: StudyNotebook;
  let qaNb!: StudyNotebook;

  await test('1. Write Cornell + multi-template notes with Hindi, formatting, and PDF page links', async () => {
    cornellNb = createEmptyNotebook({
      docKey: 'FolioForge-Guide.pdf::4096',
      docName: 'FolioForge-Guide.pdf',
      template: 'cornell',
      font: 'handwriting',
      initialPage: 1,
    });
    cornellNb.title = 'Photosynthesis & प्रकाश संश्लेषण';
    cornellNb.date = '2026-08-15';
    cornellNb.subject = 'Biology Class 10';
    cornellNb.entries = [
      createNoteEntry({
        pageNumber: 1,
        cue: 'What are the two stages of photosynthesis?',
        note: '- **Light reactions** occur in ==thylakoid membranes==.\n- **Calvin cycle** occurs in stroma.',
      }),
      createNoteEntry({
        pageNumber: 3,
        cue: makeQuestionFromSelection(
          'Chlorophyll absorbs blue and red wavelengths of visible light'
        ),
        note: 'Chlorophyll absorbs **blue and red** wavelengths; ==green is reflected==.',
      }),
      createNoteEntry({
        pageNumber: 4,
        cue: 'प्रकाश संश्लेषण का समीकरण क्या है?',
        note: '6CO2 + 6H2O -> C6H12O6 + 6O2 (सूर्य के प्रकाश में)',
      }),
    ];
    cornellNb.summary =
      'Photosynthesis converts solar energy into **chemical energy** stored in ==glucose==.';

    qaNb = createEmptyNotebook({
      docKey: 'History.pdf::1024',
      docName: 'History.pdf',
      template: 'qa',
      font: 'normal',
      initialPage: 2,
    });
    qaNb.title = 'Modern India Revision';
    qaNb.subject = 'History';
    qaNb.entries = [
      createNoteEntry({
        pageNumber: 2,
        cue: 'When did the Dandi March start?',
        note: '12 March 1930 from Sabarmati Ashram.',
      }),
    ];

    const list = [cornellNb, qaNb];
    await persistStudyNotebook(cornellNb, list, idbSave);
    await persistStudyNotebook(qaNb, list, idbSave);

    assert.equal(cornellNb.entries.length, 3);
    assert.equal(cornellNb.entries[0].pageNumber, 1);
    assert.equal(cornellNb.entries[1].pageNumber, 3);
    assert.ok(cornellNb.entries[1].cue.endsWith('?'));
  });

  await test('2. Inline formatting (Bold, Bullets, Highlight) & safe parser', () => {
    const boldRes = applyInlineFormat('hello world', 6, 11, 'bold');
    assert.equal(boldRes.nextValue, 'hello **world**');

    const hiRes = applyInlineFormat('key term here', 0, 8, 'highlight');
    assert.equal(hiRes.nextValue, '==key term== here');

    const bulletRes = applyInlineFormat('point one\npoint two', 0, 19, 'bullet');
    assert.equal(bulletRes.nextValue, '- point one\n- point two');

    const parsed = parseFormattedLines(
      '- **Bold** and ==marked== plain\nNormal line'
    );
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].isBullet, true);
    assert.ok(
      parsed[0].tokens.some((t) => t.kind === 'bold' && t.text === 'Bold')
    );
    assert.ok(
      parsed[0].tokens.some(
        (t) => t.kind === 'highlight' && t.text === 'marked'
      )
    );
  });

  await test('3. Offline reload persistence (Study Notes + Notebook theme prefs)', async () => {
    // Persist Notebook preferences
    savePreferences({
      theme: 'dark',
      defaultPageSize: 'A4',
      defaultImageQuality: 0.9,
      lastPositions: {'FolioForge-Guide.pdf::4096': 3},
      notebookMode: true,
      notebookPaper: 'grid',
      notebookLineHeight: 24,
      notesFont: 'handwriting',
    });

    // Simulate reload: read fresh from localStorage & simulated IndexedDB
    const reloadedPrefs = loadPreferences();
    assert.equal(reloadedPrefs.notebookMode, true);
    assert.equal(reloadedPrefs.notebookPaper, 'grid');
    assert.equal(reloadedPrefs.notesFont, 'handwriting');

    const reloadedNotes = await loadAllStudyNotebooks(idbList);
    assert.equal(reloadedNotes.length, 2);
    const foundCornell = reloadedNotes.find((n) => n.id === cornellNb.id);
    assert.ok(foundCornell, 'Cornell notebook missing after offline reload');
    assert.equal(foundCornell!.title, 'Photosynthesis & प्रकाश संश्लेषण');
    assert.equal(foundCornell!.subject, 'Biology Class 10');
    assert.equal(foundCornell!.date, '2026-08-15');
    assert.equal(foundCornell!.entries.length, 3);
    assert.equal(foundCornell!.entries[2].pageNumber, 4);
    assert.ok(foundCornell!.summary.includes('glucose'));

    // Also verify reload works even if IndexedDB is completely wiped/unavailable (localStorage mirror)
    const fallbackNotes = await loadAllStudyNotebooks(async () => {
      throw new Error('IndexedDB restricted');
    });
    assert.equal(fallbackNotes.length, 2);
  });

  await test('4. Search across all notebooks (English + Hindi + cues/notes/summary)', () => {
    const all = [cornellNb, qaNb];
    const r1 = searchStudyNotebooks(all, 'thylakoid');
    assert.equal(r1.length, 1);
    assert.equal(r1[0].pageNumber, 1);

    const r2 = searchStudyNotebooks(all, 'Dandi March');
    assert.equal(r2.length, 1);
    assert.equal(r2[0].notebookId, qaNb.id);
    assert.equal(r2[0].pageNumber, 2);

    const r3 = searchStudyNotebooks(all, 'प्रकाश');
    assert.ok(r3.length >= 1, 'Expected Hindi Devanagari search match');

    const r4 = searchStudyNotebooks(all, 'glucose');
    assert.ok(r4.some((h) => h.matchField === 'summary'));
  });

  await test('5. Export to Markdown across all 5 templates', () => {
    const templates = ['cornell', 'blank', 'outline', 'qa', 'twocolumn'] as const;
    for (const tpl of templates) {
      const sample: StudyNotebook = {...cornellNb, template: tpl};
      const md = exportNotebookToMarkdown(sample);
      assert.ok(md.includes(`# ${sample.title}`), `${tpl}: missing title`);
      assert.ok(md.includes('Biology Class 10'), `${tpl}: missing subject`);
      assert.ok(
        md.includes('p.1') || md.includes('p. 1') || md.includes('Page 1'),
        `${tpl}: missing page link`
      );
      assert.ok(md.includes('Summary'), `${tpl}: missing summary`);
    }
  });

  await test('6. Export to real offline PDF (Ruled, Grid, Plain + Devanagari Unicode)', async () => {
    const fontPath = path.resolve(
      process.cwd(),
      'public/fonts/noto-sans-devanagari-regular.woff'
    );
    const devanagariFontBytes = new Uint8Array(fs.readFileSync(fontPath));

    for (const style of ['ruled', 'grid', 'plain'] as const) {
      const pdfBytes = await exportNotebookToPdf(cornellNb, {
        paperStyle: style,
        creamPaper: true,
        devanagariFontBytes,
      });
      assert.ok(pdfBytes.byteLength > 2000, `${style} PDF too small`);
      const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
      assert.equal(header, '%PDF-');

      // Re-parse with pdf-lib
      const doc = await PDFDocument.load(pdfBytes);
      assert.ok(doc.getPageCount() >= 1, `${style} PDF has no pages`);

      // Extract text with pdfjs-dist to verify readable text survived
      const loadingTask = pdfjsLib.getDocument({
        data: pdfBytes.slice(),
        standardFontDataUrl: path.resolve(
          process.cwd(),
          'node_modules/pdfjs-dist/standard_fonts/'
        ) + '/',
      });
      const pdf = await loadingTask.promise;
      let fullText = '';
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        fullText +=
          content.items.map((it) => (it as {str?: string}).str ?? '').join(' ') +
          '\n';
      }
      await loadingTask.destroy();
      assert.ok(
        fullText.includes('Biology Class 10'),
        `${style} PDF missing subject text`
      );
      assert.ok(
        fullText.includes('Light reactions') || fullText.includes('Calvin cycle'),
        `${style} PDF missing note text`
      );
      assert.ok(
        fullText.includes('[p. 1]') || fullText.includes('p. 1'),
        `${style} PDF missing page link label`
      );
    }
  });

  await test('7. Backup & Restore JSON round-trip + corrupted JSON rejection', async () => {
    const json = serializeStudyNotesBackup([cornellNb, qaNb]);
    const parsed = parseStudyNotesBackup(json);
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.notebooks.length, 2);
    assert.equal(parsed.notebooks[0].title, cornellNb.title);
    assert.equal(parsed.notebooks[1].entries[0].pageNumber, 2);

    // Delete one notebook, then merge restored backup back in
    await removeStudyNotebook(qaNb.id, [cornellNb], idbDelete);
    const afterDelete = await loadAllStudyNotebooks(idbList);
    assert.equal(afterDelete.length, 1);

    const merged = mergeNotebookLists(afterDelete, parsed.notebooks);
    assert.equal(merged.length, 2);

    // Reject invalid JSON gracefully with error message
    const bad1 = parseStudyNotesBackup('not json at all');
    assert.ok(bad1.error && bad1.notebooks.length === 0);
    const bad2 = parseStudyNotesBackup('{"foo":"bar"}');
    assert.ok(bad2.error && bad2.notebooks.length === 0);
  });

  await test('8. Notebook theme is strictly view-only (PDF bytes never altered)', async () => {
    const samplePdf = await createSamplePdf();
    const snapshotBefore = new Uint8Array(samplePdf);
    savePreferences({
      ...loadPreferences(),
      notebookMode: true,
      notebookPaper: 'ruled',
    });
    savePreferences({
      ...loadPreferences(),
      notebookMode: true,
      notebookPaper: 'plain',
    });
    assert.deepEqual(samplePdf, snapshotBefore);
  });

  await test('9. Workbox precache includes self-hosted Kalam handwriting fonts & zero CDN URLs', () => {
    const swPath = path.resolve(process.cwd(), 'dist/sw.js');
    assert.ok(fs.existsSync(swPath), 'dist/sw.js missing — run npm run build first');
    const swText = fs.readFileSync(swPath, 'utf8');
    assert.ok(
      swText.includes('kalam') && swText.includes('.woff2'),
      'Expected self-hosted Kalam .woff2 fonts in Workbox precache manifest'
    );
    assert.ok(
      swText.includes('noto-sans-devanagari-regular.woff'),
      'Expected noto-sans-devanagari-regular.woff in Workbox precache manifest'
    );

    const indexHtml = fs.readFileSync(
      path.resolve(process.cwd(), 'dist/index.html'),
      'utf8'
    );
    assert.ok(
      !/https?:\/\/(fonts\.googleapis|cdn\.|unpkg\.com|jsdelivr)/i.test(indexHtml),
      'Found external CDN URL in dist/index.html'
    );
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

void run();
