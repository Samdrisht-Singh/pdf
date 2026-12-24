/**
 * Vector Callout & Monospace Code PDF Renderer for Note Blocks (Run 4 — ₹0).
 *
 * Renders `NoteBlock[]` cleanly into any `@cantoo/pdf-lib` PDFDocument:
 *   - Headings H1 / H2 / H3
 *   - Vector Callout boxes (all 6 kinds: Definition, Formula/Theorem, Exam Important,
 *     Mistake/Trap, Worked Example, Summary) with tinted fill, crisp border, and vector badge
 *   - Monospace Code blocks (`StandardFonts.Courier`) with filename header bar,
 *     line numbers, wrapped monospace lines, and optional "Expected output" box
 *   - Tables (`drawVectorTableOnPdfPage`), Charts (`drawVectorChartOnPdfPage`),
 *     Images, Math, Toggles, Checklists, Quotes, Dividers, 2/3 Columns, and `[[p.N]]` page links.
 */
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import {drawVectorChartOnPdfPage} from './chartEngine';
import {drawVectorDiagramOnPdfPage} from './diagramEngine';
import {renderStemDiagramToSvg} from './stemDiagramEngine';
import {
  drawVaultAssetPinsOnPdfPage,
  rasterizeAssetArtToPngBytes,
} from './vaultPdfEngine';
import {formatEquationExpression} from './insertExtrasEngine';
import {formatTextWithReadableMath, latexToCleanReadableText} from './mathRenderEngine';
import {CALLOUT_PRESETS, extractBlocksToc} from './noteBlocksEngine';
import {drawVectorTableOnPdfPage} from './tablePasteEngine';
import type {NoteBlock} from '../types/document';

function sanitizePdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\{\{([^}]+)\}\}/g, '$1')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ');
}

function wrapLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const out: string[] = [];
  const paragraphs = sanitizePdfText(text).split(/\r?\n/);
  for (const raw of paragraphs) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${line} ${words[i]}`;
      let w = candidate.length * size * 0.55;
      try {
        w = font.widthOfTextAtSize(candidate, size);
      } catch {
        // fallback
      }
      if (w <= maxWidth) {
        line = candidate;
      } else {
        out.push(line);
        line = words[i];
      }
    }
    out.push(line);
  }
  return out.length > 0 ? out : [''];
}

function wrapMonospaceLines(text: string, maxCharsPerLine: number): string[] {
  const safeMax = Math.max(20, maxCharsPerLine);
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const clean = sanitizePdfText(raw).replace(/\t/g, '  ');
    if (clean.length <= safeMax) {
      out.push(clean);
    } else {
      for (let i = 0; i < clean.length; i += safeMax) {
        out.push(clean.slice(i, i + safeMax));
      }
    }
  }
  return out.length > 0 ? out : [''];
}

function decodeImageDataUrl(
  dataUrl: string
): {mime: 'image/png' | 'image/jpeg'; bytes: Uint8Array} | null {
  const m = /^data:(image\/(?:png|jpeg|jpg));base64,(.+)$/i.exec(dataUrl.trim());
  if (!m) return null;
  const mime = m[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
  const b64 = m[2];
  if (typeof Buffer !== 'undefined') {
    return {mime, bytes: new Uint8Array(Buffer.from(b64, 'base64'))};
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return {mime, bytes};
}

export interface DrawBlocksPdfContext {
  doc: PDFDocument;
  page: PDFPage;
  cursorY: number;
  marginX: number;
  contentW: number;
  bottomStopY: number;
  topStartY: number;
  fontRegular: PDFFont;
  fontBold: PDFFont;
  fontMono: PDFFont;
  newPage: () => PDFPage;
}

/**
 * Draw an array of `NoteBlock`s into an existing PDFDocument/page stream,
 * automatically creating continuation pages whenever needed.
 * Returns the final `{page, cursorY}`.
 */
export async function drawNoteBlocksOnPdf(
  ctx: DrawBlocksPdfContext,
  blocks: NoteBlock[]
): Promise<{page: PDFPage; cursorY: number}> {
  let page = ctx.page;
  let y = ctx.cursorY;
  const {marginX, contentW, bottomStopY, topStartY, fontRegular, fontBold, fontMono} = ctx;

  const ensureSpace = (neededPt: number) => {
    if (y - neededPt < bottomStopY) {
      page = ctx.newPage();
      y = topStartY;
    }
  };

  for (const b of blocks) {
    switch (b.type) {
      case 'h1':
      case 'h2':
      case 'h3': {
        const size = b.type === 'h1' ? 16 : b.type === 'h2' ? 13 : 11;
        const lines = wrapLines(b.text || 'Heading', fontBold, size, contentW);
        const lh = size + 5;
        ensureSpace(lines.length * lh + 10);
        y -= 4;
        for (const line of lines) {
          page.drawText(line, {
            x: marginX,
            y: y - size,
            size,
            font: fontBold,
            color: b.type === 'h1' ? rgb(0.08, 0.11, 0.18) : rgb(0.14, 0.2, 0.3),
          });
          y -= lh;
        }
        if (b.type === 'h1') {
          page.drawLine({
            start: {x: marginX, y: y + 2},
            end: {x: marginX + contentW, y: y + 2},
            thickness: 0.7,
            color: rgb(0.84, 0.87, 0.92),
          });
        }
        y -= 6;
        break;
      }

      case 'callout': {
        const preset = CALLOUT_PRESETS[b.calloutKind ?? 'definition'];
        const title = sanitizePdfText(b.calloutTitle?.trim() || preset.label);
        const bodyLines = wrapLines(formatTextWithReadableMath(b.text || ' '), fontRegular, 10, contentW - 26);
        const headerH = 22;
        const bodyH = bodyLines.length * 14 + 10;
        const boxH = headerH + bodyH;
        ensureSpace(boxH + 10);

        const boxBottomY = y - boxH;
        // Tinted vector callout surface + crisp all-around hairline border
        page.drawRectangle({
          x: marginX,
          y: boxBottomY,
          width: contentW,
          height: boxH,
          color: rgb(preset.pdfBgRgb[0], preset.pdfBgRgb[1], preset.pdfBgRgb[2]),
          borderColor: rgb(
            preset.pdfBorderRgb[0],
            preset.pdfBorderRgb[1],
            preset.pdfBorderRgb[2]
          ),
          borderWidth: 1,
        });

        // Vector geometric icon badge (circle + glyph)
        const badgeCenterX = marginX + 14;
        const badgeCenterY = y - 13;
        page.drawCircle({
          x: badgeCenterX,
          y: badgeCenterY,
          size: 7.5,
          color: rgb(
            preset.pdfAccentRgb[0],
            preset.pdfAccentRgb[1],
            preset.pdfAccentRgb[2]
          ),
        });
        page.drawText(preset.pdfBadgeGlyph, {
          x: badgeCenterX - 3,
          y: badgeCenterY - 3,
          size: 8.5,
          font: fontBold,
          color: rgb(1, 1, 1),
        });

        // Callout header title
        page.drawText(title, {
          x: marginX + 27,
          y: y - 16,
          size: 10,
          font: fontBold,
          color: rgb(
            preset.pdfAccentRgb[0],
            preset.pdfAccentRgb[1],
            preset.pdfAccentRgb[2]
          ),
        });

        // Body lines
        let lineY = y - headerH - 12;
        for (const line of bodyLines) {
          page.drawText(line, {
            x: marginX + 13,
            y: lineY,
            size: 10,
            font: fontRegular,
            color: rgb(0.11, 0.14, 0.2),
          });
          lineY -= 14;
        }
        y = boxBottomY - 10;
        break;
      }

      case 'code': {
        const langLabel = (b.codeLanguage ?? 'python').toUpperCase();
        const headerText = sanitizePdfText(
          b.codeFilename?.trim()
            ? `${b.codeFilename.trim()}  (${langLabel})`
            : langLabel
        );
        const monoSize = 8.5;
        const charW = fontMono.widthOfTextAtSize('M', monoSize) || 5.1;
        const gutterW = 28;
        const maxChars = Math.floor((contentW - gutterW - 18) / charW);
        const codeLines = wrapMonospaceLines(b.text || '// empty', maxChars);
        const lineH = 12.5;
        const headerH = 20;
        const codeBoxH = headerH + codeLines.length * lineH + 10;

        ensureSpace(Math.min(codeBoxH + 12, topStartY - bottomStopY - 10));

        // Draw code header bar
        page.drawRectangle({
          x: marginX,
          y: y - headerH,
          width: contentW,
          height: headerH,
          color: rgb(0.14, 0.17, 0.23),
          borderColor: rgb(0.24, 0.29, 0.38),
          borderWidth: 0.8,
        });
        page.drawText(headerText, {
          x: marginX + 10,
          y: y - 13.5,
          size: 8.5,
          font: fontMono,
          color: rgb(0.92, 0.95, 0.99),
        });
        y -= headerH;

        // Draw code lines (with page-split support for long code blocks)
        let lineIdx = 0;
        while (lineIdx < codeLines.length) {
          const availLines = Math.max(
            1,
            Math.floor((y - bottomStopY - 14) / lineH)
          );
          const chunk = codeLines.slice(lineIdx, lineIdx + availLines);
          const chunkH = chunk.length * lineH + 10;
          const chunkBottomY = y - chunkH;

          page.drawRectangle({
            x: marginX,
            y: chunkBottomY,
            width: contentW,
            height: chunkH,
            color: rgb(0.96, 0.97, 0.99),
            borderColor: rgb(0.8, 0.84, 0.9),
            borderWidth: 0.8,
          });
          // Line number gutter divider
          page.drawLine({
            start: {x: marginX + gutterW, y: y},
            end: {x: marginX + gutterW, y: chunkBottomY},
            thickness: 0.6,
            color: rgb(0.84, 0.87, 0.92),
          });

          chunk.forEach((line, offset) => {
            const drawY = y - 13 - offset * lineH;
            const numStr = String(lineIdx + offset + 1).padStart(2, ' ');
            page.drawText(numStr, {
              x: marginX + 6,
              y: drawY,
              size: 7.5,
              font: fontMono,
              color: rgb(0.45, 0.51, 0.6),
            });
            page.drawText(line, {
              x: marginX + gutterW + 7,
              y: drawY,
              size: monoSize,
              font: fontMono,
              color: rgb(0.09, 0.12, 0.18),
            });
          });

          y = chunkBottomY;
          lineIdx += chunk.length;
          if (lineIdx < codeLines.length) {
            page = ctx.newPage();
            y = topStartY;
          }
        }

        // Optional Expected Output monospace box
        if (b.expectedOutput?.trim()) {
          const outLines = wrapMonospaceLines(b.expectedOutput.trim(), maxChars + 3);
          const outH = 18 + outLines.length * 12 + 8;
          ensureSpace(outH + 8);
          const outBottomY = y - outH;
          page.drawRectangle({
            x: marginX,
            y: outBottomY,
            width: contentW,
            height: outH,
            color: rgb(0.93, 0.98, 0.95),
            borderColor: rgb(0.68, 0.88, 0.77),
            borderWidth: 0.8,
          });
          page.drawText('EXPECTED OUTPUT', {
            x: marginX + 9,
            y: y - 12,
            size: 7.5,
            font: fontBold,
            color: rgb(0.04, 0.45, 0.28),
          });
          outLines.forEach((ol, idx) => {
            page.drawText(ol, {
              x: marginX + 9,
              y: y - 25 - idx * 12,
              size: 8.5,
              font: fontMono,
              color: rgb(0.08, 0.2, 0.14),
            });
          });
          y = outBottomY;
        }
        y -= 10;
        break;
      }

      case 'toggle': {
        const qLines = wrapLines(
          `[Q] ${b.toggleTitle || 'Toggle question'}`,
          fontBold,
          10.5,
          contentW - 18
        );
        const aLines = wrapLines(b.text || '', fontRegular, 10, contentW - 22);
        const totalH = qLines.length * 14 + aLines.length * 13.5 + 16;
        ensureSpace(totalH + 8);
        const boxBottomY = y - totalH;
        page.drawRectangle({
          x: marginX,
          y: boxBottomY,
          width: contentW,
          height: totalH,
          color: rgb(0.98, 0.985, 0.995),
          borderColor: rgb(0.84, 0.87, 0.92),
          borderWidth: 0.8,
        });
        let ly = y - 14;
        for (const ql of qLines) {
          page.drawText(ql, {
            x: marginX + 9,
            y: ly,
            size: 10.5,
            font: fontBold,
            color: rgb(0.1, 0.14, 0.22),
          });
          ly -= 14;
        }
        for (const al of aLines) {
          page.drawText(al, {
            x: marginX + 13,
            y: ly,
            size: 10,
            font: fontRegular,
            color: rgb(0.22, 0.27, 0.35),
          });
          ly -= 13.5;
        }
        y = boxBottomY - 8;
        break;
      }

      case 'math': {
        const readable = latexToCleanReadableText(b.text || '');
        const formatted = readable || formatEquationExpression(b.text || '');
        const lines = wrapLines(formatted || b.text || 'Equation', fontMono, 11, contentW - 20);
        const boxH = lines.length * 16 + 14;
        ensureSpace(boxH + 8);
        const boxBottomY = y - boxH;
        page.drawRectangle({
          x: marginX,
          y: boxBottomY,
          width: contentW,
          height: boxH,
          color: rgb(0.97, 0.96, 1.0),
          borderColor: rgb(0.84, 0.8, 0.96),
          borderWidth: 0.8,
        });
        lines.forEach((l, i) => {
          page.drawText(l, {
            x: marginX + 12,
            y: y - 18 - i * 16,
            size: 11,
            font: fontMono,
            color: rgb(0.24, 0.12, 0.56),
          });
        });
        y = boxBottomY - 8;
        break;
      }

      case 'table': {
        if (!b.tableData) break;
        const estH = Math.max(48, b.tableData.rows.length * 22 + 12);
        ensureSpace(estH + 8);
        const drawnH = drawVectorTableOnPdfPage({
          page,
          table: b.tableData,
          x: marginX,
          topY: y,
          width: contentW,
          fontRegular,
          fontBold,
          fontSize: 9.5,
          textColorHex: '#141B29',
          borderColorHex: b.tableData.borderColor || '#CBD5E1',
          headerBgHex: b.tableData.headerBgColor || '#EFF4FB',
          bodyBgHex: '#FFFFFF',
        });
        y -= drawnH.renderedHeightPt + 10;
        break;
      }

      case 'chart': {
        if (!b.chartData) break;
        const chartH = 170;
        ensureSpace(chartH + 12);
        drawVectorChartOnPdfPage(
          page,
          b.chartData,
          {x: marginX, topY: y, width: Math.min(contentW, 440), height: chartH},
          fontRegular,
          fontBold
        );
        y -= chartH + 10;
        break;
      }

      case 'diagram': {
        if (!b.diagramData) break;
        const diagW = Math.min(contentW, 460);
        const diagH = 190;
        ensureSpace(diagH + 12);
        if (b.diagramData.stemConfig) {
          const stemSvg = renderStemDiagramToSvg(
            b.diagramData.stemConfig,
            Math.round(diagW * 2),
            Math.round(diagH * 2),
            false,
            b.diagramData.style ?? 'clean'
          );
          const pngBytes = await rasterizeAssetArtToPngBytes(
            stemSvg,
            true,
            Math.round(diagW * 2),
            Math.round(diagH * 2)
          );
          if (pngBytes) {
            try {
              const img = await ctx.doc.embedPng(pngBytes);
              page.drawImage(img, {
                x: marginX,
                y: y - diagH,
                width: diagW,
                height: diagH,
              });
              y -= diagH + 10;
              break;
            } catch {
              // fall through to vector diagram fallback
            }
          }
        }
        drawVectorDiagramOnPdfPage(
          page,
          b.diagramData,
          {x: marginX, topY: y, width: diagW, height: diagH},
          fontRegular,
          fontBold
        );
        y -= diagH + 10;
        break;
      }

      case 'vault-asset': {
        const va = b.vaultAssetData;
        if (!va) break;
        const boxW = Math.min(contentW, 440);
        const aspect = Math.max(0.4, Math.min(1.6, (va.height || 300) / Math.max(100, va.width || 400)));
        const boxH = Math.max(140, Math.min(240, boxW * aspect));
        ensureSpace(boxH + 26);
        page.drawText(sanitizePdfText(va.title), {
          x: marginX,
          y: y - 10,
          size: 9.5,
          font: fontBold,
          color: rgb(0.12, 0.16, 0.24),
        });
        y -= 14;
        const pngBytes = await rasterizeAssetArtToPngBytes(
          va.artSrc,
          va.isInlineSvg,
          Math.round(boxW * 2),
          Math.round(boxH * 2)
        );
        if (pngBytes) {
          try {
            const embedded = await ctx.doc.embedPng(pngBytes);
            page.drawImage(embedded, {
              x: marginX,
              y: y - boxH,
              width: boxW,
              height: boxH,
            });
          } catch {
            // ignore broken raster
          }
        }
        drawVaultAssetPinsOnPdfPage(
          page,
          va,
          {x: marginX, bottomY: y - boxH, width: boxW, height: boxH},
          fontBold
        );
        y -= boxH + 12;
        break;
      }

      case 'image': {
        if (!b.imageDataUrl) break;
        const decoded = decodeImageDataUrl(b.imageDataUrl);
        if (!decoded) break;
        try {
          const embedded =
            decoded.mime === 'image/png'
              ? await ctx.doc.embedPng(decoded.bytes)
              : await ctx.doc.embedJpg(decoded.bytes);
          const scale = Math.min(1, (contentW - 20) / Math.max(1, embedded.width), 180 / Math.max(1, embedded.height));
          const drawW = embedded.width * scale;
          const drawH = embedded.height * scale;
          ensureSpace(drawH + 22);
          page.drawImage(embedded, {
            x: marginX + (contentW - drawW) / 2,
            y: y - drawH,
            width: drawW,
            height: drawH,
          });
          y -= drawH + 4;
          if (b.caption?.trim()) {
            page.drawText(sanitizePdfText(b.caption.trim()), {
              x: marginX + 8,
              y: y - 10,
              size: 8.5,
              font: fontRegular,
              color: rgb(0.38, 0.43, 0.52),
            });
            y -= 14;
          }
          y -= 6;
        } catch {
          // skip invalid image
        }
        break;
      }

      case 'checklist': {
        const items = b.checklistItems ?? [];
        for (const it of items) {
          const prefix = it.checked ? '[x] ' : '[ ] ';
          const lines = wrapLines(`${prefix}${it.text}`, fontRegular, 10, contentW - 10);
          ensureSpace(lines.length * 14 + 4);
          for (const line of lines) {
            page.drawText(line, {
              x: marginX + 6,
              y: y - 11,
              size: 10,
              font: fontRegular,
              color: it.checked ? rgb(0.45, 0.5, 0.58) : rgb(0.1, 0.14, 0.2),
            });
            y -= 14;
          }
        }
        y -= 6;
        break;
      }

      case 'quote': {
        const qLines = wrapLines(`"${b.text || ''}"`, fontRegular, 10.5, contentW - 24);
        const boxH = qLines.length * 14.5 + (b.quoteAuthor ? 24 : 12);
        ensureSpace(boxH + 8);
        const boxBottomY = y - boxH;
        page.drawRectangle({
          x: marginX,
          y: boxBottomY,
          width: contentW,
          height: boxH,
          color: rgb(0.97, 0.975, 0.985),
          borderColor: rgb(0.84, 0.87, 0.92),
          borderWidth: 0.7,
        });
        let ly = y - 15;
        for (const l of qLines) {
          page.drawText(l, {
            x: marginX + 12,
            y: ly,
            size: 10.5,
            font: fontRegular,
            color: rgb(0.22, 0.27, 0.35),
          });
          ly -= 14.5;
        }
        if (b.quoteAuthor?.trim()) {
          page.drawText(`- ${sanitizePdfText(b.quoteAuthor.trim())}`, {
            x: marginX + 12,
            y: ly,
            size: 9,
            font: fontBold,
            color: rgb(0.38, 0.43, 0.52),
          });
        }
        y = boxBottomY - 8;
        break;
      }

      case 'divider': {
        ensureSpace(14);
        page.drawLine({
          start: {x: marginX, y: y - 6},
          end: {x: marginX + contentW, y: y - 6},
          thickness: 0.8,
          color: rgb(0.8, 0.84, 0.9),
        });
        y -= 14;
        break;
      }

      case 'columns': {
        const cols = b.columns ?? ['', ''];
        const count = Math.max(2, Math.min(3, b.columnCount ?? cols.length));
        const gap = 12;
        const colW = (contentW - gap * (count - 1)) / count;
        const wrappedCols = cols
          .slice(0, count)
          .map((c) => wrapLines(c || ' ', fontRegular, 9.5, colW - 10));
        const maxRows = Math.max(1, ...wrappedCols.map((wc) => wc.length));
        const boxH = maxRows * 13.5 + 14;
        ensureSpace(boxH + 8);
        const boxBottomY = y - boxH;
        wrappedCols.forEach((lines, cIdx) => {
          const cx = marginX + cIdx * (colW + gap);
          page.drawRectangle({
            x: cx,
            y: boxBottomY,
            width: colW,
            height: boxH,
            color: rgb(0.985, 0.99, 0.995),
            borderColor: rgb(0.85, 0.88, 0.93),
            borderWidth: 0.7,
          });
          lines.forEach((line, lIdx) => {
            page.drawText(line, {
              x: cx + 6,
              y: y - 14 - lIdx * 13.5,
              size: 9.5,
              font: fontRegular,
              color: rgb(0.12, 0.15, 0.22),
            });
          });
        });
        y = boxBottomY - 8;
        break;
      }

      case 'page-link': {
        const label = sanitizePdfText(
          `[[p.${b.pageNumber ?? 1}]] ${b.text || ''}`.trim()
        );
        ensureSpace(18);
        page.drawText(label, {
          x: marginX + 4,
          y: y - 12,
          size: 10,
          font: fontBold,
          color: rgb(0.11, 0.31, 0.85),
        });
        y -= 18;
        break;
      }

      case 'paragraph':
      default: {
        if (!b.text.trim()) {
          y -= 6;
          break;
        }
        const lines = wrapLines(formatTextWithReadableMath(b.text), fontRegular, 10.5, contentW);
        ensureSpace(lines.length * 14.5 + 4);
        for (const line of lines) {
          page.drawText(line, {
            x: marginX,
            y: y - 12,
            size: 10.5,
            font: fontRegular,
            color: rgb(0.1, 0.13, 0.2),
          });
          y -= 14.5;
        }
        y -= 5;
        break;
      }
    }
  }

  return {page, cursorY: y};
}

/** Export a standalone NoteBlock[] document (with optional auto-TOC) directly to PDF bytes. */
export async function exportNoteBlocksStandalonePdf(opts: {
  title: string;
  subject?: string;
  date?: string;
  blocks: NoteBlock[];
  includeToc?: boolean;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = PageSizes.A4;
  const marginX = 48;
  const contentW = pageW - marginX * 2;
  const topStartY = pageH - 52;
  const bottomStopY = 48;

  const newPage = () => doc.addPage(PageSizes.A4);
  let page = newPage();
  let y = topStartY;

  // Title header
  page.drawText(sanitizePdfText(opts.title || 'Study Notes'), {
    x: marginX,
    y: y - 18,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.11, 0.18),
  });
  y -= 28;

  const meta = [opts.subject, opts.date].filter(Boolean).join('  |  ');
  if (meta) {
    page.drawText(sanitizePdfText(meta), {
      x: marginX,
      y: y - 10,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.4, 0.46, 0.55),
    });
    y -= 18;
  }

  page.drawLine({
    start: {x: marginX, y},
    end: {x: pageW - marginX, y},
    thickness: 0.9,
    color: rgb(0.84, 0.87, 0.92),
  });
  y -= 14;

  // Optional auto-indexed Table of Contents from H1/H2/H3
  const toc = opts.includeToc === false ? [] : extractBlocksToc(opts.blocks);
  if (toc.length > 0) {
    page.drawText('Contents', {
      x: marginX,
      y: y - 11,
      size: 11,
      font: fontBold,
      color: rgb(0.18, 0.23, 0.32),
    });
    y -= 18;
    for (const item of toc.slice(0, 20)) {
      if (y - 14 < bottomStopY) {
        page = newPage();
        y = topStartY;
      }
      const indent = (item.level - 1) * 14;
      page.drawText(sanitizePdfText(`- ${item.text}`), {
        x: marginX + indent,
        y: y - 10,
        size: 9.5,
        font: item.level === 1 ? fontBold : fontRegular,
        color: rgb(0.25, 0.31, 0.4),
      });
      y -= 13.5;
    }
    y -= 10;
  }

  await drawNoteBlocksOnPdf(
    {
      doc,
      page,
      cursorY: y,
      marginX,
      contentW,
      bottomStopY,
      topStartY,
      fontRegular,
      fontBold,
      fontMono,
      newPage,
    },
    opts.blocks
  );

  return doc.save();
}
