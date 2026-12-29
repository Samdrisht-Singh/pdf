import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import type {
  NotebookCustomTheme,
  NotebookDocState,
  StylusStroke,
} from '../types/document';
import {addStylusStrokeToPdfPage} from './pdfAnnotateEngine';
import {
  NOTEBOOK_RULE_RATIO,
  resolveHeadingDisplayColor,
  type ReflowPageData,
} from './pdfReflowEngine';
import {
  getThemeLineAlignment,
  hexToRgbTuple,
  isHexDark,
} from '../utils/notebookTheme';
import {resolveSpiralPalette} from './notebookStudioEngine';
import {stampOptionalAttributionFooter} from './studyPackEngine';
import {drawVectorTableOnPdfPage} from './tablePasteEngine';
import {drawVectorChartOnPdfPage} from './chartEngine';
import {drawVectorDiagramOnPdfPage} from './diagramEngine';
import {drawNoteBlocksOnPdf} from './noteBlocksPdfEngine';
import {
  drawMixedScriptTextLine,
  embedPdfFontSet,
  type EmbeddedPdfFontSet,
  measureMixedScriptWidth,
  resolveEffectiveInkColor,
} from './handwritingFontsEngine';
import {formatTextWithReadableMath} from './mathRenderEngine';

function toPdfRgb(hex: string) {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgb(r / 255, g / 255, b / 255);
}

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ');
}

function wrapTextToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = sanitizeWinAnsi(text).replace(/\s+/g, ' ').trim();
  if (!safe) return [];
  const words = safe.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    const width = font.widthOfTextAtSize(trial, fontSize);
    if (width <= maxWidth || !current) {
      current = trial;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function decodePngDataUrl(dataUrl: string): Uint8Array | null {
  const match = dataUrl.match(/^data:image\/png;base64,(.+)$/i);
  if (!match) return null;
  try {
    if (typeof atob === 'function') {
      const bin = atob(match[1]);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return Uint8Array.from(Buffer.from(match[1], 'base64'));
  } catch {
    return null;
  }
}

function paintNotebookSheetChrome(
  page: PDFPage,
  theme: NotebookCustomTheme,
  unitPt: number,
  headerLabel: string,
  fontRegular: PDFFont,
  marginX: number,
  topStartY: number,
  bottomStopY: number
): void {
  const {width, height} = page.getSize();
  const paperRgb = toPdfRgb(theme.paperColor);
  const lineRgb = toPdfRgb(theme.lineColor);
  const marginRgb = toPdfRgb(theme.marginColor);
  const inkRgb = toPdfRgb(theme.inkColor);

  // 1. Paper background
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: paperRgb,
  });

  const studio = theme.studio;
  const exportStudio = studio && studio.advanced.exportWithBinding !== false;

  // 2. Spine / Cover & Spiral Binding (legacy OR full Studio config)
  if (exportStudio) {
    const b = studio.binding;
    const covRgb = toPdfRgb(b.coverColor || '#334155');
    if (b.coverStyle !== 'none') {
      const spineW =
        b.coverStyle === 'leather' || b.coverStyle === 'composition'
          ? 20
          : b.coverStyle === 'ring-binder'
            ? 18
            : 14;
      const sx = b.bindingPosition === 'right' ? width - spineW : 0;
      if (b.bindingPosition === 'top' || b.bindingPosition === 'bottom') {
        page.drawRectangle({
          x: 0,
          y: b.bindingPosition === 'top' ? height - spineW : 0,
          width,
          height: spineW,
          color: covRgb,
          opacity: b.coverStyle === 'stitched' ? 0.16 : 0.72,
        });
      } else {
        page.drawRectangle({
          x: sx,
          y: 0,
          width: spineW,
          height,
          color: covRgb,
          opacity: b.coverStyle === 'stitched' ? 0.14 : 0.72,
        });
      }
      if (b.coverStyle === 'ring-binder') {
        const ringCount = 3;
        for (let i = 0; i < ringCount; i++) {
          const ry = height * (0.2 + i * 0.3);
          const rx = b.bindingPosition === 'right' ? width - 16 : 16;
          page.drawCircle({
            x: rx,
            y: ry,
            size: 6,
            borderWidth: 1.8,
            borderColor: rgb(0.75, 0.78, 0.84),
            color: rgb(0.96, 0.97, 0.99),
          });
        }
      }
    }

    if (b.spiralType !== 'none') {
      const pal = resolveSpiralPalette(b.spiralMaterial, b.spiralCustomColor);
      const wireRgb = toPdfRgb(pal.mid.startsWith('#') ? pal.mid : '#64748B');
      const count = Math.max(6, Math.min(28, b.coilCount));
      const frac = Math.max(0.5, Math.min(1, b.spiralLengthPct / 100));
      const thick = Math.max(0.9, b.coilThickness * 0.65);

      if (b.bindingPosition === 'left' || b.bindingPosition === 'right') {
        const pad = height * ((1 - frac) / 2);
        const usable = height - pad * 2;
        const step = count > 1 ? usable / (count - 1) : 0;
        const isRight = b.bindingPosition === 'right';
        for (let i = 0; i < count; i++) {
          const y = pad + i * step;
          const holeX = isRight ? width - 12 : 12;
          page.drawCircle({
            x: holeX,
            y,
            size: 2.8,
            color: rgb(0.15, 0.2, 0.28),
            opacity: 0.45,
          });
          page.drawLine({
            start: {x: isRight ? width : 0, y},
            end: {x: holeX, y},
            thickness: thick,
            color: wireRgb,
            opacity: 0.82,
          });
          if (b.spiralType === 'double-loop') {
            page.drawLine({
              start: {x: isRight ? width : 0, y: y + 2.8},
              end: {x: holeX, y: y + 2.8},
              thickness: Math.max(0.8, thick * 0.7),
              color: wireRgb,
              opacity: 0.7,
            });
          }
        }
      } else {
        const pad = width * ((1 - frac) / 2);
        const usable = width - pad * 2;
        const step = count > 1 ? usable / (count - 1) : 0;
        const isTop = b.bindingPosition === 'top';
        for (let i = 0; i < count; i++) {
          const x = pad + i * step;
          const holeY = isTop ? height - 12 : 12;
          page.drawCircle({
            x,
            y: holeY,
            size: 2.8,
            color: rgb(0.15, 0.2, 0.28),
            opacity: 0.45,
          });
          page.drawLine({
            start: {x, y: isTop ? height : 0},
            end: {x, y: holeY},
            thickness: thick,
            color: wireRgb,
            opacity: 0.82,
          });
        }
      }
    }
  } else if (theme.spineStyle === 'stitched') {
    page.drawRectangle({
      x: 0,
      y: 0,
      width: 14,
      height,
      color: rgb(0, 0, 0),
      opacity: isHexDark(theme.paperColor) ? 0.3 : 0.08,
    });
  } else if (theme.spineStyle === 'spiral') {
    for (let y = height - 28; y >= 24; y -= 22) {
      page.drawCircle({
        x: 11,
        y,
        size: 3.2,
        color: rgb(0.28, 0.33, 0.41),
        opacity: 0.45,
      });
      page.drawLine({
        start: {x: 0, y},
        end: {x: 10, y},
        thickness: 1.8,
        color: rgb(0.45, 0.5, 0.58),
        opacity: 0.7,
      });
    }
  }

  // 3. Unruled Header Band + Double Margin Rule
  const headerRuleY = topStartY + 12;
  if (!theme.hidePageHeader && headerLabel.trim()) {
    page.drawText(sanitizeWinAnsi(headerLabel), {
      x: Math.max(marginX, 36),
      y: headerRuleY + 11,
      size: 8.5,
      font: fontRegular,
      color: inkRgb,
      opacity: 0.62,
    });
  }
  page.drawLine({
    start: {x: 16, y: headerRuleY},
    end: {x: width - 16, y: headerRuleY},
    thickness: 0.85,
    color: marginRgb,
    opacity: 0.42,
  });
  page.drawLine({
    start: {x: 16, y: headerRuleY - 2.6},
    end: {x: width - 16, y: headerRuleY - 2.6},
    thickness: 0.6,
    color: marginRgb,
    opacity: 0.28,
  });

  // 4. Baseline-locked paper pattern strictly BELOW the unruled header
  const lineOpacity = studio ? Math.max(0.08, Math.min(0.9, studio.layout.lineOpacity)) : 0.28;
  const lineThick = studio ? Math.max(0.45, studio.layout.lineThickness * 0.55) : 0.55;

  if (studio?.layout.preset === 'music') {
    for (let y = topStartY - 18; y >= bottomStopY + 26; y -= 62) {
      for (let s = 0; s < 5; s++) {
        page.drawLine({
          start: {x: 24, y: y - s * 6},
          end: {x: width - 24, y: y - s * 6},
          thickness: 0.5,
          color: lineRgb,
          opacity: lineOpacity * 0.9,
        });
      }
    }
  } else if (
    theme.paperStyle === 'ruled' ||
    theme.paperStyle === 'cornell' ||
    theme.paperStyle === 'twocolumn'
  ) {
    for (let y = topStartY - unitPt * 0.75; y >= bottomStopY; y -= unitPt) {
      page.drawLine({
        start: {x: 16, y},
        end: {x: width - 16, y},
        thickness: lineThick,
        color: lineRgb,
        opacity: lineOpacity,
      });
    }
  } else if (theme.paperStyle === 'grid') {
    const gx = studio ? Math.max(10, studio.layout.gridSizeX * 0.75) : unitPt;
    const gy = studio ? Math.max(10, studio.layout.gridSizeY * 0.75) : unitPt;
    for (let y = topStartY - gy * 0.75; y >= bottomStopY; y -= gy) {
      page.drawLine({
        start: {x: 16, y},
        end: {x: width - 16, y},
        thickness: lineThick,
        color: lineRgb,
        opacity: lineOpacity * 0.85,
      });
    }
    for (let x = 20; x <= width - 16; x += gx) {
      page.drawLine({
        start: {x, y: bottomStopY},
        end: {x, y: headerRuleY - 4},
        thickness: Math.max(0.35, lineThick * 0.8),
        color: lineRgb,
        opacity: lineOpacity * 0.65,
      });
    }
  } else if (theme.paperStyle === 'dotted') {
    const ds = studio ? Math.max(10, studio.layout.dotSpacing * 0.75) : unitPt;
    const dr = studio ? Math.max(0.6, studio.layout.dotSize * 0.45) : 0.85;
    for (let y = topStartY - ds * 0.75; y >= bottomStopY; y -= ds) {
      for (let x = 22; x <= width - 18; x += ds) {
        page.drawCircle({
          x,
          y,
          size: dr,
          color: lineRgb,
          opacity: Math.min(0.85, lineOpacity * 1.15),
        });
      }
    }
  }

  // 5. Vertical Margin Line (or Cornell / Two-Column divider)
  if (theme.showMarginLine && theme.paperStyle !== 'twocolumn') {
    const lineX =
      theme.paperStyle === 'cornell'
        ? Math.round(width * 0.28)
        : studio
          ? Math.max(24, Math.round((width * studio.layout.marginLinePositionPct) / 100))
          : Math.max(28, marginX - 10);
    page.drawLine({
      start: {x: lineX, y: bottomStopY},
      end: {x: lineX, y: height},
      thickness: 0.85,
      color: marginRgb,
      opacity: 0.44,
    });
    if (theme.paperStyle !== 'cornell') {
      page.drawLine({
        start: {x: lineX + 2.8, y: bottomStopY},
        end: {x: lineX + 2.8, y: height},
        thickness: 0.55,
        color: marginRgb,
        opacity: 0.28,
      });
    }
  }

  if (theme.paperStyle === 'twocolumn') {
    page.drawLine({
      start: {x: width / 2, y: bottomStopY},
      end: {x: width / 2, y: headerRuleY - 6},
      thickness: 0.65,
      color: lineRgb,
      opacity: 0.35,
    });
  }

  // 6. Optional Studio full-page border, corner accents & bookmark ribbon
  if (exportStudio) {
    const br = studio.border;
    if (br.style !== 'none') {
      const inset = Math.max(6, Math.min(36, br.spacing));
      const bCol = toPdfRgb(br.color || '#64748B');
      const bThick = Math.max(0.6, br.thickness * 0.7);
      page.drawRectangle({
        x: inset,
        y: inset,
        width: width - inset * 2,
        height: height - inset * 2,
        borderColor: bCol,
        borderWidth: bThick,
        borderOpacity: br.opacity,
        borderDashArray:
          br.style === 'dotted' ? [2, 3] : br.style === 'wavy' || br.style === 'floral' ? [5, 3] : undefined,
      });
      if (br.style === 'double' || br.style === 'vintage') {
        page.drawRectangle({
          x: inset + 3.5,
          y: inset + 3.5,
          width: width - (inset + 3.5) * 2,
          height: height - (inset + 3.5) * 2,
          borderColor: bCol,
          borderWidth: Math.max(0.5, bThick * 0.7),
          borderOpacity: br.opacity * 0.85,
        });
      }
    }

    const rb = studio.ribbon;
    if (rb.enabled) {
      const rw = rb.style === 'title' ? 54 : 18;
      const rh = Math.max(30, Math.min(140, rb.lengthPx * 0.72));
      const rx = Math.max(8, Math.min(width - rw - 8, (width * rb.positionPct) / 100 - rw / 2));
      page.drawRectangle({
        x: rx,
        y: height - rh,
        width: rw,
        height: rh,
        color: toPdfRgb(rb.color || '#B91C1C'),
        opacity: 0.9,
      });
      if (rb.label.trim()) {
        page.drawText(sanitizeWinAnsi(rb.label.slice(0, 10)), {
          x: rx + 3,
          y: height - rh + 8,
          size: 7,
          font: fontRegular,
          color: rgb(1, 1, 1),
        });
      }
    }
  }
}

/**
 * Exports the customised Notebook Reading View (paper theme, ruled/grid/dotted/Cornell/two-column
 * lines, headings with original colour & bold, body text on exact ruled lines, sized/aligned figures,
 * margin notes, movable sticky notes, and pen ink strokes) as a 100% offline PDF.
 */
export async function exportNotebookViewToPdf(opts: {
  docName: string;
  pages: ReflowPageData[];
  theme: NotebookCustomTheme;
  docState: NotebookDocState;
  stylusStrokes?: StylusStroke[];
  includeAttribution?: boolean;
}): Promise<Uint8Array> {
  const {
    docName,
    pages,
    theme,
    docState,
    stylusStrokes = [],
    includeAttribution = false,
  } = opts;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${docName.replace(/\.pdf$/i, '')} — Notebook View`);
  pdfDoc.setCreator('FolioForge Offline Studio');

  const isSerif = theme.fontFamily === 'serif';
  const isMono = theme.fontFamily === 'mono';
  const fontRegular = await pdfDoc.embedFont(
    isSerif
      ? StandardFonts.TimesRoman
      : isMono
        ? StandardFonts.Courier
        : StandardFonts.Helvetica
  );
  const fontBold = await pdfDoc.embedFont(
    isSerif
      ? StandardFonts.TimesRomanBold
      : isMono
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold
  );
  const fontItalic = await pdfDoc.embedFont(
    isSerif
      ? StandardFonts.TimesRomanItalic
      : isMono
        ? StandardFonts.CourierOblique
        : StandardFonts.HelveticaOblique
  );
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const allSampleText = pages
    .flatMap((p) =>
      p.blocks.map((b) =>
        b.kind === 'heading' || b.kind === 'paragraph'
          ? b.text
          : b.kind === 'list'
            ? b.items.map((it) => it.text).join(' ')
            : ''
      )
    )
    .join(' ');
  const bodyFontSet = await embedPdfFontSet(pdfDoc, theme.fontFamily, {
    sampleText: allSampleText,
  });
  const bodyBoldFontSet = await embedPdfFontSet(pdfDoc, theme.fontFamily, {
    bold: true,
    sampleText: allSampleText,
  });

  const [pageW, pageH] = PageSizes.A4; // 595.28 x 841.89 pt
  const unitPt = Math.max(14, Math.min(24, Math.round(theme.lineHeight * 0.75)));
  const bodySize = Math.max(8.5, Math.min(15.5, unitPt * theme.fontSizeRatio));
  const h1Size = Math.min(unitPt * 0.94, bodySize * 1.42);
  const h2Size = Math.min(unitPt * 0.84, bodySize * 1.24);
  const h3Size = Math.min(unitPt * 0.74, bodySize * 1.1);

  const marginLeftPt =
    theme.paperStyle === 'cornell'
      ? Math.round(pageW * 0.31)
      : theme.showMarginLine
        ? Math.max(46, Math.round(theme.marginLineUnits * unitPt) + 18)
        : Math.max(32, Math.round(theme.sideMarginUnits * unitPt));
  const marginRightPt = Math.max(28, Math.round(theme.sideMarginUnits * unitPt));
  const contentWidth = Math.max(180, pageW - marginLeftPt - marginRightPt);
  const topStartY = pageH - 54;
  const bottomStopY = 44;
  const effectiveInkHex = resolveEffectiveInkColor(theme);
  const inkRgb = toPdfRgb(effectiveInkHex);
  const [inkR, inkG, inkB] = hexToRgbTuple(effectiveInkHex);
  const inkTuple: [number, number, number] = [inkR / 255, inkG / 255, inkB / 255];
  const darkPaper = isHexDark(theme.paperColor);

  const wrapMixedLines = (
    rawText: string,
    fontSet: EmbeddedPdfFontSet,
    fontSizePt: number,
    maxW: number
  ): string[] => {
    const out: string[] = [];
    for (const para of rawText.split('\n')) {
      const clean = para.replace(/\r/g, '').trim();
      if (!clean) {
        out.push('');
        continue;
      }
      const words = clean.split(/\s+/);
      let cur = '';
      for (const w of words) {
        const trial = cur ? `${cur} ${w}` : w;
        if (measureMixedScriptWidth(fontSet, trial, fontSizePt) <= maxW || !cur) {
          cur = trial;
        } else {
          out.push(cur);
          cur = w;
        }
      }
      if (cur) out.push(cur);
    }
    return out;
  };

  const collapsedSet = new Set(docState.collapsedHeadings);
  const sourcePages = pages.length > 0 ? pages : [];

  if (sourcePages.length === 0) {
    const emptyPage = pdfDoc.addPage([pageW, pageH]);
    paintNotebookSheetChrome(
      emptyPage,
      theme,
      unitPt,
      `${docName} · Notebook View`,
      fontRegular,
      marginLeftPt,
      topStartY,
      bottomStopY
    );
    const rawEmpty = await pdfDoc.save();
    return includeAttribution
      ? stampOptionalAttributionFooter(rawEmpty)
      : rawEmpty;
  }

  for (const reflowPage of sourcePages) {
    let sheetIndex = 1;
    let pdfPage = pdfDoc.addPage([pageW, pageH]);
    const headerTitle = (sheetNum: number) =>
      `Notebook page ${reflowPage.pageNumber} of ${sourcePages.length} · PDF page ${reflowPage.pageNumber}${sheetNum > 1 ? ` (cont. ${sheetNum})` : ''} · ${docName}`;

    paintNotebookSheetChrome(
      pdfPage,
      theme,
      unitPt,
      headerTitle(sheetIndex),
      fontRegular,
      marginLeftPt,
      topStartY,
      bottomStopY
    );

    let cursorLine = 0; // 0-indexed line from topStartY
    const alignNudgePt =
      getThemeLineAlignment(theme, 'notebook') * (unitPt / 24);
    const baselineOffsetInLinePt =
      unitPt * NOTEBOOK_RULE_RATIO - unitPt * 0.055 + alignNudgePt;
    const lineBaselineY = (lineIdx: number) =>
      topStartY - lineIdx * unitPt - baselineOffsetInLinePt;
    const maxLinesPerSheet = Math.max(
      8,
      Math.floor((topStartY - bottomStopY) / unitPt)
    );

    const ensureLines = (needed: number) => {
      if (cursorLine + needed > maxLinesPerSheet) {
        sheetIndex++;
        pdfPage = pdfDoc.addPage([pageW, pageH]);
        paintNotebookSheetChrome(
          pdfPage,
          theme,
          unitPt,
          headerTitle(sheetIndex),
          fontRegular,
          marginLeftPt,
          topStartY,
          bottomStopY
        );
        cursorLine = 0;
      }
    };

    const drawNotebookTablesList = (
      tables: import('../types/document').StructuredTableData[] | undefined
    ) => {
      if (!tables || tables.length === 0) return;
      for (const tbl of tables) {
        if (!tbl.rows || tbl.rows.length === 0) continue;
        const estLines = Math.max(
          3,
          Math.min(maxLinesPerSheet - 1, tbl.rows.length * 2 + 1)
        );
        ensureLines(estLines);
        const topY = topStartY - cursorLine * unitPt;
        const res = drawVectorTableOnPdfPage({
          page: pdfPage,
          table: tbl,
          x: marginLeftPt,
          topY,
          width: contentWidth,
          fontRegular,
          fontBold,
          fontSize: Math.max(8, Math.min(11, bodySize * 0.92)),
          textColorHex: theme.inkColor,
          borderColorHex: tbl.borderColor || theme.lineColor,
          headerBgHex:
            tbl.headerBgColor || (darkPaper ? '#243044' : '#EEF2F8'),
          bodyBgHex: theme.paperColor,
          minBottomY: bottomStopY,
        });
        const usedLines = Math.max(2, Math.ceil((res.renderedHeightPt + 6) / unitPt));
        cursorLine += usedLines + 1;
      }
    };

    // Track collapsed heading sections
    let collapsedLevel: number | null = null;

    for (let bIdx = 0; bIdx < reflowPage.blocks.length; bIdx++) {
      const block = reflowPage.blocks[bIdx];

      if (block.kind === 'heading') {
        if (collapsedLevel !== null && block.level <= collapsedLevel) {
          collapsedLevel = null;
        }
        if (collapsedLevel !== null) continue;

        const prevBlock = bIdx > 0 ? reflowPage.blocks[bIdx - 1] : null;
        const nextBlock =
          bIdx < reflowPage.blocks.length - 1 ? reflowPage.blocks[bIdx + 1] : null;

        if (cursorLine > 0 && prevBlock?.kind !== 'heading') {
          cursorLine += 1; // At most 1 blank line above
        }

        const size =
          block.level === 1 ? h1Size : block.level === 2 ? h2Size : h3Size;
        const hFontSet = block.isBold ? bodyBoldFontSet : bodyFontSet;
        const displayColor = resolveHeadingDisplayColor(block.colorHex, darkPaper);
        const headingTuple: [number, number, number] = displayColor
          ? (() => {
              const [r, g, b] = hexToRgbTuple(displayColor);
              return [r / 255, g / 255, b / 255];
            })()
          : inkTuple;

        const editedHeading = formatTextWithReadableMath(
          docState.notebookTextEdits?.[`${reflowPage.pageNumber}::${block.id}`] ??
            block.text
        );
        const wrapped = wrapMixedLines(editedHeading, hFontSet, size, contentWidth);
        ensureLines(Math.max(1, wrapped.length));
        for (let li = 0; li < wrapped.length; li++) {
          const ln = wrapped[li];
          if (ln) {
            drawMixedScriptTextLine(pdfPage, hFontSet, ln, {
              x: marginLeftPt,
              y: lineBaselineY(cursorLine),
              size,
              colorRgb: headingTuple,
              seedKey: `nb::${block.id}`,
              lineIndex: li,
              baselineWobble: theme.baselineWobble,
              inkTexture: theme.inkTexture,
              pencilGrain: theme.pencilGrain,
            });
          }
          cursorLine += 1;
        }

        if (block.level === 1 && nextBlock?.kind !== 'heading') {
          cursorLine += 1; // At most 1 blank line below H1
        }

        if (collapsedSet.has(block.id)) {
          collapsedLevel = block.level;
        }
        continue;
      }

      if (collapsedLevel !== null) continue;

      if (block.kind === 'paragraph') {
        const isMostlyBold =
          block.runs &&
          block.runs.length > 0 &&
          block.runs.filter((r) => r.bold).reduce((s, r) => s + r.text.length, 0) >
            block.text.length * 0.6;
        const pFontSet = isMostlyBold ? bodyBoldFontSet : bodyFontSet;
        const editedPara = formatTextWithReadableMath(
          docState.notebookTextEdits?.[`${reflowPage.pageNumber}::${block.id}`] ??
            block.text
        );
        const wrapped = wrapMixedLines(editedPara, pFontSet, bodySize, contentWidth);
        ensureLines(Math.max(1, wrapped.length));

        const startLine = cursorLine;
        for (let li = 0; li < wrapped.length; li++) {
          const ln = wrapped[li];
          ensureLines(1);
          if (ln) {
            drawMixedScriptTextLine(pdfPage, pFontSet, ln, {
              x: marginLeftPt,
              y: lineBaselineY(cursorLine),
              size: bodySize,
              colorRgb: inkTuple,
              seedKey: `nb::${block.id}`,
              lineIndex: li,
              baselineWobble: theme.baselineWobble,
              inkTexture: theme.inkTexture,
              pencilGrain: theme.pencilGrain,
            });
          }
          cursorLine += 1;
        }

        // Optional margin note beside paragraph
        const marginNote = docState.marginNotes[block.id]?.trim();
        if (marginNote && marginLeftPt >= 64) {
          const noteMaxW = Math.max(36, marginLeftPt - 28);
          const [mR, mG, mB] = hexToRgbTuple(theme.marginColor);
          const marginTuple: [number, number, number] = [mR / 255, mG / 255, mB / 255];
          const noteLines = wrapMixedLines(
            marginNote,
            bodyFontSet,
            Math.max(7.5, bodySize * 0.8),
            noteMaxW
          ).slice(0, Math.max(2, wrapped.length));
          noteLines.forEach((nl, nIdx) => {
            if (startLine + nIdx < maxLinesPerSheet) {
              drawMixedScriptTextLine(pdfPage, bodyFontSet, nl, {
                x: 18,
                y: lineBaselineY(startLine + nIdx),
                size: Math.max(7.5, bodySize * 0.8),
                colorRgb: marginTuple,
              });
            }
          });
        }

        cursorLine += 1;
        drawNotebookTablesList(
          docState.notebookTables?.[`${reflowPage.pageNumber}::${block.id}`]
        );
      } else if (block.kind === 'list') {
        for (const item of block.items) {
          const wrapped = wrapMixedLines(
            formatTextWithReadableMath(item.text),
            bodyFontSet,
            bodySize,
            Math.max(120, contentWidth - 18)
          );
          ensureLines(Math.max(1, wrapped.length));
          wrapped.forEach((ln, idx) => {
            if (idx === 0) {
              pdfPage.drawText(sanitizeWinAnsi(item.marker), {
                x: marginLeftPt,
                y: lineBaselineY(cursorLine),
                size: bodySize,
                font: fontBold,
                color: toPdfRgb(theme.marginColor),
              });
            }
            drawMixedScriptTextLine(pdfPage, bodyFontSet, ln, {
              x: marginLeftPt + 16,
              y: lineBaselineY(cursorLine),
              size: bodySize,
              colorRgb: inkTuple,
              seedKey: `nb::${item.id}`,
              lineIndex: idx,
              baselineWobble: theme.baselineWobble,
              inkTexture: theme.inkTexture,
              pencilGrain: theme.pencilGrain,
            });
            cursorLine += 1;
          });
        }
        cursorLine += 1;
      } else if (block.kind === 'figure') {
        const layout = docState.imageLayouts[block.id] ?? {
          size: 'medium',
          align: 'center',
        };
        const widthFactor =
          layout.size === 'small' ? 0.42 : layout.size === 'full' ? 1.0 : 0.72;
        const maxDrawW = contentWidth * widthFactor;
        const aspect =
          block.naturalWidth > 0 && block.naturalHeight > 0
            ? block.naturalHeight / block.naturalWidth
            : 0.6;
        const drawW = Math.min(maxDrawW, Math.max(80, block.naturalWidth * 0.55));
        const drawH = Math.min(240, Math.max(unitPt * 2, drawW * aspect));
        const lineSpan = Math.max(2, Math.ceil((drawH + 8) / unitPt));
        ensureLines(lineSpan + (block.caption ? 1 : 0));

        const xOffset =
          layout.align === 'left'
            ? marginLeftPt
            : layout.align === 'right'
              ? marginLeftPt + Math.max(0, contentWidth - drawW)
              : marginLeftPt + Math.max(0, (contentWidth - drawW) / 2);
        const slotTopY = topStartY - cursorLine * unitPt;
        const imgY = slotTopY - lineSpan * unitPt + (lineSpan * unitPt - drawH) / 2;

        const pngBytes = block.dataUrl ? decodePngDataUrl(block.dataUrl) : null;
        if (pngBytes) {
          try {
            const embedded = await pdfDoc.embedPng(pngBytes);
            pdfPage.drawImage(embedded, {
              x: xOffset,
              y: imgY,
              width: drawW,
              height: drawH,
            });
          } catch {
            pdfPage.drawRectangle({
              x: xOffset,
              y: imgY,
              width: drawW,
              height: drawH,
              borderColor: toPdfRgb(theme.lineColor),
              borderWidth: 0.8,
            });
          }
        } else {
          pdfPage.drawRectangle({
            x: xOffset,
            y: imgY,
            width: drawW,
            height: drawH,
            borderColor: toPdfRgb(theme.lineColor),
            borderWidth: 0.8,
          });
        }
        cursorLine += lineSpan;

        if (block.caption) {
          const capLines = wrapTextToWidth(
            block.caption,
            fontItalic,
            Math.max(8, bodySize * 0.84),
            contentWidth
          );
          for (const cl of capLines) {
            ensureLines(1);
            pdfPage.drawText(cl, {
              x: xOffset,
              y: lineBaselineY(cursorLine),
              size: Math.max(8, bodySize * 0.84),
              font: fontItalic,
              color: inkRgb,
              opacity: 0.78,
            });
            cursorLine += 1;
          }
        }
        cursorLine += 1;
      } else if (block.kind === 'table') {
        const editKey = `${reflowPage.pageNumber}::${block.id}`;
        const tbl = docState.notebookRebuiltTableEdits?.[editKey] ?? block.table;
        const defaultMode: 'table' | 'image' =
          block.confidence < 0.72 && block.fallbackImageDataUrl ? 'image' : 'table';
        const activeMode = docState.notebookTableOverrides?.[editKey] ?? defaultMode;

        if (activeMode === 'image' && block.fallbackImageDataUrl) {
          const pngBytes = decodePngDataUrl(block.fallbackImageDataUrl);
          const natW = block.fallbackNaturalWidth || 480;
          const natH = block.fallbackNaturalHeight || 180;
          const drawW = Math.min(contentWidth, Math.max(120, natW * 0.55));
          const drawH = Math.min(260, Math.max(unitPt * 2, drawW * (natH / Math.max(1, natW))));
          const lineSpan = Math.max(2, Math.ceil((drawH + 8) / unitPt));
          ensureLines(lineSpan);
          const slotTopY = topStartY - cursorLine * unitPt;
          const imgY = slotTopY - lineSpan * unitPt + (lineSpan * unitPt - drawH) / 2;
          const xOffset = marginLeftPt + Math.max(0, (contentWidth - drawW) / 2);
          if (pngBytes) {
            try {
              const embedded = await pdfDoc.embedPng(pngBytes);
              pdfPage.drawImage(embedded, {
                x: xOffset,
                y: imgY,
                width: drawW,
                height: drawH,
              });
            } catch {
              // skip invalid PNG
            }
          }
          cursorLine += lineSpan + 1;
        } else if (tbl.rows && tbl.rows.length > 0) {
          const estLines = Math.max(
            3,
            Math.min(maxLinesPerSheet - 1, tbl.rows.length * 2 + 1)
          );
          ensureLines(estLines);
          const topY = topStartY - cursorLine * unitPt;
          const res = drawVectorTableOnPdfPage({
            page: pdfPage,
            table: tbl,
            x: marginLeftPt,
            topY,
            width: contentWidth,
            fontRegular,
            fontBold,
            fontSize: Math.max(8, Math.min(11, bodySize * 0.92)),
            textColorHex: theme.inkColor,
            borderColorHex: tbl.borderColor || theme.lineColor,
            headerBgHex:
              tbl.headerBgColor || (darkPaper ? '#243044' : '#EEF2F8'),
            bodyBgHex: theme.paperColor,
            minBottomY: bottomStopY,
          });
          const usedLines = Math.max(2, Math.ceil((res.renderedHeightPt + 6) / unitPt));
          cursorLine += usedLines + 1;
        }
      }
    }

    // Draw page-level pasted/inserted tables in normal flow at bottom of page
    drawNotebookTablesList(docState.notebookPageTables?.[reflowPage.pageNumber]);

    // Draw page-level inserted charts in normal flow
    const pageCharts = docState.notebookPageCharts?.[reflowPage.pageNumber];
    if (pageCharts && pageCharts.length > 0) {
      for (const ch of pageCharts) {
        const chartH = 180;
        const lineSpan = Math.max(4, Math.ceil((chartH + 10) / unitPt));
        ensureLines(lineSpan);
        const topY = topStartY - cursorLine * unitPt;
        drawVectorChartOnPdfPage(
          pdfPage,
          ch,
          {x: marginLeftPt, topY, width: contentWidth, height: chartH},
          fontRegular,
          fontBold
        );
        cursorLine += lineSpan + 1;
      }
    }

    // Run 5A: Draw page-level inserted vector diagrams in normal flow
    const pageDiagrams = docState.notebookPageDiagrams?.[reflowPage.pageNumber];
    if (pageDiagrams && pageDiagrams.length > 0) {
      for (const dg of pageDiagrams) {
        const diagH = 195;
        const lineSpan = Math.max(4, Math.ceil((diagH + 10) / unitPt));
        ensureLines(lineSpan);
        const topY = topStartY - cursorLine * unitPt;
        drawVectorDiagramOnPdfPage(
          pdfPage,
          dg,
          {x: marginLeftPt, topY, width: contentWidth, height: diagH},
          fontRegular,
          fontBold
        );
        cursorLine += lineSpan + 1;
      }
    }

    // Draw page-level inserted user images in normal flow
    const pageImages = docState.notebookPageImages?.[reflowPage.pageNumber];
    if (pageImages && pageImages.length > 0) {
      for (const item of pageImages) {
        const drawW = Math.min(contentWidth * 0.78, 340);
        const drawH = 180;
        const lineSpan = Math.max(4, Math.ceil((drawH + 16) / unitPt));
        ensureLines(lineSpan);
        const topY = topStartY - cursorLine * unitPt;
        const pngBytes = decodePngDataUrl(item.dataUrl);
        if (pngBytes) {
          try {
            const embedded = await pdfDoc.embedPng(pngBytes);
            pdfPage.drawImage(embedded, {
              x: marginLeftPt + (contentWidth - drawW) / 2,
              y: topY - drawH,
              width: drawW,
              height: drawH,
            });
          } catch {
            // Skip invalid image
          }
        }
        if (item.format?.caption?.trim()) {
          pdfPage.drawText(sanitizeWinAnsi(item.format.caption.trim()), {
            x: marginLeftPt + 8,
            y: topY - drawH - 12,
            size: 8.5,
            font: fontItalic,
            color: inkRgb,
          });
        }
        cursorLine += lineSpan + 1;
      }
    }

    // Run 4: Draw page-level structured slash-command blocks (vector Callouts, monospace Code, etc.)
    const pageNoteBlocks = docState.notebookPageBlocks?.[reflowPage.pageNumber];
    if (pageNoteBlocks && pageNoteBlocks.length > 0) {
      const startBlockY = topStartY - cursorLine * unitPt;
      const res = await drawNoteBlocksOnPdf(
        {
          doc: pdfDoc,
          page: pdfPage,
          cursorY: startBlockY,
          marginX: marginLeftPt,
          contentW: contentWidth,
          bottomStopY,
          topStartY,
          fontRegular,
          fontBold,
          fontMono,
          newPage: () => {
            sheetIndex += 1;
            const nextP = pdfDoc.addPage([pageW, pageH]);
            paintNotebookSheetChrome(
              nextP,
              theme,
              unitPt,
              headerTitle(sheetIndex),
              fontRegular,
              marginLeftPt,
              topStartY,
              bottomStopY
            );
            pdfPage = nextP;
            cursorLine = 0;
            return nextP;
          },
        },
        pageNoteBlocks
      );
      pdfPage = res.page;
      cursorLine = Math.max(0, Math.ceil((topStartY - res.cursorY) / unitPt));
    }

    // Draw Cornell Cue column & Summary strip if present on this page
    const firstSheet = pdfDoc.getPages()[pdfDoc.getPageCount() - sheetIndex];
    if (theme.paperStyle === 'cornell') {
      const cueText = (
        docState.cornellCues[String(reflowPage.pageNumber)] ??
        (docState.cornellCues as Record<number, string>)[reflowPage.pageNumber] ??
        ''
      ).trim();
      if (cueText) {
        const cueMaxW = Math.max(80, Math.round(pageW * 0.28) - 28);
        const cueLines = wrapMixedLines(
          cueText,
          bodyFontSet,
          Math.max(8, bodySize * 0.88),
          cueMaxW
        );
        firstSheet.drawText('CUES', {
          x: 20,
          y: lineBaselineY(0),
          size: 7.5,
          font: fontBold,
          color: toPdfRgb(theme.marginColor),
        });
        cueLines.slice(0, Math.max(1, maxLinesPerSheet - 4)).forEach((cl, idx) => {
          if (cl) {
            drawMixedScriptTextLine(firstSheet, bodyFontSet, cl, {
              x: 20,
              y: lineBaselineY(idx + 1),
              size: Math.max(8, bodySize * 0.88),
              colorRgb: inkTuple,
              seedKey: `nb::cornell-cue::${reflowPage.pageNumber}`,
              lineIndex: idx,
              baselineWobble: theme.baselineWobble,
              inkTexture: theme.inkTexture,
              pencilGrain: theme.pencilGrain,
            });
          }
        });
      }

      const summaryText = (docState.cornellSummaries[reflowPage.pageNumber] ?? '').trim();
      if (summaryText) {
        const sumRuleY = bottomStopY + unitPt * 3.2;
        pdfPage.drawLine({
          start: {x: 16, y: sumRuleY},
          end: {x: pageW - 16, y: sumRuleY},
          thickness: 0.9,
          color: toPdfRgb(theme.marginColor),
          opacity: 0.5,
        });
        pdfPage.drawText('SUMMARY', {
          x: 20,
          y: sumRuleY - unitPt * 0.72,
          size: 7.5,
          font: fontBold,
          color: toPdfRgb(theme.marginColor),
        });
        const sumLines = wrapMixedLines(
          summaryText,
          bodyFontSet,
          Math.max(8, bodySize * 0.88),
          pageW - 44
        ).slice(0, 2);
        sumLines.forEach((sl, idx) => {
          if (sl) {
            drawMixedScriptTextLine(pdfPage, bodyFontSet, sl, {
              x: 20,
              y: sumRuleY - unitPt * (1.72 + idx),
              size: Math.max(8, bodySize * 0.88),
              colorRgb: inkTuple,
              seedKey: `nb::cornell-sum::${reflowPage.pageNumber}`,
              lineIndex: idx,
              baselineWobble: theme.baselineWobble,
              inkTexture: theme.inkTexture,
              pencilGrain: theme.pencilGrain,
            });
          }
        });
      }
    }

    // Draw page sticky notes (on first sheet of this PDF page)
    const pageStickies = docState.stickyNotes.filter(
      (s) => s.pageNumber === reflowPage.pageNumber
    );
    for (const sticky of pageStickies) {
      const stickySizePx = Math.max(
        8,
        Math.min(
          72,
          sticky.stickyFontSizePx ??
            (sticky.stickyFontSize === 'sm' ? 11 : sticky.stickyFontSize === 'lg' ? 17 : 13)
        )
      );
      const stickySizePt = Number((stickySizePx * 0.72).toFixed(2));
      const stickyLh = Math.max(1.1, Math.min(2.0, sticky.stickyLineHeight ?? 1.38));
      const lineStepPt = stickySizePt * stickyLh;
      const stickyFontSet = await embedPdfFontSet(
        pdfDoc,
        sticky.stickyFontFamily ?? theme.fontFamily,
        {bold: Boolean(sticky.stickyBold), sampleText: sticky.text}
      );
      const sw = sticky.w && sticky.w > 0.08 ? Math.max(115, Math.round(sticky.w * pageW)) : 148;
      const stickyLines = wrapMixedLines(
        sticky.text || 'Sticky note',
        stickyFontSet,
        stickySizePt,
        sw - 14
      );
      const minSh = Math.max(70, 22 + stickyLines.length * lineStepPt);
      const sh = Math.max(
        sticky.h && sticky.h > 0.06 ? Math.round(sticky.h * pageH) : 78,
        Math.min(pageH * 0.65, minSh)
      );
      const sx = Math.max(18, Math.min(pageW - sw - 18, sticky.x * pageW));
      const sy = Math.max(
        bottomStopY,
        Math.min(pageH - sh - 46, pageH - sticky.y * pageH - sh)
      );
      firstSheet.drawRectangle({
        x: sx,
        y: sy,
        width: sw,
        height: sh,
        color: toPdfRgb(sticky.color || '#fef08a'),
        borderColor: rgb(0.45, 0.35, 0.1),
        borderWidth: 0.7,
        opacity: 0.95,
      });
      const [sR, sG, sB] = hexToRgbTuple(sticky.textColor || '#261f14');
      const stickyInkTuple: [number, number, number] = [sR / 255, sG / 255, sB / 255];
      const align = sticky.stickyTextAlign ?? 'left';
      const innerW = sw - 14;
      let curSY = sy + sh - 10 - stickySizePt;
      for (const sl of stickyLines) {
        if (curSY < sy + 4) break;
        const lw = measureMixedScriptWidth(stickyFontSet, sl, stickySizePt);
        const xOff =
          align === 'center'
            ? Math.max(0, (innerW - lw) / 2)
            : align === 'right'
              ? Math.max(0, innerW - lw)
              : 0;
        drawMixedScriptTextLine(firstSheet, stickyFontSet, sl, {
          x: sx + 7 + xOff,
          y: curSY,
          size: stickySizePt,
          colorRgb: stickyInkTuple,
        });
        curSY -= lineStepPt;
      }
    }

    // Draw Stylus Doodle strokes for this notebook page (pressure pen, pencil & multiply highlighter)
    const notebookStylusStrokes = stylusStrokes.filter(
      (s) =>
        s.surface === 'notebook' &&
        s.pageNumber === reflowPage.pageNumber &&
        s.points.length > 0
    );
    const renderedStylusIds = new Set<string>();
    for (const s of notebookStylusStrokes) {
      renderedStylusIds.add(s.id);
      // If stroke was anchored to a block, remap relative block coordinates onto a clean page band
      const normalizedStroke: StylusStroke = s.anchor
        ? {
            ...s,
            points: s.points.map((pt) => ({
              x: Math.max(0.04, Math.min(0.96, 0.12 + pt.x * 0.76)),
              y: Math.max(0.08, Math.min(0.92, 0.14 + pt.y * 0.72)),
              p: pt.p,
            })),
          }
        : s;
      addStylusStrokeToPdfPage(pdfDoc, firstSheet, normalizedStroke);
    }

    // Draw legacy freehand pen ink strokes for this page (skip any already rendered above)
    const pageStrokes = docState.inkStrokes.filter(
      (s) =>
        s.pageNumber === reflowPage.pageNumber &&
        s.points.length >= 2 &&
        !renderedStylusIds.has(s.id)
    );
    for (const stroke of pageStrokes) {
      const strokeColor = toPdfRgb(stroke.color || theme.inkColor);
      for (let i = 1; i < stroke.points.length; i++) {
        const a = stroke.points[i - 1];
        const b = stroke.points[i];
        firstSheet.drawLine({
          start: {x: a.x * pageW, y: pageH - a.y * pageH},
          end: {x: b.x * pageW, y: pageH - b.y * pageH},
          thickness: Math.max(0.8, Math.min(5, stroke.width * 0.7)),
          color: strokeColor,
          opacity: 0.9,
        });
      }
    }
  }

  const rawBytes = await pdfDoc.save();
  return includeAttribution
    ? stampOptionalAttributionFooter(rawBytes)
    : rawBytes;
}
