import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import type {NotebookBookmark, PdfAnnotation} from '../types/document';
import type {
  MistakeEntry,
  SpacedReminderItem,
  StudyFlashcard,
} from './revisionMemoryEngine';

export interface DictionaryEntry {
  word: string;
  hindi: string;
  hinglish: string;
  pos: string;
  meaning: string;
  example?: string;
}

/**
 * Curated offline English <-> Hindi study dictionary (100% bundled, ₹0, zero network).
 */
export const OFFLINE_DICTIONARY: DictionaryEntry[] = [
  {word: 'abstract', hindi: 'सार / अमूर्त', hinglish: 'saar / amoort', pos: 'adj/n', meaning: 'Existing as an idea rather than a concrete object; a short summary of a paper.'},
  {word: 'acceleration', hindi: 'त्वरण', hinglish: 'tvaran', pos: 'n', meaning: 'Rate of change of velocity per unit time (a = Δv / Δt).'},
  {word: 'acid', hindi: 'अम्ल', hinglish: 'aml', pos: 'n', meaning: 'A substance with pH below 7 that donates protons (H⁺ ions) in solution.'},
  {word: 'algorithm', hindi: 'कलन विधि', hinglish: 'kalan vidhi', pos: 'n', meaning: 'A clear step-by-step procedure for solving a problem or computation.'},
  {word: 'alkali', hindi: 'क्षार', hinglish: 'kshaar', pos: 'n', meaning: 'A water-soluble base with pH above 7 that neutralises acids.'},
  {word: 'amplitude', hindi: 'आयाम', hinglish: 'aayaam', pos: 'n', meaning: 'Maximum displacement of a wave or oscillation from its equilibrium position.'},
  {word: 'analyse', hindi: 'विश्लेषण करना', hinglish: 'vishleshan karna', pos: 'v', meaning: 'Examine something methodically and in detail to explain or interpret it.'},
  {word: 'binary', hindi: 'द्विआधारी', hinglish: 'dwi-aadhaari', pos: 'adj', meaning: 'Relating to a base-2 system using only two digits: 0 and 1.'},
  {word: 'catalyst', hindi: 'उत्प्रेरक', hinglish: 'utprerak', pos: 'n', meaning: 'A substance that increases the rate of a chemical reaction without being consumed.'},
  {word: 'cell', hindi: 'कोशिका', hinglish: 'koshika', pos: 'n', meaning: 'The basic structural and functional unit of all living organisms.'},
  {word: 'chromosome', hindi: 'गुणसूत्र', hinglish: 'gunsootra', pos: 'n', meaning: 'Thread-like structure of DNA and protein carrying genetic information.'},
  {word: 'circuit', hindi: 'परिपथ', hinglish: 'paripath', pos: 'n', meaning: 'A closed conducting path through which electric current flows.'},
  {word: 'coefficient', hindi: 'गुणांक', hinglish: 'gunaank', pos: 'n', meaning: 'A numerical factor multiplying a variable in an algebraic expression.'},
  {word: 'compile', hindi: 'संकलन करना', hinglish: 'sankalan karna', pos: 'v', meaning: 'Translate source code into machine-executable instructions, or gather information.'},
  {word: 'compound', hindi: 'यौगिक', hinglish: 'yaugik', pos: 'n', meaning: 'A substance formed when two or more elements chemically bond in fixed ratios.'},
  {word: 'concentration', hindi: 'सांद्रता / एकाग्रता', hinglish: 'saandrata / ekaagrata', pos: 'n', meaning: 'Amount of solute per unit volume of solution; focused mental attention.'},
  {word: 'constitution', hindi: 'संविधान', hinglish: 'samvidhaan', pos: 'n', meaning: 'The supreme body of fundamental principles governing a nation or state.'},
  {word: 'covalent', hindi: 'सहसंयोजक', hinglish: 'sahsanyojak', pos: 'adj', meaning: 'Chemical bond formed by sharing pairs of electrons between atoms.'},
  {word: 'current', hindi: 'विद्युत धारा', hinglish: 'vidyut dhaara', pos: 'n', meaning: 'Rate of flow of electric charge past a point, measured in amperes (A).'},
  {word: 'data', hindi: 'आंकड़े', hinglish: 'aankde', pos: 'n', meaning: 'Facts, numbers, or records collected for reference, storage, or analysis.'},
  {word: 'democracy', hindi: 'लोकतंत्र', hinglish: 'loktantra', pos: 'n', meaning: 'A system of government in which power is vested in the people.'},
  {word: 'density', hindi: 'घनत्व', hinglish: 'ghanatva', pos: 'n', meaning: 'Mass per unit volume of a substance (ρ = m / V).'},
  {word: 'derivative', hindi: 'अवकलज', hinglish: 'avakalaj', pos: 'n', meaning: 'The instantaneous rate of change of a function with respect to a variable.'},
  {word: 'diffusion', hindi: 'विसरण', hinglish: 'visaran', pos: 'n', meaning: 'Net movement of particles from higher concentration to lower concentration.'},
  {word: 'ecosystem', hindi: 'पारिस्थितिकी तंत्र', hinglish: 'paaristhitiki tantra', pos: 'n', meaning: 'A community of living organisms interacting with their physical environment.'},
  {word: 'electron', hindi: 'इलेक्ट्रॉन', hinglish: 'elektron', pos: 'n', meaning: 'A negatively charged subatomic particle orbiting the nucleus of an atom.'},
  {word: 'empirical', hindi: 'अनुभवजन्य', hinglish: 'anubhavjanya', pos: 'adj', meaning: 'Based on observation or experiment rather than pure theory.'},
  {word: 'encryption', hindi: 'कूटलेखन', hinglish: 'kootlekhan', pos: 'n', meaning: 'Converting readable data into coded form to prevent unauthorised access.'},
  {word: 'energy', hindi: 'ऊर्जा', hinglish: 'oorja', pos: 'n', meaning: 'The capacity to do work, measured in joules (J).'},
  {word: 'entropy', hindi: 'एन्ट्रॉपी / अव्यवस्था', hinglish: 'entropy / avyavastha', pos: 'n', meaning: 'A thermodynamic measure of disorder or unavailable energy in a system.'},
  {word: 'enzyme', hindi: 'एंजाइम / किण्वक', hinglish: 'enzyme', pos: 'n', meaning: 'A biological protein catalyst that speeds up chemical reactions in cells.'},
  {word: 'equation', hindi: 'समीकरण', hinglish: 'sameekaran', pos: 'n', meaning: 'A mathematical statement asserting the equality of two expressions.'},
  {word: 'equilibrium', hindi: 'संतुलन / साम्यावस्था', hinglish: 'santulan', pos: 'n', meaning: 'A state in which opposing forces or reaction rates are balanced.'},
  {word: 'evolution', hindi: 'विकास / क्रमविकास', hinglish: 'kramvikaas', pos: 'n', meaning: 'Gradual change in heritable traits of populations over generations.'},
  {word: 'exponent', hindi: 'घातांक', hinglish: 'ghaataank', pos: 'n', meaning: 'A number showing how many times a base is multiplied by itself.'},
  {word: 'force', hindi: 'बल', hinglish: 'bal', pos: 'n', meaning: 'An interaction that changes an object’s motion (F = m × a), measured in newtons.'},
  {word: 'frequency', hindi: 'आवृत्ति', hinglish: 'aavritti', pos: 'n', meaning: 'Number of wave cycles or repeating events per second, measured in hertz (Hz).'},
  {word: 'friction', hindi: 'घर्षण', hinglish: 'gharshan', pos: 'n', meaning: 'Resistance that one surface or object encounters when moving over another.'},
  {word: 'function', hindi: 'फलन / कार्य', hinglish: 'falan / kaarya', pos: 'n', meaning: 'A relation assigning each input exactly one output; a specific role or purpose.'},
  {word: 'gravity', hindi: 'गुरुत्वाकर्षण', hinglish: 'gurutvaakarshan', pos: 'n', meaning: 'The natural attractive force between any two objects with mass.'},
  {word: 'hypothesis', hindi: 'परिकल्पना', hinglish: 'parikalpana', pos: 'n', meaning: 'A testable proposed explanation made as a starting point for investigation.'},
  {word: 'inertia', hindi: 'जड़त्व', hinglish: 'jadatva', pos: 'n', meaning: 'Tendency of an object to resist any change in its state of rest or motion.'},
  {word: 'inflation', hindi: 'मुद्रास्फीति', hinglish: 'mudraasfeeti', pos: 'n', meaning: 'A general sustained rise in the price level of goods and services.'},
  {word: 'integral', hindi: 'समाकल', hinglish: 'samaakal', pos: 'n', meaning: 'Accumulation of quantities or area under a curve in calculus.'},
  {word: 'isotope', hindi: 'समस्थानिक', hinglish: 'samasthaanik', pos: 'n', meaning: 'Atoms of the same element having equal protons but different neutron counts.'},
  {word: 'kinetic', hindi: 'गतिज', hinglish: 'gatij', pos: 'adj', meaning: 'Relating to or resulting from motion (KE = ½mv²).'},
  {word: 'logarithm', hindi: 'लघुगणक', hinglish: 'laghuganak', pos: 'n', meaning: 'The exponent to which a base must be raised to produce a given number.'},
  {word: 'matrix', hindi: 'आव्यूह', hinglish: 'aavyooh', pos: 'n', meaning: 'A rectangular array of numbers or symbols arranged in rows and columns.'},
  {word: 'metabolism', hindi: 'चयापचय', hinglish: 'chayaapachay', pos: 'n', meaning: 'All chemical processes inside a living organism that maintain life.'},
  {word: 'mitosis', hindi: 'समसूत्री विभाजन', hinglish: 'samsootri vibhaajan', pos: 'n', meaning: 'Cell division producing two genetically identical daughter cells.'},
  {word: 'molecule', hindi: 'अणु', hinglish: 'anu', pos: 'n', meaning: 'Two or more atoms bonded together representing the smallest unit of a compound.'},
  {word: 'momentum', hindi: 'संवेग', hinglish: 'samveg', pos: 'n', meaning: 'Product of an object’s mass and velocity (p = m × v).'},
  {word: 'neuron', hindi: 'तंत्रिका कोशिका', hinglish: 'tantrika koshika', pos: 'n', meaning: 'A specialised nerve cell that transmits electrical and chemical signals.'},
  {word: 'nucleus', hindi: 'नाभिक / केंद्रक', hinglish: 'naabhik / kendrak', pos: 'n', meaning: 'Central core of an atom (protons + neutrons) or control organelle of a cell.'},
  {word: 'osmosis', hindi: 'परासरण', hinglish: 'paraasaran', pos: 'n', meaning: 'Movement of solvent molecules through a semi-permeable membrane.'},
  {word: 'oxidation', hindi: 'ऑक्सीकरण / उपचयन', hinglish: 'upchayan', pos: 'n', meaning: 'Loss of electrons or increase in oxidation state during a chemical reaction.'},
  {word: 'paradigm', hindi: 'प्रतिमान', hinglish: 'pratimaan', pos: 'n', meaning: 'A typical example, pattern, or conceptual framework of something.'},
  {word: 'photosynthesis', hindi: 'प्रकाश संश्लेषण', hinglish: 'prakaash sanshleshan', pos: 'n', meaning: 'Process by which green plants convert sunlight, water, and CO₂ into glucose and O₂.'},
  {word: 'polymer', hindi: 'बहुलक', hinglish: 'bahulak', pos: 'n', meaning: 'A large molecule formed by linking many repeating smaller units (monomers).'},
  {word: 'potential', hindi: 'स्थितिज / विभव', hinglish: 'sthitij / vibhav', pos: 'n/adj', meaning: 'Stored energy due to position or electric charge; latent capacity.'},
  {word: 'probability', hindi: 'प्रायिकता', hinglish: 'praayikta', pos: 'n', meaning: 'Numerical likelihood (0 to 1) that an event will occur.'},
  {word: 'protein', hindi: 'प्रोटीन', hinglish: 'protein', pos: 'n', meaning: 'Large biomolecule made of amino acid chains performing essential cell functions.'},
  {word: 'quantum', hindi: 'क्वांटम', hinglish: 'quantum', pos: 'n', meaning: 'The smallest discrete packet of energy or physical property.'},
  {word: 'recursion', hindi: 'पुनरावृत्ति', hinglish: 'punaraavritti', pos: 'n', meaning: 'A programming or mathematical technique where a function calls itself.'},
  {word: 'refraction', hindi: 'अपवर्तन', hinglish: 'apavartan', pos: 'n', meaning: 'Bending of a wave when passing from one medium into another of different speed.'},
  {word: 'resistance', hindi: 'प्रतिरोध', hinglish: 'pratirodh', pos: 'n', meaning: 'Opposition to the flow of electric current (R = V / I), measured in ohms (Ω).'},
  {word: 'respiration', hindi: 'श्वसन', hinglish: 'shvasan', pos: 'n', meaning: 'Biochemical release of energy from glucose inside living cells.'},
  {word: 'sovereignty', hindi: 'संप्रभुता', hinglish: 'samprabhuta', pos: 'n', meaning: 'Supreme independent authority of a state to govern itself.'},
  {word: 'spectrum', hindi: 'वर्णक्रम', hinglish: 'varnakram', pos: 'n', meaning: 'Band of wavelengths or frequencies produced when light or radiation is dispersed.'},
  {word: 'synthesis', hindi: 'संश्लेषण', hinglish: 'sanshleshan', pos: 'n', meaning: 'Combining separate elements or ideas to form a coherent whole or compound.'},
  {word: 'theorem', hindi: 'प्रमेय', hinglish: 'pramey', pos: 'n', meaning: 'A mathematical statement proved true from axioms and prior theorems.'},
  {word: 'thermodynamics', hindi: 'ऊष्मागतिकी', hinglish: 'ooshmaagatiki', pos: 'n', meaning: 'Branch of physics studying heat, work, temperature, and energy transformations.'},
  {word: 'variable', hindi: 'चर', hinglish: 'char', pos: 'n', meaning: 'A symbol or storage location holding a value that can change.'},
  {word: 'vector', hindi: 'सदिश', hinglish: 'sadish', pos: 'n', meaning: 'A quantity possessing both magnitude and direction.'},
  {word: 'velocity', hindi: 'वेग', hinglish: 'veg', pos: 'n', meaning: 'Speed of an object in a specified direction (displacement per unit time).'},
  {word: 'voltage', hindi: 'विभवांतर', hinglish: 'vibhavaantar', pos: 'n', meaning: 'Electric potential difference between two points, measured in volts (V).'},
  {word: 'wavelength', hindi: 'तरंगदैर्घ्य', hinglish: 'tarangdairghya', pos: 'n', meaning: 'Distance between two successive crests or troughs of a wave (λ).'},
];

export function lookupOfflineDictionary(query: string): DictionaryEntry[] {
  const q = query.trim().toLowerCase().replace(/^[^a-z\u0900-\u097f]+|[^a-z\u0900-\u097f]+$/g, '');
  if (!q) return OFFLINE_DICTIONARY.slice(0, 12);
  const scored: {entry: DictionaryEntry; score: number}[] = [];
  for (const entry of OFFLINE_DICTIONARY) {
    const w = entry.word.toLowerCase();
    const h = entry.hindi.toLowerCase();
    const hg = entry.hinglish.toLowerCase();
    const m = entry.meaning.toLowerCase();
    let score = 0;
    if (w === q || h === q || hg === q) score = 100;
    else if (w.startsWith(q) || hg.startsWith(q) || h.includes(q)) score = 75;
    else if (w.includes(q) || hg.includes(q)) score = 50;
    else if (m.includes(q)) score = 25;
    if (score > 0) scored.push({entry, score});
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.word.localeCompare(b.entry.word))
    .slice(0, 15)
    .map((s) => s.entry);
}

/**
 * Splits a word into bold fixation prefix + remaining tail for calm Bionic-style reading.
 */
export function splitWordForBionic(word: string): {bold: string; rest: string} {
  if (word.length <= 1) return {bold: word, rest: ''};
  if (word.length <= 3) return {bold: word.slice(0, 1), rest: word.slice(1)};
  if (word.length <= 6) return {bold: word.slice(0, 2), rest: word.slice(2)};
  const splitAt = Math.min(5, Math.ceil(word.length * 0.42));
  return {bold: word.slice(0, splitAt), rest: word.slice(splitAt)};
}

export interface ChapterChunk {
  id: string;
  title: string;
  startPage: number;
  endPage: number;
}

export function buildDefaultChapterChunks(
  numPages: number,
  chunkSize: number = 10
): ChapterChunk[] {
  if (numPages <= 0) return [];
  const safeSize = Math.max(3, Math.min(50, chunkSize));
  const chunks: ChapterChunk[] = [];
  let idx = 1;
  for (let start = 1; start <= numPages; start += safeSize) {
    const end = Math.min(numPages, start + safeSize - 1);
    chunks.push({
      id: `ch-${idx}`,
      title: `Section ${idx}`,
      startPage: start,
      endPage: end,
    });
    idx++;
  }
  return chunks;
}

export interface SubjectShelf {
  id: string;
  name: string;
  color: string;
  docNames: string[];
}

export interface DailyRegisterEntry {
  id: string;
  dateIso: string; // YYYY-MM-DD
  subject: string;
  pagesLabel: string;
  minutes: number;
  notes: string;
}

export type WeekdayKey = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export const WEEKDAY_KEYS: WeekdayKey[] = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

export interface WarmTintSettings {
  enabled: boolean;
  strength: number; // 0..0.45
  scheduleEnabled: boolean;
  startHour: number; // 0..23, e.g. 20
  endHour: number; // 0..23, e.g. 7
}

export interface ReadingAidsStore {
  bionicReading: boolean;
  warmTint: WarmTintSettings;
  visitedPagesByDoc: Record<string, number[]>;
  shelves: SubjectShelf[];
  dailyLog: DailyRegisterEntry[];
  weeklyPlanner: Record<WeekdayKey, string>;
  /** YYYY-MM-DD -> minutes studied */
  minutesStudiedByDate: Record<string, number>;
}

export const DEFAULT_SHELVES: SubjectShelf[] = [
  {id: 'sub-phy', name: 'Physics', color: '#2563EB', docNames: []},
  {id: 'sub-chem', name: 'Chemistry', color: '#16A34A', docNames: []},
  {id: 'sub-bio', name: 'Biology', color: '#0D9488', docNames: []},
  {id: 'sub-math', name: 'Mathematics', color: '#D93025', docNames: []},
  {id: 'sub-hum', name: 'History & Notes', color: '#D97706', docNames: []},
];

export const DEFAULT_READING_AIDS_STORE: ReadingAidsStore = {
  bionicReading: false,
  warmTint: {
    enabled: false,
    strength: 0.16,
    scheduleEnabled: false,
    startHour: 20,
    endHour: 7,
  },
  visitedPagesByDoc: {},
  shelves: DEFAULT_SHELVES,
  dailyLog: [],
  weeklyPlanner: {
    Mon: '',
    Tue: '',
    Wed: '',
    Thu: '',
    Fri: '',
    Sat: '',
    Sun: '',
  },
  minutesStudiedByDate: {},
};

const STORAGE_KEY = 'ff_reading_aids_v1';

export function dateKeyOffset(daysAgo: number, now: Date = new Date()): string {
  const dt = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadReadingAidsStore(): ReadingAidsStore {
  try {
    if (typeof localStorage === 'undefined') {
      return {...DEFAULT_READING_AIDS_STORE};
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_READING_AIDS_STORE};
    const parsed = JSON.parse(raw) as Partial<ReadingAidsStore>;
    return {
      bionicReading: Boolean(parsed.bionicReading),
      warmTint: {
        ...DEFAULT_READING_AIDS_STORE.warmTint,
        ...(parsed.warmTint ?? {}),
      },
      visitedPagesByDoc:
        parsed.visitedPagesByDoc && typeof parsed.visitedPagesByDoc === 'object'
          ? parsed.visitedPagesByDoc
          : {},
      shelves:
        Array.isArray(parsed.shelves) && parsed.shelves.length > 0
          ? parsed.shelves
          : DEFAULT_SHELVES,
      dailyLog: Array.isArray(parsed.dailyLog) ? parsed.dailyLog.slice(0, 120) : [],
      weeklyPlanner: {
        ...DEFAULT_READING_AIDS_STORE.weeklyPlanner,
        ...(parsed.weeklyPlanner ?? {}),
      },
      minutesStudiedByDate:
        parsed.minutesStudiedByDate &&
        typeof parsed.minutesStudiedByDate === 'object'
          ? parsed.minutesStudiedByDate
          : {},
    };
  } catch {
    return {...DEFAULT_READING_AIDS_STORE};
  }
}

export function saveReadingAidsStore(next: ReadingAidsStore): ReadingAidsStore {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

/**
 * Evaluates whether warm tint is currently active based on manual toggle or schedule hours.
 */
export function computeActiveWarmTintOpacity(
  warmTint: WarmTintSettings,
  currentHour: number = new Date().getHours()
): number {
  const safeStrength = Math.max(0, Math.min(0.45, warmTint.strength));
  if (warmTint.enabled) return safeStrength;
  if (!warmTint.scheduleEnabled) return 0;
  const {startHour, endHour} = warmTint;
  const inWindow =
    startHour <= endHour
      ? currentHour >= startHour && currentHour < endHour
      : currentHour >= startHour || currentHour < endHour;
  return inWindow ? safeStrength : 0;
}

export function assignDocToShelf(
  store: ReadingAidsStore,
  shelfId: string,
  docName: string
): ReadingAidsStore {
  const cleanName = docName.trim();
  if (!cleanName) return store;
  const nextShelves = store.shelves.map((sh) => {
    const without = sh.docNames.filter((n) => n !== cleanName);
    if (sh.id === shelfId) {
      return {...sh, docNames: [cleanName, ...without]};
    }
    return {...sh, docNames: without};
  });
  return saveReadingAidsStore({...store, shelves: nextShelves});
}

export function addSubjectShelf(
  store: ReadingAidsStore,
  name: string,
  color: string
): ReadingAidsStore {
  const clean = name.trim();
  if (!clean) return store;
  const shelf: SubjectShelf = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: clean,
    color,
    docNames: [],
  };
  return saveReadingAidsStore({...store, shelves: [...store.shelves, shelf]});
}

export function recordVisitedPageForDoc(
  store: ReadingAidsStore,
  docKey: string,
  pageNumber: number
): ReadingAidsStore {
  if (!docKey || !Number.isFinite(pageNumber) || pageNumber < 1) return store;
  const prev = store.visitedPagesByDoc[docKey] ?? [];
  if (prev.includes(pageNumber)) return store;
  return saveReadingAidsStore({
    ...store,
    visitedPagesByDoc: {
      ...store.visitedPagesByDoc,
      [docKey]: [...prev, pageNumber].sort((a, b) => a - b),
    },
  });
}

export function recordStudyMinutesToday(
  store: ReadingAidsStore,
  deltaMinutes: number,
  now: Date = new Date()
): ReadingAidsStore {
  if (deltaMinutes <= 0) return store;
  const key = dateKeyOffset(0, now);
  return saveReadingAidsStore({
    ...store,
    minutesStudiedByDate: {
      ...store.minutesStudiedByDate,
      [key]: Math.round(((store.minutesStudiedByDate[key] ?? 0) + deltaMinutes) * 10) / 10,
    },
  });
}

export interface CalmWeeklyDayPoint {
  dateKey: string;
  label: string;
  minutes: number;
  pages: number;
  cards: number;
}

export function buildCalmWeeklySummary(params: {
  minutesStudiedByDate: Record<string, number>;
  pagesReadByDate: Record<string, number[]>;
  cardsReviewedByDate: Record<string, number>;
  now?: Date;
}): {
  days: CalmWeeklyDayPoint[];
  totalMinutes: number;
  totalPages: number;
  totalCards: number;
} {
  const now = params.now ?? new Date();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days: CalmWeeklyDayPoint[] = [];
  let totalMinutes = 0;
  let totalPages = 0;
  let totalCards = 0;

  for (let ago = 6; ago >= 0; ago--) {
    const dt = new Date(now.getTime() - ago * 24 * 60 * 60 * 1000);
    const key = dateKeyOffset(ago, now);
    const minutes = Math.round(params.minutesStudiedByDate[key] ?? 0);
    const pages = (params.pagesReadByDate[key] ?? []).length;
    const cards = params.cardsReviewedByDate[key] ?? 0;
    totalMinutes += minutes;
    totalPages += pages;
    totalCards += cards;
    days.push({
      dateKey: key,
      label: dayNames[dt.getDay()],
      minutes,
      pages,
      cards,
    });
  }

  return {days, totalMinutes, totalPages, totalCards};
}

/**
 * Generates a calm, printable A4 Revision Pack PDF 100% offline via @cantoo/pdf-lib.
 */
export async function buildPrintableRevisionPackPdf(input: {
  docName: string;
  annotations: PdfAnnotation[];
  bookmarks: NotebookBookmark[];
  flashcards: StudyFlashcard[];
  mistakes: MistakeEntry[];
  reminders: SpacedReminderItem[];
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 44;
  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const safeAscii = (s: string) =>
    s
      .replace(/[\r\n]+/g, ' ')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
    }
  };

  const drawHeading = (text: string) => {
    ensureSpace(28);
    y -= 6;
    page.drawText(safeAscii(text), {
      x: MARGIN,
      y,
      size: 13,
      font: bold,
      color: rgb(0.85, 0.19, 0.15),
    });
    y -= 16;
  };

  const drawWrapped = (text: string, size = 10, indent = 0) => {
    const clean = safeAscii(text);
    if (!clean) return;
    const maxChars = Math.max(32, Math.floor((PAGE_W - MARGIN * 2 - indent) / (size * 0.54)));
    const words = clean.split(' ');
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > maxChars) {
        ensureSpace(size + 5);
        page.drawText(line.trim(), {
          x: MARGIN + indent,
          y,
          size,
          font,
          color: rgb(0.1, 0.12, 0.18),
        });
        y -= size + 4;
        line = w;
      } else {
        line = line ? `${line} ${w}` : w;
      }
    }
    if (line.trim()) {
      ensureSpace(size + 5);
      page.drawText(line.trim(), {
        x: MARGIN + indent,
        y,
        size,
        font,
        color: rgb(0.1, 0.12, 0.18),
      });
      y -= size + 5;
    }
  };

  page.drawText(safeAscii(`Printable Revision Pack — ${input.docName}`), {
    x: MARGIN,
    y,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.11, 0.16),
  });
  y -= 18;
  drawWrapped(`Prepared offline on ${new Date().toLocaleDateString()}`, 9);
  y -= 6;

  // Bookmarks
  drawHeading(`1. Key Bookmarks (${input.bookmarks.length})`);
  if (input.bookmarks.length === 0) {
    drawWrapped('No bookmarks saved yet.', 9.5, 8);
  } else {
    for (const bm of input.bookmarks.slice(0, 40)) {
      drawWrapped(`- p.${bm.pageNumber}: ${bm.title} (${bm.category})${bm.note ? ' — ' + bm.note : ''}`, 9.5, 8);
    }
  }

  // Highlights
  const highlights = input.annotations.filter((a) => a.tool === 'highlight' && a.text);
  drawHeading(`2. Highlighted Takeaways (${highlights.length})`);
  if (highlights.length === 0) {
    drawWrapped('No text highlights recorded yet.', 9.5, 8);
  } else {
    for (const hl of highlights.slice(0, 60)) {
      drawWrapped(`- [p.${hl.pageNumber}] ${hl.text}${hl.comment ? ' (Note: ' + hl.comment + ')' : ''}`, 9.5, 8);
    }
  }

  // Flashcards
  drawHeading(`3. Flashcards & Weak Spots (${input.flashcards.length})`);
  if (input.flashcards.length === 0) {
    drawWrapped('No flashcards created yet.', 9.5, 8);
  } else {
    for (const fc of input.flashcards.slice(0, 50)) {
      drawWrapped(`Q [${fc.kind}${fc.streakWeak ? ', WEAK SPOT' : ''}]: ${fc.front}`, 9.5, 8);
      drawWrapped(`A: ${fc.back}`, 9, 16);
    }
  }

  // Mistake Notebook
  drawHeading(`4. Mistake Notebook (${input.mistakes.length})`);
  if (input.mistakes.length === 0) {
    drawWrapped('No mistakes logged yet.', 9.5, 8);
  } else {
    for (const mk of input.mistakes.slice(0, 40)) {
      drawWrapped(`- [p.${mk.pageNumber} | ${mk.reason}] ${mk.topic}: ${mk.whatWentWrong} -> Fix: ${mk.correction}`, 9.5, 8);
    }
  }

  // Spaced Reminders
  drawHeading(`5. Spaced Revision Schedule (${input.reminders.length})`);
  if (input.reminders.length === 0) {
    drawWrapped('No spaced reminders scheduled.', 9.5, 8);
  } else {
    for (const sr of input.reminders.slice(0, 30)) {
      drawWrapped(`- p.${sr.pageNumber}: ${sr.snippet} (Next due: ${new Date(sr.nextDueAt).toLocaleDateString()})`, 9.5, 8);
    }
  }

  return pdf.save();
}
