import {
  AlertTriangle,
  BookOpen,
  Check,
  Download,
  Keyboard,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  countShortcutCustomizations,
  eventToShortcutCombo,
  findShortcutConflicts,
  formatShortcutTokens,
  getEffectiveShortcutCombo,
  normalizeShortcutCombo,
  SHORTCUT_CATEGORIES,
  SHORTCUT_DEFINITIONS,
  SHORTCUT_PRESETS,
  STATIC_SHORTCUT_NOTES,
  type ShortcutCategory,
  type ShortcutDefinition,
  type ShortcutPresetId,
} from '../engines/shortcutsEngine';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  customShortcuts?: Record<string, string>;
  disabledShortcuts?: string[];
  shortcutPreset?: ShortcutPresetId;
  onChangeShortcuts?: (next: {
    customShortcuts: Record<string, string>;
    disabledShortcuts: string[];
    shortcutPreset?: ShortcutPresetId;
  }) => void;
  onNotify?: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onOpenUserGuide?: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onClose,
  customShortcuts = {},
  disabledShortcuts = [],
  shortcutPreset = 'default',
  onChangeShortcuts,
  onNotify,
  onOpenUserGuide,
}) => {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ShortcutCategory>('all');
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    targetId: string;
    combo: string;
    conflicts: ShortcutDefinition[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modalPresence = useAnimatedPresence(open, {
    exitDurationMs: 150,
    enterDurationMs: 200,
  });

  const customizedCount = useMemo(
    () => countShortcutCustomizations(customShortcuts, disabledShortcuts),
    [customShortcuts, disabledShortcuts]
  );

  // Close with Escape when not actively recording a keybinding
  useEffect(() => {
    if (!open) {
      setRecordingId(null);
      setPendingConflict(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (recordingId) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          setRecordingId(null);
          setPendingConflict(null);
          return;
        }
        const combo = eventToShortcutCombo(e);
        if (!combo) return;

        // Check for conflict with other enabled shortcuts
        const conflicts = findShortcutConflicts(
          combo,
          recordingId,
          customShortcuts,
          disabledShortcuts
        );
        if (conflicts.length > 0) {
          setPendingConflict({targetId: recordingId, combo, conflicts});
          setRecordingId(null);
          return;
        }

        const def = SHORTCUT_DEFINITIONS.find((s) => s.id === recordingId);
        const nextCustom = {...customShortcuts};
        if (def && normalizeShortcutCombo(combo) === normalizeShortcutCombo(def.defaultCombo)) {
          delete nextCustom[recordingId];
        } else {
          nextCustom[recordingId] = combo;
        }
        const nextDisabled = disabledShortcuts.filter((id) => id !== recordingId);
        onChangeShortcuts?.({
          customShortcuts: nextCustom,
          disabledShortcuts: nextDisabled,
          shortcutPreset,
        });
        setRecordingId(null);
        setPendingConflict(null);
        onNotify?.('success', 'Shortcut updated', `${def?.label ?? recordingId} → ${combo}`);
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    open,
    recordingId,
    customShortcuts,
    disabledShortcuts,
    shortcutPreset,
    onChangeShortcuts,
    onClose,
    onNotify,
  ]);

  const filteredDefs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHORTCUT_DEFINITIONS.filter((def) => {
      if (categoryFilter !== 'all' && def.category !== categoryFilter) return false;
      if (!q) return true;
      const combo = getEffectiveShortcutCombo(def.id, customShortcuts).toLowerCase();
      return (
        def.label.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q) ||
        combo.includes(q)
      );
    });
  }, [query, categoryFilter, customShortcuts]);

  const groupedDefs = useMemo(() => {
    const map = new Map<ShortcutCategory, ShortcutDefinition[]>();
    for (const def of filteredDefs) {
      const list = map.get(def.category) ?? [];
      list.push(def);
      map.set(def.category, list);
    }
    return SHORTCUT_CATEGORIES.map((cat) => ({
      title: cat,
      items: map.get(cat) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [filteredDefs]);

  const handleApplyPreset = (presetId: ShortcutPresetId) => {
    const preset = SHORTCUT_PRESETS[presetId];
    onChangeShortcuts?.({
      customShortcuts: {...preset.overrides},
      disabledShortcuts: [...preset.disabled],
      shortcutPreset: presetId,
    });
    setPendingConflict(null);
    setRecordingId(null);
    onNotify?.('info', `Applied "${preset.label}" shortcuts`, preset.description);
  };

  const handleResetOne = (def: ShortcutDefinition) => {
    const nextCustom = {...customShortcuts};
    delete nextCustom[def.id];
    const nextDisabled = disabledShortcuts.filter((id) => id !== def.id);
    onChangeShortcuts?.({
      customShortcuts: nextCustom,
      disabledShortcuts: nextDisabled,
      shortcutPreset,
    });
    setPendingConflict(null);
  };

  const handleToggleEnabled = (id: string) => {
    const isOff = disabledShortcuts.includes(id);
    const nextDisabled = isOff
      ? disabledShortcuts.filter((x) => x !== id)
      : [...disabledShortcuts, id];
    onChangeShortcuts?.({
      customShortcuts,
      disabledShortcuts: nextDisabled,
      shortcutPreset,
    });
  };

  const handleResolveConflictSwap = () => {
    if (!pendingConflict) return;
    const {targetId, combo, conflicts} = pendingConflict;
    const prevCombo = getEffectiveShortcutCombo(targetId, customShortcuts);
    const nextCustom = {...customShortcuts};
    const nextDisabled = disabledShortcuts.filter((id) => id !== targetId);

    // Assign new combo to target
    const targetDef = SHORTCUT_DEFINITIONS.find((s) => s.id === targetId);
    if (targetDef && normalizeShortcutCombo(combo) === normalizeShortcutCombo(targetDef.defaultCombo)) {
      delete nextCustom[targetId];
    } else {
      nextCustom[targetId] = combo;
    }

    // Reassign first conflicting action to target's previous combo; disable any extras
    conflicts.forEach((c, idx) => {
      if (idx === 0 && prevCombo) {
        if (normalizeShortcutCombo(prevCombo) === normalizeShortcutCombo(c.defaultCombo)) {
          delete nextCustom[c.id];
        } else {
          nextCustom[c.id] = prevCombo;
        }
      } else if (!nextDisabled.includes(c.id)) {
        nextDisabled.push(c.id);
      }
    });

    onChangeShortcuts?.({
      customShortcuts: nextCustom,
      disabledShortcuts: nextDisabled,
      shortcutPreset,
    });
    setPendingConflict(null);
    onNotify?.('success', 'Shortcuts swapped', `Assigned ${combo} to ${targetDef?.label ?? targetId}`);
  };

  const handleResolveConflictOverride = () => {
    if (!pendingConflict) return;
    const {targetId, combo, conflicts} = pendingConflict;
    const nextCustom = {...customShortcuts};
    const nextDisabled = new Set(disabledShortcuts);
    nextDisabled.delete(targetId);

    const targetDef = SHORTCUT_DEFINITIONS.find((s) => s.id === targetId);
    if (targetDef && normalizeShortcutCombo(combo) === normalizeShortcutCombo(targetDef.defaultCombo)) {
      delete nextCustom[targetId];
    } else {
      nextCustom[targetId] = combo;
    }
    conflicts.forEach((c) => nextDisabled.add(c.id));

    onChangeShortcuts?.({
      customShortcuts: nextCustom,
      disabledShortcuts: Array.from(nextDisabled),
      shortcutPreset,
    });
    setPendingConflict(null);
    onNotify?.('success', 'Shortcut reassigned', `Disabled conflicting shortcut(s)`);
  };

  const handleExportJson = () => {
    const payload = {
      type: 'folioforge-shortcuts',
      version: 1,
      exportedAt: new Date().toISOString(),
      shortcutPreset,
      customShortcuts,
      disabledShortcuts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'folioforge-shortcuts.json';
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'Exported shortcuts JSON');
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        customShortcuts?: Record<string, unknown>;
        disabledShortcuts?: unknown[];
        shortcutPreset?: string;
      };
      const nextCustom: Record<string, string> = {};
      if (parsed.customShortcuts && typeof parsed.customShortcuts === 'object') {
        for (const [k, v] of Object.entries(parsed.customShortcuts)) {
          if (typeof v === 'string' && SHORTCUT_DEFINITIONS.some((d) => d.id === k)) {
            const norm = normalizeShortcutCombo(v);
            if (norm) nextCustom[k] = norm;
          }
        }
      }
      const nextDisabled = Array.isArray(parsed.disabledShortcuts)
        ? parsed.disabledShortcuts.filter(
            (id): id is string =>
              typeof id === 'string' && SHORTCUT_DEFINITIONS.some((d) => d.id === id)
          )
        : [];
      const nextPreset: ShortcutPresetId =
        parsed.shortcutPreset === 'office' || parsed.shortcutPreset === 'minimal'
          ? parsed.shortcutPreset
          : 'default';
      onChangeShortcuts?.({
        customShortcuts: nextCustom,
        disabledShortcuts: nextDisabled,
        shortcutPreset: nextPreset,
      });
      onNotify?.('success', 'Shortcuts imported', 'Your custom keybindings are active.');
    } catch {
      onNotify?.('error', 'Could not import shortcuts JSON', 'Choose a valid FolioForge shortcuts file.');
    }
  };

  if (!modalPresence.isMounted) return null;

  return (
    <div
      data-shortcuts-modal="true"
      className={`fixed inset-0 z-[85] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 ${
        modalPresence.isExiting ? 'ff-modal-backdrop-exit' : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-3xl max-h-[88vh] rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Keyboard className="w-4 h-4 text-[#D93025] shrink-0" />
            <div className="min-w-0">
              <h2
                className="text-sm font-semibold text-[#141B29] dark:text-slate-100 leading-tight truncate"
                style={{fontFamily: 'var(--font-display)'}}
              >
                Keyboard Shortcuts &amp; Keybindings
              </h2>
              <p className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                Click any key chip to rebind it. Toggle switches to enable or disable.
                {customizedCount > 0 ? ` · ${customizedCount} customized` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                void handleImportJson(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {onOpenUserGuide && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUserGuide();
                }}
                className="px-2 py-1 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium inline-flex items-center gap-1 text-[#475569] dark:text-slate-200 hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                title="Open User Guide"
              >
                <BookOpen className="w-3 h-3" />
                <span className="hidden sm:inline">Guide</span>
              </button>
            )}
            {onChangeShortcuts && (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2 py-1 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium inline-flex items-center gap-1 text-[#475569] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Import shortcuts JSON"
                >
                  <Upload className="w-3 h-3" />
                  <span className="hidden sm:inline">Import</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="px-2 py-1 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium inline-flex items-center gap-1 text-[#475569] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Export shortcuts JSON"
                >
                  <Download className="w-3 h-3" />
                  <span className="hidden sm:inline">Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('default')}
                  disabled={customizedCount === 0 && shortcutPreset === 'default'}
                  className="px-2 py-1 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium inline-flex items-center gap-1 text-[#475569] dark:text-slate-200 hover:border-[#D93025] hover:text-[#D93025] disabled:opacity-40 cursor-pointer"
                  title="Reset all shortcuts to defaults"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">Reset all</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Keyboard Shortcuts"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Presets + Category Filter */}
        <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search action or key (e.g. zoom, Ctrl+S, highlighter)…"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
              />
            </div>

            {onChangeShortcuts && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                  Preset:
                </span>
                <select
                  aria-label="Shortcut preset"
                  value={shortcutPreset}
                  onChange={(e) => handleApplyPreset(e.target.value as ShortcutPresetId)}
                  className="px-2 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] text-xs text-[#141B29] dark:text-slate-100 cursor-pointer"
                >
                  {(Object.keys(SHORTCUT_PRESETS) as ShortcutPresetId[]).map((pid) => (
                    <option key={pid} value={pid}>
                      {SHORTCUT_PRESETS[pid].label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {(['all', ...SHORTCUT_CATEGORIES] as Array<'all' | ShortcutCategory>).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D93025] text-white'
                      : 'bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300 hover:border-[#94A3B8]'
                  }`}
                >
                  {cat === 'all' ? 'All' : cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Conflict resolution banner */}
        {pendingConflict && (
          <div className="mx-4 mt-3 rounded-xl border border-amber-400/80 bg-amber-50 dark:bg-amber-950/35 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-start gap-2 text-amber-950 dark:text-amber-100 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">
                  <kbd className="px-1 py-0.5 rounded bg-white dark:bg-[#1B2435] border border-amber-300 font-mono text-[10.5px]">
                    {pendingConflict.combo}
                  </kbd>{' '}
                  is already used by{' '}
                  {pendingConflict.conflicts.map((c) => `"${c.label}"`).join(', ')}.
                </div>
                <div className="text-[11px] opacity-80">
                  Swap keys with the existing action, disable the conflicting action, or cancel.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleResolveConflictSwap}
                className="px-2.5 py-1 rounded-lg bg-[#D93025] text-white text-[11px] font-semibold cursor-pointer"
              >
                Swap Keys
              </button>
              <button
                type="button"
                onClick={handleResolveConflictOverride}
                className="px-2.5 py-1 rounded-lg border border-amber-400 bg-white dark:bg-[#18202F] text-[11px] font-medium cursor-pointer"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={() => setPendingConflict(null)}
                className="px-2 py-1 rounded-lg text-[11px] text-[#5A6578] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {groupedDefs.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] dark:text-slate-400">
              No shortcuts match “{query}”.
            </div>
          ) : (
            groupedDefs.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                  {group.title}
                </div>
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044] bg-[#F8FAFC]/60 dark:bg-[#101622]/70">
                  {group.items.map((def) => {
                    const effective = getEffectiveShortcutCombo(def.id, customShortcuts);
                    const tokens = formatShortcutTokens(effective);
                    const isDisabled = disabledShortcuts.includes(def.id);
                    const isCustom =
                      Boolean(customShortcuts[def.id]) &&
                      normalizeShortcutCombo(customShortcuts[def.id]) !==
                        normalizeShortcutCombo(def.defaultCombo);
                    const isRecording = recordingId === def.id;

                    return (
                      <div
                        key={def.id}
                        data-shortcut-row={def.id}
                        className={`px-3 py-2 flex items-center justify-between gap-3 text-xs transition-colors ${
                          isRecording
                            ? 'bg-[#D93025]/8 dark:bg-[#D93025]/15'
                            : isDisabled
                              ? 'opacity-55'
                              : ''
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {onChangeShortcuts && (
                            <input
                              type="checkbox"
                              checked={!isDisabled}
                              onChange={() => handleToggleEnabled(def.id)}
                              className="mt-0.5 h-3.5 w-3.5 accent-[#D93025] cursor-pointer shrink-0"
                              aria-label={`Enable shortcut for ${def.label}`}
                              title={isDisabled ? 'Shortcut disabled — click to enable' : 'Shortcut enabled — click to disable'}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-[#141B29] dark:text-slate-200 font-medium flex flex-wrap items-center gap-1.5">
                              <span>{def.label}</span>
                              {isCustom && (
                                <span className="text-[9.5px] font-semibold uppercase tracking-wide px-1.5 py-0.2 rounded bg-[#D93025]/12 text-[#D93025]">
                                  Custom
                                </span>
                              )}
                              {isDisabled && (
                                <span className="text-[9.5px] font-semibold uppercase tracking-wide px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-[#475569] dark:text-slate-300">
                                  Off
                                </span>
                              )}
                            </div>
                            {def.hint && (
                              <div className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                                {def.hint}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {(isCustom || isDisabled) && onChangeShortcuts && (
                            <button
                              type="button"
                              onClick={() => handleResetOne(def)}
                              className="p-1 rounded text-[#64748B] hover:text-[#D93025] hover:bg-slate-200/70 dark:hover:bg-slate-700/70 cursor-pointer"
                              title={`Reset to default (${def.defaultCombo})`}
                              aria-label={`Reset ${def.label} to default`}
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={!onChangeShortcuts}
                            onClick={() => {
                              setPendingConflict(null);
                              setRecordingId(isRecording ? null : def.id);
                            }}
                            data-shortcut-bind-btn={def.id}
                            className={`px-2 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1 transition-all cursor-pointer disabled:cursor-default ${
                              isRecording
                                ? 'border-[#D93025] bg-[#D93025] text-white shadow-sm animate-pulse'
                                : 'border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#1B2435] hover:border-[#D93025] text-[#141B29] dark:text-slate-100'
                            }`}
                            title={
                              onChangeShortcuts
                                ? isRecording
                                  ? 'Press any key combo (Esc to cancel)'
                                  : 'Click to change shortcut'
                                : undefined
                            }
                          >
                            {isRecording ? (
                              <span className="font-semibold">Press keys…</span>
                            ) : (
                              tokens.map((k, idx) => (
                                <React.Fragment key={`${def.id}-${k}-${idx}`}>
                                  {idx > 0 && (
                                    <span className="text-[10px] text-[#64748B]">+</span>
                                  )}
                                  <kbd className="font-mono text-[10.5px] font-semibold">
                                    {k}
                                  </kbd>
                                </React.Fragment>
                              ))
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}

          {/* Built-in editor / system gesture notes */}
          {categoryFilter === 'all' && !query.trim() && (
            <div className="space-y-1.5 pt-2">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                Built-in Editor &amp; Pointer Gestures (Always On)
              </div>
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044] bg-[#F8FAFC]/40 dark:bg-[#101622]/40">
                {STATIC_SHORTCUT_NOTES.map((item) => (
                  <div
                    key={item.label}
                    className="px-3 py-1.5 flex items-center justify-between gap-3 text-[11px]"
                  >
                    <span className="text-[#475569] dark:text-slate-300">{item.label}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={`${item.label}-${k}-${idx}`}>
                          {idx > 0 && <span className="text-[9.5px] text-[#64748B]">+</span>}
                          <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1B2435] border border-[#CBD5E1] dark:border-[#334155] font-mono text-[10px] text-[#475569] dark:text-slate-200">
                            {k}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6578] dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Changes save automatically to this device (100% offline).</span>
          </span>
          <span className="font-mono">
            {recordingId ? 'Press Esc to cancel recording' : 'Esc to close'}
          </span>
        </div>
      </div>
    </div>
  );
};
