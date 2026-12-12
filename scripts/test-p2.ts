import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';
import {
  addHeaderFooterToPdf,
  addPageNumbersToPdf,
  addWatermarkToPdf,
  bakeAnnotationsToPdf,
  createSampleFormPdf,
  fillPdfFormFields,
  inspectPdfFormFields,
} from '../src/engines/pdfAnnotateEngine';
import {createSamplePdf, getPdfPageCount, validatePdfBytes} from '../src/engines/pdfEngine';
import type {PdfAnnotation} from '../src/types/document';

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

async function test(name: string, fn: () => Promise<string> | string) {
  try {
    const detail = await fn();
    results.push({name, passed: true, detail});
    console.log(`PASS  ${name} — ${detail}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({name, passed: false, detail: msg});
    console.error(`FAIL  ${name} — ${msg}`);
  }
}

async function main() {
  const samplePdf = await createSamplePdf();
  const samplePngBase64 = fs
    .readFileSync(path.resolve('public/pwa-192x192.png'))
    .toString('base64');
  const pngDataUrl = `data:image/png;base64,${samplePngBase64}`;

  // 1. Bake all annotation tools into PDF streams
  await test('Bake all P2 annotation types (markup, shapes, ink, text, note, stamp, marks, PNG signature)', async () => {
    const now = Date.now();
    const annotations: PdfAnnotation[] = [
      {
        id: 'a-hl',
        pageNumber: 1,
        tool: 'highlight',
        x: 0.1,
        y: 0.12,
        w: 0.45,
        h: 0.04,
        color: '#FACC15',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-ul',
        pageNumber: 1,
        tool: 'underline',
        x: 0.1,
        y: 0.18,
        w: 0.4,
        h: 0.02,
        color: '#D93025',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-st',
        pageNumber: 1,
        tool: 'strikethrough',
        x: 0.1,
        y: 0.22,
        w: 0.35,
        h: 0.02,
        color: '#2563EB',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-area',
        pageNumber: 1,
        tool: 'area',
        x: 0.55,
        y: 0.12,
        w: 0.3,
        h: 0.12,
        color: '#16A34A',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-line',
        pageNumber: 2,
        tool: 'line',
        x: 0.1,
        y: 0.2,
        w: 0.3,
        h: 0.1,
        x2: 0.4,
        y2: 0.3,
        color: '#1E293B',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-rect',
        pageNumber: 2,
        tool: 'rect',
        x: 0.1,
        y: 0.35,
        w: 0.28,
        h: 0.14,
        color: '#D93025',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-oval',
        pageNumber: 2,
        tool: 'oval',
        x: 0.48,
        y: 0.35,
        w: 0.25,
        h: 0.14,
        color: '#7C3AED',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-ink',
        pageNumber: 2,
        tool: 'ink',
        x: 0.1,
        y: 0.55,
        w: 0.3,
        h: 0.1,
        points: [
          {x: 0.1, y: 0.55},
          {x: 0.2, y: 0.6},
          {x: 0.3, y: 0.58},
          {x: 0.4, y: 0.65},
        ],
        color: '#0F172A',
        strokeWidth: 2.5,
        createdAt: now,
      },
      {
        id: 'a-text',
        pageNumber: 3,
        tool: 'text',
        x: 0.1,
        y: 0.15,
        w: 0.5,
        h: 0.08,
        color: '#111827',
        strokeWidth: 1,
        fontSize: 13,
        text: 'Verified local text box annotation with automatic line wrapping.',
        createdAt: now,
      },
      {
        id: 'a-note',
        pageNumber: 3,
        tool: 'note',
        x: 0.1,
        y: 0.32,
        w: 0.06,
        h: 0.06,
        color: '#F59E0B',
        strokeWidth: 1,
        text: 'Sticky review note baked directly into PDF stream.',
        createdAt: now,
      },
      {
        id: 'a-stamp',
        pageNumber: 3,
        tool: 'stamp',
        x: 0.52,
        y: 0.32,
        w: 0.25,
        h: 0.06,
        color: '#16A34A',
        strokeWidth: 2,
        stampKind: 'APPROVED',
        createdAt: now,
      },
      {
        id: 'a-check',
        pageNumber: 4,
        tool: 'check',
        x: 0.12,
        y: 0.2,
        w: 0.04,
        h: 0.04,
        color: '#16A34A',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-cross',
        pageNumber: 4,
        tool: 'cross',
        x: 0.22,
        y: 0.2,
        w: 0.04,
        h: 0.04,
        color: '#D93025',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-dot',
        pageNumber: 4,
        tool: 'dot',
        x: 0.32,
        y: 0.2,
        w: 0.03,
        h: 0.03,
        color: '#1E293B',
        strokeWidth: 2,
        createdAt: now,
      },
      {
        id: 'a-sig',
        pageNumber: 4,
        tool: 'signature',
        x: 0.12,
        y: 0.4,
        w: 0.3,
        h: 0.12,
        color: '#0F172A',
        strokeWidth: 2,
        imageDataUrl: pngDataUrl,
        createdAt: now,
      },
    ];

    const baked = await bakeAnnotationsToPdf(samplePdf, annotations);
    assert.equal(validatePdfBytes(baked).valid, true);
    assert.equal(await getPdfPageCount(baked), 4);
    assert.ok(
      baked.byteLength > samplePdf.byteLength,
      `Expected baked PDF (${baked.byteLength}B) > original (${samplePdf.byteLength}B)`
    );
    const reloaded = await PDFDocument.load(baked);
    assert.equal(reloaded.getPageCount(), 4);
    return `Baked ${annotations.length} annotations across 4 pages (${samplePdf.byteLength}B -> ${baked.byteLength}B)`;
  });

  // 2. Watermark (all pages, subset pages, and empty-text validation)
  await test('Add watermark (all pages + subset [1,3] + empty-text guard)', async () => {
    const wmAll = await addWatermarkToPdf(samplePdf, {
      text: 'CONFIDENTIAL',
      fontSize: 48,
      opacity: 0.2,
      angleDegrees: 45,
      colorHex: '#D93025',
    });
    assert.equal(validatePdfBytes(wmAll).valid, true);
    assert.equal(await getPdfPageCount(wmAll), 4);
    assert.ok(wmAll.byteLength > samplePdf.byteLength);

    const wmSubset = await addWatermarkToPdf(samplePdf, {
      text: 'DRAFT',
      fontSize: 40,
      opacity: 0.25,
      angleDegrees: 30,
      colorHex: '#2563EB',
      pages1Based: [1, 3],
    });
    assert.equal(await getPdfPageCount(wmSubset), 4);

    await assert.rejects(
      () =>
        addWatermarkToPdf(samplePdf, {
          text: '   ',
          fontSize: 40,
          opacity: 0.2,
          angleDegrees: 45,
          colorHex: '#D93025',
        }),
      /cannot be empty/
    );
    return `All-page (${wmAll.byteLength}B) & subset (${wmSubset.byteLength}B) watermarks verified; rejected blank text`;
  });

  // 3. Page Numbers
  await test('Add page numbers (n-of-total bottom-center & page-n top-right)', async () => {
    const n1 = await addPageNumbersToPdf(samplePdf, {
      position: 'bottom-center',
      format: 'n-of-total',
      startNumber: 1,
      fontSize: 10,
      colorHex: '#334155',
    });
    assert.equal(validatePdfBytes(n1).valid, true);
    assert.equal(await getPdfPageCount(n1), 4);

    const n2 = await addPageNumbersToPdf(samplePdf, {
      position: 'top-right',
      format: 'page-n',
      startNumber: 5,
      fontSize: 11,
      colorHex: '#111827',
    });
    assert.equal(await getPdfPageCount(n2), 4);
    assert.ok(n2.byteLength > samplePdf.byteLength);
    return `Verified n-of-total & page-n formats (${n1.byteLength}B / ${n2.byteLength}B)`;
  });

  // 4. Headers & Footers
  await test('Add headers & footers with {page}/{total} tokens + empty-input guard', async () => {
    const hf = await addHeaderFooterToPdf(samplePdf, {
      headerLeft: 'FolioForge Release',
      headerCenter: '',
      headerRight: 'Confidential',
      footerLeft: 'Offline Local Build',
      footerCenter: 'Page {page} of {total}',
      footerRight: '2026',
      fontSize: 9.5,
      marginPt: 28,
      colorHex: '#475569',
    });
    assert.equal(validatePdfBytes(hf).valid, true);
    assert.equal(await getPdfPageCount(hf), 4);
    assert.ok(hf.byteLength > samplePdf.byteLength);

    await assert.rejects(
      () =>
        addHeaderFooterToPdf(samplePdf, {
          headerLeft: '',
          headerCenter: ' ',
          headerRight: '',
          footerLeft: '',
          footerCenter: '',
          footerRight: '',
          fontSize: 9,
          marginPt: 24,
          colorHex: '#475569',
        }),
      /Enter at least one header or footer field/
    );
    return `Injected header/footer across 4 pages (${hf.byteLength}B) & blocked empty form`;
  });

  // 5. AcroForm Sample Creation, Inspection, Fill (non-flattened), and Flatten
  let sampleFormBytes!: Uint8Array;
  await test('Create & inspect sample AcroForm PDF (6 interactive fields)', async () => {
    sampleFormBytes = await createSampleFormPdf();
    assert.equal(validatePdfBytes(sampleFormBytes).valid, true);
    assert.equal(await getPdfPageCount(sampleFormBytes), 1);

    const fields = await inspectPdfFormFields(sampleFormBytes);
    assert.equal(fields.length, 6, `Expected 6 form fields, got ${fields.length}`);

    const byName = new Map(fields.map((f) => [f.name, f]));
    assert.equal(byName.get('Full Name')?.type, 'text');
    assert.equal(byName.get('Department')?.type, 'dropdown');
    assert.equal(byName.get('Document Reference ID')?.value, 'FF-2026-001');
    assert.equal(byName.get('Review Priority')?.type, 'radio');
    assert.equal(byName.get('Review Priority')?.value, 'Standard');
    assert.equal(byName.get('Reviewer Notes')?.type, 'text');
    assert.equal(byName.get('Confirm Local Approval')?.type, 'checkbox');
    assert.equal(byName.get('Confirm Local Approval')?.value, false);

    return `Created & inspected all 6 fields (${fields.map((f) => f.type).join(', ')})`;
  });

  await test('Fill AcroForm fields (editable) & verify values persist on re-load', async () => {
    const filled = await fillPdfFormFields(
      sampleFormBytes,
      {
        'Full Name': 'Aarav Sharma',
        Department: 'Legal',
        'Document Reference ID': 'FF-2026-999',
        'Review Priority': 'Confidential',
        'Reviewer Notes': 'Approved for local offline release.',
        'Confirm Local Approval': true,
      },
      false
    );
    assert.equal(validatePdfBytes(filled).valid, true);
    const reinspected = await inspectPdfFormFields(filled);
    assert.equal(reinspected.length, 6);

    const map = new Map(reinspected.map((f) => [f.name, f.value]));
    assert.equal(map.get('Full Name'), 'Aarav Sharma');
    assert.equal(map.get('Department'), 'Legal');
    assert.equal(map.get('Document Reference ID'), 'FF-2026-999');
    assert.equal(map.get('Review Priority'), 'Confidential');
    assert.equal(map.get('Reviewer Notes'), 'Approved for local offline release.');
    assert.equal(map.get('Confirm Local Approval'), true);

    return 'All 6 AcroForm field values verified intact after PDF reload';
  });

  await test('Fill & flatten AcroForm permanently (0 editable fields remaining)', async () => {
    const flattened = await fillPdfFormFields(
      sampleFormBytes,
      {
        'Full Name': 'Priya Nair',
        Department: 'Engineering',
        'Document Reference ID': 'FF-2026-FINAL',
        'Review Priority': 'Expedited',
        'Reviewer Notes': 'Flattened permanently.',
        'Confirm Local Approval': true,
      },
      true
    );
    assert.equal(validatePdfBytes(flattened).valid, true);
    assert.equal(await getPdfPageCount(flattened), 1);

    const remaining = await inspectPdfFormFields(flattened);
    assert.equal(
      remaining.length,
      0,
      `Expected 0 editable fields after flatten, got ${remaining.length}`
    );
    return `Flattened 6 -> 0 editable AcroForm fields cleanly (${flattened.byteLength}B)`;
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} P2 tests passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

void main();
