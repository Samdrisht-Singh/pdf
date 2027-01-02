import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  Download,
  Eye,
  EyeOff,
  FolderUp,
  ImagePlus,
  Layers,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUILTIN_VAULT_ASSETS,
  VAULT_TAXONOMY,
} from '../engines/studyAssetVaultCatalog';
import {
  deleteCustomVaultAsset,
  exportVaultPackJson,
  importVaultPackJson,
  listCustomVaultAssets,
  saveCustomVaultAsset,
  searchVaultAssets,
  subscribeVaultChanges,
} from '../engines/studyAssetVaultDb';
import {
  getInkOnPaperBlendStyle,
  MILDLINER_PALETTE,
} from '../engines/realNotebookEngine';
import {getVaultArtDataUrl, VaultAssetViewer} from './VaultAssetViewer';
import type {
  PlacedVaultAsset,
  VaultAssetPin,
  VaultAssetRecord,
  VaultSubjectId,
} from '../types/document';
import {useLicense} from '../context/LicenseContext';
import {FREE_VAULT_STARTER_COUNT} from '../config/license';
import {ProBadge} from './ProBadge';

interface StudyAssetVaultModalProps {
  open: boolean;
  darkMode?: boolean;
  defaultInkBlend?: boolean;
  onClose: () => void;
  onInsert: (placed: PlacedVaultAsset) => void;
  hubTabBar?: React.ReactNode;
}

/**
 * Lazy-loaded thumbnail card using IntersectionObserver so scrolling 500+ assets stays 60fps.
 */
const VaultThumbCard: React.FC<{
  asset: VaultAssetRecord;
  selected: boolean;
  locked?: boolean;
  darkMode: boolean;
  onSelect: () => void;
}> = ({asset, selected, locked = false, darkMode, onSelect}) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      {rootMargin: '140px'}
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  const artUrl = useMemo(
    () => (visible ? getVaultArtDataUrl(asset.artSrc, asset.isInlineSvg) : ''),
    [visible, asset.artSrc, asset.isInlineSvg]
  );

  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      className={`group flex flex-col overflow-hidden rounded-xl border p-2 text-left transition-all cursor-pointer ${
        selected
          ? 'border-[#0F766E] bg-[#F0FDFA] ring-2 ring-[#0F766E]/25 dark:border-teal-400 dark:bg-teal-950/35'
          : 'border-[#E2E8F0] bg-white hover:border-[#94A3B8] hover:shadow-xs dark:border-[#263042] dark:bg-[#171D29] dark:hover:border-slate-500'
      }`}
    >
      <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg bg-[#F8FAFC] p-1.5 dark:bg-[#111622]">
        {visible ? (
          <img
            src={artUrl}
            alt={asset.title}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-full w-full object-contain transition-transform duration-150 group-hover:scale-[1.03]"
            style={getInkOnPaperBlendStyle(darkMode, true)}
          />
        ) : (
          <div className="h-full w-full animate-pulse rounded bg-slate-200/70 dark:bg-slate-800/70" />
        )}
        {asset.labelMap.length > 0 && (
          <span className="absolute right-1 bottom-1 rounded bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] shadow-xs dark:bg-[#0F172A]/85 dark:text-slate-200">
            {asset.labelMap.length} pins
          </span>
        )}
        {locked && (
          <span className="absolute top-1 right-1 z-10">
            <ProBadge compact />
          </span>
        )}
        {asset.builtIn === false && (
          <span className="absolute top-1 left-1 rounded bg-teal-600/90 px-1.5 py-0.5 text-[9px] font-semibold text-white">
            Saved
          </span>
        )}
      </div>
      <span className="mt-1.5 line-clamp-1 text-[11px] font-semibold text-[#1E293B] dark:text-slate-100">
        {asset.title}
      </span>
      <span className="line-clamp-1 text-[9.5px] text-[#64748B] dark:text-slate-400">
        {asset.subCategory}
      </span>
    </button>
  );
};

/**
 * Remove near-white background pixels on imported raster diagrams so they blend
 * seamlessly onto ruled/dot/grid paper via ink-on-paper mode.
 */
async function removeWhiteBgFromDataUrl(dataUrl: string): Promise<{url: string; w: number; h: number}> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 400;
      const h = img.naturalHeight || 300;
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const cw = Math.max(1, Math.round(w * scale));
      const ch = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({url: dataUrl, w, h});
        return;
      }
      ctx.drawImage(img, 0, 0, cw, ch);
      try {
        const imgData = ctx.getImageData(0, 0, cw, ch);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if (r > 240 && g > 240 && b > 240) {
            d[i + 3] = 0;
          } else if (r > 220 && g > 220 && b > 220) {
            const avg = (r + g + b) / 3;
            d[i + 3] = Math.round(((240 - avg) / 20) * d[i + 3]);
          }
        }
        ctx.putImageData(imgData, 0, 0);
        resolve({url: canvas.toDataURL('image/png'), w: cw, h: ch});
      } catch {
        resolve({url: dataUrl, w, h});
      }
    };
    img.onerror = () => resolve({url: dataUrl, w: 400, h: 300});
    img.src = dataUrl;
  });
}

export const StudyAssetVaultModal: React.FC<StudyAssetVaultModalProps> = ({
  open,
  darkMode = false,
  defaultInkBlend = true,
  onClose,
  onInsert,
  hubTabBar,
}) => {
  const {isFeatureLocked, requirePro} = useLicense();
  const vaultLocked = isFeatureLocked('asset-vault');
  const [mode, setMode] = useState<'browse' | 'import'>('browse');
  const [customAssets, setCustomAssets] = useState<VaultAssetRecord[]>([]);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<VaultSubjectId | 'all'>('all');
  const [subCategory, setSubCategory] = useState('All');
  const [selectedId, setSelectedId] = useState<string>(BUILTIN_VAULT_ASSETS[0]?.id ?? '');
  const [previewShowLabels, setPreviewShowLabels] = useState(true);
  const [previewInkBlend, setPreviewInkBlend] = useState(defaultInkBlend);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Import & Visual Pin Editor state
  const [impTitle, setImpTitle] = useState('');
  const [impSubject, setImpSubject] = useState<VaultSubjectId>('biology');
  const [impSubCat, setImpSubCat] = useState('Imported');
  const [impKeywords, setImpKeywords] = useState('');
  const [impSynonyms, setImpSynonyms] = useState('');
  const [impRawSrc, setImpRawSrc] = useState('');
  const [impIsSvg, setImpIsSvg] = useState(false);
  const [impW, setImpW] = useState(400);
  const [impH, setImpH] = useState(300);
  const [impAutoRemoveBg, setImpAutoRemoveBg] = useState(true);
  const [impPins, setImpPins] = useState<VaultAssetPin[]>([]);
  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = modalRootRef.current;
    if (!el) return;
    const guardWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    const guardGesture = (e: Event) => {
      e.preventDefault();
    };
    el.addEventListener('wheel', guardWheel, {passive: false});
    el.addEventListener('gesturestart', guardGesture, {passive: false});
    el.addEventListener('gesturechange', guardGesture, {passive: false});
    return () => {
      el.removeEventListener('wheel', guardWheel);
      el.removeEventListener('gesturestart', guardGesture);
      el.removeEventListener('gesturechange', guardGesture);
    };
  }, [open]);

  const loadCustom = () => {
    listCustomVaultAssets().then((rows) => setCustomAssets(rows));
  };

  useEffect(() => {
    if (!open) return;
    loadCustom();
    return subscribeVaultChanges(loadCustom);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const freeBuiltInIds = useMemo(
    () =>
      new Set(
        BUILTIN_VAULT_ASSETS.slice(0, FREE_VAULT_STARTER_COUNT).map((a) => a.id)
      ),
    []
  );

  const isAssetLocked = (asset: VaultAssetRecord) =>
    vaultLocked && asset.builtIn !== false && !freeBuiltInIds.has(asset.id);

  const allAssets = useMemo(
    () => [...customAssets, ...BUILTIN_VAULT_ASSETS],
    [customAssets]
  );

  const currentTaxonomy = useMemo(
    () => VAULT_TAXONOMY.find((t) => t.id === subject) ?? VAULT_TAXONOMY[0],
    [subject]
  );

  const filtered = useMemo(
    () => searchVaultAssets(allAssets, query, subject, subCategory),
    [allAssets, query, subject, subCategory]
  );

  const selectedAsset = useMemo(
    () =>
      filtered.find((a) => a.id === selectedId) ??
      allAssets.find((a) => a.id === selectedId) ??
      filtered[0] ??
      null,
    [filtered, allAssets, selectedId]
  );

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((cur) => (cur === msg ? null : cur)), 3400);
  };

  const handleInsertSelected = () => {
    if (!selectedAsset) return;
    if (isAssetLocked(selectedAsset)) {
      if (!requirePro('asset-vault', `Study Asset Vault — ${selectedAsset.title}`)) {
        return;
      }
    }
    const placed: PlacedVaultAsset = {
      assetId: selectedAsset.id,
      title: selectedAsset.title,
      subject: selectedAsset.subject,
      artSrc: selectedAsset.artSrc,
      isInlineSvg: selectedAsset.isInlineSvg,
      width: selectedAsset.width || 400,
      height: selectedAsset.height || 300,
      labelMap: selectedAsset.labelMap.map((p) => ({...p})),
      showLabels: previewShowLabels,
      inkBlend: previewInkBlend,
    };
    onInsert(placed);
    onClose();
  };

  const handleDeleteCustom = async (asset: VaultAssetRecord) => {
    if (asset.builtIn !== false) return;
    await deleteCustomVaultAsset(asset.id);
    flash(`Removed "${asset.title}" from your local vault.`);
  };

  const handlePickImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    if (!impTitle) setImpTitle(baseName);

    if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
      const text = await file.text();
      setImpRawSrc(text);
      setImpIsSvg(true);
      const vb = text.match(/viewBox=["'][\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)["']/i);
      setImpW(vb ? Math.max(100, Number(vb[1])) : 400);
      setImpH(vb ? Math.max(80, Number(vb[2])) : 300);
      flash('SVG loaded — click Add Pin or directly on the preview to label parts.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const rawUrl = String(reader.result || '');
      if (impAutoRemoveBg) {
        const processed = await removeWhiteBgFromDataUrl(rawUrl);
        setImpRawSrc(processed.url);
        setImpW(processed.w);
        setImpH(processed.h);
      } else {
        setImpRawSrc(rawUrl);
        const probe = new Image();
        probe.onload = () => {
          setImpW(probe.naturalWidth || 400);
          setImpH(probe.naturalHeight || 300);
        };
        probe.src = rawUrl;
      }
      setImpIsSvg(false);
      flash('Image loaded — use Edit Pins → Add Pin to attach interactive labels.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCustomAsset = async () => {
    if (!impTitle.trim() || !impRawSrc.trim()) {
      flash('Please provide a title and select an image/SVG first.');
      return;
    }
    const splitTags = (s: string) =>
      s
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
    const saved = await saveCustomVaultAsset({
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: impTitle.trim(),
      subject: impSubject,
      subCategory: impSubCat.trim() || 'Imported',
      viewType: 'schematic',
      keywords: splitTags(impKeywords),
      synonyms: splitTags(impSynonyms),
      artSrc: impRawSrc,
      isInlineSvg: impIsSvg,
      width: impW,
      height: impH,
      labelMap: impPins,
      builtIn: false,
      createdAt: Date.now(),
    });
    setImpTitle('');
    setImpKeywords('');
    setImpSynonyms('');
    setImpRawSrc('');
    setImpPins([]);
    setSelectedId(saved.id);
    setSubject('all');
    setSubCategory('All');
    setMode('browse');
    flash(`Saved "${saved.title}" offline to My Saved Vault.`);
  };

  const handleImportPackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importVaultPackJson(text);
      flash(`Imported ${res.added} asset${res.added === 1 ? '' : 's'} into offline Vault${res.skipped ? ` (${res.skipped} skipped)` : ''}.`);
    } catch (err) {
      flash(`Import failed: ${err instanceof Error ? err.message : 'Invalid JSON pack'}`);
    }
  };

  const handleExportPack = () => {
    if (!requirePro('asset-vault', 'Export Custom Asset Pack')) {
      return;
    }
    if (customAssets.length === 0) {
      flash('No custom saved assets to export yet.');
      return;
    }
    const json = exportVaultPackJson(customAssets);
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `folioforge-vault-pack-${customAssets.length}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flash(`Exported ${customAssets.length} custom asset(s) as JSON pack.`);
  };

  const editorPlacedPreview: PlacedVaultAsset = {
    assetId: 'draft',
    title: impTitle || 'New Diagram Preview',
    subject: impSubject,
    artSrc: impRawSrc,
    isInlineSvg: impIsSvg,
    width: impW,
    height: impH,
    labelMap: impPins,
    showLabels: true,
    inkBlend: true,
  };

  return (
    <div
      ref={modalRootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Study Asset Vault"
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] overscroll-contain ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex h-[88vh] max-h-[820px] w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl dark:border-[#2C3548] dark:bg-[#111622] ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3 dark:border-[#242D3F]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E] dark:bg-teal-500/15 dark:text-teal-300">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                Study Asset Vault
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                {allAssets.length} offline vector &amp; custom assets • 2-Layer editable callout pins
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hubTabBar}
            <div className="flex rounded-lg border border-[#DCE1EA] bg-[#F1F5F9] p-0.5 text-xs dark:border-[#2B3548] dark:bg-[#1B2230]">
              <button
                type="button"
                onClick={() => setMode('browse')}
                className={`rounded-md px-3 py-1 font-semibold transition-colors cursor-pointer ${
                  mode === 'browse'
                    ? 'bg-white text-[#0F172A] shadow-xs dark:bg-[#0F172A] dark:text-white'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400'
                }`}
              >
                Gallery ({allAssets.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!requirePro('asset-vault', 'Import Custom Asset Pack')) {
                    return;
                  }
                  setMode('import');
                }}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-semibold transition-colors cursor-pointer ${
                  mode === 'import'
                    ? 'bg-white text-[#0F172A] shadow-xs dark:bg-[#0F172A] dark:text-white'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400'
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Import Asset / Pack</span>
                {vaultLocked && <ProBadge compact />}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Close Study Asset Vault"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Hidden shared JSON pack file input */}
        <input
          ref={packInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleImportPackFile}
        />

        {/* Status Toast */}
        {statusMsg && (
          <div className="border-b border-teal-200 bg-teal-50 px-4 py-1.5 text-[11px] font-medium text-teal-900 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200">
            {statusMsg}
          </div>
        )}

        {mode === 'browse' ? (
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            {/* Left: Search + Filters + Lazy Gallery Grid */}
            <div className="flex min-h-0 flex-1 flex-col border-b border-[#E2E8F0] md:border-r md:border-b-0 dark:border-[#242D3F]">
              {/* Search & Pack controls */}
              <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] px-3 py-2.5 dark:border-[#242D3F]">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder='Search offline (e.g. "heart cut", "atwood", "benzene", "mitocondria")'
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] py-1.5 pr-8 pl-8 text-xs text-[#0F172A] outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#334155] dark:bg-[#171D29] dark:text-slate-100"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!requirePro('asset-vault', 'Import Offline Asset Pack')) {
                      return;
                    }
                    packInputRef.current?.click();
                  }}
                  title="Import offline .json asset pack (500+ assets supported)"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9] cursor-pointer dark:border-[#334155] dark:bg-[#171D29] dark:text-slate-200"
                >
                  <FolderUp className="h-3.5 w-3.5" />
                  <span>Import Pack</span>
                  {vaultLocked && <ProBadge compact />}
                </button>
              </div>

              {/* Subject tabs */}
              <div className="flex gap-1 overflow-x-auto border-b border-[#E2E8F0] px-3 py-2 dark:border-[#242D3F]">
                {VAULT_TAXONOMY.map((g) => {
                  const active = subject === g.id;
                  const count =
                    g.id === 'all'
                      ? allAssets.length
                      : g.id === 'custom'
                      ? customAssets.length
                      : allAssets.filter((a) => a.subject === g.id).length;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setSubject(g.id);
                        setSubCategory('All');
                      }}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-[#DCE1EA] bg-white text-[#475569] hover:bg-[#F1F5F9] dark:border-[#2B3548] dark:bg-[#171D29] dark:text-slate-300'
                      }`}
                    >
                      {g.label} <span className="opacity-75">({count})</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-category filter chips */}
              {currentTaxonomy.subCategories.length > 1 && (
                <div className="flex flex-wrap gap-1 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 dark:border-[#242D3F] dark:bg-[#0D111A]">
                  {currentTaxonomy.subCategories.map((sc) => {
                    const active = subCategory === sc;
                    return (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setSubCategory(sc)}
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1E293B] text-white dark:bg-slate-200 dark:text-[#0F172A]'
                            : 'text-[#475569] hover:bg-[#E2E8F0] dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        {sc}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Grid */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
                {filtered.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-[#64748B] dark:text-slate-400">
                    <p className="font-semibold text-[#334155] dark:text-slate-200">
                      No matching assets found
                    </p>
                    <p className="max-w-xs text-[11px]">
                      Try a synonym (like &ldquo;cardiac&rdquo;, &ldquo;tension&rdquo;, &ldquo;bell curve&rdquo;), clear filters, or import your own diagram pack.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {filtered.map((asset) => (
                      <VaultThumbCard
                        key={asset.id}
                        asset={asset}
                        locked={isAssetLocked(asset)}
                        selected={selectedAsset?.id === asset.id}
                        darkMode={darkMode}
                        onSelect={() => setSelectedId(asset.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live 2-Layer Preview + Insert */}
            <div className="flex w-full shrink-0 flex-col bg-[#F8FAFC] p-3 md:w-[365px] dark:bg-[#0D111A]">
              {selectedAsset ? (
                <>
                  <div className="flex min-h-[250px] flex-1 flex-col overflow-hidden rounded-xl border border-[#CBD5E1] bg-white p-2.5 dark:border-[#2C3548] dark:bg-[#171D29]">
                    <VaultAssetViewer
                      key={selectedAsset.id}
                      asset={{
                        assetId: selectedAsset.id,
                        title: selectedAsset.title,
                        subject: selectedAsset.subject,
                        artSrc: selectedAsset.artSrc,
                        isInlineSvg: selectedAsset.isInlineSvg,
                        width: selectedAsset.width,
                        height: selectedAsset.height,
                        labelMap: selectedAsset.labelMap,
                        showLabels: previewShowLabels,
                        inkBlend: previewInkBlend,
                      }}
                      isDarkPaper={darkMode}
                      inkBlendMode={previewInkBlend}
                      hideControls
                      allowLocalZoom
                      showZoomControls
                    />
                  </div>

                  <div className="mt-2.5 space-y-2 text-xs">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-[#0F172A] dark:text-slate-100">
                          {selectedAsset.title}
                        </h3>
                        {selectedAsset.builtIn === false && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustom(selectedAsset)}
                            title="Delete from My Saved Vault"
                            className="rounded p-1 text-red-600 hover:bg-red-50 cursor-pointer dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                        {selectedAsset.subCategory} • {selectedAsset.labelMap.length} editable pins
                      </p>
                    </div>

                    {/* Active Recall & Ink Blend options before insert */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewShowLabels((v) => !v)}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer ${
                          previewShowLabels
                            ? 'border-[#CBD5E1] bg-white text-[#1E293B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-100'
                            : 'border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-500 dark:bg-amber-950/70 dark:text-amber-200'
                        }`}
                      >
                        {previewShowLabels ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Show Labels</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Blank for Quiz</span>
                          </>
                        )}
                      </button>

                      <label className="flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#334155] cursor-pointer dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={previewInkBlend}
                          onChange={(e) => setPreviewInkBlend(e.target.checked)}
                          className="accent-[#0F766E]"
                        />
                        <span>Ink Blend</span>
                      </label>
                    </div>

                    {/* Synonyms / keywords */}
                    {(selectedAsset.keywords.length > 0 || selectedAsset.synonyms.length > 0) && (
                      <div className="flex flex-wrap gap-1">
                        {[...selectedAsset.keywords, ...selectedAsset.synonyms].slice(0, 7).map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-[#E2E8F0]/75 px-1.5 py-0.5 text-[9.5px] font-medium text-[#475569] dark:bg-slate-800 dark:text-slate-300"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleInsertSelected}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer ${
                        isAssetLocked(selectedAsset)
                          ? 'bg-[#2997FF] hover:bg-[#1E88E5]'
                          : 'bg-[#0F766E] hover:bg-[#0D9488]'
                      }`}
                    >
                      {isAssetLocked(selectedAsset) ? (
                        <>
                          <ProBadge compact variant="lock" className="bg-white/20 text-white border-white/30" />
                          <span>Unlock to Insert</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4" />
                          <span>Insert to Page</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                  Select an asset to preview
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Import Asset / Pack + Visual Pin Editor Mode */
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 lg:flex-row">
            {/* Left form + pack actions */}
            <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[340px]">
              <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 dark:border-[#2C3548] dark:bg-[#171D29]">
                <h3 className="mb-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  1. Upload Artwork (PNG / WebP / JPG / SVG)
                </h3>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".svg,.png,.jpg,.jpeg,.webp,image/*"
                  className="hidden"
                  onChange={handlePickImageFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#0F766E]/50 bg-white px-3 py-3 text-xs font-semibold text-[#0F766E] hover:bg-[#F0FDFA] cursor-pointer dark:bg-[#111622] dark:text-teal-300"
                >
                  <Upload className="h-4 w-4" />
                  <span>Choose Image or SVG File</span>
                </button>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-[#475569] dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={impAutoRemoveBg}
                    onChange={(e) => setImpAutoRemoveBg(e.target.checked)}
                    className="accent-[#0F766E]"
                  />
                  <span>Auto-blend white background for real paper feel</span>
                </label>
              </div>

              <div className="space-y-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs dark:border-[#2C3548] dark:bg-[#171D29]">
                <h3 className="font-bold text-[#0F172A] dark:text-slate-100">
                  2. Asset Metadata &amp; Search Tags
                </h3>
                <input
                  type="text"
                  value={impTitle}
                  onChange={(e) => setImpTitle(e.target.value)}
                  placeholder="Title (e.g. Human Nephron Cross-Section)"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 outline-none focus:border-[#0F766E] dark:border-[#334155] dark:bg-[#111622] dark:text-slate-100"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={impSubject}
                    onChange={(e) => setImpSubject(e.target.value as VaultSubjectId)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 outline-none dark:border-[#334155] dark:bg-[#111622] dark:text-slate-100"
                  >
                    <option value="biology">Biology &amp; Medicine</option>
                    <option value="physics">Physics</option>
                    <option value="chemistry">Chemistry</option>
                    <option value="cs-math">CS &amp; Math</option>
                    <option value="accents">Study Accents</option>
                    <option value="custom">My Saved Vault</option>
                  </select>
                  <input
                    type="text"
                    value={impSubCat}
                    onChange={(e) => setImpSubCat(e.target.value)}
                    placeholder="Sub-category"
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 outline-none dark:border-[#334155] dark:bg-[#111622] dark:text-slate-100"
                  />
                </div>
                <input
                  type="text"
                  value={impKeywords}
                  onChange={(e) => setImpKeywords(e.target.value)}
                  placeholder="Keywords (comma separated)"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 outline-none dark:border-[#334155] dark:bg-[#111622] dark:text-slate-100"
                />
                <input
                  type="text"
                  value={impSynonyms}
                  onChange={(e) => setImpSynonyms(e.target.value)}
                  placeholder="Synonyms (e.g. kidney, glomerulus, renal)"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 outline-none dark:border-[#334155] dark:bg-[#111622] dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomAsset}
                  disabled={!impRawSrc || !impTitle.trim()}
                  className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-2 font-bold text-white hover:bg-[#0D9488] disabled:opacity-45 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Save to My Saved Vault ({impPins.length} pins)</span>
                </button>
              </div>

              {/* Bulk JSON Pack tools */}
              <div className="space-y-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs dark:border-[#2C3548] dark:bg-[#171D29]">
                <h3 className="font-bold text-[#0F172A] dark:text-slate-100">
                  Bulk Offline Packs (.json)
                </h3>
                <p className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                  Import or share collections of 500+ unlabeled assets and pin maps stored in local IndexedDB.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => packInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#334155] hover:bg-[#F1F5F9] cursor-pointer dark:border-[#334155] dark:bg-[#111622] dark:text-slate-200"
                  >
                    <FolderUp className="h-3.5 w-3.5" />
                    <span>Import Pack</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPack}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-semibold text-[#334155] hover:bg-[#F1F5F9] cursor-pointer dark:border-[#334155] dark:bg-[#111622] dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export ({customAssets.length})</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Visual Pin Editor */}
            <div className="flex min-h-[340px] flex-1 flex-col rounded-xl border border-[#CBD5E1] bg-white p-3 dark:border-[#2C3548] dark:bg-[#171D29]">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0F172A] dark:text-slate-100">
                  3. Visual Pin Editor — Click &ldquo;Add Pin&rdquo; to place callout labels
                </span>
                {impRawSrc && (
                  <button
                    type="button"
                    onClick={() => {
                      const color = MILDLINER_PALETTE[impPins.length % MILDLINER_PALETTE.length].hex;
                      setImpPins((prev) => [
                        ...prev,
                        {
                          id: `vp-${Date.now()}-${prev.length}`,
                          label: `Label ${prev.length + 1}`,
                          x: 0.5,
                          y: 0.5,
                          lx: prev.length % 2 === 0 ? 0.18 : 0.82,
                          ly: Math.min(0.88, 0.16 + prev.length * 0.12),
                          color,
                        },
                      ]);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1 text-[11px] font-semibold hover:bg-[#E2E8F0] cursor-pointer dark:border-[#334155] dark:bg-[#1E293B]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Quick Pin</span>
                  </button>
                )}
              </div>

              {impRawSrc ? (
                <div className="min-h-0 flex-1">
                  <VaultAssetViewer
                    asset={editorPlacedPreview}
                    isDarkPaper={darkMode}
                    inkBlendMode
                    editable
                    defaultEditPins
                    onChange={(next) => setImpPins(next.labelMap)}
                  />
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B] dark:border-[#334155] dark:bg-[#111622] dark:text-slate-400">
                  <ImagePlus className="mb-2 h-8 w-8 opacity-45" />
                  <p className="font-semibold text-[#334155] dark:text-slate-200">
                    Upload an image or SVG to start pinning labels
                  </p>
                  <p className="mt-1 max-w-sm text-[11px]">
                    Click &ldquo;Edit Pins → Add Pin&rdquo; to attach draggable anchor dots and pastel label pills stored separately as editable JSON.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
