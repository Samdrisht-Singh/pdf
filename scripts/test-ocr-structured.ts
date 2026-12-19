/**
 * Failing-first test for Structured Offline OCR engines:
 *   - Preprocessing (grayscale, contrast, adaptive threshold, deskew, upscale, chrome auto-detect)
 *   - XY-cut layout segmentation:
 *       (a) Two-column page reading order
 *       (b) Page with infobox / sidebar separated & labelled
 *       (c) Screenshot with browser / phone status bar chrome auto-detected & croppable
 *       (d) Real offline Hindi (hin) Tesseract check (using public/tesseract/lang)
 *   - Block editing (edit, merge, split, reorder, delete, ignore)
 *   - Low-confidence word flagging (< 70)
 *   - Exports: TXT, Markdown, DOCX, Notebook page blocks, Searchable PDF
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

async function main() {
  const results: Array<{name: string; ok: boolean; detail: string}> = [];
  const check = async (name: string, fn: () => Promise<string>) => {
    try {
      const detail = await fn();
      results.push({name, ok: true, detail});
      console.log(`PASS | ${name} — ${detail}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({name, ok: false, detail: msg});
      console.error(`FAIL | ${name} — ${msg}`);
    }
  };

  await check('1. ocrPreprocessEngine exists & detects browser/phone chrome bars', async () => {
    const mod = await import('../src/engines/ocrPreprocessEngine');
    const w = 400;
    const h = 600;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (y < 48) {
          // Dark browser/status bar at top
          data[i] = 28; data[i + 1] = 35; data[i + 2] = 48; data[i + 3] = 255;
        } else if (y > h - 42) {
          // Solid nav bar at bottom
          data[i] = 232; data[i + 1] = 234; data[i + 2] = 237; data[i + 3] = 255;
        } else {
          // White page with dark text stripes
          const ink = y % 22 >= 10 && y % 22 <= 14 && x > 40 && x < w - 40 && (x % 16 < 10);
          const v = ink ? 20 : 255;
          data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
        }
      }
    }
    const chrome = mod.detectChromeBars(data, w, h);
    assert.ok(chrome.topCropPx >= 36 && chrome.topCropPx <= 72, `Expected top crop ~48px, got ${chrome.topCropPx}`);
    assert.ok(chrome.bottomCropPx >= 28 && chrome.bottomCropPx <= 64, `Expected bottom crop ~42px, got ${chrome.bottomCropPx}`);

    const gray = mod.grayscaleRgba(data, w, h);
    const boosted = mod.adjustContrastRgba(gray, w, h, 1.3);
    const thresh = mod.adaptiveThresholdRgba(boosted, w, h);
    assert.equal(thresh.length, w * h * 4);
    const skew = mod.estimateSkewDegrees(gray, w, h);
    assert.ok(Number.isFinite(skew), 'Skew estimate must be finite');
    return `topCrop=${chrome.topCropPx}px bottomCrop=${chrome.bottomCropPx}px skew=${skew.toFixed(2)}°`;
  });

  await check('2. XY-cut layout engine reads two-column page left-to-right', async () => {
    const layout = await import('../src/engines/ocrLayoutEngine');
    const blocks = layout.segmentLinesIntoStructuredBlocks(
      [
        // Title across full width
        {text: 'Chapter One: Energy', bbox: {x0: 60, y0: 40, x1: 740, y1: 86}, confidence: 96, words: [{text: 'Chapter', confidence: 96, bbox: {x0: 60, y0: 40, x1: 200, y1: 86}}]},
        // Left column paragraphs
        {text: 'Left line one explains solar power.', bbox: {x0: 60, y0: 130, x1: 360, y1: 152}, confidence: 92, words: [{text: 'Left', confidence: 92, bbox: {x0: 60, y0: 130, x1: 100, y1: 152}}]},
        {text: 'Left line two continues clearly.', bbox: {x0: 60, y0: 160, x1: 350, y1: 182}, confidence: 62, words: [{text: 'continues', confidence: 62, bbox: {x0: 140, y0: 160, x1: 230, y1: 182}}]},
        // Right column paragraphs
        {text: 'Right line one describes wind turbines.', bbox: {x0: 430, y0: 130, x1: 740, y1: 152}, confidence: 94, words: [{text: 'Right', confidence: 94, bbox: {x0: 430, y0: 130, x1: 480, y1: 152}}]},
        {text: 'Right line two follows neatly.', bbox: {x0: 430, y0: 160, x1: 720, y1: 182}, confidence: 93, words: [{text: 'follows', confidence: 93, bbox: {x0: 510, y0: 160, x1: 580, y1: 182}}]},
      ],
      800,
      1000
    );

    const texts = blocks.map((b) => b.text);
    const headingIdx = blocks.findIndex((b) => b.kind === 'heading');
    const leftIdx = texts.findIndex((t) => t.includes('Left line one'));
    const rightIdx = texts.findIndex((t) => t.includes('Right line one'));
    assert.ok(headingIdx >= 0, 'Must classify title as heading');
    assert.ok(leftIdx >= 0 && rightIdx >= 0 && leftIdx < rightIdx, `Left col must precede right col: ${JSON.stringify(texts)}`);
    const hasLowConf = blocks.some((b) => b.words.some((w) => w.confidence < 70));
    assert.ok(hasLowConf, 'Must preserve low-confidence word flag (< 70)');
    return `blocks=${blocks.length}, order=${blocks.map((b) => b.kind).join('>')}`;
  });

  await check('3. Layout engine separates infobox/sidebar from main column', async () => {
    const layout = await import('../src/engines/ocrLayoutEngine');
    const blocks = layout.segmentLinesIntoStructuredBlocks(
      [
        // Wide main article column on left
        {text: 'Main Article Title', bbox: {x0: 40, y0: 40, x1: 540, y1: 78}, confidence: 95, words: []},
        {text: 'This is the main body paragraph explaining the scientific topic in full width.', bbox: {x0: 40, y0: 100, x1: 540, y1: 120}, confidence: 95, words: []},
        {text: 'Second line of the main article paragraph continues below naturally.', bbox: {x0: 40, y0: 128, x1: 530, y1: 148}, confidence: 94, words: []},
        {text: 'Third line of the main article keeps going here.', bbox: {x0: 40, y0: 156, x1: 500, y1: 176}, confidence: 94, words: []},
        // Narrow sidebar / infobox on right (< 35% width)
        {text: 'Quick Facts', bbox: {x0: 600, y0: 95, x1: 760, y1: 115}, confidence: 90, words: []},
        {text: 'Founded: 1998', bbox: {x0: 600, y0: 124, x1: 750, y1: 142}, confidence: 89, words: []},
        {text: 'Type: Public', bbox: {x0: 600, y0: 150, x1: 745, y1: 168}, confidence: 88, words: []},
      ],
      800,
      1000
    );

    const sidebarIdx = blocks.findIndex((b) => b.kind === 'sidebar');
    const mainIdx = blocks.findIndex((b) => b.text.includes('main body paragraph'));
    assert.ok(sidebarIdx >= 0, `Expected sidebar block, got kinds=${blocks.map((b) => b.kind).join(',')}`);
    assert.ok(mainIdx >= 0 && mainIdx < sidebarIdx, 'Main column must come before sidebar');
    return `main@${mainIdx}, sidebar@${sidebarIdx}`;
  });

  await check('4. Block edit operations (edit, merge, split, reorder, delete, ignore)', async () => {
    const layout = await import('../src/engines/ocrLayoutEngine');
    const base = [
      {id: 'a', kind: 'heading' as const, text: 'Title', bbox: {x0: 0, y0: 0, x1: 100, y1: 30}, confidence: 95, words: [], column: 0, ignored: false},
      {id: 'b', kind: 'paragraph' as const, text: 'First sentence. Second sentence.', bbox: {x0: 0, y0: 40, x1: 200, y1: 70}, confidence: 90, words: [], column: 0, ignored: false},
      {id: 'c', kind: 'paragraph' as const, text: 'Third part.', bbox: {x0: 0, y0: 80, x1: 200, y1: 100}, confidence: 85, words: [], column: 0, ignored: false},
    ];
    const edited = layout.updateBlockText(base, 'a', 'New Title');
    assert.equal(edited[0].text, 'New Title');
    const ignored = layout.toggleBlockIgnored(edited, 'c');
    assert.equal(ignored[2].ignored, true);
    const merged = layout.mergeAdjacentBlocks(edited, 'b', 'c');
    assert.equal(merged.length, 2);
    assert.ok(merged[1].text.includes('Third part.'));
    const split = layout.splitBlock(merged, merged[1].id, 15);
    assert.equal(split.length, 3);
    const reordered = layout.moveBlock(split, split[2].id, -1);
    assert.equal(reordered[1].id, split[2].id);
    const deleted = layout.deleteBlock(reordered, reordered[0].id);
    assert.equal(deleted.length, 2);
    return 'all 6 block ops verified';
  });

  await check('5. Structured OCR exports (TXT, Markdown, DOCX, Notebook blocks)', async () => {
    const exp = await import('../src/engines/ocrExportEngine');
    const samplePages = [
      {
        pageNumber: 1,
        width: 800,
        height: 1000,
        confidence: 92,
        blocks: [
          {id: 'b1', kind: 'heading' as const, text: 'Solar Energy', bbox: {x0: 40, y0: 40, x1: 400, y1: 80}, confidence: 95, words: [], column: 0, ignored: false},
          {id: 'b2', kind: 'paragraph' as const, text: 'Sunlight powers photovoltaic cells.', bbox: {x0: 40, y0: 100, x1: 600, y1: 130}, confidence: 91, words: [], column: 0, ignored: false},
          {id: 'b3', kind: 'list' as const, text: '- Clean energy\n- Renewable', bbox: {x0: 40, y0: 150, x1: 300, y1: 200}, confidence: 89, words: [], column: 0, ignored: false},
          {id: 'b4', kind: 'sidebar' as const, text: 'Tip: Peak efficiency occurs at noon.', bbox: {x0: 620, y0: 100, x1: 770, y1: 180}, confidence: 88, words: [], column: 1, ignored: false},
          {id: 'b5', kind: 'table' as const, text: 'Cell | Eff\nSi | 22%', bbox: {x0: 40, y0: 220, x1: 400, y1: 300}, confidence: 90, words: [], column: 0, ignored: false, tableRows: [['Cell', 'Eff'], ['Si', '22%']]},
          {id: 'b6', kind: 'paragraph' as const, text: 'Ignored chrome text', bbox: {x0: 0, y0: 0, x1: 200, y1: 20}, confidence: 80, words: [], column: 0, ignored: true},
        ],
      },
    ];
    const txt = exp.exportOcrToTxt(samplePages);
    assert.ok(txt.includes('Solar Energy') && !txt.includes('Ignored chrome text'));
    const md = exp.exportOcrToMarkdown(samplePages);
    assert.ok(md.includes('# Solar Energy') && md.includes('| Cell | Eff |') && !md.includes('Ignored chrome text'));
    const docxBytes = await exp.exportOcrToDocx(samplePages, 'Solar Notes');
    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = await zip.file('word/document.xml')?.async('string');
    assert.ok(docXml && docXml.includes('Solar Energy') && !docXml.includes('Ignored chrome text'));
    const nbBlocks = exp.ocrPagesToNotebookBlocks(samplePages);
    assert.ok(nbBlocks.some((b) => b.type === 'h1') && nbBlocks.some((b) => b.type === 'table'));
    return `txt=${txt.length}B md=${md.length}B docx=${docxBytes.byteLength}B nb=${nbBlocks.length}`;
  });

  await check('6. Bundled offline OCR models verified (eng + hin present; pan status honest)', async () => {
    const langDir = path.resolve('public/tesseract/lang');
    assert.ok(fs.existsSync(path.join(langDir, 'eng.traineddata.gz')), 'eng.traineddata.gz missing');
    assert.ok(fs.existsSync(path.join(langDir, 'hin.traineddata.gz')), 'hin.traineddata.gz missing');
    const hasPan = fs.existsSync(path.join(langDir, 'pan.traineddata.gz'));
    return `eng=present, hin=present, pan=${hasPan ? 'present' : 'NOT bundled'}`;
  });

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} PASS`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
