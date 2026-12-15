/**
 * Custom Paper & Register Designer Engine (Run 6D — ₹0, 100% local & offline).
 *
 * Provides:
 *   - Accurate mm <-> CSS px (96 DPI) and mm <-> PDF pt (72 DPI) conversions
 *   - Indian double-margin register layout (double crimson vertical left margin + double top band)
 *   - Auto header/footer formatter ("Subject · Date · Page X of Y")
 *   - Built-in & user-defined academic stamps ("Revised ✓", "Ask Teacher", "VIP", etc.)
 *   - Vector PDF generator using @cantoo/pdf-lib that bakes line spacing, double margins,
 *     headers/footers, and custom stamps cleanly into print-ready PDFs.
 */
import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import type {CustomStampPreset, RegisterLayoutConfig} from '../types/document';

export const CUSTOM_STAMPS_STORAGE_KEY = 'ff_custom_stamps_v1';
export const REGISTER_CONFIG_STORAGE_KEY = 'ff_register_config_v1';

export const BUILTIN_CUSTOM_STAMPS: CustomStampPreset[] = [
  {
    id: 'stamp-revised',
    label: 'Revised ✓',
    color: '#059669',
    borderStyle: 'double',
    builtIn: true,
  },
  {
    id: 'stamp-ask-teacher',
    label: 'Ask Teacher',
    color: '#D97706',
    borderStyle: 'dashed',
    builtIn: true,
  },
  {
    id: 'stamp-vip',
    label: 'VIP',
    color: '#DC2626',
    borderStyle: 'double',
    builtIn: true,
  },
  {
    id: 'stamp-exam-imp',
    label: 'Exam Imp',
    color: '#7C3AED',
    borderStyle: 'solid',
    builtIn: true,
  },
  {
    id: 'stamp-formula',
    label: 'Key Formula',
    color: '#1D4ED8',
    borderStyle: 'solid',
    builtIn: true,
  },
];

export const DEFAULT_REGISTER_CONFIG: RegisterLayoutConfig = {
  lineSpacingMm: 8,
  indianDoubleMargin: true,
  autoHeaderFooter: true,
  subject: 'Physics',
  date: new Date().toISOString().slice(0, 10),
  headerTemplate: '{subject} · {date} · Page {page} of {total}',
  footerTemplate: 'Page {page} of {total}',
  paperColor: '#fcf6e6',
  lineColor: '#3b82f6',
  marginColor: '#d93025',
  pageCount: 4,
};

/** Converts millimetres to CSS pixels at standard 96 DPI (1 inch = 25.4 mm). */
export function mmToCssPx(mm: number): number {
  const clamped = Math.max(4, Math.min(20, Number.isFinite(mm) ? mm : 8));
  return Math.round((clamped * 96) / 25.4);
}

/** Converts CSS pixels (96 DPI) back to millimetres rounded to 0.5 mm. */
export function cssPxToMm(px: number): number {
  const safe = Number.isFinite(px) ? px : 30;
  return Math.round(((safe * 25.4) / 96) * 2) / 2;
}

/** Converts millimetres to PDF points (72 pt/in). */
export function mmToPdfPt(mm: number): number {
  const clamped = Math.max(4, Math.min(20, Number.isFinite(mm) ? mm : 8));
  return Number(((clamped * 72) / 25.4).toFixed(2));
}

export function clampLineSpacingMm(mm: number): number {
  if (!Number.isFinite(mm)) return 8;
  return Math.max(6, Math.min(12, Math.round(mm * 2) / 2));
}

/**
 * Formats an auto header/footer template such as "{subject} · {date} · Page {page} of {total}".
 */
export function formatRegisterHeaderFooter(
  template: string,
  vars: {
    subject: string;
    date: string;
    page: number;
    totalPages: number;
    title?: string;
  }
): string {
  const safeTemplate =
    template.trim() || '{subject} · {date} · Page {page} of {total}';
  return safeTemplate
    .replace(/\{subject\}/gi, vars.subject.trim() || 'Notes')
    .replace(/\{title\}/gi, (vars.title || vars.subject || 'Notes').trim())
    .replace(/\{date\}/gi, vars.date.trim() || new Date().toISOString().slice(0, 10))
    .replace(/\{page\}/gi, String(vars.page))
    .replace(/\{total\}/gi, String(Math.max(1, vars.totalPages)));
}

function getStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined') {
      return (globalThis as {localStorage?: Storage}).localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function loadCustomStampPresets(): CustomStampPreset[] {
  try {
    const raw = getStorage()?.getItem(CUSTOM_STAMPS_STORAGE_KEY);
    if (!raw) return [...BUILTIN_CUSTOM_STAMPS];
    const parsed = JSON.parse(raw) as CustomStampPreset[];
    if (!Array.isArray(parsed)) return [...BUILTIN_CUSTOM_STAMPS];
    const userStamps = parsed.filter(
      (s) => s && typeof s.id === 'string' && typeof s.label === 'string' && !s.builtIn
    );
    return [...BUILTIN_CUSTOM_STAMPS, ...userStamps];
  } catch {
    return [...BUILTIN_CUSTOM_STAMPS];
  }
}

export function saveUserCustomStamp(
  label: string,
  color: string,
  borderStyle: 'solid' | 'double' | 'dashed' = 'double'
): CustomStampPreset[] {
  const cleanLabel = label.trim().slice(0, 28);
  const existing = loadCustomStampPresets();
  if (!cleanLabel) return existing;
  const created: CustomStampPreset = {
    id: `stamp-user-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    label: cleanLabel,
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#D93025',
    borderStyle,
    builtIn: false,
  };
  const next = [...existing, created];
  try {
    const onlyUser = next.filter((s) => !s.builtIn);
    getStorage()?.setItem(CUSTOM_STAMPS_STORAGE_KEY, JSON.stringify(onlyUser));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function deleteUserCustomStamp(id: string): CustomStampPreset[] {
  const next = loadCustomStampPresets().filter((s) => s.builtIn || s.id !== id);
  try {
    const onlyUser = next.filter((s) => !s.builtIn);
    getStorage()?.setItem(CUSTOM_STAMPS_STORAGE_KEY, JSON.stringify(onlyUser));
  } catch {
    // ignore
  }
  return next;
}

export function loadRegisterLayoutConfig(): RegisterLayoutConfig {
  try {
    const raw = getStorage()?.getItem(REGISTER_CONFIG_STORAGE_KEY);
    if (!raw) return {...DEFAULT_REGISTER_CONFIG};
    const parsed = JSON.parse(raw) as Partial<RegisterLayoutConfig>;
    return {
      ...DEFAULT_REGISTER_CONFIG,
      ...parsed,
      lineSpacingMm: clampLineSpacingMm(parsed.lineSpacingMm ?? 8),
      pageCount: Math.max(1, Math.min(40, Math.round(parsed.pageCount ?? 4))),
    };
  } catch {
    return {...DEFAULT_REGISTER_CONFIG};
  }
}

export function saveRegisterLayoutConfig(
  cfg: RegisterLayoutConfig
): RegisterLayoutConfig {
  const clean: RegisterLayoutConfig = {
    ...cfg,
    lineSpacingMm: clampLineSpacingMm(cfg.lineSpacingMm),
    pageCount: Math.max(1, Math.min(40, Math.round(cfg.pageCount))),
  };
  try {
    getStorage()?.setItem(REGISTER_CONFIG_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  return clean;
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : 'd93025';
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function sanitizePdfWinAnsi(text: string): string {
  return text
    .replace(/✓|✔/g, '[OK]')
    .replace(/★/g, '*')
    .replace(/·/g, ' - ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export interface PlacedRegisterStamp {
  label: string;
  color: string;
  borderStyle?: 'solid' | 'double' | 'dashed';
  pageNumber?: number; // 1-based, defaults to 1
}

/**
 * Generates a print-ready A4 Indian Register / Custom Paper PDF using @cantoo/pdf-lib:
 *   - Exact mm line spacing converted to PDF points (mmToPdfPt)
 *   - Optional Indian double-margin layout (double left margin + double top header rule)
 *   - Optional auto header & footer ("Subject · Date · Page X of Y")
 *   - Optional vector custom stamps ("Revised ✓", "Ask Teacher", "VIP", etc.) baked cleanly
 */
export async function exportCustomRegisterPdf(
  config: RegisterLayoutConfig,
  options?: {
    stamps?: PlacedRegisterStamp[];
    title?: string;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Standard A4 in PDF points (210mm x 297mm)
  const pageW = 595.28;
  const pageH = 841.89;
  const totalPages = Math.max(1, Math.min(40, Math.round(config.pageCount || 4)));
  const spacingPt = mmToPdfPt(config.lineSpacingMm);

  const [pr, pg, pb] = hexToRgb01(config.paperColor || '#fcf6e6');
  const [lr, lg, lb] = hexToRgb01(config.lineColor || '#3b82f6');
  const [mr, mg, mb] = hexToRgb01(config.marginColor || '#d93025');

  const topBandY = pageH - 72; // ~25.4mm top margin band
  const bottomLimitY = 44;
  const leftMarginX = 68; // ~24mm left margin

  for (let pIdx = 1; pIdx <= totalPages; pIdx++) {
    const page = doc.addPage([pageW, pageH]);

    // 1. Paper fill
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
      color: rgb(pr, pg, pb),
    });

    // 2. Horizontal ruled lines spaced at exact mmToPdfPt(config.lineSpacingMm)
    for (let y = topBandY - spacingPt; y >= bottomLimitY; y -= spacingPt) {
      page.drawLine({
        start: {x: 18, y},
        end: {x: pageW - 18, y},
        thickness: 0.55,
        color: rgb(lr, lg, lb),
        opacity: 0.38,
      });
    }

    // 3. Indian Double-Margin Layout (double crimson left margin + double top header rule)
    if (config.indianDoubleMargin) {
      // Double vertical left margin (3.2pt apart — authentic Indian notebook register)
      page.drawLine({
        start: {x: leftMarginX, y: 18},
        end: {x: leftMarginX, y: pageH - 18},
        thickness: 0.9,
        color: rgb(mr, mg, mb),
        opacity: 0.78,
      });
      page.drawLine({
        start: {x: leftMarginX + 3.4, y: 18},
        end: {x: leftMarginX + 3.4, y: pageH - 18},
        thickness: 0.9,
        color: rgb(mr, mg, mb),
        opacity: 0.78,
      });

      // Double horizontal top header rule (3.2pt apart)
      page.drawLine({
        start: {x: 18, y: topBandY},
        end: {x: pageW - 18, y: topBandY},
        thickness: 0.95,
        color: rgb(mr, mg, mb),
        opacity: 0.78,
      });
      page.drawLine({
        start: {x: 18, y: topBandY + 3.4},
        end: {x: pageW - 18, y: topBandY + 3.4},
        thickness: 0.95,
        color: rgb(mr, mg, mb),
        opacity: 0.78,
      });

      // Classic Indian register Date / Page box in top-right header
      const boxW = 104;
      const boxH = 34;
      const boxX = pageW - 22 - boxW;
      const boxY = topBandY + 12;
      page.drawRectangle({
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
        borderColor: rgb(mr, mg, mb),
        borderWidth: 0.75,
        opacity: 0.75,
      });
      page.drawLine({
        start: {x: boxX, y: boxY + boxH / 2},
        end: {x: boxX + boxW, y: boxY + boxH / 2},
        thickness: 0.6,
        color: rgb(mr, mg, mb),
        opacity: 0.65,
      });
      page.drawText(`Page: ${pIdx} / ${totalPages}`, {
        x: boxX + 6,
        y: boxY + boxH / 2 + 5,
        size: 8,
        font: fontRegular,
        color: rgb(0.25, 0.28, 0.35),
      });
      page.drawText(`Date: ${sanitizePdfWinAnsi(config.date || '')}`, {
        x: boxX + 6,
        y: boxY + 5,
        size: 8,
        font: fontRegular,
        color: rgb(0.25, 0.28, 0.35),
      });
    } else {
      // Single clean left margin
      page.drawLine({
        start: {x: leftMarginX, y: 18},
        end: {x: leftMarginX, y: pageH - 18},
        thickness: 0.85,
        color: rgb(mr, mg, mb),
        opacity: 0.65,
      });
    }

    // 4. Auto Header & Footer ("Subject · Date · Page X of Y")
    if (config.autoHeaderFooter) {
      const headerStr = sanitizePdfWinAnsi(
        formatRegisterHeaderFooter(config.headerTemplate, {
          subject: config.subject,
          date: config.date,
          page: pIdx,
          totalPages,
          title: options?.title,
        })
      );
      page.drawText(headerStr, {
        x: leftMarginX + 10,
        y: topBandY + 20,
        size: 10.5,
        font: fontBold,
        color: rgb(0.14, 0.17, 0.24),
      });

      const footerStr = sanitizePdfWinAnsi(
        formatRegisterHeaderFooter(config.footerTemplate, {
          subject: config.subject,
          date: config.date,
          page: pIdx,
          totalPages,
          title: options?.title,
        })
      );
      const footerW = fontRegular.widthOfTextAtSize(footerStr, 8.5);
      page.drawText(footerStr, {
        x: (pageW - footerW) / 2,
        y: 22,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.36, 0.4, 0.48),
      });
    }

    // 5. Bake any custom stamps placed on this page
    const pageStamps = (options?.stamps ?? []).filter(
      (s) => (s.pageNumber ?? 1) === pIdx
    );
    pageStamps.forEach((st, idx) => {
      const [sr, sg, sb] = hexToRgb01(st.color);
      const hasCheck = /✓|✔/.test(st.label);
      const cleanText = sanitizePdfWinAnsi(st.label.replace(/✓|✔/g, '').trim()) || 'STAMP';
      const labelText = hasCheck ? `${cleanText}  ` : cleanText;
      const fontSize = 11;
      const textW = fontBold.widthOfTextAtSize(labelText, fontSize);
      const stampW = Math.max(92, textW + (hasCheck ? 28 : 22));
      const stampH = 28;
      const stampX = pageW - 28 - stampW;
      const stampY = topBandY - 40 - idx * 38;

      page.drawRectangle({
        x: stampX,
        y: stampY,
        width: stampW,
        height: stampH,
        borderColor: rgb(sr, sg, sb),
        borderWidth: 1.8,
        color: rgb(sr, sg, sb),
        opacity: 0.08,
      });
      if (st.borderStyle === 'double') {
        page.drawRectangle({
          x: stampX + 3,
          y: stampY + 3,
          width: stampW - 6,
          height: stampH - 6,
          borderColor: rgb(sr, sg, sb),
          borderWidth: 0.8,
        });
      }
      const textStartX = stampX + (stampW - textW - (hasCheck ? 12 : 0)) / 2;
      page.drawText(cleanText, {
        x: textStartX,
        y: stampY + (stampH - fontSize) / 2 + 2,
        size: fontSize,
        font: fontBold,
        color: rgb(sr, sg, sb),
      });
      if (hasCheck) {
        // Crisp vector checkmark so it never breaks WinAnsi encoding
        const cx = textStartX + fontBold.widthOfTextAtSize(cleanText, fontSize) + 6;
        const cy = stampY + stampH / 2;
        page.drawLine({
          start: {x: cx, y: cy},
          end: {x: cx + 3.5, y: cy - 4},
          thickness: 1.8,
          color: rgb(sr, sg, sb),
        });
        page.drawLine({
          start: {x: cx + 3.5, y: cy - 4},
          end: {x: cx + 10, y: cy + 5},
          thickness: 1.8,
          color: rgb(sr, sg, sb),
        });
      }
    });
  }

  doc.setTitle(options?.title || `${config.subject || 'Study'} Register`);
  doc.setCreator('FolioForge Register Designer');
  return new Uint8Array(await doc.save());
}
