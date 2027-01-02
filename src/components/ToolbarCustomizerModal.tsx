import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  COPY_BAR_ITEMS,
  FILE_BAR_ITEMS,
  getDefaultTopBarPrefs,
  moveIdByDelta,
  reorderIds,
  toggleHiddenId,
  type CopyBarItemId,
  type FileBarItemId,
  type TopBarItemMeta,
  type TopBarPrefs,
} from '../engines/topBarPrefsEngine';

interface ToolbarCustomizerModalProps {
  open: boolean;
  prefs: TopBarPrefs;
  onChange: (next: TopBarPrefs) => void;
  onClose: () => void;
}

interface DraggableSectionProps<T extends string> {
  title: string;
  subtitle: string;
  order: T[];
  hidden: T[];
  metaById: Map<T, TopBarItemMeta<T>>;
  onReorder: (fromId: T, toId: T) => void;
  onMove: (id: T, delta: -1 | 1) => void;
  onToggleHidden: (id: T) => void;
}

function DraggableSection<T extends string>({
  title,
  subtitle,
  order,
  hidden,
  metaById,
  onReorder,
  onMove,
  onToggleHidden,
}: DraggableSectionProps<T>) {
  const [draggingId, setDraggingId] = useState<T | null>(null);
  const [overId, setOverId] = useState<T | null>(null);
  const hiddenSet = useMemo(() => new Set(hidden), [hidden]);

  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-[13px] font-semibold text-[#141B29] dark:text-slate-100">
          {title}
        </h3>
        <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
          {subtitle}
        </p>
      </div>

      {/* Live preview strip */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#2E3C54] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 py-2 min-h-[38px]">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[#64748B] dark:text-slate-400 mr-1">
          Preview:
        </span>
        {order.filter((id) => !hiddenSet.has(id)).length === 0 ? (
          <span className="text-[11px] italic text-[#64748B] dark:text-slate-500">
            All items hidden
          </span>
        ) : (
          order
            .filter((id) => !hiddenSet.has(id))
            .map((id) => (
              <span
                key={id}
                className="rounded border border-[#CBD5E1] dark:border-[#2A364B] bg-white dark:bg-[#18202F] px-2 py-0.5 text-[11px] font-medium text-[#141B29] dark:text-slate-200 whitespace-nowrap"
              >
                {metaById.get(id)?.label ?? id}
              </span>
            ))
        )}
      </div>

      {/* Reorderable list */}
      <div className="divide-y divide-[#E2E8F0] dark:divide-[#243044] rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] overflow-hidden">
        {order.map((id, idx) => {
          const meta = metaById.get(id);
          if (!meta) return null;
          const isHidden = hiddenSet.has(id);
          const isOver = overId === id && draggingId !== null && draggingId !== id;
          return (
            <div
              key={id}
              draggable
              onDragStart={(e) => {
                setDraggingId(id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (overId !== id) setOverId(id);
              }}
              onDragLeave={() => {
                if (overId === id) setOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = draggingId ?? (e.dataTransfer.getData('text/plain') as T);
                if (droppedId && droppedId !== id) {
                  onReorder(droppedId, id);
                }
                setDraggingId(null);
                setOverId(null);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setOverId(null);
              }}
              className={`flex items-center gap-2.5 px-3 py-2 transition-colors ${
                draggingId === id ? 'opacity-50' : 'opacity-100'
              } ${
                isOver
                  ? 'bg-[#D93025]/8 ring-1 ring-inset ring-[#D93025]/50'
                  : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1B2434]'
              }`}
            >
              <span
                className="text-[#94A3B8] dark:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                title="Drag to reorder"
                aria-hidden="true"
              >
                <GripVertical className="w-4 h-4" />
              </span>

              <div className="min-w-0 flex-1">
                <div
                  className={`text-xs font-medium truncate ${
                    isHidden
                      ? 'line-through text-[#94A3B8] dark:text-slate-500'
                      : 'text-[#141B29] dark:text-slate-100'
                  }`}
                >
                  {meta.label}
                </div>
                <div className="text-[10.5px] text-[#64748B] dark:text-slate-400 truncate">
                  {meta.description}
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => onMove(id, -1)}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  title="Move up"
                  aria-label={`Move ${meta.label} up`}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === order.length - 1}
                  onClick={() => onMove(id, 1)}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  title="Move down"
                  aria-label={`Move ${meta.label} down`}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleHidden(id)}
                  aria-pressed={!isHidden}
                  className={`h-7 px-2 inline-flex items-center gap-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    isHidden
                      ? 'border-[#E2E8F0] dark:border-[#2A364B] text-[#64748B] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  }`}
                  title={isHidden ? `Show ${meta.label}` : `Hide ${meta.label}`}
                >
                  {isHidden ? (
                    <>
                      <EyeOff className="w-3 h-3" />
                      <span>Hidden</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3" />
                      <span>Shown</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export const ToolbarCustomizerModal: React.FC<ToolbarCustomizerModalProps> = ({
  open,
  prefs,
  onChange,
  onClose,
}) => {
  const modalPresence = useAnimatedPresence(open, {
    exitDurationMs: 150,
    enterDurationMs: 200,
  });
  const copyMetaMap = useMemo(
    () => new Map<CopyBarItemId, TopBarItemMeta<CopyBarItemId>>(COPY_BAR_ITEMS.map((m) => [m.id, m])),
    []
  );
  const fileMetaMap = useMemo(
    () => new Map<FileBarItemId, TopBarItemMeta<FileBarItemId>>(FILE_BAR_ITEMS.map((m) => [m.id, m])),
    []
  );

  if (!modalPresence.isMounted) return null;

  return (
    <div
      className={`fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-3 sm:p-6 backdrop-blur-[2px] ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="toolbar-customizer-title"
    >
      <div
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] dark:border-[#243044] bg-[#FDFCF8] dark:bg-[#111722] shadow-2xl text-[#141B29] dark:text-slate-100 ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#243044] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-[#D93025] shrink-0" />
            <div className="min-w-0">
              <h2
                id="toolbar-customizer-title"
                className="text-sm font-bold tracking-tight truncate"
              >
                Customize Top Toolbars
              </h2>
              <p className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                Drag items to reorder or toggle visibility. Use arrows on touch screens.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close toolbar customizer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          <DraggableSection
            title="Document Copy Bar"
            subtitle="Controls Original copy, My copy, Saved copy status, and the Copy menu in the top tab strip."
            order={prefs.copyBarOrder}
            hidden={prefs.copyBarHidden}
            metaById={copyMetaMap}
            onReorder={(fromId, toId) =>
              onChange({
                ...prefs,
                copyBarOrder: reorderIds(prefs.copyBarOrder, fromId, toId),
              })
            }
            onMove={(id, delta) =>
              onChange({
                ...prefs,
                copyBarOrder: moveIdByDelta(prefs.copyBarOrder, id, delta),
              })
            }
            onToggleHidden={(id) =>
              onChange({
                ...prefs,
                copyBarHidden: toggleHiddenId(prefs.copyBarHidden, id),
              })
            }
          />

          <DraggableSection
            title="White Top Toolbar"
            subtitle="Controls Files, Import PDF, Download, Save to Library, Print, Undo, Redo, and the Customize shortcut."
            order={prefs.fileBarOrder}
            hidden={prefs.fileBarHidden}
            metaById={fileMetaMap}
            onReorder={(fromId, toId) =>
              onChange({
                ...prefs,
                fileBarOrder: reorderIds(prefs.fileBarOrder, fromId, toId),
              })
            }
            onMove={(id, delta) =>
              onChange({
                ...prefs,
                fileBarOrder: moveIdByDelta(prefs.fileBarOrder, id, delta),
              })
            }
            onToggleHidden={(id) =>
              onChange({
                ...prefs,
                fileBarHidden: toggleHiddenId(prefs.fileBarHidden, id),
              })
            }
          />

          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
            Changes save automatically on this device. Even if you hide the Customize button, you can always reopen this panel from the <span className="font-medium text-[#141B29] dark:text-slate-200">More</span> menu.
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] dark:border-[#243044] px-5 py-3 bg-[#F8FAFC] dark:bg-[#0F141E] shrink-0">
          <button
            type="button"
            onClick={() => onChange(getDefaultTopBarPrefs())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#2A364B] bg-white dark:bg-[#151C28] px-3 py-1.5 text-xs font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to default</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#D93025] hover:bg-[#B9261C] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
