/**
 * Failing-first regression suite for:
 * FIX 1 — Template layer must NEVER appear on ordinary PDF pages; must attach strictly by stable pageId,
 * provide "Remove template from this page", and "Repair layout" with confirmation + Safety Vault checkpoint.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PAPER_TEMPLATES,
  createTemplateInstanceFromDef,
  shouldRenderTemplateOnPdfPage,
  type TemplatePageInstance,
} from '../src/engines/templatesEngine';
import * as pageIdEngine from '../src/engines/pageIdentityEngine';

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
  console.log('Running Template pageId binding & stray-template repair tests...');

  await test('1. TemplatePageInstance carries stable pageId and shouldRenderTemplateOnPdfPage rejects mismatched/ordinary pages', () => {
    const schoolCopy = PAPER_TEMPLATES.find((t) => t.id === 'school-copy')!;
    const inst = createTemplateInstanceFromDef(schoolCopy, 'Module 2.pdf::1024', 1, 'page');
    const pageInst: TemplatePageInstance & {pageId?: string} = {
      ...inst,
      pageId: 'pg-template-only',
    };

    const fn = shouldRenderTemplateOnPdfPage as unknown as (
      inst: TemplatePageInstance | null | undefined,
      isNotebookPdf?: boolean,
      currentPageId?: string
    ) => boolean;

    // Even if pageNumber === 1 and placement === 'page', a DIFFERENT pageId (ordinary PDF page 1!) must NEVER render the template
    assert.equal(
      fn(pageInst, false, 'pg-ordinary-module-2-p1'),
      false,
      'Template bound to pg-template-only must NEVER render onto ordinary page pg-ordinary-module-2-p1'
    );

    // Matching pageId MUST render
    assert.equal(
      fn(pageInst, false, 'pg-template-only'),
      true,
      'Template bound to pg-template-only must render on matching pageId'
    );

    // An ordinary PDF with NO pageId on a stale legacy placement='page' instance when document has known pageIds must NOT hijack page 1
    const staleNoId: TemplatePageInstance & {pageId?: string} = {
      ...inst,
      placement: 'page',
      pageId: undefined,
    };
    assert.equal(
      fn(staleNoId, false, 'pg-ordinary-module-2-p1'),
      false,
      'Normal PDF page with known pageId must NOT accept a template instance lacking a matching pageId'
    );

    // But a created Notebook PDF allows legacy pageNumber fallback cleanly
    assert.equal(fn(staleNoId, true, 'pg-nb-1'), true);
  });

  await test('2. pageIdentityEngine preserves template pageId across insert/delete/reorder and detects/removes orphan template layers', () => {
    const schoolCopy = PAPER_TEMPLATES.find((t) => t.id === 'school-copy')!;
    const initialIds = ['pg-pdf-1', 'pg-tpl-2', 'pg-pdf-3'];

    const tplInst: TemplatePageInstance & {pageId?: string} = {
      ...createTemplateInstanceFromDef(schoolCopy, 'doc.pdf::100', 2, 'page'),
      pageId: 'pg-tpl-2',
      zoneValues: {body: 'Inserted template text'},
    };

    // Delete ordinary page 1 -> template shifts cleanly to page 1, STILL bound to pg-tpl-2
    const afterDel1 = pageIdEngine.applyPageDeleteToDocumentState(
      {
        pageIds: initialIds,
        annotations: [],
        stylusStrokes: [],
        bookmarks: [],
        templateInstances: [tplInst],
      },
      [1]
    );
    assert.equal(afterDel1.templateInstances.length, 1);
    assert.equal(afterDel1.templateInstances[0].pageNumber, 1);
    assert.equal((afterDel1.templateInstances[0] as {pageId?: string}).pageId, 'pg-tpl-2');

    // Insert new page before page 1 -> template shifts to page 2, STILL bound to pg-tpl-2
    const afterIns = pageIdEngine.applyPageInsertToDocumentState(
      {
        pageIds: afterDel1.pageIds,
        annotations: [],
        stylusStrokes: [],
        bookmarks: [],
        templateInstances: afterDel1.templateInstances,
      },
      0,
      1
    );
    assert.equal(afterIns.templateInstances.length, 1);
    assert.equal(afterIns.templateInstances[0].pageNumber, 2);
    assert.equal((afterIns.templateInstances[0] as {pageId?: string}).pageId, 'pg-tpl-2');

    // Delete the template page itself (now page 2) -> template instance MUST be deleted!
    const afterDelTpl = pageIdEngine.applyPageDeleteToDocumentState(
      {
        pageIds: afterIns.pageIds,
        annotations: [],
        stylusStrokes: [],
        bookmarks: [],
        templateInstances: afterIns.templateInstances,
      },
      [2]
    );
    assert.equal(
      afterDelTpl.templateInstances.length,
      0,
      'Deleting the template page must delete its TemplatePageInstance'
    );

    // Stray / orphan template detection API
    const findOrphanTemplates = (pageIdEngine as Record<string, unknown>)
      .findOrphanTemplateInstances as
      | ((
          pageIds: string[],
          templateInstances: TemplatePageInstance[],
          isNotebookPdf?: boolean
        ) => TemplatePageInstance[])
      | undefined;

    assert.equal(
      typeof findOrphanTemplates,
      'function',
      'pageIdentityEngine must export findOrphanTemplateInstances'
    );

    const strayInst: TemplatePageInstance & {pageId?: string} = {
      ...createTemplateInstanceFromDef(schoolCopy, 'normal.pdf::500', 1, 'page'),
      pageId: undefined,
    };
    const driftedInst: TemplatePageInstance & {pageId?: string} = {
      ...createTemplateInstanceFromDef(schoolCopy, 'normal.pdf::500', 1, 'page'),
      pageId: 'pg-does-not-exist',
    };
    const validInst: TemplatePageInstance & {pageId?: string} = {
      ...createTemplateInstanceFromDef(schoolCopy, 'normal.pdf::500', 2, 'page'),
      pageId: 'pg-2',
    };
    const orphans = findOrphanTemplates!(
      ['pg-1', 'pg-2'],
      [strayInst, driftedInst, validInst],
      false
    );
    assert.equal(orphans.length, 2, 'Must flag both un-bound stray and dead-pageId template instances');
    assert.ok(!orphans.some((o) => o.id === validInst.id));
  });

  await test('3. App, PdfReader, TemplatePage & ChangesPanel expose "Remove template from this page" and Repair layout confirmation + Safety Vault checkpoint', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    const readerSrc = fs.readFileSync(path.join(ROOT, 'src/components/PdfReader.tsx'), 'utf8');
    const tplPageSrc = fs.readFileSync(path.join(ROOT, 'src/components/TemplatePage.tsx'), 'utf8');
    const changesSrc = fs.readFileSync(path.join(ROOT, 'src/components/ChangesPanel.tsx'), 'utf8');

    assert.ok(
      readerSrc.includes('pageId') &&
        readerSrc.includes('shouldRenderTemplateOnPdfPage'),
      'PdfReader must match templateInstances with current pageId'
    );
    assert.ok(
      tplPageSrc.includes('Remove template from this page') ||
        tplPageSrc.includes('onRemoveTemplate'),
      'TemplatePage must support "Remove template from this page"'
    );
    assert.ok(
      appSrc.includes('onRemoveTemplateFromPage') ||
        appSrc.includes('handleRemoveTemplateFromPage'),
      'App must wire handleRemoveTemplateFromPage'
    );
    assert.ok(
      changesSrc.includes('Stray template') ||
        changesSrc.includes('findOrphanTemplateInstances'),
      'ChangesPanel must detect stray template layers in Repair layout'
    );
    assert.ok(
      appSrc.includes('before-repair-layout') &&
        (appSrc.includes('confirmRepairLayout') || changesSrc.includes('confirmRepair')),
      'Repair layout removing stray templates must create a Safety Vault checkpoint and require confirmation'
    );
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
