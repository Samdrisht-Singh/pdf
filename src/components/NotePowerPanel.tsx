import {
  BookMarked,
  Flag,
  Hash,
  Link2,
  ListTree,
  Mic,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import React, {useMemo, useRef, useState} from 'react';
import {
  DEFAULT_COVER_CONFIG,
  NOTEBOOK_STICKERS,
  STICKY_FLAG_MEANINGS,
  WASHI_TAPES,
  addPagePlacement,
  buildTocAndKeywordIndex,
  playSubtleTactileSound,
  removePagePlacement,
  saveNotePowerStore,
  searchLinkedNotes,
  updateDocCover,
  upsertLinkedNote,
  type DoodleBorderStyle,
  type KeywordIndexEntry,
  type NotePowerStore,
  type TocHeadingEntry,
} from '../engines/notePowerEngine';
import type {BookmarkCategory} from '../types/document';
import {FloatingPanel} from './FloatingPanel';

interface NotePowerPanelProps {
  open: boolean;
  docKey: string;
  docName: string;
  currentPage: number;
  numPages: number;
  store: NotePowerStore;
  onUpdateStore: (next: NotePowerStore) => void;
  onJumpToPage: (pageNumber: number) => void;
  onQuickFlagBookmark?: (input: {
    pageNumber: number;
    title: string;
    color: string;
    category: BookmarkCategory;
  }) => void;
  getPagePlainText?: (pageNumber: number) => Promise<string>;
  onClose: () => void;
  onNotify?: (tone: 'success' | 'info' | 'error', title: string, detail?: string) => void;
}

export const NotePowerPanel: React.FC<NotePowerPanelProps> = ({
  open,
  docKey,
  docName,
  currentPage,
  numPages,
  store,
  onUpdateStore,
  onJumpToPage,
  onQuickFlagBookmark,
  getPagePlainText,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'notes' | 'decor' | 'toc' | 'feel'>('notes');

  // Linked notes state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteTagsInput, setNoteTagsInput] = useState('');
  const [linkNoteId, setLinkNoteId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState('');

  // Voice notes
  const [voiceRecording, setVoiceRecording] = useState(false);
  const voiceRecRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartRef = useRef<number>(0);

  // TOC & Keyword Index
  const [indexing, setIndexing] = useState(false);
  const [tocList, setTocList] = useState<TocHeadingEntry[]>([]);
  const [keywordList, setKeywordList] = useState<KeywordIndexEntry[]>([]);

  const docNotes = useMemo(
    () => store.notes.filter((n) => !docKey || n.docKey === docKey),
    [store.notes, docKey]
  );

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const n of docNotes) for (const t of n.tags) s.add(t);
    return Array.from(s).sort();
  }, [docNotes]);

  const filteredNotes = useMemo(
    () => searchLinkedNotes(docNotes, searchQuery, activeTag),
    [docNotes, searchQuery, activeTag]
  );

  const docData = store.byDoc[docKey] ?? {
    cover: {...DEFAULT_COVER_CONFIG, subject: docName.replace(/\.pdf$/i, '')},
    placements: [],
  };

  const pagePlacements = useMemo(
    () => docData.placements.filter((p) => p.pageNumber === currentPage),
    [docData.placements, currentPage]
  );

  const toggleVoiceNote = async () => {
    if (voiceRecording) {
      voiceRecRef.current?.stop();
      setVoiceRecording(false);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onNotify?.('info', 'Voice recording unavailable in this browser');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      voiceStartRef.current = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - voiceStartRef.current) / 1000)
        );
        const blob = new Blob(voiceChunksRef.current, {
          type: rec.mimeType || 'audio/webm',
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result !== 'string') return;
          const next = saveNotePowerStore({
            ...store,
            voiceNotes: [
              {
                id: `vn-${Date.now()}`,
                docKey,
                pageNumber: currentPage,
                title: `Voice note · p.${currentPage}`,
                durationSec,
                audioDataUrl: reader.result,
                tags: [],
                createdAt: Date.now(),
              },
              ...store.voiceNotes,
            ].slice(0, 30),
          });
          onUpdateStore(next);
          onNotify?.('success', `Saved ${durationSec}s local voice note on p.${currentPage}`);
        };
        reader.readAsDataURL(blob);
      };
      voiceRecRef.current = rec;
      rec.start();
      setVoiceRecording(true);
    } catch {
      onNotify?.('info', 'Microphone permission denied');
    }
  };

  const handleBuildTocAndIndex = async () => {
    if (!getPagePlainText || numPages <= 0) return;
    setIndexing(true);
    try {
      const limit = Math.min(numPages, 60);
      const pages: {pageNumber: number; text: string}[] = [];
      for (let p = 1; p <= limit; p++) {
        const text = await getPagePlainText(p);
        pages.push({pageNumber: p, text});
      }
      const {toc, keywords} = buildTocAndKeywordIndex(pages);
      setTocList(toc);
      setKeywordList(keywords);
    } finally {
      setIndexing(false);
    }
  };

  if (!open) return null;

  return (
    <FloatingPanel
      panelId="note-power"
      title="Note Power & Notebook Feel"
      headerExtra={<BookMarked className="w-3.5 h-3.5 text-[#D93025]" />}
      defaultPosition={{x: 84, y: 120}}
      defaultWidth={404}
      minWidth={320}
      maxWidth={540}
      onClose={onClose}
    >
      <div className="p-2.5 space-y-2.5 text-xs">
        {/* Sub-tabs */}
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0F141E]">
          {(
            [
              {id: 'notes', label: 'Links & Voice', icon: Link2},
              {id: 'decor', label: 'Stickers', icon: Sparkles},
              {id: 'toc', label: 'TOC & Index', icon: ListTree},
              {id: 'feel', label: 'Feel', icon: Volume2},
            ] as const
          ).map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-7 px-1 rounded-md inline-flex items-center justify-center gap-1 text-[10.5px] font-medium cursor-pointer ${
                tab === id
                  ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-xs'
                  : 'text-[#5A6578] dark:text-slate-400'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: LINKED NOTES, TAGS & LOCAL VOICE NOTES */}
        {tab === 'notes' && (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder={`Note title (links to p.${currentPage})`}
                  className="flex-1 min-w-0 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => void toggleVoiceNote()}
                  className={`h-7 px-2 rounded inline-flex items-center gap-1 text-[10.5px] font-medium cursor-pointer shrink-0 ${
                    voiceRecording
                      ? 'bg-[#D93025] text-white'
                      : 'border border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-slate-200'
                  }`}
                  title="Record local offline voice note"
                >
                  {voiceRecording ? <Square className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  <span>{voiceRecording ? 'Stop' : 'Voice'}</span>
                </button>
              </div>
              <textarea
                rows={2}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Write note... Use [[p.12]] to link pages and #tags to index"
                className="w-full p-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={noteTagsInput}
                  onChange={(e) => setNoteTagsInput(e.target.value)}
                  placeholder="Tags (comma separated)"
                  className="flex-1 min-w-0 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                {docNotes.length > 0 && (
                  <select
                    value={linkNoteId}
                    onChange={(e) => setLinkNoteId(e.target.value)}
                    className="h-7 max-w-[110px] px-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10px]"
                    title="Link to another note"
                  >
                    <option value="">Link note…</option>
                    {docNotes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!noteTitle.trim() && !noteBody.trim()}
                  onClick={() => {
                    onUpdateStore(
                      upsertLinkedNote(store, {
                        docKey,
                        title: noteTitle.trim() || `Note p.${currentPage}`,
                        body: noteBody,
                        pageNumber: currentPage,
                        extraTags: noteTagsInput.split(','),
                        linkedNoteIds: linkNoteId ? [linkNoteId] : [],
                      })
                    );
                    setNoteTitle('');
                    setNoteBody('');
                    setNoteTagsInput('');
                    setLinkNoteId('');
                  }}
                  className="h-7 px-2.5 rounded bg-[#D93025] text-white text-[10.5px] font-medium disabled:opacity-40 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            {/* Search & Tag Index */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes, tags, or pages..."
                className="flex-1 min-w-0 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
              />
            </div>
            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTag('')}
                  className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
                    !activeTag
                      ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                      : 'border-[#E2E8F0] dark:border-[#243044]'
                  }`}
                >
                  All
                </button>
                {allTags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setActiveTag(activeTag === t ? '' : t)}
                    className={`px-1.5 py-0.5 rounded text-[10px] border inline-flex items-center gap-0.5 cursor-pointer ${
                      activeTag === t
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : 'border-[#E2E8F0] dark:border-[#243044]'
                    }`}
                  >
                    <Hash className="w-2.5 h-2.5" />
                    <span>{t}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Notes List */}
            {filteredNotes.map((n) => (
              <div
                key={n.id}
                className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => n.pageNumber && onJumpToPage(n.pageNumber)}
                    className="font-semibold text-[11px] text-left hover:text-[#D93025] cursor-pointer truncate"
                  >
                    {n.title} {n.pageNumber ? `(p.${n.pageNumber})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStore(
                        saveNotePowerStore({
                          ...store,
                          notes: store.notes.filter((x) => x.id !== n.id),
                        })
                      )
                    }
                    className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                    aria-label="Delete note"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                {n.body && (
                  <p className="text-[10.5px] text-[#5A6578] dark:text-slate-300 whitespace-pre-wrap">
                    {n.body}
                  </p>
                )}
                {(n.linkedPages.length > 0 || n.linkedNoteIds.length > 0 || n.tags.length > 0) && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {n.linkedPages.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => onJumpToPage(p)}
                        className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px] cursor-pointer"
                      >
                        → p.{p}
                      </button>
                    ))}
                    {n.linkedNoteIds.map((nid) => {
                      const target = store.notes.find((x) => x.id === nid);
                      if (!target) return null;
                      return (
                        <button
                          key={nid}
                          type="button"
                          onClick={() => target.pageNumber && onJumpToPage(target.pageNumber)}
                          className="px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[10px] cursor-pointer"
                        >
                          ↗ {target.title}
                        </button>
                      );
                    })}
                    {n.tags.map((t) => (
                      <span
                        key={t}
                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-[#5A6578] dark:text-slate-300"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Voice notes */}
            {store.voiceNotes.filter((v) => !docKey || v.docKey === docKey).map((vn) => (
              <div
                key={vn.id}
                className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1"
              >
                <div className="flex items-center justify-between text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => onJumpToPage(vn.pageNumber)}
                    className="font-semibold hover:text-[#D93025] cursor-pointer"
                  >
                    {vn.title} ({vn.durationSec}s)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStore(
                        saveNotePowerStore({
                          ...store,
                          voiceNotes: store.voiceNotes.filter((x) => x.id !== vn.id),
                        })
                      )
                    }
                    className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                    aria-label="Delete voice note"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <audio controls src={vn.audioDataUrl} className="w-full h-7" />
              </div>
            ))}
          </div>
        )}

        {/* TAB 2: STICKERS, WASHI TAPE, STICKY FLAGS, DOODLE BORDERS & DECORATED COVER */}
        {tab === 'decor' && (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
            {/* Sticky Flags with Meanings */}
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400 flex items-center gap-1">
                <Flag className="w-3 h-3" />
                <span>Pin Sticky Flag to p.{currentPage}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {STICKY_FLAG_MEANINGS.map((fl) => (
                  <button
                    key={fl.id}
                    type="button"
                    onClick={() => {
                      onUpdateStore(
                        addPagePlacement(store, docKey, {
                          pageNumber: currentPage,
                          kind: 'flag',
                          itemId: fl.id,
                          label: fl.label,
                        })
                      );
                      onQuickFlagBookmark?.({
                        pageNumber: currentPage,
                        title: `${fl.label} · p.${currentPage}`,
                        color: fl.color,
                        category: fl.id,
                      });
                    }}
                    style={{borderColor: fl.color, backgroundColor: fl.softBg, color: fl.color}}
                    className="py-1 rounded-md border text-[10.5px] font-semibold cursor-pointer"
                  >
                    {fl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stickers */}
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                Notebook Stickers (add to p.{currentPage})
              </div>
              <div className="grid grid-cols-4 gap-1">
                {NOTEBOOK_STICKERS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      onUpdateStore(
                        addPagePlacement(store, docKey, {
                          pageNumber: currentPage,
                          kind: 'sticker',
                          itemId: st.id,
                          label: st.label,
                        })
                      )
                    }
                    className="py-1 px-1.5 rounded-md border border-[#E2E8F0] dark:border-[#243044] hover:border-[#D93025] inline-flex items-center justify-center gap-1 text-[10.5px] cursor-pointer"
                  >
                    <span style={{color: st.color}} className="text-sm leading-none">
                      {st.symbol}
                    </span>
                    <span className="truncate">{st.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Washi Tape */}
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                Washi Tape Header Strip (p.{currentPage})
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {WASHI_TAPES.map((wt) => (
                  <button
                    key={wt.id}
                    type="button"
                    onClick={() =>
                      onUpdateStore(
                        addPagePlacement(store, docKey, {
                          pageNumber: currentPage,
                          kind: 'washi',
                          itemId: wt.id,
                          label: wt.label,
                        })
                      )
                    }
                    style={{background: wt.bgCss, borderColor: wt.borderColor}}
                    className="h-6 rounded border text-[10px] font-semibold text-[#141B29] cursor-pointer"
                  >
                    {wt.label}
                  </button>
                ))}
              </div>
            </div>

            {pagePlacements.length > 0 && (
              <div className="rounded-lg bg-slate-50 dark:bg-[#0F141E] p-1.5 space-y-1">
                <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                  Pinned on page {currentPage}:
                </div>
                <div className="flex flex-wrap gap-1">
                  {pagePlacements.map((pl) => (
                    <span
                      key={pl.id}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] text-[10px]"
                    >
                      <span>{pl.label || pl.itemId}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStore(removePagePlacement(store, docKey, pl.id))
                        }
                        className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                        aria-label="Remove placement"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Doodle Border Style */}
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                Notebook Page Doodle Border
              </div>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    {id: 'none', label: 'None'},
                    {id: 'hand-drawn', label: 'Sketch'},
                    {id: 'notebook-dots', label: 'Dots'},
                    {id: 'corners', label: 'Corners'},
                    {id: 'wavy', label: 'Soft'},
                  ] as {id: DoodleBorderStyle; label: string}[]
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      onUpdateStore(
                        saveNotePowerStore({
                          ...store,
                          feel: {...store.feel, doodleBorder: b.id},
                        })
                      )
                    }
                    className={`py-1 rounded border text-[10px] cursor-pointer ${
                      store.feel.doodleBorder === b.id
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                        : 'border-[#E2E8F0] dark:border-[#243044]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Decorated Notebook Cover */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[11px]">Decorated Notebook Cover</span>
                <label className="inline-flex items-center gap-1 text-[10.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={docData.cover.enabled}
                    onChange={(e) =>
                      onUpdateStore(
                        updateDocCover(store, docKey, {enabled: e.target.checked})
                      )
                    }
                    className="accent-[#D93025]"
                  />
                  <span>Show cover</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={docData.cover.subject}
                  onChange={(e) =>
                    onUpdateStore(updateDocCover(store, docKey, {subject: e.target.value}))
                  }
                  placeholder="Subject (e.g. Organic Chemistry)"
                  className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                <input
                  type="text"
                  value={docData.cover.studentName}
                  onChange={(e) =>
                    onUpdateStore(
                      updateDocCover(store, docKey, {studentName: e.target.value})
                    )
                  }
                  placeholder="Your Name"
                  className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                {['#D93025', '#2563EB', '#16A34A', '#7C3AED', '#D97706', '#0D9488'].map(
                  (hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateStore(updateDocCover(store, docKey, {accentColor: hex}))
                      }
                      style={{backgroundColor: hex}}
                      className={`w-5 h-5 rounded-full border border-black/20 cursor-pointer ${
                        docData.cover.accentColor === hex
                          ? 'ring-2 ring-offset-1 ring-[#141B29]'
                          : ''
                      }`}
                      aria-label={`Cover colour ${hex}`}
                    />
                  )
                )}
              </div>
              {docData.cover.enabled && (
                <div
                  style={{borderLeftColor: docData.cover.accentColor}}
                  className="rounded-lg border border-l-8 border-[#DDE2EA] dark:border-[#283347] bg-[#FDF8EC] dark:bg-[#1B2230] p-2.5 space-y-0.5"
                >
                  <div className="text-[9.5px] uppercase tracking-wider text-[#64748B]">
                    {docData.cover.subtitle || 'Study Notebook'}
                  </div>
                  <div className="text-sm font-bold text-[#141B29] dark:text-slate-100">
                    {docData.cover.subject || docName.replace(/\.pdf$/i, '')}
                  </div>
                  {docData.cover.studentName && (
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-300">
                      Name: {docData.cover.studentName}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: TABLE OF CONTENTS & KEYWORD INDEX */}
        {tab === 'toc' && (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
            <button
              type="button"
              disabled={indexing}
              onClick={() => void handleBuildTocAndIndex()}
              className="w-full h-8 rounded-lg bg-[#D93025] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50"
            >
              {indexing
                ? 'Scanning headings & keywords…'
                : 'Scan Document for Table of Contents & Keyword Index'}
            </button>

            {tocList.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                  Table of Contents ({tocList.length})
                </div>
                <div className="space-y-0.5">
                  {tocList.map((item, idx) => (
                    <button
                      key={`${item.pageNumber}-${idx}`}
                      type="button"
                      onClick={() => onJumpToPage(item.pageNumber)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer ${
                        item.level === 2 ? 'pl-4 text-[10.5px]' : 'font-medium text-[11px]'
                      }`}
                    >
                      <span className="truncate">{item.title}</span>
                      <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                        p.{item.pageNumber}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {keywordList.length > 0 && (
              <div className="space-y-1 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
                <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                  Keyword Index ({keywordList.length})
                </div>
                <div className="space-y-1">
                  {keywordList.map((kw) => (
                    <div
                      key={kw.term}
                      className="flex items-center justify-between gap-2 text-[10.5px]"
                    >
                      <span className="font-medium text-[#141B29] dark:text-slate-100">
                        {kw.term}
                      </span>
                      <div className="flex flex-wrap gap-1 justify-end">
                        {kw.pages.slice(0, 6).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => onJumpToPage(p)}
                            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:text-[#D93025] font-mono text-[9.5px] cursor-pointer"
                          >
                            p.{p}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: OPTIONAL QUIET NOTEBOOK FEEL (PAGE TURN, PEN SOUND, PAPER RUSTLE) */}
        {tab === 'feel' && (
          <div className="space-y-2">
            <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
              All sensory effects are optional, quiet, and off by default.
            </p>
            <label className="flex items-center justify-between rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 cursor-pointer">
              <div>
                <div className="font-medium text-[11px]">Quiet page-turn animation</div>
                <div className="text-[10px] text-[#64748B]">Soft transition when moving between pages</div>
              </div>
              <input
                type="checkbox"
                checked={store.feel.pageTurnAnimation}
                onChange={(e) =>
                  onUpdateStore(
                    saveNotePowerStore({
                      ...store,
                      feel: {...store.feel, pageTurnAnimation: e.target.checked},
                    })
                  )
                }
                className="accent-[#D93025]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 cursor-pointer">
              <div>
                <div className="font-medium text-[11px]">Subtle paper rustle sound</div>
                <div className="text-[10px] text-[#64748B]">Gentle local audio swish on page turn</div>
              </div>
              <input
                type="checkbox"
                checked={store.feel.paperRustleSound}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  onUpdateStore(
                    saveNotePowerStore({
                      ...store,
                      feel: {...store.feel, paperRustleSound: enabled},
                    })
                  );
                  if (enabled) playSubtleTactileSound('paper-rustle');
                }}
                className="accent-[#D93025]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 cursor-pointer">
              <div>
                <div className="font-medium text-[11px]">Soft pen sound</div>
                <div className="text-[10px] text-[#64748B]">Faint tactile feedback while sketching or annotating</div>
              </div>
              <input
                type="checkbox"
                checked={store.feel.penSound}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  onUpdateStore(
                    saveNotePowerStore({
                      ...store,
                      feel: {...store.feel, penSound: enabled},
                    })
                  );
                  if (enabled) playSubtleTactileSound('pen-tick');
                }}
                className="accent-[#D93025]"
              />
            </label>
          </div>
        )}
      </div>
    </FloatingPanel>
  );
};
