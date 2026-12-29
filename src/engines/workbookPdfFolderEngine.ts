import JSZip from 'jszip';
import {createNotebookPdf} from './notebookPdfCreatorEngine';
import {upsertRecentDocument} from './sessionRestoreEngine';
import {
  createTemplateInstanceFromDef,
  getWritableTemplateDefinition,
  saveTemplateInstance,
  type TemplatePageInstance,
} from './templatesEngine';
import {
  createFolder,
  registerPdfInVault,
} from './vaultDb';
import {computePdfSha256} from './workingCopyDb';
import type {VaultFile, VaultFolder} from '../types/document';
import {docPositionKey} from '../utils/storage';

export const STARTER_SEMESTER_SUBJECTS: readonly string[] = [
  'Biochemistry',
  'Molecular Biology',
  'Computer',
  'Genetics',
  'Statistical Biology',
  'Perl Programming',
  'German',
  'Open Elective',
];

export interface CreateWorkbookPdfFolderOptions {
  folderName: string;
  folderColor?: string;
  subjects: string[];
  pageCountPerPdf?: number;
  /** Opt-in MS Word-style blank writable pages — applied ONLY to PDFs created in this folder */
  wordMode?: boolean;
  /** Optional parent folder id */
  parentId?: string | null;
}

export interface CreatedWorkbookPdfEntry {
  subject: string;
  fileName: string;
  pageCount: number;
  vaultFile: VaultFile;
  bytes: Uint8Array;
  contentHash: string;
  instances: TemplatePageInstance[];
}

export interface CreatedWorkbookPdfFolderResult {
  folder: VaultFolder;
  files: CreatedWorkbookPdfEntry[];
}

function sanitizePdfFileName(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return `${cleaned || 'Untitled'}.pdf`;
}

function slugifyZipName(rawName: string): string {
  const slug = rawName
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/gi, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'workbook-pdfs';
}

function escapeHtmlBasic(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildInitialWordHtml(title: string): string {
  return `<h1>${escapeHtmlBasic(title)}</h1><p><br></p>`;
}

/**
 * Creates a real IndexedDB Vault folder populated with clean, blank white A4 Notebook PDFs.
 * Does NOT alter any global preferences, default templates, or existing documents/notes.
 */
export async function createWorkbookPdfFolder(
  options: CreateWorkbookPdfFolderOptions
): Promise<CreatedWorkbookPdfFolderResult> {
  const cleanFolderName = options.folderName.trim() || 'Workbook';
  const cleanSubjects = options.subjects
    .map((s) => s.trim())
    .filter(Boolean);
  if (cleanSubjects.length === 0) {
    throw new Error('Add at least one notebook PDF name.');
  }

  const pageCount = Math.max(1, Math.min(30, Math.round(options.pageCountPerPdf ?? 3)));
  const wordMode = options.wordMode !== false;

  const folder = await createFolder(
    cleanFolderName,
    options.folderColor ?? '#0F766E',
    options.parentId ?? null
  );

  const blankDef = getWritableTemplateDefinition('blank', []);
  const files: CreatedWorkbookPdfEntry[] = [];
  const usedNames = new Set<string>();

  for (let idx = 0; idx < cleanSubjects.length; idx++) {
    const rawSubject = cleanSubjects[idx];
    let fileName = sanitizePdfFileName(rawSubject);
    if (usedNames.has(fileName.toLowerCase())) {
      const base = fileName.replace(/\.pdf$/i, '');
      fileName = `${base} (${idx + 1}).pdf`;
    }
    usedNames.add(fileName.toLowerCase());

    const created = await createNotebookPdf({
      title: rawSubject,
      subject: rawSubject,
      templateId: 'blank',
      paperTheme: 'white',
      pageSize: 'A4',
      orientation: 'portrait',
      pageCount,
      includeCoverPage: false,
      folderId: folder.id,
    });

    const contentHash = await computePdfSha256(created.bytes);
    const vaultFile = await registerPdfInVault({
      name: fileName,
      bytes: created.bytes,
      contentHash,
      source: 'created',
      folderId: folder.id,
    });

    const newDocKey = docPositionKey(fileName, created.bytes.byteLength);
    const instances: TemplatePageInstance[] = [];

    for (let p = 1; p <= created.pageCount; p++) {
      const inst = createTemplateInstanceFromDef(blankDef, newDocKey, p, 'page');
      inst.paperTheme = 'white';
      inst.title = `${rawSubject} · Page ${p}`;
      if (wordMode) {
        inst.wordMode = true;
        if (p === 1) {
          inst.wordHtml = buildInitialWordHtml(rawSubject);
          inst.zoneValues = {body: rawSubject};
        } else {
          inst.wordHtml = '<p><br></p>';
        }
      }
      await saveTemplateInstance(inst);
      instances.push(inst);
    }

    const nowTs = Date.now() - idx;
    await upsertRecentDocument({
      contentHash,
      activeCopyId: `copy-${contentHash.slice(0, 12)}`,
      vaultFileId: vaultFile.id,
      name: fileName,
      numPages: created.pageCount,
      lastPage: 1,
      scrollTop: 0,
      scrollOffsetRatio: 0,
      zoom: 1,
      fitMode: 'width',
      viewMode: 'continuous',
      notebookMode: false,
      readingFilter: 'normal',
      isNotebookPdf: true,
      lastOpenedAt: nowTs,
      lastModifiedAt: nowTs,
    });

    files.push({
      subject: rawSubject,
      fileName,
      pageCount: created.pageCount,
      vaultFile,
      bytes: created.bytes,
      contentHash,
      instances,
    });
  }

  return {folder, files};
}

/**
 * Exports all PDFs in a VaultFolder (including direct child subfolders) as a real .zip folder.
 */
export async function exportVaultFolderAsZip(
  folder: VaultFolder,
  allFolders: VaultFolder[],
  allFiles: VaultFile[]
): Promise<{blob: Blob; fileName: string; fileCount: number}> {
  const childFolderIds = new Set(
    allFolders.filter((f) => f.parentId === folder.id).map((f) => f.id)
  );
  const childFolderNameById = new Map(
    allFolders.filter((f) => f.parentId === folder.id).map((f) => [f.id, f.name])
  );

  const matching = allFiles.filter(
    (f) =>
      f.extension === 'pdf' &&
      (f.folderId === folder.id || (f.folderId && childFolderIds.has(f.folderId)))
  );

  if (matching.length === 0) {
    throw new Error(`No PDFs found inside "${folder.name}".`);
  }

  const zip = new JSZip();
  const rootSlug = folder.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Workbook';
  const rootZip = zip.folder(rootSlug)!;

  const usedPaths = new Set<string>();
  for (const file of matching) {
    const subName = file.folderId ? childFolderNameById.get(file.folderId) : null;
    const cleanFile = file.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Document.pdf';
    let entryName = cleanFile.toLowerCase().endsWith('.pdf') ? cleanFile : `${cleanFile}.pdf`;
    const folderPrefix = subName
      ? `${subName.replace(/[\\/:*?"<>|]+/g, '-').trim()}/`
      : '';
    let fullPath = `${folderPrefix}${entryName}`;
    let counter = 2;
    while (usedPaths.has(fullPath.toLowerCase())) {
      const base = entryName.replace(/\.pdf$/i, '');
      entryName = `${base} (${counter++}).pdf`;
      fullPath = `${folderPrefix}${entryName}`;
    }
    usedPaths.add(fullPath.toLowerCase());
    rootZip.file(fullPath, file.bytes);
  }

  const blob = await zip.generateAsync({type: 'blob'});
  return {
    blob,
    fileName: `${slugifyZipName(folder.name)}.zip`,
    fileCount: matching.length,
  };
}

/**
 * Imports a .zip file of PDFs into a new VaultFolder.
 * Only enables blank MS Word-style writable pages if `enableWordMode` is explicitly true.
 */
export async function importWorkbookZipToFolder(
  zipFile: File,
  options?: {
    folderName?: string;
    folderColor?: string;
    enableWordMode?: boolean;
  }
): Promise<{folder: VaultFolder; importedFiles: VaultFile[]}> {
  const buffer = await zipFile.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const pdfEntries = Object.values(zip.files).filter(
    (entry) => !entry.dir && entry.name.toLowerCase().endsWith('.pdf') && !entry.name.includes('__MACOSX')
  );

  if (pdfEntries.length === 0) {
    throw new Error('This ZIP file does not contain any .pdf files.');
  }

  const fallbackFolderName = zipFile.name.replace(/\.zip$/i, '').trim() || 'Imported Workbook';
  const folder = await createFolder(
    options?.folderName?.trim() || fallbackFolderName,
    options?.folderColor ?? '#0F766E',
    null
  );

  const enableWordMode = Boolean(options?.enableWordMode);
  const blankDef = enableWordMode ? getWritableTemplateDefinition('blank', []) : null;
  const importedFiles: VaultFile[] = [];

  for (const entry of pdfEntries) {
    const rawBase = entry.name.split('/').pop() || entry.name;
    const fileName = sanitizePdfFileName(rawBase);
    const bytes = await entry.async('uint8array');
    const contentHash = await computePdfSha256(bytes);

    const vaultFile = await registerPdfInVault({
      name: fileName,
      bytes,
      contentHash,
      source: 'imported',
      folderId: folder.id,
    });

    if (enableWordMode && blankDef) {
      const docKey = docPositionKey(fileName, bytes.byteLength);
      const inst = createTemplateInstanceFromDef(blankDef, docKey, 1, 'page');
      inst.paperTheme = 'white';
      inst.wordMode = true;
      inst.wordHtml = buildInitialWordHtml(fileName.replace(/\.pdf$/i, ''));
      inst.zoneValues = {body: fileName.replace(/\.pdf$/i, '')};
      await saveTemplateInstance(inst);

      const nowTs = Date.now();
      await upsertRecentDocument({
        contentHash,
        activeCopyId: `copy-${contentHash.slice(0, 12)}`,
        vaultFileId: vaultFile.id,
        name: fileName,
        numPages: 1,
        lastPage: 1,
        scrollTop: 0,
        scrollOffsetRatio: 0,
        zoom: 1,
        fitMode: 'width',
        viewMode: 'continuous',
        notebookMode: false,
        readingFilter: 'normal',
        isNotebookPdf: true,
        lastOpenedAt: nowTs,
        lastModifiedAt: nowTs,
      });
    }

    importedFiles.push(vaultFile);
  }

  return {folder, importedFiles};
}
