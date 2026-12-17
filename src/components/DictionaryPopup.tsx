import {
  BookA,
  BookMarked,
  BookPlus,
  Check,
  Copy,
  Database,
  History,
  Layers,
  Plus,
  Search,
  Trash2,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {DictionarySourceMetadata} from '../../scripts/build-dictionary';
import {
  clearLookupHistory,
  deleteCustomDictionaryEntry,
  ensureDictionaryReady,
  getDictionaryPackStatuses,
  getDictionarySources,
  listCustomDictionaryEntries,
  listLookupHistory,
  listMySavedWords,
  lookupWordOrPhrase,
  recordLookupHistory,
  removeSavedWord,
  saveCustomDictionaryEntry,
  saveWordToMyList,
  speakWordOffline,
  type CustomDictionaryEntry,
  type DictionaryHistoryItem,
  type DictionaryPackStatus,
  type SavedWordListItem,
  type TranslationLang,
} from '../engines/dictionaryEngine';
import {formatBytes} from '../utils/download';
import {FloatingPanel} from './FloatingPanel';

export interface DictionaryPopupProps {
  open: boolean;
  initialQuery?: string;
  initialTab?: 'lookup' | 'wordlist' | 'sources';
  avoidRect?: {left: number; top: number; right: number; bottom: number} | null;
  docName?: string;
  pageNumber?: number;
  onClose: () => void;
  onAddToNotes?: (formattedText: string) => void;
  onAddToFlashcards?: (card: {front: string; back: string; pageNumber?: number}) => void;
  onOpenSettingsPacks?: () => void;
  onNotify?: (kind: 'success' | 'info' | 'error', title: string, detail?: string) => void;
}

export const DictionaryPopup: React.FC<DictionaryPopupProps> = ({
  open,
  initialQuery = '',
  initialTab = 'lookup',
  avoidRect = null,
  docName,
  pageNumber,
  onClose,
  onAddToNotes,
  onAddToFlashcards,
  onOpenSettingsPacks,
  onNotify,
}) => {
  const [tab, setTab] = useState<'lookup' | 'wordlist' | 'sources'>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [sourceLang, setSourceLang] = useState<TranslationLang>('auto');
  const [readyTick, setReadyTick] = useState(0);
  const [loadingPacks, setLoadingPacks] = useState(false);

  const [history, setHistory] = useState<DictionaryHistoryItem[]>([]);
  const [savedWords, setSavedWords] = useState<SavedWordListItem[]>([]);
  const [customEntries, setCustomEntries] = useState<CustomDictionaryEntry[]>([]);
  const [sources, setSources] = useState<DictionarySourceMetadata[]>([]);
  const [packStatuses, setPackStatuses] = useState<DictionaryPackStatus[]>([]);

  const [justSavedWord, setJustSavedWord] = useState<string | null>(null);
  const [justCopied, setJustCopied] = useState(false);

  // Custom entry editor (shown when word or HI/PA translation is not found, or from Word List)
  const [customFormOpen, setCustomFormOpen] = useState(false);
  const [customWord, setCustomWord] = useState('');
  const [customPos, setCustomPos] = useState('noun');
  const [customMeaning, setCustomMeaning] = useState('');
  const [customExample, setCustomExample] = useState('');
  const [customHindi, setCustomHindi] = useState('');
  const [customHindiTranslit, setCustomHindiTranslit] = useState('');
  const [customPunjabi, setCustomPunjabi] = useState('');
  const [customPunjabiTranslit, setCustomPunjabiTranslit] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);

  const refreshCollections = useCallback(async () => {
    const [h, wl, ce, srcs, statuses] = await Promise.all([
      listLookupHistory(),
      listMySavedWords(),
      listCustomDictionaryEntries(),
      getDictionarySources(),
      getDictionaryPackStatuses(),
    ]);
    setHistory(h);
    setSavedWords(wl);
    setCustomEntries(ce);
    setSources(srcs);
    setPackStatuses(statuses);
  }, []);

  // Lazy load IndexedDB dictionary packs only when the popup is actually opened
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingPacks(true);
    void ensureDictionaryReady()
      .then(() => refreshCollections())
      .then(() => {
        if (!cancelled) {
          setReadyTick((t) => t + 1);
          setLoadingPacks(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingPacks(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, refreshCollections]);

  useEffect(() => {
    if (!open) return;
    if (initialTab) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery.trim());
    if (initialQuery.trim()) {
      setTab('lookup');
    }
    setCustomFormOpen(false);
    const timer = window.setTimeout(() => {
      if (initialTab === 'lookup' || initialQuery.trim()) {
        inputRef.current?.focus();
      }
    }, 40);
    return () => window.clearTimeout(timer);
  }, [open, initialQuery, initialTab]);

  const result = useMemo(() => {
    void readyTick;
    if (!query.trim()) return null;
    return lookupWordOrPhrase(query, {sourceLang});
  }, [query, sourceLang, readyTick]);

  // Record valid lookups in persistent local history
  useEffect(() => {
    if (!open || !result || !result.found || result.isSentenceWarning) return;
    const headword = result.resolvedLemma || result.normalizedQuery;
    if (!headword) return;
    recordLookupHistory(headword, sourceLang);
    void listLookupHistory().then(setHistory);
  }, [open, result?.found, result?.resolvedLemma, result?.normalizedQuery, result?.isSentenceWarning, sourceLang]);

  const navigateToWord = (nextWord: string) => {
    setQuery(nextWord);
    setTab('lookup');
    setCustomFormOpen(false);
  };

  const openCustomFormPrefilled = () => {
    const baseWord = result?.resolvedLemma || result?.normalizedQuery || query.trim();
    setCustomWord(baseWord);
    setCustomPos(result?.meanings[0]?.posCode || 'noun');
    setCustomMeaning(result?.userEntry?.meaning || result?.meanings[0]?.definition || '');
    setCustomExample(result?.userEntry?.example || result?.meanings[0]?.examples[0] || '');
    setCustomHindi(result?.userEntry?.hindi || result?.hindi?.devanagari || '');
    setCustomHindiTranslit(
      result?.userEntry?.hindiTranslit || result?.hindi?.translit || ''
    );
    setCustomPunjabi(result?.userEntry?.punjabi || result?.punjabi?.gurmukhi || '');
    setCustomPunjabiTranslit(
      result?.userEntry?.punjabiTranslit || result?.punjabi?.translit || ''
    );
    setCustomFormOpen(true);
  };

  const handleSaveCustomEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customWord.trim() || (!customMeaning.trim() && !customHindi.trim() && !customPunjabi.trim())) {
      onNotify?.('error', 'Enter a word and at least one meaning or translation');
      return;
    }
    await saveCustomDictionaryEntry({
      word: customWord.trim(),
      pos: customPos.trim() || 'noun',
      meaning: customMeaning.trim() || customWord.trim(),
      example: customExample.trim() || undefined,
      hindi: customHindi.trim() || undefined,
      hindiTranslit: customHindiTranslit.trim() || undefined,
      punjabi: customPunjabi.trim() || undefined,
      punjabiTranslit: customPunjabiTranslit.trim() || undefined,
    });
    setCustomFormOpen(false);
    setQuery(customWord.trim());
    setTab('lookup');
    setReadyTick((t) => t + 1);
    await refreshCollections();
    onNotify?.('success', `Saved custom entry for "${customWord.trim()}"`);
  };

  const handleSaveWordToList = async () => {
    if (!result || !result.found) return;
    const headword = result.resolvedLemma || result.query;
    const primaryMeaning = result.meanings[0]?.definition || headword;
    await saveWordToMyList({
      word: headword,
      pos: result.meanings[0]?.pos || 'word',
      meaning: primaryMeaning,
      hindi: result.hindi?.devanagari,
      punjabi: result.punjabi?.gurmukhi,
      docName,
      pageNumber,
    });
    setJustSavedWord(headword.toLowerCase());
    window.setTimeout(() => setJustSavedWord(null), 1800);
    setSavedWords(await listMySavedWords());
    onNotify?.('success', `Saved "${headword}" to my word list`);
  };

  const handleAddToFlashcards = () => {
    if (!result || !result.found) return;
    const headword = result.resolvedLemma || result.query;
    const def = result.meanings[0]?.definition || '';
    const hiLine = result.hindi ? `Hindi: ${result.hindi.devanagari} (${result.hindi.translit})` : '';
    const paLine = result.punjabi ? `Punjabi: ${result.punjabi.gurmukhi} (${result.punjabi.translit})` : '';
    const back = [def, hiLine, paLine].filter(Boolean).join('\n');
    onAddToFlashcards?.({
      front: headword,
      back: back || headword,
      pageNumber,
    });
    onNotify?.('success', `Added "${headword}" to flashcards`);
  };

  const handleAddToNotes = () => {
    if (!result || !result.found) return;
    const headword = result.resolvedLemma || result.query;
    const pos = result.meanings[0]?.pos ? ` (${result.meanings[0].pos})` : '';
    const def = result.meanings[0]?.definition || '';
    const hiPart = result.hindi ? ` · HI: ${result.hindi.devanagari} (${result.hindi.translit})` : '';
    const paPart = result.punjabi ? ` · PA: ${result.punjabi.gurmukhi} (${result.punjabi.translit})` : '';
    const line = `**${headword}**${pos}: ${def}${hiPart}${paPart}`;
    onAddToNotes?.(line);
    onNotify?.('success', `Added "${headword}" to notes`);
  };

  const handleCopyEntry = async () => {
    if (!result) return;
    const headword = result.resolvedLemma || result.query;
    const lines = [
      `${headword}${result.pronunciation ? ` ${result.pronunciation}` : ''}`,
      ...result.meanings.slice(0, 3).map((m, i) => `${i + 1}. (${m.pos}) ${m.definition}`),
    ];
    if (result.hindi) {
      lines.push(`Hindi: ${result.hindi.devanagari} (${result.hindi.translit})`);
    }
    if (result.punjabi) {
      lines.push(`Punjabi: ${result.punjabi.gurmukhi} (${result.punjabi.translit})`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setJustCopied(true);
      window.setTimeout(() => setJustCopied(false), 1500);
      onNotify?.('success', `Copied "${headword}"`);
    } catch {
      onNotify?.('info', 'Clipboard unavailable');
    }
  };

  const handleSpeak = (text: string, lang: 'en' | 'hi' | 'pa') => {
    const res = speakWordOffline(text, lang);
    if (!res.ok) {
      onNotify?.('info', 'Audio voice unavailable', res.reason);
    }
  };

  if (!open) return null;

  const headword = result?.resolvedLemma || result?.query || '';
  const hiPackInstalled =
    packStatuses.find((p) => p.id === 'hi')?.installed ?? true;
  const paPackInstalled =
    packStatuses.find((p) => p.id === 'pa')?.installed ?? true;

  return (
    <FloatingPanel
      panelId="dictionary-translator"
      title="Dictionary & Translator"
      open={open}
      onClose={onClose}
      avoidRect={avoidRect}
      defaultWidth={400}
      defaultHeight={460}
      minWidth={300}
      maxWidth={560}
      headerExtra={
        <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 mr-1">
          EN · हिं · ਪੰ
        </span>
      }
    >
      <div className="p-3 space-y-2.5 text-xs text-[#141B29] dark:text-slate-100">
        {/* Sub-navigation */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#0F141E]">
          <button
            type="button"
            onClick={() => setTab('lookup')}
            className={`h-7 px-1.5 rounded-md inline-flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
              tab === 'lookup'
                ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-xs'
                : 'text-[#5A6578] dark:text-slate-400'
            }`}
          >
            <BookA className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Meaning</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('wordlist');
              void refreshCollections();
            }}
            className={`h-7 px-1.5 rounded-md inline-flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
              tab === 'wordlist'
                ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-xs'
                : 'text-[#5A6578] dark:text-slate-400'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Word List ({savedWords.length + customEntries.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('sources');
              void refreshCollections();
            }}
            className={`h-7 px-1.5 rounded-md inline-flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
              tab === 'sources'
                ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-xs'
                : 'text-[#5A6578] dark:text-slate-400'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Sources</span>
          </button>
        </div>

        {/* TAB 1: LOOKUP & TRANSLATE */}
        {tab === 'lookup' && (
          <div className="space-y-2.5">
            {/* Search & Direction Bar */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCustomFormOpen(false);
                  }}
                  placeholder="Type English, हिन्दी, or ਪੰਜਾਬੀ word..."
                  className="w-full h-8 pl-7 pr-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-xs focus:outline-none focus:border-[#D93025]"
                  aria-label="Dictionary lookup word or short phrase"
                />
              </div>
              <select
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value as TranslationLang)}
                className="h-8 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-[11px] font-medium cursor-pointer"
                aria-label="Source language filter"
              >
                <option value="auto">Auto</option>
                <option value="en">EN</option>
                <option value="hi">HI</option>
                <option value="pa">PA</option>
              </select>
            </div>

            <div className="flex items-center justify-between text-[10.5px] text-[#5A6578] dark:text-slate-400">
              <span>Words &amp; short phrases only · 100% offline</span>
              {result && !result.isSentenceWarning && result.normalizedQuery && (
                <span className="font-mono tabular-nums">
                  {result.lookupMs.toFixed(1)} ms
                </span>
              )}
            </div>

            {loadingPacks && (
              <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 py-2 text-[11px] text-[#5A6578] dark:text-slate-400">
                Loading offline dictionary indexes from local storage…
              </div>
            )}

            {/* Empty query state: recent history */}
            {!query.trim() && (
              <div className="space-y-2 py-2">
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                  Select a word and tap Meaning, click Meaning in the top bar (Alt+D), or type a word below to translate between English, Hindi (हिन्दी), and Punjabi (ਪੰਜਾਬੀ).
                </p>
                {history.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        <History className="w-3 h-3" />
                        <span>Recent lookups</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void clearLookupHistory().then(() => setHistory([]))
                        }
                        className="text-[10.5px] text-[#64748B] hover:text-[#D93025] cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {history.slice(0, 14).map((h) => (
                        <button
                          key={h.word}
                          type="button"
                          onClick={() => navigateToWord(h.word)}
                          className="px-2 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] hover:border-[#D93025] text-[11px] font-medium cursor-pointer"
                        >
                          {h.word}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Full sentence limit notice (C3) */}
            {result?.isSentenceWarning && (
              <div className="rounded-lg border border-amber-400/70 bg-amber-50/90 dark:bg-amber-950/35 p-2.5 space-y-2 text-[11px] text-amber-950 dark:text-amber-200">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      Full sentences aren’t translated offline
                    </div>
                    <p className="mt-0.5 leading-snug opacity-90">
                      This offline dictionary translates single words and short phrases only between English, Hindi, and Punjabi. Tap a word below to look it up:
                    </p>
                  </div>
                </div>
                {result.sentenceWords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {result.sentenceWords.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => navigateToWord(w)}
                        className="px-2 py-0.5 rounded-md border border-amber-500/40 bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 hover:border-[#D93025] font-medium cursor-pointer"
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Word / Short-Phrase Result */}
            {result && !result.isSentenceWarning && result.found && (
              <div className="space-y-2.5">
                {/* Headword & Pronunciation + Offline Audio */}
                <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-2.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <h3
                          className="text-base font-bold text-[#141B29] dark:text-slate-100"
                          style={{fontFamily: 'var(--font-display)'}}
                        >
                          {headword}
                        </h3>
                        {result.pronunciation && (
                          <span className="font-mono text-[11px] text-[#5A6578] dark:text-slate-400">
                            {result.pronunciation}
                          </span>
                        )}
                      </div>
                      {result.inflectedFrom && (
                        <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                          Inflected form of <strong className="text-[#141B29] dark:text-slate-200">{headword}</strong> (from “{result.inflectedFrom}”)
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSpeak(headword, 'en')}
                      className="h-7 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] hover:border-[#D93025] hover:text-[#D93025] inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer shrink-0"
                      title="Pronounce with offline device voice"
                      aria-label="Play pronunciation"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#D93025]" />
                      <span>Play</span>
                    </button>
                  </div>

                  {/* Hindi (Devanagari + translit) & Punjabi (Gurmukhi + translit) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                    <div className="rounded-md bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] px-2 py-1.5">
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        <span>Hindi (हिन्दी)</span>
                        {result.hindi && (
                          <button
                            type="button"
                            onClick={() => handleSpeak(result.hindi!.devanagari, 'hi')}
                            className="p-0.5 hover:text-[#D93025] cursor-pointer"
                            title="Play Hindi pronunciation"
                            aria-label="Play Hindi audio"
                          >
                            <Volume2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {result.hindi ? (
                        <div className="mt-0.5">
                          <div className="font-devanagari text-sm font-semibold text-[#141B29] dark:text-slate-100 leading-snug">
                            {result.hindi.devanagari}
                          </div>
                          {result.hindi.translit && (
                            <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400 italic">
                              {result.hindi.translit}
                            </div>
                          )}
                          {result.hindi.isApproximate && result.hindi.viaSynonym && (
                            <div className="text-[10px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                              approximate (via ‘{result.hindi.viaSynonym}’)
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="mt-0.5 flex items-center justify-between gap-1 text-[10.5px] text-[#64748B] dark:text-slate-400">
                          <span>
                            {hiPackInstalled ? 'Not found' : 'Pack removed'}
                          </span>
                          <button
                            type="button"
                            onClick={openCustomFormPrefilled}
                            className="text-[#D93025] hover:underline font-medium cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="rounded-md bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] px-2 py-1.5">
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        <span>Punjabi (ਪੰਜਾਬੀ)</span>
                        {result.punjabi && (
                          <button
                            type="button"
                            onClick={() => handleSpeak(result.punjabi!.gurmukhi, 'pa')}
                            className="p-0.5 hover:text-[#D93025] cursor-pointer"
                            title="Play Punjabi pronunciation"
                            aria-label="Play Punjabi audio"
                          >
                            <Volume2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {result.punjabi ? (
                        <div className="mt-0.5">
                          <div className="font-gurmukhi text-sm font-semibold text-[#141B29] dark:text-slate-100 leading-snug">
                            {result.punjabi.gurmukhi}
                          </div>
                          {result.punjabi.translit && (
                            <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400 italic">
                              {result.punjabi.translit}
                            </div>
                          )}
                          {result.punjabi.isApproximate && result.punjabi.viaSynonym && (
                            <div className="text-[10px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                              approximate (via ‘{result.punjabi.viaSynonym}’)
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="mt-0.5 flex items-center justify-between gap-1 text-[10.5px] text-[#64748B] dark:text-slate-400">
                          <span>
                            {paPackInstalled ? 'Not found' : 'Pack removed'}
                          </span>
                          <button
                            type="button"
                            onClick={openCustomFormPrefilled}
                            className="text-[#D93025] hover:underline font-medium cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Meanings grouped cleanly with sense-matched Hindi & Punjabi translations */}
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {result.meanings.map((m, idx) => (
                    <div
                      key={`${m.posCode}-${idx}`}
                      className="pb-2 border-b border-[#E2E8F0]/70 dark:border-[#243044]/70 last:border-b-0 last:pb-0 space-y-0.5"
                    >
                      <div className="text-[11.5px] leading-snug">
                        <span className="font-mono text-[10.5px] font-semibold uppercase text-[#D93025] mr-1.5">
                          {idx + 1}. {m.pos}
                        </span>
                        <span className="text-[#141B29] dark:text-slate-100">
                          {m.definition}
                        </span>
                      </div>
                      {((m.hiMeanings && m.hiMeanings.length > 0) ||
                        (m.paMeanings && m.paMeanings.length > 0)) && (
                        <div className="pl-3 pt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                          {m.hiMeanings && m.hiMeanings.length > 0 && (
                            <span className="font-devanagari text-[#334155] dark:text-slate-300">
                              <span className="text-[10px] font-sans font-semibold text-[#64748B] dark:text-slate-400 mr-1">
                                हिं:
                              </span>
                              {m.hiMeanings.map((hm) => hm.target).join(', ')}
                              {m.hiMeanings[0]?.isApproximate &&
                                m.hiMeanings[0]?.viaSynonym && (
                                  <span className="font-sans text-[10px] text-amber-700 dark:text-amber-300 ml-1">
                                    (approximate via ‘{m.hiMeanings[0].viaSynonym}’)
                                  </span>
                                )}
                            </span>
                          )}
                          {m.paMeanings && m.paMeanings.length > 0 && (
                            <span className="font-gurmukhi text-[#334155] dark:text-slate-300">
                              <span className="text-[10px] font-sans font-semibold text-[#64748B] dark:text-slate-400 mr-1">
                                ਪੰ:
                              </span>
                              {m.paMeanings.map((pm) => pm.target).join(', ')}
                              {m.paMeanings[0]?.isApproximate &&
                                m.paMeanings[0]?.viaSynonym && (
                                  <span className="font-sans text-[10px] text-amber-700 dark:text-amber-300 ml-1">
                                    (approximate via ‘{m.paMeanings[0].viaSynonym}’)
                                  </span>
                                )}
                            </span>
                          )}
                        </div>
                      )}
                      {m.examples.length > 0 && (
                        <div className="pl-3 space-y-0.5 text-[11px] italic text-[#5A6578] dark:text-slate-400">
                          {m.examples.slice(0, 2).map((ex, ei) => (
                            <div key={ei}>“{ex}”</div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Clickable Synonyms, Antonyms & Word Forms */}
                {(result.synonyms.length > 0 ||
                  result.antonyms.length > 0 ||
                  result.wordForms.length > 0) && (
                  <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#243044] text-[11px]">
                    {result.synonyms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-[#5A6578] dark:text-slate-400 mr-1">
                          Synonyms:
                        </span>
                        {result.synonyms.slice(0, 8).map((syn) => (
                          <button
                            key={syn}
                            type="button"
                            onClick={() => navigateToWord(syn)}
                            className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                          >
                            {syn}
                          </button>
                        ))}
                      </div>
                    )}
                    {result.antonyms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-[#5A6578] dark:text-slate-400 mr-1">
                          Antonyms:
                        </span>
                        {result.antonyms.slice(0, 8).map((ant) => (
                          <button
                            key={ant}
                            type="button"
                            onClick={() => navigateToWord(ant)}
                            className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                          >
                            {ant}
                          </button>
                        ))}
                      </div>
                    )}
                    {result.wordForms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-[#5A6578] dark:text-slate-400 mr-1">
                          Forms:
                        </span>
                        {result.wordForms.slice(0, 8).map((wf) => (
                          <button
                            key={wf}
                            type="button"
                            onClick={() => navigateToWord(wf)}
                            className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                          >
                            {wf}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {result.userEntry && (
                  <div className="flex items-center justify-between rounded-md bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300/60 dark:border-emerald-700/60 px-2 py-1 text-[10.5px]">
                    <span>Custom user entry</span>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteCustomDictionaryEntry(result.userEntry!.id).then(() =>
                          setReadyTick((t) => t + 1)
                        )
                      }
                      className="text-[#DC2626] hover:underline cursor-pointer"
                    >
                      Remove custom entry
                    </button>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                  <button
                    type="button"
                    onClick={() => void handleSaveWordToList()}
                    className="h-8 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    {justSavedWord === headword.toLowerCase() ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <BookMarked className="w-3.5 h-3.5 text-[#D93025]" />
                    )}
                    <span className="truncate">Save to my word list</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddToFlashcards}
                    disabled={!onAddToFlashcards}
                    className="h-8 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#D93025]" />
                    <span className="truncate">Add to flashcards</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddToNotes}
                    disabled={!onAddToNotes}
                    className="h-8 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    <BookPlus className="w-3.5 h-3.5 text-[#D93025]" />
                    <span className="truncate">Add to notes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyEntry()}
                    className="h-8 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    {justCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span className="truncate">Copy</span>
                  </button>
                </div>
              </div>
            )}

            {/* Not found + close spelling suggestions + Add my own entry */}
            {result && !result.isSentenceWarning && !result.found && (
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-3 space-y-2">
                <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                  “{result.query}” not found in offline packs
                </div>
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                  No translation is guessed offline when a term is missing from your installed packs.
                </p>

                {result.suggestions.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                      Did you mean:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => navigateToWord(sug)}
                          className="px-2 py-0.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] hover:border-[#D93025] hover:text-[#D93025] text-[11px] font-medium cursor-pointer"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!customFormOpen && (
                  <button
                    type="button"
                    onClick={openCustomFormPrefilled}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add my own entry</span>
                  </button>
                )}
              </div>
            )}

            {/* Custom Entry Form */}
            {customFormOpen && (
              <form
                onSubmit={(e) => void handleSaveCustomEntry(e)}
                className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">
                    Add my own dictionary entry (saved locally)
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomFormOpen(false)}
                    className="text-[10.5px] text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    value={customWord}
                    onChange={(e) => setCustomWord(e.target.value)}
                    placeholder="Word"
                    className="col-span-2 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                    required
                  />
                  <input
                    type="text"
                    value={customPos}
                    onChange={(e) => setCustomPos(e.target.value)}
                    placeholder="POS (noun)"
                    className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                  />
                </div>
                <input
                  type="text"
                  value={customMeaning}
                  onChange={(e) => setCustomMeaning(e.target.value)}
                  placeholder="English meaning or short definition..."
                  className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                />
                <input
                  type="text"
                  value={customExample}
                  onChange={(e) => setCustomExample(e.target.value)}
                  placeholder="Optional example sentence..."
                  className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={customHindi}
                    onChange={(e) => setCustomHindi(e.target.value)}
                    placeholder="हिन्दी (Devanagari)"
                    className="font-devanagari h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                  />
                  <input
                    type="text"
                    value={customHindiTranslit}
                    onChange={(e) => setCustomHindiTranslit(e.target.value)}
                    placeholder="Hindi translit"
                    className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                  />
                  <input
                    type="text"
                    value={customPunjabi}
                    onChange={(e) => setCustomPunjabi(e.target.value)}
                    placeholder="ਪੰਜਾਬੀ (Gurmukhi)"
                    className="font-gurmukhi h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                  />
                  <input
                    type="text"
                    value={customPunjabiTranslit}
                    onChange={(e) => setCustomPunjabiTranslit(e.target.value)}
                    placeholder="Punjabi translit"
                    className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[11px]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full h-7 rounded-md bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Save entry offline
                </button>
              </form>
            )}

            {/* Recent History footer when looking up a word */}
            {query.trim() && history.length > 1 && (
              <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044] flex items-center gap-1.5 overflow-x-auto">
                <History className="w-3 h-3 text-[#64748B] shrink-0" />
                {history.slice(0, 8).map((h) => (
                  <button
                    key={h.word}
                    type="button"
                    onClick={() => navigateToWord(h.word)}
                    className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] text-[10.5px] whitespace-nowrap hover:border-[#D93025] cursor-pointer"
                  >
                    {h.word}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MY SAVED WORD LIST & CUSTOM CONTRIBUTIONS */}
        {tab === 'wordlist' && (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
                Saved words &amp; custom entries
              </span>
              <button
                type="button"
                onClick={() => {
                  setTab('lookup');
                  openCustomFormPrefilled();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:text-[#D93025] text-[10.5px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add my own entry</span>
              </button>
            </div>

            {savedWords.length === 0 && customEntries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CBD2DD] dark:border-[#283347] p-6 text-center text-[11px] text-[#5A6578] dark:text-slate-400">
                No saved words or custom entries yet. Look up a word and tap “Save to my word list” or “+ Add my own entry”.
              </div>
            ) : (
              <div className="space-y-2">
                {customEntries.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      My Contributions ({customEntries.length})
                    </div>
                    {customEntries.map((ce) => (
                      <div
                        key={ce.id}
                        className="rounded-lg border border-emerald-300/60 dark:border-emerald-700/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-2 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => navigateToWord(ce.word)}
                            className="text-xs font-bold text-[#141B29] dark:text-slate-100 hover:text-[#D93025] text-left cursor-pointer"
                          >
                            {ce.word}{' '}
                            <span className="font-mono text-[10px] font-normal text-[#64748B]">
                              ({ce.pos}) · custom
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteCustomDictionaryEntry(ce.id).then(() =>
                                refreshCollections()
                              )
                            }
                            className="p-1 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                            aria-label={`Delete custom entry ${ce.word}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[11px] text-[#5A6578] dark:text-slate-300 leading-snug">
                          {ce.meaning}
                        </p>
                        {(ce.hindi || ce.punjabi) && (
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] pt-0.5">
                            {ce.hindi && (
                              <span className="font-devanagari text-[#141B29] dark:text-slate-200">
                                हिं: {ce.hindi}
                                {ce.hindiTranslit ? ` (${ce.hindiTranslit})` : ''}
                              </span>
                            )}
                            {ce.punjabi && (
                              <span className="font-gurmukhi text-[#141B29] dark:text-slate-200">
                                ਪੰ: {ce.punjabi}
                                {ce.punjabiTranslit ? ` (${ce.punjabiTranslit})` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {savedWords.length > 0 && (
                  <div className="space-y-1.5">
                    {customEntries.length > 0 && (
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        Saved Lookups ({savedWords.length})
                      </div>
                    )}
                    {savedWords.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-2 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => navigateToWord(item.word)}
                            className="text-xs font-bold text-[#141B29] dark:text-slate-100 hover:text-[#D93025] text-left cursor-pointer"
                          >
                            {item.word}{' '}
                            <span className="font-mono text-[10px] font-normal text-[#64748B]">
                              ({item.pos})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void removeSavedWord(item.id).then(() =>
                                refreshCollections()
                              )
                            }
                            className="p-1 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                            aria-label={`Remove ${item.word}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[11px] text-[#5A6578] dark:text-slate-300 leading-snug">
                          {item.meaning}
                        </p>
                        {(item.hindi || item.punjabi) && (
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] pt-0.5">
                            {item.hindi && (
                              <span className="font-devanagari text-[#141B29] dark:text-slate-200">
                                हिं: {item.hindi}
                              </span>
                            )}
                            {item.punjabi && (
                              <span className="font-gurmukhi text-[#141B29] dark:text-slate-200">
                                ਪੰ: {item.punjabi}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: DICTIONARY SOURCES & LICENCES */}
        {tab === 'sources' && (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold">Dictionary sources</h3>
                <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                  Permissive open-source &amp; CC BY-SA 4.0 datasets only. Zero LDC Hindi WordNet or restrictive corpora.
                </p>
              </div>
              {onOpenSettingsPacks && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettingsPacks();
                  }}
                  className="px-2 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[10.5px] font-semibold cursor-pointer shrink-0"
                >
                  Manage packs
                </button>
              )}
            </div>

            {packStatuses.length > 0 && (
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044] text-[10.5px]">
                {packStatuses.map((p) => (
                  <div key={p.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold">{p.label}</span>{' '}
                      <span className="text-[#64748B] dark:text-slate-400 font-mono">
                        ({formatBytes(p.compressedBytes)} · {p.lemmaCount.toLocaleString()} words)
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        p.installed ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#64748B]'
                      }`}
                    >
                      {p.installed ? 'Installed' : 'Removed'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              {sources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-2.5 space-y-1 text-[11px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-[#141B29] dark:text-slate-100">
                      {src.name}
                    </div>
                    <span className="font-mono text-[10px] text-[#D93025] shrink-0">
                      v{src.version}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-medium text-[#334155] dark:text-slate-300">
                    {src.language} · Licence: {src.license}
                    {src.nonCommercialOnly ? ' · NonCommercial only' : ''}
                  </div>
                  <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400 leading-snug">
                    {src.attribution}
                  </p>
                  {src.notes && (
                    <p className="text-[10px] text-[#64748B] dark:text-slate-400">
                      {src.notes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </FloatingPanel>
  );
};
