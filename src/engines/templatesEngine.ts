import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {NotebookCustomTheme, StylusStroke} from '../types/document';
import {
  DEFAULT_NOTEBOOK_THEME,
  hexToRgbTuple,
  isHexDark,
} from '../utils/notebookTheme';
import {addStylusStrokeToPdfPage} from './pdfAnnotateEngine';

export type BuiltinTemplateId =
  | 'cornell'
  | 'outline'
  | 'charting'
  | 'mindmap'
  | 'boxing'
  | 'flow'
  | 'sentence'
  | 'qa'
  | 'twocolumn'
  | 'kwl'
  | 'feynman'
  | 'sq3r'
  | 'labrecord'
  | 'cycle'
  | 'compare'
  | 'formulasheet'
  | 'revisionplanner';

export type TemplateCategory = 'structured' | 'visual' | 'exam' | 'custom';

export interface TemplateZoneDef {
  id: string;
  label: string;
  placeholder: string;
  /** Normalized 0..1 page coordinates (top-left origin) */
  x: number;
  y: number;
  w: number;
  h: number;
  accent?: boolean;
  /** Optional shape hint for SVG preview & PDF frame */
  shape?: 'box' | 'rounded' | 'circle' | 'underline';
}

export interface TemplateConnectorDef {
  /** Normalized 0..1 start and end points */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  arrow?: boolean;
}

export interface TemplateDefinition {
  id: string;
  name: string;
  category: TemplateCategory;
  tagline: string;
  zones: TemplateZoneDef[];
  connectors?: TemplateConnectorDef[];
  isCustom?: boolean;
  createdAt?: number;
}

export interface TemplatePageInstance {
  id: string;
  docKey: string;
  pageNumber: number;
  templateId: string;
  title: string;
  /** Typed text content keyed by zone.id */
  zoneValues: Record<string, string>;
  /** Stylus strokes drawn directly on this template sheet (normalized 0..1) */
  stylusStrokes: StylusStroke[];
  createdAt: number;
  updatedAt: number;
}

/**
 * 17 original study & note-making templates with unified normalized geometry
 * used across SVG previews, live typing + stylus editor, and offline PDF export.
 */
export const BUILTIN_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'cornell',
    name: 'Cornell',
    category: 'structured',
    tagline: 'Cues, main notes & bottom recall summary',
    zones: [
      {id: 'title', label: 'Topic & Date', placeholder: 'Chapter / Lecture title...', x: 0.05, y: 0.04, w: 0.90, h: 0.08, accent: true, shape: 'underline'},
      {id: 'cues', label: 'Cues & Questions', placeholder: 'Key questions, prompts, terms...', x: 0.05, y: 0.14, w: 0.28, h: 0.64, shape: 'box'},
      {id: 'notes', label: 'Notes', placeholder: 'Main ideas, explanations, diagrams...', x: 0.35, y: 0.14, w: 0.60, h: 0.64, shape: 'box'},
      {id: 'summary', label: 'Summary', placeholder: '2–3 sentence synthesis in your own words...', x: 0.05, y: 0.80, w: 0.90, h: 0.15, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'outline',
    name: 'Outline',
    category: 'structured',
    tagline: 'Hierarchical I / II / III topic breakdown',
    zones: [
      {id: 'title', label: 'Document Outline', placeholder: 'Main chapter or unit title...', x: 0.05, y: 0.04, w: 0.90, h: 0.08, accent: true, shape: 'underline'},
      {id: 'sec1', label: 'I. Major Concept', placeholder: 'A. Subpoint\n  1. Detail / Evidence...', x: 0.05, y: 0.14, w: 0.90, h: 0.22, shape: 'box'},
      {id: 'sec2', label: 'II. Major Concept', placeholder: 'A. Subpoint\n  1. Detail / Evidence...', x: 0.05, y: 0.38, w: 0.90, h: 0.22, shape: 'box'},
      {id: 'sec3', label: 'III. Major Concept', placeholder: 'A. Subpoint\n  1. Detail / Evidence...', x: 0.05, y: 0.62, w: 0.90, h: 0.20, shape: 'box'},
      {id: 'takeaways', label: 'Key Takeaways', placeholder: 'Core points to remember...', x: 0.05, y: 0.84, w: 0.90, h: 0.11, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'charting',
    name: 'Charting',
    category: 'structured',
    tagline: 'Structured multi-column comparison matrix',
    zones: [
      {id: 'title', label: 'Matrix Topic', placeholder: 'e.g. Cell Organelles / Historical Eras...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'col1', label: 'Item / Category', placeholder: 'Row 1:\nRow 2:\nRow 3:\nRow 4:', x: 0.05, y: 0.13, w: 0.21, h: 0.70, accent: true, shape: 'box'},
      {id: 'col2', label: 'Key Features', placeholder: 'Attributes, properties...', x: 0.27, y: 0.13, w: 0.23, h: 0.70, shape: 'box'},
      {id: 'col3', label: 'Mechanism / Role', placeholder: 'How it works / purpose...', x: 0.51, y: 0.13, w: 0.23, h: 0.70, shape: 'box'},
      {id: 'col4', label: 'Examples & Traps', placeholder: 'Exceptions, exam notes...', x: 0.75, y: 0.13, w: 0.20, h: 0.70, shape: 'box'},
      {id: 'patterns', label: 'Patterns Observed', placeholder: 'Cross-row trends...', x: 0.05, y: 0.85, w: 0.90, h: 0.10, shape: 'box'},
    ],
  },
  {
    id: 'mindmap',
    name: 'Mind Map',
    category: 'visual',
    tagline: 'Central concept linked to 6 radial branches',
    zones: [
      {id: 'branch1', label: 'Branch 1', placeholder: 'Subtopic & sparks...', x: 0.05, y: 0.06, w: 0.36, h: 0.19, shape: 'rounded'},
      {id: 'branch2', label: 'Branch 2', placeholder: 'Subtopic & sparks...', x: 0.59, y: 0.06, w: 0.36, h: 0.19, shape: 'rounded'},
      {id: 'branch3', label: 'Branch 3', placeholder: 'Key connections...', x: 0.04, y: 0.39, w: 0.26, h: 0.22, shape: 'rounded'},
      {id: 'center', label: 'Central Idea', placeholder: 'Core topic...', x: 0.34, y: 0.38, w: 0.32, h: 0.24, accent: true, shape: 'rounded'},
      {id: 'branch4', label: 'Branch 4', placeholder: 'Key connections...', x: 0.70, y: 0.39, w: 0.26, h: 0.22, shape: 'rounded'},
      {id: 'branch5', label: 'Branch 5', placeholder: 'Examples & links...', x: 0.05, y: 0.75, w: 0.36, h: 0.19, shape: 'rounded'},
      {id: 'branch6', label: 'Branch 6', placeholder: 'Examples & links...', x: 0.59, y: 0.75, w: 0.36, h: 0.19, shape: 'rounded'},
    ],
    connectors: [
      {x1: 0.42, y1: 0.38, x2: 0.28, y2: 0.25},
      {x1: 0.58, y1: 0.38, x2: 0.72, y2: 0.25},
      {x1: 0.34, y1: 0.50, x2: 0.30, y2: 0.50},
      {x1: 0.66, y1: 0.50, x2: 0.70, y2: 0.50},
      {x1: 0.42, y1: 0.62, x2: 0.28, y2: 0.75},
      {x1: 0.58, y1: 0.62, x2: 0.72, y2: 0.75},
    ],
  },
  {
    id: 'boxing',
    name: 'Boxing',
    category: 'visual',
    tagline: '6 self-contained concept boxes for visual grouping',
    zones: [
      {id: 'title', label: 'Chapter Boxes', placeholder: 'Unit or module heading...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'box1', label: 'Box 1', placeholder: 'Concept cluster 1...', x: 0.05, y: 0.13, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box2', label: 'Box 2', placeholder: 'Concept cluster 2...', x: 0.52, y: 0.13, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box3', label: 'Box 3', placeholder: 'Concept cluster 3...', x: 0.05, y: 0.41, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box4', label: 'Box 4', placeholder: 'Concept cluster 4...', x: 0.52, y: 0.41, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box5', label: 'Box 5', placeholder: 'Concept cluster 5...', x: 0.05, y: 0.69, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box6', label: 'Box 6', placeholder: 'Concept cluster 6...', x: 0.52, y: 0.69, w: 0.43, h: 0.25, shape: 'rounded'},
    ],
  },
  {
    id: 'flow',
    name: 'Flow',
    category: 'visual',
    tagline: 'Step-by-step causal flow with directional links',
    zones: [
      {id: 'title', label: 'Process / Flow Title', placeholder: 'e.g. Signal Transduction / Proof Flow...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'step1', label: 'Step 1 · Trigger', placeholder: 'Starting state / input...', x: 0.08, y: 0.13, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step2', label: 'Step 2 · Action', placeholder: 'First transformation...', x: 0.56, y: 0.13, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step3', label: 'Step 3 · Branch / Pivot', placeholder: 'Intermediate state...', x: 0.56, y: 0.37, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step4', label: 'Step 4 · Synthesis', placeholder: 'Next reaction / rule...', x: 0.08, y: 0.37, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step5', label: 'Step 5 · Outcome', placeholder: 'Final result & side effects...', x: 0.22, y: 0.61, w: 0.56, h: 0.16, accent: true, shape: 'rounded'},
      {id: 'notes', label: 'Side Notes & Exceptions', placeholder: 'Edge cases, catalysts, conditions...', x: 0.05, y: 0.81, w: 0.90, h: 0.14, shape: 'box'},
    ],
    connectors: [
      {x1: 0.44, y1: 0.21, x2: 0.56, y2: 0.21, arrow: true},
      {x1: 0.74, y1: 0.29, x2: 0.74, y2: 0.37, arrow: true},
      {x1: 0.56, y1: 0.45, x2: 0.44, y2: 0.45, arrow: true},
      {x1: 0.26, y1: 0.53, x2: 0.40, y2: 0.61, arrow: true},
    ],
  },
  {
    id: 'sentence',
    name: 'Sentence',
    category: 'structured',
    tagline: 'Rapid numbered one-line atomic notes for fast lectures',
    zones: [
      {id: 'title', label: 'Lecture / Source', placeholder: 'Fast-capture topic & date...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 's1', label: '1.', placeholder: 'One complete fact or idea...', x: 0.05, y: 0.13, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's2', label: '2.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.27, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's3', label: '3.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.41, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's4', label: '4.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.55, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's5', label: '5.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.69, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's6', label: '6.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.83, w: 0.90, h: 0.12, shape: 'underline'},
    ],
  },
  {
    id: 'qa',
    name: 'Q&A',
    category: 'exam',
    tagline: 'Active-recall Question & Answer test pairs',
    zones: [
      {id: 'title', label: 'Q&A Drill Set', placeholder: 'Chapter or exam topic...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'q1', label: 'Q1', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.13, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a1', label: 'Answer 1', placeholder: 'Concise model answer...', x: 0.45, y: 0.13, w: 0.50, h: 0.19, shape: 'box'},
      {id: 'q2', label: 'Q2', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.34, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a2', label: 'Answer 2', placeholder: 'Concise model answer...', x: 0.45, y: 0.34, w: 0.50, h: 0.19, shape: 'box'},
      {id: 'q3', label: 'Q3', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.55, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a3', label: 'Answer 3', placeholder: 'Concise model answer...', x: 0.45, y: 0.55, w: 0.50, h: 0.19, shape: 'box'},
      {id: 'q4', label: 'Q4', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.76, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a4', label: 'Answer 4', placeholder: 'Concise model answer...', x: 0.45, y: 0.76, w: 0.50, h: 0.19, shape: 'box'},
    ],
  },
  {
    id: 'twocolumn',
    name: 'Two-Column',
    category: 'structured',
    tagline: 'Balanced split for Concepts vs Examples or Source vs Notes',
    zones: [
      {id: 'title', label: 'Two-Column Sheet', placeholder: 'Topic heading...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'left', label: 'Main Concepts / Theory', placeholder: 'Definitions, theorems, core text...', x: 0.05, y: 0.13, w: 0.43, h: 0.82, shape: 'box'},
      {id: 'right', label: 'Examples / Annotations', placeholder: 'Worked examples, diagrams, intuition...', x: 0.52, y: 0.13, w: 0.43, h: 0.82, shape: 'box'},
    ],
  },
  {
    id: 'kwl',
    name: 'KWL',
    category: 'structured',
    tagline: 'What I Know · Want to Know · Learned',
    zones: [
      {id: 'title', label: 'Topic to Explore', placeholder: 'Chapter or concept...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'know', label: 'K · What I Know', placeholder: 'Prior knowledge & intuition...', x: 0.05, y: 0.13, w: 0.28, h: 0.82, shape: 'box'},
      {id: 'want', label: 'W · Want to Know', placeholder: 'Open questions & curiosities...', x: 0.36, y: 0.13, w: 0.28, h: 0.82, accent: true, shape: 'box'},
      {id: 'learned', label: 'L · What I Learned', placeholder: 'New insights & answers...', x: 0.67, y: 0.13, w: 0.28, h: 0.82, shape: 'box'},
    ],
  },
  {
    id: 'feynman',
    name: 'Feynman',
    category: 'exam',
    tagline: 'Teach it simply, find gaps & craft a clear analogy',
    zones: [
      {id: 'concept', label: '1. Concept Name', placeholder: 'Write the concept at the top...', x: 0.05, y: 0.04, w: 0.90, h: 0.09, accent: true, shape: 'box'},
      {id: 'explain', label: '2. Explain to a 12-Year-Old', placeholder: 'Explain in plain, jargon-free language...', x: 0.05, y: 0.15, w: 0.90, h: 0.34, shape: 'box'},
      {id: 'gaps', label: '3. Gaps & Shaky Spots', placeholder: 'Where did you hesitate? Re-check the source...', x: 0.05, y: 0.51, w: 0.90, h: 0.21, shape: 'box'},
      {id: 'analogy', label: '4. Refined Analogy & Final Check', placeholder: 'Simple everyday analogy or mental model...', x: 0.05, y: 0.74, w: 0.90, h: 0.21, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'sq3r',
    name: 'SQ3R',
    category: 'structured',
    tagline: 'Survey · Question · Read · Recite · Review',
    zones: [
      {id: 'survey', label: 'S · Survey', placeholder: 'Headings, figures, bold terms scanned...', x: 0.05, y: 0.04, w: 0.90, h: 0.15, shape: 'box'},
      {id: 'question', label: 'Q · Question', placeholder: 'Turn headings into questions...', x: 0.05, y: 0.21, w: 0.90, h: 0.15, accent: true, shape: 'box'},
      {id: 'read', label: 'R1 · Read', placeholder: 'Evidence & answers found while reading...', x: 0.05, y: 0.38, w: 0.90, h: 0.21, shape: 'box'},
      {id: 'recite', label: 'R2 · Recite', placeholder: 'Recall from memory without looking...', x: 0.05, y: 0.61, w: 0.90, h: 0.16, shape: 'box'},
      {id: 'review', label: 'R3 · Review', placeholder: 'Final verification & spaced follow-up...', x: 0.05, y: 0.79, w: 0.90, h: 0.16, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'labrecord',
    name: 'Lab Record',
    category: 'exam',
    tagline: 'Aim, Apparatus, Procedure, Observations & Result',
    zones: [
      {id: 'aim', label: 'Aim & Apparatus', placeholder: 'Objective, instruments, reagents...', x: 0.05, y: 0.04, w: 0.90, h: 0.13, accent: true, shape: 'box'},
      {id: 'procedure', label: 'Method & Setup Sketch', placeholder: 'Steps or draw apparatus with stylus...', x: 0.05, y: 0.19, w: 0.43, h: 0.34, shape: 'box'},
      {id: 'observations', label: 'Observations & Data Table', placeholder: 'Readings, units, trials...', x: 0.52, y: 0.19, w: 0.43, h: 0.34, shape: 'box'},
      {id: 'calculations', label: 'Calculations & Graph', placeholder: 'Formulas, substitutions, error %...', x: 0.05, y: 0.55, w: 0.90, h: 0.21, shape: 'box'},
      {id: 'result', label: 'Result & Precautions', placeholder: 'Final value + sources of error...', x: 0.05, y: 0.78, w: 0.90, h: 0.17, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'cycle',
    name: 'Cycle / Pathway',
    category: 'visual',
    tagline: '4-stage cyclic loop for biological, chemical & feedback pathways',
    zones: [
      {id: 'title', label: 'Cycle / Pathway Name', placeholder: 'e.g. Krebs Cycle / Carnot Cycle...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'stage1', label: 'Stage 1 (Top)', placeholder: 'Input & entry step...', x: 0.28, y: 0.13, w: 0.44, h: 0.16, accent: true, shape: 'rounded'},
      {id: 'stage2', label: 'Stage 2 (Right)', placeholder: 'Conversion / intermediate...', x: 0.56, y: 0.35, w: 0.39, h: 0.18, shape: 'rounded'},
      {id: 'stage4', label: 'Stage 4 (Left)', placeholder: 'Regeneration step...', x: 0.05, y: 0.35, w: 0.39, h: 0.18, shape: 'rounded'},
      {id: 'stage3', label: 'Stage 3 (Bottom)', placeholder: 'Energy / output release...', x: 0.28, y: 0.59, w: 0.44, h: 0.16, shape: 'rounded'},
      {id: 'regulation', label: 'Regulation, Enzymes & Yield', placeholder: 'Rate-limiting steps, net ATP / efficiency...', x: 0.05, y: 0.79, w: 0.90, h: 0.16, shape: 'box'},
    ],
    connectors: [
      {x1: 0.72, y1: 0.21, x2: 0.76, y2: 0.35, arrow: true},
      {x1: 0.76, y1: 0.53, x2: 0.72, y2: 0.67, arrow: true},
      {x1: 0.28, y1: 0.67, x2: 0.24, y2: 0.53, arrow: true},
      {x1: 0.24, y1: 0.35, x2: 0.28, y2: 0.21, arrow: true},
    ],
  },
  {
    id: 'compare',
    name: 'Compare Two',
    category: 'visual',
    tagline: 'Side-by-side Concept A vs B + Shared vs Distinct',
    zones: [
      {id: 'title', label: 'Comparison Topic', placeholder: 'e.g. Mitosis vs Meiosis / TCP vs UDP...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'itemA', label: 'Concept A (Unique)', placeholder: 'Only true for A...', x: 0.05, y: 0.13, w: 0.43, h: 0.34, shape: 'rounded'},
      {id: 'itemB', label: 'Concept B (Unique)', placeholder: 'Only true for B...', x: 0.52, y: 0.13, w: 0.43, h: 0.34, shape: 'rounded'},
      {id: 'both', label: 'Shared Similarities', placeholder: 'What both have in common...', x: 0.15, y: 0.50, w: 0.70, h: 0.20, accent: true, shape: 'rounded'},
      {id: 'verdict', label: 'Exam Distinction / When to Use', placeholder: 'Quick rule of thumb to never confuse them...', x: 0.05, y: 0.73, w: 0.90, h: 0.22, shape: 'box'},
    ],
    connectors: [
      {x1: 0.28, y1: 0.47, x2: 0.40, y2: 0.50},
      {x1: 0.72, y1: 0.47, x2: 0.60, y2: 0.50},
    ],
  },
  {
    id: 'formulasheet',
    name: 'Formula Sheet',
    category: 'exam',
    tagline: 'High-density equation blocks, variables & SI constants',
    zones: [
      {id: 'title', label: 'Subject & Chapter Formulas', placeholder: 'e.g. Electrostatics / Calculus...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'f1', label: 'Formula Group 1', placeholder: 'Equation + variable definitions + units...', x: 0.05, y: 0.13, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f2', label: 'Formula Group 2', placeholder: 'Equation + variable definitions + units...', x: 0.52, y: 0.13, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f3', label: 'Formula Group 3', placeholder: 'Equation + variable definitions + units...', x: 0.05, y: 0.36, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f4', label: 'Formula Group 4', placeholder: 'Equation + variable definitions + units...', x: 0.52, y: 0.36, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f5', label: 'Formula Group 5', placeholder: 'Equation + special conditions...', x: 0.05, y: 0.59, w: 0.43, h: 0.20, shape: 'box'},
      {id: 'f6', label: 'Formula Group 6', placeholder: 'Equation + sign conventions...', x: 0.52, y: 0.59, w: 0.43, h: 0.20, shape: 'box'},
      {id: 'constants', label: 'Constants, Units & Shortcuts', placeholder: 'c, h, R, g, quick approximations...', x: 0.05, y: 0.81, w: 0.90, h: 0.14, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'revisionplanner',
    name: 'Revision Planner',
    category: 'exam',
    tagline: 'Spaced revision schedule (Day 1 / 3 / 7 / Exam Eve) & weak spots',
    zones: [
      {id: 'exam', label: 'Exam & Target Date', placeholder: 'Subject, exam date & goal...', x: 0.05, y: 0.04, w: 0.90, h: 0.08, accent: true, shape: 'box'},
      {id: 'topics', label: 'Priority Syllabus Topics', placeholder: '[ ] Topic 1\n[ ] Topic 2\n[ ] Topic 3...', x: 0.05, y: 0.14, w: 0.43, h: 0.44, shape: 'box'},
      {id: 'schedule', label: 'Spaced Pass Tracker (D1 / D3 / D7)', placeholder: 'Pass 1:\nPass 2:\nPass 3:\nMock:', x: 0.52, y: 0.14, w: 0.43, h: 0.44, shape: 'box'},
      {id: 'weak', label: 'Weak Areas & Mistakes Log', placeholder: 'Topics that need extra drills...', x: 0.05, y: 0.60, w: 0.90, h: 0.18, shape: 'box'},
      {id: 'checklist', label: 'Night-Before Checklist', placeholder: 'Formulas, diagrams, high-yield cues...', x: 0.05, y: 0.80, w: 0.90, h: 0.15, accent: true, shape: 'box'},
    ],
  },
];

export function getTemplateById(
  id: string,
  customTemplates: TemplateDefinition[] = []
): TemplateDefinition | undefined {
  return (
    BUILTIN_TEMPLATES.find((t) => t.id === id) ??
    customTemplates.find((t) => t.id === id)
  );
}

/* -------------------------------------------------------------------------- */
/* IndexedDB Storage (with seamless in-memory fallback for Node tests)        */
/* -------------------------------------------------------------------------- */

interface TemplatesDBSchema extends DBSchema {
  customTemplates: {
    key: string;
    value: TemplateDefinition;
  };
  instances: {
    key: string;
    value: TemplatePageInstance;
    indexes: {
      'by-doc': string;
    };
  };
}

const TEMPLATES_DB_NAME = 'folioforge_templates_v1';
const TEMPLATES_DB_VERSION = 1;

const hasIndexedDb = () =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

const memCustomTemplates = new Map<string, TemplateDefinition>();
const memInstances = new Map<string, TemplatePageInstance>();

let dbPromise: Promise<IDBPDatabase<TemplatesDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<TemplatesDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TemplatesDBSchema>(
      TEMPLATES_DB_NAME,
      TEMPLATES_DB_VERSION,
      {
        upgrade(db) {
          if (!db.objectStoreNames.contains('customTemplates')) {
            db.createObjectStore('customTemplates', {keyPath: 'id'});
          }
          if (!db.objectStoreNames.contains('instances')) {
            const store = db.createObjectStore('instances', {keyPath: 'id'});
            store.createIndex('by-doc', 'docKey');
          }
        },
      }
    );
  }
  return dbPromise;
}

export function __resetInMemoryTemplatesForTests(): void {
  memCustomTemplates.clear();
  memInstances.clear();
}

export async function listCustomTemplates(): Promise<TemplateDefinition[]> {
  if (!hasIndexedDb()) {
    return Array.from(memCustomTemplates.values()).sort(
      (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
    );
  }
  const db = await getDb();
  const rows = await db.getAll('customTemplates');
  return rows.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function saveCustomTemplate(
  template: TemplateDefinition
): Promise<TemplateDefinition> {
  const clean: TemplateDefinition = {
    ...template,
    id:
      template.id ||
      `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category: 'custom',
    isCustom: true,
    createdAt: template.createdAt ?? Date.now(),
  };
  if (!hasIndexedDb()) {
    memCustomTemplates.set(clean.id, clean);
    return clean;
  }
  const db = await getDb();
  await db.put('customTemplates', clean);
  return clean;
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memCustomTemplates.delete(id);
    return;
  }
  const db = await getDb();
  await db.delete('customTemplates', id);
}

export async function listTemplateInstancesForDoc(
  docKey: string
): Promise<TemplatePageInstance[]> {
  if (!docKey) return [];
  if (!hasIndexedDb()) {
    return Array.from(memInstances.values())
      .filter((i) => i.docKey === docKey)
      .sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt);
  }
  const db = await getDb();
  const rows = await db.getAllFromIndex('instances', 'by-doc', docKey);
  return rows.sort(
    (a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt
  );
}

export async function listAllTemplateInstances(): Promise<
  TemplatePageInstance[]
> {
  if (!hasIndexedDb()) {
    return Array.from(memInstances.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt
    );
  }
  const db = await getDb();
  const rows = await db.getAll('instances');
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveTemplateInstance(
  instance: TemplatePageInstance
): Promise<TemplatePageInstance> {
  const clean: TemplatePageInstance = {
    ...instance,
    updatedAt: Date.now(),
  };
  if (!hasIndexedDb()) {
    memInstances.set(clean.id, clean);
    return clean;
  }
  const db = await getDb();
  await db.put('instances', clean);
  return clean;
}

export async function deleteTemplateInstance(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memInstances.delete(id);
    return;
  }
  const db = await getDb();
  await db.delete('instances', id);
}

export function createTemplateInstanceFromDef(
  def: TemplateDefinition,
  docKey: string,
  pageNumber: number
): TemplatePageInstance {
  const now = Date.now();
  return {
    id: `tpl-${now}-${Math.random().toString(36).slice(2, 6)}`,
    docKey,
    pageNumber,
    templateId: def.id,
    title: `${def.name} · Page ${pageNumber}`,
    zoneValues: {},
    stylusStrokes: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateTemplateInstance(
  source: TemplatePageInstance,
  targetPageNumber?: number
): TemplatePageInstance {
  const now = Date.now();
  return {
    ...source,
    id: `tpl-${now}-${Math.random().toString(36).slice(2, 6)}`,
    pageNumber: targetPageNumber ?? source.pageNumber,
    title: `${source.title} (Copy)`,
    zoneValues: {...source.zoneValues},
    stylusStrokes: source.stylusStrokes.map((s) => ({
      ...s,
      id: `${s.id}-cp-${Math.random().toString(36).slice(2, 5)}`,
      points: s.points.map((p) => ({...p})),
    })),
    createdAt: now,
    updatedAt: now,
  };
}

/* -------------------------------------------------------------------------- */
/* Offline PDF Export & In-Document Page Insertion (@cantoo/pdf-lib)          */
/* -------------------------------------------------------------------------- */

function toPdfRgb(hex: string) {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgb(r / 255, g / 255, b / 255);
}

function safePdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ');
}

function wrapZoneLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const out: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    const clean = safePdfText(para).trim();
    if (!clean) {
      out.push('');
      continue;
    }
    const words = clean.split(/\s+/);
    let current = '';
    for (const w of words) {
      const trial = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(trial, fontSize) <= maxWidth || !current) {
        current = trial;
      } else {
        out.push(current);
        current = w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

function paintPaperPattern(
  page: PDFPage,
  theme: NotebookCustomTheme,
  width: number,
  height: number
): void {
  const paperRgb = toPdfRgb(theme.paperColor);
  const lineRgb = toPdfRgb(theme.lineColor);
  const darkPaper = isHexDark(theme.paperColor);
  page.drawRectangle({x: 0, y: 0, width, height, color: paperRgb});

  const step = Math.max(15, Math.min(28, theme.lineHeight * 0.78));
  const opacity = darkPaper ? 0.25 : 0.38;

  if (theme.paperStyle === 'ruled' || theme.paperStyle === 'cornell' || theme.paperStyle === 'twocolumn') {
    for (let y = height - 28; y >= 24; y -= step) {
      page.drawLine({
        start: {x: 18, y},
        end: {x: width - 18, y},
        thickness: 0.45,
        color: lineRgb,
        opacity,
      });
    }
  } else if (theme.paperStyle === 'grid') {
    for (let y = height - 28; y >= 24; y -= step) {
      page.drawLine({
        start: {x: 18, y},
        end: {x: width - 18, y},
        thickness: 0.4,
        color: lineRgb,
        opacity,
      });
    }
    for (let x = 24; x <= width - 24; x += step) {
      page.drawLine({
        start: {x, y: 24},
        end: {x, y: height - 24},
        thickness: 0.4,
        color: lineRgb,
        opacity,
      });
    }
  } else if (theme.paperStyle === 'dotted') {
    for (let y = height - 28; y >= 24; y -= step) {
      for (let x = 24; x <= width - 24; x += step) {
        page.drawCircle({
          x,
          y,
          size: 0.75,
          color: lineRgb,
          opacity: opacity + 0.12,
        });
      }
    }
  }
}

export async function exportTemplateInstanceToPdf(
  instance: TemplatePageInstance,
  def: TemplateDefinition,
  theme: NotebookCustomTheme = DEFAULT_NOTEBOOK_THEME
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage(PageSizes.A4);
  const {width, height} = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  paintPaperPattern(page, theme, width, height);

  const inkRgb = toPdfRgb(theme.inkColor);
  const marginRgb = toPdfRgb(theme.marginColor);
  const lineRgb = toPdfRgb(theme.lineColor);
  const darkPaper = isHexDark(theme.paperColor);

  // Subtle top-right template header tag
  page.drawText(safePdfText(`${instance.title} (${def.name})`), {
    x: 28,
    y: height - 18,
    size: 8.5,
    font: fontBold,
    color: marginRgb,
  });

  const padTop = 28;
  const padBottom = 18;
  const usableH = height - padTop - padBottom;

  // Draw connectors (Mind map, Flow, Cycle, Compare)
  if (def.connectors) {
    for (const c of def.connectors) {
      const sx = c.x1 * width;
      const sy = height - padTop - c.y1 * usableH;
      const ex = c.x2 * width;
      const ey = height - padTop - c.y2 * usableH;
      page.drawLine({
        start: {x: sx, y: sy},
        end: {x: ex, y: ey},
        thickness: 1.15,
        color: marginRgb,
        opacity: 0.75,
      });
      if (c.arrow) {
        const angle = Math.atan2(ey - sy, ex - sx);
        const headLen = 6;
        page.drawLine({
          start: {x: ex, y: ey},
          end: {
            x: ex - headLen * Math.cos(angle - Math.PI / 6),
            y: ey - headLen * Math.sin(angle - Math.PI / 6),
          },
          thickness: 1.15,
          color: marginRgb,
        });
        page.drawLine({
          start: {x: ex, y: ey},
          end: {
            x: ex - headLen * Math.cos(angle + Math.PI / 6),
            y: ey - headLen * Math.sin(angle + Math.PI / 6),
          },
          thickness: 1.15,
          color: marginRgb,
        });
      }
    }
  }

  // Draw each zone frame, label, and typed content
  for (const zone of def.zones) {
    const zx = zone.x * width;
    const zw = zone.w * width;
    const zh = zone.h * usableH;
    const zyTop = height - padTop - zone.y * usableH;
    const zyBottom = zyTop - zh;

    if (zone.shape === 'underline') {
      page.drawLine({
        start: {x: zx, y: zyBottom},
        end: {x: zx + zw, y: zyBottom},
        thickness: zone.accent ? 1.2 : 0.75,
        color: zone.accent ? marginRgb : lineRgb,
      });
    } else {
      page.drawRectangle({
        x: zx,
        y: zyBottom,
        width: zw,
        height: zh,
        borderColor: zone.accent ? marginRgb : lineRgb,
        borderWidth: zone.accent ? 1.2 : 0.85,
        color: zone.accent ? (darkPaper ? rgb(0.14, 0.16, 0.21) : rgb(0.99, 0.98, 0.95)) : undefined,
        opacity: zone.accent ? 0.55 : undefined,
      });
    }

    // Zone heading
    page.drawText(safePdfText(zone.label), {
      x: zx + 6,
      y: zyTop - 12,
      size: 8.5,
      font: fontBold,
      color: zone.accent ? marginRgb : inkRgb,
    });

    // Typed content inside zone
    const content = (instance.zoneValues[zone.id] ?? '').trim();
    if (content) {
      const bodySize = 9.5;
      const lineStep = 13;
      const lines = wrapZoneLines(content, fontRegular, bodySize, Math.max(40, zw - 12));
      let cursorY = zyTop - 25;
      for (const ln of lines) {
        if (cursorY < zyBottom + 6) break;
        if (ln) {
          page.drawText(ln, {
            x: zx + 6,
            y: cursorY,
            size: bodySize,
            font: fontRegular,
            color: inkRgb,
          });
        }
        cursorY -= lineStep;
      }
    }
  }

  // Bake Stylus Doodle ink strokes drawn on this template sheet
  for (const stroke of instance.stylusStrokes) {
    addStylusStrokeToPdfPage(pdfDoc, page, stroke);
  }

  return pdfDoc.save();
}

/**
 * Inserts a rendered template page directly into an existing PDF document after `afterPageNumber`.
 */
export async function insertTemplatePageIntoPdf(
  sourcePdfBytes: Uint8Array,
  afterPageNumber: number,
  instance: TemplatePageInstance,
  def: TemplateDefinition,
  theme: NotebookCustomTheme = DEFAULT_NOTEBOOK_THEME
): Promise<Uint8Array> {
  const [targetDoc, tplBytes] = await Promise.all([
    PDFDocument.load(sourcePdfBytes, {ignoreEncryption: true}),
    exportTemplateInstanceToPdf(instance, def, theme),
  ]);
  const tplDoc = await PDFDocument.load(tplBytes);
  const [copiedPage] = await targetDoc.copyPages(tplDoc, [0]);
  const insertIndex = Math.max(
    0,
    Math.min(targetDoc.getPageCount(), afterPageNumber)
  );
  targetDoc.insertPage(insertIndex, copiedPage);
  return targetDoc.save();
}
