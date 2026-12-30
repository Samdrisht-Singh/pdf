import {
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  ArrowDown,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  Pencil,
  Search,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  formatShortFileName,
  groupNearDuplicateItems,
  type NearDuplicateGroup,
} from '../engines/fileDisplayEngine';
import {FOLDER_COLOR_PRESETS} from '../engines/vaultDb';
import type {VaultFolder} from '../types/document';
import {formatBytes} from '../utils/download';

export type ExplorerChipFilter = 'all' | 'recent' | 'favorites' | 'converted';
export type ExplorerSortBy = 'date' | 'name' | 'size' | 'type';

export interface ExplorerItem {
  id: string;
  name: string;
  subtitle?: string;
  extension: string;
  sizeBytes?: number;
  updatedAt: number;
  folderId?: string | null;
  isFavorite?: boolean;
  source?: string;
}

export interface ConfirmDeleteFolderState {
  id: string;
  name: string;
  count: number;
}

interface FoldersFirstExplorerProps<T extends ExplorerItem> {
  items: T[];
  folders: VaultFolder[];
  /** Compact density for sidebars like StudyNotesPanel; default fits StartScreen & Library */
  compact?: boolean;
  emptyLabel?: string;
  searchPlaceholder?: string;
  showFilterChips?: boolean;
  showFavorites?: boolean;
  showConvertedFilter?: boolean;
  showSort?: boolean;
  showSize?: boolean;
  showRename?: boolean;
  showShare?: boolean;
  showDelete?: boolean;
  /** Controlled active folder state (optional; managed locally when omitted) */
  activeFolderId?: string | null;
  onActiveFolderChange?: (folderId: string | null) => void;
  /** Selection & batch actions */
  selectable?: boolean;
  selectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;
  renderBulkExtraActions?: (selectedIds: string[], clear: () => void) => React.ReactNode;
  /** Item actions */
  onOpenItem: (item: T) => void;
  onMoveItems: (ids: string[], folderId: string | null) => Promise<void> | void;
  onToggleFavorite?: (item: T) => Promise<void> | void;
  onRenameItem?: (item: T, nextName: string) => Promise<void> | void;
  onShareItem?: (item: T) => Promise<void> | void;
  onDeleteItem?: (item: T) => Promise<void> | void;
  /** Folder CRUD + reorder + confirm delete state */
  onCreateFolder: (
    name: string,
    color?: string,
    parentId?: string | null
  ) => Promise<VaultFolder | void>;
  onRenameFolder: (id: string, name: string, color?: string) => Promise<void>;
  onDeleteFolder: (id: string, name: string) => Promise<void>;
  onReorderFolders?: (orderedIds: string[]) => Promise<void>;
  confirmDeleteFolder: ConfirmDeleteFolderState | null;
  onConfirmDeleteFolderChange: (state: ConfirmDeleteFolderState | null) => void;
  /** External new-folder trigger helper */
  newFolderOpen?: boolean;
  onNewFolderOpenChange?: (open: boolean) => void;
  /** Optional set of item IDs matching the parent's reconciled Recent list so counts stay identical */
  recentItemIds?: string[];
}

export function FoldersFirstExplorer<T extends ExplorerItem>({
  items,
  folders,
  compact = false,
  emptyLabel = 'No items in this folder yet.',
  searchPlaceholder = 'Search files across all folders...',
  showFilterChips = true,
  showFavorites = true,
  showConvertedFilter = true,
  showSort = true,
  showSize = true,
  showRename = false,
  showShare = false,
  showDelete = false,
  activeFolderId: controlledFolderId,
  onActiveFolderChange,
  selectable = true,
  selectedIds: controlledSelectedIds,
  onSelectedIdsChange,
  renderBulkExtraActions,
  onOpenItem,
  onMoveItems,
  onToggleFavorite,
  onRenameItem,
  onShareItem,
  onDeleteItem,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onReorderFolders,
  confirmDeleteFolder,
  onConfirmDeleteFolderChange,
  newFolderOpen: controlledNewFolderOpen,
  onNewFolderOpenChange,
  recentItemIds,
}: FoldersFirstExplorerProps<T>) {
  const [internalFolderId, setInternalFolderId] = useState<string | null>(null);
  const activeFolderId =
    controlledFolderId !== undefined ? controlledFolderId : internalFolderId;
  const setActiveFolderId = (next: string | null) => {
    setInternalFolderId(next);
    onActiveFolderChange?.(next);
  };

  const [chip, setChip] = useState<ExplorerChipFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ExplorerSortBy>('date');

  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([]);
  const selectedIds = controlledSelectedIds ?? internalSelectedIds;
  const setSelectedIds = (next: string[]) => {
    setInternalSelectedIds(next);
    onSelectedIdsChange?.(next);
  };

  const [internalNewFolderOpen, setInternalNewFolderOpen] = useState(false);
  const newFolderOpen =
    controlledNewFolderOpen !== undefined
      ? controlledNewFolderOpen
      : internalNewFolderOpen;
  const setNewFolderOpen = (v: boolean) => {
    setInternalNewFolderOpen(v);
    onNewFolderOpenChange?.(v);
  };
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<string>(
    FOLDER_COLOR_PRESETS[0].hex
  );

  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');
  const [renameFolderColor, setRenameFolderColor] = useState<string>(
    FOLDER_COLOR_PRESETS[0].hex
  );

  const [renamingItemId, setRenamingItemId] = useState<string | null>(null);
  const [renameItemDraft, setRenameItemDraft] = useState('');

  const [movePopoverKey, setMovePopoverKey] = useState<string | null>(null); // item.id or '__bulk__'
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [showAllUnfiled, setShowAllUnfiled] = useState(false);
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<Set<string>>(
    () => new Set()
  );
  const toggleGroupExpanded = (groupKey: string) => {
    setExpandedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const movePopoverRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!movePopoverKey) return;
    const onDown = (e: PointerEvent) => {
      if (
        movePopoverRef.current &&
        !movePopoverRef.current.contains(e.target as Node)
      ) {
        setMovePopoverKey(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMovePopoverKey(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [movePopoverKey]);

  const folderMap = useMemo(() => {
    const map = new Map<string, VaultFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const topFolders = useMemo(
    () => folders.filter((f) => !f.parentId || !folderMap.has(f.parentId)),
    [folders, folderMap]
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, VaultFolder[]>();
    for (const f of folders) {
      if (f.parentId && folderMap.has(f.parentId)) {
        const arr = map.get(f.parentId) ?? [];
        arr.push(f);
        map.set(f.parentId, arr);
      }
    }
    return map;
  }, [folders, folderMap]);

  // Direct + recursive counts per folder so folder card counts stay exact
  const {directCounts, subtreeCounts, lastUpdatedByFolder} = useMemo(() => {
    const direct = new Map<string, number>();
    const subtree = new Map<string, number>();
    const latest = new Map<string, number>();
    for (const it of items) {
      if (it.folderId && folderMap.has(it.folderId)) {
        direct.set(it.folderId, (direct.get(it.folderId) ?? 0) + 1);
        latest.set(
          it.folderId,
          Math.max(latest.get(it.folderId) ?? 0, it.updatedAt || 0)
        );
      }
    }
    for (const fld of folders) {
      const children = childrenByParent.get(fld.id) ?? [];
      let total = direct.get(fld.id) ?? 0;
      let maxTs = latest.get(fld.id) ?? fld.createdAt ?? 0;
      for (const ch of children) {
        total += direct.get(ch.id) ?? 0;
        maxTs = Math.max(maxTs, latest.get(ch.id) ?? ch.createdAt ?? 0);
      }
      subtree.set(fld.id, total);
      latest.set(fld.id, maxTs);
    }
    return {directCounts: direct, subtreeCounts: subtree, lastUpdatedByFolder: latest};
  }, [items, folders, folderMap, childrenByParent]);

  const unfiledItems = useMemo(
    () =>
      items
        .filter((it) => !it.folderId || !folderMap.has(it.folderId))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [items, folderMap]
  );

  const favoritesCount = useMemo(
    () => items.filter((it) => it.isFavorite).length,
    [items]
  );
  const convertedCount = useMemo(
    () =>
      items.filter(
        (it) => it.source === 'converted' || it.source === 'edited'
      ).length,
    [items]
  );

  const activeFolder = activeFolderId ? folderMap.get(activeFolderId) ?? null : null;
  const parentOfActive =
    activeFolder?.parentId && folderMap.has(activeFolder.parentId)
      ? folderMap.get(activeFolder.parentId)!
      : null;
  const activeSubfolders = activeFolder
    ? childrenByParent.get(activeFolder.id) ?? []
    : [];

  const q = searchQuery.trim().toLowerCase();
  const isSearchOrChipMode = q.length > 0 || chip !== 'all';

  const recentIdSet = useMemo(
    () => (recentItemIds ? new Set(recentItemIds) : null),
    [recentItemIds]
  );

  const groupedAllCount = useMemo(
    () => groupNearDuplicateItems(items).length,
    [items]
  );

  const recentMatchingItems = useMemo(() => {
    if (recentIdSet) {
      return items.filter((it) => recentIdSet.has(it.id));
    }
    return groupNearDuplicateItems(
      items.slice().sort((a, b) => b.updatedAt - a.updatedAt)
    ).map((g) => g.primary);
  }, [items, recentIdSet]);

  const duplicateShortNameCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of items) {
      const k = formatShortFileName(it.name).toLowerCase();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  const displayedItems = useMemo(() => {
    let list = items.slice();
    if (isSearchOrChipMode) {
      if (chip === 'recent') {
        list = recentMatchingItems.slice();
      } else if (chip === 'favorites') {
        list = list.filter((it) => it.isFavorite);
      } else if (chip === 'converted') {
        list = list.filter(
          (it) => it.source === 'converted' || it.source === 'edited'
        );
      }
      if (q) {
        list = list.filter(
          (it) =>
            it.name.toLowerCase().includes(q) ||
            formatShortFileName(it.name).toLowerCase().includes(q) ||
            it.extension.toLowerCase().includes(q) ||
            (it.subtitle && it.subtitle.toLowerCase().includes(q)) ||
            (it.folderId &&
              folderMap.get(it.folderId)?.name.toLowerCase().includes(q))
        );
      }
    } else if (activeFolder) {
      list = list.filter((it) => it.folderId === activeFolder.id);
    } else {
      list = unfiledItems.slice();
    }

    list.sort((a, b) => {
      if (sortBy === 'name') {
        return formatShortFileName(a.name).localeCompare(
          formatShortFileName(b.name)
        );
      }
      if (sortBy === 'size') return (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0);
      if (sortBy === 'type') return a.extension.localeCompare(b.extension);
      return b.updatedAt - a.updatedAt;
    });
    return list;
  }, [
    items,
    isSearchOrChipMode,
    chip,
    recentMatchingItems,
    q,
    activeFolder,
    unfiledItems,
    sortBy,
    folderMap,
  ]);

  const groupedDisplayedItems = useMemo(
    () => groupNearDuplicateItems(displayedItems),
    [displayedItems]
  );

  const groupedUnfiledItems = useMemo(
    () => groupNearDuplicateItems(unfiledItems),
    [unfiledItems]
  );

  const toggleSelect = (id: string) => {
    if (!selectable) return;
    setSelectedIds(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id]
    );
  };

  const handleReorderStep = async (
    siblings: VaultFolder[],
    idx: number,
    delta: -1 | 1
  ) => {
    if (!onReorderFolders) return;
    const swapIdx = idx + delta;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;
    const nextOrder = siblings.slice();
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(swapIdx, 0, moved);
    const orderedIds = nextOrder.map((f) => f.id);
    for (const f of folders) {
      if (!orderedIds.includes(f.id)) orderedIds.push(f.id);
    }
    await onReorderFolders(orderedIds);
  };

  const renderMoveMenu = (
    itemIds: string[],
    currentFolderId: string | null | undefined,
    popoverKey: string
  ) => (
    <div ref={movePopoverRef} className="relative">
      <div
        role="dialog"
        aria-label="Move to folder"
        className="absolute right-0 top-7 z-50 w-52 max-h-64 overflow-y-auto rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#161E2E] shadow-xl p-1.5 space-y-0.5 text-xs"
      >
        <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
          Move to folder
        </div>
        <button
          type="button"
          onClick={async () => {
            setMovePopoverKey(null);
            await onMoveItems(itemIds, null);
            if (popoverKey === '__bulk__') setSelectedIds([]);
          }}
          className={`w-full px-2 py-1.5 rounded text-left flex items-center justify-between gap-2 cursor-pointer ${
            !currentFolderId
              ? 'bg-[#D93025]/10 text-[#D93025] font-semibold'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-200'
          }`}
        >
          <span className="truncate">Not in a folder</span>
          {!currentFolderId && <Check className="w-3 h-3 shrink-0" />}
        </button>
        {topFolders.map((fld) => {
          const children = childrenByParent.get(fld.id) ?? [];
          return (
            <React.Fragment key={fld.id}>
              <button
                type="button"
                onClick={async () => {
                  setMovePopoverKey(null);
                  await onMoveItems(itemIds, fld.id);
                  if (popoverKey === '__bulk__') setSelectedIds([]);
                }}
                className={`w-full px-2 py-1.5 rounded text-left flex items-center justify-between gap-2 cursor-pointer ${
                  currentFolderId === fld.id
                    ? 'bg-[#D93025]/10 text-[#D93025] font-semibold'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{backgroundColor: fld.color || '#D93025'}}
                  />
                  <span className="truncate">{fld.name}</span>
                </span>
                {currentFolderId === fld.id && <Check className="w-3 h-3 shrink-0" />}
              </button>
              {children.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={async () => {
                    setMovePopoverKey(null);
                    await onMoveItems(itemIds, ch.id);
                    if (popoverKey === '__bulk__') setSelectedIds([]);
                  }}
                  className={`w-full pl-5 pr-2 py-1 rounded text-left flex items-center justify-between gap-2 cursor-pointer ${
                    currentFolderId === ch.id
                      ? 'bg-[#D93025]/10 text-[#D93025] font-semibold'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{backgroundColor: ch.color || '#D93025'}}
                    />
                    <span className="truncate">↳ {ch.name}</span>
                  </span>
                  {currentFolderId === ch.id && <Check className="w-3 h-3 shrink-0" />}
                </button>
              ))}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );

  const renderFolderCard = (
    fld: VaultFolder,
    siblings: VaultFolder[],
    idx: number,
    isChild = false
  ) => {
    const count = subtreeCounts.get(fld.id) ?? directCounts.get(fld.id) ?? 0;
    const childList = childrenByParent.get(fld.id) ?? [];
    const lastTs = lastUpdatedByFolder.get(fld.id) ?? fld.createdAt;
    const isDropTarget = dragOverTarget === fld.id;
    const isEditing = renamingFolderId === fld.id;

    if (isEditing) {
      return (
        <form
          key={fld.id}
          onSubmit={async (e) => {
            e.preventDefault();
            if (renameFolderDraft.trim()) {
              await onRenameFolder(fld.id, renameFolderDraft.trim(), renameFolderColor);
            }
            setRenamingFolderId(null);
          }}
          className="rounded-xl border-2 border-[#D93025] bg-white dark:bg-[#0F141E] p-3 space-y-2"
        >
          <input
            autoFocus
            type="text"
            value={renameFolderDraft}
            onChange={(e) => setRenameFolderDraft(e.target.value)}
            className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-transparent px-2 py-1 text-xs focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {FOLDER_COLOR_PRESETS.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setRenameFolderColor(c.hex)}
                  className={`w-4 h-4 rounded-full cursor-pointer ${
                    renameFolderColor === c.hex
                      ? 'ring-2 ring-offset-1 ring-[#141B29] dark:ring-white'
                      : 'opacity-70'
                  }`}
                  style={{backgroundColor: c.hex}}
                  aria-label={`Color ${c.label}`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="submit"
                className="px-2 py-1 rounded bg-[#D93025] text-white text-[11px] font-semibold cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setRenamingFolderId(null)}
                className="px-1.5 py-1 text-[11px] text-[#5A6578] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      );
    }

    return (
      <div
        key={fld.id}
        data-folder-card="true"
        data-folder-id={fld.id}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverTarget(fld.id);
        }}
        onDragLeave={() => setDragOverTarget(null)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragOverTarget(null);
          const raw = e.dataTransfer.getData('text/folioforge-file-ids');
          const ids = raw ? raw.split(',').filter(Boolean) : [];
          if (ids.length > 0) {
            await onMoveItems(ids, fld.id);
          }
        }}
        className={`group rounded-xl border flex flex-col justify-between ${
          compact ? 'p-2.5' : 'p-3.5'
        } ${
          isDropTarget
            ? 'border-[#D93025] ring-2 ring-[#D93025]/40 bg-[#D93025]/10 transition-colors'
            : 'border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111723] hover:border-[#D93025]/70 ff-card-lift'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setChip('all');
              setActiveFolderId(fld.id);
            }}
            className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <div
              className={`${compact ? 'w-8 h-8' : 'w-10 h-10'} rounded-lg flex items-center justify-center shrink-0`}
              style={{backgroundColor: `${fld.color || '#D93025'}1A`}}
            >
              <Folder
                className={compact ? 'w-4 h-4' : 'w-5 h-5'}
                style={{color: fld.color || '#D93025'}}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-[13px] font-semibold text-[#141B29] dark:text-slate-100 truncate group-hover:text-[#D93025]">
                {fld.name}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#5A6578] dark:text-slate-400">
                <span className="font-mono font-semibold text-[#141B29] dark:text-slate-300">
                  {count} {count === 1 ? 'item' : 'items'}
                </span>
                {childList.length > 0 && (
                  <span>· {childList.length} subfolder{childList.length === 1 ? '' : 's'}</span>
                )}
                {!compact && lastTs > 0 && (
                  <span>· {new Date(lastTs).toLocaleDateString()}</span>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {onReorderFolders && siblings.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void handleReorderStep(siblings, idx, -1)}
                  className="p-1 rounded text-[#64748B] hover:text-[#141B29] dark:hover:text-white disabled:opacity-30 cursor-pointer"
                  title="Move folder earlier"
                  aria-label={`Move ${fld.name} up`}
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === siblings.length - 1}
                  onClick={() => void handleReorderStep(siblings, idx, 1)}
                  className="p-1 rounded text-[#64748B] hover:text-[#141B29] dark:hover:text-white disabled:opacity-30 cursor-pointer"
                  title="Move folder later"
                  aria-label={`Move ${fld.name} down`}
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setRenamingFolderId(fld.id);
                setRenameFolderDraft(fld.name);
                setRenameFolderColor(fld.color || FOLDER_COLOR_PRESETS[0].hex);
              }}
              className="p-1 rounded text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
              title={`Rename or recolour ${fld.name}`}
              aria-label={`Rename folder ${fld.name}`}
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirmDeleteFolderChange({
                  id: fld.id,
                  name: fld.name,
                  count,
                })
              }
              className="p-1 rounded text-[#64748B] hover:text-[#DC2626] cursor-pointer"
              title={`Delete folder ${fld.name}`}
              aria-label={`Delete folder ${fld.name}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* 1-level child folders quick strip */}
        {!isChild && (childList.length > 0 || !compact) && (
          <div className="mt-2.5 pt-2 border-t border-[#E2E8F0] dark:border-[#243044] flex flex-wrap items-center gap-1.5">
            {childList.map((ch) => {
              const chCount = directCounts.get(ch.id) ?? 0;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setChip('all');
                    setActiveFolderId(ch.id);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[10.5px] font-medium hover:border-[#D93025] cursor-pointer"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{backgroundColor: ch.color || '#D93025'}}
                  />
                  <span className="truncate max-w-[110px]">{ch.name}</span>
                  <span className="font-mono text-[9.5px] text-[#64748B]">
                    ({chCount})
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setNewFolderParentId(fld.id);
                setNewFolderColor(fld.color || FOLDER_COLOR_PRESETS[0].hex);
                setNewFolderOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
            >
              <FolderPlus className="w-3 h-3" />
              <span>Subfolder</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderItemRow = (
    item: T,
    showFolderBadge: boolean,
    opts?: {
      group?: NearDuplicateGroup<T>;
      isSubVersion?: boolean;
    }
  ) => {
    const checked = selectedIds.includes(item.id);
    const isRenaming = renamingItemId === item.id;
    const assignedFolder = item.folderId ? folderMap.get(item.folderId) : null;
    const shortName = formatShortFileName(item.name);
    const group = opts?.group;
    const isSubVersion = Boolean(opts?.isSubVersion);
    const isExpanded = group ? expandedGroupKeys.has(group.key) : false;

    return (
      <div
        key={item.id}
        draggable={!isRenaming}
        onDragStart={(e) => {
          const dragIds = checked ? selectedIds : [item.id];
          e.dataTransfer.setData('text/folioforge-file-ids', dragIds.join(','));
          e.dataTransfer.effectAllowed = 'move';
        }}
        className={`${
          isSubVersion
            ? 'pl-9 pr-3 py-1.5 bg-[#F8FAFC]/80 dark:bg-[#0F141E]/60'
            : 'px-3 py-2'
        } flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs hover:bg-[#F7F8FA] dark:hover:bg-[#131A26] transition-colors`}
      >
        {selectable && (
          <button
            type="button"
            onClick={() => toggleSelect(item.id)}
            className={`w-4 h-4 rounded-xs border flex items-center justify-center shrink-0 cursor-pointer ${
              checked
                ? 'bg-[#D93025] border-[#D93025] text-white'
                : 'border-[#94A3B8]'
            }`}
            aria-label={`Select ${item.name}`}
          >
            {checked && <Check className="w-3 h-3 stroke-[3]" />}
          </button>
        )}

        {showFavorites && onToggleFavorite && (
          <button
            type="button"
            onClick={() => void onToggleFavorite(item)}
            className="p-0.5 text-[#5A6578] hover:text-amber-500 cursor-pointer shrink-0"
            aria-label="Toggle favorite"
          >
            <Star
              className={`w-3.5 h-3.5 ${
                item.isFavorite ? 'fill-amber-400 text-amber-500' : ''
              }`}
            />
          </button>
        )}

        <div className="min-w-0 flex-1">
          {isRenaming && onRenameItem ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onRenameItem(item, renameItemDraft);
                setRenamingItemId(null);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                autoFocus
                type="text"
                value={renameItemDraft}
                onChange={(e) => setRenameItemDraft(e.target.value)}
                className="flex-1 rounded border border-[#D93025] bg-white dark:bg-[#0F141E] px-2 py-0.5 text-xs"
              />
              <button
                type="submit"
                className="px-2 py-0.5 rounded bg-[#D93025] text-white text-[11px] cursor-pointer"
              >
                Save
              </button>
            </form>
          ) : (
            <>
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenItem(item)}
                  title={item.name}
                  className="font-medium text-left hover:text-[#D93025] truncate block min-w-0 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                    <span className="truncate">
                      {isSubVersion ? item.name : shortName}
                    </span>
                  </span>
                </button>
                {group && group.versions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => toggleGroupExpanded(group.key)}
                    title={`${group.versions.length} versions of ${shortName} — click to ${isExpanded ? 'collapse' : 'expand'}`}
                    aria-expanded={isExpanded}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] hover:border-[#D93025] text-[10px] font-medium text-[#475569] dark:text-slate-300 shrink-0 cursor-pointer"
                  >
                    <Layers className="w-2.5 h-2.5 text-[#D93025]" />
                    <span>{group.versions.length} versions</span>
                    {isExpanded ? (
                      <ChevronDown className="w-2.5 h-2.5" />
                    ) : (
                      <ChevronRight className="w-2.5 h-2.5" />
                    )}
                  </button>
                )}
              </div>
              <div className="text-[11px] text-[#5A6578] dark:text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-1.5">
                <span>{item.extension.toUpperCase()}</span>
                {showSize && typeof item.sizeBytes === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(item.sizeBytes)}</span>
                  </>
                )}
                {item.subtitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">{item.subtitle}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-sans">
                  {(duplicateShortNameCounts.get(shortName.toLowerCase()) ?? 0) > 1
                    ? `${new Date(item.updatedAt).toLocaleDateString()} ${new Date(
                        item.updatedAt
                      ).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`
                    : new Date(item.updatedAt).toLocaleDateString()}
                </span>
                {(showFolderBadge ||
                  (duplicateShortNameCounts.get(shortName.toLowerCase()) ?? 0) > 1) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (assignedFolder) {
                        setChip('all');
                        setSearchQuery('');
                        setActiveFolderId(assignedFolder.id);
                      }
                    }}
                    className={`inline-flex items-center gap-1 font-sans px-1.5 py-0.2 rounded border text-[10px] ${
                      assignedFolder
                        ? 'border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-[#141B29] dark:text-slate-200 cursor-pointer hover:border-[#D93025]'
                        : 'border-transparent text-[#64748B]'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: assignedFolder?.color || '#94A3B8',
                      }}
                    />
                    <span>{assignedFolder?.name ?? 'Not in a folder'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Compact Move Popover Trigger + Row Actions */}
        <div className="flex items-center gap-1 shrink-0 relative">
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setMovePopoverKey((prev) => (prev === item.id ? null : item.id))
              }
              className="px-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025] text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
              title="Move to folder"
              aria-label={`Move ${item.name}`}
            >
              <ArrowRightLeft className="w-3 h-3 text-[#64748B]" />
              <span>Move</span>
            </button>
            {movePopoverKey === item.id &&
              renderMoveMenu([item.id], item.folderId, item.id)}
          </div>

          {showRename && onRenameItem && (
            <button
              type="button"
              onClick={() => {
                setRenamingItemId(item.id);
                setRenameItemDraft(item.name);
              }}
              className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              title="Rename"
              aria-label="Rename"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {showShare && onShareItem && (
            <button
              type="button"
              onClick={() => void onShareItem(item)}
              className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              title="Share or Download"
              aria-label="Share or Download"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          )}
          {showDelete && onDeleteItem && (
            <button
              type="button"
              onClick={() => void onDeleteItem(item)}
              className="p-1 rounded text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
              title="Delete"
              aria-label="Delete"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderGroupRows = (
    group: NearDuplicateGroup<T>,
    showFolderBadge: boolean
  ) => {
    const isExpanded = expandedGroupKeys.has(group.key);
    const others = group.versions.filter((v) => v.id !== group.primary.id);
    return (
      <React.Fragment key={group.key}>
        {renderItemRow(group.primary, showFolderBadge, {group})}
        {isExpanded &&
          others.map((sub) =>
            renderItemRow(sub, showFolderBadge, {isSubVersion: true})
          )}
      </React.Fragment>
    );
  };

  return (
    <div className="space-y-3" data-folders-first-explorer="true">
      {/* New Folder / Subfolder Form */}
      {newFolderOpen && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newFolderName.trim()) return;
            await onCreateFolder(
              newFolderName.trim(),
              newFolderColor,
              newFolderParentId
            );
            setNewFolderName('');
            setNewFolderParentId(null);
            setNewFolderOpen(false);
          }}
          className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111723] p-3 space-y-2"
        >
          {newFolderParentId && folderMap.has(newFolderParentId) && (
            <div className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
              Creating subfolder inside{' '}
              <strong className="text-[#141B29] dark:text-slate-100">
                {folderMap.get(newFolderParentId)!.name}
              </strong>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              autoFocus
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={
                newFolderParentId
                  ? 'Subfolder name (e.g. Unit 1 Notes)...'
                  : 'Folder name (e.g. Physics, Sem 4, Exam Prep)...'
              }
              className="flex-1 min-w-[160px] rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#D93025]"
            />
            <div className="flex items-center gap-1" aria-label="Folder colour">
              {FOLDER_COLOR_PRESETS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setNewFolderColor(c.hex)}
                  title={c.label}
                  aria-label={`Folder colour ${c.label}`}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    newFolderColor === c.hex
                      ? 'ring-2 ring-offset-1 ring-[#141B29] dark:ring-white scale-110'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{backgroundColor: c.hex}}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold cursor-pointer"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewFolderParentId(null);
                  setNewFolderOpen(false);
                }}
                className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Compact Filter Chips & + New Folder */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {showFilterChips ? (
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                {
                  id: 'all',
                  label: 'All Files',
                  count: groupedAllCount,
                  title:
                    groupedAllCount !== items.length
                      ? `${groupedAllCount} unique files (${items.length} total including versions)`
                      : undefined,
                },
                {
                  id: 'recent',
                  label: 'Recent',
                  count: recentMatchingItems.length,
                },
                ...(showFavorites
                  ? [{id: 'favorites', label: 'Favorites', count: favoritesCount}]
                  : []),
                ...(showConvertedFilter
                  ? [{id: 'converted', label: 'Converted', count: convertedCount}]
                  : []),
              ] as Array<{id: ExplorerChipFilter; label: string; count: number; title?: string}>
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.title}
                onClick={() => {
                  setChip(c.id);
                  if (c.id === 'all') setActiveFolderId(null);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  chip === c.id && !activeFolder
                    ? 'bg-[#162032] dark:bg-slate-700 text-white'
                    : 'text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{c.label}</span>
                <span className="font-mono text-[10px] opacity-80">({c.count})</span>
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={() => {
            setNewFolderParentId(activeFolder && !activeFolder.parentId ? activeFolder.id : null);
            setNewFolderOpen(true);
          }}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D93025] hover:underline cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span>{activeFolder && !activeFolder.parentId ? '+ Subfolder' : '+ New Folder'}</span>
        </button>
      </div>

      {/* Delete Folder Confirmation */}
      {confirmDeleteFolder && (
        <div
          data-confirm-delete-folder="true"
          className="rounded-lg border border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100"
        >
          <span>
            Delete folder <strong>&ldquo;{confirmDeleteFolder.name}&rdquo;</strong>?{' '}
            {confirmDeleteFolder.count > 0
              ? `Its ${confirmDeleteFolder.count} item${confirmDeleteFolder.count === 1 ? '' : 's'} will return safely to All Files / Not in a folder (no files deleted).`
              : 'No files will be deleted.'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onConfirmDeleteFolderChange(null)}
              className="px-2.5 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-200 font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                const target = confirmDeleteFolder;
                onConfirmDeleteFolderChange(null);
                await onDeleteFolder(target.id, target.name);
                if (activeFolderId === target.id) setActiveFolderId(null);
              }}
              className="px-2.5 py-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold cursor-pointer"
            >
              Delete folder
            </button>
          </div>
        </div>
      )}

      {/* Search Across Folders + Sort */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="w-3.5 h-3.5 text-[#5A6578] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] pl-8 pr-7 py-1.5 text-xs focus:outline-none ff-input-focus"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#141B29] dark:hover:text-white ff-clear-btn ff-focus-ring rounded cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        {showSort && (isSearchOrChipMode || activeFolder || unfiledItems.length > 0) && (
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ExplorerSortBy)}
            className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs"
            aria-label="Sort files"
          >
            <option value="date">Sort: Date</option>
            <option value="name">Sort: Name</option>
            {showSize && <option value="size">Sort: Size</option>}
            <option value="type">Sort: Type</option>
          </select>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="rounded-md bg-[#F7F8FA] dark:bg-[#0F141E] border border-[#DDE2EA] dark:border-[#283347] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono tabular-nums font-semibold">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-[11px] text-[#5A6578] hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setMovePopoverKey((prev) =>
                    prev === '__bulk__' ? null : '__bulk__'
                  )
                }
                className="inline-flex items-center gap-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] px-2.5 py-1 hover:border-[#D93025] cursor-pointer font-medium"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Move selected</span>
              </button>
              {movePopoverKey === '__bulk__' &&
                renderMoveMenu(selectedIds, undefined, '__bulk__')}
            </div>
            {renderBulkExtraActions?.(selectedIds, () => setSelectedIds([]))}
          </div>
        </div>
      )}

      {/* VIEW A: SEARCH / FILTER CHIPS ACROSS FOLDERS */}
      {isSearchOrChipMode ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
            <span>
              {q
                ? `Search matches (${displayedItems.length})`
                : `${chip.charAt(0).toUpperCase() + chip.slice(1)} (${displayedItems.length})`}
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setChip('all');
              }}
              className="text-[#D93025] normal-case font-semibold hover:underline cursor-pointer"
            >
              Back to Folders
            </button>
          </div>
          {displayedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD2DD] dark:border-[#283347] p-6 text-center text-xs text-[#5A6578] dark:text-slate-400">
              No matching files found.
            </div>
          ) : (
            <div className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] divide-y divide-[#DDE2EA] dark:divide-[#283347]">
              {groupedDisplayedItems.map((grp) => renderGroupRows(grp, true))}
            </div>
          )}
        </div>
      ) : activeFolder ? (
        /* VIEW B: INSIDE A SPECIFIC FOLDER (Breadcrumb + Back + Subfolders + ONLY this folder's files) */
        <div className="space-y-2.5" data-open-folder-view="true">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111723] px-3 py-2">
            <div className="flex items-center gap-1.5 min-w-0 text-xs flex-wrap">
              <button
                type="button"
                onClick={() => setActiveFolderId(parentOfActive ? parentOfActive.id : null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] hover:border-[#D93025] font-medium cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                className="text-[#5A6578] hover:text-[#D93025] font-medium cursor-pointer"
              >
                Folders
              </button>
              {parentOfActive && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8]" />
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(parentOfActive.id)}
                    className="text-[#5A6578] hover:text-[#D93025] font-medium cursor-pointer truncate max-w-[120px]"
                  >
                    {parentOfActive.name}
                  </button>
                </>
              )}
              <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8]" />
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#141B29] dark:text-slate-100 truncate">
                <FolderOpen
                  className="w-3.5 h-3.5 shrink-0"
                  style={{color: activeFolder.color || '#D93025'}}
                />
                <span>{activeFolder.name}</span>
                <span className="font-mono text-[10.5px] text-[#64748B]">
                  ({directCounts.get(activeFolder.id) ?? 0})
                </span>
              </span>
            </div>
          </div>

          {activeSubfolders.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeSubfolders.map((sub, sIdx) =>
                renderFolderCard(sub, activeSubfolders, sIdx, true)
              )}
            </div>
          )}

          {displayedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD2DD] dark:border-[#283347] p-6 text-center text-xs text-[#5A6578] dark:text-slate-400">
              {emptyLabel}
            </div>
          ) : (
            <div className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] divide-y divide-[#DDE2EA] dark:divide-[#283347]">
              {groupedDisplayedItems.map((grp) => renderGroupRows(grp, false))}
            </div>
          )}
        </div>
      ) : (
        /* VIEW C: DEFAULT FOLDERS-FIRST ROOT (Large folder cards + Separate "Not in a folder" section) */
        <div className="space-y-4">
          {topFolders.length > 0 ? (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Folders ({topFolders.length})
              </div>
              <div
                className={`grid gap-2.5 ${
                  compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {topFolders.map((fld, idx) =>
                  renderFolderCard(fld, topFolders, idx, false)
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#CBD2DD] dark:border-[#283347] p-4 text-center text-xs text-[#5A6578] dark:text-slate-400">
              No folders yet — click <strong>+ New Folder</strong> to organize files by subject or exam.
            </div>
          )}

          {/* Strictly Separate "Not in a folder" Section */}
          <div
            data-unfiled-section="true"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverTarget('__unfiled__');
            }}
            onDragLeave={() => setDragOverTarget(null)}
            onDrop={async (e) => {
              e.preventDefault();
              setDragOverTarget(null);
              const raw = e.dataTransfer.getData('text/folioforge-file-ids');
              const ids = raw ? raw.split(',').filter(Boolean) : [];
              if (ids.length > 0) await onMoveItems(ids, null);
            }}
            className={`space-y-2 rounded-xl transition-colors ${
              dragOverTarget === '__unfiled__'
                ? 'ring-2 ring-[#D93025]/50 bg-[#D93025]/5 p-2'
                : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Not in a folder ({unfiledItems.length})
              </span>
              {groupedUnfiledItems.length > 8 && !showAllUnfiled && (
                <button
                  type="button"
                  onClick={() => setShowAllUnfiled(true)}
                  className="text-[11px] font-semibold text-[#D93025] hover:underline cursor-pointer"
                >
                  Show all ({unfiledItems.length})
                </button>
              )}
            </div>

            {unfiledItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] dark:border-[#243044] py-3 px-3 text-center text-[11px] text-[#64748B] dark:text-slate-400">
                Every file is neatly filed inside a folder.
              </div>
            ) : (
              <div className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                {(showAllUnfiled
                  ? groupedUnfiledItems
                  : groupedUnfiledItems.slice(0, 8)
                ).map((grp) => renderGroupRows(grp, false))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
