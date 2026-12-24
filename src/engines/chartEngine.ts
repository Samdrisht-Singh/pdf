/**
 * Offline SVG & Vector PDF Chart Engine (Run 3C — ₹0, zero external charting libs).
 *
 * Supports:
 *   - Column (clustered & stacked)
 *   - Line
 *   - Pie & Doughnut
 *   - Horizontal Bar
 *   - Scatter
 *
 * Includes:
 *   - Curated palettes
 *   - "Chart from selected table" converter
 *   - Pure SVG renderer (`renderChartToSvg`) for live interactive UI
 *   - Crisp vector `@cantoo/pdf-lib` renderer (`drawVectorChartOnPdfPage`) for PDF export
 */
import {rgb, type PDFFont, type PDFPage} from '@cantoo/pdf-lib';
import {evaluateTableCell} from './tableFormulaEngine';
import type {
  ChartData,
  ChartPaletteId,
  ChartType,
  StructuredTableData,
} from '../types/document';

export const CHART_PALETTES: Record<
  ChartPaletteId,
  {label: string; colors: string[]}
> = {
  academic: {
    label: 'Academic Ink',
    colors: ['#2563EB', '#D93025', '#16A34A', '#D97706', '#7C3AED', '#0891B2'],
  },
  slate: {
    label: 'Calm Slate',
    colors: ['#334155', '#64748B', '#0F766E', '#4F46E5', '#B45309', '#94A3B8'],
  },
  earth: {
    label: 'Warm Earth',
    colors: ['#B45309', '#15803D', '#C2410C', '#0E7490', '#7E22CE', '#A16207'],
  },
  pastel: {
    label: 'Notebook Pastel',
    colors: ['#60A5FA', '#F472B6', '#4ADE80', '#FBBF24', '#A78BFA', '#2DD4BF'],
  },
  contrast: {
    label: 'High Contrast',
    colors: ['#111827', '#DC2626', '#1D4ED8', '#047857', '#B45309', '#6D28D9'],
  },
};

export function createDefaultChart(type: ChartType = 'column-clustered'): ChartData {
  return {
    id: `chart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    title: 'Study Progress Overview',
    xAxisLabel: 'Subject',
    yAxisLabel: 'Score (%)',
    categories: ['Physics', 'Chemistry', 'Maths', 'Biology'],
    series: [
      {name: 'Term 1', values: [78, 84, 91, 74], xValues: [1, 2, 3, 4]},
      {name: 'Term 2', values: [86, 88, 95, 82], xValues: [1.5, 2.5, 3.5, 4.5]},
    ],
    legendPosition: 'bottom',
    showDataLabels: true,
    palette: 'academic',
  };
}

/** Build a ChartData directly from any StructuredTableData ("Chart from selected table"). */
export function chartFromTable(
  table: StructuredTableData,
  type: ChartType = 'column-clustered'
): ChartData {
  const rowCount = table.rows.length;
  const colCount = table.rows[0]?.length ?? 0;
  if (rowCount === 0 || colCount < 2) {
    return createDefaultChart(type);
  }

  const startRow = table.hasHeaderRow && rowCount > 1 ? 1 : 0;
  const categories: string[] = [];
  for (let r = startRow; r < rowCount; r++) {
    const label = evaluateTableCell(table, r, 0).displayValue.trim();
    categories.push(label || `Row ${r + 1}`);
  }

  const series: ChartData['series'] = [];
  let hasAnyNonZeroNumeric = false;
  for (let c = 1; c < colCount; c++) {
    const seriesName =
      table.hasHeaderRow
        ? evaluateTableCell(table, 0, c).displayValue.trim() || `Series ${c}`
        : `Series ${c}`;
    const values: number[] = [];
    for (let r = startRow; r < rowCount; r++) {
      const ev = evaluateTableCell(table, r, c);
      const n = ev.numericValue ?? 0;
      if (n !== 0) hasAnyNonZeroNumeric = true;
      values.push(n);
    }
    series.push({
      name: seriesName,
      values,
      xValues: values.map((_, idx) => idx + 1),
    });
  }

  // If the table contains text/lists (e.g. "1. list\n2. set\n3. dict") instead of numbers,
  // plot item counts per column so Bar/Pie/Line charts show meaningful comparisons immediately.
  if (!hasAnyNonZeroNumeric) {
    const countItems = (raw: string): number => {
      const trimmed = raw.trim();
      if (!trimmed) return 0;
      const lines = trimmed
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length > 1) return lines.length;
      if (trimmed.includes(',')) {
        return trimmed
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean).length;
      }
      return 1;
    };

    const colCategories: string[] = [];
    const colCounts: number[] = [];
    for (let c = 0; c < colCount; c++) {
      const header = table.hasHeaderRow
        ? evaluateTableCell(table, 0, c).displayValue.trim() || `Column ${c + 1}`
        : `Column ${c + 1}`;
      let total = 0;
      for (let r = startRow; r < rowCount; r++) {
        total += countItems(evaluateTableCell(table, r, c).displayValue);
      }
      colCategories.push(header.slice(0, 28));
      colCounts.push(total);
    }

    if (colCounts.some((n) => n > 0)) {
      return {
        id: `chart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        title: 'Items Count by Column',
        xAxisLabel: 'Category',
        yAxisLabel: 'Items',
        categories: colCategories,
        series: [
          {
            name: 'Item Count',
            values: colCounts,
            xValues: colCounts.map((_, idx) => idx + 1),
          },
        ],
        legendPosition: 'bottom',
        showDataLabels: true,
        palette: 'academic',
      };
    }
  }

  const xLabel = table.hasHeaderRow
    ? evaluateTableCell(table, 0, 0).displayValue.trim() || 'Category'
    : 'Category';

  return {
    id: `chart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    title: `${series[0]?.name || 'Table'} Chart`,
    xAxisLabel: xLabel,
    yAxisLabel: 'Value',
    categories: categories.length > 0 ? categories : ['Item 1'],
    series: series.length > 0 ? series : [{name: 'Values', values: [10]}],
    legendPosition: 'bottom',
    showDataLabels: true,
    palette: 'academic',
  };
}

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hexToRgb01(hex: string): {r: number; g: number; b: number} {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return {r: 0.15, g: 0.39, b: 0.92};
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function sanitizePdfText(str: string): string {
  return str
    .replace(/₹/g, 'Rs.')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim();
}

function formatAxisNum(n: number): string {
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1).replace(/\.0$/, '');
}

/** Compute Y-axis max (or stacked max) neatly rounded up. */
function computeMaxValue(chart: ChartData): number {
  let max = 0;
  if (chart.type === 'column-stacked') {
    for (let i = 0; i < chart.categories.length; i++) {
      let sum = 0;
      for (const s of chart.series) {
        sum += Math.max(0, s.values[i] ?? 0);
      }
      if (sum > max) max = sum;
    }
  } else {
    for (const s of chart.series) {
      for (const v of s.values) {
        if (v > max) max = v;
      }
    }
  }
  if (max <= 0) return 10;
  const mag = Math.pow(10, Math.floor(Math.log10(max)));
  return Math.ceil(max / mag) * mag;
}

/** Pure SVG string renderer for interactive previews & Notebook/PDF overlays. */
export function renderChartToSvg(
  chart: ChartData,
  width = 520,
  height = 300,
  isDark = false
): string {
  const palette = CHART_PALETTES[chart.palette]?.colors ?? CHART_PALETTES.academic.colors;
  const bg = isDark ? '#151C28' : '#FFFFFF';
  const ink = isDark ? '#E2E8F0' : '#141B29';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const grid = isDark ? '#283347' : '#E2E8F0';

  const padTop = chart.title ? 34 : 16;
  const padBottom =
    (chart.legendPosition === 'bottom' ? 28 : 12) + (chart.xAxisLabel ? 26 : 18);
  const padLeft = chart.type === 'pie' || chart.type === 'doughnut' ? 16 : 50;
  const padRight = chart.legendPosition === 'right' ? 110 : 18;
  const plotW = Math.max(80, width - padLeft - padRight);
  const plotH = Math.max(80, height - padTop - padBottom);
  const plotX = padLeft;
  const plotY = padTop + (chart.legendPosition === 'top' ? 18 : 0);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%" role="img" aria-label="${escapeXml(chart.title || 'Chart')}">`
  );
  parts.push(
    `<rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="${bg}" stroke="${grid}" stroke-width="1"/>`
  );

  // Title
  if (chart.title) {
    parts.push(
      `<text x="${width / 2}" y="22" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${ink}">${escapeXml(chart.title)}</text>`
    );
  }

  const maxVal = computeMaxValue(chart);
  const catCount = Math.max(1, chart.categories.length);
  const serCount = Math.max(1, chart.series.length);

  // Pie / Doughnut
  if (chart.type === 'pie' || chart.type === 'doughnut') {
    const firstSeries = chart.series[0]?.values ?? [];
    const total = firstSeries.reduce((s, v) => s + Math.max(0, v), 0) || 1;
    const cx = plotX + plotW / 2;
    const cy = plotY + plotH / 2;
    const radius = Math.max(24, Math.min(plotW, plotH) / 2 - 12);
    const innerR = chart.type === 'doughnut' ? radius * 0.54 : 0;
    let angle = -Math.PI / 2;

    for (let i = 0; i < chart.categories.length; i++) {
      const val = Math.max(0, firstSeries[i] ?? 0);
      const frac = val / total;
      const sweep = frac * Math.PI * 2;
      const endAngle = angle + sweep;
      const color = palette[i % palette.length];

      if (frac >= 0.999) {
        parts.push(
          `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${color}"/>`
        );
      } else if (sweep > 0.001) {
        const x1 = cx + radius * Math.cos(angle);
        const y1 = cy + radius * Math.sin(angle);
        const x2 = cx + radius * Math.cos(endAngle);
        const y2 = cy + radius * Math.sin(endAngle);
        const largeArc = sweep > Math.PI ? 1 : 0;
        if (innerR > 0) {
          const ix1 = cx + innerR * Math.cos(endAngle);
          const iy1 = cy + innerR * Math.sin(endAngle);
          const ix2 = cx + innerR * Math.cos(angle);
          const iy2 = cy + innerR * Math.sin(angle);
          parts.push(
            `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${ix1.toFixed(1)} ${iy1.toFixed(1)} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2.toFixed(1)} ${iy2.toFixed(1)} Z" fill="${color}" stroke="${bg}" stroke-width="1.5"/>`
          );
        } else {
          parts.push(
            `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${color}" stroke="${bg}" stroke-width="1.5"/>`
          );
        }
      }

      if (chart.showDataLabels && frac >= 0.05) {
        const mid = angle + sweep / 2;
        const lr = innerR > 0 ? (radius + innerR) / 2 : radius * 0.65;
        const lx = cx + lr * Math.cos(mid);
        const ly = cy + lr * Math.sin(mid);
        parts.push(
          `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="600" fill="#FFFFFF">${Math.round(frac * 100)}%</text>`
        );
      }
      angle = endAngle;
    }

    if (chart.type === 'doughnut') {
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="${bg}"/>`
      );
      parts.push(
        `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">${formatAxisNum(total)}</text>`
      );
    }
  } else if (chart.type === 'bar') {
    // Horizontal bar chart
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const val = (maxVal * t) / ticks;
      const gx = plotX + (plotW * t) / ticks;
      parts.push(
        `<line x1="${gx.toFixed(1)}" y1="${plotY}" x2="${gx.toFixed(1)}" y2="${plotY + plotH}" stroke="${grid}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${gx.toFixed(1)}" y="${plotY + plotH + 13}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" fill="${muted}">${formatAxisNum(val)}</text>`
      );
    }
    const groupH = plotH / catCount;
    const barH = Math.max(4, (groupH * 0.72) / serCount);
    for (let ci = 0; ci < catCount; ci++) {
      const gy = plotY + ci * groupH;
      parts.push(
        `<text x="${plotX - 6}" y="${(gy + groupH / 2 + 3).toFixed(1)}" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" fill="${ink}">${escapeXml(chart.categories[ci].slice(0, 12))}</text>`
      );
      for (let si = 0; si < serCount; si++) {
        const val = Math.max(0, chart.series[si].values[ci] ?? 0);
        const bw = (val / maxVal) * plotW;
        const by = gy + groupH * 0.14 + si * barH;
        const color = palette[si % palette.length];
        parts.push(
          `<rect x="${plotX}" y="${by.toFixed(1)}" width="${Math.max(1, bw).toFixed(1)}" height="${Math.max(2, barH - 2).toFixed(1)}" rx="2" fill="${color}"/>`
        );
        if (chart.showDataLabels) {
          parts.push(
            `<text x="${(plotX + bw + 4).toFixed(1)}" y="${(by + barH * 0.65).toFixed(1)}" font-family="system-ui, sans-serif" font-size="8.5" fill="${muted}">${formatAxisNum(val)}</text>`
          );
        }
      }
    }
  } else {
    // Vertical axes grid (column-clustered, column-stacked, line, scatter)
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const val = (maxVal * t) / ticks;
      const gy = plotY + plotH - (plotH * t) / ticks;
      parts.push(
        `<line x1="${plotX}" y1="${gy.toFixed(1)}" x2="${plotX + plotW}" y2="${gy.toFixed(1)}" stroke="${grid}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${plotX - 6}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" fill="${muted}">${formatAxisNum(val)}</text>`
      );
    }

    if (chart.type === 'scatter') {
      let maxX = 1;
      for (const s of chart.series) {
        const xs = s.xValues ?? s.values.map((_, i) => i + 1);
        for (const x of xs) if (x > maxX) maxX = x;
      }
      for (let si = 0; si < serCount; si++) {
        const s = chart.series[si];
        const xs = s.xValues ?? s.values.map((_, i) => i + 1);
        const color = palette[si % palette.length];
        for (let i = 0; i < s.values.length; i++) {
          const px = plotX + ((xs[i] ?? i + 1) / maxX) * plotW;
          const py = plotY + plotH - (Math.max(0, s.values[i]) / maxVal) * plotH;
          parts.push(
            `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="${color}" stroke="${bg}" stroke-width="1.2"/>`
          );
          if (chart.showDataLabels) {
            parts.push(
              `<text x="${px.toFixed(1)}" y="${(py - 7).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8.5" fill="${muted}">${formatAxisNum(s.values[i])}</text>`
            );
          }
        }
      }
    } else {
      const slotW = plotW / catCount;
      // Category labels
      for (let ci = 0; ci < catCount; ci++) {
        const cx = plotX + ci * slotW + slotW / 2;
        parts.push(
          `<text x="${cx.toFixed(1)}" y="${plotY + plotH + 14}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" fill="${ink}">${escapeXml(chart.categories[ci].slice(0, 12))}</text>`
        );
      }

      if (chart.type === 'line') {
        for (let si = 0; si < serCount; si++) {
          const s = chart.series[si];
          const color = palette[si % palette.length];
          const pts: Array<{x: number; y: number; v: number}> = [];
          for (let ci = 0; ci < catCount; ci++) {
            const v = Math.max(0, s.values[ci] ?? 0);
            const px = plotX + ci * slotW + slotW / 2;
            const py = plotY + plotH - (v / maxVal) * plotH;
            pts.push({x: px, y: py, v});
          }
          const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          parts.push(
            `<polyline fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${poly}"/>`
          );
          for (const p of pts) {
            parts.push(
              `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6" fill="${color}" stroke="${bg}" stroke-width="1.2"/>`
            );
            if (chart.showDataLabels) {
              parts.push(
                `<text x="${p.x.toFixed(1)}" y="${(p.y - 7).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8.5" fill="${muted}">${formatAxisNum(p.v)}</text>`
              );
            }
          }
        }
      } else if (chart.type === 'column-stacked') {
        const barW = Math.max(10, Math.min(44, slotW * 0.56));
        for (let ci = 0; ci < catCount; ci++) {
          let acc = 0;
          const bx = plotX + ci * slotW + (slotW - barW) / 2;
          for (let si = 0; si < serCount; si++) {
            const v = Math.max(0, chart.series[si].values[ci] ?? 0);
            const h = (v / maxVal) * plotH;
            const by = plotY + plotH - ((acc + v) / maxVal) * plotH;
            const color = palette[si % palette.length];
            parts.push(
              `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" fill="${color}"/>`
            );
            acc += v;
          }
          if (chart.showDataLabels && acc > 0) {
            const topY = plotY + plotH - (acc / maxVal) * plotH;
            parts.push(
              `<text x="${(bx + barW / 2).toFixed(1)}" y="${(topY - 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8.5" font-weight="600" fill="${muted}">${formatAxisNum(acc)}</text>`
            );
          }
        }
      } else {
        // column-clustered
        const groupW = slotW * 0.72;
        const barW = Math.max(6, groupW / serCount - 2);
        for (let ci = 0; ci < catCount; ci++) {
          const gx = plotX + ci * slotW + (slotW - groupW) / 2;
          for (let si = 0; si < serCount; si++) {
            const v = Math.max(0, chart.series[si].values[ci] ?? 0);
            const h = (v / maxVal) * plotH;
            const bx = gx + si * (groupW / serCount);
            const by = plotY + plotH - h;
            const color = palette[si % palette.length];
            parts.push(
              `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="${color}"/>`
            );
            if (chart.showDataLabels) {
              parts.push(
                `<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8.5" fill="${muted}">${formatAxisNum(v)}</text>`
              );
            }
          }
        }
      }
    }

    // Axis labels
    if (chart.xAxisLabel) {
      parts.push(
        `<text x="${plotX + plotW / 2}" y="${plotY + plotH + 28}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="${muted}">${escapeXml(chart.xAxisLabel)}</text>`
      );
    }
    if (chart.yAxisLabel) {
      parts.push(
        `<text x="14" y="${plotY + plotH / 2}" text-anchor="middle" transform="rotate(-90 14 ${plotY + plotH / 2})" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="${muted}">${escapeXml(chart.yAxisLabel)}</text>`
      );
    }
  }

  // Legend
  if (chart.legendPosition !== 'none') {
    const legendItems =
      chart.type === 'pie' || chart.type === 'doughnut'
        ? chart.categories.map((cat, idx) => ({
            label: cat,
            color: palette[idx % palette.length],
          }))
        : chart.series.map((s, idx) => ({
            label: s.name,
            color: palette[idx % palette.length],
          }));

    if (chart.legendPosition === 'right') {
      const lx = width - padRight + 10;
      legendItems.forEach((it, idx) => {
        const ly = plotY + 14 + idx * 16;
        parts.push(
          `<rect x="${lx}" y="${ly - 7}" width="8" height="8" rx="2" fill="${it.color}"/>`
        );
        parts.push(
          `<text x="${lx + 12}" y="${ly}" font-family="system-ui, sans-serif" font-size="9.5" fill="${ink}">${escapeXml(it.label.slice(0, 12))}</text>`
        );
      });
    } else {
      const ly = chart.legendPosition === 'top' ? padTop + 8 : height - 8;
      const itemW = Math.min(95, (width - 24) / Math.max(1, legendItems.length));
      const startX = (width - itemW * legendItems.length) / 2;
      legendItems.forEach((it, idx) => {
        const lx = startX + idx * itemW;
        parts.push(
          `<rect x="${lx.toFixed(1)}" y="${(ly - 7).toFixed(1)}" width="8" height="8" rx="2" fill="${it.color}"/>`
        );
        parts.push(
          `<text x="${(lx + 11).toFixed(1)}" y="${ly}" font-family="system-ui, sans-serif" font-size="9.5" fill="${ink}">${escapeXml(it.label.slice(0, 11))}</text>`
        );
      });
    }
  }

  parts.push('</svg>');
  return parts.join('');
}

/**
 * Bake a crisp vector chart directly onto a `@cantoo/pdf-lib` PDFPage
 * (pure PDF vector shapes & text — zero rasterization blur, works in Node & browser).
 */
export function drawVectorChartOnPdfPage(
  page: PDFPage,
  chart: ChartData,
  rect: {x: number; topY: number; width: number; height: number},
  fontRegular: PDFFont,
  fontBold: PDFFont
): void {
  const palette = CHART_PALETTES[chart.palette]?.colors ?? CHART_PALETTES.academic.colors;
  const {x, topY, width, height} = rect;
  const bottomY = topY - height;

  // Frame card
  page.drawRectangle({
    x,
    y: bottomY,
    width,
    height,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.84, 0.87, 0.91),
    borderWidth: 0.75,
  });

  // Title
  if (chart.title) {
    const cleanTitle = sanitizePdfText(chart.title);
    const tw = fontBold.widthOfTextAtSize(cleanTitle, 10.5);
    page.drawText(cleanTitle, {
      x: x + Math.max(8, (width - tw) / 2),
      y: topY - 16,
      size: 10.5,
      font: fontBold,
      color: rgb(0.08, 0.11, 0.16),
    });
  }

  const plotX = x + 36;
  const plotW = Math.max(40, width - 52);
  const plotBottom = bottomY + 30;
  const plotH = Math.max(40, height - 56);
  const maxVal = computeMaxValue(chart);
  const catCount = Math.max(1, chart.categories.length);
  const serCount = Math.max(1, chart.series.length);

  if (chart.type === 'pie' || chart.type === 'doughnut') {
    const cx = x + width * 0.42;
    const cy = bottomY + height * 0.48;
    const radius = Math.max(18, Math.min(plotW * 0.35, plotH * 0.44));
    const vals = chart.series[0]?.values ?? [];
    const total = vals.reduce((s, v) => s + Math.max(0, v), 0) || 1;
    let angle = 0;

    for (let i = 0; i < chart.categories.length; i++) {
      const val = Math.max(0, vals[i] ?? 0);
      const sweep = (val / total) * Math.PI * 2;
      const c = hexToRgb01(palette[i % palette.length]);
      // Draw polygonal wedge using small line fan / circle markers
      const steps = Math.max(4, Math.ceil((sweep / Math.PI) * 18));
      for (let s = 0; s < steps; s++) {
        const a1 = angle + (sweep * s) / steps;
        const a2 = angle + (sweep * (s + 1)) / steps;
        const mx = cx + radius * 0.55 * Math.cos((a1 + a2) / 2);
        const my = cy + radius * 0.55 * Math.sin((a1 + a2) / 2);
        page.drawLine({
          start: {x: cx, y: cy},
          end: {
            x: cx + radius * Math.cos(a1),
            y: cy + radius * Math.sin(a1),
          },
          thickness: Math.max(2, (radius * sweep) / steps),
          color: rgb(c.r, c.g, c.b),
        });
        if (s === Math.floor(steps / 2) && chart.showDataLabels && val / total >= 0.06) {
          page.drawText(`${Math.round((val / total) * 100)}%`, {
            x: mx - 8,
            y: my - 3,
            size: 7.5,
            font: fontBold,
            color: rgb(1, 1, 1),
          });
        }
      }
      // Legend entry on right
      const lx = x + width * 0.72;
      const ly = topY - 34 - i * 13;
      page.drawRectangle({
        x: lx,
        y: ly,
        width: 7,
        height: 7,
        color: rgb(c.r, c.g, c.b),
      });
      page.drawText(sanitizePdfText(chart.categories[i]).slice(0, 14), {
        x: lx + 10,
        y: ly + 0.5,
        size: 7.5,
        font: fontRegular,
        color: rgb(0.15, 0.2, 0.28),
      });
      angle += sweep;
    }

    if (chart.type === 'doughnut') {
      page.drawCircle({
        x: cx,
        y: cy,
        size: radius * 0.52,
        color: rgb(1, 1, 1),
      });
    }
    return;
  }

  // Grid lines & Y axis
  for (let t = 0; t <= 4; t++) {
    const gy = plotBottom + (plotH * t) / 4;
    page.drawLine({
      start: {x: plotX, y: gy},
      end: {x: plotX + plotW, y: gy},
      thickness: 0.4,
      color: rgb(0.87, 0.9, 0.93),
    });
    page.drawText(formatAxisNum((maxVal * t) / 4), {
      x: x + 6,
      y: gy - 2.5,
      size: 7,
      font: fontRegular,
      color: rgb(0.42, 0.48, 0.56),
    });
  }

  const slotW = plotW / catCount;
  if (chart.type === 'line' || chart.type === 'scatter') {
    for (let si = 0; si < serCount; si++) {
      const s = chart.series[si];
      const c = hexToRgb01(palette[si % palette.length]);
      let prev: {x: number; y: number} | null = null;
      for (let ci = 0; ci < catCount; ci++) {
        const v = Math.max(0, s.values[ci] ?? 0);
        const px = plotX + ci * slotW + slotW / 2;
        const py = plotBottom + (v / maxVal) * plotH;
        if (chart.type === 'line' && prev) {
          page.drawLine({
            start: prev,
            end: {x: px, y: py},
            thickness: 1.8,
            color: rgb(c.r, c.g, c.b),
          });
        }
        page.drawCircle({
          x: px,
          y: py,
          size: 2.8,
          color: rgb(c.r, c.g, c.b),
        });
        prev = {x: px, y: py};
      }
    }
  } else {
    // Column / Bar / Stacked
    const groupW = slotW * 0.7;
    const barW = Math.max(4, groupW / serCount - 1.5);
    for (let ci = 0; ci < catCount; ci++) {
      const gx = plotX + ci * slotW + (slotW - groupW) / 2;
      let acc = 0;
      for (let si = 0; si < serCount; si++) {
        const v = Math.max(0, chart.series[si].values[ci] ?? 0);
        const h = (v / maxVal) * plotH;
        const c = hexToRgb01(palette[si % palette.length]);
        if (chart.type === 'column-stacked') {
          page.drawRectangle({
            x: plotX + ci * slotW + slotW * 0.22,
            y: plotBottom + (acc / maxVal) * plotH,
            width: Math.max(6, slotW * 0.56),
            height: Math.max(1, h),
            color: rgb(c.r, c.g, c.b),
          });
          acc += v;
        } else {
          page.drawRectangle({
            x: gx + si * (groupW / serCount),
            y: plotBottom,
            width: barW,
            height: Math.max(1, h),
            color: rgb(c.r, c.g, c.b),
          });
        }
      }
    }
  }

  // Category X labels
  for (let ci = 0; ci < catCount; ci++) {
    const lbl = sanitizePdfText(chart.categories[ci]).slice(0, 10);
    const lw = fontRegular.widthOfTextAtSize(lbl, 7);
    page.drawText(lbl, {
      x: plotX + ci * slotW + (slotW - lw) / 2,
      y: plotBottom - 11,
      size: 7,
      font: fontRegular,
      color: rgb(0.2, 0.25, 0.33),
    });
  }

  // Bottom Legend
  if (chart.legendPosition !== 'none') {
    let lx = plotX;
    for (let si = 0; si < serCount; si++) {
      const c = hexToRgb01(palette[si % palette.length]);
      page.drawRectangle({
        x: lx,
        y: bottomY + 6,
        width: 6,
        height: 6,
        color: rgb(c.r, c.g, c.b),
      });
      const name = sanitizePdfText(chart.series[si].name).slice(0, 12);
      page.drawText(name, {
        x: lx + 9,
        y: bottomY + 6.5,
        size: 7,
        font: fontRegular,
        color: rgb(0.2, 0.25, 0.33),
      });
      lx += Math.min(82, fontRegular.widthOfTextAtSize(name, 7) + 22);
    }
  }
}
