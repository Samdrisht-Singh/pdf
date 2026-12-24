import {Star} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  loadAndRegisterAllCustomFonts,
  subscribeCustomFonts,
} from '../engines/customFontsDb';
import {
  getAllAvailableFonts,
  type BundledFontCatalogEntry,
} from '../engines/handwritingFontsEngine';
import type {NotebookFontFamily, TextEditFontFamily} from '../types/document';
import {
  loadFavouriteFonts,
  subscribeFavouriteFonts,
  toggleFavouriteFont,
} from '../utils/fontPickerStorage';

interface FavoriteFontsSectionProps {
  activeDefaultFont?: string;
  onUseAsDefault: (fontFamily: NotebookFontFamily) => void;
}

const STARTER_FAV_IDS = ['kalam', 'caveat', 'patrick-hand', 'sans'] as const;

export const FavoriteFontsSection: React.FC<FavoriteFontsSectionProps> = ({
  activeDefaultFont,
  onUseAsDefault,
}) => {
  const [favourites, setFavourites] = useState<TextEditFontFamily[]>(() =>
    loadFavouriteFonts()
  );
  const [customFontsTick, setCustomFontsTick] = useState(0);

  useEffect(() => {
    void loadAndRegisterAllCustomFonts();
    const unsubCustom = subscribeCustomFonts(() =>
      setCustomFontsTick((v) => v + 1)
    );
    const unsubFav = subscribeFavouriteFonts(() =>
      setFavourites(loadFavouriteFonts())
    );
    return () => {
      unsubCustom();
      unsubFav();
    };
  }, []);

  const availableFonts = useMemo(() => {
    void customFontsTick;
    return getAllAvailableFonts();
  }, [customFontsTick]);

  const favouriteEntries = useMemo(
    () =>
      favourites
        .map((id) => availableFonts.find((f) => f.id === id))
        .filter((f): f is BundledFontCatalogEntry => Boolean(f)),
    [availableFonts, favourites]
  );

  const starterSuggestions = useMemo(
    () =>
      STARTER_FAV_IDS.map((id) =>
        availableFonts.find((f) => f.id === id)
      ).filter((f): f is BundledFontCatalogEntry => Boolean(f)),
    [availableFonts]
  );

  const getSourceLabel = (entry: BundledFontCatalogEntry) => {
    if (entry.isCustom) return 'Imported';
    if (entry.isSystem) return 'Laptop';
    if (entry.category === 'handwriting') return 'Handwriting';
    return 'Bundled';
  };

  return (
    <div
      data-testid="favorite-fonts-section"
      className="rounded-xl border border-amber-200/90 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/15 p-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
          <span className="text-[11.5px] font-semibold text-[#141B29] dark:text-slate-100">
            Favorite Fonts ({favouriteEntries.length})
          </span>
        </div>
        <span className="text-[10px] text-[#64748B] dark:text-slate-400 shrink-0">
          Synced across all pickers
        </span>
      </div>

      {favouriteEntries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-amber-300/80 dark:border-amber-800/60 bg-white/70 dark:bg-[#0F141E]/60 px-2.5 py-2 space-y-2">
          <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400 leading-snug">
            Star any bundled, imported, or laptop font to keep it at the top of Settings, Notebook, Templates, and Sticky Notes.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {starterSuggestions.map((entry) => (
              <button
                key={entry.id}
                type="button"
                data-favorite-starter-btn={entry.id}
                onClick={() => setFavourites(toggleFavouriteFont(entry.id))}
                className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] hover:border-amber-400 px-2 py-1 text-[11px] text-[#141B29] dark:text-slate-100 cursor-pointer transition-colors"
                style={{fontFamily: entry.cssFamily}}
              >
                <Star className="w-3 h-3 text-amber-500 shrink-0" />
                <span>{entry.shortLabel}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
          {favouriteEntries.map((entry) => {
            const isDefault = activeDefaultFont === entry.id;
            return (
              <div
                key={entry.id}
                data-favorite-font-row={entry.id}
                className={`rounded-lg border px-2.5 py-1.5 flex items-center gap-2 bg-white dark:bg-[#151C28] ${
                  isDefault
                    ? 'border-[#D93025]'
                    : 'border-[#E2E8F0] dark:border-[#283347]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[14px] leading-tight font-medium text-[#141B29] dark:text-slate-100 truncate"
                      style={{fontFamily: entry.cssFamily}}
                    >
                      {entry.label}
                    </span>
                    <span
                      className={`text-[9.5px] px-1.5 py-0.5 rounded font-medium ${
                        entry.isCustom
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : entry.isSystem
                            ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300'
                      }`}
                    >
                      {getSourceLabel(entry)}
                    </span>
                  </div>
                  <div
                    className="text-[11.5px] text-[#5A6578] dark:text-slate-400 truncate mt-0.5"
                    style={{fontFamily: entry.cssFamily}}
                  >
                    {entry.previewSample}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-favorite-font-use={entry.id}
                    onClick={() => onUseAsDefault(entry.id as NotebookFontFamily)}
                    className={`rounded-md border px-2 text-[10.5px] font-medium cursor-pointer transition-colors min-h-[34px] xl:min-h-7 ${
                      isDefault
                        ? 'border-[#D93025] bg-[#D93025] text-white'
                        : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] hover:text-[#D93025] text-[#334155] dark:text-slate-200'
                    }`}
                  >
                    {isDefault ? 'Default' : 'Use'}
                  </button>
                  <button
                    type="button"
                    data-favorite-font-unstar={entry.id}
                    onClick={() => setFavourites(toggleFavouriteFont(entry.id))}
                    title={`Remove ${entry.label} from favorites`}
                    aria-label={`Remove ${entry.label} from favorites`}
                    className="flex items-center justify-center rounded-md border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-500 hover:text-amber-600 cursor-pointer min-w-[34px] min-h-[34px] xl:min-w-7 xl:min-h-7"
                  >
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
