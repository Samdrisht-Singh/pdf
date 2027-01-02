import {BarChart3, Plus, Trash2, X} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  CHART_PALETTES,
  createDefaultChart,
  renderChartToSvg,
} from '../engines/chartEngine';
import type {
  ChartData,
  ChartLegendPosition,
  ChartPaletteId,
  ChartType,
} from '../types/document';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

interface ChartStudioModalProps {
  open: boolean;
  initialChart?: ChartData | null;
  isDark?: boolean;
  onSave: (chart: ChartData) => void;
  onDelete?: () => void;
  onClose: () => void;
}

const CHART_TYPES: Array<{id: ChartType; label: string}> = [
  {id: 'column-clustered', label: 'Column'},
  {id: 'column-stacked', label: 'Stacked Col'},
  {id: 'bar', label: 'Bar'},
  {id: 'line', label: 'Line'},
  {id: 'pie', label: 'Pie'},
  {id: 'doughnut', label: 'Doughnut'},
  {id: 'scatter', label: 'Scatter'},
];

export const ChartStudioModal: React.FC<ChartStudioModalProps> = ({
  open,
  initialChart,
  isDark = false,
  onSave,
  onDelete,
  onClose,
}) => {
  const {isFeatureLocked} = useLicense();
  const [draft, setDraft] = useState<ChartData>(
    () => initialChart ?? createDefaultChart('column-clustered')
  );

  React.useEffect(() => {
    if (open) {
      setDraft(initialChart ? structuredClone(initialChart) : createDefaultChart('column-clustered'));
    }
  }, [open, initialChart]);

  const svgMarkup = useMemo(
    () => renderChartToSvg(draft, 520, 270, isDark),
    [draft, isDark]
  );

  React.useEffect(() => {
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
    enterDurationMs: 190,
    exitDurationMs: 140,
  });

  if (!modalPresence.isMounted) return null;

  const updateCategory = (idx: number, val: string) => {
    const next = [...draft.categories];
    next[idx] = val;
    setDraft({...draft, categories: next});
  };

  const updateSeriesName = (sIdx: number, val: string) => {
    const next = draft.series.map((s, i) => (i === sIdx ? {...s, name: val} : s));
    setDraft({...draft, series: next});
  };

  const updateValue = (sIdx: number, cIdx: number, raw: string) => {
    const num = Number(raw);
    const next = draft.series.map((s, i) => {
      if (i !== sIdx) return s;
      const vals = [...s.values];
      vals[cIdx] = Number.isFinite(num) ? num : 0;
      return {...s, values: vals};
    });
    setDraft({...draft, series: next});
  };

  const addCategory = () => {
    const nextCats = [...draft.categories, `Item ${draft.categories.length + 1}`];
    const nextSeries = draft.series.map((s) => ({
      ...s,
      values: [...s.values, 50],
      xValues: [...(s.xValues ?? s.values.map((_, i) => i + 1)), nextCats.length],
    }));
    setDraft({...draft, categories: nextCats, series: nextSeries});
  };

  const removeCategory = (idx: number) => {
    if (draft.categories.length <= 1) return;
    setDraft({
      ...draft,
      categories: draft.categories.filter((_, i) => i !== idx),
      series: draft.series.map((s) => ({
        ...s,
        values: s.values.filter((_, i) => i !== idx),
        xValues: s.xValues?.filter((_, i) => i !== idx),
      })),
    });
  };

  const addSeries = () => {
    if (draft.series.length >= 6) return;
    setDraft({
      ...draft,
      series: [
        ...draft.series,
        {
          name: `Series ${draft.series.length + 1}`,
          values: draft.categories.map(() => 60),
          xValues: draft.categories.map((_, i) => i + 1),
        },
      ],
    });
  };

  const removeSeries = (sIdx: number) => {
    if (draft.series.length <= 1) return;
    setDraft({
      ...draft,
      series: draft.series.filter((_, i) => i !== sIdx),
    });
  };

  return (
    <div
      onClick={onClose}
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
    >
      <div
        role="dialog"
        aria-label="Chart Studio"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden text-xs text-[#141B29] dark:text-slate-100 ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <BarChart3 className="w-4 h-4 text-[#D93025]" />
            <span>{initialChart ? 'Edit Chart' : 'Insert Offline Chart'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Chart Studio"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isFeatureLocked('exam-os') ? (
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
            <ProFeatureGateCard featureKey="exam-os" />
          </div>
        ) : (
        <>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Chart type bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CHART_TYPES.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => setDraft({...draft, type: ct.id})}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                  draft.type === ct.id
                    ? 'border-[#D93025] bg-[#D93025] text-white'
                    : 'border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025]'
                }`}
              >
                {ct.label}
              </button>
            ))}
          </div>

          {/* Live SVG preview (isolated image context, no inline DOM injection) */}
          <div className="w-full h-[250px] rounded-xl overflow-hidden bg-[#F8FAFC] dark:bg-[#0F141E] flex items-center justify-center">
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`}
              alt={draft.title || 'Chart preview'}
              className="w-full h-full object-contain"
              draggable={false}
            />
          </div>

          {/* Labels & style options */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
                Chart Title
              </span>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({...draft, title: e.target.value})}
                className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
                X-Axis Label
              </span>
              <input
                type="text"
                value={draft.xAxisLabel}
                onChange={(e) => setDraft({...draft, xAxisLabel: e.target.value})}
                className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
                Y-Axis Label
              </span>
              <input
                type="text"
                value={draft.yAxisLabel}
                onChange={(e) => setDraft({...draft, yAxisLabel: e.target.value})}
                className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] text-[#5A6578] dark:text-slate-400">Palette</span>
              <select
                value={draft.palette}
                onChange={(e) =>
                  setDraft({...draft, palette: e.target.value as ChartPaletteId})
                }
                className="h-7 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
              >
                {Object.entries(CHART_PALETTES).map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] text-[#5A6578] dark:text-slate-400">Legend</span>
              <select
                value={draft.legendPosition}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    legendPosition: e.target.value as ChartLegendPosition,
                  })
                }
                className="h-7 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
              >
                <option value="bottom">Bottom</option>
                <option value="top">Top</option>
                <option value="right">Right</option>
                <option value="none">Hidden</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showDataLabels}
                onChange={(e) =>
                  setDraft({...draft, showDataLabels: e.target.checked})
                }
                className="accent-[#D93025]"
              />
              <span>Show data labels</span>
            </label>
          </div>

          {/* Mini Editable Spreadsheet */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[11px]">Chart Data</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={addCategory}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Row</span>
                </button>
                <button
                  type="button"
                  onClick={addSeries}
                  disabled={draft.series.length >= 6}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] disabled:opacity-40 text-[11px] cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Series</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#DDE2EA] dark:border-[#283347]">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] dark:bg-[#0F141E]">
                    <th className="p-1.5 border-b border-r border-[#DDE2EA] dark:border-[#283347] text-left font-semibold">
                      Category
                    </th>
                    {draft.series.map((s, sIdx) => (
                      <th
                        key={sIdx}
                        className="p-1.5 border-b border-r border-[#DDE2EA] dark:border-[#283347]"
                      >
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={s.name}
                            onChange={(e) => updateSeriesName(sIdx, e.target.value)}
                            className="w-24 bg-transparent font-semibold focus:outline-none"
                          />
                          {draft.series.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeSeries(sIdx)}
                              className="text-[#64748B] hover:text-[#D93025] cursor-pointer"
                              aria-label="Remove series"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="w-7 border-b border-[#DDE2EA] dark:border-[#283347]" />
                  </tr>
                </thead>
                <tbody>
                  {draft.categories.map((cat, cIdx) => (
                    <tr key={cIdx} className="border-b last:border-b-0 border-[#E2E8F0] dark:border-[#243044]">
                      <td className="p-1 border-r border-[#DDE2EA] dark:border-[#283347]">
                        <input
                          type="text"
                          value={cat}
                          onChange={(e) => updateCategory(cIdx, e.target.value)}
                          className="w-28 px-1 py-0.5 bg-transparent focus:outline-none"
                        />
                      </td>
                      {draft.series.map((s, sIdx) => (
                        <td
                          key={sIdx}
                          className="p-1 border-r border-[#DDE2EA] dark:border-[#283347]"
                        >
                          <input
                            type="number"
                            value={s.values[cIdx] ?? 0}
                            onChange={(e) => updateValue(sIdx, cIdx, e.target.value)}
                            className="w-20 px-1 py-0.5 bg-transparent font-mono focus:outline-none"
                          />
                        </td>
                      ))}
                      <td className="p-1 text-center">
                        {draft.categories.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCategory(cIdx)}
                            className="text-[#64748B] hover:text-[#D93025] cursor-pointer"
                            aria-label="Delete row"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
          {onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Chart</span>
            </button>
          ) : (
            <span className="text-[11px] text-[#64748B] dark:text-slate-400">
              100% offline vector SVG &amp; PDF export
            </span>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold cursor-pointer"
            >
              {initialChart ? 'Save Chart' : 'Insert Chart'}
            </button>
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
};
