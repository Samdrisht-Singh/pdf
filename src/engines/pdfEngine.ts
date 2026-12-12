import {PDFDocument, PageSizes, StandardFonts, degrees, rgb} from '@cantoo/pdf-lib';
import type {PageSizeKey} from '../types/document';

export const PAGE_DIMENSIONS: Record<
  Exclude<PageSizeKey, 'Fit'>,
  [number, number]
> = {
  A4: PageSizes.A4,
  Letter: PageSizes.Letter,
  Legal: PageSizes.Legal,
};

export function validatePdfBytes(bytes: Uint8Array): {
  valid: boolean;
  error?: string;
} {
  if (!bytes || bytes.length < 16) {
    return {valid: false, error: 'File is empty or too small to be a valid PDF.'};
  }
  // PDF spec allows header "%PDF-" anywhere within first 1024 bytes.
  const limit = Math.min(bytes.length - 5, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return {valid: true};
    }
  }
  return {
    valid: false,
    error: 'Missing %PDF- header. The selected file is not a valid PDF document.',
  };
}

export function parsePageRange(
  input: string,
  maxPages: number
): {pages: number[]; error?: string} {
  const trimmed = input.trim();
  if (!trimmed) {
    return {pages: [], error: 'Enter at least one page or range (e.g. 1, 3-5).'};
  }
  const seen = new Set<number>();
  const result: number[] = [];
  const tokens = trimmed.split(',').map((t) => t.trim()).filter(Boolean);

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const p = parseInt(token, 10);
      if (p < 1 || p > maxPages) {
        return {
          pages: [],
          error: `Page ${p} is out of bounds (document has ${maxPages} pages).`,
        };
      }
      if (!seen.has(p)) {
        seen.add(p);
        result.push(p);
      }
    } else if (/^\d+\s*-\s*\d+$/.test(token)) {
      const [startStr, endStr] = token.split('-').map((s) => s.trim());
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        return {
          pages: [],
          error: `Range ${start}-${end} exceeds page count (${maxPages}).`,
        };
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        if (!seen.has(p)) {
          seen.add(p);
          result.push(p);
        }
      }
    } else {
      return {
        pages: [],
        error: `Invalid range token "${token}". Use formats like 1, 3-5, 8.`,
      };
    }
  }

  if (result.length === 0) {
    return {pages: [], error: 'No valid page numbers found.'};
  }
  return {pages: result};
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

export async function createBlankPdf(
  sizeKey: Exclude<PageSizeKey, 'Fit'> = 'A4',
  pageCount = 1
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const [w, h] = PAGE_DIMENSIONS[sizeKey];
  const count = Math.max(1, Math.min(pageCount, 50));
  for (let i = 0; i < count; i++) {
    doc.addPage([w, h]);
  }
  doc.setCreator('FolioForge');
  doc.setProducer('FolioForge Offline Studio');
  return new Uint8Array(await doc.save());
}

export async function createSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const sections = [
    {
      num: '1.1',
      title: 'Offline-First Document Architecture',
      subtitle: 'FolioForge Phase 1 — Built-In Sample Document',
      paragraphs: [
        'FolioForge processes every document strictly inside your browser using free, permissive open-source libraries. No files are uploaded to external servers, and zero paid APIs or subscriptions are required.',
        'All typography, PDF.js worker scripts, character maps (cMaps), and standard PDF fonts are self-hosted and precached by the Service Worker so you can reload and work reliably even in airplane mode.',
        'Use the Home ribbon above to switch between Single Page, Double Spread, and Continuous Scroll modes, search text across all pages, bookmark important sections, or adjust zoom and reading contrast.',
      ],
      notes: 'Tip: Press Ctrl+F to search for keywords like "airplane", "homography", or "BMP".',
    },
    {
      num: '2.1',
      title: 'Page Organization & Structural Operations',
      subtitle: 'Merge, Split, Extract, Reorder, Rotate & Resize',
      paragraphs: [
        'Switch to the Page tab in the top ribbon to inspect all pages as interactive thumbnails. Drag and drop any page card to reorder the document immediately.',
        'Enter comma-separated page numbers or ranges such as "1, 3-5" to select pages in bulk, then extract them into a new document tab, rotate them in 90-degree increments, delete unwanted sheets, or resize pages cleanly to A4, Letter, or Legal.',
        'The Merge PDF tool combines multiple local PDF files in any custom order while preserving selectable vector text and internal page structure.',
      ],
      notes: 'Engine: @cantoo/pdf-lib (MIT License) + pdfjs-dist (Apache-2.0 License).',
    },
    {
      num: '3.1',
      title: 'Image Conversion & True Binary Encoding',
      subtitle: 'PNG, JPEG, Verified WEBP & Genuine 24-Bit BMP',
      paragraphs: [
        'Open the Images & PDF tab to convert images between PNG, JPEG, verified WEBP (automatically hidden if your browser cannot encode true WEBP), and genuine 24-bit uncompressed Windows BMP.',
        'Every BMP export writes a spec-compliant BITMAPFILEHEADER and BITMAPINFOHEADER with 4-byte-aligned bottom-up BGR scanlines rather than renaming a PNG file.',
        'Combine multiple ordered images into a single multi-page PDF with configurable A4, Letter, Legal, or Fit-to-Image sizing, or export pages from any open PDF as high-DPI images or a bundled ZIP archive.',
      ],
      notes: 'Engine: HTML5 Canvas 2D API + JSZip (MIT License) + custom 24-bit BMP encoder.',
    },
    {
      num: '4.1',
      title: 'Phased Engineering Roadmap (P1 to P4)',
      subtitle: 'Transparent Scope — Zero Placeholder Buttons',
      paragraphs: [
        'Phase 1 delivers the desktop ribbon reader, multi-tab workspace, full Page Organizer, Image-to-PDF and PDF-to-Image studio, and offline PWA precaching.',
        'Phase 2 will add PDF annotations (highlight, ink, shapes, sticky notes), AcroForm filling, signatures, and an IndexedDB file vault.',
        'Phase 3 will add self-hosted offline OCR (including English and Hindi Devanagari support) and a camera document scanner. Phase 4 will add bidirectional Office conversions, real AES-256 encryption, metadata-stripped redaction, and selectable-text-first compression.',
      ],
      notes: 'Every control visible in the current ribbon performs a complete, verified local operation.',
    },
  ];

  const [pageW, pageH] = PageSizes.A4;

  sections.forEach((sec, idx) => {
    const page = doc.addPage([pageW, pageH]);

    // Crisp crimson header bar accent
    page.drawRectangle({
      x: 56,
      y: pageH - 68,
      width: 44,
      height: 4,
      color: rgb(0.85, 0.19, 0.15),
    });

    page.drawText('FOLIOFORGE REFERENCE MANUAL', {
      x: 56,
      y: pageH - 56,
      size: 9,
      font: fontBold,
      color: rgb(0.35, 0.4, 0.48),
    });

    page.drawText(`${sec.num}  ${sec.title}`, {
      x: 56,
      y: pageH - 104,
      size: 20,
      font: fontBold,
      color: rgb(0.08, 0.11, 0.16),
    });

    page.drawText(sec.subtitle, {
      x: 56,
      y: pageH - 128,
      size: 12,
      font: fontBold,
      color: rgb(0.85, 0.19, 0.15),
    });

    // Subtle divider
    page.drawLine({
      start: {x: 56, y: pageH - 144},
      end: {x: pageW - 56, y: pageH - 144},
      thickness: 0.75,
      color: rgb(0.85, 0.87, 0.9),
    });

    let cursorY = pageH - 176;
    for (const para of sec.paragraphs) {
      const lines = wrapText(para, 76);
      for (const line of lines) {
        page.drawText(line, {
          x: 56,
          y: cursorY,
          size: 11.5,
          font: fontRegular,
          color: rgb(0.15, 0.18, 0.24),
        });
        cursorY -= 19;
      }
      cursorY -= 14;
    }

    // Technical note box
    page.drawRectangle({
      x: 56,
      y: cursorY - 40,
      width: pageW - 112,
      height: 46,
      color: rgb(0.95, 0.96, 0.98),
      borderColor: rgb(0.84, 0.86, 0.9),
      borderWidth: 0.75,
    });
    const noteLines = wrapText(sec.notes, 74);
    noteLines.forEach((nLine, nIdx) => {
      page.drawText(nLine, {
        x: 68,
        y: cursorY - 16 - nIdx * 14,
        size: 9.5,
        font: fontMono,
        color: rgb(0.22, 0.27, 0.35),
      });
    });

    // Footer with page number
    page.drawLine({
      start: {x: 56, y: 58},
      end: {x: pageW - 56, y: 58},
      thickness: 0.5,
      color: rgb(0.85, 0.87, 0.9),
    });
    page.drawText('FolioForge · 100% Local Offline PDF Studio', {
      x: 56,
      y: 40,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
    page.drawText(`Page ${idx + 1} of ${sections.length}`, {
      x: pageW - 118,
      y: 40,
      size: 9,
      font: fontMono,
      color: rgb(0.45, 0.5, 0.58),
    });
  });

  doc.setTitle('FolioForge Reference Manual');
  doc.setAuthor('FolioForge');
  return new Uint8Array(await doc.save());
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function mergePdfs(
  files: {name: string; bytes: Uint8Array}[]
): Promise<{bytes: Uint8Array; pageCount: number}> {
  if (files.length < 2) {
    throw new Error('Select at least 2 PDF files to merge.');
  }
  const merged = await PDFDocument.create();
  for (const file of files) {
    const check = validatePdfBytes(file.bytes);
    if (!check.valid) {
      throw new Error(`"${file.name}": ${check.error}`);
    }
    const src = await PDFDocument.load(file.bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  const out = new Uint8Array(await merged.save());
  return {bytes: out, pageCount: merged.getPageCount()};
}

export async function extractPages(
  bytes: Uint8Array,
  pageNumbers1Based: number[]
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const validIndices = pageNumbers1Based
    .map((n) => n - 1)
    .filter((idx) => idx >= 0 && idx < total);
  if (validIndices.length === 0) {
    throw new Error('No valid pages selected to extract.');
  }
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, validIndices);
  copied.forEach((p) => outDoc.addPage(p));
  return new Uint8Array(await outDoc.save());
}

export async function splitPdfByRanges(
  bytes: Uint8Array,
  rangeSpecs: string[]
): Promise<{label: string; bytes: Uint8Array; pageCount: number}[]> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const outputs: {label: string; bytes: Uint8Array; pageCount: number}[] = [];

  for (let i = 0; i < rangeSpecs.length; i++) {
    const spec = rangeSpecs[i].trim();
    if (!spec) continue;
    const parsed = parsePageRange(spec, total);
    if (parsed.error) {
      throw new Error(`Part ${i + 1} (${spec}): ${parsed.error}`);
    }
    const partDoc = await PDFDocument.create();
    const copied = await partDoc.copyPages(
      src,
      parsed.pages.map((p) => p - 1)
    );
    copied.forEach((p) => partDoc.addPage(p));
    outputs.push({
      label: spec.replace(/\s+/g, ''),
      bytes: new Uint8Array(await partDoc.save()),
      pageCount: partDoc.getPageCount(),
    });
  }

  if (outputs.length === 0) {
    throw new Error('Provide at least one page range to split.');
  }
  return outputs;
}

export async function deletePages(
  bytes: Uint8Array,
  pageNumbers1Based: number[]
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const doc = await PDFDocument.load(bytes);
  const total = doc.getPageCount();
  const toDelete = new Set(
    pageNumbers1Based.filter((p) => p >= 1 && p <= total)
  );
  if (toDelete.size === 0) {
    throw new Error('Select at least one page to delete.');
  }
  if (toDelete.size >= total) {
    throw new Error('Cannot delete every page in a PDF. At least one page must remain.');
  }
  const sortedDesc = Array.from(toDelete).sort((a, b) => b - a);
  for (const pageNum of sortedDesc) {
    doc.removePage(pageNum - 1);
  }
  return new Uint8Array(await doc.save());
}

export async function reorderPages(
  bytes: Uint8Array,
  newOrder1Based: number[]
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  if (newOrder1Based.length !== total) {
    throw new Error('Page order length must match total pages.');
  }
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(
    src,
    newOrder1Based.map((p) => p - 1)
  );
  copied.forEach((p) => outDoc.addPage(p));
  return new Uint8Array(await outDoc.save());
}

export async function rotatePages(
  bytes: Uint8Array,
  pageNumbers1Based: number[],
  deltaDegrees: 90 | -90 | 180
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const doc = await PDFDocument.load(bytes);
  const total = doc.getPageCount();
  for (const pageNum of pageNumbers1Based) {
    if (pageNum < 1 || pageNum > total) continue;
    const page = doc.getPage(pageNum - 1);
    const current = page.getRotation().angle;
    const next = ((current + deltaDegrees) % 360 + 360) % 360;
    page.setRotation(degrees(next));
  }
  return new Uint8Array(await doc.save());
}

export async function insertBlankPage(
  bytes: Uint8Array,
  afterPage1Based: number,
  sizeKey: Exclude<PageSizeKey, 'Fit'> = 'A4'
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const doc = await PDFDocument.load(bytes);
  const [w, h] = PAGE_DIMENSIONS[sizeKey];
  const insertIdx = Math.max(0, Math.min(afterPage1Based, doc.getPageCount()));
  doc.insertPage(insertIdx, [w, h]);
  return new Uint8Array(await doc.save());
}

export async function insertExternalPdf(
  baseBytes: Uint8Array,
  insertBytes: Uint8Array,
  afterPage1Based: number
): Promise<Uint8Array> {
  const baseCheck = validatePdfBytes(baseBytes);
  if (!baseCheck.valid) throw new Error(baseCheck.error);
  const insCheck = validatePdfBytes(insertBytes);
  if (!insCheck.valid) throw new Error(`Inserted PDF: ${insCheck.error}`);

  const baseDoc = await PDFDocument.load(baseBytes);
  const insDoc = await PDFDocument.load(insertBytes);
  const copied = await baseDoc.copyPages(insDoc, insDoc.getPageIndices());
  const startIdx = Math.max(0, Math.min(afterPage1Based, baseDoc.getPageCount()));
  copied.forEach((page, offset) => {
    baseDoc.insertPage(startIdx + offset, page);
  });
  return new Uint8Array(await baseDoc.save());
}

export async function resizePages(
  bytes: Uint8Array,
  pageNumbers1Based: number[],
  targetSize: Exclude<PageSizeKey, 'Fit'>
): Promise<Uint8Array> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const [targetW, targetH] = PAGE_DIMENSIONS[targetSize];
  const targetSet = new Set(pageNumbers1Based);
  const total = src.getPageCount();

  for (let i = 0; i < total; i++) {
    const pageNum = i + 1;
    if (!targetSet.has(pageNum)) {
      const [copied] = await out.copyPages(src, [i]);
      out.addPage(copied);
      continue;
    }
    const srcPage = src.getPage(i);
    const {width: srcW, height: srcH} = srcPage.getSize();
    const embedded = await out.embedPage(srcPage);
    const newPage = out.addPage([targetW, targetH]);
    const scale = Math.min(targetW / srcW, targetH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    newPage.drawPage(embedded, {
      x: (targetW - drawW) / 2,
      y: (targetH - drawH) / 2,
      xScale: scale,
      yScale: scale,
    });
  }

  return new Uint8Array(await out.save());
}
