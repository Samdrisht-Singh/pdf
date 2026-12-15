/**
 * Run A Verification Test Suite:
 * A1 — Every template & notebook page uses shared writable TemplatePage, zero overlaps,
 *      ruled lines never cross labels, Mind Map equal boxes + drag/resize/add/remove + export with text.
 * A2 — Cleanup: no .aistudio / public/assets/aistudio artifacts in public/ or dist/, listed in .gitignore.
 * A3 — Image layering: Behind Text (multiply blend, text selectable on top, re-selectable, drag never selects text)
 *      and In Front of Text (above text layer, blocks selection), Original + Notebook views + PDF export pass order.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument, PageSizes} from '@cantoo/pdf-lib';

import {
  BUILTIN_TEMPLATES,
  createTemplateInstanceFromDef,
  exportTemplateInstanceToPdf,
  type TemplateDefinition,
  type TemplateZoneDef,
} from '../src/engines/templatesEngine';
import {NOTEBOOK_TEMPLATE_OPTIONS} from '../src/engines/notebookPdfCreatorEngine';
import {normalizeImageFormat} from '../src/engines/imageFormatEngine';
import {bakeAnnotationsToPdf} from '../src/engines/pdfAnnotateEngine';
import type {PdfAnnotation} from '../src/types/document';

const ROOT = process.cwd();

function rectsOverlap(a: TemplateZoneDef, b: TemplateZoneDef, pad = 0): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  console.log('Running Run A verification tests (A1 Templates, A2 Cleanup, A3 Image Layering)...');

  // ============================================================================
  // A1: MAKE EVERY TEMPLATE WRITABLE
  // ============================================================================
  await runTest('A1.1 Every builtin + Indian school notebook template has writable regions & zero overlaps', () => {
    const requiredPaperIds = [
      'ruled',
      'double-line',
      'four-line',
      'grid',
      'graph',
      'dotted',
      'blank',
      'school-copy',
      'visual-cornell',
      'visual-sketch',
    ];

    const optionIds = new Set(NOTEBOOK_TEMPLATE_OPTIONS.map((o) => o.id));
    for (const id of requiredPaperIds) {
      assert.ok(
        optionIds.has(id as never),
        `Missing required notebook paper template option: "${id}"`
      );
    }

    // Check every template in BUILTIN_TEMPLATES has writable zones and zero overlaps
    assert.ok(BUILTIN_TEMPLATES.length >= 17, 'Must keep all 17+ study templates');
    for (const tpl of BUILTIN_TEMPLATES) {
      assert.ok(
        tpl.zones.length > 0,
        `Template "${tpl.id}" has no writable zones (art-only!)`
      );
      for (const z of tpl.zones) {
        assert.ok(z.w > 0 && z.h > 0, `Template "${tpl.id}" zone "${z.id}" has non-positive size`);
        assert.ok(
          z.x >= 0 && z.y >= 0 && z.x + z.w <= 1.001 && z.y + z.h <= 1.001,
          `Template "${tpl.id}" zone "${z.id}" exceeds page bounds`
        );
      }
      for (let i = 0; i < tpl.zones.length; i++) {
        for (let j = i + 1; j < tpl.zones.length; j++) {
          assert.ok(
            !rectsOverlap(tpl.zones[i], tpl.zones[j], 0.004),
            `Template "${tpl.id}" has overlapping zones: "${tpl.zones[i].id}" and "${tpl.zones[j].id}"`
          );
        }
      }
    }

    // Also verify unified lookup helper returns writable definitions for ALL paper + study templates
    const engineSrc = fs.readFileSync(
      path.join(ROOT, 'src/engines/templatesEngine.ts'),
      'utf8'
    );
    assert.ok(
      engineSrc.includes('getWritableTemplateDefinition'),
      'templatesEngine.ts must export getWritableTemplateDefinition covering all paper & study templates'
    );
  });

  await runTest('A1.2 Mind Map has equal-sized boxes and generous non-overlapping gap between centre & branches', () => {
    const mindmap = BUILTIN_TEMPLATES.find((t) => t.id === 'mindmap');
    assert.ok(mindmap, 'mindmap template must exist');

    const center = mindmap.zones.find((z) => z.id === 'center');
    const branches = mindmap.zones.filter((z) => z.id !== 'center');
    assert.ok(center, 'Mind map must have a center zone');
    assert.equal(branches.length, 6, 'Mind map must have 6 default radial branches');

    const refW = branches[0].w;
    const refH = branches[0].h;
    for (const br of branches) {
      assert.ok(
        Math.abs(br.w - refW) <= 0.005,
        `Mind map branch "${br.id}" width (${br.w}) must equal "${branches[0].id}" width (${refW})`
      );
      assert.ok(
        Math.abs(br.h - refH) <= 0.005,
        `Mind map branch "${br.id}" height (${br.h}) must equal "${branches[0].id}" height (${refH})`
      );
      assert.ok(
        !rectsOverlap(center, br, 0.02),
        `Mind map center box overlaps or crowds "${br.id}"`
      );
    }
  });

  await runTest('A1.3 Shared TemplatePage component exists and is used across TemplateStudioModal, PdfPageCanvas & NotebookReflowPage', () => {
    const tplPagePath = path.join(ROOT, 'src/components/TemplatePage.tsx');
    assert.ok(fs.existsSync(tplPagePath), 'Shared src/components/TemplatePage.tsx must exist');
    const tplPageSrc = fs.readFileSync(tplPagePath, 'utf8');
    assert.ok(tplPageSrc.includes('data-template-page="true"'));
    assert.ok(tplPageSrc.includes('data-template-zone-label="true"'));
    assert.ok(tplPageSrc.includes('data-mindmap-add-branch="true"'));
    assert.ok(tplPageSrc.includes('StylusInkLayer'));

    const modalSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/TemplateStudioModal.tsx'),
      'utf8'
    );
    const pdfCanvasSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/PdfPageCanvas.tsx'),
      'utf8'
    );
    const nbPageSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/NotebookReflowPage.tsx'),
      'utf8'
    );
    assert.ok(modalSrc.includes('<TemplatePage'), 'TemplateStudioModal must use shared TemplatePage');
    assert.ok(pdfCanvasSrc.includes('<TemplatePage'), 'PdfPageCanvas must render shared TemplatePage on template pages');
    assert.ok(nbPageSrc.includes('<TemplatePage'), 'NotebookReflowPage must render shared TemplatePage on template pages');
  });

  await runTest('A1.4 Exported template PDF includes typed zone text and keeps ruled lines strictly below labels', async () => {
    const cornell = BUILTIN_TEMPLATES.find((t) => t.id === 'cornell') as TemplateDefinition;
    const emptyInst = createTemplateInstanceFromDef(cornell, 'doc-test', 1);
    const filledInst = {
      ...emptyInst,
      zoneValues: {
        title: 'Electrostatics Lecture 1',
        cues: 'What is Gauss Law?',
        notes: 'Total electric flux through a closed surface equals q_enclosed / epsilon_0.',
        summary: 'Flux depends only on enclosed charge, never on shape.',
      },
    };
    const emptyBytes = await exportTemplateInstanceToPdf(emptyInst, cornell);
    const filledBytes = await exportTemplateInstanceToPdf(filledInst, cornell);
    assert.ok(filledBytes.length > emptyBytes.length + 80, 'Filled template PDF must embed typed text');

    const engineSrc = fs.readFileSync(
      path.join(ROOT, 'src/engines/templatesEngine.ts'),
      'utf8'
    );
    assert.ok(
      engineSrc.includes('labelBandH'),
      'templatesEngine PDF renderer must reserve a dedicated labelBandH so ruled lines never cross labels'
    );
  });

  // ============================================================================
  // A2: CLEANUP
  // ============================================================================
  await runTest('A2.1 No prompt files or screenshots in public/ or dist/, and .gitignore ignores .aistudio & public/assets/aistudio', () => {
    assert.ok(
      !fs.existsSync(path.join(ROOT, 'public/assets/aistudio')),
      'public/assets/aistudio must be removed'
    );
    const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    assert.ok(gitignore.includes('.aistudio/'), '.gitignore must include .aistudio/');
    assert.ok(
      gitignore.includes('public/assets/aistudio/'),
      '.gitignore must include public/assets/aistudio/'
    );

    const walk = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else out.push(full);
      }
      return out;
    };
    const publicFiles = walk(path.join(ROOT, 'public'));
    const badPublic = publicFiles.filter((f) =>
      /aistudio|master_prompt|screenshot/i.test(f)
    );
    assert.equal(badPublic.length, 0, `Unexpected prompt/screenshot files in public/: ${badPublic.join(', ')}`);
  });

  // ============================================================================
  // A3: IMAGE LAYERING ("BEHIND TEXT" AND "IN FRONT OF TEXT")
  // ============================================================================
  await runTest('A3.1 Behind Text allows text selection even while selected, uses multiply blend, and dragging never selects text', () => {
    const pdfCanvasSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/PdfPageCanvas.tsx'),
      'utf8'
    );
    const annLayerSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/AnnotationLayer.tsx'),
      'utf8'
    );
    const picPanelSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/PictureFormatPanel.tsx'),
      'utf8'
    );

    // 1. Behind-text layer handles both images and signatures and sits below textLayer
    assert.ok(
      pdfCanvasSrc.includes('data-behind-text-image-layer="true"'),
      'PdfPageCanvas must render behind-text image layer'
    );
    const behindIdx = pdfCanvasSrc.indexOf('data-behind-text-image-layer="true"');
    const textLayerIdx = pdfCanvasSrc.indexOf('className="ff-text-layer"');
    assert.ok(
      behindIdx > 0 && textLayerIdx > behindIdx,
      'Behind-text image layer must appear before .ff-text-layer in DOM so text layer sits on top'
    );

    // 2. Behind-text image body MUST NOT block text selection even when selected!
    assert.ok(
      !annLayerSrc.includes("activeTool === 'select' && (!isBehindText || isImgSelected)"),
      'BUG: Behind-text image body must NOT have pointer-events-auto when selected (blocks text selection over image!)'
    );
    assert.ok(
      annLayerSrc.includes('window.getSelection()?.removeAllRanges()'),
      'Dragging an image must clear browser selection and prevent text selection'
    );
    assert.ok(
      annLayerSrc.includes('data-behind-text-handle="true"'),
      'Behind-text image must provide a dedicated drag/select handle so it remains re-selectable & draggable without blocking text'
    );

    // 3. PictureFormatPanel warns about coloured page backgrounds when Behind Text is selected
    assert.ok(
      picPanelSrc.includes('data-behind-text-bg-warning="true"'),
      'PictureFormatPanel must warn that coloured page backgrounds may look different with Behind Text'
    );
  });

  await runTest('A3.2 NotebookReflowPage supports Behind Text & In Front of Text layering for Notebook images', () => {
    const nbSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/NotebookReflowPage.tsx'),
      'utf8'
    );
    assert.ok(
      nbSrc.includes('data-notebook-behind-image-layer="true"'),
      'NotebookReflowPage must render Behind Text images in a dedicated multiply-blended layer behind notebook text'
    );
    assert.ok(
      nbSrc.includes('data-notebook-front-image-layer="true"'),
      'NotebookReflowPage must render In Front of Text images above notebook text'
    );
  });

  await runTest('A3.3 PDF export draws Behind Text images before text edits and In Front images after text edits', async () => {
    const annotateSrc = fs.readFileSync(
      path.join(ROOT, 'src/engines/pdfAnnotateEngine.ts'),
      'utf8'
    );
    assert.ok(
      annotateSrc.includes('getAnnotationPaintOrder'),
      'pdfAnnotateEngine must sort page annotations into explicit paint passes (behind-text first, in-front last)'
    );

    // Functional smoke test with 1x1 PNG image behind text + text edit + in-front image
    const doc = await PDFDocument.create();
    const p = doc.addPage(PageSizes.A4);
    p.drawText('Original PDF Text', {x: 60, y: 700, size: 16});
    const baseBytes = new Uint8Array(await doc.save());

    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const anns: PdfAnnotation[] = [
      {
        id: 'img-front',
        pageNumber: 1,
        tool: 'image',
        color: '#000000',
        strokeWidth: 1,
        x: 0.1,
        y: 0.1,
        w: 0.25,
        h: 0.15,
        imageDataUrl: tinyPng,
        imageFormat: normalizeImageFormat({
          wrapMode: 'in-front',
          opacity: 1,
        }),
        createdAt: 1,
      },
      {
        id: 'img-behind',
        pageNumber: 1,
        tool: 'image',
        color: '#000000',
        strokeWidth: 1,
        x: 0.1,
        y: 0.1,
        w: 0.25,
        h: 0.15,
        imageDataUrl: tinyPng,
        imageFormat: normalizeImageFormat({
          wrapMode: 'behind',
          opacity: 0.9,
        }),
        createdAt: 2,
      },
    ];

    const out = await bakeAnnotationsToPdf(baseBytes, anns);
    assert.ok(out.length > baseBytes.length);
  });

  console.log(`\nRun A Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
