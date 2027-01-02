import {
  Check,
  FilePlus2,
  Plus,
  Ruler,
  Stamp,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  deleteUserCustomStamp,
  exportCustomRegisterPdf,
  formatRegisterHeaderFooter,
  loadCustomStampPresets,
  loadRegisterLayoutConfig,
  mmToCssPx,
  mmToPdfPt,
  saveRegisterLayoutConfig,
  saveUserCustomStamp,
} from '../engines/registerDesignerEngine';
import type {
  CustomStampPreset,
  NotebookCustomTheme,
  RegisterLayoutConfig,
} from '../types/document';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

interface RegisterDesignerModalProps {
  open: boolean;
  currentTheme: NotebookCustomTheme;
  defaultSubject?: string;
  onApplyToNotebookTheme: (patch: Partial<NotebookCustomTheme>) => void;
  onPlaceStampOnPdf?: (stamp: CustomStampPreset) => void;
  onCreateRegisterPdf?: (bytes: Uint8Array, fileName: string) => Promise<void>;
  onClose: () => void;
}

const STAMP_COLORS = ['#059669', '#D97706', '#DC2626', '#7C3AED', '#1D4ED8', '#0F172A'];

export const RegisterDesignerModal: React.FC<RegisterDesignerModalProps> = ({
  open,
  currentTheme,
  defaultSubject,
  onApplyToNotebookTheme,
  onPlaceStampOnPdf,
  onCreateRegisterPdf,
  onClose,
}) => {
  const {isFeatureLocked} = useLicense();
  const [config, setConfig] = useState<RegisterLayoutConfig>(() => {
    const saved = loadRegisterLayoutConfig();
    return {
      ...saved,
      subject: defaultSubject?.trim() || saved.subject,
      paperColor: currentTheme.paperColor || saved.paperColor,
      lineColor: currentTheme.lineColor || saved.lineColor,
      marginColor: currentTheme.marginColor || saved.marginColor,
    };
  });

  const [stamps, setStamps] = useState<CustomStampPreset[]>(() =>
    loadCustomStampPresets()
  );
  const [selectedStampIds, setSelectedStampIds] = useState<string[]>([
    'stamp-revised',
  ]);
  const [newStampLabel, setNewStampLabel] = useState('');
  const [newStampColor, setNewStampColor] = useState('#DC2626');
  const [newStampBorder, setNewStampBorder] = useState<'solid' | 'double' | 'dashed'>(
    'double'
  );
  const [creatingPdf, setCreatingPdf] = useState(false);

  const previewHeader = useMemo(
    () =>
      formatRegisterHeaderFooter(config.headerTemplate, {
        subject: config.subject,
        date: config.date,
        page: 1,
        totalPages: config.pageCount,
      }),
    [config.headerTemplate, config.subject, config.date, config.pageCount]
  );

  const previewFooter = useMemo(
    () =>
      formatRegisterHeaderFooter(config.footerTemplate, {
        subject: config.subject,
        date: config.date,
        page: 1,
        totalPages: config.pageCount,
      }),
    [config.footerTemplate, config.subject, config.date, config.pageCount]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const linePx = mmToCssPx(config.lineSpacingMm);
  const linePt = mmToPdfPt(config.lineSpacingMm);

  const patchConfig = (patch: Partial<RegisterLayoutConfig>) => {
    setConfig((prev) => saveRegisterLayoutConfig({...prev, ...patch}));
  };

  const handleApplyToNotebook = () => {
    saveRegisterLayoutConfig(config);
    onApplyToNotebookTheme({
      lineSpacingMm: config.lineSpacingMm,
      lineHeight: Math.max(20, Math.min(32, linePx)),
      indianDoubleMargin: config.indianDoubleMargin,
      showMarginLine: true,
      autoHeaderFooter: config.autoHeaderFooter,
      headerTemplate: config.headerTemplate,
      footerTemplate: config.footerTemplate,
      paperColor: config.paperColor,
      lineColor: config.lineColor,
      marginColor: config.marginColor,
    });
    onClose();
  };

  const handleGeneratePdf = async () => {
    if (!onCreateRegisterPdf) return;
    setCreatingPdf(true);
    try {
      saveRegisterLayoutConfig(config);
      const chosenStamps = stamps
        .filter((s) => selectedStampIds.includes(s.id))
        .map((s) => ({
          label: s.label,
          color: s.color,
          borderStyle: s.borderStyle,
          pageNumber: 1,
        }));
      const bytes = await exportCustomRegisterPdf(config, {
        stamps: chosenStamps,
        title: `${config.subject || 'Study'} Register`,
      });
      const slug = (config.subject || 'register')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await onCreateRegisterPdf(bytes, `${slug || 'indian'}-register.pdf`);
      onClose();
    } finally {
      setCreatingPdf(false);
    }
  };

  return (
    <div
      data-register-designer-modal="true"
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px] ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Custom Paper and Register Designer"
    >
      <div
        className={`w-full max-w-4xl max-h-[88vh] rounded-2xl border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Ruler className="w-4 h-4 text-[#D93025]" />
            <div>
              <h2
                className="text-sm font-bold tracking-tight"
                style={{fontFamily: 'var(--font-display)'}}
              >
                Custom Paper &amp; Register Designer
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Exact mm line spacing · Indian double-margin layout · Auto header/footer · Custom stamps
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#64748B] hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close register designer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isFeatureLocked('notebook-studio') ? (
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
            <ProFeatureGateCard featureKey="notebook-studio" />
          </div>
        ) : (
        <>
        {/* Two-Zone Sandbox Layout: Left Visual Preview, Right Controls */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-y-auto">
          {/* Live Paper Preview */}
          <div className="md:col-span-5 p-5 bg-[#F1F5F9] dark:bg-[#0D131F] border-b md:border-b-0 md:border-r border-[#E2E8F0] dark:border-[#243044] flex flex-col items-center justify-center gap-3">
            <div
              data-register-preview-sheet="true"
              className="relative w-full max-w-[290px] aspect-[210/297] rounded-lg shadow-lg border border-black/15 overflow-hidden text-[#141B29]"
              style={{backgroundColor: config.paperColor}}
            >
              {/* Horizontal Ruled Lines in proportional preview */}
              <div
                className="absolute left-2 right-2 bottom-7"
                style={{
                  top: '12%',
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${Math.max(
                    8,
                    Math.round(linePx * 0.48) - 1
                  )}px, ${config.lineColor}55 ${Math.max(
                    8,
                    Math.round(linePx * 0.48) - 1
                  )}px, ${config.lineColor}55 ${Math.max(
                    9,
                    Math.round(linePx * 0.48)
                  )}px)`,
                }}
              />

              {/* Indian Double-Margin Vertical & Top Rules */}
              {config.indianDoubleMargin ? (
                <>
                  <div
                    className="absolute top-2 bottom-2"
                    style={{
                      left: '14%',
                      width: '4px',
                      borderLeft: `1.5px solid ${config.marginColor}`,
                      borderRight: `1.5px solid ${config.marginColor}`,
                    }}
                  />
                  <div
                    className="absolute left-2 right-2"
                    style={{
                      top: '11%',
                      height: '4px',
                      borderTop: `1.5px solid ${config.marginColor}`,
                      borderBottom: `1.5px solid ${config.marginColor}`,
                    }}
                  />
                </>
              ) : (
                <div
                  className="absolute top-2 bottom-2"
                  style={{
                    left: '14%',
                    borderLeft: `1.5px solid ${config.marginColor}`,
                  }}
                />
              )}

              {/* Auto Header */}
              {config.autoHeaderFooter && (
                <div className="absolute top-2.5 left-[17%] right-2 text-[8.5px] font-semibold truncate text-[#1E293B]">
                  {previewHeader}
                </div>
              )}

              {/* Selected Custom Stamps preview */}
              <div className="absolute top-[15%] right-3 flex flex-col items-end gap-1.5">
                {stamps
                  .filter((s) => selectedStampIds.includes(s.id))
                  .slice(0, 3)
                  .map((st) => (
                    <div
                      key={st.id}
                      style={{
                        color: st.color,
                        borderColor: st.color,
                        borderStyle:
                          st.borderStyle === 'dashed'
                            ? 'dashed'
                            : st.borderStyle === 'double'
                              ? 'double'
                              : 'solid',
                      }}
                      className="px-2 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase border-2 bg-white/55"
                    >
                      {st.label}
                    </div>
                  ))}
              </div>

              {/* Auto Footer */}
              {config.autoHeaderFooter && (
                <div className="absolute bottom-1.5 inset-x-2 text-center text-[8px] font-mono text-[#475569] truncate">
                  {previewFooter}
                </div>
              )}
            </div>
            <div className="text-[11px] font-mono text-[#64748B] dark:text-slate-400">
              {config.lineSpacingMm.toFixed(1)} mm · {linePx} px · {linePt} pt · A4
            </div>
          </div>

          {/* Designer Controls */}
          <div className="md:col-span-7 p-5 space-y-5 text-xs">
            {/* 1. Line Spacing in mm */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="reg-mm-slider" className="font-semibold">
                  Line spacing (mm)
                </label>
                <span className="font-mono tabular-nums text-[#D93025] font-semibold">
                  {config.lineSpacingMm.toFixed(1)} mm ({linePx} px)
                </span>
              </div>
              <input
                id="reg-mm-slider"
                type="range"
                min={6}
                max={12}
                step={0.5}
                value={config.lineSpacingMm}
                onChange={(e) =>
                  patchConfig({lineSpacingMm: Number(e.target.value)})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-[#64748B] dark:text-slate-400">
                <span>6.0 mm (Compact)</span>
                <span>8.0 mm (Standard Register)</span>
                <span>12.0 mm (Wide)</span>
              </div>
            </div>

            {/* 2. Indian Double-Margin & Auto Header/Footer Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={config.indianDoubleMargin}
                onClick={() =>
                  patchConfig({indianDoubleMargin: !config.indianDoubleMargin})
                }
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  config.indianDoubleMargin
                    ? 'border-[#D93025] bg-[#D93025]/8'
                    : 'border-[#E2E8F0] dark:border-[#283347]'
                }`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Indian double-margin</span>
                  <span className="text-[10.5px] font-mono text-[#D93025]">
                    {config.indianDoubleMargin ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                  Double crimson left margin, top header rule &amp; Date/Page box
                </p>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={config.autoHeaderFooter}
                onClick={() =>
                  patchConfig({autoHeaderFooter: !config.autoHeaderFooter})
                }
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  config.autoHeaderFooter
                    ? 'border-[#D93025] bg-[#D93025]/8'
                    : 'border-[#E2E8F0] dark:border-[#283347]'
                }`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Auto header &amp; footer</span>
                  <span className="text-[10.5px] font-mono text-[#D93025]">
                    {config.autoHeaderFooter ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                  Subject · Date · Page X of Y on every page
                </p>
              </button>
            </div>

            {/* 3. Subject, Date, Page Count & Header Template */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                  Subject
                </span>
                <input
                  type="text"
                  value={config.subject}
                  onChange={(e) => patchConfig({subject: e.target.value})}
                  placeholder="Physics"
                  className="w-full h-8 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs focus:outline-none focus:border-[#D93025]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                  Date
                </span>
                <input
                  type="date"
                  value={config.date}
                  onChange={(e) => patchConfig({date: e.target.value})}
                  className="w-full h-8 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#0F141E] px-2 text-xs font-mono focus:outline-none focus:border-[#D93025]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                  Register pages
                </span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={config.pageCount}
                  onChange={(e) =>
                    patchConfig({
                      pageCount: Math.max(1, Math.min(40, Number(e.target.value) || 1)),
                    })
                  }
                  className="w-full h-8 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs font-mono focus:outline-none focus:border-[#D93025]"
                />
              </label>
            </div>

            {/* 4. Custom Stamps ("Revised ✓", "Ask Teacher", "VIP", + Custom) */}
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
              <div className="flex items-center justify-between">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Stamp className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Custom Stamps (place on PDF or bake into register)</span>
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {stamps.map((st) => {
                  const selected = selectedStampIds.includes(st.id);
                  return (
                    <div
                      key={st.id}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] ${
                        selected
                          ? 'border-[#D93025] bg-[#D93025]/5'
                          : 'border-[#DCE1EA] dark:border-[#2A364B]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStampIds((prev) =>
                            prev.includes(st.id)
                              ? prev.filter((id) => id !== st.id)
                              : [...prev, st.id]
                          )
                        }
                        style={{color: st.color}}
                        className="font-bold tracking-wide cursor-pointer inline-flex items-center gap-1"
                        title="Toggle inclusion in new register PDF"
                      >
                        {selected && <Check className="w-3 h-3" />}
                        <span>{st.label}</span>
                      </button>
                      {onPlaceStampOnPdf && (
                        <button
                          type="button"
                          onClick={() => {
                            onPlaceStampOnPdf(st);
                            onClose();
                          }}
                          className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-[#D93025] hover:text-white cursor-pointer"
                          title={`Stamp "${st.label}" onto current PDF page`}
                        >
                          Place
                        </button>
                      )}
                      {!st.builtIn && (
                        <button
                          type="button"
                          onClick={() => {
                            setStamps(deleteUserCustomStamp(st.id));
                            setSelectedStampIds((p) => p.filter((x) => x !== st.id));
                          }}
                          className="p-0.5 text-slate-400 hover:text-[#DC2626] cursor-pointer"
                          aria-label={`Delete stamp ${st.label}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add User Custom Stamp */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newStampLabel}
                  onChange={(e) => setNewStampLabel(e.target.value)}
                  placeholder='New stamp (e.g. "Memorise", "Doubt?")'
                  className="flex-1 min-w-[160px] h-8 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs focus:outline-none focus:border-[#D93025]"
                />
                <div className="flex items-center gap-1">
                  {STAMP_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewStampColor(hex)}
                      style={{backgroundColor: hex}}
                      className={`w-5 h-5 rounded-full border border-black/20 cursor-pointer ${
                        newStampColor === hex
                          ? 'ring-2 ring-offset-1 ring-[#D93025]'
                          : ''
                      }`}
                      aria-label={`Stamp color ${hex}`}
                    />
                  ))}
                </div>
                <select
                  value={newStampBorder}
                  onChange={(e) =>
                    setNewStampBorder(
                      e.target.value as 'solid' | 'double' | 'dashed'
                    )
                  }
                  className="h-8 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#0F141E] px-2 text-[11px]"
                  aria-label="Stamp border style"
                >
                  <option value="double">Double</option>
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                </select>
                <button
                  type="button"
                  disabled={!newStampLabel.trim()}
                  onClick={() => {
                    const next = saveUserCustomStamp(
                      newStampLabel,
                      newStampColor,
                      newStampBorder
                    );
                    setStamps(next);
                    const added = next[next.length - 1];
                    if (added) {
                      setSelectedStampIds((prev) => [...prev, added.id]);
                    }
                    setNewStampLabel('');
                  }}
                  className="h-8 px-2.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] hover:border-[#D93025] disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Stamp</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-[#64748B] dark:text-slate-400">
            Vector PDF export · 100% offline
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleApplyToNotebook}
              className="h-9 px-3.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#182030] hover:border-[#D93025] text-xs font-semibold cursor-pointer"
            >
              Apply to Notebook View
            </button>
            {onCreateRegisterPdf && (
              <button
                type="button"
                disabled={creatingPdf}
                onClick={() => void handleGeneratePdf()}
                className="h-9 px-4 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>
                  {creatingPdf ? 'Generating…' : 'Create Register PDF'}
                </span>
              </button>
            )}
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
};
