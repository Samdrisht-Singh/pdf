import {
  Clock,
  CornerDownLeft,
  Info,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  loadToolFinderUsage,
  recordToolFinderUse,
  searchTools,
  TOOL_CATEGORIES,
  type ToolCategory,
  type ToolFinderItem,
  type ToolSearchMatch,
} from '../engines/toolFinderEngine';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';

interface ToolFinderModalProps {
  open: boolean;
  onClose: () => void;
  hasActivePdf: boolean;
  onRunTool: (toolId: string) => void;
  onOpenShortcuts?: () => void;
  onOpenUserGuide?: () => void;
}

export const ToolFinderModal: React.FC<ToolFinderModalProps> = ({
  open,
  onClose,
  hasActivePdf,
  onRunTool,
  onOpenShortcuts,
  onOpenUserGuide,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState<'All' | ToolCategory>('All');
  const [explainOpenId, setExplainOpenId] = useState<string | null>(null);
  const [usage, setUsage] = useState(() => loadToolFinderUsage());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const modalPresence = useAnimatedPresence(open, {
    exitDurationMs: 150,
    enterDurationMs: 200,
  });

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setActiveCategory('All');
    setExplainOpenId(null);
    setUsage(loadToolFinderUsage());
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  const matches = useMemo(() => {
    const raw = searchTools(query, hasActivePdf, usage);
    if (activeCategory === 'All') return raw;
    return raw.filter((m) => m.tool.category === activeCategory);
  }, [query, hasActivePdf, usage, activeCategory]);

  const recentMatches = useMemo(() => {
    if (query.trim().length > 0 || activeCategory !== 'All') return [];
    const byId = new Map(matches.map((m) => [m.tool.id, m]));
    return usage.recentIds
      .map((id) => byId.get(id))
      .filter((m): m is ToolSearchMatch => Boolean(m));
  }, [matches, query, usage.recentIds, activeCategory]);

  const popularMatches = useMemo(() => {
    if (query.trim().length > 0 || activeCategory !== 'All') return [];
    const recentSet = new Set(recentMatches.map((m) => m.tool.id));
    return matches
      .filter((m) => !recentSet.has(m.tool.id) && (m.tool.popular || (usage.counts[m.tool.id] ?? 0) > 0))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [matches, query, recentMatches, usage.counts, activeCategory]);

  const isSearching = query.trim().length > 0;

  // Grouped display list for browse view (empty query)
  const groupedByCategory = useMemo(() => {
    if (isSearching) return [];
    return TOOL_CATEGORIES.map((cat) => ({
      category: cat,
      items: matches.filter((m) => m.tool.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [matches, isSearching]);

  // Flat keyboard navigation list matching the exact rendered order
  const flatItems = useMemo(() => {
    if (isSearching) {
      return matches;
    }
    const seen = new Set<string>();
    const out: ToolSearchMatch[] = [];
    const push = (m: ToolSearchMatch) => {
      if (seen.has(m.tool.id)) return;
      seen.add(m.tool.id);
      out.push(m);
    };
    recentMatches.forEach(push);
    popularMatches.forEach(push);
    groupedByCategory.forEach((g) => g.items.forEach(push));
    return out;
  }, [isSearching, matches, recentMatches, popularMatches, groupedByCategory]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, activeCategory]);

  if (!modalPresence.isMounted) return null;

  const executeMatch = (m: ToolSearchMatch) => {
    if (m.disabled) return;
    const nextUsage = recordToolFinderUse(m.tool.id);
    setUsage(nextUsage);
    onClose();
    onRunTool(m.tool.id);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatItems.length > 0) {
        setSelectedIndex((i) => (i + 1) % flatItems.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatItems.length > 0) {
        setSelectedIndex((i) => (i - 1 + flatItems.length) % flatItems.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatItems[selectedIndex];
      if (target && !target.disabled) {
        executeMatch(target);
      }
    }
  };

  const renderRow = (m: ToolSearchMatch, keyPrefix: string) => {
    const idx = flatItems.findIndex((x) => x.tool.id === m.tool.id);
    const isSel = idx === selectedIndex;
    const showExplain = explainOpenId === m.tool.id;
    const t: ToolFinderItem = m.tool;

    return (
      <div
        key={`${keyPrefix}-${t.id}`}
        onMouseEnter={() => {
          if (idx >= 0) setSelectedIndex(idx);
        }}
        className={`rounded-lg border px-2.5 py-2 transition-colors ${
          m.disabled
            ? 'border-transparent opacity-55 cursor-not-allowed'
            : isSel
              ? 'border-[#D93025]/50 bg-[#D93025]/[0.07] dark:bg-[#D93025]/15 cursor-pointer'
              : 'border-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800/70 cursor-pointer'
        }`}
        onClick={() => executeMatch(m)}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                {t.name}
              </span>
              <span className="text-[10px] text-[#5A6578] dark:text-slate-400">
                {t.location}
              </span>
              {m.disabled && m.disabledReason && (
                <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                  ({m.disabledReason})
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#5A6578] dark:text-slate-300 mt-0.5 leading-snug">
              {t.description}
            </p>
            {showExplain && (
              <p className="mt-1 text-[10.5px] text-[#141B29] dark:text-slate-200 bg-slate-100 dark:bg-[#0F141E] rounded px-2 py-1 border border-slate-200 dark:border-slate-700">
                <strong>Explain this tool:</strong> {t.explain}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {t.shortcut && (
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 font-mono text-[10px] text-[#475569] dark:text-slate-300">
                {t.shortcut}
              </kbd>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExplainOpenId((v) => (v === t.id ? null : t.id));
              }}
              className={`p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer ${
                showExplain ? 'text-[#D93025]' : 'text-slate-400'
              }`}
              title="Explain this tool"
              aria-label={`Explain ${t.name}`}
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`fixed inset-0 z-[70] bg-black/45 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-3 pb-4 ${
        modalPresence.isExiting ? 'ff-modal-backdrop-exit' : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="Find a tool"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-xl max-h-[78vh] rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044]">
          <Search className="w-4 h-4 text-[#D93025] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a tool, setting, or action… (e.g. marker, laser, rang, dark, sync)"
            className="flex-1 min-w-0 bg-transparent text-sm text-[#141B29] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            aria-label="Search tools"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-1 cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close Find a tool"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1 px-3 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] overflow-x-auto no-scrollbar shrink-0">
          {(['All', ...TOOL_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                activeCategory === cat
                  ? 'bg-[#141B29] text-white dark:bg-[#D93025]'
                  : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Results Area */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3 min-h-0">
          {flatItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5A6578] dark:text-slate-400">
              No matching tools for “{query}”. Try words like{' '}
              <strong>highlighter</strong>, <strong>laser</strong>,{' '}
              <strong>notes</strong>, <strong>dark</strong>, or{' '}
              <strong>rang</strong>.
            </div>
          ) : isSearching ? (
                <div className="space-y-1">
                  <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                    Best matches ({matches.length})
                  </div>
                  {matches.map((m) => renderRow(m, 'best'))}
                </div>
              ) : (
                <>
                  {recentMatches.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                        <Clock className="w-3 h-3" />
                        <span>Recent tools</span>
                      </div>
                      {recentMatches.map((m) => renderRow(m, 'rec'))}
                    </div>
                  )}

                  {popularMatches.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                        <Sparkles className="w-3 h-3 text-[#D93025]" />
                        <span>Popular for you</span>
                      </div>
                      {popularMatches.map((m) => renderRow(m, 'pop'))}
                    </div>
                  )}

                  {groupedByCategory.map(({category, items}) => (
                    <div key={category} className="space-y-1">
                      <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                        {category} ({items.length})
                      </div>
                      {items.map((m) => renderRow(m, `cat-${category}`))}
                    </div>
                  ))}
                </>
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-3.5 py-2 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex items-center justify-between text-[10.5px] text-[#5A6578] dark:text-slate-400 shrink-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="w-3 h-3" />
              Enter to run
            </span>
            <span>·</span>
            <span>↑↓ Navigate</span>
            <span>·</span>
            <span>Esc Close</span>
          </div>
          <div className="flex items-center gap-2">
            {onOpenUserGuide && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUserGuide();
                }}
                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-[#141B29] dark:text-slate-200 hover:border-[#D93025]/50 cursor-pointer"
              >
                User Guide
              </button>
            )}
            {onOpenShortcuts && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShortcuts();
                }}
                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-[#141B29] dark:text-slate-200 hover:border-[#D93025]/50 cursor-pointer"
              >
                ? Shortcuts
              </button>
            )}
            <span className="font-mono text-[10px]">Offline · Ctrl+K</span>
          </div>
        </div>
      </div>
    </div>
  );
};
