import {
  Bookmark,
  ImagePlus,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  deleteCustomSticker,
  importCustomStickerFile,
  listCustomStickers,
  subscribeCustomStickers,
  type CustomStickerRecord,
} from '../engines/customStickersDb';
import {
  DRAWER_NOTES_AND_FLAGS,
  DRAWER_STUDY_BADGES,
  DRAWER_WASHI_TAPES,
  type DrawerStickerAsset,
  type StickerDrawerCategory,
} from '../engines/stickerCatalog';

export interface StickerPlacementRequest {
  kind: 'sticker' | 'washi' | 'sticky-note' | 'arrow-flag' | 'index-tab';
  label: string;
  dataUrl?: string;
  defaultW: number;
  aspectRatio: number;
  color?: string;
  edgeSide?: 'left' | 'right';
  /** Optional normalized target coordinates (0..1) from drag-and-drop */
  x?: number;
  y?: number;
}

interface StickersDrawerProps {
  open: boolean;
  onClose: () => void;
  onPlaceAsset: (req: StickerPlacementRequest) => void;
  onNotify?: (tone: 'success' | 'info' | 'error', title: string, detail?: string) => void;
  hubTabBar?: React.ReactNode;
}

const CATEGORIES: Array<{
  id: StickerDrawerCategory;
  label: string;
  icon: typeof StickyNote;
}> = [
  {id: 'notes-flags', label: 'Notes & Flags', icon: StickyNote},
  {id: 'washi', label: 'Washi Tape', icon: Tag},
  {id: 'badges', label: 'Badges', icon: Sparkles},
  {id: 'custom', label: 'My Stickers', icon: Bookmark},
];

export const StickersDrawer: React.FC<StickersDrawerProps> = ({
  open,
  onClose,
  onPlaceAsset,
  onNotify,
  hubTabBar,
}) => {
  const [category, setCategory] = useState<StickerDrawerCategory>('notes-flags');
  const [customStickers, setCustomStickers] = useState<CustomStickerRecord[]>([]);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const refresh = () => {
      void listCustomStickers().then((items) => {
        if (alive) setCustomStickers(items);
      });
    };
    refresh();
    const unsub = subscribeCustomStickers(refresh);
    return () => {
      alive = false;
      unsub();
    };
  }, [open]);

  const drawerPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 150,
  });

  if (!drawerPresence.isMounted) return null;

  const handleDragStart = (
    e: React.DragEvent,
    payload: StickerPlacementRequest
  ) => {
    try {
      e.dataTransfer.setData('application/x-folioforge-sticker', JSON.stringify(payload));
      e.dataTransfer.effectAllowed = 'copy';
    } catch {
      // Fallback: user can click to place
    }
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg(null);
    setImporting(true);
    let added = 0;
    try {
      for (const file of files) {
        await importCustomStickerFile(file);
        added++;
      }
      if (added > 0) {
        setCategory('custom');
        onNotify?.(
          'success',
          added === 1 ? 'Sticker saved offline' : `${added} stickers saved offline`,
          'Stored locally in IndexedDB — click or drag onto any page.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not import sticker.';
      setErrorMsg(msg);
      onNotify?.('error', 'Sticker import failed', msg);
    } finally {
      setImporting(false);
    }
  };

  const renderAssetCard = (asset: DrawerStickerAsset) => {
    const payload: StickerPlacementRequest = {
      kind: asset.kind,
      label: asset.label,
      dataUrl: asset.dataUrl,
      defaultW: asset.defaultW,
      aspectRatio: asset.aspectRatio,
      color: asset.color,
      edgeSide: asset.edgeSide,
    };
    return (
      <button
        key={asset.id}
        type="button"
        draggable
        onDragStart={(e) => handleDragStart(e, payload)}
        onClick={() => onPlaceAsset(payload)}
        data-sticker-asset={asset.id}
        title={`Click or drag "${asset.label}" onto the active page`}
        className="group flex flex-col items-center justify-between gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F1520] hover:border-[#D93025] hover:bg-white dark:hover:bg-[#1A2232] p-2 min-h-[78px] cursor-pointer transition-colors active:scale-[0.98]"
      >
        <div className="w-full h-11 flex items-center justify-center overflow-hidden">
          <img
            src={asset.dataUrl}
            alt={asset.label}
            draggable={false}
            className="max-w-full max-h-11 object-contain pointer-events-none select-none"
          />
        </div>
        <span className="text-[10.5px] font-medium leading-tight text-[#334155] dark:text-slate-200 text-center line-clamp-1">
          {asset.label}
        </span>
      </button>
    );
  };

  const visibleList =
    category === 'notes-flags'
      ? DRAWER_NOTES_AND_FLAGS
      : category === 'washi'
        ? DRAWER_WASHI_TAPES
        : DRAWER_STUDY_BADGES;

  return (
    <aside
      data-stickers-drawer="true"
      aria-label="Stickers and Sticky Notes Drawer"
      onAnimationEnd={drawerPresence.handleAnimationEnd}
      className={`fixed top-[86px] md:top-[84px] right-2 bottom-16 md:bottom-11 w-[min(92vw,310px)] z-[65] flex flex-col rounded-2xl border border-[#DDE2EA] dark:border-[#243044] bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md shadow-2xl overflow-hidden text-[#141B29] dark:text-slate-100 select-none ${
        drawerPresence.isExiting
          ? 'ff-drawer-right-exit pointer-events-none'
          : 'ff-drawer-right-enter'
      }`}
    >
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 shrink-0 bg-white/90 dark:bg-[#18202F]/90">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-4 h-4 text-[#D93025] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold leading-tight truncate">
              Stickers &amp; Sticky Notes
            </div>
            <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
              Tap or drag onto page · 100% offline
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Stickers Drawer"
          className="min-w-[32px] min-h-[32px] rounded-lg inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#475569] dark:text-slate-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {hubTabBar && (
        <div className="px-2 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] flex justify-center shrink-0 bg-[#F8FAFC] dark:bg-[#101622] overflow-x-auto">
          {hubTabBar}
        </div>
      )}

      {/* Category Tabs */}
      <div className="px-2 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] grid grid-cols-4 gap-1 shrink-0 bg-[#F8FAFC] dark:bg-[#101622]">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              data-stickers-tab={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`min-h-[36px] px-1 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-[#D93025]/10 text-[#D93025] border border-[#D93025]/30'
                  : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-full">
                {cat.id === 'notes-flags'
                  ? 'Notes'
                  : cat.id === 'washi'
                    ? 'Washi'
                    : cat.id === 'badges'
                      ? 'Badges'
                      : 'Custom'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Asset Grid */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {category !== 'custom' ? (
          <>
            <p className="text-[10.5px] text-[#64748B] dark:text-slate-400 leading-snug px-0.5">
              {category === 'notes-flags'
                ? 'Freely resizable squares, slim strips, memo pads, arrow flags, and page tabs.'
                : category === 'washi'
                  ? 'Semi-transparent horizontal & vertical tape strips for headers and diagrams.'
                  : 'Study badges, stars, hearts, checkmarks, and highlighter splashes.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {visibleList.map(renderAssetCard)}
            </div>
          </>
        ) : (
          <div className="space-y-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.svg,.webp,.jpg,.jpeg,.gif,image/png,image/svg+xml,image/webp,image/jpeg,image/gif"
              multiple
              className="hidden"
              onChange={(e) => void handleImportFiles(e)}
            />
            <button
              type="button"
              data-custom-sticker-upload="true"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[42px] rounded-xl border-2 border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#0F1520] px-3 py-2 flex items-center justify-center gap-2 text-xs font-medium text-[#334155] dark:text-slate-200 cursor-pointer disabled:opacity-60"
            >
              <ImagePlus className="w-4 h-4 text-[#D93025]" />
              <span>{importing ? 'Saving…' : 'Upload PNG / SVG Stickers'}</span>
            </button>

            {errorMsg && (
              <div className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-900 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {customStickers.length === 0 ? (
              <div className="py-8 text-center text-[11px] text-[#64748B] dark:text-slate-400">
                No custom stickers yet. Upload transparent PNG or SVG files — they stay saved offline on this device.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {customStickers.map((stk) => {
                  const ratio =
                    stk.width > 0 && stk.height > 0 ? stk.width / stk.height : 1;
                  const payload: StickerPlacementRequest = {
                    kind: 'sticker',
                    label: stk.label,
                    dataUrl: stk.dataUrl,
                    defaultW: 0.18,
                    aspectRatio: Math.max(0.25, Math.min(4, ratio)),
                  };
                  return (
                    <div
                      key={stk.id}
                      className="relative group rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F1520] hover:border-[#D93025] p-2 flex flex-col items-center gap-1"
                    >
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => handleDragStart(e, payload)}
                        onClick={() => onPlaceAsset(payload)}
                        className="w-full h-12 flex items-center justify-center cursor-pointer"
                        title={`Place "${stk.label}"`}
                      >
                        <img
                          src={stk.dataUrl}
                          alt={stk.label}
                          draggable={false}
                          className="max-w-full max-h-12 object-contain pointer-events-none"
                        />
                      </button>
                      <div className="w-full flex items-center justify-between gap-1">
                        <span className="text-[10px] truncate text-[#334155] dark:text-slate-200">
                          {stk.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteCustomSticker(stk.id)}
                          aria-label={`Delete custom sticker ${stk.label}`}
                          className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-950/40 text-[#64748B] hover:text-[#DC2626] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer tip */}
      <div className="px-3 py-2 border-t border-[#E2E8F0] dark:border-[#243044] text-[10px] text-[#64748B] dark:text-slate-400 bg-[#F8FAFC] dark:bg-[#101622] shrink-0">
        Tip: Lock any diagram or washi tape so you can ink &amp; label right over it.
      </div>
    </aside>
  );
};
