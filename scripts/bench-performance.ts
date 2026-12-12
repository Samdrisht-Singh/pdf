/**
 * FolioForge Performance Profiler & Before/After Benchmark Suite
 * Measures real engine, virtualisation, canvas memory, ink/laser draw cost,
 * SHA-256 hashing, autosave cloning, Notebook reflow, and CSS/React hot-path metrics.
 *
 * Run: npx tsx scripts/bench-performance.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {PDFDocument, StandardFonts} from '@cantoo/pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  computeContinuousLayout,
  computeVisibleWindow,
  DEFAULT_A4_SIZE,
  findCurrentPageAtScroll,
} from '../src/engines/pdfViewportLayout';
import {
  drawStylusStrokeOnCanvas,
  type CanvasPoint,
} from '../src/engines/stylusInkEngine';
import {
  DEFAULT_LASER_SETTINGS,
  renderLaserFrame,
  type LaserTrailPoint,
} from '../src/engines/laserPointerEngine';
import {extractPdfPageReflow} from '../src/engines/pdfReflowEngine';
import {
  __resetInMemoryWorkingCopiesForTests,
  computePdfSha256,
  createWorkingCopy,
  saveWorkingCopyPatch,
} from '../src/engines/workingCopyDb';
import type {PdfAnnotation, StylusStroke} from '../src/types/document';

function createCountingMockCtx(): {
  ctx: CanvasRenderingContext2D;
  getDrawCalls: () => number;
  reset: () => void;
} {
  let drawCalls = 0;
  const noop = () => {};
  const count = () => {
    drawCalls++;
  };
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    rect: noop,
    clearRect: count,
    fillRect: count,
    fill: count,
    stroke: count,
    setTransform: noop,
    setLineDash: noop,
    createRadialGradient: () => ({addColorStop: noop}),
    createLinearGradient: () => ({addColorStop: noop}),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowBlur: 0,
    shadowColor: '',
  } as unknown as CanvasRenderingContext2D;
  return {
    ctx,
    getDrawCalls: () => drawCalls,
    reset: () => {
      drawCalls = 0;
    },
  };
}

function readCode(rel: string): string {
  return fs.readFileSync(path.resolve(rel), 'utf8');
}

async function buildSyntheticTextPdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage([595, 842]);
    p.drawText(`Chapter ${i}: Energy & Momentum Conservation`, {
      x: 48,
      y: 790,
      size: 16,
      font: bold,
    });
    for (let l = 0; l < 24; l++) {
      p.drawText(
        `Paragraph line ${l + 1} on page ${i}: In an isolated physical system the total energy and linear momentum remain strictly conserved across interactions.`,
        {x: 48, y: 750 - l * 26, size: 10.5, font}
      );
    }
    p.drawText(`Page ${i} / ${pages}`, {x: 270, y: 24, size: 9, font});
  }
  return doc.save();
}

async function main() {
  const readerSrc = readCode('src/components/PdfReader.tsx');
  const pageCanvasSrc = readCode('src/components/PdfPageCanvas.tsx');
  const stylusLayerSrc = readCode('src/components/StylusInkLayer.tsx');
  const laserOverlaySrc = readCode('src/components/LaserPointerOverlay.tsx');
  const laserEngineSrc = readCode('src/engines/laserPointerEngine.ts');
  const cssSrc = readCode('src/index.css');
  const appSrc = readCode('src/App.tsx');

  console.log('\n================ FOLIOFORGE PERFORMANCE BENCHMARK ================\n');

  // 1. Virtualisation, Alive Pages, Canvases & Estimated GPU Backing Memory
  const overscanMatch = readerSrc.match(/CONTINUOUS_OVERSCAN_PAGES\s*=\s*(\d+)/);
  const overscan = overscanMatch ? Number(overscanMatch[1]) : 2;
  const usesSafeCanvasDims = /computeSafeCanvasDimensions/.test(pageCanvasSrc);
  const dprMatch = pageCanvasSrc.match(/Math\.min\(window\.devicePixelRatio\s*\|\|\s*1,\s*([\d.]+)\)/);
  const pageDprCap = usesSafeCanvasDims ? 1.75 : dprMatch ? Number(dprMatch[1]) : 2.25;
  const hasPixelBudgetCap =
    usesSafeCanvasDims || /MAX_CANVAS_PIXELS|computeSafeCanvasDpr/.test(pageCanvasSrc);
  const lazyStylusCanvases = /const shouldMountCommitted\b|const shouldMountLive\b|strokes\.length === 0 && !active/.test(stylusLayerSrc);
  const canvasesPerIdlePage = lazyStylusCanvases ? 1 : 3;

  console.log('1) VIRTUALISATION, CANVAS COUNT & GPU MEMORY (DPR=2.0, viewport=900px)');
  for (const numPages of [5, 100, 300]) {
    const layout100 = computeContinuousLayout({
      numPages,
      scale: 1.0,
      defaultSize: DEFAULT_A4_SIZE,
      gapPx: 28,
    });
    const layout200 = computeContinuousLayout({
      numPages,
      scale: 2.0,
      defaultSize: DEFAULT_A4_SIZE,
      gapPx: 28,
    });
    const midScroll = Math.floor(layout100.totalHeight * 0.45);
    const win = computeVisibleWindow(layout100, midScroll, 900, overscan);
    const mountedPages = win.endPage - win.startPage + 1;
    const aliveCanvasesIdle = mountedPages * canvasesPerIdlePage;

    // Pixel memory at 200% zoom on DPR=2.0
    const rawW200 = Math.floor(DEFAULT_A4_SIZE.width * 2.0);
    const rawH200 = Math.floor(DEFAULT_A4_SIZE.height * 2.0);
    const effDpr = Math.min(2.0, pageDprCap);
    let pixW = Math.floor(rawW200 * effDpr);
    let pixH = Math.floor(rawH200 * effDpr);
    if (hasPixelBudgetCap) {
      const maxPix = 4_000_000;
      const area = pixW * pixH;
      if (area > maxPix) {
        const shrink = Math.sqrt(maxPix / area);
        pixW = Math.floor(pixW * shrink);
        pixH = Math.floor(pixH * shrink);
      }
    }
    const mbPerCanvas200 = (pixW * pixH * 4) / (1024 * 1024);
    const totalGpuMb200 = mbPerCanvas200 * aliveCanvasesIdle;

    // Simulate 120 scroll frames across the document
    const t0 = performance.now();
    let maxFrameMs = 0;
    let windowChanges = 0;
    let prevStart = -1;
    let prevEnd = -1;
    for (let f = 0; f < 120; f++) {
      const ft0 = performance.now();
      const st = Math.floor((f / 119) * Math.max(1, layout100.totalHeight - 900));
      const w = computeVisibleWindow(layout100, st, 900, overscan);
      findCurrentPageAtScroll(layout100, st, 900);
      if (w.startPage !== prevStart || w.endPage !== prevEnd) {
        windowChanges++;
        prevStart = w.startPage;
        prevEnd = w.endPage;
      }
      const fdt = performance.now() - ft0;
      if (fdt > maxFrameMs) maxFrameMs = fdt;
    }
    const scrollLoopMs = performance.now() - t0;
    const usesScrollTopState = /const \[scrollTop,\s*setScrollTop\]\s*=\s*useState/.test(readerSrc);
    const readerRerendersPer120ScrollFrames = usesScrollTopState ? 120 : windowChanges;

    console.log(
      `   - ${String(numPages).padStart(3)}p PDF: mountedPages=${mountedPages} (overscan=${overscan}), ` +
        `idleCanvases=${aliveCanvasesIdle}, 200%zoomGPU=${totalGpuMb200.toFixed(1)}MB ` +
        `(${mbPerCanvas200.toFixed(1)}MB/canvas), readerReRenders/120scrolls=${readerRerendersPer120ScrollFrames} ` +
        `(layout120=${scrollLoopMs.toFixed(2)}ms, max=${maxFrameMs.toFixed(2)}ms)`
    );
  }

  // 2. React / Scroll / Listener Hot-Path Audit
  const usesScrollTopState = /const \[scrollTop,\s*setScrollTop\]\s*=\s*useState/.test(readerSrc);
  const usesPassiveScroll = /addEventListener\('scroll',\s*[^,]+,\s*\{passive:\s*true\}/.test(readerSrc);
  const stylusMemo = /export const StylusInkLayer\s*=\s*React\.memo/.test(stylusLayerSrc);
  const laserMemo = /export const LaserPointerOverlay\s*=\s*React\.memo/.test(laserOverlaySrc);
  const laserRectInMove = /onPointerMove[\s\S]{0,450}toLocalCoords\(/.test(laserOverlaySrc) &&
    /const toLocalCoords[\s\S]{0,120}getBoundingClientRect\(\)/.test(laserOverlaySrc);
  console.log('\n2) SCROLL & POINTER REACT/DOM HOT-PATH AUDIT');
  console.log(`   - scrollTop in React state (re-renders whole reader every frame): ${usesScrollTopState}`);
  console.log(`   - Native passive scroll listener: ${usesPassiveScroll}`);
  console.log(`   - StylusInkLayer memoised: ${stylusMemo}, LaserPointerOverlay memoised: ${laserMemo}`);
  console.log(`   - Laser calls getBoundingClientRect() on every pointermove: ${laserRectInMove}`);

  // 3. Heavy CSS Cost Audit
  const backdropBlurMatches = (
    readerSrc + pageCanvasSrc + stylusLayerSrc + readCode('src/components/NotebookReflowPage.tsx')
  ).match(/backdrop-blur/g) ?? [];
  const radialGrainMatches = cssSrc.match(/radial-gradient\(rgba\(/g) ?? [];
  const bgAttachLocalMatches = cssSrc.match(/background-attachment:\s*local/g) ?? [];
  const mixBlendMatches = cssSrc.match(/mix-blend-mode:/g) ?? [];
  const pageShadowHeavy = (pageCanvasSrc + readCode('src/components/NotebookReflowPage.tsx')).match(/shadow-(xl|2xl)/g) ?? [];
  console.log('\n3) HEAVY CSS AUDIT (Reader & Notebook Hot Surfaces)');
  console.log(`   - backdrop-blur overlays over scrolling PDF: ${backdropBlurMatches.length}`);
  console.log(`   - radial-gradient paper grain layers in index.css: ${radialGrainMatches.length}`);
  console.log(`   - background-attachment: local rules: ${bgAttachLocalMatches.length}`);
  console.log(`   - mix-blend-mode rules: ${mixBlendMatches.length}`);
  console.log(`   - heavy shadow-xl/2xl on page sheets: ${pageShadowHeavy.length}`);

  // 4. Ink Stroke Rendering Cost (400-point freehand stroke, 60Hz live frames)
  const incrementalLiveInk = /liveDrawnCountRef|drawStylusIncrementalSegment/.test(stylusLayerSrc);
  const strokePts: CanvasPoint[] = Array.from({length: 400}, (_, i) => ({
    x: 40 + i * 1.5,
    y: 120 + Math.sin(i * 0.12) * 35,
    p: 0.35 + (i % 20) * 0.025,
  }));
  const mockInk = createCountingMockCtx();
  const inkT0 = performance.now();
  let inkMaxFrameMs = 0;
  let inkLongTasks = 0;
  let totalPointsProcessed = 0;
  for (let frame = 1; frame <= 60; frame++) {
    const endIdx = Math.min(strokePts.length, Math.round((frame / 60) * strokePts.length));
    const prevIdx = Math.max(0, Math.round(((frame - 1) / 60) * strokePts.length));
    const ft0 = performance.now();
    if (incrementalLiveInk) {
      // Incremental mode processes ONLY the newly arrived segment slice
      const sliceStart = Math.max(0, prevIdx - 1);
      const slice = strokePts.slice(sliceStart, endIdx);
      totalPointsProcessed += slice.length;
      if (slice.length >= 2) {
        drawStylusStrokeOnCanvas(mockInk.ctx, slice, {
          tool: 'pen',
          color: '#141b29',
          baseWidthPx: 3,
          opacity: 1,
          isDarkSurface: false,
          seed: 42,
        });
      }
    } else {
      // Full-canvas clear + O(N) replay from point 0 every frame
      const slice = strokePts.slice(0, endIdx);
      totalPointsProcessed += slice.length;
      mockInk.ctx.clearRect(0, 0, 900, 1200);
      drawStylusStrokeOnCanvas(mockInk.ctx, slice, {
        tool: 'pen',
        color: '#141b29',
        baseWidthPx: 3,
        opacity: 1,
        isDarkSurface: false,
        seed: 42,
      });
    }
    const fdt = performance.now() - ft0;
    if (fdt > inkMaxFrameMs) inkMaxFrameMs = fdt;
    if (fdt > 50) inkLongTasks++;
  }
  const inkTotalMs = performance.now() - inkT0;
  console.log('\n4) INK DRAWING BENCHMARK (400-pt stroke across 60 frames)');
  console.log(
    `   - incremental=${incrementalLiveInk}, totalPointsProcessed=${totalPointsProcessed}, ` +
      `drawCalls=${mockInk.getDrawCalls()}, totalMs=${inkTotalMs.toFixed(2)}ms, ` +
      `maxFrameMs=${inkMaxFrameMs.toFixed(2)}ms, longTasks(>50ms)=${inkLongTasks}`
  );

  // 5. Laser Pointer Trail + Reading-Line Cost (500-point trail × 60 frames)
  const laserUsesShadowBlur = /ctx\.shadowBlur\s*=\s*glow/.test(laserEngineSrc);
  const trailPts: LaserTrailPoint[] = Array.from({length: 500}, (_, i) => ({
    x: 100 + i * 1.4,
    y: 250 + Math.cos(i * 0.1) * 40,
    t: 1000 + i * 1.5,
    strokeId: 1,
  }));
  const mockLaser = createCountingMockCtx();
  const laserT0 = performance.now();
  let laserMaxFrameMs = 0;
  for (let frame = 0; frame < 60; frame++) {
    const ft0 = performance.now();
    renderLaserFrame(mockLaser.ctx, 1280, 800, {
      settings: {...DEFAULT_LASER_SETTINGS, mode: 'trail'},
      cursor: {x: 800, y: 260, active: true},
      trail: trailPts,
      nowMs: 1800 + frame * 10,
    });
    const fdt = performance.now() - ft0;
    if (fdt > laserMaxFrameMs) laserMaxFrameMs = fdt;
  }
  const laserTotalMs = performance.now() - laserT0;
  console.log('\n5) LASER POINTER BENCHMARK (500-pt trail × 60 frames)');
  console.log(
    `   - usesCtxShadowBlur=${laserUsesShadowBlur}, drawCalls/60frames=${mockLaser.getDrawCalls()} ` +
      `(${Math.round(mockLaser.getDrawCalls() / 60)}/frame), totalMs=${laserTotalMs.toFixed(2)}ms, maxFrameMs=${laserMaxFrameMs.toFixed(2)}ms`
  );

  // 6. Notebook Reflow Extraction & Main-Thread Parsing Benchmark (5p text PDF)
  const pdf5 = await buildSyntheticTextPdf(5);
  const loading5 = pdfjsLib.getDocument({data: pdf5.slice(), useWorkerFetch: false});
  const doc5 = await loading5.promise;
  let reflowMaxMs = 0;
  let reflowLongTasks = 0;
  const reflowT0 = performance.now();
  for (let p = 1; p <= doc5.numPages; p++) {
    const pt0 = performance.now();
    const page = await doc5.getPage(p);
    await extractPdfPageReflow(page, p, {renderImages: false});
    const pdt = performance.now() - pt0;
    if (pdt > reflowMaxMs) reflowMaxMs = pdt;
    if (pdt > 50) reflowLongTasks++;
  }
  const reflowTotalMs = performance.now() - reflowT0;
  await loading5.destroy();
  console.log('\n6) NOTEBOOK REFLOW EXTRACTION (5-page textbook chapter)');
  console.log(
    `   - totalMs=${reflowTotalMs.toFixed(2)}ms, avgPageMs=${(reflowTotalMs / 5).toFixed(2)}ms, ` +
      `maxPageMs=${reflowMaxMs.toFixed(2)}ms, longTasks(>50ms)=${reflowLongTasks}`
  );

  // 7. Hashing & Autosave Main-Thread Blocking Benchmark (12 MB buffer + 250 annotations + 120 strokes)
  const bigPdfBuf = new Uint8Array(12 * 1024 * 1024);
  for (let i = 0; i < bigPdfBuf.length; i += 4096) bigPdfBuf[i] = i & 0xff;
  const hashT0 = performance.now();
  await computePdfSha256(bigPdfBuf);
  const hashMs = performance.now() - hashT0;

  __resetInMemoryWorkingCopiesForTests();
  const copy = await createWorkingCopy({
    contentHash: 'bench-hash',
    fileName: 'bench.pdf',
  });
  const manyAnns: PdfAnnotation[] = Array.from({length: 250}, (_, i) => ({
    id: `ann-${i}`,
    pageNumber: (i % 100) + 1,
    tool: 'highlight',
    x: 0.1,
    y: 0.2,
    w: 0.5,
    h: 0.03,
    color: '#fde047',
    strokeWidth: 2,
    text: `Highlighted textbook sentence number ${i} with full searchable context.`,
    createdAt: 1000 + i,
  }));
  const manyStrokes: StylusStroke[] = Array.from({length: 120}, (_, i) => ({
    id: `s-${i}`,
    pageNumber: (i % 100) + 1,
    surface: 'pdf',
    tool: 'pen',
    color: '#141b29',
    width: 2.5,
    opacity: 1,
    createdAt: 1000 + i,
    points: Array.from({length: 40}, (_, j) => ({x: j * 0.02, y: 0.5, p: 0.5})),
  }));
  const saveT0 = performance.now();
  for (let r = 0; r < 10; r++) {
    await saveWorkingCopyPatch(copy.id, {
      annotations: manyAnns,
      stylusStrokes: manyStrokes,
    });
  }
  const saveAvgMs = (performance.now() - saveT0) / 10;
  const hasComputeWorker = fs.existsSync(path.resolve('src/workers/folioCompute.worker.ts'));
  const hasIdleAutosave = /requestIdleCallback/.test(appSrc);
  const hasPerfMode = /performanceMode/.test(readCode('src/types/document.ts'));
  const memMb = process.memoryUsage().heapUsed / (1024 * 1024);

  console.log('\n7) HASHING, AUTOSAVE & WORKER OFFLOADING');
  console.log(`   - 12MB SHA-256 duration: ${hashMs.toFixed(2)}ms (offloaded Web Worker exists: ${hasComputeWorker})`);
  console.log(`   - Autosave patch avg (250 anns + 120 strokes): ${saveAvgMs.toFixed(2)}ms (idle-scheduled: ${hasIdleAutosave})`);
  console.log(`   - Performance Mode toggle present: ${hasPerfMode}`);
  console.log(`   - Benchmark Node heapUsed: ${memMb.toFixed(1)} MB`);
  console.log('\n==================================================================\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
