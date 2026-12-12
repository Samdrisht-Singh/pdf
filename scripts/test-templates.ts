import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, StandardFonts} from '@cantoo/pdf-lib';
import {
  BUILTIN_TEMPLATES,
  __resetInMemoryTemplatesForTests,
  createTemplateInstanceFromDef,
  deleteCustomTemplate,
  deleteTemplateInstance,
  duplicateTemplateInstance,
  exportTemplateInstanceToPdf,
  getTemplateById,
  insertTemplatePageIntoPdf,
  listAllTemplateInstances,
  listCustomTemplates,
  listTemplateInstancesForDoc,
  saveCustomTemplate,
  saveTemplateInstance,
  type BuiltinTemplateId,
  type TemplateDefinition,
} from '../src/engines/templatesEngine';
import type {StylusStroke} from '../src/types/document';
import {DEFAULT_NOTEBOOK_THEME} from '../src/utils/notebookTheme';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error('      ', err instanceof Error ? err.message : err);
    failed++;
  }
}

async function createSampleTwoPagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([595, 842]);
  p1.drawText('Chapter 1 — Thermodynamics', {x: 60, y: 760, size: 18, font});
  const p2 = doc.addPage([595, 842]);
  p2.drawText('Chapter 2 — Entropy & Laws', {x: 60, y: 760, size: 18, font});
  return doc.save();
}

async function main() {
  __resetInMemoryTemplatesForTests();

  const expectedIds: BuiltinTemplateId[] = [
    'cornell',
    'outline',
    'charting',
    'mindmap',
    'boxing',
    'flow',
    'sentence',
    'qa',
    'twocolumn',
    'kwl',
    'feynman',
    'sq3r',
    'labrecord',
    'cycle',
    'compare',
    'formulasheet',
    'revisionplanner',
  ];

  await test('1. All 17 original built-in templates exist with unique IDs and valid normalized zones', () => {
    assert.equal(BUILTIN_TEMPLATES.length, 17, 'Must have exactly 17 built-in templates');
    const idSet = new Set(BUILTIN_TEMPLATES.map((t) => t.id));
    assert.equal(idSet.size, 17, 'Template IDs must be unique');
    for (const reqId of expectedIds) {
      const def = getTemplateById(reqId, []);
      assert.ok(def, `Missing built-in template: ${reqId}`);
      assert.ok(def.zones.length >= 2, `${reqId} should have at least 2 zones`);
      for (const z of def.zones) {
        assert.ok(z.label.trim().length > 0, `${reqId} zone ${z.id} must have a label`);
        assert.ok(z.x >= 0 && z.x < 1, `${reqId} zone ${z.id} x out of range`);
        assert.ok(z.y >= 0 && z.y < 1, `${reqId} zone ${z.id} y out of range`);
        assert.ok(z.w > 0 && z.x + z.w <= 1.001, `${reqId} zone ${z.id} width out of bounds`);
        assert.ok(z.h > 0 && z.y + z.h <= 1.001, `${reqId} zone ${z.id} height out of bounds`);
      }
    }
  });

  await test('2. Custom template save, list, lookup, and delete round-trip (offline store)', async () => {
    const customDef: TemplateDefinition = {
      id: 'custom-case-brief',
      name: 'Legal Case Brief',
      tagline: 'Facts, Issue, Holding & Reasoning',
      category: 'custom',
      isCustom: true,
      zones: [
        {id: 'facts', label: 'Facts', placeholder: 'Key facts...', x: 0.04, y: 0.05, w: 0.92, h: 0.25},
        {id: 'issue', label: 'Issue', placeholder: 'Legal question...', x: 0.04, y: 0.32, w: 0.92, h: 0.2},
        {id: 'holding', label: 'Holding & Reasoning', placeholder: 'Court decision...', x: 0.04, y: 0.54, w: 0.92, h: 0.4},
      ],
    };

    await saveCustomTemplate(customDef);
    const listed = await listCustomTemplates();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].name, 'Legal Case Brief');
    assert.ok(getTemplateById('custom-case-brief', listed));

    await deleteCustomTemplate('custom-case-brief');
    const afterDelete = await listCustomTemplates();
    assert.equal(afterDelete.length, 0);
  });

  await test('3. Per-PDF-page instance creation, typing, stylus strokes, duplication & deletion', async () => {
    const cornell = getTemplateById('cornell', [])!;
    const inst = createTemplateInstanceFromDef(cornell, 'physics.pdf::1024', 3);
    const stroke: StylusStroke = {
      id: 'st-tpl-1',
      pageNumber: 3,
      surface: 'notebook',
      tool: 'pen',
      color: '#1d4ed8',
      width: 2.5,
      opacity: 1,
      points: [
        {x: 0.12, y: 0.25, p: 0.6},
        {x: 0.24, y: 0.28, p: 0.7},
        {x: 0.38, y: 0.31, p: 0.65},
      ],
      createdAt: Date.now(),
    };
    inst.zoneValues[cornell.zones[0].id] = 'First Law of Thermodynamics';
    inst.zoneValues[cornell.zones[1].id] = 'dU = dQ - dW';
    inst.stylusStrokes = [stroke];

    await saveTemplateInstance(inst);
    const dup = duplicateTemplateInstance(inst, 4);
    assert.notEqual(dup.id, inst.id);
    assert.equal(dup.pageNumber, 4);
    assert.equal(dup.zoneValues[cornell.zones[1].id], 'dU = dQ - dW');
    assert.equal(dup.stylusStrokes.length, 1);
    assert.notEqual(dup.stylusStrokes[0].id, stroke.id);

    await saveTemplateInstance(dup);
    const forDoc = await listTemplateInstancesForDoc('physics.pdf::1024');
    assert.equal(forDoc.length, 2);
    const all = await listAllTemplateInstances();
    assert.ok(all.length >= 2);

    await deleteTemplateInstance(dup.id);
    const afterDel = await listTemplateInstancesForDoc('physics.pdf::1024');
    assert.equal(afterDel.length, 1);
  });

  await test('4. Offline PDF export honors paper/colour settings, typed text & stylus strokes across templates', async () => {
    const darkTheme = {
      ...DEFAULT_NOTEBOOK_THEME,
      paperStyle: 'grid' as const,
      paperColor: '#1b1d21',
      lineColor: '#374151',
      marginColor: '#f87171',
      inkColor: '#f3f4f6',
    };
    const mindmap = getTemplateById('mindmap', [])!;
    const inst = createTemplateInstanceFromDef(mindmap, 'bio.pdf::2048', 1);
    inst.zoneValues[mindmap.zones[0].id] = 'Cellular Respiration';
    inst.zoneValues[mindmap.zones[1].id] = 'Glycolysis (2 ATP)';
    inst.stylusStrokes = [
      {
        id: 'st-mm-1',
        pageNumber: 1,
        surface: 'notebook',
        tool: 'highlighter',
        color: '#facc15',
        width: 8,
        opacity: 0.45,
        points: [
          {x: 0.2, y: 0.2, p: 0.5},
          {x: 0.5, y: 0.22, p: 0.5},
        ],
        createdAt: Date.now(),
      },
    ];

    const pdfBytes = await exportTemplateInstanceToPdf(inst, mindmap, darkTheme);
    assert.ok(pdfBytes.byteLength > 500, 'Exported template PDF should have valid content');
    const loaded = await PDFDocument.load(pdfBytes);
    assert.equal(loaded.getPageCount(), 1);
  });

  await test('5. Insert rendered template page after current page into an existing PDF', async () => {
    const basePdf = await createSampleTwoPagePdf();
    const formulaDef = getTemplateById('formulasheet', [])!;
    const inst = createTemplateInstanceFromDef(formulaDef, 'thermo.pdf::500', 1);
    inst.zoneValues[formulaDef.zones[0].id] = 'PV = nRT (Ideal Gas Law)';

    const combined = await insertTemplatePageIntoPdf(
      basePdf,
      1,
      inst,
      formulaDef,
      DEFAULT_NOTEBOOK_THEME
    );
    const loaded = await PDFDocument.load(combined);
    assert.equal(loaded.getPageCount(), 3, '2-page PDF + 1 inserted template must be 3 pages');
  });

  await test('6. Step 6 files contain zero external URLs, network fetch, or AI SDK references', () => {
    const files = [
      'src/engines/templatesEngine.ts',
      'src/components/TemplateStudioModal.tsx',
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.ok(!/https?:\/\//i.test(src), `${rel} must not contain external URLs`);
      assert.ok(!/\bfetch\s*\(/i.test(src), `${rel} must not call fetch()`);
      assert.ok(!/@google\/genai|openai|anthropic/i.test(src), `${rel} must not reference AI SDKs`);
    }
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
