/**
 * Step 8 Verification Suite: Viral Study Packs (.folio), Optional Attribution Footer & Offline PWA
 * Run: npx tsx scripts/test-step8-studypack-pwa.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import {PDFDocument, StandardFonts} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  DEFAULT_ATTRIBUTION_TEXT,
  exportStudyPackFolio,
  inspectStudyPackFolio,
  sanitizeFolioFileName,
  stampOptionalAttributionFooter,
} from '../src/engines/studyPackEngine';
import {exportNotebookViewToPdf} from '../src/engines/notebookExportEngine';
import {
  buildExamCheatSheetData,
  exportExamCheatSheetPdf,
} from '../src/engines/examPowerEngine';
import {computePdfSha256} from '../src/engines/workingCopyDb';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
} from '../src/utils/notebookTheme';
import {DEFAULT_STUDY_MODE_STATE} from '../src/engines/studyModeEngine';
import {createEmptyNotebook} from '../src/engines/studyNotesEngine';
import {DEFAULT_PREFERENCES} from '../src/utils/storage';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL: ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function createSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([595, 842]);
  p1.drawText('Chapter 4: Thermodynamics & Entropy', {
    x: 48,
    y: 780,
    size: 16,
    font,
  });
  p1.drawText('The second law states that total entropy of an isolated system never decreases.', {
    x: 48,
    y: 740,
    size: 11,
    font,
  });
  return doc.save();
}

async function extractPdfText(pdfBytes: Uint8Array): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    useWorkerFetch: false,
  });
  const doc = await loadingTask.promise;
  const chunks: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    chunks.push(
      tc.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
    );
  }
  await loadingTask.destroy();
  return chunks.join('\n');
}

async function main() {
  console.log('\n=== Step 8: .folio Study Packs, Optional Attribution & Offline PWA ===\n');

  const samplePdfBytes = await createSamplePdfBytes();
  const sampleHash = await computePdfSha256(samplePdfBytes);

  await test('1. Full .folio Study Pack round-trip with embedded PDF preserves all workspace data', async () => {
    const exported = await exportStudyPackFolio({
      packTitle: 'Thermodynamics Ch. 4 Revision',
      author: 'Aarav · Batch B',
      description: 'Includes highlights, Cornell cues, occlusion masks, snips & templates',
      docName: 'thermo-ch4.pdf',
      contentHash: sampleHash,
      numPages: 1,
      includePdf: true,
      pdfBytes: samplePdfBytes,
      includeAttribution: false,
      payload: {
        annotations: [
          {
            id: 'hl-1',
            pageNumber: 1,
            tool: 'highlight',
            x: 0.1,
            y: 0.2,
            w: 0.5,
            h: 0.04,
            color: '#fde047',
            strokeWidth: 2,
            text: 'Total entropy of an isolated system never decreases.',
            createdAt: 1000,
          },
        ],
        stylusStrokes: [
          {
            id: 'st-1',
            surface: 'pdf',
            pageNumber: 1,
            tool: 'pen',
            color: '#1e3a8a',
            width: 2.5,
            opacity: 1,
            createdAt: 1000,
            points: [
              {x: 0.1, y: 0.1, p: 0.5},
              {x: 0.3, y: 0.2, p: 0.7},
            ],
          },
        ],
        notebookDocState: {
          ...EMPTY_NOTEBOOK_DOC_STATE,
          marginNotes: {'p1-b1': 'Key exam law'},
          cornellCues: {'1': 'What does the 2nd law say?'},
          stickyNotes: [
            {
              id: 'sn-1',
              pageNumber: 1,
              x: 0.5,
              y: 0.4,
              color: '#fef08a',
              text: 'Check Carnot efficiency derivation',
              createdAt: 1000,
            },
          ],
        },
        notebookTheme: {...DEFAULT_NOTEBOOK_THEME, paperStyle: 'cornell'},
        studyNotebooks: [
          {
            ...createEmptyNotebook({
              docKey: 'thermo-ch4.pdf',
              docName: 'thermo-ch4.pdf',
              title: 'Physics Notes',
            }),
            id: 'nb-1',
            entries: [
              {
                id: 'ne-1',
                pageNumber: 1,
                cue: 'Entropy unit?',
                note: 'J/K (Joules per Kelvin)',
                createdAt: 1000,
                updatedAt: 2000,
              },
            ],
          },
        ],
        studyModeState: {
          ...DEFAULT_STUDY_MODE_STATE,
          doubts: [
            {
              id: 'd-1',
              pageNumber: 1,
              text: 'Is reversible adiabatic always isentropic?',
              createdAt: 1000,
              resolved: false,
            },
          ],
          occlusionMasks: [
            {
              id: 'occ-1',
              pageNumber: 1,
              x: 0.2,
              y: 0.3,
              w: 0.25,
              h: 0.12,
              label: 'Carnot Formula',
              color: '#1e293b',
              createdAt: 1000,
            },
          ],
          gatekeepers: [
            {
              pageNumber: 1,
              prompt: 'State 2nd law in one sentence',
              createdAt: 1000,
            },
          ],
        },
        snips: [
          {
            id: 'snip-1',
            docKey: 'thermo-ch4.pdf',
            pageNumber: 1,
            title: 'PV Diagram',
            dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
            width: 300,
            height: 200,
            sourceRect: {x: 0.1, y: 0.2, w: 0.4, h: 0.3},
            pins: [{id: 'pin-1', x: 0.5, y: 0.5, label: 'Isothermal', color: '#dc2626'}],
            createdAt: 1000,
          },
        ],
        templateInstances: [
          {
            id: 'tpl-1',
            docKey: 'thermo-ch4.pdf',
            pageNumber: 1,
            templateId: 'formulasheet',
            title: 'Thermo Formulas',
            zoneValues: {formulas: 'dS >= dQ / T'},
            stylusStrokes: [],
            createdAt: 1000,
            updatedAt: 1000,
          },
        ],
      },
    });

    assert.equal(exported.fileName, 'thermodynamics-ch-4-revision.folio');
    assert.equal(exported.manifest.includesPdf, true);
    assert.equal(exported.manifest.includeAttribution, false);
    assert.equal(exported.manifest.contentHash, sampleHash);
    assert.equal(exported.manifest.counts.annotations, 1);
    assert.equal(exported.manifest.counts.stylusStrokes, 1);
    assert.equal(exported.manifest.counts.occlusionMasks, 1);
    assert.equal(exported.manifest.counts.snips, 1);
    assert.equal(exported.manifest.counts.templateInstances, 1);

    const inspected = await inspectStudyPackFolio(exported.bytes);
    assert.equal(inspected.valid, true);
    if (!inspected.valid) return;

    assert.equal(inspected.manifest.packTitle, 'Thermodynamics Ch. 4 Revision');
    assert.equal(inspected.manifest.author, 'Aarav · Batch B');
    assert.equal(inspected.manifest.includesPdf, true);
    assert.ok(inspected.pdfBytes && inspected.pdfBytes.byteLength === samplePdfBytes.byteLength);
    assert.equal(await computePdfSha256(inspected.pdfBytes), sampleHash);
    assert.equal(inspected.payload.annotations.length, 1);
    assert.equal(inspected.payload.stylusStrokes.length, 1);
    assert.equal(inspected.payload.notebookDocState.marginNotes['p1-b1'], 'Key exam law');
    assert.equal(inspected.payload.notebookTheme?.paperStyle, 'cornell');
    assert.equal(inspected.payload.studyModeState.occlusionMasks[0].label, 'Carnot Formula');
    assert.equal(inspected.payload.snips[0].pins[0].label, 'Isothermal');
    assert.equal(inspected.payload.templateInstances[0].zoneValues.formulas, 'dS >= dQ / T');
  });

  await test('2. Lightweight notes-only .folio pack omits PDF bytes & keeps exact SHA-256 hash', async () => {
    const light = await exportStudyPackFolio({
      packTitle: 'Thermo Notes Only',
      docName: 'thermo-ch4.pdf',
      contentHash: sampleHash,
      numPages: 1,
      includePdf: false,
      includeAttribution: true,
      payload: {
        annotations: [
          {
            id: 'hl-2',
            pageNumber: 1,
            tool: 'highlight',
            x: 0.1,
            y: 0.2,
            w: 0.4,
            h: 0.04,
            color: '#86efac',
            strokeWidth: 2,
            text: 'Reversible process delta S = 0',
            createdAt: 1000,
          },
        ],
      },
    });

    assert.equal(light.manifest.includesPdf, false);
    assert.equal(light.manifest.includeAttribution, true);
    assert.ok(light.manifest.attributionText?.includes(DEFAULT_ATTRIBUTION_TEXT));
    assert.ok(light.bytes.byteLength < samplePdfBytes.byteLength * 2);

    const inspected = await inspectStudyPackFolio(light.bytes);
    assert.equal(inspected.valid, true);
    if (!inspected.valid) return;
    assert.equal(inspected.pdfBytes, undefined);
    assert.equal(inspected.manifest.includesPdf, false);
    assert.equal(inspected.manifest.contentHash, sampleHash);
    assert.equal(inspected.payload.annotations[0].text, 'Reversible process delta S = 0');
  });

  await test('3. Corrupt, non-ZIP, or wrong-format .folio archives are cleanly rejected', async () => {
    const emptyRes = await inspectStudyPackFolio(new Uint8Array([1, 2, 3]));
    assert.equal(emptyRes.valid, false);

    const garbageRes = await inspectStudyPackFolio(
      new TextEncoder().encode('This is definitely not a zip archive at all!')
    );
    assert.equal(garbageRes.valid, false);

    const badZip = new JSZip();
    badZip.file('manifest.json', JSON.stringify({format: 'unknown-app', version: 1}));
    badZip.file('pack-data.json', JSON.stringify({}));
    const badZipBytes = await badZip.generateAsync({type: 'uint8array'});
    const badFormatRes = await inspectStudyPackFolio(badZipBytes);
    assert.equal(badFormatRes.valid, false);

    assert.equal(sanitizeFolioFileName('  Organic Chem #1!!.pdf '), 'organic-chem-1.folio');
  });

  await test('4. Optional attribution footer is OFF by default and stamps cleanly only when opted in', async () => {
    assert.equal(DEFAULT_PREFERENCES.includeExportAttribution, false);

    // Raw PDF without attribution
    const textWithout = await extractPdfText(samplePdfBytes);
    assert.equal(textWithout.includes(DEFAULT_ATTRIBUTION_TEXT), false);

    // Direct stamp helper
    const stamped = await stampOptionalAttributionFooter(samplePdfBytes, {
      author: 'Class 12',
    });
    const textStamped = await extractPdfText(stamped);
    assert.equal(textStamped.includes(DEFAULT_ATTRIBUTION_TEXT), true);
    assert.equal(textStamped.includes('Class 12'), true);

    // Notebook View PDF: OFF vs ON
    const nbOff = await exportNotebookViewToPdf({
      docName: 'thermo-ch4.pdf',
      pages: [],
      theme: DEFAULT_NOTEBOOK_THEME,
      docState: EMPTY_NOTEBOOK_DOC_STATE,
      includeAttribution: false,
    });
    assert.equal((await extractPdfText(nbOff)).includes(DEFAULT_ATTRIBUTION_TEXT), false);

    const nbOn = await exportNotebookViewToPdf({
      docName: 'thermo-ch4.pdf',
      pages: [],
      theme: DEFAULT_NOTEBOOK_THEME,
      docState: EMPTY_NOTEBOOK_DOC_STATE,
      includeAttribution: true,
    });
    assert.equal((await extractPdfText(nbOn)).includes(DEFAULT_ATTRIBUTION_TEXT), true);

    // Cheat Sheet PDF: OFF vs ON
    const sheetData = buildExamCheatSheetData({
      docName: 'thermo-ch4.pdf',
      annotations: [
        {
          id: 'hl-c1',
          pageNumber: 1,
          tool: 'highlight',
          x: 0.1,
          y: 0.1,
          w: 0.3,
          h: 0.03,
          color: '#fde047',
          strokeWidth: 2,
          text: 'Carnot efficiency = 1 - Tc / Th',
          createdAt: 1000,
        },
      ],
      studyNotebooks: [],
      notebookDocState: null,
      studyModeState: DEFAULT_STUDY_MODE_STATE,
      templateInstances: [],
    });

    const csOff = await exportExamCheatSheetPdf(sheetData, DEFAULT_NOTEBOOK_THEME, {
      includeAttribution: false,
    });
    assert.equal((await extractPdfText(csOff)).includes(DEFAULT_ATTRIBUTION_TEXT), false);

    const csOn = await exportExamCheatSheetPdf(sheetData, DEFAULT_NOTEBOOK_THEME, {
      includeAttribution: true,
    });
    assert.equal((await extractPdfText(csOn)).includes(DEFAULT_ATTRIBUTION_TEXT), true);
  });

  await test('5. PWA icons in public/ are valid PNGs with exact required dimensions', async () => {
    const expected: Array<[string, number, number]> = [
      ['public/pwa-192x192.png', 192, 192],
      ['public/pwa-512x512.png', 512, 512],
      ['public/pwa-maskable-512x512.png', 512, 512],
      ['public/apple-touch-icon.png', 180, 180],
    ];
    for (const [rel, expW, expH] of expected) {
      const buf = fs.readFileSync(path.resolve(rel));
      assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${rel} PNG signature`);
      assert.equal(buf.readUInt32BE(16), expW, `${rel} width`);
      assert.equal(buf.readUInt32BE(20), expH, `${rel} height`);
    }
  });

  await test('6. Built dist/ offline PWA artifacts (manifest, sw.js, zero external CDNs)', async () => {
    const distDir = path.resolve('dist');
    const manifestPath = path.join(distDir, 'manifest.webmanifest');
    const swPath = path.join(distDir, 'sw.js');
    const indexHtmlPath = path.join(distDir, 'index.html');

    assert.equal(fs.existsSync(manifestPath), true, 'dist/manifest.webmanifest exists');
    assert.equal(fs.existsSync(swPath), true, 'dist/sw.js exists');
    assert.equal(fs.existsSync(indexHtmlPath), true, 'dist/index.html exists');

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.ok(manifest.short_name && manifest.short_name.length <= 12, 'short_name <= 12 chars');
    assert.equal(manifest.display, 'standalone');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
    assert.ok(manifest.icons.some((i: {sizes: string; purpose?: string}) => i.sizes === '192x192'));
    assert.ok(manifest.icons.some((i: {sizes: string; purpose?: string}) => i.sizes === '512x512' && i.purpose === 'any'));
    assert.ok(manifest.icons.some((i: {sizes: string; purpose?: string}) => i.sizes === '512x512' && i.purpose === 'maskable'));
    assert.ok(
      Array.isArray(manifest.file_handlers) &&
        JSON.stringify(manifest.file_handlers).includes('.folio'),
      'manifest registers .folio file handler'
    );

    const swCode = fs.readFileSync(swPath, 'utf8');
    assert.ok(swCode.includes('precacheAndRoute'), 'SW uses Workbox precacheAndRoute');
    assert.ok(swCode.includes('index.html'), 'SW precaches index.html');
    assert.ok(swCode.includes('pdf.worker'), 'SW precaches PDF.js worker');
    assert.ok(swCode.includes('eng.traineddata.gz'), 'SW precaches English OCR model');
    assert.ok(swCode.includes('hin.traineddata.gz'), 'SW precaches Hindi OCR model');
    assert.equal(swCode.includes('fonts.googleapis.com'), false, 'Zero external Google Fonts in SW');

    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    assert.ok(html.includes('manifest.webmanifest'), 'dist/index.html links manifest.webmanifest');
    assert.equal(html.includes('https://fonts.'), false, 'Zero external font links in index.html');
    assert.equal(html.includes('cdn.jsdelivr.net'), false, 'Zero external CDN links in index.html');
  });

  console.log(`\nResult: ${passed}/${passed + failed} passed, ${failed} failed.\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
