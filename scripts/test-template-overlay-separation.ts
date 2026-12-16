/**
 * Regression test: Normal PDFs must NEVER be automatically covered by a writable
 * TemplatePage overlay (e.g. "Indian School Copy"). Template overlays on normal PDFs
 * must be an explicit separate option ("Overlay on p.N" / inserted template page),
 * never triggered when browsing Templates Studio or viewing Original PDFs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_TEMPLATES,
  PAPER_TEMPLATES,
  createTemplateInstanceFromDef,
  type TemplatePageInstance,
} from '../src/engines/templatesEngine';
import * as templatesEngine from '../src/engines/templatesEngine';

const ROOT = process.cwd();

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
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
  console.log('Running template overlay separation regression tests...');

  await test('1. templatesEngine exports shouldRenderTemplateOnPdfPage and placement defaults to studio', () => {
    const fn = (templatesEngine as Record<string, unknown>).shouldRenderTemplateOnPdfPage as
      | ((inst: TemplatePageInstance | null | undefined, isNotebookPdf?: boolean) => boolean)
      | undefined;
    assert.equal(typeof fn, 'function', 'shouldRenderTemplateOnPdfPage must be exported');

    const schoolCopyDef = PAPER_TEMPLATES.find((t) => t.id === 'school-copy')!;
    assert.ok(schoolCopyDef);

    // Default studio instance from picker must NOT auto-overlay normal PDF pages
    const studioInst = createTemplateInstanceFromDef(schoolCopyDef, 'normal.pdf::5000', 1);
    assert.equal(studioInst.placement, 'studio');
    assert.equal(fn!(studioInst, false), false, 'studio sheet must NOT overlay normal PDF');
    assert.equal(fn!(studioInst, true), false, 'studio sheet must NOT replace notebook page unless placement=page');

    // Legacy instance (placement: undefined) on normal PDF must NOT auto-overlay normal PDF text!
    const legacyInst: TemplatePageInstance = {
      ...studioInst,
      placement: undefined,
    };
    assert.equal(fn!(legacyInst, false), false, 'legacy instance must NOT hijack normal PDF pages');
    assert.equal(fn!(legacyInst, true), true, 'legacy instance on dedicated Notebook PDF stays writable');

    // Explicit inserted page or explicit overlay toggle MUST render
    const pageInst: TemplatePageInstance = {...studioInst, placement: 'page'};
    const overlayInst: TemplatePageInstance = {...studioInst, placement: 'overlay'};
    assert.equal(fn!(pageInst, false), true, 'explicit inserted template page must render');
    assert.equal(fn!(overlayInst, false), true, 'explicitly toggled overlay must render');
  });

  await test('2. TemplateStudioModal keeps picked sheets in studio by default and exposes a separate Overlay toggle', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/components/TemplateStudioModal.tsx'), 'utf8');
    assert.ok(
      src.includes('data-template-overlay-toggle="true"'),
      'TemplateStudioModal must provide a separate Overlay on p.N toggle button'
    );
    assert.ok(
      src.includes("createTemplateInstanceFromDef(def, docKey, currentPage, 'studio')"),
      'TemplateStudioModal picker must create studio sheets, not auto-overlay PDF pages'
    );
  });

  await test('3. PdfReader, PdfPageCanvas & App enforce explicit separation and Original-copy read-only guard', () => {
    const readerSrc = fs.readFileSync(path.join(ROOT, 'src/components/PdfReader.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    const tplPageSrc = fs.readFileSync(path.join(ROOT, 'src/components/TemplatePage.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.join(ROOT, 'src/components/PdfPageCanvas.tsx'), 'utf8');

    assert.ok(
      readerSrc.includes('shouldRenderTemplateOnPdfPage('),
      'PdfReader must filter templateInstances with shouldRenderTemplateOnPdfPage'
    );
    assert.ok(
      appSrc.includes("isViewingOriginal ? EMPTY_TEMPLATE_INSTANCES : docTemplateInstances"),
      'App must pass empty template instances when viewing read-only Original copy'
    );
    assert.ok(
      appSrc.includes("createTemplateInstanceFromDef(pageDef, newDocKey, p, 'page')") ||
        appSrc.includes("placement: 'page'"),
      'Notebook PDF creation and inserted template pages must explicitly mark placement: page'
    );
    assert.ok(
      tplPageSrc.includes('data-template-dismiss-overlay="true"'),
      'Overlay mini-toolbar must let user dismiss overlay cleanly in 1 click'
    );
    assert.ok(
      canvasSrc.includes('onDismissTemplateOverlay'),
      'PdfPageCanvas must wire onDismissTemplateOverlay to TemplatePage'
    );
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
