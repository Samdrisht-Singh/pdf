import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  FileText,
  Frame,
  Highlighter,
  Layers,
  Palette,
  PenLine,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import React, {useState} from 'react';
import {
  ACCESSORY_ITEMS,
  BORDER_STYLES,
  BUILT_IN_STUDIO_PRESETS,
  CORNER_ORNAMENTS,
  DEFAULT_STUDIO_CONFIG,
  HEADING_DECOR_STYLES,
  HIGHLIGHTER_TYPES,
  LAYOUT_PRESETS,
  PAGE_SIZE_PRESETS,
  PAPER_MATERIALS,
  PEN_TYPES,
  RIBBON_STYLES,
  SPECIAL_INK_STYLES,
  STATIONERY_ELEMENT_GROUPS,
  STUDIO_HIGHLIGHTER_COLORS,
  cloneStudioConfig,
  createCustomStudioTheme,
  loadCustomStudioThemes,
  resolveSpiralPalette,
  resolveStudioConfig,
  saveCustomStudioThemes,
  type StudioThemePreset,
} from '../engines/notebookStudioEngine';
import type {
  BindingPosition,
  CoverBindingStyle,
  NotebookBookmark,
  NotebookCustomTheme,
  NotebookStudioConfig,
  PaperEdgeStyle,
  SpiralMaterial,
  SpiralType,
  StudioDecorationItem,
  StylusSettings,
} from '../types/document';
import {useLicense} from '../context/LicenseContext';
import {ProBadge} from './ProBadge';

type StudioSectionId =
  | 'binding'
  | 'paper'
  | 'layout'
  | 'pen'
  | 'highlighter'
  | 'elements'
  | 'headingBorder'
  | 'ribbon'
  | 'themes'
  | 'advanced';

interface NotebookStudioSidebarProps {
  theme: NotebookCustomTheme;
  currentPage: number;
  bookmarks: NotebookBookmark[];
  stylusSettings?: StylusSettings;
  canUndo: boolean;
  canRedo: boolean;
  comparingOriginal: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleCompare: () => void;
  onPatchTheme: (patch: Partial<NotebookCustomTheme>) => void;
  onUpdateStudio: (next: NotebookStudioConfig, recordUndo?: boolean) => void;
  onPatchStylusSettings?: (patch: Partial<StylusSettings>) => void;
  onAddDecoration: (item: Omit<StudioDecorationItem, 'id' | 'createdAt'>) => void;
  onJumpToPage: (pageNumber: number) => void;
  onResetAll: () => void;
  onSetAsDefault?: () => void;
  onFactoryReset?: () => void;
  hasUserDefault?: boolean;
  onCancel: () => void;
  onSave: () => void;
  onNotify?: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}> = ({label, value, min, max, step = 1, unit = '', format, onChange}) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-slate-300">
      <span>{label}</span>
      <span className="font-mono tabular-nums text-[10.5px] text-[#141B29] dark:text-slate-100">
        {format ? format(value) : `${Number.isInteger(step) ? Math.round(value) : value.toFixed(1)}${unit}`}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 accent-[#D93025] cursor-pointer"
    />
  </label>
);

const ColorRow: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({label, value, onChange}) => (
  <label className="flex items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-slate-300">
    <span>{label}</span>
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-[10px] uppercase text-[#64748B] dark:text-slate-400">
        {value}
      </span>
      <input
        type="color"
        value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#334155'}
        onChange={(e) => onChange(e.target.value)}
        className="w-6 h-5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-transparent cursor-pointer p-0"
      />
    </span>
  </label>
);

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({label, checked, onChange}) => (
  <label className="flex items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-slate-300 cursor-pointer py-0.5">
    <span>{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-3.5 h-3.5 accent-[#D93025] cursor-pointer"
    />
  </label>
);

const HeadingShapeIcon: React.FC<{styleId: string; color: string}> = ({styleId, color}) => (
  <svg width="24" height="16" viewBox="0 0 24 16" className="shrink-0">
    {styleId === 'cloud' && (
      <path d="M5 12 H19 A3.2 3.2 0 0 0 18.8 5.8 A4.2 4.2 0 0 0 11 4.2 A3.6 3.6 0 0 0 5.5 6.4 A2.9 2.9 0 0 0 5 12 Z" fill="none" stroke={color} strokeWidth="1.4" strokeDasharray="2 1.2" />
    )}
    {styleId === 'rounded' && (
      <rect x="2" y="2.5" width="20" height="11" rx="4.5" fill="none" stroke={color} strokeWidth="1.5" />
    )}
    {styleId === 'double-line' && (
      <>
        <rect x="2" y="2.5" width="20" height="11" rx="1.5" fill="none" stroke={color} strokeWidth="1.1" />
        <rect x="4" y="4.5" width="16" height="7" rx="1" fill="none" stroke={color} strokeWidth="0.9" />
      </>
    )}
    {styleId === 'wavy' && (
      <path d="M2 8 Q5 3, 8 8 T14 8 T20 8 L22 6" fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
    )}
    {styleId === 'ribbon' && (
      <path d="M1.5 3.5 H22.5 L20 8 L22.5 12.5 H1.5 L4 8 Z" fill={`${color}22`} stroke={color} strokeWidth="1.2" />
    )}
    {styleId === 'floral' && (
      <>
        <rect x="2.5" y="2.5" width="19" height="11" rx="4" fill="none" stroke={color} strokeWidth="1.2" strokeDasharray="1.5 2" />
        <circle cx="3" cy="3" r="1.4" fill={color} />
        <circle cx="21" cy="13" r="1.4" fill={color} />
      </>
    )}
    {styleId === 'dashed' && (
      <rect x="2" y="2.5" width="20" height="11" rx="2" fill="none" stroke={color} strokeWidth="1.4" strokeDasharray="3 2" />
    )}
    {styleId === 'dotted' && (
      <rect x="2" y="2.5" width="20" height="11" rx="2" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="1 2.2" />
    )}
    {styleId === 'label' && (
      <rect x="2" y="2.5" width="20" height="11" rx="1" fill={`${color}16`} stroke={color} strokeWidth="1.3" />
    )}
    {styleId === 'vintage' && (
      <>
        <rect x="2" y="2.5" width="20" height="11" fill="none" stroke={color} strokeWidth="1.2" />
        <path d="M2 5.5 H5 V2.5 M19 2.5 V5.5 H22 M2 10.5 H5 V13.5 M19 13.5 V10.5 H22" fill="none" stroke={color} strokeWidth="1.1" />
      </>
    )}
    {styleId === 'speech' && (
      <path d="M3 2.5 H21 A1.5 1.5 0 0 1 22.5 4 V10 A1.5 1.5 0 0 1 21 11.5 H8 L4 14.5 V11.5 H3 A1.5 1.5 0 0 1 1.5 10 V4 A1.5 1.5 0 0 1 3 2.5 Z" fill="none" stroke={color} strokeWidth="1.3" />
    )}
    {styleId === 'hand-drawn' && (
      <path d="M2.5 4 Q12 1.8, 21.5 3.4 Q22.4 8, 21 12.6 Q12 14.2, 2.8 12.2 Q1.6 8, 2.5 4 Z" fill="none" stroke={color} strokeWidth="1.35" strokeLinecap="round" />
    )}
  </svg>
);

const AccessoryPreviewIcon: React.FC<{kind: string; variant: string; color: string}> = ({kind, variant, color}) => (
  <svg width="20" height="16" viewBox="0 0 20 16" className="shrink-0">
    {kind === 'accessory' && variant === 'paper-clip' && (
      <path d="M12 4 V11 A3 3 0 0 1 6 11 V3.5 A4 4 0 0 1 14 3.5 V12" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    )}
    {kind === 'accessory' && variant === 'push-pin' && (
      <>
        <circle cx="10" cy="5.5" r="3.4" fill={color} />
        <line x1="10" y1="9" x2="10" y2="14.5" stroke="#64748B" strokeWidth="1.6" strokeLinecap="round" />
      </>
    )}
    {kind === 'accessory' && variant === 'page-tab' && (
      <path d="M2 3 H15 L18 8 L15 13 H2 Z" fill={color} />
    )}
    {kind === 'washi' && (
      <rect x="1.5" y="4.5" width="17" height="7" rx="1" fill={color} opacity="0.88" stroke="#00000022" strokeWidth="0.7" transform="rotate(-5 10 8)" />
    )}
    {kind === 'memo' && (
      <>
        <rect x="3" y="2" width="14" height="12" rx="1.2" fill={color} stroke="#00000025" strokeWidth="0.8" />
        <line x1="5.5" y1="5.5" x2="14.5" y2="5.5" stroke="#475569" strokeWidth="0.9" opacity="0.5" />
        <line x1="5.5" y1="8.5" x2="12.5" y2="8.5" stroke="#475569" strokeWidth="0.9" opacity="0.5" />
      </>
    )}
  </svg>
);

export const NotebookStudioSidebar: React.FC<NotebookStudioSidebarProps> = ({
  theme,
  currentPage,
  bookmarks,
  stylusSettings,
  canUndo,
  canRedo,
  comparingOriginal,
  onUndo,
  onRedo,
  onToggleCompare,
  onPatchTheme,
  onUpdateStudio,
  onPatchStylusSettings,
  onAddDecoration,
  onJumpToPage,
  onResetAll,
  onSetAsDefault,
  onFactoryReset,
  hasUserDefault = false,
  onCancel,
  onSave,
  onNotify,
}) => {
  const {isFeatureLocked, openUpgradeModal, requirePro} = useLicense();
  const studioLocked = isFeatureLocked('notebook-studio');
  const studio = resolveStudioConfig(theme);
  const [openSections, setOpenSections] = useState<Record<StudioSectionId, boolean>>({
    binding: true,
    paper: false,
    layout: false,
    pen: false,
    highlighter: false,
    elements: false,
    headingBorder: false,
    ribbon: false,
    themes: false,
    advanced: false,
  });
  const [customThemes, setCustomThemes] = useState<StudioThemePreset[]>(() =>
    loadCustomStudioThemes()
  );
  const [newThemeName, setNewThemeName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const toggleSection = (id: StudioSectionId) => {
    setOpenSections((prev) => ({...prev, [id]: !prev[id]}));
  };

  const patchSection = <K extends keyof NotebookStudioConfig>(
    section: K,
    patch: Partial<NotebookStudioConfig[K]>
  ) => {
    const next = cloneStudioConfig(studio);
    next[section] = {...next[section], ...patch};
    onUpdateStudio(next, true);
  };

  const resetSection = <K extends keyof NotebookStudioConfig>(section: K) => {
    const next = cloneStudioConfig(studio);
    next[section] = {...DEFAULT_STUDIO_CONFIG[section]};
    onUpdateStudio(next, true);
    onNotify?.('info', `Reset ${section}`, 'Restored default values for this section.');
  };

  const applyPreset = (preset: StudioThemePreset) => {
    onPatchTheme({
      ...preset.themePatch,
      studio: cloneStudioConfig(preset.studio),
    });
    if (onPatchStylusSettings) {
      onPatchStylusSettings({
        color: preset.studio.pen.color,
        width: preset.studio.pen.width,
        highlighterColor: preset.studio.highlighter.color,
        highlighterWidth: preset.studio.highlighter.thickness,
      });
    }
    onNotify?.('success', preset.name, 'Applied notebook style live.');
  };

  const handleSaveCustomTheme = () => {
    const name = newThemeName.trim() || `Custom Theme ${customThemes.length + 1}`;
    const created = createCustomStudioTheme(name, theme, studio);
    const updated = [created, ...customThemes];
    setCustomThemes(updated);
    saveCustomStudioThemes(updated);
    setNewThemeName('');
    onNotify?.('success', 'Theme saved', `"${created.name}" is saved locally.`);
  };

  const handleRenameTheme = (id: string) => {
    const clean = renameDraft.trim();
    if (!clean) {
      setRenamingId(null);
      return;
    }
    const updated = customThemes.map((t) => (t.id === id ? {...t, name: clean} : t));
    setCustomThemes(updated);
    saveCustomStudioThemes(updated);
    setRenamingId(null);
  };

  const handleDuplicateTheme = (preset: StudioThemePreset) => {
    const copy: StudioThemePreset = {
      ...preset,
      id: `studio-theme-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${preset.name} Copy`,
      builtIn: false,
      studio: cloneStudioConfig(preset.studio),
    };
    const updated = [copy, ...customThemes];
    setCustomThemes(updated);
    saveCustomStudioThemes(updated);
  };

  const handleDeleteTheme = (id: string) => {
    const updated = customThemes.filter((t) => t.id !== id);
    setCustomThemes(updated);
    saveCustomStudioThemes(updated);
  };

  const spiralPalette = resolveSpiralPalette(
    studio.binding.spiralMaterial,
    studio.binding.spiralCustomColor
  );

  const renderSection = (
    id: StudioSectionId,
    title: string,
    Icon: React.FC<{className?: string}>,
    resetKey: keyof NotebookStudioConfig | null,
    body: React.ReactNode
  ) => {
    const isOpen = openSections[id];
    return (
      <div className="border-b border-[#E2E8F0] dark:border-[#243044]">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => toggleSection(id)}
            className="flex-1 flex items-center gap-2 px-3 py-2.5 text-left hover:bg-slate-100/80 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
          >
            {isOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
            )}
            <Icon className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
            <span className="text-[11.5px] font-semibold text-[#141B29] dark:text-slate-100 truncate">
              {title}
            </span>
          </button>
          {resetKey && isOpen && (
            <button
              type="button"
              onClick={() => resetSection(resetKey)}
              className="mr-2 px-1.5 py-0.5 text-[10px] text-[#64748B] hover:text-[#D93025] cursor-pointer"
              title={`Reset ${title}`}
            >
              Reset
            </button>
          )}
        </div>
        {isOpen && <div className="px-3 pb-3 pt-1 space-y-2.5">{body}</div>}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F8FAFC] dark:bg-[#121824]">
      {/* Studio Action Bar: Undo / Redo / Before-After / Reset */}
      <div className="px-2.5 py-2 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-1 shrink-0 bg-white dark:bg-[#151C28]">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="w-7 h-7 rounded inline-flex items-center justify-center text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Undo Studio change"
            aria-label="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="w-7 h-7 rounded inline-flex items-center justify-center text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Redo Studio change"
            aria-label="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleCompare}
            className={`px-2 h-7 rounded text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
              comparingOriginal
                ? 'bg-[#D93025] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-[#334155] dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
            }`}
            title="Toggle Before / After live preview"
          >
            <Eye className="w-3 h-3" />
            <span>{comparingOriginal ? 'Before' : 'Compare'}</span>
          </button>
          <button
            type="button"
            onClick={onResetAll}
            className="px-2 h-7 rounded text-[10.5px] font-medium inline-flex items-center gap-1 text-[#64748B] hover:text-[#D93025] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Reset entire notebook studio style"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {comparingOriginal && (
        <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 text-[10.5px] text-amber-900 dark:text-amber-200 shrink-0">
          Previewing original state. Tap <strong>Before</strong> to return to your edits.
        </div>
      )}

      {studioLocked && (
        <div className="mx-2.5 mt-2 rounded-xl border border-[#2997FF]/30 bg-[#2997FF]/[0.08] p-2.5 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Notebook Studio
            </span>
            <ProBadge compact />
          </div>
          <p className="text-[10.5px] leading-snug text-[#475569] dark:text-slate-300">
            Your saved style stays applied and readable. Unlock Pro to edit binding, paper textures, ribbons, and custom themes.
          </p>
          <button
            type="button"
            onClick={() => openUpgradeModal('notebook-studio')}
            className="w-full h-7 rounded-lg bg-[#2997FF] hover:bg-[#1E88E5] text-white text-[11px] font-semibold cursor-pointer transition-colors"
          >
            Unlock FolioForge Pro
          </button>
        </div>
      )}

      {/* Scrollable 10-Category Accordion */}
      <div className={`flex-1 min-h-0 overflow-y-auto ${studioLocked ? 'opacity-65 pointer-events-none select-none' : ''}`}
           aria-disabled={studioLocked}
      >
        {/* 1. NOTEBOOK BINDING */}
        {renderSection(
          'binding',
          '1. Notebook Binding',
          BookOpen,
          'binding',
          <>
            {/* Live mini binding preview */}
            <div className="h-14 rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#0F172A] flex items-center justify-center px-3 overflow-hidden">
              <div
                className="relative w-36 h-10 rounded-xs border border-black/15 shadow-xs flex items-center"
                style={{backgroundColor: theme.paperColor}}
              >
                {studio.binding.coverStyle !== 'none' && (
                  <div
                    className="h-full w-3 shrink-0"
                    style={{backgroundColor: studio.binding.coverColor}}
                  />
                )}
                {studio.binding.spiralType !== 'none' && (
                  <svg
                    viewBox="0 0 24 40"
                    className={`absolute w-5 h-full ${
                      studio.binding.bindingPosition === 'right'
                        ? '-right-2.5'
                        : studio.binding.bindingPosition === 'top'
                          ? 'left-1/2 -translate-x-1/2 -top-4 rotate-90 h-6'
                          : studio.binding.bindingPosition === 'bottom'
                            ? 'left-1/2 -translate-x-1/2 -bottom-4 rotate-90 h-6'
                            : '-left-2.5'
                    }`}
                  >
                    {[8, 16, 24, 32].map((y) => (
                      <g key={y}>
                        <circle cx="15" cy={y} r="1.8" fill="#1E293B" opacity="0.7" />
                        <path
                          d={`M 3 ${y - 1} C 9 ${y - 3}, 15 ${y - 2}, 15 ${y}`}
                          fill="none"
                          stroke={spiralPalette.mid}
                          strokeWidth={studio.binding.spiralType === 'double-loop' ? 1.4 : 2}
                        />
                        {studio.binding.spiralType === 'double-loop' && (
                          <path
                            d={`M 3 ${y + 1.5} C 9 ${y + 3}, 15 ${y + 2}, 15 ${y}`}
                            fill="none"
                            stroke={spiralPalette.hi}
                            strokeWidth="1.2"
                          />
                        )}
                      </g>
                    ))}
                  </svg>
                )}
                <div className="flex-1 px-4 space-y-1">
                  <div className="h-[1px] w-full bg-slate-300" />
                  <div className="h-[1px] w-4/5 bg-slate-300" />
                  <div className="h-[1px] w-full bg-slate-300" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                <span>Spiral Type</span>
                <select
                  value={studio.binding.spiralType}
                  onChange={(e) =>
                    patchSection('binding', {spiralType: e.target.value as SpiralType})
                  }
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-1.5 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                >
                  <option value="none">No Spiral</option>
                  <option value="metal">Traditional Metal</option>
                  <option value="double-loop">Double-Loop Wire</option>
                  <option value="plastic">Plastic Spiral</option>
                  <option value="minimal">Minimalist Binding</option>
                </select>
              </label>

              <label className="space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                <span>Position</span>
                <select
                  value={studio.binding.bindingPosition}
                  onChange={(e) =>
                    patchSection('binding', {
                      bindingPosition: e.target.value as BindingPosition,
                    })
                  }
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-1.5 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                >
                  <option value="left">Left Edge</option>
                  <option value="right">Right Edge</option>
                  <option value="top">Top Edge</option>
                  <option value="bottom">Bottom Edge</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                <span>Material</span>
                <select
                  value={studio.binding.spiralMaterial}
                  onChange={(e) =>
                    patchSection('binding', {
                      spiralMaterial: e.target.value as SpiralMaterial,
                    })
                  }
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-1.5 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                >
                  <option value="silver">Silver Metal</option>
                  <option value="black">Black Metal</option>
                  <option value="gold">Golden Metal</option>
                  <option value="white">White Plastic</option>
                  <option value="transparent">Transparent Plastic</option>
                  <option value="custom">Custom Color</option>
                </select>
              </label>

              <label className="space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                <span>Cover / Spine</span>
                <select
                  value={studio.binding.coverStyle}
                  onChange={(e) =>
                    patchSection('binding', {
                      coverStyle: e.target.value as CoverBindingStyle,
                    })
                  }
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-1.5 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                >
                  <option value="none">None</option>
                  <option value="stitched">Stitched Spine</option>
                  <option value="leather">Leather-Bound</option>
                  <option value="hardcover">Hardcover</option>
                  <option value="softcover">Softcover</option>
                  <option value="ring-binder">Ring Binder</option>
                  <option value="composition">Composition</option>
                </select>
              </label>
            </div>

            {studio.binding.spiralMaterial === 'custom' && (
              <ColorRow
                label="Spiral Color"
                value={studio.binding.spiralCustomColor}
                onChange={(v) => patchSection('binding', {spiralCustomColor: v})}
              />
            )}
            {studio.binding.coverStyle !== 'none' && (
              <ColorRow
                label="Cover / Spine Color"
                value={studio.binding.coverColor}
                onChange={(v) => patchSection('binding', {coverColor: v})}
              />
            )}

            {studio.binding.spiralType !== 'none' && (
              <div className="space-y-2 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
                <SliderRow
                  label="Coil Diameter"
                  value={studio.binding.coilDiameter}
                  min={10}
                  max={30}
                  unit="px"
                  onChange={(v) => patchSection('binding', {coilDiameter: v})}
                />
                <SliderRow
                  label="Coil Thickness"
                  value={studio.binding.coilThickness}
                  min={1.2}
                  max={5}
                  step={0.2}
                  unit="px"
                  onChange={(v) => patchSection('binding', {coilThickness: v})}
                />
                <SliderRow
                  label="Coil Spacing"
                  value={studio.binding.coilSpacing}
                  min={18}
                  max={52}
                  unit="px"
                  onChange={(v) => patchSection('binding', {coilSpacing: v})}
                />
                <SliderRow
                  label="Visible Coils"
                  value={studio.binding.coilCount}
                  min={6}
                  max={28}
                  onChange={(v) => patchSection('binding', {coilCount: v})}
                />
                <SliderRow
                  label="Spiral Length"
                  value={studio.binding.spiralLengthPct}
                  min={50}
                  max={100}
                  unit="%"
                  onChange={(v) => patchSection('binding', {spiralLengthPct: v})}
                />
                <SliderRow
                  label="Edge Distance"
                  value={studio.binding.edgeOffset}
                  min={-8}
                  max={14}
                  unit="px"
                  onChange={(v) => patchSection('binding', {edgeOffset: v})}
                />
              </div>
            )}
          </>
        )}

        {/* 2. PAPER & PAGE APPEARANCE */}
        {renderSection(
          'paper',
          '2. Paper & Page Appearance',
          FileText,
          'paper',
          <>
            <div className="grid grid-cols-3 gap-1">
              {PAPER_MATERIALS.map((mat) => {
                const active = studio.paper.material === mat.id;
                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => {
                      onPatchTheme({
                        paperColor: mat.paperColor,
                        deskColor: mat.deskColor,
                        lineColor: mat.lineColor,
                        marginColor: mat.marginColor,
                        inkColor: mat.inkColor,
                        paperGrain: mat.grain > 0.08,
                        paperGrainOpacity: Math.min(0.26, mat.grain * 0.35),
                        studio: {
                          ...studio,
                          paper: {
                            ...studio.paper,
                            material: mat.id,
                            grain: mat.grain,
                            roughness: mat.roughness,
                            warmth: mat.warmth,
                          },
                        },
                      });
                    }}
                    className={`rounded border p-1 text-left cursor-pointer transition-colors ${
                      active
                        ? 'border-[#D93025] ring-1 ring-[#D93025]/40'
                        : 'border-[#E2E8F0] dark:border-[#243044] hover:border-slate-400'
                    }`}
                    title={mat.label}
                  >
                    <span
                      className="block w-full h-4 rounded-xs border border-black/10 mb-0.5"
                      style={{backgroundColor: mat.paperColor}}
                    />
                    <span className="block text-[9.5px] leading-tight text-[#334155] dark:text-slate-300 truncate">
                      {mat.label.replace(' Paper', '').replace(' Notebook', '')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-1">
              <SliderRow
                label="Texture Intensity"
                value={studio.paper.textureIntensity}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => {
                  patchSection('paper', {textureIntensity: v});
                  onPatchTheme({paperGrain: v > 0.04, paperGrainOpacity: v * 0.28});
                }}
              />
              <SliderRow
                label="Paper Grain"
                value={studio.paper.grain}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => patchSection('paper', {grain: v})}
              />
              <SliderRow
                label="Surface Roughness"
                value={studio.paper.roughness}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => patchSection('paper', {roughness: v})}
              />
              <SliderRow
                label="Brightness"
                value={studio.paper.brightness}
                min={0.85}
                max={1.15}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => patchSection('paper', {brightness: v})}
              />
              <SliderRow
                label="Warmth"
                value={studio.paper.warmth}
                min={-0.15}
                max={0.35}
                step={0.01}
                format={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}`}
                onChange={(v) => patchSection('paper', {warmth: v})}
              />
              <SliderRow
                label="Paper Opacity"
                value={studio.paper.opacity}
                min={0.78}
                max={1}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => patchSection('paper', {opacity: v})}
              />
              <SliderRow
                label="Subtle Noise"
                value={studio.paper.noise}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => patchSection('paper', {noise: v})}
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
              <label className="block space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                <span>Paper Edges</span>
                <select
                  value={studio.paper.edgeStyle}
                  onChange={(e) =>
                    patchSection('paper', {edgeStyle: e.target.value as PaperEdgeStyle})
                  }
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                >
                  <option value="clean">Clean-Cut Edges</option>
                  <option value="torn">Torn Paper Edges</option>
                  <option value="rough">Rough Handmade</option>
                  <option value="irregular">Slightly Irregular</option>
                  <option value="perforated">Perforated Edge</option>
                  <option value="scalloped">Decorative Scalloped</option>
                </select>
              </label>

              {studio.paper.edgeStyle !== 'clean' && (
                <>
                  <SliderRow
                    label="Tear Intensity"
                    value={studio.paper.tearIntensity}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => patchSection('paper', {tearIntensity: v})}
                  />
                  <SliderRow
                    label="Edge Irregularity"
                    value={studio.paper.edgeIrregularity}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => patchSection('paper', {edgeIrregularity: v})}
                  />
                  <SliderRow
                    label="Tear Depth"
                    value={studio.paper.tearDepth}
                    min={2}
                    max={16}
                    unit="px"
                    onChange={(v) => patchSection('paper', {tearDepth: v})}
                  />
                </>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
              <div className="text-[10.5px] font-medium text-[#475569] dark:text-slate-300">
                Page Dimensions
              </div>
              <div className="grid grid-cols-5 gap-1">
                {PAGE_SIZE_PRESETS.map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() =>
                      patchSection('paper', {
                        pageSizePreset: sz.id,
                        customWidthPx: sz.id === 'custom' ? studio.paper.customWidthPx : sz.widthPx,
                      })
                    }
                    title={sz.desc}
                    className={`rounded border py-1 text-[10px] font-medium cursor-pointer ${
                      studio.paper.pageSizePreset === sz.id
                        ? 'bg-[#D93025] text-white border-[#D93025]'
                        : 'bg-white dark:bg-[#18202F] border-[#CBD5E1] dark:border-[#334155] text-[#334155] dark:text-slate-200'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
              {studio.paper.pageSizePreset === 'custom' && (
                <SliderRow
                  label="Custom Width"
                  value={studio.paper.customWidthPx}
                  min={520}
                  max={1120}
                  step={10}
                  unit="px"
                  onChange={(v) => patchSection('paper', {customWidthPx: v})}
                />
              )}
              <SliderRow
                label="Inner Binding Margin"
                value={studio.paper.innerMarginPx}
                min={0}
                max={72}
                unit="px"
                onChange={(v) => patchSection('paper', {innerMarginPx: v})}
              />
            </div>
          </>
        )}

        {/* 3. LINES & LAYOUT */}
        {renderSection(
          'layout',
          '3. Lines & Layout',
          Layers,
          'layout',
          <>
            <div className="grid grid-cols-2 gap-1">
              {LAYOUT_PRESETS.map((lp) => {
                const active = studio.layout.preset === lp.id;
                return (
                  <button
                    key={lp.id}
                    type="button"
                    onClick={() => {
                      onPatchTheme({
                        paperStyle: lp.paperStyle,
                        lineHeight: lp.lineHeight,
                        showMarginLine: lp.showMarginLine,
                        studio: {
                          ...studio,
                          layout: {...studio.layout, preset: lp.id},
                        },
                      });
                    }}
                    className={`rounded border px-2 py-1.5 text-left text-[10.5px] font-medium cursor-pointer truncate ${
                      active
                        ? 'bg-[#D93025] text-white border-[#D93025]'
                        : 'bg-white dark:bg-[#18202F] border-[#E2E8F0] dark:border-[#243044] text-[#334155] dark:text-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {lp.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-1">
              <SliderRow
                label="Line Spacing"
                value={theme.lineHeight}
                min={18}
                max={36}
                unit="px"
                onChange={(v) => onPatchTheme({lineHeight: v})}
              />
              <SliderRow
                label="Line Thickness"
                value={studio.layout.lineThickness}
                min={0.5}
                max={3}
                step={0.1}
                unit="px"
                onChange={(v) => patchSection('layout', {lineThickness: v})}
              />
              <SliderRow
                label="Line Opacity"
                value={studio.layout.lineOpacity}
                min={0.08}
                max={0.9}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => patchSection('layout', {lineOpacity: v})}
              />
              <ColorRow
                label="Line Color"
                value={theme.lineColor}
                onChange={(v) => onPatchTheme({lineColor: v})}
              />
              <ToggleRow
                label="Show Margin Line"
                checked={theme.showMarginLine}
                onChange={(v) => onPatchTheme({showMarginLine: v})}
              />
              {theme.showMarginLine && (
                <>
                  <ColorRow
                    label="Margin Color"
                    value={theme.marginColor}
                    onChange={(v) => onPatchTheme({marginColor: v})}
                  />
                  <SliderRow
                    label="Margin Position"
                    value={studio.layout.marginLinePositionPct}
                    min={4}
                    max={30}
                    unit="%"
                    onChange={(v) => patchSection('layout', {marginLinePositionPct: v})}
                  />
                </>
              )}
              {(studio.layout.preset === 'graph' || theme.paperStyle === 'grid') && (
                <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2">
                  <SliderRow
                    label="Grid Width (X)"
                    value={studio.layout.gridSizeX}
                    min={12}
                    max={48}
                    unit="px"
                    onChange={(v) => patchSection('layout', {gridSizeX: v})}
                  />
                  <SliderRow
                    label="Grid Height (Y)"
                    value={studio.layout.gridSizeY}
                    min={12}
                    max={48}
                    unit="px"
                    onChange={(v) => patchSection('layout', {gridSizeY: v})}
                  />
                </div>
              )}
              {(studio.layout.preset === 'dot' ||
                studio.layout.preset === 'bullet' ||
                theme.paperStyle === 'dotted') && (
                <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2">
                  <SliderRow
                    label="Dot Spacing"
                    value={studio.layout.dotSpacing}
                    min={12}
                    max={40}
                    unit="px"
                    onChange={(v) => patchSection('layout', {dotSpacing: v})}
                  />
                  <SliderRow
                    label="Dot Size"
                    value={studio.layout.dotSize}
                    min={1}
                    max={4.5}
                    step={0.1}
                    unit="px"
                    onChange={(v) => patchSection('layout', {dotSize: v})}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {/* 4. PEN & INK */}
        {renderSection(
          'pen',
          '4. Pen & Ink',
          PenLine,
          'pen',
          <>
            {/* Live SVG Stroke Preview */}
            <div className="h-11 rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#0F172A] flex items-center px-3">
              <svg viewBox="0 0 220 34" className="w-full h-8">
                <path
                  d="M 8 22 C 42 6, 68 30, 108 16 C 148 2, 176 28, 212 14"
                  fill="none"
                  stroke={studio.pen.color}
                  strokeWidth={Math.min(9, studio.pen.width)}
                  strokeOpacity={studio.pen.opacity}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={studio.pen.penType === 'pencil' ? '1 0.4' : undefined}
                />
              </svg>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {PEN_TYPES.map((p) => {
                const active = studio.pen.penType === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      patchSection('pen', {
                        penType: p.id,
                        width: p.width,
                        opacity: p.opacity,
                        texture: p.texture,
                      });
                      onPatchStylusSettings?.({
                        tool: p.id === 'pencil' ? 'pencil' : 'pen',
                        width: p.width,
                        color: studio.pen.color,
                      });
                    }}
                    title={p.hint}
                    className={`rounded border px-2 py-1 text-left text-[10.5px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[#D93025] text-white border-[#D93025]'
                        : 'bg-white dark:bg-[#18202F] border-[#E2E8F0] dark:border-[#243044] text-[#334155] dark:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <label className="block space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
              <span>Ink Style</span>
              <select
                value={studio.pen.inkStyle}
                onChange={(e) => {
                  const chosen = SPECIAL_INK_STYLES.find((s) => s.id === e.target.value);
                  if (!chosen) return;
                  patchSection('pen', {
                    inkStyle: chosen.id,
                    color: chosen.id === 'custom' ? studio.pen.color : chosen.color,
                    opacity: chosen.opacity,
                    texture: chosen.texture,
                  });
                  if (chosen.id !== 'custom') {
                    onPatchStylusSettings?.({color: chosen.color});
                  }
                }}
                className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
              >
                {SPECIAL_INK_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            <ColorRow
              label="Ink Color"
              value={studio.pen.color}
              onChange={(hex) => {
                patchSection('pen', {color: hex, inkStyle: 'custom'});
                onPatchStylusSettings?.({color: hex});
              }}
            />
            <SliderRow
              label="Stroke Width"
              value={studio.pen.width}
              min={0.8}
              max={10}
              step={0.2}
              unit="px"
              onChange={(v) => {
                patchSection('pen', {width: v});
                onPatchStylusSettings?.({width: v});
              }}
            />
            <SliderRow
              label="Opacity"
              value={studio.pen.opacity}
              min={0.2}
              max={1}
              step={0.02}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => patchSection('pen', {opacity: v})}
            />
            <SliderRow
              label="Smoothness"
              value={studio.pen.smoothness}
              min={0}
              max={1}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => {
                patchSection('pen', {smoothness: v});
                onPatchStylusSettings?.({mouseSmoothing: v >= 0.45});
              }}
            />
            <SliderRow
              label="Texture"
              value={studio.pen.texture}
              min={0}
              max={1}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => patchSection('pen', {texture: v})}
            />
            <SliderRow
              label="Intensity"
              value={studio.pen.intensity}
              min={0.2}
              max={1}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => patchSection('pen', {intensity: v})}
            />
            <ToggleRow
              label="Pressure Sensitivity"
              checked={studio.pen.pressureSensitive}
              onChange={(v) => patchSection('pen', {pressureSensitive: v})}
            />
            {stylusSettings && (
              <div className="text-[10px] text-[#64748B] dark:text-slate-400">
                Active pen color and width sync directly to your stylus tool.
              </div>
            )}
          </>
        )}

        {/* 5. HIGHLIGHTERS */}
        {renderSection(
          'highlighter',
          '5. Highlighters',
          Highlighter,
          'highlighter',
          <>
            {/* Live Highlighter Swatch */}
            <div className="h-10 rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#0F172A] flex items-center justify-center px-3">
              <div className="relative flex items-center justify-center w-full">
                <span
                  className="absolute inset-x-4 h-5"
                  style={{
                    backgroundColor: studio.highlighter.color,
                    opacity: studio.highlighter.opacity,
                    borderRadius: studio.highlighter.capStyle === 'round' ? 999 : 2,
                    filter: `blur(${studio.highlighter.edgeSoftness * 2.5}px)`,
                    height: Math.min(28, Math.max(6, studio.highlighter.thickness)),
                  }}
                />
                <span className="relative text-[11px] font-medium text-[#141B29] dark:text-slate-200">
                  Sample highlighted text
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {HIGHLIGHTER_TYPES.map((h) => {
                const active = studio.highlighter.type === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      patchSection('highlighter', {
                        type: h.id,
                        opacity: h.opacity,
                        edgeSoftness: h.softness,
                        capStyle: h.cap,
                      });
                      onPatchStylusSettings?.({
                        highlighterColor: studio.highlighter.color,
                        highlighterWidth: studio.highlighter.thickness,
                      });
                    }}
                    className={`rounded border px-2 py-1 text-left text-[10.5px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[#D93025] text-white border-[#D93025]'
                        : 'bg-white dark:bg-[#18202F] border-[#E2E8F0] dark:border-[#243044] text-[#334155] dark:text-slate-200'
                    }`}
                  >
                    {h.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-5 gap-1.5 pt-1">
              {STUDIO_HIGHLIGHTER_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    patchSection('highlighter', {color: c.hex});
                    onPatchStylusSettings?.({highlighterColor: c.hex});
                  }}
                  className={`h-6 rounded border cursor-pointer ${
                    studio.highlighter.color.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-[#D93025] ring-2 ring-[#D93025]/40'
                      : 'border-black/15'
                  }`}
                  style={{backgroundColor: c.hex}}
                />
              ))}
            </div>

            <ColorRow
              label="Custom Color"
              value={studio.highlighter.color}
              onChange={(hex) => {
                patchSection('highlighter', {color: hex});
                onPatchStylusSettings?.({highlighterColor: hex});
              }}
            />
            <SliderRow
              label="Opacity"
              value={studio.highlighter.opacity}
              min={0.12}
              max={0.75}
              step={0.02}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => patchSection('highlighter', {opacity: v})}
            />
            <SliderRow
              label="Thickness"
              value={studio.highlighter.thickness}
              min={8}
              max={42}
              unit="px"
              onChange={(v) => {
                patchSection('highlighter', {thickness: v});
                onPatchStylusSettings?.({highlighterWidth: v});
              }}
            />
            <SliderRow
              label="Edge Softness"
              value={studio.highlighter.edgeSoftness}
              min={0}
              max={1}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => patchSection('highlighter', {edgeSoftness: v})}
            />
            <SliderRow
              label="Texture"
              value={studio.highlighter.texture}
              min={0}
              max={1}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => patchSection('highlighter', {texture: v})}
            />
            <SliderRow
              label="Layering Intensity"
              value={studio.highlighter.layeringIntensity}
              min={0.1}
              max={0.6}
              step={0.02}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => patchSection('highlighter', {layeringIntensity: v})}
            />
          </>
        )}

        {/* 6. DECORATIVE ELEMENTS */}
        {renderSection(
          'elements',
          '6. Decorative Elements',
          Sparkles,
          null,
          <div className="space-y-2.5">
            <p className="text-[10px] text-[#64748B] dark:text-slate-400">
              Tap an element to drop it onto page {currentPage}. Drag, resize, rotate, or delete directly on the sheet.
            </p>
            {STATIONERY_ELEMENT_GROUPS.map((group) => (
              <div key={group.category} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                  {group.category}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        onAddDecoration({
                          pageNumber: currentPage,
                          kind: 'sticker',
                          variant: item.id,
                          color: item.color,
                          xPct: 45 + Math.round((Math.random() - 0.5) * 18),
                          yPct: 24 + Math.round((Math.random() - 0.5) * 16),
                          widthPx: 44,
                          heightPx: 44,
                          rotationDeg: 0,
                          opacity: studio.advanced.blendDecorations ? 0.9 : 1,
                        })
                      }
                      title={`Add ${item.label}`}
                      className="rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#18202F] py-1.5 flex flex-col items-center gap-0.5 hover:border-[#D93025] cursor-pointer"
                    >
                      <span className="text-base leading-none" style={{color: item.color}}>
                        {item.symbol}
                      </span>
                      <span className="text-[9px] text-[#475569] dark:text-slate-300 truncate max-w-full px-0.5">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 7. HEADING & BORDER DESIGNS */}
        {renderSection(
          'headingBorder',
          '7. Heading & Border Designs',
          Frame,
          'border',
          <>
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                Insert Heading Frame (Page {currentPage})
              </div>
              <div className="grid grid-cols-2 gap-1">
                {HEADING_DECOR_STYLES.map((hs) => (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() =>
                      onAddDecoration({
                        pageNumber: currentPage,
                        kind: 'heading',
                        variant: hs.id,
                        text: 'Chapter Heading',
                        color: theme.marginColor,
                        accentColor: theme.paperColor,
                        xPct: 16,
                        yPct: 12,
                        widthPx: 260,
                        heightPx: 48,
                        rotationDeg: 0,
                        opacity: 0.95,
                      })
                    }
                    className="rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#18202F] px-2 py-1.5 flex items-center gap-1.5 text-left text-[10.5px] text-[#334155] dark:text-slate-200 hover:border-[#D93025] cursor-pointer"
                  >
                    <HeadingShapeIcon styleId={hs.id} color={theme.marginColor || '#D93025'} />
                    <span className="truncate">{hs.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
              <label className="block space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                <span>Full-Page Border</span>
                <select
                  value={studio.border.style}
                  onChange={(e) =>
                    patchSection('border', {
                      style: e.target.value as NotebookStudioConfig['border']['style'],
                    })
                  }
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                >
                  {BORDER_STYLES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                <span>Corner Ornaments</span>
                <select
                  value={studio.border.cornerOrnament}
                  onChange={(e) =>
                    patchSection('border', {
                      cornerOrnament: e.target.value as NotebookStudioConfig['border']['cornerOrnament'],
                    })
                  }
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                >
                  {CORNER_ORNAMENTS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              {(studio.border.style !== 'none' || studio.border.cornerOrnament !== 'none') && (
                <>
                  <ColorRow
                    label="Border Color"
                    value={studio.border.color}
                    onChange={(v) => patchSection('border', {color: v})}
                  />
                  <SliderRow
                    label="Thickness"
                    value={studio.border.thickness}
                    min={1}
                    max={4}
                    step={0.2}
                    unit="px"
                    onChange={(v) => patchSection('border', {thickness: v})}
                  />
                  <SliderRow
                    label="Opacity"
                    value={studio.border.opacity}
                    min={0.15}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => patchSection('border', {opacity: v})}
                  />
                  <SliderRow
                    label="Inset Spacing"
                    value={studio.border.spacing}
                    min={6}
                    max={36}
                    unit="px"
                    onChange={(v) => patchSection('border', {spacing: v})}
                  />
                </>
              )}
            </div>
          </>
        )}

        {/* 8. RIBBONS & BOOKMARKS */}
        {renderSection(
          'ribbon',
          '8. Ribbons & Bookmarks',
          Bookmark,
          'ribbon',
          <>
            <ToggleRow
              label="Show Page Ribbon"
              checked={studio.ribbon.enabled}
              onChange={(v) => patchSection('ribbon', {enabled: v})}
            />
            {studio.ribbon.enabled && (
              <>
                <label className="block space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                  <span>Ribbon Style</span>
                  <select
                    value={studio.ribbon.style}
                    onChange={(e) =>
                      patchSection('ribbon', {
                        style: e.target.value as NotebookStudioConfig['ribbon']['style'],
                      })
                    }
                    className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                  >
                    {RIBBON_STYLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <ColorRow
                  label="Ribbon Color"
                  value={studio.ribbon.color}
                  onChange={(v) => patchSection('ribbon', {color: v})}
                />
                <label className="block space-y-1 text-[10.5px] text-[#475569] dark:text-slate-300">
                  <span>Ribbon Label</span>
                  <input
                    type="text"
                    value={studio.ribbon.label}
                    placeholder="Optional short tag"
                    maxLength={16}
                    onChange={(e) => patchSection('ribbon', {label: e.target.value})}
                    className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
                  />
                </label>
                <SliderRow
                  label="Horizontal Position"
                  value={studio.ribbon.positionPct}
                  min={4}
                  max={96}
                  unit="%"
                  onChange={(v) => patchSection('ribbon', {positionPct: v})}
                />
                <SliderRow
                  label="Vertical Position (Top)"
                  value={studio.ribbon.topPct ?? 0}
                  min={0}
                  max={82}
                  unit="%"
                  onChange={(v) => patchSection('ribbon', {topPct: v})}
                />
                <SliderRow
                  label="Width"
                  value={studio.ribbon.widthPx ?? (studio.ribbon.style === 'title' ? 88 : 26)}
                  min={14}
                  max={160}
                  unit="px"
                  onChange={(v) => patchSection('ribbon', {widthPx: v})}
                />
                <SliderRow
                  label="Length"
                  value={studio.ribbon.lengthPx}
                  min={36}
                  max={240}
                  unit="px"
                  onChange={(v) => patchSection('ribbon', {lengthPx: v})}
                />
                <p className="text-[10px] text-[#64748B] dark:text-slate-400">
                  Drag the ribbon directly on the page to move it, drag its corner handle to resize, or click it to edit its label and color.
                </p>
              </>
            )}

            <div className="space-y-1 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                Stationery Accessories
              </div>
              <div className="grid grid-cols-2 gap-1">
                {ACCESSORY_ITEMS.map((acc) => (
                  <button
                    key={`${acc.kind}-${acc.variant}`}
                    type="button"
                    onClick={() =>
                      onAddDecoration({
                        pageNumber: currentPage,
                        kind: acc.kind,
                        variant: acc.variant,
                        color: acc.color,
                        text: acc.text,
                        xPct: acc.kind === 'washi' ? 35 : 70,
                        yPct: 16 + Math.round(Math.random() * 14),
                        widthPx: acc.kind === 'washi' ? 120 : acc.kind === 'memo' ? 150 : 54,
                        heightPx: acc.kind === 'washi' ? 24 : acc.kind === 'memo' ? 92 : 42,
                        rotationDeg: acc.kind === 'washi' ? -4 : 0,
                        opacity: acc.kind === 'washi' ? 0.78 : 0.96,
                      })
                    }
                    className="rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#18202F] px-2 py-1.5 flex items-center gap-1.5 text-left text-[10.5px] text-[#334155] dark:text-slate-200 hover:border-[#D93025] cursor-pointer"
                  >
                    <AccessoryPreviewIcon kind={acc.kind} variant={acc.variant} color={acc.color} />
                    <span className="truncate">{acc.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {bookmarks.length > 0 && (
              <div className="space-y-1 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                  Saved Bookmarks
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {bookmarks.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => onJumpToPage(bm.pageNumber)}
                      className="w-full flex items-center justify-between px-2 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[10.5px] text-[#334155] dark:text-slate-200 cursor-pointer"
                    >
                      <span className="truncate">{bm.title || `Page ${bm.pageNumber}`}</span>
                      <span className="font-mono text-[10px] text-[#64748B]">p.{bm.pageNumber}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* 9. THEMES & PRESETS */}
        {renderSection(
          'themes',
          '9. Themes & Presets',
          Palette,
          null,
          <>
            <div className="flex gap-1">
              <input
                type="text"
                value={newThemeName}
                onChange={(e) => setNewThemeName(e.target.value)}
                placeholder="Name current theme..."
                className="flex-1 min-w-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#18202F] px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleSaveCustomTheme}
                className="px-2 rounded bg-[#D93025] hover:bg-[#B9261C] text-white text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" />
                <span>Save</span>
              </button>
            </div>

            {customThemes.length > 0 && (
              <div className="space-y-1 pt-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                  Saved Custom Themes
                </div>
                {customThemes.map((ct) => (
                  <div
                    key={ct.id}
                    className="flex items-center gap-1 rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#18202F] px-2 py-1"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-xs border border-black/15 shrink-0"
                      style={{backgroundColor: ct.themePatch.paperColor || '#FCF6E6'}}
                    />
                    {renamingId === ct.id ? (
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => handleRenameTheme(ct.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRenameTheme(ct.id);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        className="flex-1 min-w-0 text-[11px] bg-transparent border-b border-[#D93025] outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => applyPreset(ct)}
                        className="flex-1 min-w-0 text-left text-[11px] font-medium text-[#141B29] dark:text-slate-100 truncate cursor-pointer"
                      >
                        {ct.name}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(ct.id);
                        setRenameDraft(ct.name);
                      }}
                      title="Rename"
                      className="text-[9.5px] text-[#64748B] hover:text-[#141B29] dark:hover:text-white px-1 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateTheme(ct)}
                      title="Duplicate"
                      className="text-[#64748B] hover:text-[#141B29] dark:hover:text-white p-0.5 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTheme(ct.id)}
                      title="Delete"
                      className="text-[#64748B] hover:text-[#D93025] p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1 pt-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                Curated Presets ({BUILT_IN_STUDIO_PRESETS.length})
              </div>
              <div className="grid grid-cols-1 gap-1">
                {BUILT_IN_STUDIO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="flex items-center gap-2 rounded border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#18202F] p-1.5 text-left hover:border-[#D93025] transition-colors cursor-pointer"
                  >
                    <span
                      className="w-7 h-7 rounded-xs border border-black/15 shrink-0 flex items-center justify-center"
                      style={{backgroundColor: preset.themePatch.paperColor}}
                    >
                      <span
                        className="w-3.5 h-[2px] rounded"
                        style={{backgroundColor: preset.themePatch.lineColor}}
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-semibold text-[#141B29] dark:text-slate-100 truncate">
                        {preset.name}
                      </span>
                      <span className="block text-[9.5px] text-[#64748B] dark:text-slate-400 truncate">
                        {preset.tagline}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* 10. ADVANCED SETTINGS */}
        {renderSection(
          'advanced',
          '10. Advanced Settings',
          Settings2,
          'advanced',
          <>
            <ToggleRow
              label="Include binding & borders in PDF export"
              checked={studio.advanced.exportWithBinding}
              onChange={(v) => patchSection('advanced', {exportWithBinding: v})}
            />
            <ToggleRow
              label="Blend decorations subtly with paper"
              checked={studio.advanced.blendDecorations}
              onChange={(v) => patchSection('advanced', {blendDecorations: v})}
            />
            <ToggleRow
              label="Show realistic page drop shadow"
              checked={studio.advanced.showPageShadow}
              onChange={(v) => patchSection('advanced', {showPageShadow: v})}
            />
          </>
        )}
      </div>

      {/* Bottom Default / Cancel / Save Footer */}
      <div className="px-2.5 py-2 border-t border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] flex flex-col gap-1.5 shrink-0">
        {onSetAsDefault && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onSetAsDefault}
              className="flex-1 h-7 rounded border border-[#0F766E]/40 bg-[#0F766E]/10 hover:bg-[#0F766E]/20 text-[#0F766E] dark:text-teal-300 text-[10.5px] font-semibold cursor-pointer transition-colors"
              title="Save current Studio theme and settings as your global default"
            >
              {hasUserDefault ? 'Update Default' : 'Set as Default'}
            </button>
            {hasUserDefault && onFactoryReset && (
              <button
                type="button"
                onClick={onFactoryReset}
                className="px-2 h-7 rounded text-[10px] text-[#64748B] hover:text-[#D93025] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Clear custom default and restore FolioForge factory defaults"
              >
                Factory
              </button>
            )}
          </div>
        )}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-2.5 h-8 rounded border border-[#CBD5E1] dark:border-[#334155] text-[11.5px] font-medium text-[#475569] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!requirePro('notebook-studio', 'Notebook Customization Studio')) return;
              onSave();
            }}
            className="px-3 h-8 rounded bg-[#D93025] hover:bg-[#B9261C] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>
    </div>
  );
};
