/**
 * Failing-first regression suite for:
 * 1. Unified line grid & baseline offset math across 75%, 100%, 150%, 250% zoom
 * 2. Zero clipped labels & zero duplicate background artwork in ALL templates
 * 3. Subtle hover/focus-only field borders & headers, spellcheck=false by default + Settings toggle
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_TEMPLATES,
  PAPER_TEMPLATES,
  type TemplateDefinition,
} from '../src/engines/templatesEngine';
import * as templatesEngine from '../src/engines/templatesEngine';
import {DEFAULT_PREFERENCES} from '../src/utils/storage';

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
  console.log('Running Template Alignment, Artwork Deduplication & Spellcheck Tests...');

  await test('1. Shared template grid metrics align baseline 2-3px above ruled lines at 75%, 100%, 150%, 250% zoom across 3 lines', () => {
    const computeFn = (templatesEngine as Record<string, unknown>)
      .computeTemplateGridMetrics as
      | ((
          pageWidthPx: number,
          baseLineHeight?: number
        ) => {
          scaleRatio: number;
          lineUnitPx: number;
          fontSizePx: number;
          ascentPx: number;
          baselineInLinePx: number;
          ruleOffsetInLinePx: number;
          labelBandLines: number;
          labelBandPx: number;
        })
      | undefined;

    assert.equal(
      typeof computeFn,
      'function',
      'templatesEngine must export computeTemplateGridMetrics for unified HTML + PDF baseline alignment'
    );

    const zooms = [0.75, 1.0, 1.5, 2.5];
    for (const zoom of zooms) {
      const pageWidth = Math.round(680 * zoom);
      const m = computeFn!(pageWidth, 24);
      assert.ok(m.lineUnitPx >= 14, `zoom ${zoom}: lineUnitPx too small`);
      assert.ok(m.fontSizePx >= 9, `zoom ${zoom}: fontSizePx too small`);

      // For lines 0, 1, 2 (three lines typed in a field), verify baseline sits above rule line by ~2-3px scaled
      const targetGap = 2.5 * m.scaleRatio;
      for (let lineIdx = 0; lineIdx < 3; lineIdx++) {
        const baselineY = lineIdx * m.lineUnitPx + m.baselineInLinePx;
        const ruleY = lineIdx * m.lineUnitPx + m.ruleOffsetInLinePx;
        const gap = ruleY - baselineY;
        assert.ok(
          gap >= 1.2 && gap <= Math.max(4.5, 3.8 * m.scaleRatio),
          `zoom ${zoom} line ${lineIdx + 1}: baseline (${baselineY.toFixed(1)}) must sit cleanly above rule (${ruleY.toFixed(1)}), got gap=${gap.toFixed(2)}`
        );
        assert.ok(
          Math.abs(gap - targetGap) <= 2.0 * Math.max(1, m.scaleRatio),
          `zoom ${zoom} line ${lineIdx + 1}: baseline-to-rule gap (${gap.toFixed(2)}) deviated > 2px from target (${targetGap.toFixed(2)})`
        );
      }

      // Label band must be an exact whole multiple of lineUnitPx so textarea below never starts mid-line
      assert.equal(
        m.labelBandPx,
        m.labelBandLines * m.lineUnitPx,
        `zoom ${zoom}: labelBandPx (${m.labelBandPx}) must be an exact multiple of lineUnitPx (${m.lineUnitPx})`
      );
    }
  });

  await test('2. Every template in BUILTIN_TEMPLATES & PAPER_TEMPLATES passes label-fit check (no clipped labels like "Q / MA...")', () => {
    const allTemplates: TemplateDefinition[] = [...BUILTIN_TEMPLATES, ...PAPER_TEMPLATES];
    const pageW = 680;
    const labelFontPx = 9.5;
    const avgUpperCharPx = labelFontPx * 0.62;
    const padPx = 12;

    const failedTemplates: string[] = [];
    for (const tpl of allTemplates) {
      for (const z of tpl.zones) {
        const zoneWidthPx = z.w * pageW;
        const usableLabelPx = zoneWidthPx - padPx;
        const estLabelWidth = z.label.length * avgUpperCharPx;
        if (estLabelWidth > usableLabelPx) {
          failedTemplates.push(
            `${tpl.id}.${z.id} ("${z.label}" est ${Math.round(estLabelWidth)}px > ${Math.round(usableLabelPx)}px)`
          );
        }
      }
    }

    assert.equal(
      failedTemplates.length,
      0,
      `Templates with clipped labels: ${failedTemplates.join('; ')}`
    );
  });

  await test('3. Background PDF artwork in notebookPdfCreatorEngine never duplicates live fields or labels', () => {
    const creatorSrc = fs.readFileSync(
      path.join(ROOT, 'src/engines/notebookPdfCreatorEngine.ts'),
      'utf8'
    );

    // Must not draw duplicate "Date:" / "Page:" box inside drawPaperTemplate('school-copy')
    const schoolCopyStart = creatorSrc.indexOf("templateId === 'school-copy'");
    const doubleLineStart = creatorSrc.indexOf("templateId === 'double-line'");
    assert.ok(schoolCopyStart > -1 && doubleLineStart > schoolCopyStart);
    const schoolCopyBlock = creatorSrc.slice(schoolCopyStart, doubleLineStart);
    assert.ok(
      !schoolCopyBlock.includes("drawText('Date:'") &&
        !schoolCopyBlock.includes("drawText('Page:'"),
      'school-copy artwork must NOT draw duplicate "Date:" / "Page:" labels & box behind live fields'
    );

    // Must not draw duplicate Visual Cornell text headers behind live fields
    const cornellStart = creatorSrc.indexOf("templateId === 'visual-cornell'");
    const sketchStart = creatorSrc.indexOf("templateId === 'visual-sketch'");
    assert.ok(cornellStart > -1 && sketchStart > cornellStart);
    const cornellBlock = creatorSrc.slice(cornellStart, sketchStart);
    assert.ok(
      !cornellBlock.includes("drawText('TOPIC:'") &&
        !cornellBlock.includes("drawText('DATE:'") &&
        !cornellBlock.includes("drawText('SUMMARY'"),
      'visual-cornell artwork must NOT draw duplicate field labels behind live TemplatePage zones'
    );

    // drawBuiltinStudyTemplate must not draw duplicate zone.label headers behind live TemplatePage zones
    const builtinFnStart = creatorSrc.indexOf('function drawBuiltinStudyTemplate');
    const drawTplOnPageStart = creatorSrc.indexOf('function drawTemplateOnPage');
    assert.ok(builtinFnStart > -1 && drawTplOnPageStart > builtinFnStart);
    const builtinBlock = creatorSrc.slice(builtinFnStart, drawTplOnPageStart);
    assert.ok(
      !builtinBlock.includes('drawText(safePdfText(zone.label)'),
      'drawBuiltinStudyTemplate must NOT draw duplicate zone.label strings behind live TemplatePage fields'
    );
  });

  await test('4. TemplatePage defaults spellcheck=false (with Settings toggle) and removes default visible box borders/top-padding', () => {
    const tplPageSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/TemplatePage.tsx'),
      'utf8'
    );
    assert.ok(
      tplPageSrc.includes('spellCheck={spellCheck}') ||
        tplPageSrc.includes('spellCheck={false}'),
      'TemplatePage textareas must disable browser spellcheck underlines by default'
    );
    assert.ok(
      !tplPageSrc.includes('className="flex-1 w-full min-h-0 px-1.5 py-0.5'),
      'TemplatePage textarea must NOT add vertical py-0.5 padding that shifts text baselines off the ruled lines'
    );
    assert.ok(
      tplPageSrc.includes('border-transparent') && tplPageSrc.includes('group-hover:border'),
      'TemplatePage fields should hide heavy borders by default and reveal subtle guides on hover/focus'
    );

    assert.equal(
      (DEFAULT_PREFERENCES as {templateSpellcheck?: boolean}).templateSpellcheck,
      false,
      'DEFAULT_PREFERENCES.templateSpellcheck must default to false'
    );

    const drawerSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/FilesDrawer.tsx'),
      'utf8'
    );
    assert.ok(
      drawerSrc.includes('templateSpellcheck'),
      'FilesDrawer Settings must include toggle for template spell-check'
    );
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
